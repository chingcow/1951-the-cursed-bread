/**
 * 《1951：被詛咒的麵包》（1951: The Cursed Bread）
 * 權威房間與同步核心（6 碼房間碼 ＋ publicState / privateStateBySeat 拆分）
 *
 * 設計重點：
 * 1. 每個 6 碼房間在獨立 VM 沙盒內持有專屬 GameEngine + GameAI 實例，
 *    與單機／離線模式共用完全同一份規則（含 3D6 王炸優先判定、古神狂信徒任意調查員死亡達標、弱點卡立即觸發）。
 * 2. 狀態嚴格拆分為：
 *    - publicState：公開場況（階段、地點線索、血量、AP、當前回合者、事件 Log、骰子結果、各席位公開欄位與手牌張數）
 *    - privateStateBySeat[seatId]：私人機密（僅該席位手牌明細、秘密身分卡、僅抽牌者可見的弱點確認彈窗、僅目標席位可見的線索索取／棄牌彈窗）
 * 3. 支援斷線重連（seatToken 持久化復原）、空位與斷線 AI 自動接管。
 */

'use strict';

const fs = require('fs');
const path = require('path');
const vm = require('vm');
const crypto = require('crypto');

const PROTOCOL_VERSION = '1.0.0';
const ROOM_CODE_ALPHABET = '23456789ABCDEFGHJKLMNPQRSTUVWXYZ';
const DISCONNECT_AI_GRACE_MS = 20000;
const ROOM_IDLE_TTL_MS = 2 * 60 * 60 * 1000; // 2 hours

const ROOT_DIR = path.resolve(__dirname, '..');
const SOURCE_FILES = [
  'js/card-images.js',
  'js/i18n.js',
  'js/engine.js',
  'js/ai.js',
];

const cachedSources = SOURCE_FILES.map((rel) => ({
  filename: rel,
  code: fs.readFileSync(path.join(ROOT_DIR, rel), 'utf8'),
}));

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

function createIsolatedEngineRuntime() {
  const storage = new Map();
  const sandbox = {
    console,
    Math,
    Date,
    Set,
    Map,
    JSON,
    Object,
    Array,
    Number,
    String,
    Boolean,
    RegExp,
    Error,
    setTimeout,
    clearTimeout,
    localStorage: {
      getItem: (k) => (storage.has(k) ? storage.get(k) : null),
      setItem: (k, v) => storage.set(k, String(v)),
    },
    document: {
      documentElement: {
        lang: 'zh-Hant',
        classList: { add() {}, remove() {} },
      },
      title: '',
    },
  };
  sandbox.window = sandbox;
  vm.createContext(sandbox);

  for (const src of cachedSources) {
    vm.runInContext(src.code, sandbox, { filename: src.filename });
  }

  return vm.runInContext(
    '({ GameEngine, GameAI, I18N, LOCATION_DEFS, CARD_DEFS, ROLE_DEFS, STAGE_DEFS, ENDING_DEFS })',
    sandbox
  );
}

