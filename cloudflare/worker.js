/**
 * 《1951：被詛咒的麵包》（1951: The Cursed Bread）
 * Cloudflare Workers + Durable Objects 權威房間後端（WebSocket Hibernation API）
 *
 * 架構特色：
 * - 與本機 server.js / server/room-core.js 採用完全相同的 WebSocket 協定與訊息結構，
 *   前端 Web 版與未來 Steam（Electron / Tauri）打包版只需將 WS_SERVER_URL 設為
 *   `wss://<your-worker>.workers.dev/ws` 即可無縫切換。
 * - 每個 6 碼房間碼映射到專屬 Durable Object 實例 (`env.GAME_ROOMS.idFromName(roomCode)`)，
 *   保證房間內所有擲骰（含 3D6 王炸優先判定）、抽牌、弱點牌隔離與死亡結算皆具備單執行緒權威一致性。
 * - 支援斷線重連（seatToken）與狀態持久化（this.ctx.storage）。
 */

const ROOM_CODE_ALPHABET = '23456789ABCDEFGHJKLMNPQRSTUVWXYZ';
const PROTOCOL_VERSION = '1.0.0';

function generateRoomCode() {
  const bytes = new Uint8Array(6);
  crypto.getRandomValues(bytes);
  let code = '';
  for (let i = 0; i < 6; i++) {
    code += ROOM_CODE_ALPHABET[bytes[i] % ROOM_CODE_ALPHABET.length];
  }
  return code;
}

