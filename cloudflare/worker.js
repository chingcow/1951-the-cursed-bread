/**
 * 《1951：被詛咒的麵包》（1951: The Cursed Bread）
 * Cloudflare Workers + Durable Objects 完整權威聯機後端（零 stub，直接執行共用規則引擎）
 *
 * 包含兩個 Durable Object 類別：
 * 1. LobbyRegistryDO（全域單例 `PUBLIC_LOBBY`）：
 *    - 維護公開等待房目錄（LIST_PUBLIC_ROOMS / 即時 PUBLIC_ROOMS_UPDATE）
 *    - 執行同語言優先快速配對（QUICK_MATCH）與 6 碼房號分配
 *    - 遊戲開始後立即從公開大廳移除
 * 2. GameRoomDO（每間 6 碼房專屬實例 `GAME_ROOMS`）：
 *    - 直接載入共用 js/engine.js + js/ai.js，完整執行 3D6 王炸優先判定、古神狂信徒任意調查員死亡達標、弱點卡隔離
 *    - 嚴格拆分 publicState 與 privateStateBySeat，支援 WebSocket Hibernation 與 seatToken 斷線重連
 *    - 使用 Durable Object Storage 持久化遊戲狀態，並以 Alarm 處理斷線逾時 AI 接管
 *
 * 部署指令：
 *   npx wrangler login
 *   npx wrangler deploy
 * 部署完成後取得 `wss://cursed-bread-1951-ws.<你的子網域>.workers.dev/ws`，
 * 填入前端設定欄或 index.html 的 `<meta name="ws-server-url">` 即可供 GitHub Pages 與 Steam 共用。
 */

import '../js/card-images.js';
import i18nMod from '../js/i18n.js';
import engineMod from '../js/engine.js';
import aiMod from '../js/ai.js';
import snapshotUtils from '../server/snapshot-utils.js';

const { I18N } = i18nMod;
const { createGameEngineInstance } = engineMod;
const { createGameAIInstance } = aiMod;
const {
  PROTOCOL_VERSION,
  QUICK_MATCH_AI_WAIT_SEC,
  normalizeLang,
  buildPublicAndPrivateSnapshot,
  dispatchAuthoritativeGameAction,
  filterAndSortPublicRooms,
  pickQuickMatchRoom,
} = snapshotUtils;

const ROOM_CODE_ALPHABET = '23456789ABCDEFGHJKLMNPQRSTUVWXYZ';
const DISCONNECT_AI_GRACE_MS = 20000;
const LOBBY_DISCONNECT_RELEASE_MS = 15000;
const PUBLIC_ROOM_TTL_MS = 2 * 60 * 60 * 1000;

function generateRoomCode(existingSet = null) {
  for (let attempt = 0; attempt < 40; attempt++) {
    const bytes = new Uint8Array(6);
    crypto.getRandomValues(bytes);
    let code = '';
    for (let i = 0; i < 6; i++) {
      code += ROOM_CODE_ALPHABET[bytes[i] % ROOM_CODE_ALPHABET.length];
    }
    if (!existingSet || !existingSet.has(code)) return code;
  }
  const fallback = new Uint8Array(6);
  crypto.getRandomValues(fallback);
  return Array.from(fallback, (b) => ROOM_CODE_ALPHABET[b % ROOM_CODE_ALPHABET.length]).join('');
}