class RoomSession {
  constructor(roomCode, options = {}) {
    this.roomCode = roomCode;
    this.createdAt = Date.now();
    this.lastActivityAt = Date.now();
    this.maxPlayers = Math.max(2, Math.min(4, Number(options.maxPlayers) || 4));
    this.captainIndex = 0;
    this.hostSeatId = 'p1';
    this.started = false;
    this.seq = 0;
    this.destroyed = false;

    this.runtime = createIsolatedEngineRuntime();
    this.engine = this.runtime.GameEngine;
    this.ai = this.runtime.GameAI;
    this.i18n = this.runtime.I18N;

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

    // 訂閱引擎狀態變更與事件，自動廣播權威拆分狀態
    this.engine.subscribe((state) => {
      if (this.destroyed || !state) return;
      this.lastActivityAt = Date.now();
      // 線上模式各玩家各自螢幕，不需要本機交接遮蔽彈窗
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

  getConnectedHumanCount() {
    return this.getActiveSeats().filter((s) => s.isHumanJoined && s.connected).length;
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
      // 開局後若有空位（原為 AI 接管且無人佔用），允許新玩家熱加入接手該 AI 席位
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
      return { seat: aiOpenSeat };
    }

    const openSeat = this.getActiveSeats().find((s) => !s.isHumanJoined);
    if (!openSeat) {
      return { error: 'ROOM_FULL' };
    }
    this.addPlayerToSeat(ws, openSeat, playerName, false);
    this.broadcastLobbyUpdate();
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
      if (p) {
        p.isAI = false;
      }
    }

    this.touch();
    this.broadcastSeatStatus(seat.seatId, 'reconnected');
    if (this.started) {
      this.broadcastStateSync();
    } else {
      this.broadcastLobbyUpdate();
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
      // 大廳未開局：短暫保留席位供刷新重連，15 秒後若仍未連線才釋出非房主席位
      this.broadcastLobbyUpdate();
      seat.disconnectTimer = setTimeout(() => {
        seat.disconnectTimer = null;
        if (!seat.connected && !this.started && seat.seatId !== this.hostSeatId) {
          seat.isHumanJoined = false;
          seat.isAI = true;
          seat.seatToken = null;
          this.broadcastLobbyUpdate();
        }
      }, 15000);
      if (seat.disconnectTimer.unref) seat.disconnectTimer.unref();
      return;
    }

    this.broadcastSeatStatus(seat.seatId, 'disconnected');
    this.broadcastStateSync();

    // 開局後斷線寬限期：逾時仍未重連由伺服器 AI 暫時代打，避免全房卡死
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
          // 若該斷線玩家正卡在個人弱點確認，AI 接管後自動確認以避免鎖死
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
      // 若房主離開，移交房主給下一個在線真人
      if (seat.seatId === this.hostSeatId) {
        const nextHost = this.getActiveSeats().find((s) => s.isHumanJoined && s.connected);
        if (nextHost) this.hostSeatId = nextHost.seatId;
      }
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
    if (payload.playerName && String(payload.playerName).trim()) {
      seat.name = String(payload.playerName).trim().slice(0, 20);
    }
    if (Array.isArray(payload.seatNames)) {
      for (let i = 0; i < Math.min(this.maxPlayers, payload.seatNames.length); i++) {
        const nm = String(payload.seatNames[i] || '').trim().slice(0, 20);
        if (nm && !this.seats[i].isHumanJoined) {
          this.seats[i].name = nm;
        }
      }
    }
    this.touch();
    this.broadcastLobbyUpdate();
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

    this.engine.startGame({
      playerCount: this.maxPlayers,
      names,
      isAI,
      captainIndex: this.captainIndex,
    });

    // 確保開局後清除任何 turn_handoff 並立刻廣播權威狀態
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

  // 核心：拆分 publicState 與 privateStateBySeat[seatId]
  buildSnapshotForSeat(seatId) {
    const raw = this.engine.getState();
    const lobby = this.buildLobbyPayload();
    if (!raw) {
      return {
        seq: this.seq,
        serverTime: Date.now(),
        room: lobby,
        publicState: null,
        privateState: {
          seatId,
          hand: [],
          roleId: null,
          weaknessReveal: null,
          personalModals: [],
        },
      };
    }

    const revealAllRoles = raw.phase === 'ended' && raw.captainGuessesLocked;

    // 1) publicState（全房共享公開場況，絕不洩漏他人的手牌與秘密身分）
    const publicPlayers = raw.players.map((p, idx) => {
      const seat = this.seats[idx];
      const showRole = p.isCaptain || p.escaped || revealAllRoles;
      return {
        id: p.id,
        index: p.index,
        name: p.name,
        color: p.color,
        isCaptain: p.isCaptain,
        isAI: p.isAI,
        connected: seat ? seat.connected : false,
        aiTakeover: seat ? seat.aiTakeover : false,
        isHumanJoined: seat ? seat.isHumanJoined : false,
        hp: p.hp,
        maxHp: p.maxHp,
        ap: p.ap,
        pendingBonusAp: p.pendingBonusAp,
        apPenaltyNext: p.apPenaltyNext,
        location: p.location,
        clues: p.clues,
        handCount: p.hand.length,
        hand: [], // 私人手牌統一放在 privateState
        roleId: showRole ? p.roleId : null,
        cardsPlayedThisTurn: p.cardsPlayedThisTurn,
        freeMoveThisTurn: p.freeMoveThisTurn,
        freeMoveNextTurn: p.freeMoveNextTurn,
        ignoreRestrictionCharges: p.ignoreRestrictionCharges,
        visionDistorted: p.visionDistorted,
        weaknessShield: p.weaknessShield,
        dead: p.dead,
        escaped: p.escaped,
        deathInfo: p.deathInfo ? { ...p.deathInfo } : null,
        stats: { ...p.stats },
      };
    });

    const sharedModals = (raw.pendingModals || []).filter((m) => m.type === 'stage');

    const publicState = {
      phase: raw.phase,
      round: raw.round,
      stage: raw.stage,
      unlockedStages: [...(raw.unlockedStages || [1])],
      stage1Submitted: Boolean(raw.stage1Submitted),
      stage1CluesGained: raw.stage1CluesGained || 0,
      identitiesDealt: Boolean(raw.identitiesDealt),
      lockdownRoundsLeft: raw.lockdownRoundsLeft || 0,
      activePlayerIndex: raw.activePlayerIndex,
      turnOrderCount: raw.turnOrderCount || 0,
      deckCount: raw.deck.length,
      deckExhaustCount: raw.deckExhaustCount || 0,
      discardPile: raw.discardPile.map((c) => ({ uid: c.uid, cardId: c.cardId })),
      locations: JSON.parse(JSON.stringify(raw.locations || {})),
      activeRoll: raw.activeRoll ? JSON.parse(JSON.stringify(raw.activeRoll)) : null,
      lastRollSummary: raw.lastRollSummary ? { ...raw.lastRollSummary } : null,
      clueRequestDeclinedRound: JSON.parse(JSON.stringify(raw.clueRequestDeclinedRound || {})),
      ending: raw.ending,
      endingReason: raw.endingReason || '',
      captainGuesses: { ...(raw.captainGuesses || {}) },
      captainGuessesLocked: Boolean(raw.captainGuessesLocked),
      cultistVictoryAchieved: Boolean(raw.cultistVictoryAchieved),
      cultistKillOverrides: { ...(raw.cultistKillOverrides || {}) },
      logs: raw.logs.map((l) => ({ ...l })),
      players: publicPlayers,
      sharedModals,
      // 僅公開「有誰正在處理弱點」（不含阻斷確認權限）
      weaknessBannerMeta: raw.weaknessReveal
        ? {
            id: raw.weaknessReveal.id,
            drawerId: raw.weaknessReveal.drawerId,
            drawerName: raw.weaknessReveal.drawerName,
            cardId: raw.weaknessReveal.cardId,
          }
        : null,
    };

    // 2) privateStateBySeat[seatId]（僅送達該席位本人）
    const me = raw.players.find((p) => p.id === seatId);
    const activeClueReq =
      raw.clueRequest && raw.clueRequest.donorId === seatId
        ? JSON.parse(JSON.stringify(raw.clueRequest))
        : null;

    const personalModals = (raw.pendingModals || []).filter((m) => {
      if (m.type === 'stage' || m.type === 'turn_handoff') return false;
      if (m.type === 'clue_request') {
        return Boolean(activeClueReq);
      }
      if (m.type === 'ergot_discard') {
        return Array.isArray(m.playerIds) && m.playerIds[0] === seatId;
      }
      if (m.playerId) {
        return m.playerId === seatId;
      }
      return false;
    });

    // 弱點確認彈窗嚴格隔離：僅抽牌者本人收到 weaknessReveal，其他玩家一律為 null
    const myWeaknessReveal =
      raw.weaknessReveal && !raw.weaknessReveal.drawerIsAI && raw.weaknessReveal.drawerId === seatId
        ? { ...raw.weaknessReveal }
        : null;

    const privateState = {
      seatId,
      hand: me ? me.hand.map((c) => ({ uid: c.uid, cardId: c.cardId })) : [],
      roleId: me ? me.roleId : null,
      clueRequest: activeClueReq,
      weaknessReveal: myWeaknessReveal,
      personalModals: JSON.parse(JSON.stringify(personalModals)),
    };

    return {
      seq: this.seq,
      serverTime: Date.now(),
      room: lobby,
      publicState,
      privateState,
    };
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
      // 抽牌者本人：接收阻斷式確認彈窗與恐怖音效觸發事件
      this.sendToSeat(evt.drawerId, {
        type: 'WEAKNESS_DRAWN',
        isDrawer: true,
        event: evt,
      });
      // 其他所有玩家：僅接收非阻斷式通知與輕提示音，絕不顯示確認鍵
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

    // 其餘公開演出與音效事件廣播給同房玩家（前端音效管理器自動套用冷卻與防重疊）
    this.broadcast({
      type: 'ROOM_EVENT',
      event: evt,
    });
  }

  // 權威動作派發器（驗證席位權限後交由伺服器 GameEngine 結算）
  handleAction(ws, msg) {
    const seat = this.getSeatBySocket(ws);
    if (!seat) {
      ws.send({ type: 'ERROR', code: 'NOT_IN_ROOM', message: 'Not seated in this room.' });
      return;
    }
    this.touch();

    const type = msg.type;
    if (type === 'CONFIGURE_ROOM') {
      const res = this.configureLobby(seat, msg.payload || msg);
      if (res.error) ws.send({ type: 'ERROR', code: res.error });
      return;
    }
    if (type === 'START_MATCH') {
      const res = this.startMatch(seat);
      if (res.error) ws.send({ type: 'ERROR', code: res.error });
      return;
    }

    const st = this.engine.getState();
    if (!st) {
      ws.send({ type: 'ERROR', code: 'MATCH_NOT_STARTED', message: 'Match has not started.' });
      return;
    }

    const active = this.engine.getActivePlayer();
    const isMyTurn = active && active.id === seat.seatId;

    // 1) 非回合限定權限動作
    if (type === 'CONFIRM_WEAKNESS') {
      if (!st.weaknessReveal || st.weaknessReveal.drawerId !== seat.seatId) {
        ws.send({ type: 'ERROR', code: 'NOT_WEAKNESS_DRAWER', message: 'Only the weakness drawer can confirm.' });
        return;
      }
      this.engine.confirmWeaknessReveal();
      return;
    }

    if (type === 'RESPOND_CLUE_REQUEST') {
      if (!st.clueRequest || st.clueRequest.donorId !== seat.seatId) {
        ws.send({ type: 'ERROR', code: 'NOT_CLUE_DONOR' });
        return;
      }
      this.engine.respondClueRequest(Boolean(msg.accept), msg.reason || '');
      return;
    }

    if (type === 'APPLY_ROLL_CARD') {
      // 擲骰者可使用自己的調整卡；任何真人隊友可使用臨場支援卡
      const ownerId = msg.ownerId || seat.seatId;
      if (ownerId !== seat.seatId) {
        ws.send({ type: 'ERROR', code: 'CANNOT_PLAY_OTHER_HAND' });
        return;
      }
      this.engine.applyRollCard(seat.seatId, msg.cardUid, msg.payload || {});
      return;
    }

    if (type === 'SKIP_AI_SUPPORT') {
      this.ai.skipHumanSupportAndContinue();
      return;
    }

    if (type === 'FAST_FORWARD_AI') {
      this.ai.fastForwardCurrentTurn();
      return;
    }

    if (type === 'RESOLVE_MODAL') {
      const sub = msg.modalType;
      if (sub === 'dismiss_stage') {
        this.engine.dismissStageModal();
        return;
      }
      if (sub === 'ergot_discard') {
        const m = st.pendingModals.find((x) => x.type === 'ergot_discard');
        if (!m || m.playerIds[0] !== seat.seatId) {
          ws.send({ type: 'ERROR', code: 'NOT_MODAL_OWNER' });
          return;
        }
        this.engine.resolveErgotDiscard(seat.seatId, msg.cardUid);
        return;
      }
      if (sub === 'inn_peek') {
        const m = st.pendingModals.find((x) => x.type === 'inn_peek');
        if (!m || m.playerId !== seat.seatId) return;
        this.engine.resolveInnPeek(msg.keepUid);
        return;
      }
      if (sub === 'townhall_heal') {
        const m = st.pendingModals.find((x) => x.type === 'townhall_heal');
        if (!m || m.playerId !== seat.seatId) return;
        this.engine.resolveTownhallHeal(msg.targetId);
        return;
      }
      if (sub === 'skip_townhall_heal') {
        const m = st.pendingModals.find((x) => x.type === 'townhall_heal');
        if (!m || m.playerId !== seat.seatId) return;
        this.engine.skipTownhallHeal();
        return;
      }
      if (sub === 'belltower_choice') {
        const m = st.pendingModals.find((x) => x.type === 'belltower_choice');
        if (!m || m.playerId !== seat.seatId) return;
        this.engine.resolveBelltowerChoice(msg.choice);
        return;
      }
      if (sub === 'discard_excess') {
        const m = st.pendingModals.find((x) => x.type === 'discard_excess');
        if (!m || m.playerId !== seat.seatId) return;
        this.engine.resolveExcessDiscard(msg.cardUid);
        return;
      }
      return;
    }

    if (type === 'SET_CAPTAIN_GUESS') {
      const cap = this.engine.getCaptain();
      if (!cap || cap.id !== seat.seatId) return;
      this.engine.setCaptainGuess(msg.targetId, msg.roleId);
      return;
    }

    if (type === 'LOCK_CAPTAIN_GUESSES') {
      const cap = this.engine.getCaptain();
      if (!cap || cap.id !== seat.seatId) return;
      this.engine.lockCaptainGuesses();
      return;
    }

    // 2) 回合行動（必須輪到該席位）
    if (!isMyTurn) {
      ws.send({
        type: 'ERROR',
        code: 'NOT_YOUR_TURN',
        message: `Currently ${active ? active.name : 'another player'}'s turn.`,
      });
      return;
    }

    switch (type) {
      case 'MOVE_PLAYER':
        this.engine.moveActivePlayer(msg.locationId);
        break;
      case 'ROLL_3D6':
        this.engine.startSearchRoll();
        break;
      case 'ROLL_4D6_ALTAR':
        this.engine.startAltarRoll();
        break;
      case 'RESOLVE_ROLL':
        this.engine.resolveActiveRoll();
        break;
      case 'DRAW_CARD': {
        // 支援「冷靜搜查」等抽牌動作或透過合法手牌觸發抽牌
        if (msg.cardUid) {
          this.engine.playActionCard(msg.cardUid, msg.targetId || null, msg.extraChoice || null);
        }
        break;
      }
      case 'PLAY_CARD':
        this.engine.playActionCard(msg.cardUid, msg.targetId || null, msg.extraChoice || null);
        break;
      case 'SUBMIT_CLUES':
        this.engine.requestStageClueSubmission(msg.contributions || {});
        break;
      case 'CANCEL_CLUE_REQUEST':
        this.engine.cancelClueRequest();
        break;
      case 'PICKUP_CLUES':
        this.engine.pickupDroppedClues();
        break;
      case 'CHRONICLER_ESCAPE':
        this.engine.executeChroniclerEscape();
        break;
      case 'END_TURN':
        this.engine.requestEndTurn();
        break;
      default:
        ws.send({ type: 'ERROR', code: 'UNKNOWN_ACTION', message: `Unknown action: ${type}` });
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
    this._cleanupTimer = setInterval(() => this._pruneIdleRooms(), 5 * 60 * 1000);
    if (this._cleanupTimer.unref) this._cleanupTimer.unref();
  }

  createRoom(ws, payload = {}) {
    const code = generateRoomCode(this.rooms);
    const room = new RoomSession(code, {
      maxPlayers: payload.maxPlayers || 4,
    });
    const hostSeat = room.addPlayerToSeat(ws, room.seats[0], payload.playerName, true);
    this.rooms.set(code, room);
    return { room, seat: hostSeat };
  }

  getRoom(code) {
    if (!code) return null;
    return this.rooms.get(String(code).trim().toUpperCase()) || null;
  }

  attachSocketHandler(ws) {
    let boundRoom = null;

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

      if (msg.type === 'CREATE_ROOM') {
        if (boundRoom) boundRoom.leaveSeat(ws);
        const { room, seat } = this.createRoom(ws, msg);
        boundRoom = room;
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
        ws.send({ type: 'LEFT_ROOM' });
        return;
      }

      if (!boundRoom) {
        ws.send({ type: 'ERROR', code: 'NO_ROOM_BOUND', message: 'Join or create a room first.' });
        return;
      }

      boundRoom.handleAction(ws, msg);
    });

    ws.on('close', () => {
      if (boundRoom) {
        boundRoom.handleDisconnect(ws);
        boundRoom = null;
      }
    });
  }

  _pruneIdleRooms() {
    const now = Date.now();
    for (const [code, room] of this.rooms.entries()) {
      if (room.getConnectedHumanCount() === 0 && now - room.lastActivityAt > ROOM_IDLE_TTL_MS) {
        room.destroy();
        this.rooms.delete(code);
      }
    }
  }

  getStats() {
    return {
      protocolVersion: PROTOCOL_VERSION,
      activeRooms: this.rooms.size,
    };
  }
}

module.exports = {
  PROTOCOL_VERSION,
  RoomSession,
  RoomRegistry,
  generateRoomCode,
};
