/**
 * 《1951：被詛咒的麵包》（1951: The Cursed Bread）
 * 前端 WebSocket 即時聯機客戶端（支援 6 碼房間碼、seatToken 斷線重連與 Steam/Cloudflare wss:// 端點）
 *
 * 端點解析優先順序：
 * 1. window.WS_SERVER_URL（供 Steam Electron / Tauri 或宿主頁面注入）
 * 2. <meta name="ws-server-url" content="wss://...">
 * 3. 網址查詢參數 ?ws=wss://...
 * 4. localStorage('cursed_bread_ws_url')
 * 5. 本機自動推導 ws(s)://<location.host>/ws
 */

const NetClient = (() => {
  const SESSION_STORAGE_KEY = 'cursed_bread_net_session';
  const WS_URL_STORAGE_KEY = 'cursed_bread_ws_url';
  const PING_INTERVAL_MS = 20000;

  let socket = null;
  let pingTimer = null;
  let reconnectTimer = null;
  let reconnectAttempts = 0;
  let manualDisconnect = false;
  let pendingQueue = [];

  const listeners = new Set();

  const netState = {
    status: 'disconnected', // disconnected | connecting | connected | reconnecting | error
    wsUrl: '',
    roomCode: null,
    seatId: null,
    seatToken: null,
    isHost: false,
    room: null, // LOBBY_UPDATE / STATE_SYNC.room
    lastSeq: 0,
    lastError: null,
    inMatch: false,
    inviteCodeFromUrl: null,
  };

  function resolveWsUrl(overrideUrl = null) {
    if (overrideUrl && String(overrideUrl).trim()) {
      return String(overrideUrl).trim();
    }
    if (typeof window !== 'undefined' && typeof window.WS_SERVER_URL === 'string' && window.WS_SERVER_URL.trim()) {
      return window.WS_SERVER_URL.trim();
    }
    if (typeof document !== 'undefined') {
      const meta = document.querySelector('meta[name="ws-server-url"]');
      if (meta && meta.content && meta.content.trim()) {
        return meta.content.trim();
      }
    }
    try {
      const params = new URLSearchParams(window.location.search);
      const qWs = params.get('ws');
      if (qWs && qWs.trim()) return qWs.trim();
    } catch (e) {
      // ignore
    }
    try {
      const savedUrl = localStorage.getItem(WS_URL_STORAGE_KEY);
      if (savedUrl && savedUrl.trim()) return savedUrl.trim();
    } catch (e) {
      // ignore
    }
    if (typeof window !== 'undefined' && window.location && /^https?:$/.test(window.location.protocol)) {
      const host = window.location.host || 'localhost:8080';
      const proto = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
      return `${proto}//${host}/ws`;
    }
    return 'ws://localhost:8080/ws';
  }

  function setCustomWsUrl(url) {
    const trimmed = String(url || '').trim();
    try {
      if (trimmed) {
        localStorage.setItem(WS_URL_STORAGE_KEY, trimmed);
      } else {
        localStorage.removeItem(WS_URL_STORAGE_KEY);
      }
    } catch (e) {
      // ignore
    }
    netState.wsUrl = resolveWsUrl();
    notify();
  }

  function loadSavedSession() {
    try {
      const raw = localStorage.getItem(SESSION_STORAGE_KEY);
      if (!raw) return null;
      const parsed = JSON.parse(raw);
      if (!parsed || !parsed.roomCode || !parsed.seatToken) return null;
      // 超過 6 小時自動視為過期
      if (parsed.savedAt && Date.now() - parsed.savedAt > 6 * 60 * 60 * 1000) {
        localStorage.removeItem(SESSION_STORAGE_KEY);
        return null;
      }
      return parsed;
    } catch (e) {
      return null;
    }
  }

  function saveSession(extra = {}) {
    if (!netState.roomCode || !netState.seatToken) return;
    try {
      const payload = {
        roomCode: netState.roomCode,
        seatId: netState.seatId,
        seatToken: netState.seatToken,
        isHost: netState.isHost,
        wsUrl: netState.wsUrl,
        playerName: extra.playerName || '',
        savedAt: Date.now(),
      };
      localStorage.setItem(SESSION_STORAGE_KEY, JSON.stringify(payload));
    } catch (e) {
      // ignore
    }
  }

  function clearSavedSession() {
    try {
      localStorage.removeItem(SESSION_STORAGE_KEY);
    } catch (e) {
      // ignore
    }
  }

  function readInviteFromUrl() {
    try {
      const params = new URLSearchParams(window.location.search);
      const rc = (params.get('room') || '').trim().toUpperCase();
      if (/^[A-Z0-9]{6}$/.test(rc)) return rc;
    } catch (e) {
      // ignore
    }
    return null;
  }

  netState.wsUrl = resolveWsUrl();
  netState.inviteCodeFromUrl = readInviteFromUrl();

  function getSnapshot() {
    return {
      ...netState,
      savedSession: loadSavedSession(),
    };
  }

  function notify() {
    const snap = getSnapshot();
    listeners.forEach((fn) => {
      try {
        fn(snap);
      } catch (err) {
        console.error('[NetClient] listener error:', err);
      }
    });
  }

  function subscribe(fn) {
    listeners.add(fn);
    return () => listeners.delete(fn);
  }

  function clearTimers() {
    if (pingTimer) {
      clearInterval(pingTimer);
      pingTimer = null;
    }
    if (reconnectTimer) {
      clearTimeout(reconnectTimer);
      reconnectTimer = null;
    }
  }

  function buildTargetUrl(roomCodeHint = null) {
    const base = resolveWsUrl();
    if (!roomCodeHint) return base;
    try {
      const u = new URL(base);
      if (!u.searchParams.has('room')) {
        u.searchParams.set('room', roomCodeHint);
      }
      return u.toString();
    } catch (e) {
      return base;
    }
  }

  function ensureConnected(roomCodeHint = null) {
    return new Promise((resolve, reject) => {
      if (socket && socket.readyState === WebSocket.OPEN) {
        resolve(socket);
        return;
      }

      manualDisconnect = false;
      clearTimers();
      if (socket) {
        try {
          socket.close();
        } catch (e) {
          // ignore
        }
        socket = null;
      }

      const targetUrl = buildTargetUrl(roomCodeHint || netState.roomCode);
      netState.wsUrl = resolveWsUrl();
      netState.status = reconnectAttempts > 0 ? 'reconnecting' : 'connecting';
      netState.lastError = null;
      notify();

      let settled = false;
      let ws;
      try {
        ws = new WebSocket(targetUrl);
      } catch (err) {
        netState.status = 'error';
        netState.lastError = 'WS_CONNECT_FAILED';
        notify();
        reject(err);
        return;
      }

      socket = ws;

      const openTimeout = setTimeout(() => {
        if (!settled) {
          settled = true;
          try {
            ws.close();
          } catch (e) {
            // ignore
          }
          netState.status = 'error';
          netState.lastError = 'WS_TIMEOUT';
          notify();
          reject(new Error('WebSocket connection timeout'));
        }
      }, 6500);

      ws.addEventListener('open', () => {
        clearTimeout(openTimeout);
        reconnectAttempts = 0;
        netState.status = 'connected';
        netState.lastError = null;
        startHeartbeat();
        flushPendingQueue();
        notify();
        if (!settled) {
          settled = true;
          resolve(ws);
        }
      });

      ws.addEventListener('message', (evt) => {
        handleIncoming(evt.data);
      });

      ws.addEventListener('error', () => {
        if (!settled) {
          clearTimeout(openTimeout);
          settled = true;
          netState.status = 'error';
          netState.lastError = 'WS_CONNECT_FAILED';
          notify();
          reject(new Error('WebSocket connection error'));
        }
      });

      ws.addEventListener('close', () => {
        clearTimeout(openTimeout);
        if (socket === ws) socket = null;
        if (pingTimer) {
          clearInterval(pingTimer);
          pingTimer = null;
        }
        if (manualDisconnect) {
          netState.status = 'disconnected';
          notify();
          return;
        }
        if (netState.roomCode && netState.seatToken) {
          scheduleAutoReconnect();
        } else {
          netState.status = 'disconnected';
          notify();
        }
      });
    });
  }

  function startHeartbeat() {
    if (pingTimer) clearInterval(pingTimer);
    pingTimer = setInterval(() => {
      if (socket && socket.readyState === WebSocket.OPEN) {
        rawSend({ type: 'PING', ts: Date.now() });
      }
    }, PING_INTERVAL_MS);
  }

  function scheduleAutoReconnect() {
    if (reconnectTimer || manualDisconnect) return;
    if (!netState.roomCode || !netState.seatToken) return;
    reconnectAttempts += 1;
    const delayMs = Math.min(6000, 900 * Math.pow(1.6, reconnectAttempts - 1));
    netState.status = 'reconnecting';
    notify();

    reconnectTimer = setTimeout(async () => {
      reconnectTimer = null;
      if (manualDisconnect || !netState.roomCode || !netState.seatToken) return;
      try {
        await ensureConnected(netState.roomCode);
        rawSend({
          type: 'RECONNECT_SEAT',
          roomCode: netState.roomCode,
          seatToken: netState.seatToken,
        });
      } catch (e) {
        if (reconnectAttempts < 8 && !manualDisconnect) {
          scheduleAutoReconnect();
        } else {
          netState.status = 'error';
          netState.lastError = 'RECONNECT_FAILED';
          notify();
        }
      }
    }, delayMs);
  }

  function rawSend(obj) {
    if (socket && socket.readyState === WebSocket.OPEN) {
      socket.send(JSON.stringify(obj));
      return true;
    }
    return false;
  }

  function flushPendingQueue() {
    if (!pendingQueue.length) return;
    const items = pendingQueue.slice();
    pendingQueue = [];
    for (const item of items) {
      rawSend(item);
    }
  }

  function sendPacket(obj) {
    if (!rawSend(obj)) {
      pendingQueue.push(obj);
      if (netState.roomCode && netState.seatToken) {
        scheduleAutoReconnect();
      }
    }
  }

  // 將伺服器拆分的 publicState + privateState 重組為前端 GameEngine 相容快照
  function mergeRemoteSnapshot(msg) {
    const pub = msg.publicState;
    const priv = msg.privateState || {};
    if (!pub) return null;

    const mySeatId = priv.seatId || netState.seatId;
    const players = (pub.players || []).map((p) => {
      if (p.id === mySeatId) {
        return {
          ...p,
          hand: Array.isArray(priv.hand) ? priv.hand : [],
          handCount: Array.isArray(priv.hand) ? priv.hand.length : p.handCount || 0,
          roleId: priv.roleId || p.roleId,
        };
      }
      return {
        ...p,
        hand: [],
      };
    });

    const pendingModals = [
      ...(Array.isArray(pub.sharedModals) ? pub.sharedModals : []),
      ...(Array.isArray(priv.personalModals) ? priv.personalModals : []),
    ];

    // 建立相容 deck 佔位長度（前端僅讀取 deck.length 顯示牌庫張數，不洩漏牌序）
    const deckPlaceholder = new Array(Math.max(0, Number(pub.deckCount) || 0));

    return {
      phase: pub.phase,
      round: pub.round,
      stage: pub.stage,
      unlockedStages: Array.isArray(pub.unlockedStages) ? pub.unlockedStages : [1],
      stage1Submitted: Boolean(pub.stage1Submitted),
      stage1CluesGained: pub.stage1CluesGained || 0,
      identitiesDealt: Boolean(pub.identitiesDealt),
      lockdownRoundsLeft: pub.lockdownRoundsLeft || 0,
      activePlayerIndex: pub.activePlayerIndex,
      turnOrderCount: pub.turnOrderCount || 0,
      deck: deckPlaceholder,
      deckCount: Number(pub.deckCount) || 0,
      deckExhaustCount: pub.deckExhaustCount || 0,
      discardPile: pub.discardPile || [],
      locations: pub.locations || {},
      activeRoll: pub.activeRoll || null,
      lastRollSummary: pub.lastRollSummary || null,
      clueRequest: priv.clueRequest || null,
      clueRequestDeclinedRound: pub.clueRequestDeclinedRound || {},
      ending: pub.ending || null,
      endingReason: pub.endingReason || '',
      captainGuesses: pub.captainGuesses || {},
      captainGuessesLocked: Boolean(pub.captainGuessesLocked),
      cultistVictoryAchieved: Boolean(pub.cultistVictoryAchieved),
      cultistKillOverrides: pub.cultistKillOverrides || {},
      logs: pub.logs || [],
      players,
      pendingModals,
      weaknessReveal: priv.weaknessReveal || null,
      weaknessQueue: [],
      weaknessBannerMeta: pub.weaknessBannerMeta || null,
      handHidden: false,
      isRemote: true,
      roomCode: netState.roomCode,
      mySeatId,
    };
  }

  function enableEngineRemoteBridge() {
    if (typeof GameEngine === 'undefined' || typeof GameEngine.setRemoteMode !== 'function') return;
    if (typeof window !== 'undefined' && netState.seatId) {
      window.__CURSED_BREAD_VIEWER_ID__ = netState.seatId;
    }
    GameEngine.setRemoteMode(true, {
      sendAction: (type, payload = {}) => {
        sendPacket({ type, ...payload });
      },
      getSeatId: () => netState.seatId,
      getRoomCode: () => netState.roomCode,
    });
  }

  function disableEngineRemoteBridge() {
    if (typeof GameEngine !== 'undefined' && typeof GameEngine.setRemoteMode === 'function') {
      GameEngine.setRemoteMode(false, null);
    }
    if (typeof window !== 'undefined') {
      window.__CURSED_BREAD_VIEWER_ID__ = null;
    }
  }

  function handleIncoming(rawData) {
    let msg;
    try {
      msg = JSON.parse(rawData);
    } catch (e) {
      return;
    }
    if (!msg || typeof msg.type !== 'string') return;

    switch (msg.type) {
      case 'PONG':
        return;

      case 'ROOM_CREATED':
      case 'ROOM_JOINED': {
        netState.roomCode = msg.roomCode;
        netState.seatId = msg.seatId;
        netState.seatToken = msg.seatToken;
        netState.isHost = Boolean(msg.isHost);
        netState.room = msg.room || netState.room;
        netState.inMatch = Boolean(msg.room && msg.room.started);
        netState.lastError = null;
        const mySeat = netState.room && netState.room.seats
          ? netState.room.seats.find((s) => s.seatId === netState.seatId)
          : null;
        saveSession({ playerName: mySeat ? mySeat.name : '' });
        enableEngineRemoteBridge();
        notify();
        return;
      }

      case 'LOBBY_UPDATE': {
        netState.room = msg.room;
        netState.lastSeq = msg.seq || netState.lastSeq;
        if (msg.room && netState.seatId) {
          netState.isHost = msg.room.hostSeatId === netState.seatId;
          netState.inMatch = Boolean(msg.room.started);
        }
        notify();
        return;
      }

      case 'STATE_SYNC': {
        if (msg.room) {
          netState.room = msg.room;
          netState.inMatch = Boolean(msg.room.started);
          if (netState.seatId) {
            netState.isHost = msg.room.hostSeatId === netState.seatId;
          }
        }
        netState.lastSeq = msg.seq || netState.lastSeq;
        enableEngineRemoteBridge();
        const merged = mergeRemoteSnapshot(msg);
        if (merged && typeof GameEngine !== 'undefined' && typeof GameEngine.applyRemoteSnapshot === 'function') {
          GameEngine.applyRemoteSnapshot(merged);
        }
        notify();
        return;
      }

      case 'WEAKNESS_DRAWN': {
        // 僅抽牌者本人會收到此事件：觸發阻斷確認與恐怖音效（實際確認窗由 STATE_SYNC 的 privateState.weaknessReveal 呈現）
        if (typeof GameEngine !== 'undefined' && typeof GameEngine.dispatchRemoteEvent === 'function' && msg.event) {
          GameEngine.dispatchRemoteEvent({ ...msg.event, type: 'weakness_human_drawn' });
        }
        return;
      }

      case 'WEAKNESS_OBSERVER_NOTICE': {
        // 非抽牌者與 AI 弱點抽牌：僅顯示非阻斷預覽與輕微提示音，絕不顯示確認鍵
        if (typeof GameEngine !== 'undefined' && typeof GameEngine.dispatchRemoteEvent === 'function' && msg.event) {
          GameEngine.dispatchRemoteEvent({ ...msg.event, type: 'weakness_observer_notice' });
        }
        return;
      }

      case 'ROOM_EVENT': {
        if (typeof GameEngine !== 'undefined' && typeof GameEngine.dispatchRemoteEvent === 'function' && msg.event) {
          GameEngine.dispatchRemoteEvent(msg.event);
        }
        return;
      }

      case 'SEAT_STATUS': {
        if (msg.room) {
          netState.room = msg.room;
        }
        if (typeof GameEngine !== 'undefined' && typeof GameEngine.dispatchRemoteEvent === 'function') {
          const textKey =
            msg.status === 'reconnected'
              ? 'net.toastReconnected'
              : msg.status === 'disconnected'
              ? 'net.toastDisconnected'
              : msg.status === 'ai_takeover'
              ? 'net.toastAiTakeover'
              : 'net.toastJoined';
          const text = typeof I18N !== 'undefined' ? I18N.t(textKey, { name: msg.name || msg.seatId }) : `${msg.name} ${msg.status}`;
          GameEngine.dispatchRemoteEvent({
            type: 'action_toast',
            text,
            tone: msg.status === 'disconnected' ? 'danger' : 'gold',
          });
        }
        notify();
        return;
      }

      case 'LEFT_ROOM': {
        disconnectAndReset({ clearSession: true });
        return;
      }

      case 'ERROR': {
        netState.lastError = msg.code || 'SERVER_ERROR';
        if (msg.code === 'ROOM_NOT_FOUND' || msg.code === 'INVALID_SEAT_TOKEN') {
          clearSavedSession();
          netState.roomCode = null;
          netState.seatId = null;
          netState.seatToken = null;
          netState.room = null;
          netState.inMatch = false;
          disableEngineRemoteBridge();
        }
        if (typeof GameEngine !== 'undefined' && typeof GameEngine.dispatchRemoteEvent === 'function') {
          const errText =
            typeof I18N !== 'undefined'
              ? I18N.t(`net.err.${msg.code}`, {}, msg.message || msg.code)
              : msg.message || msg.code;
          GameEngine.dispatchRemoteEvent({
            type: 'action_toast',
            text: `⚠️ ${errText}`,
            tone: 'danger',
          });
        }
        notify();
        return;
      }
    }
  }

  async function createRoom({ playerName, maxPlayers = 4 } = {}) {
    netState.lastError = null;
    await ensureConnected();
    rawSend({
      type: 'CREATE_ROOM',
      playerName: playerName || '',
      maxPlayers,
    });
  }

  async function joinRoom({ roomCode, playerName } = {}) {
    const cleanCode = String(roomCode || '').trim().toUpperCase();
    if (!/^[A-Z0-9]{6}$/.test(cleanCode)) {
      netState.lastError = 'INVALID_ROOM_CODE';
      notify();
      return false;
    }
    netState.lastError = null;
    await ensureConnected(cleanCode);
    rawSend({
      type: 'JOIN_ROOM',
      roomCode: cleanCode,
      playerName: playerName || '',
    });
    return true;
  }

  async function reconnectSavedSession(sessionOverride = null) {
    const sess = sessionOverride || loadSavedSession();
    if (!sess || !sess.roomCode || !sess.seatToken) return false;
    netState.roomCode = sess.roomCode;
    netState.seatId = sess.seatId;
    netState.seatToken = sess.seatToken;
    netState.isHost = Boolean(sess.isHost);
    netState.lastError = null;
    await ensureConnected(sess.roomCode);
    rawSend({
      type: 'RECONNECT_SEAT',
      roomCode: sess.roomCode,
      seatToken: sess.seatToken,
    });
    return true;
  }

  function configureRoom(payload) {
    sendPacket({ type: 'CONFIGURE_ROOM', ...payload });
  }

  function startMatch() {
    sendPacket({ type: 'START_MATCH' });
  }

  function leaveRoom() {
    if (socket && socket.readyState === WebSocket.OPEN) {
      rawSend({ type: 'LEAVE_ROOM' });
    }
    disconnectAndReset({ clearSession: true });
  }

  function disconnectAndReset({ clearSession = false } = {}) {
    manualDisconnect = true;
    clearTimers();
    pendingQueue = [];
    if (socket) {
      try {
        socket.close(1000, 'Client left room');
      } catch (e) {
        // ignore
      }
      socket = null;
    }
    if (clearSession) clearSavedSession();
    netState.status = 'disconnected';
    netState.roomCode = null;
    netState.seatId = null;
    netState.seatToken = null;
    netState.isHost = false;
    netState.room = null;
    netState.inMatch = false;
    netState.lastError = null;
    disableEngineRemoteBridge();
    notify();
  }

  function isOnlineActive() {
    return Boolean(netState.roomCode && netState.seatId && netState.inMatch);
  }

  function isInLobby() {
    return Boolean(netState.roomCode && netState.seatId && !netState.inMatch);
  }

  function getSeatId() {
    return netState.seatId;
  }

  function getRoomCode() {
    return netState.roomCode;
  }

  return {
    SESSION_STORAGE_KEY,
    WS_URL_STORAGE_KEY,
    resolveWsUrl,
    setCustomWsUrl,
    subscribe,
    getSnapshot,
    loadSavedSession,
    clearSavedSession,
    createRoom,
    joinRoom,
    reconnectSavedSession,
    configureRoom,
    startMatch,
    leaveRoom,
    disconnectAndReset,
    sendPacket,
    isOnlineActive,
    isInLobby,
    getSeatId,
    getRoomCode,
  };
})();
