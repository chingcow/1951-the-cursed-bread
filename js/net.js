/**
 * 《1951：被詛咒的麵包》（1951: The Cursed Bread）
 * 前端 WebSocket 即時聯機客戶端
 *
 * 支援三大連線模式：
 * 1. 私人開房（6 碼邀請碼 ＋ ?room=XXXXXX 邀請連結）
 * 2. 公開房間大廳（LIST_PUBLIC_ROOMS ＋ 即時 PUBLIC_ROOMS_UPDATE）
 * 3. 線上快速配對（QUICK_MATCH：同語言優先，無房自動建立公開房並計時 30 秒 AI 補位開局）
 *
 * 端點解析優先順序（嚴格禁止預設硬編碼連向 *.github.io）：
 * 1. window.WS_SERVER_URL（供 Steam Electron / Tauri 打包注入 wss://）
 * 2. <meta name="ws-server-url" content="wss://...">
 * 3. 網址查詢參數 ?ws=wss://...
 * 4. localStorage('cursed_bread_ws_url')
 * 5. 僅於本機／自架伺服器網域自動推導 ws(s)://<host>/ws；靜態網站（如 github.io）留空並提示填入後端網址
 */

const NetClient = (() => {
  const SESSION_STORAGE_KEY = 'cursed_bread_net_session';
  const WS_URL_STORAGE_KEY = 'cursed_bread_ws_url';
  const PING_INTERVAL_MS = 20000;
  const STATIC_ONLY_HOST_RE = /(^|\.)(github\.io|gitlab\.io|netlify\.app|pages\.dev|vercel\.app|surge\.sh)$/i;

  let socket = null;
  let socketTargetKey = ''; // 'lobby' or 'room:XXXXXX'
  let pingTimer = null;
  let reconnectTimer = null;
  let reconnectAttempts = 0;
  let manualDisconnect = false;
  let switchingSocket = false;
  let pendingQueue = [];
  let quickMatchRetryPayload = null;
  let quickMatchRetried = false;

  const listeners = new Set();

  const netState = {
    status: 'disconnected', // unconfigured | disconnected | connecting | connected | reconnecting | error
    wsUrl: '',
    needsServerUrl: false,
    isStaticHost: false,
    roomCode: null,
    seatId: null,
    seatToken: null,
    isHost: false,
    room: null,
    publicRooms: [],
    publicRoomsLoading: false,
    publicRoomsUpdatedAt: 0,
    lastSeq: 0,
    lastError: null,
    inMatch: false,
    inviteCodeFromUrl: null,
  };

  function isStaticOnlyHost(hostname) {
    if (!hostname) return false;
    return STATIC_ONLY_HOST_RE.test(String(hostname).trim().toLowerCase());
  }

  function isValidWsEndpoint(url) {
    const raw = String(url || '').trim();
    if (!raw) return false;
    try {
      const u = new URL(raw);
      if (u.protocol !== 'ws:' && u.protocol !== 'wss:') return false;
      if (isStaticOnlyHost(u.hostname)) return false;
      return true;
    } catch (e) {
      return false;
    }
  }

  function normalizeWsEndpoint(url) {
    const raw = String(url || '').trim();
    if (!raw) return '';
    try {
      const u = new URL(raw);
      if (u.protocol === 'https:') u.protocol = 'wss:';
      if (u.protocol === 'http:') u.protocol = 'ws:';
      if (!u.pathname || u.pathname === '/') {
        u.pathname = '/ws';
      }
      return u.toString();
    } catch (e) {
      return raw;
    }
  }

  function resolveWsUrl(overrideUrl = null) {
    if (overrideUrl && isValidWsEndpoint(overrideUrl)) {
      return String(overrideUrl).trim();
    }
    if (typeof window !== 'undefined' && typeof window.WS_SERVER_URL === 'string') {
      const cand = window.WS_SERVER_URL.trim();
      if (isValidWsEndpoint(cand)) return cand;
    }
    if (typeof document !== 'undefined') {
      const meta = document.querySelector('meta[name="ws-server-url"]');
      if (meta && meta.content) {
        const cand = meta.content.trim();
        if (isValidWsEndpoint(cand)) return cand;
      }
    }
    try {
      const params = new URLSearchParams(window.location.search);
      const qWs = params.get('ws');
      if (qWs && isValidWsEndpoint(qWs)) return qWs.trim();
    } catch (e) {
      // ignore
    }
    try {
      const savedUrl = localStorage.getItem(WS_URL_STORAGE_KEY);
      if (savedUrl) {
        if (isValidWsEndpoint(savedUrl)) {
          return savedUrl.trim();
        }
        // 清除過去誤存的靜態網域（如 wss://xxx.github.io/ws）
        localStorage.removeItem(WS_URL_STORAGE_KEY);
      }
    } catch (e) {
      // ignore
    }
    if (typeof window !== 'undefined' && window.location && /^https?:$/.test(window.location.protocol)) {
      const hostname = window.location.hostname || '';
      if (isStaticOnlyHost(hostname)) {
        return '';
      }
      const host = window.location.host || 'localhost:8080';
      const proto = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
      return `${proto}//${host}/ws`;
    }
    return '';
  }

  function hasConfiguredEndpoint() {
    return Boolean(resolveWsUrl());
  }

  function syncEndpointMeta() {
    const resolved = resolveWsUrl();
    netState.wsUrl = resolved;
    netState.isStaticHost =
      typeof window !== 'undefined' && window.location ? isStaticOnlyHost(window.location.hostname) : false;
    netState.needsServerUrl = !resolved;
    if (netState.needsServerUrl && netState.status === 'disconnected') {
      netState.status = 'unconfigured';
    } else if (!netState.needsServerUrl && netState.status === 'unconfigured') {
      netState.status = 'disconnected';
    }
  }

  function setCustomWsUrl(url) {
    const raw = String(url || '').trim();
    if (!raw) {
      try {
        localStorage.removeItem(WS_URL_STORAGE_KEY);
      } catch (e) {
        // ignore
      }
      syncEndpointMeta();
      netState.lastError = null;
      notify();
      return { ok: true, cleared: true };
    }

    const normalized = normalizeWsEndpoint(raw);
    if (!isValidWsEndpoint(normalized)) {
      netState.lastError = 'INVALID_WS_URL';
      notify();
      return { ok: false, error: 'INVALID_WS_URL' };
    }

    try {
      localStorage.setItem(WS_URL_STORAGE_KEY, normalized);
    } catch (e) {
      // ignore
    }
    syncEndpointMeta();
    netState.lastError = null;
    // 若先前連往不同端點，重新建立大廳連線
    if (socket && !netState.roomCode) {
      closeSocketQuietly();
    }
    notify();
    return { ok: true, wsUrl: normalized };
  }

  function loadSavedSession() {
    try {
      const raw = localStorage.getItem(SESSION_STORAGE_KEY);
      if (!raw) return null;
      const parsed = JSON.parse(raw);
      if (!parsed || !parsed.roomCode || !parsed.seatToken) return null;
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

  function buildInviteLink(roomCode) {
    const code = String(roomCode || netState.roomCode || '').trim().toUpperCase();
    if (!code || typeof window === 'undefined' || !window.location) return '';
    try {
      const url = new URL(window.location.href);
      url.searchParams.set('room', code);
      const activeWs = resolveWsUrl();
      if (activeWs && netState.isStaticHost) {
        url.searchParams.set('ws', activeWs);
      }
      return url.toString();
    } catch (e) {
      return '';
    }
  }

  syncEndpointMeta();
  netState.inviteCodeFromUrl = readInviteFromUrl();

  function getSnapshot() {
    syncEndpointMeta();
    return {
      ...netState,
      publicRooms: netState.publicRooms.slice(),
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

  function closeSocketQuietly() {
    switchingSocket = true;
    clearTimers();
    if (socket) {
      const old = socket;
      socket = null;
      socketTargetKey = '';
      try {
        old.close(1000, 'Switching endpoint');
      } catch (e) {
        // ignore
      }
    }
    switchingSocket = false;
  }

  function buildTargetUrl({ roomCode = null, lobby = false } = {}) {
    const base = resolveWsUrl();
    if (!base) return '';
    try {
      const u = new URL(base);
      u.searchParams.delete('room');
      u.searchParams.delete('lobby');
      if (roomCode) {
        u.searchParams.set('room', String(roomCode).trim().toUpperCase());
      } else if (lobby) {
        u.searchParams.set('lobby', '1');
      }
      return u.toString();
    } catch (e) {
      return base;
    }
  }

  function ensureConnected({ roomCode = null, lobby = false, forceNew = false } = {}) {
    return new Promise((resolve, reject) => {
      syncEndpointMeta();
      const baseWs = resolveWsUrl();
      if (!baseWs) {
        netState.status = 'unconfigured';
        netState.lastError = 'WS_URL_REQUIRED';
        notify();
        reject(new Error('WS_URL_REQUIRED'));
        return;
      }

      const desiredKey = roomCode ? `room:${String(roomCode).trim().toUpperCase()}` : lobby ? 'lobby' : 'default';
      if (
        !forceNew &&
        socket &&
        socket.readyState === WebSocket.OPEN &&
        (socketTargetKey === desiredKey || (!roomCode && !lobby))
      ) {
        resolve(socket);
        return;
      }

      manualDisconnect = false;
      closeSocketQuietly();

      const targetUrl = buildTargetUrl({ roomCode, lobby });
      netState.wsUrl = baseWs;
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
      socketTargetKey = desiredKey;

      const openTimeout = setTimeout(() => {
        if (!settled) {
          settled = true;
          try {
            ws.close();
          } catch (e) {
            // ignore
          }
          if (socket === ws) {
            socket = null;
            socketTargetKey = '';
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
        if (socket !== ws) return;
        socket = null;
        socketTargetKey = '';
        if (pingTimer) {
          clearInterval(pingTimer);
          pingTimer = null;
        }
        if (manualDisconnect || switchingSocket) {
          if (!switchingSocket) {
            netState.status = netState.needsServerUrl ? 'unconfigured' : 'disconnected';
            notify();
          }
          return;
        }
        if (netState.roomCode && netState.seatToken) {
          scheduleAutoReconnect();
        } else {
          netState.status = netState.needsServerUrl ? 'unconfigured' : 'disconnected';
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
        await ensureConnected({ roomCode: netState.roomCode, forceNew: true });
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

  async function followRoomRedirect(msg) {
    if (!msg || !msg.roomCode || !msg.action) return;
    try {
      await ensureConnected({ roomCode: msg.roomCode, forceNew: true });
      rawSend({
        type: msg.action,
        ...(msg.payload || {}),
        roomCode: msg.roomCode,
      });
    } catch (e) {
      netState.status = 'error';
      netState.lastError = 'WS_CONNECT_FAILED';
      notify();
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

      case 'PUBLIC_ROOMS_LIST':
      case 'PUBLIC_ROOMS_UPDATE': {
        netState.publicRooms = Array.isArray(msg.rooms) ? msg.rooms : [];
        netState.publicRoomsLoading = false;
        netState.publicRoomsUpdatedAt = msg.serverTime || Date.now();
        notify();
        return;
      }

      case 'ROOM_REDIRECT': {
        followRoomRedirect(msg);
        return;
      }

      case 'ROOM_CREATED':
      case 'ROOM_JOINED': {
        quickMatchRetryPayload = null;
        quickMatchRetried = false;
        netState.roomCode = msg.roomCode;
        netState.seatId = msg.seatId;
        netState.seatToken = msg.seatToken;
        netState.isHost = Boolean(msg.isHost);
        netState.room = msg.room || netState.room;
        netState.inMatch = Boolean(msg.room && msg.room.started);
        netState.lastError = null;
        const mySeat =
          netState.room && netState.room.seats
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
        if (typeof GameEngine !== 'undefined' && typeof GameEngine.dispatchRemoteEvent === 'function' && msg.event) {
          GameEngine.dispatchRemoteEvent({ ...msg.event, type: 'weakness_human_drawn' });
        }
        return;
      }

      case 'WEAKNESS_OBSERVER_NOTICE': {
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
          const text =
            typeof I18N !== 'undefined'
              ? I18N.t(textKey, { name: msg.name || msg.seatId })
              : `${msg.name} ${msg.status}`;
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
        disconnectAndReset({ clearSession: true, reconnectLobby: true });
        return;
      }

      case 'ERROR': {
        // 若快速配對跳轉瞬間該房剛好滿員，自動重試一次快速配對
        if (
          quickMatchRetryPayload &&
          !quickMatchRetried &&
          (msg.code === 'ROOM_FULL' || msg.code === 'ROOM_FULL_OR_STARTED' || msg.code === 'ROOM_NOT_FOUND')
        ) {
          quickMatchRetried = true;
          const retryArgs = quickMatchRetryPayload;
          quickMatch(retryArgs).catch(() => {});
          return;
        }
        quickMatchRetryPayload = null;
        quickMatchRetried = false;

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

  let lobbyConnecting = false;

  async function connectLobby(lang = null) {
    syncEndpointMeta();
    if (!hasConfiguredEndpoint()) {
      netState.status = 'unconfigured';
      netState.publicRooms = [];
      netState.publicRoomsLoading = false;
      notify();
      return false;
    }
    if (netState.roomCode) return true;
    const targetLang = lang || (typeof I18N !== 'undefined' ? I18N.getLocale() : 'zh-Hant');

    // 已連上大廳時直接要求最新清單，避免重複握手或重入
    if (socket && socket.readyState === WebSocket.OPEN && socketTargetKey === 'lobby') {
      netState.publicRoomsLoading = true;
      rawSend({ type: 'LIST_PUBLIC_ROOMS', lang: targetLang });
      return true;
    }
    if (lobbyConnecting) return true;

    lobbyConnecting = true;
    netState.publicRoomsLoading = true;
    try {
      await ensureConnected({ lobby: true });
      rawSend({
        type: 'LIST_PUBLIC_ROOMS',
        lang: targetLang,
      });
      return true;
    } catch (e) {
      netState.publicRoomsLoading = false;
      notify();
      return false;
    } finally {
      lobbyConnecting = false;
    }
  }

  async function refreshPublicRooms(lang = null) {
    return connectLobby(lang);
  }

  async function createRoom({ playerName, maxPlayers = 4, isPublic = false, lang = null } = {}) {
    netState.lastError = null;
    await ensureConnected({ lobby: true });
    rawSend({
      type: 'CREATE_ROOM',
      playerName: playerName || '',
      maxPlayers,
      isPublic: Boolean(isPublic),
      lang: lang || (typeof I18N !== 'undefined' ? I18N.getLocale() : 'zh-Hant'),
    });
    return true;
  }

  async function joinRoom({ roomCode, playerName } = {}) {
    const cleanCode = String(roomCode || '').trim().toUpperCase();
    if (!/^[A-Z0-9]{6}$/.test(cleanCode)) {
      netState.lastError = 'INVALID_ROOM_CODE';
      notify();
      return false;
    }
    netState.lastError = null;
    await ensureConnected({ roomCode: cleanCode, forceNew: true });
    rawSend({
      type: 'JOIN_ROOM',
      roomCode: cleanCode,
      playerName: playerName || '',
    });
    return true;
  }

  async function quickMatch({ playerName, lang = null, maxPlayers = 4 } = {}) {
    netState.lastError = null;
    const resolvedLang = lang || (typeof I18N !== 'undefined' ? I18N.getLocale() : 'zh-Hant');
    quickMatchRetryPayload = { playerName: playerName || '', lang: resolvedLang, maxPlayers };
    await ensureConnected({ lobby: true });
    rawSend({
      type: 'QUICK_MATCH',
      playerName: playerName || '',
      lang: resolvedLang,
      maxPlayers,
    });
    return true;
  }

  async function reconnectSavedSession(sessionOverride = null) {
    const sess = sessionOverride || loadSavedSession();
    if (!sess || !sess.roomCode || !sess.seatToken) return false;
    syncEndpointMeta();
    if (!hasConfiguredEndpoint()) {
      netState.status = 'unconfigured';
      notify();
      return false;
    }
    netState.roomCode = sess.roomCode;
    netState.seatId = sess.seatId;
    netState.seatToken = sess.seatToken;
    netState.isHost = Boolean(sess.isHost);
    netState.lastError = null;
    await ensureConnected({ roomCode: sess.roomCode, forceNew: true });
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
    sendPacket({ type: 'START_GAME' });
  }

  function leaveRoom() {
    if (socket && socket.readyState === WebSocket.OPEN) {
      rawSend({ type: 'LEAVE_ROOM' });
    }
    disconnectAndReset({ clearSession: true, reconnectLobby: true });
  }

  function disconnectAndReset({ clearSession = false, reconnectLobby = false } = {}) {
    manualDisconnect = true;
    quickMatchRetryPayload = null;
    quickMatchRetried = false;
    clearTimers();
    pendingQueue = [];
    if (socket) {
      const old = socket;
      socket = null;
      socketTargetKey = '';
      try {
        old.close(1000, 'Client left room');
      } catch (e) {
        // ignore
      }
    }
    if (clearSession) clearSavedSession();
    syncEndpointMeta();
    netState.status = netState.needsServerUrl ? 'unconfigured' : 'disconnected';
    netState.roomCode = null;
    netState.seatId = null;
    netState.seatToken = null;
    netState.isHost = false;
    netState.room = null;
    netState.inMatch = false;
    netState.lastError = null;
    disableEngineRemoteBridge();
    notify();

    if (reconnectLobby && hasConfiguredEndpoint()) {
      setTimeout(() => {
        if (!netState.roomCode) {
          connectLobby().catch(() => {});
        }
      }, 120);
    }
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
    hasConfiguredEndpoint,
    isStaticOnlyHost,
    isValidWsEndpoint,
    setCustomWsUrl,
    buildInviteLink,
    subscribe,
    getSnapshot,
    loadSavedSession,
    clearSavedSession,
    connectLobby,
    refreshPublicRooms,
    createRoom,
    joinRoom,
    quickMatch,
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