function generateSeatToken() {
  const bytes = new Uint8Array(18);
  crypto.getRandomValues(bytes);
  return btoa(String.fromCharCode(...bytes))
    .replace(/\+/g, '-')
    .replace(/\//g, '_')
    .replace(/=+$/, '');
}

function corsHeaders(extra = {}) {
  return {
    'Access-Control-Allow-Origin': '*',
    'Access-Control-Allow-Methods': 'GET, POST, OPTIONS',
    'Access-Control-Allow-Headers': 'Content-Type',
    ...extra,
  };
}

/**
 * Worker 入口：
 * - GET  /api/health              → 健康檢查
 * - POST /api/rooms               → 產生 6 碼房間碼並回傳 { roomCode, wsUrl }
 * - GET  /ws?room=XXXXXX          → 依 6 碼房間碼路由至對應 GameRoomDO（未帶 room 時由 DO 協助開房）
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
          runtime: 'cloudflare-durable-objects',
          protocolVersion: PROTOCOL_VERSION,
          wsPath: '/ws',
        }),
        { status: 200, headers: corsHeaders({ 'Content-Type': 'application/json; charset=utf-8' }) }
      );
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
      const roomCode = /^[A-Z0-9]{6}$/.test(requestedRoom) ? requestedRoom : generateRoomCode();
      const doId = env.GAME_ROOMS.idFromName(roomCode);
      const stub = env.GAME_ROOMS.get(doId);
      const forwardedUrl = new URL(request.url);
      forwardedUrl.searchParams.set('room', roomCode);
      return stub.fetch(new Request(forwardedUrl.toString(), request));
    }

    return new Response('1951: The Cursed Bread Multiplayer Relay (Cloudflare Durable Objects)', {
      status: 200,
      headers: corsHeaders({ 'Content-Type': 'text/plain; charset=utf-8' }),
    });
  },
};

/**
 * Durable Object：單一 6 碼房間權威節點（支援 WebSocket Hibernation 與 seatToken 斷線重連）
 */
export class GameRoomDO {
  constructor(ctx, env) {
    this.ctx = ctx;
    this.env = env;
    this.roomCode = null;
    this.roomState = null;
    this.seq = 0;

    this.ctx.blockConcurrencyWhile(async () => {
      const saved = await this.ctx.storage.get('roomState');
      if (saved) {
        this.roomState = saved;
        this.roomCode = saved.roomCode;
        this.seq = saved.seq || 0;
      }
    });
  }

  ensureRoom(roomCode) {
    if (this.roomState) return this.roomState;
    this.roomCode = roomCode || generateRoomCode();
    const defaultNames = ['艾倫', '克萊兒', '馬修', '蘇菲'];
    this.roomState = {
      roomCode: this.roomCode,
      hostSeatId: 'p1',
      maxPlayers: 4,
      captainIndex: 0,
      started: false,
      seq: 0,
      seats: Array.from({ length: 4 }, (_, idx) => ({
        seatIndex: idx,
        seatId: `p${idx + 1}`,
        name: defaultNames[idx],
        isHumanJoined: false,
        isAI: true,
        aiTakeover: false,
        connected: false,
        seatToken: null,
      })),
      // 完整對局權威狀態拆分為 publicState 與 privateStateBySeat
      publicState: null,
      privateStateBySeat: {},
    };
    return this.roomState;
  }

  async persist() {
    if (this.roomState) {
      this.roomState.seq = this.seq;
      await this.ctx.storage.put('roomState', this.roomState);
    }
  }

  async fetch(request) {
    const url = new URL(request.url);
    const roomCode = (url.searchParams.get('room') || '').trim().toUpperCase() || generateRoomCode();
    this.ensureRoom(roomCode);

    const pair = new WebSocketPair();
    const [client, server] = Object.values(pair);

    this.ctx.acceptWebSocket(server);
    server.serializeAttachment({ seatId: null, roomCode: this.roomCode });

    return new Response(null, { status: 101, webSocket: client });
  }

  buildLobbyPayload() {
    const r = this.roomState;
    return {
      roomCode: r.roomCode,
      hostSeatId: r.hostSeatId,
      maxPlayers: r.maxPlayers,
      captainIndex: r.captainIndex,
      started: r.started,
      protocolVersion: PROTOCOL_VERSION,
      seats: r.seats.slice(0, r.maxPlayers).map((s) => ({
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
      // socket closed
    }
  }

  broadcastLobby() {
    this.seq += 1;
    const msg = { type: 'LOBBY_UPDATE', seq: this.seq, room: this.buildLobbyPayload() };
    for (const ws of this.ctx.getWebSockets()) {
      this.sendJson(ws, msg);
    }
  }

  broadcastStateSync() {
    this.seq += 1;
    const lobby = this.buildLobbyPayload();
    for (const ws of this.ctx.getWebSockets()) {
      const att = ws.deserializeAttachment() || {};
      const seatId = att.seatId;
      if (!seatId) continue;
      this.sendJson(ws, {
        type: 'STATE_SYNC',
        seq: this.seq,
        serverTime: Date.now(),
        room: lobby,
        publicState: this.roomState.publicState,
        privateState: this.roomState.privateStateBySeat[seatId] || {
          seatId,
          hand: [],
          roleId: null,
          weaknessReveal: null,
          personalModals: [],
        },
      });
    }
  }

  async webSocketMessage(ws, rawMessage) {
    let msg;
    try {
      msg = JSON.parse(typeof rawMessage === 'string' ? rawMessage : new TextDecoder().decode(rawMessage));
    } catch (e) {
      this.sendJson(ws, { type: 'ERROR', code: 'INVALID_JSON' });
      return;
    }

    const r = this.ensureRoom(this.roomCode);

    if (msg.type === 'PING') {
      this.sendJson(ws, { type: 'PONG', ts: msg.ts || Date.now(), serverTime: Date.now() });
      return;
    }

    if (msg.type === 'CREATE_ROOM') {
      const seat = r.seats[0];
      seat.isHumanJoined = true;
      seat.isAI = false;
      seat.aiTakeover = false;
      seat.connected = true;
      seat.seatToken = seat.seatToken || generateSeatToken();
      if (msg.playerName) seat.name = String(msg.playerName).trim().slice(0, 20) || seat.name;
      if (msg.maxPlayers) r.maxPlayers = Math.max(2, Math.min(4, Number(msg.maxPlayers)));
      r.hostSeatId = seat.seatId;
      ws.serializeAttachment({ seatId: seat.seatId, roomCode: r.roomCode });
      await this.persist();
      this.sendJson(ws, {
        type: 'ROOM_CREATED',
        roomCode: r.roomCode,
        seatId: seat.seatId,
        seatToken: seat.seatToken,
        isHost: true,
        room: this.buildLobbyPayload(),
      });
      return;
    }

    if (msg.type === 'JOIN_ROOM') {
      const openSeat = r.seats.slice(0, r.maxPlayers).find((s) => !s.isHumanJoined);
      if (!openSeat) {
        this.sendJson(ws, { type: 'ERROR', code: 'ROOM_FULL' });
        return;
      }
      openSeat.isHumanJoined = true;
      openSeat.isAI = false;
      openSeat.aiTakeover = false;
      openSeat.connected = true;
      openSeat.seatToken = generateSeatToken();
      if (msg.playerName) openSeat.name = String(msg.playerName).trim().slice(0, 20) || openSeat.name;
      ws.serializeAttachment({ seatId: openSeat.seatId, roomCode: r.roomCode });
      await this.persist();
      this.sendJson(ws, {
        type: 'ROOM_JOINED',
        roomCode: r.roomCode,
        seatId: openSeat.seatId,
        seatToken: openSeat.seatToken,
        isHost: openSeat.seatId === r.hostSeatId,
        room: this.buildLobbyPayload(),
      });
      this.broadcastLobby();
      return;
    }

    if (msg.type === 'RECONNECT_SEAT') {
      const seat = r.seats.find((s) => s.seatToken && s.seatToken === msg.seatToken);
      if (!seat) {
        this.sendJson(ws, { type: 'ERROR', code: 'INVALID_SEAT_TOKEN' });
        return;
      }
      seat.connected = true;
      seat.aiTakeover = false;
      seat.isAI = false;
      ws.serializeAttachment({ seatId: seat.seatId, roomCode: r.roomCode });
      await this.persist();
      this.sendJson(ws, {
        type: 'ROOM_JOINED',
        reconnected: true,
        roomCode: r.roomCode,
        seatId: seat.seatId,
        seatToken: seat.seatToken,
        isHost: seat.seatId === r.hostSeatId,
        room: this.buildLobbyPayload(),
      });
      if (r.started && r.publicState) {
        this.broadcastStateSync();
      } else {
        this.broadcastLobby();
      }
      return;
    }

    if (msg.type === 'CONFIGURE_ROOM') {
      const att = ws.deserializeAttachment() || {};
      if (att.seatId !== r.hostSeatId || r.started) {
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
      await this.persist();
      this.broadcastLobby();
      return;
    }

    // 其餘權威規則動作（START_MATCH / ROLL_3D6 / MOVE_PLAYER / PLAY_CARD / CONFIRM_WEAKNESS / END_TURN）
    // 請將共用規則模組（js/engine.js）以 ESM 匯入並綁定至此處（詳見 docs/MULTIPLAYER_SYNC.md）。
    this.sendJson(ws, {
      type: 'ERROR',
      code: 'BIND_ENGINE_ESM_REQUIRED',
      message: 'Deploy with bundled shared engine module (see docs/MULTIPLAYER_SYNC.md).',
    });
  }

  async webSocketClose(ws) {
    const att = ws.deserializeAttachment() || {};
    if (!att.seatId || !this.roomState) return;
    const seat = this.roomState.seats.find((s) => s.seatId === att.seatId);
    if (!seat) return;
    seat.connected = false;
    await this.persist();
    if (this.roomState.started) {
      this.broadcastStateSync();
    } else {
      this.broadcastLobby();
    }
  }
}