function generateSeatToken() {
  const bytes = new Uint8Array(18);
  crypto.getRandomValues(bytes);
  let bin = '';
  for (let i = 0; i < bytes.length; i++) bin += String.fromCharCode(bytes[i]);
  return btoa(bin).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

function corsHeaders(extra = {}) {
  return {
    'Access-Control-Allow-Origin': '*',
    'Access-Control-Allow-Methods': 'GET, POST, OPTIONS',
    'Access-Control-Allow-Headers': 'Content-Type',
    ...extra,
  };
}

function getLobbyStub(env) {
  const id = env.PUBLIC_LOBBY.idFromName('global');
  return env.PUBLIC_LOBBY.get(id);
}

/**
 * Worker HTTP / WebSocket 路由入口：
 * - GET  /api/health          → 健康檢查
 * - GET  /api/public-rooms    → 查詢目前公開等待房
 * - POST /api/rooms           → 產生新 6 碼房間碼
 * - GET  /ws?room=XXXXXX      → 直連對應 6 碼房間 GameRoomDO
 * - GET  /ws?lobby=1 或 /ws   → 連往全域公開大廳與快速配對 LobbyRegistryDO
 */
export default {
  async fetch(request, env) {
    const url = new URL(request.url);

    if (request.method === 'OPTIONS') {
      return new Response(null, { status: 204, headers: corsHeaders() });
    }

    if (url.pathname === '/api/health') {
      return new Response(
        JSON.stringify({
          ok: true,
          service: '1951-cursed-bread-ws',
          runtime: 'cloudflare-durable-objects',
          protocolVersion: PROTOCOL_VERSION,
          wsPath: '/ws',
        }),
        { status: 200, headers: corsHeaders({ 'Content-Type': 'application/json; charset=utf-8' }) }
      );
    }

    if (url.pathname === '/api/public-rooms') {
      const lobbyStub = getLobbyStub(env);
      const lang = url.searchParams.get('lang') || '';
      const res = await lobbyStub.fetch(
        new Request(`https://lobby/internal/list?lang=${encodeURIComponent(lang)}`)
      );
      const body = await res.text();
      return new Response(body, {
        status: 200,
        headers: corsHeaders({ 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store' }),
      });
    }

    if (url.pathname === '/api/rooms' && request.method === 'POST') {
      const roomCode = generateRoomCode();
      const wsProto = url.protocol === 'https:' ? 'wss:' : 'ws:';
      return new Response(
        JSON.stringify({
          roomCode,
          wsUrl: `${wsProto}//${url.host}/ws?room=${roomCode}`,
          protocolVersion: PROTOCOL_VERSION,
        }),
        { status: 201, headers: corsHeaders({ 'Content-Type': 'application/json; charset=utf-8' }) }
      );
    }

    if (url.pathname === '/ws') {
      const upgrade = (request.headers.get('Upgrade') || '').toLowerCase();
      if (upgrade !== 'websocket') {
        return new Response('Expected WebSocket upgrade', { status: 426, headers: corsHeaders() });
      }
      const requestedRoom = (url.searchParams.get('room') || '').trim().toUpperCase();
      if (/^[A-Z0-9]{6}$/.test(requestedRoom)) {
        const doId = env.GAME_ROOMS.idFromName(requestedRoom);
        const stub = env.GAME_ROOMS.get(doId);
        const forwardedUrl = new URL(request.url);
        forwardedUrl.searchParams.set('room', requestedRoom);
        return stub.fetch(new Request(forwardedUrl.toString(), request));
      }
      // 未指定 room 參數時連往全域 LobbyRegistryDO（支援公開大廳清單、快速配對與開房分流）
      const lobbyStub = getLobbyStub(env);
      return lobbyStub.fetch(request);
    }

    return new Response('1951: The Cursed Bread Authoritative Multiplayer Server (Cloudflare Durable Objects)', {
      status: 200,
      headers: corsHeaders({ 'Content-Type': 'text/plain; charset=utf-8' }),
    });
  },
};

/**
 * 全域公開大廳與快速配對 Durable Object（單例 `global`）
 */
export class LobbyRegistryDO {
  constructor(ctx, env) {
    this.ctx = ctx;
    this.env = env;
    this.roomsMap = {};

    this.ctx.blockConcurrencyWhile(async () => {
      const saved = await this.ctx.storage.get('publicRooms');
      if (saved && typeof saved === 'object') {
        this.roomsMap = saved;
      }
    });
  }

  pruneStale() {
    const now = Date.now();
    let changed = false;
    for (const [code, summary] of Object.entries(this.roomsMap)) {
      if (
        !summary ||
        !summary.isPublic ||
        summary.started ||
        summary.humanCount <= 0 ||
        summary.humanCount >= summary.maxPlayers ||
        now - (summary.updatedAt || summary.createdAt || 0) > PUBLIC_ROOM_TTL_MS
      ) {
        delete this.roomsMap[code];
        changed = true;
      }
    }
    return changed;
  }

  getPublicList(preferredLang = null) {
    this.pruneStale();
    return filterAndSortPublicRooms(Object.values(this.roomsMap), preferredLang);
  }

  sendJson(ws, payload) {
    try {
      ws.send(JSON.stringify(payload));
    } catch (e) {
      // socket already closed
    }
  }

  broadcastPublicRooms() {
    const rooms = this.getPublicList();
    const payload = {
      type: 'PUBLIC_ROOMS_UPDATE',
      rooms,
      serverTime: Date.now(),
    };
    for (const ws of this.ctx.getWebSockets()) {
      this.sendJson(ws, payload);
    }
  }

  async persist() {
    await this.ctx.storage.put('publicRooms', this.roomsMap);
  }

  async fetch(request) {
    const url = new URL(request.url);

    // 內部 DO-to-DO 同步端點
    if (url.pathname === '/internal/list') {
      const prefLang = url.searchParams.get('lang') || null;
      return new Response(
        JSON.stringify({ ok: true, rooms: this.getPublicList(prefLang), serverTime: Date.now() }),
        { status: 200, headers: { 'Content-Type': 'application/json; charset=utf-8' } }
      );
    }

    if (url.pathname === '/internal/upsert' && request.method === 'POST') {
      const summary = await request.json();
      if (summary && summary.roomCode) {
        const eligible =
          summary.isPublic &&
          !summary.started &&
          summary.humanCount > 0 &&
          summary.humanCount < summary.maxPlayers;
        if (eligible) {
          this.roomsMap[summary.roomCode] = { ...summary, updatedAt: Date.now() };
        } else {
          delete this.roomsMap[summary.roomCode];
        }
        await this.persist();
        this.broadcastPublicRooms();
      }
      return new Response('ok', { status: 200 });
    }

    if (url.pathname === '/internal/remove' && request.method === 'POST') {
      const body = await request.json();
      if (body && body.roomCode && this.roomsMap[body.roomCode]) {
        delete this.roomsMap[body.roomCode];
        await this.persist();
        this.broadcastPublicRooms();
      }
      return new Response('ok', { status: 200 });
    }

    // 大廳 WebSocket 連線
    const upgrade = (request.headers.get('Upgrade') || '').toLowerCase();
    if (upgrade !== 'websocket') {
      return new Response('Expected WebSocket upgrade', { status: 426 });
    }

    const pair = new WebSocketPair();
    const [client, server] = Object.values(pair);
    this.ctx.acceptWebSocket(server);
    server.serializeAttachment({ role: 'lobby', connectedAt: Date.now() });

    return new Response(null, { status: 101, webSocket: client });
  }

  async webSocketMessage(ws, rawMessage) {
    let msg;
    try {
      msg = JSON.parse(typeof rawMessage === 'string' ? rawMessage : new TextDecoder().decode(rawMessage));
    } catch (e) {
      this.sendJson(ws, { type: 'ERROR', code: 'INVALID_JSON' });
      return;
    }
    if (!msg || typeof msg.type !== 'string') return;

    if (msg.type === 'PING') {
      this.sendJson(ws, { type: 'PONG', ts: msg.ts || Date.now(), serverTime: Date.now() });
      return;
    }

    if (msg.type === 'LIST_PUBLIC_ROOMS') {
      this.sendJson(ws, {
        type: 'PUBLIC_ROOMS_LIST',
        rooms: this.getPublicList(msg.lang || null),
        serverTime: Date.now(),
      });
      return;
    }

    if (msg.type === 'CREATE_ROOM') {
      const existing = new Set(Object.keys(this.roomsMap));
      const roomCode = generateRoomCode(existing);
      this.sendJson(ws, {
        type: 'ROOM_REDIRECT',
        roomCode,
        action: 'CREATE_ROOM',
        payload: {
          roomCode,
          playerName: msg.playerName || '',
          maxPlayers: Math.max(2, Math.min(4, Number(msg.maxPlayers) || 4)),
          isPublic: Boolean(msg.isPublic),
          quickMatch: Boolean(msg.quickMatch),
          lang: normalizeLang(msg.lang),
        },
      });
      return;
    }

    if (msg.type === 'QUICK_MATCH') {
      this.pruneStale();
      const targetLang = normalizeLang(msg.lang);
      const match = pickQuickMatchRoom(Object.values(this.roomsMap), targetLang);
      if (match) {
        this.sendJson(ws, {
          type: 'ROOM_REDIRECT',
          roomCode: match.roomCode,
          action: 'JOIN_ROOM',
          quickMatched: true,
          payload: {
            roomCode: match.roomCode,
            playerName: msg.playerName || '',
          },
        });
        return;
      }

      // 無同語言等待房 → 分配新 6 碼公開房並進入等待狀態
      const existing = new Set(Object.keys(this.roomsMap));
      const roomCode = generateRoomCode(existing);
      this.sendJson(ws, {
        type: 'ROOM_REDIRECT',
        roomCode,
        action: 'CREATE_ROOM',
        quickMatched: true,
        payload: {
          roomCode,
          playerName: msg.playerName || '',
          maxPlayers: Math.max(2, Math.min(4, Number(msg.maxPlayers) || 4)),
          isPublic: true,
          quickMatch: true,
          lang: targetLang,
        },
      });
      return;
    }

    if (msg.type === 'JOIN_ROOM') {
      const cleanCode = String(msg.roomCode || '').trim().toUpperCase();
      if (!/^[A-Z0-9]{6}$/.test(cleanCode)) {
        this.sendJson(ws, { type: 'ERROR', code: 'INVALID_ROOM_CODE' });
        return;
      }
      this.sendJson(ws, {
        type: 'ROOM_REDIRECT',
        roomCode: cleanCode,
        action: 'JOIN_ROOM',
        payload: {
          roomCode: cleanCode,
          playerName: msg.playerName || '',
        },
      });
      return;
    }

    if (msg.type === 'RECONNECT_SEAT') {
      const cleanCode = String(msg.roomCode || '').trim().toUpperCase();
      if (!/^[A-Z0-9]{6}$/.test(cleanCode)) {
        this.sendJson(ws, { type: 'ERROR', code: 'INVALID_ROOM_CODE' });
        return;
      }
      this.sendJson(ws, {
        type: 'ROOM_REDIRECT',
        roomCode: cleanCode,
        action: 'RECONNECT_SEAT',
        payload: {
          roomCode: cleanCode,
          seatToken: msg.seatToken,
        },
      });
      return;
    }
  }
}

/**
 * 單一 6 碼房間權威 Durable Object：
 * 直接執行完整共用 GameEngine + GameAI，並嚴格隔離每位玩家的私人資訊。
 */
export class GameRoomDO {
  constructor(ctx, env) {
    this.ctx = ctx;
    this.env = env;
    this.roomMeta = null;
    this.seq = 0;

    this.engine = createGameEngineInstance();
    this.ai = createGameAIInstance(this.engine);

    this.engine.subscribe((state) => {
      if (!state || !this.roomMeta) return;
      if (state.pendingModals && state.pendingModals.length > 0) {
        const before = state.pendingModals.length;
        state.pendingModals = state.pendingModals.filter((m) => m.type !== 'turn_handoff');
        if (state.pendingModals.length !== before) {
          state.handHidden = false;
        }
      }
      this.broadcastStateSync();
      this.persistAll().catch(() => {});
    });

    this.engine.onEvent((evt) => {
      if (!evt || !this.roomMeta) return;
      this.handleEngineEvent(evt);
    });

    this.ctx.blockConcurrencyWhile(async () => {
      const savedMeta = await this.ctx.storage.get('roomMeta');
      const savedGame = await this.ctx.storage.get('gameState');
      if (savedMeta) {
        this.roomMeta = savedMeta;
        this.seq = savedMeta.seq || 0;
        this.syncConnectedFlagsFromSockets();
      }
      if (savedGame) {
        this.engine.importRawState(savedGame);
      }
    });
  }

  ensureRoomMeta(roomCode, options = {}) {
    if (this.roomMeta) return this.roomMeta;
    const defaultNames = I18N.getDefaultNames();
    const now = Date.now();
    this.roomMeta = {
      roomCode: roomCode || generateRoomCode(),
      hostSeatId: 'p1',
      maxPlayers: Math.max(2, Math.min(4, Number(options.maxPlayers) || 4)),
      captainIndex: 0,
      isPublic: Boolean(options.isPublic),
      quickMatch: Boolean(options.quickMatch),
      lang: normalizeLang(options.lang),
      createdAt: now,
      waitStartedAt: now,
      started: false,
      initialized: false,
      seq: 0,
      seats: Array.from({ length: 4 }, (_, idx) => ({
        seatIndex: idx,
        seatId: `p${idx + 1}`,
        name: defaultNames[idx] || `Player ${idx + 1}`,
        isHumanJoined: false,
        isAI: true,
        aiTakeover: false,
        connected: false,
        disconnectedAt: null,
        seatToken: null,
      })),
    };
    return this.roomMeta;
  }

  syncConnectedFlagsFromSockets() {
    if (!this.roomMeta) return;
    const connectedIds = new Set();
    for (const ws of this.ctx.getWebSockets()) {
      const att = ws.deserializeAttachment() || {};
      if (att.seatId) connectedIds.add(att.seatId);
    }
    for (const s of this.roomMeta.seats) {
      s.connected = connectedIds.has(s.seatId);
    }
  }

  getActiveSeats() {
    return this.roomMeta.seats.slice(0, this.roomMeta.maxPlayers);
  }

  getSeatById(seatId) {
    return this.roomMeta.seats.find((s) => s.seatId === seatId) || null;
  }

  getPublicSummary() {
    const r = this.roomMeta;
    const hostSeat = this.getSeatById(r.hostSeatId) || r.seats[0];
    const active = this.getActiveSeats();
    return {
      roomCode: r.roomCode,
      hostName: hostSeat ? hostSeat.name : 'Host',
      humanCount: active.filter((s) => s.isHumanJoined).length,
      connectedCount: active.filter((s) => s.isHumanJoined && s.connected).length,
      maxPlayers: r.maxPlayers,
      lang: r.lang,
      isPublic: r.isPublic,
      quickMatch: r.quickMatch,
      started: r.started,
      createdAt: r.createdAt,
      waitStartedAt: r.waitStartedAt,
    };
  }

  async syncDirectoryWithLobby() {
    if (!this.roomMeta || !this.env || !this.env.PUBLIC_LOBBY) return;
    const stub = getLobbyStub(this.env);
    const summary = this.getPublicSummary();
    if (summary.isPublic && !summary.started && summary.humanCount > 0 && summary.humanCount < summary.maxPlayers) {
      await stub.fetch(
        new Request('https://lobby/internal/upsert', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(summary),
        })
      );
    } else {
      await stub.fetch(
        new Request('https://lobby/internal/remove', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ roomCode: summary.roomCode }),
        })
      );
    }
  }

  async persistAll() {
    if (!this.roomMeta) return;
    this.roomMeta.seq = this.seq;
    const ops = [this.ctx.storage.put('roomMeta', this.roomMeta)];
    const raw = this.engine.exportRawState();
    if (raw) {
      ops.push(this.ctx.storage.put('gameState', raw));
    }
    await Promise.all(ops);
  }

  buildLobbyPayload() {
    const r = this.roomMeta;
    return {
      roomCode: r.roomCode,
      hostSeatId: r.hostSeatId,
      maxPlayers: r.maxPlayers,
      captainIndex: r.captainIndex,
      isPublic: r.isPublic,
      quickMatch: r.quickMatch,
      lang: r.lang,
      createdAt: r.createdAt,
      waitStartedAt: r.waitStartedAt,
      aiTakeoverWaitSec: QUICK_MATCH_AI_WAIT_SEC,
      started: r.started,
      protocolVersion: PROTOCOL_VERSION,
      seats: this.getActiveSeats().map((s) => ({
        seatIndex: s.seatIndex,
        seatId: s.seatId,
        name: s.name,
        isHumanJoined: s.isHumanJoined,
        isAI: !s.isHumanJoined || s.aiTakeover,
        aiTakeover: s.aiTakeover,
        connected: s.connected,
        isHost: s.seatId === r.hostSeatId,
        isCaptain: s.seatIndex === r.captainIndex,
      })),
    };
  }

  sendJson(ws, payload) {
    try {
      ws.send(JSON.stringify(payload));
    } catch (e) {
      // ignore closed socket
    }
  }

  sendToSeat(seatId, payload) {
    for (const ws of this.ctx.getWebSockets()) {
      const att = ws.deserializeAttachment() || {};
      if (att.seatId === seatId) {
        this.sendJson(ws, payload);
      }
    }
  }

  broadcast(payload, excludeSeatId = null) {
    for (const ws of this.ctx.getWebSockets()) {
      const att = ws.deserializeAttachment() || {};
      if (!att.seatId) continue;
      if (excludeSeatId && att.seatId === excludeSeatId) continue;
      this.sendJson(ws, payload);
    }
  }

  broadcastLobbyUpdate() {
    this.seq += 1;
    this.broadcast({
      type: 'LOBBY_UPDATE',
      seq: this.seq,
      room: this.buildLobbyPayload(),
    });
  }

  broadcastSeatStatus(seatId, status) {
    const seat = this.getSeatById(seatId);
    this.broadcast({
      type: 'SEAT_STATUS',
      seatId,
      name: seat ? seat.name : seatId,
      status,
      room: this.buildLobbyPayload(),
    });
  }

  broadcastStateSync() {
    this.seq += 1;
    const raw = this.engine.getState();
    const lobby = this.buildLobbyPayload();
    for (const ws of this.ctx.getWebSockets()) {
      const att = ws.deserializeAttachment() || {};
      if (!att.seatId) continue;
      this.sendJson(ws, {
        type: 'STATE_SYNC',
        ...buildPublicAndPrivateSnapshot(raw, lobby, this.roomMeta.seats, att.seatId, this.seq),
      });
    }
  }

  handleEngineEvent(evt) {
    if (evt.type === 'weakness_human_drawn') {
      this.sendToSeat(evt.drawerId, {
        type: 'WEAKNESS_DRAWN',
        isDrawer: true,
        event: evt,
      });
      this.broadcast(
        {
          type: 'WEAKNESS_OBSERVER_NOTICE',
          isDrawer: false,
          event: evt,
        },
        evt.drawerId
      );
      return;
    }

    if (evt.type === 'weakness_observer_notice') {
      this.broadcast({
        type: 'WEAKNESS_OBSERVER_NOTICE',
        isDrawer: false,
        event: evt,
      });
      return;
    }

    this.broadcast({
      type: 'ROOM_EVENT',
      event: evt,
    });
  }

  closeExistingSocketsForSeat(seatId, exceptWs) {
    for (const otherWs of this.ctx.getWebSockets()) {
      if (otherWs === exceptWs) continue;
      const att = otherWs.deserializeAttachment() || {};
      if (att.seatId === seatId) {
        try {
          otherWs.close(4001, 'Session resumed elsewhere');
        } catch (e) {
          // ignore
        }
      }
    }
  }

  async fetch(request) {
    const url = new URL(request.url);
    const roomCode = (url.searchParams.get('room') || '').trim().toUpperCase() || generateRoomCode();
    this.ensureRoomMeta(roomCode);

    const pair = new WebSocketPair();
    const [client, server] = Object.values(pair);
    this.ctx.acceptWebSocket(server);
    server.serializeAttachment({ seatId: null, roomCode: this.roomMeta.roomCode });

    return new Response(null, { status: 101, webSocket: client });
  }

  async webSocketMessage(ws, rawMessage) {
    let msg;
    try {
      msg = JSON.parse(typeof rawMessage === 'string' ? rawMessage : new TextDecoder().decode(rawMessage));
    } catch (e) {
      this.sendJson(ws, { type: 'ERROR', code: 'INVALID_JSON' });
      return;
    }
    if (!msg || typeof msg.type !== 'string') return;

    if (msg.type === 'PING') {
      this.sendJson(ws, { type: 'PONG', ts: msg.ts || Date.now(), serverTime: Date.now() });
      return;
    }

    const r = this.ensureRoomMeta(msg.roomCode);

    if (msg.type === 'CREATE_ROOM') {
      if (r.initialized && r.seats.some((s) => s.isHumanJoined)) {
        // 房間已存在時避免覆寫他人的房，直接拒絕或當作滿房處理
        this.sendJson(ws, { type: 'ERROR', code: 'ROOM_ALREADY_EXISTS' });
        return;
      }
      r.initialized = true;
      r.isPublic = Boolean(msg.isPublic);
      r.quickMatch = Boolean(msg.quickMatch);
      r.lang = normalizeLang(msg.lang);
      r.maxPlayers = Math.max(2, Math.min(4, Number(msg.maxPlayers) || 4));
      r.createdAt = Date.now();
      r.waitStartedAt = Date.now();
      const seat = r.seats[0];
      seat.isHumanJoined = true;
      seat.isAI = false;
      seat.aiTakeover = false;
      seat.connected = true;
      seat.disconnectedAt = null;
      seat.seatToken = generateSeatToken();
      if (msg.playerName && String(msg.playerName).trim()) {
        seat.name = String(msg.playerName).trim().slice(0, 20);
      }
      r.hostSeatId = seat.seatId;
      ws.serializeAttachment({ seatId: seat.seatId, roomCode: r.roomCode });
      await this.persistAll();
      await this.syncDirectoryWithLobby();
      this.sendJson(ws, {
        type: 'ROOM_CREATED',
        quickMatched: Boolean(msg.quickMatch),
        roomCode: r.roomCode,
        seatId: seat.seatId,
        seatToken: seat.seatToken,
        isHost: true,
        room: this.buildLobbyPayload(),
      });
      return;
    }

    if (msg.type === 'JOIN_ROOM') {
      if (!r.initialized) {
        this.sendJson(ws, { type: 'ERROR', code: 'ROOM_NOT_FOUND' });
        return;
      }
      const openSeat = this.getActiveSeats().find((s) => !s.isHumanJoined);
      if (!openSeat) {
        this.sendJson(ws, { type: 'ERROR', code: r.started ? 'ROOM_FULL_OR_STARTED' : 'ROOM_FULL' });
        return;
      }
      openSeat.isHumanJoined = true;
      openSeat.isAI = false;
      openSeat.aiTakeover = false;
      openSeat.connected = true;
      openSeat.disconnectedAt = null;
      openSeat.seatToken = generateSeatToken();
      if (msg.playerName && String(msg.playerName).trim()) {
        openSeat.name = String(msg.playerName).trim().slice(0, 20);
      }
      ws.serializeAttachment({ seatId: openSeat.seatId, roomCode: r.roomCode });

      if (r.started) {
        const st = this.engine.getState();
        if (st) {
          const p = st.players.find((pl) => pl.id === openSeat.seatId);
          if (p) {
            p.name = openSeat.name;
            p.isAI = false;
          }
        }
      }

      await this.persistAll();
      await this.syncDirectoryWithLobby();

      this.sendJson(ws, {
        type: 'ROOM_JOINED',
        roomCode: r.roomCode,
        seatId: openSeat.seatId,
        seatToken: openSeat.seatToken,
        isHost: openSeat.seatId === r.hostSeatId,
        room: this.buildLobbyPayload(),
      });

      if (r.started) {
        this.broadcastSeatStatus(openSeat.seatId, 'joined');
        this.broadcastStateSync();
      } else {
        this.broadcastLobbyUpdate();
      }
      return;
    }

    if (msg.type === 'RECONNECT_SEAT') {
      if (!r.initialized) {
        this.sendJson(ws, { type: 'ERROR', code: 'ROOM_NOT_FOUND' });
        return;
      }
      const seat = r.seats.find((s) => s.seatToken && s.seatToken === msg.seatToken);
      if (!seat || seat.seatIndex >= r.maxPlayers) {
        this.sendJson(ws, { type: 'ERROR', code: 'INVALID_SEAT_TOKEN' });
        return;
      }
      this.closeExistingSocketsForSeat(seat.seatId, ws);
      seat.connected = true;
      seat.disconnectedAt = null;
      seat.isHumanJoined = true;
      seat.isAI = false;
      seat.aiTakeover = false;
      ws.serializeAttachment({ seatId: seat.seatId, roomCode: r.roomCode });

      const st = this.engine.getState();
      if (st) {
        const p = st.players.find((pl) => pl.id === seat.seatId);
        if (p) p.isAI = false;
      }

      await this.persistAll();
      await this.syncDirectoryWithLobby();

      this.sendJson(ws, {
        type: 'ROOM_JOINED',
        reconnected: true,
        roomCode: r.roomCode,
        seatId: seat.seatId,
        seatToken: seat.seatToken,
        isHost: seat.seatId === r.hostSeatId,
        room: this.buildLobbyPayload(),
      });
      this.broadcastSeatStatus(seat.seatId, 'reconnected');
      if (r.started) {
        this.broadcastStateSync();
      } else {
        this.broadcastLobbyUpdate();
      }
      return;
    }

    const att = ws.deserializeAttachment() || {};
    const seat = att.seatId ? this.getSeatById(att.seatId) : null;
    if (!seat) {
      this.sendJson(ws, { type: 'ERROR', code: 'NOT_IN_ROOM' });
      return;
    }

    if (msg.type === 'LEAVE_ROOM') {
      ws.serializeAttachment({ seatId: null, roomCode: r.roomCode });
      seat.connected = false;
      seat.disconnectedAt = null;
      if (!r.started) {
        seat.isHumanJoined = false;
        seat.isAI = true;
        seat.seatToken = null;
        if (seat.seatId === r.hostSeatId) {
          const nextHost = this.getActiveSeats().find((s) => s.isHumanJoined && s.connected);
          if (nextHost) r.hostSeatId = nextHost.seatId;
        }
        await this.persistAll();
        await this.syncDirectoryWithLobby();
        this.broadcastLobbyUpdate();
      } else {
        seat.aiTakeover = true;
        seat.isAI = true;
        const st = this.engine.getState();
        if (st) {
          const p = st.players.find((pl) => pl.id === seat.seatId);
          if (p) p.isAI = true;
          if (st.weaknessReveal && st.weaknessReveal.drawerId === seat.seatId) {
            this.engine.confirmWeaknessReveal();
          }
          if (this.ai && typeof this.ai.scheduleIfNeeded === 'function') this.ai.scheduleIfNeeded(st);
        }
        await this.persistAll();
        this.broadcastSeatStatus(seat.seatId, 'ai_takeover');
        this.broadcastStateSync();
      }
      this.sendJson(ws, { type: 'LEFT_ROOM' });
      return;
    }

    if (msg.type === 'CONFIGURE_ROOM') {
      if (r.started) {
        this.sendJson(ws, { type: 'ERROR', code: 'MATCH_ALREADY_STARTED' });
        return;
      }
      if (seat.seatId !== r.hostSeatId) {
        this.sendJson(ws, { type: 'ERROR', code: 'ONLY_HOST_CAN_CONFIGURE' });
        return;
      }
      if (msg.maxPlayers != null) {
        r.maxPlayers = Math.max(2, Math.min(4, Number(msg.maxPlayers)));
        if (r.captainIndex >= r.maxPlayers) r.captainIndex = 0;
      }
      if (msg.captainIndex != null && msg.captainIndex >= 0 && msg.captainIndex < r.maxPlayers) {
        r.captainIndex = Number(msg.captainIndex);
      }
      if (msg.isPublic != null) r.isPublic = Boolean(msg.isPublic);
      if (msg.lang) r.lang = normalizeLang(msg.lang);
      await this.persistAll();
      await this.syncDirectoryWithLobby();
      this.broadcastLobbyUpdate();
      return;
    }

    if (msg.type === 'START_GAME' || msg.type === 'START_MATCH') {
      if (r.started) {
        this.sendJson(ws, { type: 'ERROR', code: 'MATCH_ALREADY_STARTED' });
        return;
      }
      if (seat.seatId !== r.hostSeatId) {
        this.sendJson(ws, { type: 'ERROR', code: 'ONLY_HOST_CAN_START' });
        return;
      }
      const activeSeats = this.getActiveSeats();
      const names = activeSeats.map((s) => s.name);
      const isAI = activeSeats.map((s) => {
        const aiControlled = !s.isHumanJoined || !s.connected;
        s.isAI = aiControlled;
        s.aiTakeover = aiControlled;
        return aiControlled;
      });
      r.started = true;
      await this.syncDirectoryWithLobby(); // 立即從公開大廳移除

      this.engine.startGame({
        playerCount: r.maxPlayers,
        names,
        isAI,
        captainIndex: r.captainIndex,
      });

      const st = this.engine.getState();
      if (st) {
        st.handHidden = false;
        st.pendingModals = (st.pendingModals || []).filter((m) => m.type !== 'turn_handoff');
      }
      await this.persistAll();
      this.broadcastStateSync();
      return;
    }

    const res = dispatchAuthoritativeGameAction({
      engine: this.engine,
      ai: this.ai,
      seat,
      msg,
    });
    if (res && res.error) {
      this.sendJson(ws, { type: 'ERROR', code: res.error, message: res.message || res.error });
    } else {
      await this.persistAll();
    }
  }

  async webSocketClose(ws) {
    const att = ws.deserializeAttachment() || {};
    if (!att.seatId || !this.roomMeta) return;
    const seat = this.getSeatById(att.seatId);
    if (!seat) return;
    seat.connected = false;
    seat.disconnectedAt = Date.now();
    await this.persistAll();

    const grace = this.roomMeta.started ? DISCONNECT_AI_GRACE_MS : LOBBY_DISCONNECT_RELEASE_MS;
    await this.ctx.storage.setAlarm(Date.now() + grace);

    if (this.roomMeta.started) {
      this.broadcastSeatStatus(seat.seatId, 'disconnected');
      this.broadcastStateSync();
    } else {
      this.broadcastLobbyUpdate();
    }
  }

  async alarm() {
    if (!this.roomMeta) return;
    const now = Date.now();
    let changed = false;

    for (const seat of this.getActiveSeats()) {
      if (!seat.isHumanJoined || seat.connected || !seat.disconnectedAt) continue;
      if (!this.roomMeta.started && now - seat.disconnectedAt >= LOBBY_DISCONNECT_RELEASE_MS - 500) {
        seat.isHumanJoined = false;
        seat.isAI = true;
        seat.seatToken = null;
        seat.disconnectedAt = null;
        if (seat.seatId === this.roomMeta.hostSeatId) {
          const nextHost = this.getActiveSeats().find((s) => s.isHumanJoined && s.connected);
          if (nextHost) this.roomMeta.hostSeatId = nextHost.seatId;
        }
        changed = true;
      } else if (
        this.roomMeta.started &&
        !seat.aiTakeover &&
        now - seat.disconnectedAt >= DISCONNECT_AI_GRACE_MS - 500
      ) {
        seat.aiTakeover = true;
        seat.isAI = true;
        seat.disconnectedAt = null;
        const st = this.engine.getState();
        if (st) {
          const p = st.players.find((pl) => pl.id === seat.seatId);
          if (p) {
            p.isAI = true;
            if (st.weaknessReveal && st.weaknessReveal.drawerId === p.id) {
              this.engine.confirmWeaknessReveal();
            }
          }
          if (this.ai && typeof this.ai.scheduleIfNeeded === 'function') this.ai.scheduleIfNeeded(st);
        }
        this.broadcastSeatStatus(seat.seatId, 'ai_takeover');
        changed = true;
      }
    }

    if (changed) {
      await this.persistAll();
      await this.syncDirectoryWithLobby();
      if (this.roomMeta.started) {
        this.broadcastStateSync();
      } else {
        this.broadcastLobbyUpdate();
      }
    }
  }
}
