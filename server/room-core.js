/**
 * 《1951：被詛咒的麵包》（1951: The Cursed Bread）
 * 權威房間、公開大廳與快速配對核心（Node.js 本機／自架伺服器版）
 *
 * 設計重點：
 * 1. 每個 6 碼房間持有獨立的 GameEngine + GameAI 實例（共用 js/engine.js 與 js/ai.js），
 *    完整保留 3D6 王炸優先判定、古神狂信徒任一調查員死亡達標、弱點卡立即觸發。
 * 2. 嚴格支援三種線上模式：
 *    - 私人開房（6 碼邀請碼，isPublic: false）
 *    - 公開房間大廳（LIST_PUBLIC_ROOMS ＋ 即時 PUBLIC_ROOMS_UPDATE，開局自動移出）
 *    - 線上快速配對（QUICK_MATCH：同語言且未滿員優先；無房則自動建立新公開房並計時 30 秒 AI 補位開局）
 * 3. 狀態拆分（publicState / privateStateBySeat）與弱點牌抽牌者隔離。
 */

'use strict';

const crypto = require('crypto');

// 依序載入共用規則模組（載入後會自動綁定不可變常數至 globalThis）
require('../js/card-images');
const { I18N } = require('../js/i18n');
const { createGameEngineInstance } = require('../js/engine');
const { createGameAIInstance } = require('../js/ai');
const {
  PROTOCOL_VERSION,
  QUICK_MATCH_AI_WAIT_SEC,
  normalizeLang,
  buildPublicAndPrivateSnapshot,
  dispatchAuthoritativeGameAction,
  filterAndSortPublicRooms,
  pickQuickMatchRoom,
} = require('./snapshot-utils');

const ROOM_CODE_ALPHABET = '23456789ABCDEFGHJKLMNPQRSTUVWXYZ';
const DISCONNECT_AI_GRACE_MS = 20000;
const ROOM_IDLE_TTL_MS = 2 * 60 * 60 * 1000; // 2 hours

function generateRoomCode(existingSet) {
  for (let attempt = 0; attempt < 50; attempt++) {
    let code = '';
    const bytes = crypto.randomBytes(6);
    for (let i = 0; i < 6; i++) {
      code += ROOM_CODE_ALPHABET[bytes[i] % ROOM_CODE_ALPHABET.length];
    }
    if (!existingSet || !existingSet.has(code)) return code;
  }
  return crypto.randomBytes(3).toString('hex').toUpperCase();
}

function generateSeatToken() {
  return crypto.randomBytes(18).toString('base64url');
}

class RoomSession {
  constructor(roomCode, options = {}) {
    this.roomCode = roomCode;
    this.createdAt = Date.now();
    this.waitStartedAt = Date.now();
    this.lastActivityAt = Date.now();
    this.maxPlayers = Math.max(2, Math.min(4, Number(options.maxPlayers) || 4));
    this.isPublic = Boolean(options.isPublic);
    this.quickMatch = Boolean(options.quickMatch);
    this.lang = normalizeLang(options.lang);
    this.captainIndex = 0;
    this.hostSeatId = 'p1';
    this.started = false;
    this.seq = 0;
    this.destroyed = false;
    this.onDirectoryChanged = typeof options.onDirectoryChanged === 'function' ? options.onDirectoryChanged : null;

    this.engine = createGameEngineInstance();
    this.ai = createGameAIInstance(this.engine);
    this.i18n = I18N;

    const defaultNames = this.i18n.getDefaultNames();
    this.seats = Array.from({ length: 4 }, (_, idx) => ({
      seatIndex: idx,
      seatId: `p${idx + 1}`,
      name: defaultNames[idx] || `Player ${idx + 1}`,
      isHumanJoined: false,
      isAI: true,
      aiTakeover: false,
      connected: false,
      seatToken: null,
      socket: null,
      disconnectTimer: null,
    }));

    this.engine.subscribe((state) => {
      if (this.destroyed || !state) return;
      this.lastActivityAt = Date.now();
      if (state.pendingModals && state.pendingModals.length > 0) {
        const before = state.pendingModals.length;
        state.pendingModals = state.pendingModals.filter((m) => m.type !== 'turn_handoff');
        if (state.pendingModals.length !== before) {
          state.handHidden = false;
        }
      }
      this.broadcastStateSync();
    });

    this.engine.onEvent((evt) => {
      if (this.destroyed || !evt) return;
      this.handleEngineEvent(evt);
    });
  }

  touch() {
    this.lastActivityAt = Date.now();
  }

  notifyDirectory() {
    if (this.onDirectoryChanged) {
      this.onDirectoryChanged(this);
    }
  }

  getActiveSeats() {
    return this.seats.slice(0, this.maxPlayers);
  }

  getSeatById(seatId) {
    return this.seats.find((s) => s.seatId === seatId) || null;
  }

  getSeatByToken(seatToken) {
    if (!seatToken) return null;
    return this.seats.find((s) => s.seatToken && s.seatToken === seatToken) || null;
  }

  getSeatBySocket(ws) {
    return this.seats.find((s) => s.socket === ws) || null;
  }

  getHumanJoinedCount() {
    return this.getActiveSeats().filter((s) => s.isHumanJoined).length;
  }

  getConnectedHumanCount() {
    return this.getActiveSeats().filter((s) => s.isHumanJoined && s.connected).length;
  }

  getPublicSummary() {
    const hostSeat = this.getSeatById(this.hostSeatId) || this.seats[0];
    return {
      roomCode: this.roomCode,
      hostName: hostSeat ? hostSeat.name : 'Host',
      humanCount: this.getHumanJoinedCount(),
      connectedCount: this.getConnectedHumanCount(),
      maxPlayers: this.maxPlayers,
      lang: this.lang,
      isPublic: this.isPublic,
      quickMatch: this.quickMatch,
      started: this.started,
      createdAt: this.createdAt,
      waitStartedAt: this.waitStartedAt,
    };
  }

  addPlayerToSeat(ws, seat, playerName, isHost = false) {
    if (seat.disconnectTimer) {
      clearTimeout(seat.disconnectTimer);
      seat.disconnectTimer = null;
    }
    if (seat.socket && seat.socket !== ws) {
      try {
        seat.socket.close(4001, 'Replaced by reconnecting session');
      } catch (e) {
        // ignore
      }
    }
    seat.isHumanJoined = true;
    seat.isAI = false;
    seat.aiTakeover = false;
    seat.connected = true;
    seat.socket = ws;
    if (!seat.seatToken) {
      seat.seatToken = generateSeatToken();
    }
    if (playerName && String(playerName).trim()) {
      seat.name = String(playerName).trim().slice(0, 20);
    }
    if (isHost) {
      this.hostSeatId = seat.seatId;
    }
    this.touch();
    return seat;
  }

  joinNewPlayer(ws, playerName) {
    if (this.started) {
      const aiOpenSeat = this.getActiveSeats().find((s) => !s.isHumanJoined);
      if (!aiOpenSeat) {
        return { error: 'ROOM_FULL_OR_STARTED' };
      }
      this.addPlayerToSeat(ws, aiOpenSeat, playerName, false);
      const st = this.engine.getState();
      if (st) {
        const p = st.players.find((pl) => pl.id === aiOpenSeat.seatId);
        if (p) {
          p.name = aiOpenSeat.name;
          p.isAI = false;
        }
      }
      this.broadcastSeatStatus(aiOpenSeat.seatId, 'joined');
      this.broadcastStateSync();
      this.notifyDirectory();
      return { seat: aiOpenSeat };
    }

    const openSeat = this.getActiveSeats().find((s) => !s.isHumanJoined);
    if (!openSeat) {
      return { error: 'ROOM_FULL' };
    }
    this.addPlayerToSeat(ws, openSeat, playerName, false);
    this.broadcastLobbyUpdate();
    this.notifyDirectory();
    return { seat: openSeat };
  }

  reconnectSeat(ws, seatToken) {
    const seat = this.getSeatByToken(seatToken);
    if (!seat || seat.seatIndex >= this.maxPlayers) {
      return { error: 'INVALID_SEAT_TOKEN' };
    }
    if (seat.disconnectTimer) {
      clearTimeout(seat.disconnectTimer);
      seat.disconnectTimer = null;
    }
    if (seat.socket && seat.socket !== ws) {
      try {
        seat.socket.close(4001, 'Session resumed elsewhere');
      } catch (e) {
        // ignore
      }
    }
    seat.socket = ws;
    seat.connected = true;
    seat.isHumanJoined = true;
    seat.isAI = false;
    seat.aiTakeover = false;

    const st = this.engine.getState();
    if (st) {
      const p = st.players.find((pl) => pl.id === seat.seatId);
      if (p) p.isAI = false;
    }

    this.touch();
    this.broadcastSeatStatus(seat.seatId, 'reconnected');
    if (this.started) {
      this.broadcastStateSync();
    } else {
      this.broadcastLobbyUpdate();
      this.notifyDirectory();
    }
    return { seat };
  }

  handleDisconnect(ws) {
    const seat = this.getSeatBySocket(ws);
    if (!seat) return;
    seat.socket = null;
    seat.connected = false;
    this.touch();

    if (!this.started) {
      this.broadcastLobbyUpdate();
      seat.disconnectTimer = setTimeout(() => {
        seat.disconnectTimer = null;
        if (!seat.connected && !this.started) {
          seat.isHumanJoined = false;
          seat.isAI = true;
          seat.seatToken = null;
          if (seat.seatId === this.hostSeatId) {
            const nextHost = this.getActiveSeats().find((s) => s.isHumanJoined && s.connected);
            if (nextHost) this.hostSeatId = nextHost.seatId;
          }
          this.broadcastLobbyUpdate();
          this.notifyDirectory();
        }
      }, 15000);
      if (seat.disconnectTimer.unref) seat.disconnectTimer.unref();
      return;
    }

    this.broadcastSeatStatus(seat.seatId, 'disconnected');
    this.broadcastStateSync();

    seat.disconnectTimer = setTimeout(() => {
      seat.disconnectTimer = null;
      if (this.destroyed || seat.connected || !this.started) return;
      seat.aiTakeover = true;
      seat.isAI = true;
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
      this.broadcastStateSync();
    }, DISCONNECT_AI_GRACE_MS);
    if (seat.disconnectTimer.unref) seat.disconnectTimer.unref();
  }

  leaveSeat(ws) {
    const seat = this.getSeatBySocket(ws);
    if (!seat) return;
    if (seat.disconnectTimer) {
      clearTimeout(seat.disconnectTimer);
      seat.disconnectTimer = null;
    }
    seat.socket = null;
    seat.connected = false;

    if (!this.started) {
      seat.isHumanJoined = false;
      seat.isAI = true;
      seat.seatToken = null;
      if (seat.seatId === this.hostSeatId) {
        const nextHost = this.getActiveSeats().find((s) => s.isHumanJoined && s.connected);
        if (nextHost) this.hostSeatId = nextHost.seatId;
      }
      this.broadcastLobbyUpdate();
      this.notifyDirectory();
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
      this.broadcastSeatStatus(seat.seatId, 'ai_takeover');
      this.broadcastStateSync();
    }
  }

  configureLobby(seat, payload = {}) {
    if (this.started) return { error: 'MATCH_ALREADY_STARTED' };
    if (seat.seatId !== this.hostSeatId) return { error: 'ONLY_HOST_CAN_CONFIGURE' };

    if (payload.maxPlayers != null) {
      const nextMax = Math.max(2, Math.min(4, Number(payload.maxPlayers)));
      this.maxPlayers = nextMax;
      if (this.captainIndex >= this.maxPlayers) this.captainIndex = 0;
    }
    if (payload.captainIndex != null) {
      const ci = Number(payload.captainIndex);
      if (ci >= 0 && ci < this.maxPlayers) {
        this.captainIndex = ci;
      }
    }
    if (payload.isPublic != null) {
      this.isPublic = Boolean(payload.isPublic);
    }
    if (payload.lang) {
      this.lang = normalizeLang(payload.lang);
    }
    if (payload.playerName && String(payload.playerName).trim()) {
      seat.name = String(payload.playerName).trim().slice(0, 20);
    }
    this.touch();
    this.broadcastLobbyUpdate();
    this.notifyDirectory();
    return { ok: true };
  }

  startMatch(seat) {
    if (this.started) return { error: 'MATCH_ALREADY_STARTED' };
    if (seat.seatId !== this.hostSeatId) return { error: 'ONLY_HOST_CAN_START' };

    const activeSeats = this.getActiveSeats();
    const names = activeSeats.map((s) => s.name);
    const isAI = activeSeats.map((s) => {
      const aiControlled = !s.isHumanJoined || !s.connected;
      s.isAI = aiControlled;
      s.aiTakeover = aiControlled;
      return aiControlled;
    });

    this.started = true;
    this.touch();
    // 遊戲開始後立即從公開大廳移除
    this.notifyDirectory();

    this.engine.startGame({
      playerCount: this.maxPlayers,
      names,
      isAI,
      captainIndex: this.captainIndex,
    });

    const st = this.engine.getState();
    if (st) {
      st.handHidden = false;
      st.pendingModals = (st.pendingModals || []).filter((m) => m.type !== 'turn_handoff');
    }
    this.broadcastStateSync();
    return { ok: true };
  }

  buildLobbyPayload() {
    return {
      roomCode: this.roomCode,
      hostSeatId: this.hostSeatId,
      maxPlayers: this.maxPlayers,
      captainIndex: this.captainIndex,
      isPublic: this.isPublic,
      quickMatch: this.quickMatch,
      lang: this.lang,
      createdAt: this.createdAt,
      waitStartedAt: this.waitStartedAt,
      aiTakeoverWaitSec: QUICK_MATCH_AI_WAIT_SEC,
      started: this.started,
      protocolVersion: PROTOCOL_VERSION,
      seats: this.getActiveSeats().map((s) => ({
        seatIndex: s.seatIndex,
        seatId: s.seatId,
        name: s.name,
        isHumanJoined: s.isHumanJoined,
        isAI: !s.isHumanJoined || s.aiTakeover,
        aiTakeover: s.aiTakeover,
        connected: s.connected,
        isHost: s.seatId === this.hostSeatId,
        isCaptain: s.seatIndex === this.captainIndex,
      })),
    };
  }

  buildSnapshotForSeat(seatId) {
    return buildPublicAndPrivateSnapshot(
      this.engine.getState(),
      this.buildLobbyPayload(),
      this.seats,
      seatId,
      this.seq
    );
  }

  sendToSeat(seatId, msg) {
    const seat = this.getSeatById(seatId);
    if (seat && seat.socket && seat.connected) {
      seat.socket.send(msg);
    }
  }

  broadcast(msg, excludeSeatId = null) {
    for (const seat of this.getActiveSeats()) {
      if (excludeSeatId && seat.seatId === excludeSeatId) continue;
      if (seat.socket && seat.connected) {
        seat.socket.send(msg);
      }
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
    for (const seat of this.getActiveSeats()) {
      if (seat.socket && seat.connected) {
        seat.socket.send({
          type: 'STATE_SYNC',
          ...this.buildSnapshotForSeat(seat.seatId),
        });
      }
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

  handleAction(ws, msg) {
    const seat = this.getSeatBySocket(ws);
    if (!seat) {
      ws.send({ type: 'ERROR', code: 'NOT_IN_ROOM', message: 'Not seated in this room.' });
      return;
    }
    this.touch();

    if (msg.type === 'CONFIGURE_ROOM') {
      const res = this.configureLobby(seat, msg.payload || msg);
      if (res.error) ws.send({ type: 'ERROR', code: res.error });
      return;
    }
    if (msg.type === 'START_GAME' || msg.type === 'START_MATCH') {
      const res = this.startMatch(seat);
      if (res.error) ws.send({ type: 'ERROR', code: res.error });
      return;
    }

    const res = dispatchAuthoritativeGameAction({
      engine: this.engine,
      ai: this.ai,
      seat,
      msg,
    });
    if (res && res.error) {
      ws.send({ type: 'ERROR', code: res.error, message: res.message || res.error });
    }
  }

  destroy() {
    this.destroyed = true;
    try {
      this.ai.stop();
    } catch (e) {
      // ignore
    }
    for (const s of this.seats) {
      if (s.disconnectTimer) clearTimeout(s.disconnectTimer);
    }
  }
}

class RoomRegistry {
  constructor() {
    this.rooms = new Map();
    this.lobbySubscribers = new Set();
    this._cleanupTimer = setInterval(() => this._pruneIdleRooms(), 5 * 60 * 1000);
    if (this._cleanupTimer.unref) this._cleanupTimer.unref();
  }

  listPublicRooms(preferredLang = null) {
    const summaries = [];
    for (const room of this.rooms.values()) {
      summaries.push(room.getPublicSummary());
    }
    return filterAndSortPublicRooms(summaries, preferredLang);
  }

  broadcastPublicRooms() {
    const rooms = this.listPublicRooms();
    for (const ws of this.lobbySubscribers) {
      ws.send({
        type: 'PUBLIC_ROOMS_UPDATE',
        rooms,
        serverTime: Date.now(),
      });
    }
  }

  createRoom(ws, payload = {}) {
    const requestedCode = String(payload.roomCode || '').trim().toUpperCase();
    const code =
      /^[A-Z0-9]{6}$/.test(requestedCode) && !this.rooms.has(requestedCode)
        ? requestedCode
        : generateRoomCode(this.rooms);

    const room = new RoomSession(code, {
      maxPlayers: payload.maxPlayers || 4,
      isPublic: Boolean(payload.isPublic),
      quickMatch: Boolean(payload.quickMatch),
      lang: normalizeLang(payload.lang),
      onDirectoryChanged: () => this.broadcastPublicRooms(),
    });
    const hostSeat = room.addPlayerToSeat(ws, room.seats[0], payload.playerName, true);
    this.rooms.set(code, room);
    if (room.isPublic) {
      this.broadcastPublicRooms();
    }
    return { room, seat: hostSeat };
  }

  allocateRoomCode() {
    return generateRoomCode(this.rooms);
  }

  findQuickMatchTarget(lang) {
    const summaries = [];
    for (const room of this.rooms.values()) {
      summaries.push(room.getPublicSummary());
    }
    return pickQuickMatchRoom(summaries, lang);
  }

  quickMatchPlayer(ws, payload = {}) {
    const targetLang = normalizeLang(payload.lang);
    const matchedSummary = this.findQuickMatchTarget(targetLang);
    if (matchedSummary) {
      const targetRoom = this.getRoom(matchedSummary.roomCode);
      if (targetRoom && !targetRoom.started) {
        const res = targetRoom.joinNewPlayer(ws, payload.playerName);
        if (!res.error) {
          return { mode: 'joined', room: targetRoom, seat: res.seat };
        }
      }
    }
    const created = this.createRoom(ws, {
      playerName: payload.playerName,
      maxPlayers: payload.maxPlayers || 4,
      isPublic: true,
      quickMatch: true,
      lang: targetLang,
    });
    return { mode: 'created', room: created.room, seat: created.seat };
  }

  getRoom(code) {
    if (!code) return null;
    return this.rooms.get(String(code).trim().toUpperCase()) || null;
  }

  attachSocketHandler(ws) {
    let boundRoom = null;
    this.lobbySubscribers.add(ws);

    ws.on('message', (rawText) => {
      let msg;
      try {
        msg = JSON.parse(rawText);
      } catch (e) {
        ws.send({ type: 'ERROR', code: 'INVALID_JSON', message: 'Malformed JSON frame.' });
        return;
      }
      if (!msg || typeof msg.type !== 'string') return;

      if (msg.type === 'PING') {
        ws.send({ type: 'PONG', ts: msg.ts || Date.now(), serverTime: Date.now() });
        return;
      }

      if (msg.type === 'LIST_PUBLIC_ROOMS') {
        this.lobbySubscribers.add(ws);
        ws.send({
          type: 'PUBLIC_ROOMS_LIST',
          rooms: this.listPublicRooms(msg.lang || null),
          serverTime: Date.now(),
        });
        return;
      }

      if (msg.type === 'QUICK_MATCH') {
        if (boundRoom) {
          boundRoom.leaveSeat(ws);
          boundRoom = null;
        }
        const matchRes = this.quickMatchPlayer(ws, msg);
        boundRoom = matchRes.room;
        this.lobbySubscribers.delete(ws);
        ws.send({
          type: matchRes.mode === 'created' ? 'ROOM_CREATED' : 'ROOM_JOINED',
          quickMatched: true,
          roomCode: matchRes.room.roomCode,
          seatId: matchRes.seat.seatId,
          seatToken: matchRes.seat.seatToken,
          isHost: matchRes.seat.seatId === matchRes.room.hostSeatId,
          room: matchRes.room.buildLobbyPayload(),
        });
        return;
      }

      if (msg.type === 'CREATE_ROOM') {
        if (boundRoom) {
          boundRoom.leaveSeat(ws);
          boundRoom = null;
        }
        const { room, seat } = this.createRoom(ws, msg);
        boundRoom = room;
        this.lobbySubscribers.delete(ws);
        ws.send({
          type: 'ROOM_CREATED',
          roomCode: room.roomCode,
          seatId: seat.seatId,
          seatToken: seat.seatToken,
          isHost: true,
          room: room.buildLobbyPayload(),
        });
        return;
      }

      if (msg.type === 'JOIN_ROOM') {
        const room = this.getRoom(msg.roomCode);
        if (!room) {
          ws.send({ type: 'ERROR', code: 'ROOM_NOT_FOUND', message: 'Room code not found.' });
          return;
        }
        if (boundRoom && boundRoom !== room) boundRoom.leaveSeat(ws);
        const res = room.joinNewPlayer(ws, msg.playerName);
        if (res.error) {
          ws.send({ type: 'ERROR', code: res.error, message: res.error });
          return;
        }
        boundRoom = room;
        this.lobbySubscribers.delete(ws);
        ws.send({
          type: 'ROOM_JOINED',
          roomCode: room.roomCode,
          seatId: res.seat.seatId,
          seatToken: res.seat.seatToken,
          isHost: res.seat.seatId === room.hostSeatId,
          room: room.buildLobbyPayload(),
        });
        if (room.started) {
          ws.send({
            type: 'STATE_SYNC',
            ...room.buildSnapshotForSeat(res.seat.seatId),
          });
        }
        return;
      }

      if (msg.type === 'RECONNECT_SEAT') {
        const room = this.getRoom(msg.roomCode);
        if (!room) {
          ws.send({ type: 'ERROR', code: 'ROOM_NOT_FOUND', message: 'Room expired or not found.' });
          return;
        }
        const res = room.reconnectSeat(ws, msg.seatToken);
        if (res.error) {
          ws.send({ type: 'ERROR', code: res.error, message: res.error });
          return;
        }
        boundRoom = room;
        this.lobbySubscribers.delete(ws);
        ws.send({
          type: 'ROOM_JOINED',
          reconnected: true,
          roomCode: room.roomCode,
          seatId: res.seat.seatId,
          seatToken: res.seat.seatToken,
          isHost: res.seat.seatId === room.hostSeatId,
          room: room.buildLobbyPayload(),
        });
        if (room.started) {
          ws.send({
            type: 'STATE_SYNC',
            ...room.buildSnapshotForSeat(res.seat.seatId),
          });
        }
        return;
      }

      if (msg.type === 'LEAVE_ROOM') {
        if (boundRoom) {
          boundRoom.leaveSeat(ws);
          boundRoom = null;
        }
        this.lobbySubscribers.add(ws);
        ws.send({ type: 'LEFT_ROOM' });
        ws.send({
          type: 'PUBLIC_ROOMS_LIST',
          rooms: this.listPublicRooms(),
          serverTime: Date.now(),
        });
        return;
      }

      if (!boundRoom) {
        ws.send({ type: 'ERROR', code: 'NO_ROOM_BOUND', message: 'Join or create a room first.' });
        return;
      }

      boundRoom.handleAction(ws, msg);
    });

    ws.on('close', () => {
      this.lobbySubscribers.delete(ws);
      if (boundRoom) {
        boundRoom.handleDisconnect(ws);
        boundRoom = null;
      }
    });
  }

  _pruneIdleRooms() {
    const now = Date.now();
    let changed = false;
    for (const [code, room] of this.rooms.entries()) {
      if (room.getConnectedHumanCount() === 0 && now - room.lastActivityAt > ROOM_IDLE_TTL_MS) {
        room.destroy();
        this.rooms.delete(code);
        changed = true;
      }
    }
    if (changed) this.broadcastPublicRooms();
  }

  getStats() {
    return {
      protocolVersion: PROTOCOL_VERSION,
      activeRooms: this.rooms.size,
      publicWaitingRooms: this.listPublicRooms().length,
    };
  }
}

module.exports = {
  PROTOCOL_VERSION,
  QUICK_MATCH_AI_WAIT_SEC,
  RoomSession,
  RoomRegistry,
  generateRoomCode,
};
