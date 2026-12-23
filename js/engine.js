/**
 * 《1951：被詛咒的麵包》（1951: The Cursed Bread）
 * 遊戲核心規則引擎（Hotseat 單機／本機輪流）
 */

function createGameEngineInstance() {
  let state = null;
  let uidCounter = 1;
  let listeners = [];
  let eventListeners = [];

  function subscribe(fn) {
    listeners.push(fn);
  }

  function onEvent(fn) {
    eventListeners.push(fn);
  }

  function emitEvent(evt) {
    for (const fn of eventListeners) fn(evt);
  }

  function emit() {
    for (const fn of listeners) fn(state);
  }

  function getState() {
    return state;
  }

  function shuffle(arr) {
    const a = [...arr];
    for (let i = a.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [a[i], a[j]] = [a[j], a[i]];
    }
    return a;
  }

  function rollDie() {
    return Math.floor(Math.random() * 6) + 1;
  }

  function _t(key, params) {
    return typeof I18N !== 'undefined' ? I18N.t(key, params) : key;
  }

  function _tr(text) {
    return typeof I18N !== 'undefined' ? I18N.translatePhrase(text) : text;
  }

  function addLog(text, tone = 'info', opts = {}) {
    if (!state) return;
    const entry = {
      id: uidCounter++,
      round: state.round,
      text,
      i18nKey: opts.i18nKey || null,
      i18nParams: opts.i18nParams || null,
      tone, // info | gold | danger | success | story
    };
    const renderedText = entry.i18nKey && typeof I18N !== 'undefined' ? I18N.formatLogEntry(entry) : text;
    entry.text = renderedText;
    state.logs.unshift(entry);
    if (state.logs.length > 120) state.logs.pop();
    if (!opts.silentToast) {
      emitEvent({ type: 'action_toast', text: renderedText, tone });
    }
  }

  function logI18n(i18nKey, i18nParams = {}, tone = 'info', opts = {}) {
    const fallbackText = typeof I18N !== 'undefined' ? I18N.formatLogEntry({ i18nKey, i18nParams }) : i18nKey;
    addLog(fallbackText, tone, { ...opts, i18nKey, i18nParams });
  }

  function syncLocalizedNames() {
    if (!state || typeof I18N === 'undefined') return;
    for (const p of state.players) {
      p.name = I18N.localizeDefaultName(p.name);
    }
    if (state.lastRollSummary) {
      state.lastRollSummary.playerName = I18N.localizeDefaultName(state.lastRollSummary.playerName);
      if (state.lastRollSummary.locationId && LOCATION_DEFS[state.lastRollSummary.locationId]) {
        state.lastRollSummary.locationName = LOCATION_DEFS[state.lastRollSummary.locationId].shortName;
      }
    }
    // 同步既有日誌的即時文字欄位
    for (const entry of state.logs) {
      if (entry.i18nKey) {
        entry.text = I18N.formatLogEntry(entry);
      }
    }
  }

  function getPlayer(id) {
    return state.players.find((p) => p.id === id);
  }

  function getActivePlayer() {
    return state.players[state.activePlayerIndex];
  }

  function getCaptain() {
    return state.players.find((p) => p.isCaptain);
  }

  function getHandLimit(player) {
    if (!player) return 3;
    return 3 + (player.maxHp - player.hp);
  }

  function getChroniclerClueThreshold() {
    // 2人局需4個、3人局與4人局皆需3個（對應卡面「如 3、4 人局需 3 個」）
    return Math.floor(5 - state.players.length / 2);
  }

  function getLivingActivePlayers() {
    return state.players.filter((p) => !p.dead && !p.escaped);
  }

  function getTotalTeamClues() {
    return getLivingActivePlayers().reduce((sum, p) => sum + p.clues, 0);
  }

  function getMapRemainingClues() {
    return Object.values(state.locations).reduce(
      (sum, loc) => sum + loc.clues + loc.droppedClues,
      0
    );
  }

  // ================================
  // 開局初始化
  // ================================
  function startGame(config) {
    // config: { playerCount: 1..4, names: [...], captainIndex: 0..(n-1), isAI: [bool,...] }
    const n = Math.max(1, Math.min(4, Number(config.playerCount) || 2));
    const capIdx = n === 1 ? 0 : Math.max(0, Math.min(n - 1, Number(config.captainIndex) || 0));

    uidCounter = 1;

    const players = [];
    for (let i = 0; i < n; i++) {
      const isCaptain = i === capIdx;
      const isAI = n === 1 ? false : Boolean(config.isAI && config.isAI[i]);
      const maxHp = isCaptain ? 8 : 6;
      players.push({
        id: `p${i + 1}`,
        index: i,
        name: (config.names && config.names[i] && config.names[i].trim()) || (isAI ? `AI 調查員 ${i + 1}` : `調查員 ${i + 1}`),
        color: PLAYER_COLORS[i],
        isCaptain,
        isAI,
        roleId: isCaptain ? 'role_captain' : null,
        hp: maxHp,
        maxHp,
        ap: 0,
        pendingBonusAp: 0,
        apPenaltyNext: 0,
        location: 'hospital',
        clues: 0,
        hand: [],
        cardsPlayedThisTurn: 0,
        freeMoveThisTurn: false,
        freeMoveNextTurn: false,
        ignoreRestrictionCharges: 0,
        visionDistorted: false,
        weaknessShield: false,
        dead: false,
        escaped: false,
        deathInfo: null,
        stats: {
          cluesGained: 0,
          damageTaken: 0,
          supportActions: 0,
          cardsPlayed: 0,
          jackpotCount: 0,
          altarSuccess: false,
        },
      });
    }

    // 建立共同牌庫（1人局排除幫助卡：37張；2-4人局完整：49張）
    const deck = [];
    for (const def of Object.values(CARD_DEFS)) {
      if (n === 1 && def.category === 'help') continue;
      for (let c = 0; c < def.count; c++) {
        deck.push({ uid: `c${uidCounter++}`, cardId: def.id });
      }
    }

    // 地點狀態
    const locations = {};
    for (const locId of LOCATION_ORDER) {
      const def = LOCATION_DEFS[locId];
      locations[locId] = {
        id: locId,
        clues: def.initialClues(n),
        droppedClues: 0,
      };
    }

    state = {
      phase: 'playing', // playing | ended
      round: 1,
      stage: 1,
      unlockedStages: [1],
      stage1Submitted: false,
      stage1CluesGained: 0,
      identitiesDealt: false,
      lockdownRoundsLeft: 0,
      players,
      activePlayerIndex: capIdx, // 由隊長先手
      turnOrderCount: 0,
      deck: shuffle(deck),
      discardPile: [],
      deckExhaustCount: 0,
      locations,
      activeRoll: null,
      lastRollSummary: null,
      clueRequest: null,
      clueRequestDeclinedRound: {},
      weaknessReveal: null,
      weaknessQueue: [],
      pendingModals: [],
      handHidden: false,
      ending: null,
      endingReason: '',
      captainGuesses: {},
      captainGuessesLocked: false,
      cultistVictoryAchieved: false,
      cultistKillOverrides: {},
      logs: [],
    };

    const humanCount = players.filter((p) => !p.isAI).length;
    const aiCount = players.length - humanCount;

    logI18n(
      'log.start',
      {
        n,
        modeType: aiCount > 0 ? 'hybrid' : 'hotseat',
        humanCount,
        aiCount,
        deck: state.deck.length,
        locId: 'hospital',
      },
      'story'
    );
    logI18n('log.firstTurn', { name: players[capIdx].name, isAI: players[capIdx].isAI }, 'gold');

    // 翻開階段一任務卡
    state.pendingModals.push({ type: 'stage', stage: 1 });

    // 每位玩家抽取 1 張初始牌
    for (const p of players) {
      drawCard(p.id, { reason: '開局初始抽牌', ignoreLimit: true, causePlayerId: p.id });
    }

    // 開始第一位玩家回合（若尚未觸發結局）
    if (state.phase === 'playing') {
      beginTurn(players[capIdx], { isFirstTurnOfGame: true });
    }

    emit();
  }

  function resetState() {
    state = null;
    emit();
  }

  function hasBlockingModal() {
    return Boolean(state && (state.pendingModals.length > 0 || state.weaknessReveal));
  }

  function getHumanActiveCount() {
    if (!state) return 0;
    return state.players.filter((p) => !p.isAI && !p.dead && !p.escaped).length;
  }

  // ================================
  // 回合開始／結束
  // ================================
  function beginTurn(player, opts = {}) {
    if (state.phase !== 'playing') return;

    player.cardsPlayedThisTurn = 0;
    player.visionDistorted = false;
    player.ignoreRestrictionCharges = 0;
    player.freeMoveThisTurn = player.freeMoveNextTurn;
    player.freeMoveNextTurn = false;

    const baseAp = 2 + player.pendingBonusAp - player.apPenaltyNext;
    player.pendingBonusAp = 0;
    player.apPenaltyNext = 0;
    player.ap = Math.max(0, baseAp);

    const limit = getHandLimit(player);
    logI18n(
      'log.turnHeader',
      { round: state.round, name: player.name, isAI: player.isAI, ap: player.ap, limit },
      'gold'
    );

    // 開始階段：手牌未達上限時抽 1 牌
    if (player.hand.length < limit) {
      drawCard(player.id, { reason: '回合開始抽牌', causePlayerId: player.id });
    } else {
      logI18n('log.handLimitSkip', { name: player.name, limit }, 'info');
    }

    // 僅在「2 名以上真人輪流」且輪到真人時，顯示交接遮蔽避免同螢幕偷看
    if (!player.isAI && getHumanActiveCount() > 1 && !opts.isFirstTurnOfGame) {
      state.handHidden = true;
      state.pendingModals.unshift({ type: 'turn_handoff', nextPlayerId: player.id });
    } else if (player.isAI) {
      state.handHidden = false;
    }
  }

  function requestEndTurn() {
    if (state.phase !== 'playing' || state.activeRoll || hasBlockingModal()) return;
    const player = getActivePlayer();
    const limit = getHandLimit(player);
    if (player.hand.length > limit) {
      state.pendingModals.push({
        type: 'discard_excess',
        playerId: player.id,
        required: player.hand.length - limit,
      });
      emit();
      return;
    }
    finishCurrentTurn();
  }

  function finishCurrentTurn() {
    if (state.phase !== 'playing') return;
    const player = getActivePlayer();
    player.visionDistorted = false;
    player.freeMoveThisTurn = false;
    player.ignoreRestrictionCharges = 0;

    // 封鎖與戒嚴倒數（以存活玩家回合數計 1 整輪）
    if (state.lockdownRoundsLeft > 0) {
      state.lockdownRoundsLeft -= 1;
      if (state.lockdownRoundsLeft === 0) {
        addLog(_tr('【封鎖與戒嚴】效果已於本輪結束時解除。'), 'info');
      }
    }

    if (checkGameOverConditions()) {
      emit();
      return;
    }

    // 找下一位存活且未逃離的玩家
    const total = state.players.length;
    let nextIdx = state.activePlayerIndex;
    let stepped = 0;
    do {
      nextIdx = (nextIdx + 1) % total;
      stepped++;
      if (stepped > total) {
        triggerEnding(2, '所有調查員均已陣亡或離場');
        emit();
        return;
      }
    } while (state.players[nextIdx].dead || state.players[nextIdx].escaped);

    state.turnOrderCount += 1;
    if (nextIdx <= state.activePlayerIndex || getLivingActivePlayers().length === 1) {
      state.round += 1;
    }
    state.activePlayerIndex = nextIdx;

    beginTurn(state.players[nextIdx]);
    checkGameOverConditions();
    emit();
  }

  // ================================
  // 抽牌與牌庫抽乾規則
  // ================================
  function ensureDeckAvailable() {
    if (state.deck.length > 0) return true;
    return handleDeckExhausted();
  }

  function handleDeckExhausted() {
    state.deckExhaustCount += 1;
    const n = state.players.length;
    if (n <= 2) {
      triggerEnding(2, '共同牌庫抽乾（1–2 人局第 1 次抽乾即觸發結局 2）');
      return false;
    }
    if (state.deckExhaustCount === 1) {
      if (state.discardPile.length === 0) {
        triggerEnding(2, '共同牌庫第 2 次抽乾，時間耗盡觸發結局 2');
        return false;
      }
      state.deck = shuffle(state.discardPile);
      state.discardPile = [];
      logI18n('log.deckReshuffle', { count: state.deck.length }, 'danger');
      return true;
    }
    triggerEnding(2, '共同牌庫第 2 次抽乾，時間耗盡觸發結局 2');
    return false;
  }

  function drawCard(playerId, opts = {}) {
    if (state.phase !== 'playing') return null;
    const player = getPlayer(playerId);
    if (!player || player.dead || player.escaped) return null;

    if (!ensureDeckAvailable()) return null;

    const card = state.deck.pop();
    const def = CARD_DEFS[card.cardId];

    // 抽完剛好抽乾的即時判定
    const deckNowEmpty = state.deck.length === 0;

    if (def.category === 'weakness') {
      handleWeaknessDrawn(card, player, opts.causePlayerId || getActivePlayer().id, opts.reason || '抽牌');
    } else {
      player.hand.push(card);
      logI18n('log.drawCard', { name: player.name, reason: opts.reason || '抽牌' }, 'info');
      emitEvent({
        type: 'card_drawn',
        playerId: player.id,
        isAI: Boolean(player.isAI),
        reason: opts.reason || '抽牌',
      });
    }

    if (deckNowEmpty && state.phase === 'playing') {
      if (state.players.length >= 3 && state.deckExhaustCount === 0) {
        handleDeckExhausted();
      } else {
        handleDeckExhausted();
      }
    }

    return card;
  }

  // ================================
  // 傷害與治療（含隊長同地規則與死亡掉落）
  // ================================
  function applyDamage(targetId, amount, sourceDesc, causePlayerId = null, opts = {}) {
    if (amount <= 0) return;
    const target = getPlayer(targetId);
    if (!target || target.dead || target.escaped) return;

    let actualVictim = target;
    const captain = getCaptain();

    // 隊長同地承傷規則：除非明確指定隊長已死或跳過
    const captainAtLoc = opts.snapshotCaptainLocation || (captain && !captain.dead ? captain.location : null);
    const redirected =
      captain &&
      !captain.dead &&
      !captain.escaped &&
      target.id !== captain.id &&
      captainAtLoc === target.location;

    if (redirected) {
      actualVictim = captain;
    }

    const hpBefore = actualVictim.hp;
    actualVictim.hp = Math.max(0, actualVictim.hp - amount);
    actualVictim.stats.damageTaken += Math.max(0, hpBefore - actualVictim.hp);

    if (redirected) {
      logI18n(
        'log.dmgRedirect',
        { cap: captain.name, target: target.name, locId: target.location, amt: amount, source: sourceDesc },
        'danger'
      );
    } else {
      logI18n(
        'log.dmgTake',
        { target: actualVictim.name, amt: amount, source: sourceDesc, hp: actualVictim.hp, maxHp: actualVictim.maxHp },
        'danger'
      );
    }

    if (actualVictim.hp <= 0 && !actualVictim.dead) {
      handlePlayerDeath(actualVictim, sourceDesc, causePlayerId);
    }
  }

  function handlePlayerDeath(player, sourceDesc, causePlayerId) {
    player.dead = true;
    player.hp = 0;

    // 記錄死亡資訊；只要場上有任意一名調查員死亡（不論死因或最後傷害來源），古神的狂信徒即直接達成勝利要求
    const active = getActivePlayer();
    const causePlayer = causePlayerId ? getPlayer(causePlayerId) : active;
    player.deathInfo = {
      round: state.round,
      sourceDesc,
      causePlayerId: causePlayer ? causePlayer.id : null,
      causePlayerName: causePlayer ? causePlayer.name : '環境／事件',
    };

    const wasAlreadyAchieved = Boolean(state.cultistVictoryAchieved);
    state.cultistVictoryAchieved = true;

    // 死亡掉落線索至當前地點
    if (player.clues > 0) {
      const dropped = player.clues;
      state.locations[player.location].droppedClues += dropped;
      player.clues = 0;
      logI18n('log.deathDrop', { name: player.name, source: sourceDesc, clues: dropped, locId: player.location }, 'danger');
    } else {
      logI18n('log.deathPlain', { name: player.name, source: sourceDesc }, 'danger');
    }

    if (!wasAlreadyAchieved) {
      logI18n('log.cultistAchieved', {}, 'danger');
    }

    // 陣亡者手牌移入棄牌堆，並清理任何指向該已陣亡玩家的待處理彈窗或線索索取，避免卡死或黑屏
    while (player.hand.length > 0) {
      state.discardPile.push(player.hand.pop());
    }
    if (Array.isArray(state.pendingModals) && state.pendingModals.length > 0) {
      state.pendingModals = state.pendingModals.filter(
        (m) => !(m && m.playerId === player.id && (m.type === 'discard_excess' || m.type === 'inn_peek' || m.type === 'belltower_choice' || m.type === 'townhall_heal'))
      );
    }
    if (state.clueRequest && (state.clueRequest.donorId === player.id || state.clueRequest.requesterId === player.id)) {
      state.clueRequest = null;
    }

    if (player.isCaptain) {
      logI18n('log.captainDead', {}, 'danger');
    }

    // 檢查階段一→階段二是否因非隊長陣亡而滿足集合條件
    if (state.stage === 1 && state.stage1Submitted) {
      checkStage2Trigger();
    }
  }

  function applyHeal(targetId, amount, sourceDesc) {
    if (amount <= 0) return 0;
    const target = getPlayer(targetId);
    if (!target || target.dead || target.escaped) return 0;

    let actualTarget = target;
    const captain = getCaptain();
    const redirected =
      captain &&
      !captain.dead &&
      !captain.escaped &&
      target.id !== captain.id &&
      captain.location === target.location;
    if (redirected) {
      actualTarget = captain;
    }

    const before = actualTarget.hp;
    actualTarget.hp = Math.min(actualTarget.maxHp, actualTarget.hp + amount);
    const healed = actualTarget.hp - before;
    if (healed > 0) {
      if (redirected) {
        logI18n(
          'log.healRedirect',
          { cap: captain.name, target: target.name, locId: target.location, amt: healed, source: sourceDesc, hp: actualTarget.hp, maxHp: actualTarget.maxHp },
          'success'
        );
      } else {
        logI18n(
          'log.healSelf',
          { target: actualTarget.name, amt: healed, source: sourceDesc, hp: actualTarget.hp, maxHp: actualTarget.maxHp },
          'success'
        );
      }
    } else {
      logI18n('log.healFull', { target: actualTarget.name }, 'info');
    }
    return healed;
  }

  // ================================
  // 線索獲得（含階段一每累積 2 線索幫隊長回 1 血）
  // ================================
  function grantClue(player, count, fromLocationId = null, sourceDesc = '搜證') {
    let gained = 0;
    for (let i = 0; i < count; i++) {
      if (fromLocationId) {
        const loc = state.locations[fromLocationId];
        if (loc.clues <= 0) break;
        loc.clues -= 1;
      }
      player.clues += 1;
      gained += 1;

      if (state.stage === 1) {
        state.stage1CluesGained += 1;
        if (state.stage1CluesGained % 2 === 0) {
          const captain = getCaptain();
          if (captain && !captain.dead && !captain.escaped) {
            const before = captain.hp;
            captain.hp = Math.min(captain.maxHp, captain.hp + 1);
            if (captain.hp > before) {
              logI18n('log.stage1CapHeal', {}, 'success');
            }
          }
        }
      }
    }
    if (gained > 0) {
      player.stats.cluesGained += gained;
      logI18n('log.clueGain', { name: player.name, count: gained, source: sourceDesc, total: player.clues }, 'gold');
    }
    return gained;
  }

  // ================================
  // 移動規則
  // ================================
  function canMoveTo(player, destId) {
    if (!player || player.dead || player.escaped) return { ok: false, reason: '玩家無法行動' };
    if (player.location === destId) return { ok: false, reason: '已在該地點' };

    const destDef = LOCATION_DEFS[destId];
    const currDef = LOCATION_DEFS[player.location];
    if (!destDef) return { ok: false, reason: '無效地點' };

    // 隊長禁入【聖堂樓閣】（1人局除外）
    if (destId === 'attic' && player.isCaptain && state.players.length > 1) {
      return { ok: false, reason: '隊長禁入【聖堂樓閣】' };
    }

    const isAdjacent = currDef.connections.includes(destId);
    const hospitalLocked = state.stage === 1 && !state.stage1Submitted && player.location === 'hospital';
    const lockdownExtra = state.lockdownRoundsLeft > 0 && destId === 'altar' ? 1 : 0;

    let usesIgnoreCharge = false;
    if (hospitalLocked || !isAdjacent) {
      if (player.ignoreRestrictionCharges > 0) {
        usesIgnoreCharge = true;
      } else if (hospitalLocked) {
        return { ok: false, reason: `須先於醫院累積並上繳 ${state.players.length * 2} 個線索才能離開` };
      } else {
        return { ok: false, reason: '該地點未與目前位置相連' };
      }
    }

    let cost = player.freeMoveThisTurn ? 0 : 1;
    // 若處於封鎖與戒嚴且目標是祭壇，需額外 1 AP（除非用暗巷捷徑無視限制）
    let extraCost = lockdownExtra;
    if (extraCost > 0 && !usesIgnoreCharge && player.ignoreRestrictionCharges > 0 && !player.freeMoveThisTurn) {
      usesIgnoreCharge = true;
      extraCost = 0;
    } else if (extraCost > 0 && player.ignoreRestrictionCharges > 0 && isAdjacent && !hospitalLocked) {
      usesIgnoreCharge = true;
      extraCost = 0;
    }

    const totalCost = cost + extraCost;
    if (player.ap < totalCost) {
      return {
        ok: false,
        reason: lockdownExtra > 0 ? `【封鎖與戒嚴】前往祭壇需 ${totalCost} AP（目前僅 ${player.ap} AP）` : `AP 不足（需 ${totalCost} AP）`,
      };
    }

    return { ok: true, cost: totalCost, usesIgnoreCharge };
  }

  function moveActivePlayer(destId) {
    if (state.phase !== 'playing' || state.activeRoll || hasBlockingModal()) return false;
    const player = getActivePlayer();
    const check = canMoveTo(player, destId);
    if (!check.ok) {
      addLog(`無法移動至【${LOCATION_DEFS[destId].name}】：${check.reason}`, 'danger');
      emit();
      return false;
    }

    player.ap -= check.cost;
    if (check.usesIgnoreCharge) {
      player.ignoreRestrictionCharges = Math.max(0, player.ignoreRestrictionCharges - 1);
    }
    player.location = destId;
    logI18n('log.move', { name: player.name, locId: destId, costVal: check.cost }, 'info');

    // 檢查是否觸發階段二（非隊長全員到達聖堂樓閣）
    if (state.stage === 1 && state.stage1Submitted) {
      checkStage2Trigger();
    }

    checkGameOverConditions();
    emit();
    return true;
  }

  // ================================
  // 階段推進與身分辨認卡發放
  // ================================
  function canSubmitStageClues() {
    if (state.phase !== 'playing' || state.activeRoll || hasBlockingModal()) return null;
    const needed = state.players.length * 2;
    const active = getActivePlayer();

    if (state.stage === 1 && !state.stage1Submitted) {
      if (getTotalTeamClues() >= needed) {
        return {
          stage: 1,
          needed,
          label: _tr('上繳線索離開聖心市立醫院'),
        };
      }
    }
    if (state.stage === 2 && active.location === 'hospital') {
      if (getTotalTeamClues() >= needed) {
        return {
          stage: 2,
          needed,
          label: _tr('於聖心市立醫院獻上線索推進階段三'),
        };
      }
    }
    return null;
  }

  function getDeclinedClueDonorsThisRound(initiatorId) {
    if (!state) return [];
    const key = `${state.round}-${state.stage}-${initiatorId}`;
    return state.clueRequestDeclinedRound[key] || [];
  }

  function recordDeclinedClueDonor(initiatorId, donorId) {
    if (!state) return;
    const key = `${state.round}-${state.stage}-${initiatorId}`;
    if (!state.clueRequestDeclinedRound[key]) state.clueRequestDeclinedRound[key] = [];
    if (!state.clueRequestDeclinedRound[key].includes(donorId)) {
      state.clueRequestDeclinedRound[key].push(donorId);
    }
  }

  function submitStageClues(contributions, opts = {}) {
    const req = canSubmitStageClues();
    if (!req) return false;
    const sum = Object.values(contributions).reduce((a, b) => a + (Number(b) || 0), 0);
    if (sum !== req.needed) return false;

    for (const [pid, amt] of Object.entries(contributions)) {
      const p = getPlayer(pid);
      const val = Number(amt) || 0;
      if (!p || val < 0 || val > p.clues) return false;
    }

    const donors = [];
    for (const [pid, amt] of Object.entries(contributions)) {
      const p = getPlayer(pid);
      const val = Number(amt) || 0;
      if (val > 0) {
        p.clues -= val;
        donors.push({ playerId: pid, amount: val });
      }
    }

    if (!opts.skipIndividualFlyFx) {
      donors.forEach((d, idx) => {
        emitEvent({
          type: 'clue_fly_fx',
          fromPlayerId: d.playerId,
          amount: d.amount,
          delayMs: idx * 140,
          stage: req.stage,
        });
      });
    } else if (opts.initiatorOwnAmount > 0 && opts.initiatorId) {
      emitEvent({
        type: 'clue_fly_fx',
        fromPlayerId: opts.initiatorId,
        amount: opts.initiatorOwnAmount,
        delayMs: 0,
        stage: req.stage,
      });
    }

    emitEvent({
      type: 'clue_gathered_toast',
      count: req.needed,
      stage: req.stage,
    });

    if (req.stage === 1) {
      state.stage1Submitted = true;
      logI18n('log.stage1Submitted', { needed: req.needed }, 'story');
      checkStage2Trigger();
    } else if (req.stage === 2) {
      state.stage = 3;
      if (!state.unlockedStages.includes(3)) state.unlockedStages.push(3);
      logI18n('log.stage2Submitted', { needed: req.needed, stageNum: 3 }, 'story');
      state.pendingModals.push({ type: 'stage', stage: 3 });
    }

    checkGameOverConditions();
    emit();
    return true;
  }

  function requestStageClueSubmission(contributions) {
    const req = canSubmitStageClues();
    if (!req) return { ok: false, reason: '目前無法上繳階段線索' };
    const initiator = getActivePlayer();
    const sum = Object.values(contributions).reduce((a, b) => a + (Number(b) || 0), 0);
    if (sum !== req.needed) return { ok: false, reason: `線索總數須為 ${req.needed}` };

    const pendingDonors = [];
    for (const [pid, amt] of Object.entries(contributions)) {
      const p = getPlayer(pid);
      const val = Number(amt) || 0;
      if (!p || val < 0 || val > p.clues) return { ok: false, reason: '線索數量無效' };
      if (val > 0 && pid !== initiator.id) {
        pendingDonors.push({ playerId: pid, amount: val });
      }
    }

    if (pendingDonors.length === 0) {
      const ok = submitStageClues(contributions);
      return { ok, mode: 'immediate' };
    }

    state.clueRequest = {
      stage: req.stage,
      needed: req.needed,
      label: req.label,
      initiatorId: initiator.id,
      contributions: { ...contributions },
      pendingDonors,
      approvedDonors: [],
      currentDonor: pendingDonors[0],
    };

    state.pendingModals.unshift({ type: 'clue_request' });
    emit();
    return { ok: true, mode: 'asking' };
  }

  function respondClueRequest(accepted, reason = '') {
    if (!state || !state.clueRequest) return false;
    const reqObj = state.clueRequest;
    const current = reqObj.currentDonor;
    if (!current) return false;
    const donor = getPlayer(current.playerId);
    const initiator = getPlayer(reqObj.initiatorId);

    if (!accepted) {
      recordDeclinedClueDonor(reqObj.initiatorId, donor.id);
      state.clueRequest = null;
      state.pendingModals = state.pendingModals.filter((m) => m.type !== 'clue_request');
      logI18n('log.clueReqDeclined', { donor: donor.name, reason: reason || '已婉拒提供' }, 'danger');
      emitEvent({
        type: 'clue_request_declined',
        initiatorId: reqObj.initiatorId,
        donorId: donor.id,
        donorName: donor.name,
        reason,
      });
      emit();
      return true;
    }

    emitEvent({
      type: 'clue_fly_fx',
      fromPlayerId: donor.id,
      amount: current.amount,
      delayMs: 0,
      stage: reqObj.stage,
    });
    logI18n('log.clueReqAccepted', { donor: donor.name, amt: current.amount }, 'gold');

    reqObj.approvedDonors.push(current);
    reqObj.pendingDonors.shift();

    if (reqObj.pendingDonors.length > 0) {
      reqObj.currentDonor = reqObj.pendingDonors[0];
      emit();
      return true;
    }

    const finalContributions = { ...reqObj.contributions };
    const initiatorOwnAmount = Number(finalContributions[reqObj.initiatorId]) || 0;
    state.clueRequest = null;
    state.pendingModals = state.pendingModals.filter((m) => m.type !== 'clue_request');
    submitStageClues(finalContributions, {
      skipIndividualFlyFx: true,
      initiatorId: initiator.id,
      initiatorOwnAmount,
    });
    return true;
  }

  function cancelClueRequest() {
    if (!state) return;
    state.clueRequest = null;
    state.pendingModals = state.pendingModals.filter((m) => m.type !== 'clue_request');
    logI18n('log.clueReqCancel', {}, 'info', { silentToast: true });
    emit();
  }

  function checkStage2Trigger() {
    if (state.stage !== 1 || !state.stage1Submitted) return;
    const n = state.players.length;
    let ready = false;
    if (n === 1) {
      ready = state.players[0].location === 'attic';
    } else {
      const livingNonCaptains = state.players.filter((p) => !p.isCaptain && !p.dead && !p.escaped);
      if (livingNonCaptains.length > 0) {
        ready = livingNonCaptains.every((p) => p.location === 'attic');
      }
    }

    if (!ready) return;

    state.stage = 2;
    if (!state.unlockedStages.includes(2)) state.unlockedStages.push(2);

    if (n > 1 && !state.identitiesDealt) {
      const pool = shuffle(IDENTITY_POOL);
      for (const p of state.players) {
        if (!p.isCaptain) {
          p.roleId = pool.pop();
        }
      }
      state.identitiesDealt = true;
    }

    logI18n('log.stage2Opened', { stageNum: 2 }, 'story');
    state.pendingModals.push({ type: 'stage', stage: 2 });
  }

  // ================================
  // 拾取死亡隊友掉落線索
  // ================================
  function pickupDroppedClues() {
    if (state.phase !== 'playing' || state.activeRoll || hasBlockingModal()) return false;
    const player = getActivePlayer();
    const loc = state.locations[player.location];
    if (loc.droppedClues <= 0 || player.ap < 1) return false;

    player.ap -= 1;
    const count = loc.droppedClues;
    loc.droppedClues = 0;
    player.clues += count;
    player.stats.cluesGained += count;
    logI18n('log.pickup', { name: player.name, locId: player.location, amt: count }, 'gold');
    emit();
    return true;
  }

  // ================================
  // 偏執的記錄者：第 3 階段獨自逃離
  // ================================
  function canChroniclerEscape(player) {
    if (!player || player.dead || player.escaped) return false;
    if (state.phase !== 'playing' || state.stage !== 3) return false;
    if (player.id !== getActivePlayer().id) return false;
    if (player.roleId !== 'role_chronicler') return false;
    if (player.location !== 'altar') return false;
    if (player.ap < 1) return false;
    return player.clues >= getChroniclerClueThreshold();
  }

  function executeChroniclerEscape() {
    const player = getActivePlayer();
    if (!canChroniclerEscape(player)) return false;

    const takenClues = player.clues;
    player.ap -= 1;
    player.clues = 0;
    player.escaped = true;
    logI18n('log.chronEscape', { name: player.name, clues: takenClues }, 'story');

    if (!checkGameOverConditions()) {
      // 記錄者逃離後直接結束其回合，輪到下一位玩家
      finishCurrentTurn();
    } else {
      emit();
    }
    return true;
  }

  // ================================
  // 擲骰搜證與祭壇擲骰（含調整視窗與王炸）
  // ================================
  function hasPair(dice) {
    const counts = {};
    for (const d of dice) counts[d] = (counts[d] || 0) + 1;
    return Object.values(counts).some((c) => c >= 2);
  }

  function isThreeOfAKind(dice) {
    const counts = {};
    for (const d of dice) counts[d] = (counts[d] || 0) + 1;
    return Object.values(counts).some((c) => c >= 3);
  }

  function isTriple6(dice) {
    return Array.isArray(dice) && dice.filter((d) => d === 6).length >= 3;
  }

  function isJackpot3D6(dice) {
    return Array.isArray(dice) && dice.length === 3 && dice.every((d) => d === 6);
  }

  function isStraight3(dice) {
    if (dice.length !== 3) return false;
    const s = [...dice].sort((a, b) => a - b);
    return s[1] === s[0] + 1 && s[2] === s[1] + 1;
  }

  function evaluateRoll(roll) {
    const dice = roll.dice;
    const rawSum = dice.reduce((a, b) => a + b, 0);
    const totalSum = rawSum + roll.sumBonus;
    const mod = roll.kind === 'search' ? roll.visionMod : 0;

    // 最高優先級：3D6 擲出三個 6（王炸）直接判定成功，不受任何高門檻、特殊條件或負面修正牌覆蓋
    if (isJackpot3D6(dice)) {
      const jpCond = _t('roll.cond.jackpot');
      const extraBonus = ['bakery', 'mill', 'inn', 'townhall', 'belltower'].includes(roll.locationId)
        ? `${jpCond} (${_t(`roll.bonus.${roll.locationId}`)})`
        : jpCond;
      return {
        rawSum,
        totalSum,
        pass: true,
        jackpot: true,
        jackpotAutoPass: true,
        conditionText: jpCond,
        bonusNote: extraBonus,
        bakeryExtraClue: roll.locationId === 'bakery',
        millExtraAp: roll.locationId === 'mill',
      };
    }

    const jackpot = isTriple6(dice);
    const modPlusStr = mod ? _t('roll.modPlus') : '';
    const modMinusStr = mod ? _t('roll.modMinus') : '';

    let pass = false;
    let conditionText = '';
    let bonusNote = '';
    let bakeryExtraClue = false;
    let millExtraAp = false;

    switch (roll.locationId) {
      case 'hospital': {
        const target = 11 + mod;
        pass = totalSum >= target;
        conditionText = _t('roll.cond.hospital', { target, mod: modPlusStr });
        break;
      }
      case 'attic': {
        const maxSum = 15 - mod;
        pass = hasPair(dice) && totalSum <= maxSum;
        conditionText = _t('roll.cond.attic', { maxSum, mod: modMinusStr });
        break;
      }
      case 'bakery': {
        const target = 12 + mod;
        const straight = isStraight3(dice);
        pass = totalSum >= target || straight;
        conditionText = _t('roll.cond.bakery', { target, mod: modPlusStr });
        if (pass && (jackpot || totalSum >= target + 4)) {
          bakeryExtraClue = true;
          bonusNote = _t('roll.bonus.bakery');
        }
        break;
      }
      case 'mill': {
        const target = 14 + mod;
        pass = totalSum >= target;
        conditionText = _t('roll.cond.mill', { target, mod: modPlusStr });
        if (pass && totalSum > 15) {
          millExtraAp = true;
          bonusNote = _t('roll.bonus.mill');
        }
        break;
      }
      case 'inn': {
        const target = 10 + mod;
        pass = hasPair(dice) && totalSum > target;
        conditionText = _t('roll.cond.inn', { target, mod: modPlusStr });
        if (pass) bonusNote = _t('roll.bonus.inn');
        break;
      }
      case 'townhall': {
        const target = 15 + mod;
        pass = isThreeOfAKind(dice) || totalSum > target;
        conditionText = _t('roll.cond.townhall', { target, mod: modPlusStr });
        if (pass) bonusNote = _t('roll.bonus.townhall');
        break;
      }
      case 'belltower': {
        const target = 9 + mod;
        pass = totalSum > target && isStraight3(dice);
        conditionText = _t('roll.cond.belltower', { target, mod: modPlusStr });
        if (pass) bonusNote = _t('roll.bonus.belltower');
        break;
      }
      case 'altar': {
        pass = isThreeOfAKind(dice);
        conditionText = _t('roll.cond.altar');
        if (pass) bonusNote = _t('roll.bonus.altar');
        break;
      }
    }

    return {
      rawSum,
      totalSum,
      pass,
      jackpot,
      jackpotAutoPass: false,
      conditionText,
      bonusNote,
      bakeryExtraClue,
      millExtraAp,
    };
  }

  function startSearchRoll() {
    if (state.phase !== 'playing' || state.activeRoll || hasBlockingModal()) return false;
    const player = getActivePlayer();
    const locId = player.location;
    if (locId === 'altar') return startAltarRoll();

    const loc = state.locations[locId];
    if (player.ap < 1) {
      addLog(_t('act.tipNoAp'), 'danger');
      emit();
      return false;
    }
    if (loc.clues <= 0) {
      addLog(_t('act.tipNoClues'), 'danger');
      emit();
      return false;
    }

    player.ap -= 1;
    const dice = [rollDie(), rollDie(), rollDie()];
    state.activeRoll = {
      kind: 'search',
      playerId: player.id,
      locationId: locId,
      dice,
      rawDice: [...dice],
      sumBonus: 0,
      visionMod: player.visionDistorted ? 2 : 0,
      jackpotAwarded: false,
      modifiersLog: [],
      saboteurId: null,
    };

    logI18n('log.searchRoll', { name: player.name, locId, dice: dice.join(', ') }, 'info');
    emitEvent({ type: 'roll_started', kind: 'search', playerId: player.id, isAI: player.isAI, locationId: locId, dice: [...dice] });
    emit();
    return true;
  }

  function canStartAltarRoll() {
    if (!state || state.phase !== 'playing' || state.stage !== 3) return { ok: false, reason: _tr('須推進至階段三才可進行祭壇檢定') };
    const player = getActivePlayer();
    if (player.location !== 'altar') return { ok: false, reason: _tr('目前不在【村郊祭壇】') };
    if (player.ap < 1) return { ok: false, reason: _tr('AP 不足（需 1 AP）') };
    const coLocatedClues = getLivingActivePlayers()
      .filter((p) => p.location === 'altar')
      .reduce((s, p) => s + p.clues, 0);
    if (player.clues < 2 && coLocatedClues < 2) {
      return { ok: false, reason: _tr('手持線索不足 2 個') };
    }
    return { ok: true, needsPool: player.clues < 2 };
  }

  function startAltarRoll() {
    if (state.phase !== 'playing' || state.activeRoll || hasBlockingModal()) return false;
    const check = canStartAltarRoll();
    if (!check.ok) {
      addLog(check.reason, 'danger');
      emit();
      return false;
    }

    const player = getActivePlayer();
    player.ap -= 1;

    // 優先消耗行動者自身線索，不足時由祭壇同地隊友補齊
    let remaining = 2;
    const ownPay = Math.min(player.clues, remaining);
    player.clues -= ownPay;
    remaining -= ownPay;
    if (remaining > 0) {
      for (const mate of getLivingActivePlayers()) {
        if (mate.id !== player.id && mate.location === 'altar' && mate.clues > 0 && remaining > 0) {
          const pay = Math.min(mate.clues, remaining);
          mate.clues -= pay;
          remaining -= pay;
        }
      }
    }

    const dice = [rollDie(), rollDie(), rollDie(), rollDie()];
    state.activeRoll = {
      kind: 'altar',
      playerId: player.id,
      locationId: 'altar',
      dice,
      rawDice: [...dice],
      sumBonus: 0,
      visionMod: 0,
      jackpotAwarded: false,
      modifiersLog: [],
      saboteurId: null,
    };

    logI18n('log.altarRoll', { name: player.name, dice: dice.join(', ') }, 'story');
    emitEvent({ type: 'roll_started', kind: 'altar', playerId: player.id, isAI: player.isAI, locationId: 'altar', dice: [...dice] });
    emit();
    return true;
  }

  // 在擲骰調整視窗中打出骰子調整卡或幫助卡牌・臨場支援
  function applyRollCard(ownerId, cardUid, payload) {
    if (!state.activeRoll) return false;
    const owner = getPlayer(ownerId);
    const roller = getPlayer(state.activeRoll.playerId);
    if (!owner || owner.dead || owner.escaped) return false;

    const cardIdx = owner.hand.findIndex((c) => c.uid === cardUid);
    if (cardIdx === -1) return false;
    const card = owner.hand[cardIdx];
    const def = CARD_DEFS[card.cardId];

    // 主動出牌上限檢查（對行動者自身計入本回合 3 張上限）
    if (owner.id === roller.id && owner.cardsPlayedThisTurn >= 3) {
      addLog(`「${owner.name}」本回合主動出牌已達上限（3 張）！`, 'danger');
      emit();
      return false;
    }

    const dice = state.activeRoll.dice;

    if (card.cardId === 'dice_intuition') {
      const idx = payload.dieIndex;
      const delta = payload.delta; // +1 or -1
      if (idx == null || idx < 0 || idx >= dice.length) return false;
      const before = dice[idx];
      let after = before + delta;
      if (payload.wrap) {
        if (after > 6) after = 1;
        if (after < 1) after = 6;
      } else {
        after = Math.max(1, Math.min(6, after));
      }
      dice[idx] = after;
      state.activeRoll.modifiersLog.push(`${owner.name}【微調直覺】骰子 #${idx + 1}：${before} → ${after}`);
    } else if (card.cardId === 'dice_double') {
      const indices = payload.dieIndices || [];
      if (indices.length !== 2 || indices[0] === indices[1]) return false;
      const changes = [];
      for (const idx of indices) {
        const before = dice[idx];
        dice[idx] = Math.min(6, before + 1);
        changes.push(`#${idx + 1}(${before}→${dice[idx]})`);
      }
      state.activeRoll.modifiersLog.push(`${owner.name}【雙重校準】${changes.join('、')}`);
    } else if (card.cardId === 'dice_flip') {
      const idx = payload.dieIndex;
      const mode = payload.mode; // 'reroll' | 'opposite'
      if (idx == null || idx < 0 || idx >= dice.length) return false;
      const before = dice[idx];
      const after = mode === 'opposite' ? 7 - before : rollDie();
      dice[idx] = after;
      state.activeRoll.modifiersLog.push(
        `${owner.name}【命運翻轉】骰子 #${idx + 1} ${mode === 'opposite' ? '翻至相對面' : '重擲'}：${before} → ${after}`
      );
    } else if (card.cardId === 'dice_allin') {
      const beforeArr = [...dice];
      for (let i = 0; i < dice.length; i++) dice[i] = Math.min(6, dice[i] + 1);
      state.activeRoll.modifiersLog.push(
        `${owner.name}【孤注一擲】受 1 傷，全骰 +1（[${beforeArr.join(',')}] → [${dice.join(',')}]）`
      );
      applyDamage(roller.id, 1, '孤注一擲代價', owner.id);
    } else if (card.cardId === 'help_support') {
      const mode = payload.mode; // 'plus2' | 'minus2' | 'reroll'
      if (mode === 'plus2') {
        state.activeRoll.sumBonus += 2;
        state.activeRoll.modifiersLog.push(`${owner.name}【臨場支援】總和 +2`);
      } else if (mode === 'minus2') {
        state.activeRoll.sumBonus -= 2;
        state.activeRoll.saboteurId = owner.id;
        state.activeRoll.modifiersLog.push(`${owner.name}【臨場支援】總和 -2`);
      } else if (mode === 'reroll') {
        const idx = payload.dieIndex;
        if (idx == null || idx < 0 || idx >= dice.length) return false;
        const before = dice[idx];
        const after = rollDie();
        dice[idx] = after;
        state.activeRoll.modifiersLog.push(`${owner.name}【臨場支援】重擲骰子 #${idx + 1}：${before} → ${after}`);
      } else {
        return false;
      }
    } else {
      return false;
    }

    // 移除手牌進棄牌堆
    owner.hand.splice(cardIdx, 1);
    state.discardPile.push(card);
    owner.stats.cardsPlayed += 1;
    if (card.cardId === 'help_support' && payload.mode !== 'minus2') {
      owner.stats.supportActions += 1;
    }
    if (owner.id === roller.id) {
      owner.cardsPlayedThisTurn += 1;
    }

    addLog(`🃏 ${state.activeRoll.modifiersLog[state.activeRoll.modifiersLog.length - 1]}`, 'gold');

    // 若因孤注一擲導致所有玩家陣亡，仍可結束檢定
    emit();
    return true;
  }

  function resolveActiveRoll() {
    if (!state.activeRoll) return;
    const roll = state.activeRoll;
    const player = getPlayer(roll.playerId);
    const locId = roll.locationId;
    const locDef = LOCATION_DEFS[locId];
    const evalRes = evaluateRoll(roll);

    state.activeRoll = null;
    state.lastRollSummary = {
      playerName: player.name,
      locationId: locId,
      locationName: locDef.shortName,
      dice: [...roll.dice],
      sumBonus: roll.sumBonus,
      totalSum: evalRes.totalSum,
      pass: evalRes.pass,
      jackpot: isTriple6(roll.rawDice) || evalRes.jackpot,
      jackpotAutoPass: Boolean(evalRes.jackpotAutoPass),
    };
    emitEvent({
      type: 'roll_resolved',
      kind: roll.kind,
      playerId: player.id,
      playerName: player.name,
      isAI: player.isAI,
      locationId: locId,
      pass: evalRes.pass,
      jackpot: state.lastRollSummary.jackpot,
      jackpotAutoPass: state.lastRollSummary.jackpotAutoPass,
      totalSum: evalRes.totalSum,
      dice: [...roll.dice],
    });

    // 1. 王炸規則：原始或調整後湊出 6-6-6 -> 直接通過檢定，並額外獲 1 線索 + 抽 1 牌
    const hadRawJackpot = isTriple6(roll.rawDice);
    if (evalRes.jackpotAutoPass) {
      logI18n('log.jackpotPass', { name: player.name, locId, dice: roll.dice.join(', ') }, 'gold');
    }
    if ((hadRawJackpot || evalRes.jackpot) && !roll.jackpotAwarded) {
      roll.jackpotAwarded = true;
      player.stats.jackpotCount += 1;
      logI18n('log.jackpotBonus', { name: player.name }, 'gold');
      if (!player.dead) {
        const fromLoc = state.locations[locId].clues > 0 ? locId : null;
        grantClue(player, 1, fromLoc, '王炸 6-6-6');
        drawCard(player.id, { reason: '王炸 6-6-6 獎勵', causePlayerId: player.id });
      }
    }

    // 2. 依地點結算成功／失敗
    const bonusPart = roll.sumBonus ? ` ${roll.sumBonus > 0 ? '+' : ''}${roll.sumBonus}` : '';
    if (roll.kind === 'altar') {
      if (evalRes.pass) {
        player.stats.altarSuccess = true;
        logI18n('log.altarSuccess', { dice: roll.dice.join(', ') }, 'success');
        triggerEnding(1, '於【村郊祭壇】成功擲出 4D6 至少 3 粒相同，阻止奉獻典禮');
        emit();
        return;
      } else {
        logI18n('log.altarFail', { dice: roll.dice.join(', ') }, 'danger');
      }
    } else if (evalRes.pass) {
      if (!evalRes.jackpotAutoPass) {
        logI18n(
          'log.searchPass',
          { name: player.name, locId, dice: roll.dice.join(', '), bonus: bonusPart, total: evalRes.totalSum },
          'success'
        );
      }
      if (!player.dead) {
        if (locId === 'bakery') {
          grantClue(player, evalRes.bakeryExtraClue ? 2 : 1, locId, locDef.name);
        } else {
          grantClue(player, 1, locId, locDef.name);
        }

        if (locId === 'attic') {
          drawCard(player.id, { reason: '聖堂樓閣搜證獎勵', causePlayerId: player.id });
        } else if (locId === 'mill' && evalRes.millExtraAp) {
          player.ap += 1;
          logI18n('log.millBonus', { name: player.name }, 'gold');
        } else if (locId === 'inn') {
          openInnPeek(player.id);
        } else if (locId === 'townhall') {
          state.pendingModals.push({ type: 'townhall_heal', playerId: player.id, remaining: 2 });
        } else if (locId === 'belltower') {
          state.pendingModals.push({ type: 'belltower_choice', playerId: player.id });
        }
      }
    } else {
      const causeId = roll.saboteurId || player.id;
      logI18n(
        'log.searchFail',
        { name: player.name, locId, dice: roll.dice.join(', '), bonus: bonusPart, total: evalRes.totalSum },
        'danger'
      );

      if (locId === 'attic') {
        if (!player.dead && player.hand.length > 0) {
          state.pendingModals.push({ type: 'discard_excess', playerId: player.id, required: 1, reason: '聖堂樓閣搜證失敗懲罰' });
        } else {
          logI18n('log.noHandDiscard', { name: player.name }, 'info');
        }
      } else if (locId === 'townhall') {
        // 鎮公所失敗：所有玩家各受 1 傷（與隊長同地者改由隊長承受）
        const captain = getCaptain();
        const capLoc = captain && !captain.dead ? captain.location : null;
        for (const p of getLivingActivePlayers()) {
          applyDamage(p.id, 1, '鎮公所與電報室搜證失敗（全體懲罰）', causeId, { snapshotCaptainLocation: capLoc });
        }
      } else {
        applyDamage(player.id, 1, `${locDef.name}搜證失敗`, causeId);
      }
    }

    // 若行動者剛因檢定失敗而死亡，稍後自動換人
    if (!checkGameOverConditions() && player.dead && state.pendingModals.length === 0) {
      finishCurrentTurn();
      return;
    }

    emit();
  }

  function openInnPeek(playerId) {
    if (state.phase !== 'playing') return;
    const peekCards = [];
    for (let i = 0; i < 2; i++) {
      if (state.deck.length === 0) {
        if (!handleDeckExhausted()) break;
      }
      if (state.deck.length > 0) peekCards.push(state.deck.pop());
    }
    if (peekCards.length === 0) return;
    state.pendingModals.push({ type: 'inn_peek', playerId, cards: peekCards });
  }

  function resolveInnPeek(keepUid) {
    const idx = state.pendingModals.findIndex((m) => m.type === 'inn_peek');
    if (idx === -1) return;
    const modal = state.pendingModals.splice(idx, 1)[0];
    const player = getPlayer(modal.playerId);

    for (const card of modal.cards) {
      if (card.uid === keepUid) {
        const def = CARD_DEFS[card.cardId];
        if (def.category === 'weakness') {
          handleWeaknessDrawn(card, player, player.id, '旅店秘密閣樓保留');
        } else {
          player.hand.push(card);
          logI18n('log.innKeep', { name: player.name }, 'info');
        }
      } else {
        state.discardPile.push(card);
      }
    }

    if (state.deck.length === 0 && state.phase === 'playing') {
      handleDeckExhausted();
    }

    checkGameOverConditions();
    emit();
  }

  function resolveTownhallHeal(targetId) {
    const idx = state.pendingModals.findIndex((m) => m.type === 'townhall_heal');
    if (idx === -1) return;
    const modal = state.pendingModals[idx];
    applyHeal(targetId, 1, '鎮公所治療分配');
    modal.remaining -= 1;
    if (modal.remaining <= 0) {
      state.pendingModals.splice(idx, 1);
    }
    emit();
  }

  function skipTownhallHeal() {
    const idx = state.pendingModals.findIndex((m) => m.type === 'townhall_heal');
    if (idx === -1) return;
    state.pendingModals.splice(idx, 1);
    emit();
  }

  function resolveBelltowerChoice(choice) {
    const idx = state.pendingModals.findIndex((m) => m.type === 'belltower_choice');
    if (idx === -1) return;
    const modal = state.pendingModals.splice(idx, 1)[0];
    const player = getPlayer(modal.playerId);

    if (choice === 'freemove') {
      player.freeMoveThisTurn = true;
      logI18n('log.btMove', { name: player.name }, 'gold');
    } else {
      applyHeal(player.id, 1, '鐘樓與地下聖堂獎勵');
    }
    emit();
  }

  // ================================
  // 主動打出手牌（自身行動與生存卡、幫助卡）
  // ================================
  function playActionCard(cardUid, targetPlayerId = null, extraOption = null) {
    if (state.phase !== 'playing' || state.activeRoll || hasBlockingModal()) return false;
    const player = getActivePlayer();
    if (player.cardsPlayedThisTurn >= 3) {
      addLog(`「${player.name}」本回合主動出牌已達上限（3 張）！`, 'danger');
      emit();
      return false;
    }

    const idx = player.hand.findIndex((c) => c.uid === cardUid);
    if (idx === -1) return false;
    const card = player.hand[idx];
    const def = CARD_DEFS[card.cardId];

    if (def.timing !== 'action') {
      addLog(`【${def.name}】須於擲骰調整階段使用！`, 'danger');
      emit();
      return false;
    }

    const target = def.requiresTarget ? getPlayer(targetPlayerId) : player;
    if (!target || target.dead || target.escaped) {
      addLog('請選擇有效的存活目標玩家。', 'danger');
      emit();
      return false;
    }

    // 冷靜搜查：先檢查出牌後手牌是否仍低於上限
    if (card.cardId === 'self_calm_search') {
      const afterHandCount = player.hand.length - 1;
      if (afterHandCount >= getHandLimit(player)) {
        addLog(`手牌數已達目前上限（${getHandLimit(player)}），無法使用【冷靜搜查】額外抽牌。`, 'danger');
        emit();
        return false;
      }
    }

    // 先從手牌移除並進棄牌堆
    player.hand.splice(idx, 1);
    state.discardPile.push(card);
    player.cardsPlayedThisTurn += 1;
    player.stats.cardsPlayed += 1;
    if (
      def.category === 'help' ||
      card.cardId === 'self_deep_heal' ||
      card.cardId === 'self_sedative'
    ) {
      player.stats.supportActions += 1;
    }

    switch (card.cardId) {
      case 'self_deep_heal':
        applyHeal(player.id, 2, '深度治療劑');
        break;
      case 'self_sedative':
        applyHeal(player.id, 1, '鎮靜藥劑');
        break;
      case 'self_adrenaline':
        player.ap += 1;
        logI18n('log.playAdrenaline', { name: player.name, ap: player.ap }, 'gold');
        break;
      case 'self_calm_search':
        logI18n('log.playCalm', { name: player.name }, 'info');
        drawCard(player.id, { reason: '冷靜搜查', causePlayerId: player.id });
        break;
      case 'self_shortcut':
        player.freeMoveThisTurn = true;
        player.ignoreRestrictionCharges += 1;
        logI18n('log.playShortcut', { name: player.name }, 'gold');
        break;
      case 'help_firstaid':
        logI18n('log.playFirstAid', { name: player.name, target: target.name }, 'success');
        applyHeal(target.id, 2, '幫助卡牌・急救包');
        break;
      case 'help_burden':
        if (target.id === player.id) {
          target.ap += 1;
          logI18n('log.playBurdenSelf', { name: player.name }, 'gold');
        } else {
          target.pendingBonusAp += 1;
          logI18n('log.playBurdenOther', { name: player.name, target: target.name }, 'gold');
        }
        break;
      case 'help_guide':
        if (target.id === player.id) {
          target.freeMoveThisTurn = true;
          logI18n('log.playGuideSelf', { name: player.name }, 'gold');
        } else {
          target.freeMoveNextTurn = true;
          logI18n('log.playGuideOther', { name: player.name, target: target.name }, 'gold');
        }
        break;
      case 'help_awaken':
        logI18n('log.playAwaken', { name: player.name, target: target.name }, 'gold');
        drawCard(target.id, { reason: '清醒喚醒', causePlayerId: player.id });
        break;
      case 'help_dispel': {
        const hasNeg = target.visionDistorted || target.apPenaltyNext > 0 || state.lockdownRoundsLeft > 0;
        if (extraOption === 'cleanse' && hasNeg) {
          if (target.visionDistorted) {
            target.visionDistorted = false;
            logI18n('log.playDispelVision', { name: player.name, target: target.name }, 'success');
          } else if (target.apPenaltyNext > 0) {
            target.apPenaltyNext = Math.max(0, target.apPenaltyNext - 1);
            logI18n('log.playDispelAbyss', { name: player.name, target: target.name }, 'success');
          } else if (state.lockdownRoundsLeft > 0) {
            state.lockdownRoundsLeft = 0;
            logI18n('log.playDispelLockdown', { name: player.name }, 'success');
          }
        } else {
          target.weaknessShield = true;
          logI18n('log.playDispelShield', { name: player.name, target: target.name }, 'success');
        }
        break;
      }
    }

    checkGameOverConditions();
    emit();
    return true;
  }

  // ================================
  // 弱點卡獨立狀態機（weaknessReveal）與強制結算
  // ================================
  function handleWeaknessDrawn(card, player, causePlayerId, source = '抽牌') {
    const def = CARD_DEFS[card.cardId];
    logI18n('log.weakDrawn', { name: player.name, cardId: card.cardId, source }, 'danger', {
      silentToast: true,
    });

    if (player.isAI) {
      const result = applyWeaknessCardEffect(card, player.id, causePlayerId);
      emitEvent({
        type: 'weakness_observer_notice',
        id: uidCounter++,
        cardId: card.cardId,
        cardName: def.name,
        cardImage: def.image,
        summary: def.summary,
        drawerId: player.id,
        drawerName: player.name,
        drawerIsAI: true,
        source,
        shielded: Boolean(result && result.shielded),
      });
      checkGameOverConditions();
      return;
    }

    const revealObj = {
      id: uidCounter++,
      card,
      cardId: card.cardId,
      drawerId: player.id,
      drawerName: player.name,
      drawerIsAI: false,
      source,
      causePlayerId,
      createdAt: Date.now(),
    };

    if (!state.weaknessReveal) {
      state.weaknessReveal = revealObj;
    } else {
      state.weaknessQueue.push(revealObj);
    }

    emitEvent({
      type: 'weakness_human_drawn',
      id: revealObj.id,
      cardId: card.cardId,
      cardName: def.name,
      cardImage: def.image,
      summary: def.summary,
      drawerId: player.id,
      drawerName: player.name,
      drawerIsAI: false,
      source,
      shielded: Boolean(player.weaknessShield && ['weak_burn', 'weak_vision', 'weak_lockdown'].includes(card.cardId)),
    });
  }

  function applyWeaknessCardEffect(card, drawerId, causePlayerId) {
    const drawer = getPlayer(drawerId);
    let shielded = false;

    state.discardPile.push(card);

    const consumeShield = (p) => {
      if (p && p.weaknessShield) {
        p.weaknessShield = false;
        shielded = true;
        logI18n('log.weakShielded', { name: p.name, cardId: card.cardId }, 'success');
        return true;
      }
      return false;
    };

    switch (card.cardId) {
      case 'weak_burn': {
        if (!consumeShield(drawer)) {
          applyDamage(drawer.id, 1, '體內灼燒幻覺', causePlayerId);
          if (!drawer.dead && drawer.hand.length > 0) {
            const randIdx = Math.floor(Math.random() * drawer.hand.length);
            const dropped = drawer.hand.splice(randIdx, 1)[0];
            state.discardPile.push(dropped);
            logI18n('log.weakBurnDrop', { name: drawer.name, cardId: dropped.cardId }, 'danger');
          }
        }
        break;
      }
      case 'weak_vision': {
        if (!consumeShield(drawer)) {
          drawer.visionDistorted = true;
          logI18n('log.weakVision', { name: drawer.name }, 'danger');
        }
        break;
      }
      case 'weak_lockdown': {
        if (!consumeShield(drawer)) {
          state.lockdownRoundsLeft = Math.max(state.lockdownRoundsLeft, getLivingActivePlayers().length);
          logI18n('log.weakLockdown', {}, 'danger');
        }
        break;
      }
      case 'weak_hysteria': {
        const living = getLivingActivePlayers();
        if (living.length > 0) {
          const maxHpNow = Math.max(...living.map((p) => p.hp));
          const targets = living.filter((p) => p.hp === maxHpNow);
          const captain = getCaptain();
          const capLoc = captain && !captain.dead ? captain.location : null;
          for (const t of targets) {
            if (!consumeShield(t)) {
              applyDamage(t.id, 1, '弱點・集體歇斯底里', causePlayerId, { snapshotCaptainLocation: capLoc });
            }
          }
        }
        break;
      }
      case 'weak_ergot': {
        const needPickIds = [];
        const captain = getCaptain();
        const capLoc = captain && !captain.dead ? captain.location : null;
        for (const p of getLivingActivePlayers()) {
          if (consumeShield(p)) continue;
          if (p.hand.length === 0) {
            applyDamage(p.id, 1, '弱點・麥角與夢魔（無手牌改受 1 傷）', causePlayerId, { snapshotCaptainLocation: capLoc });
          } else if (p.hand.length === 1) {
            const dropped = p.hand.pop();
            state.discardPile.push(dropped);
            logI18n('log.weakErgotAuto', { name: p.name, cardId: dropped.cardId }, 'danger');
          } else {
            needPickIds.push(p.id);
          }
        }
        if (needPickIds.length > 0) {
          state.pendingModals.unshift({
            type: 'ergot_discard',
            playerIds: needPickIds,
            causePlayerId,
          });
        }
        break;
      }
      case 'weak_abyss': {
        if (state.identitiesDealt) {
          const active = getActivePlayer();
          for (const p of getLivingActivePlayers()) {
            if (p.isCaptain) continue;
            if (consumeShield(p)) continue;
            if (p.id === active.id) {
              p.ap = Math.max(0, p.ap - 1);
              logI18n('log.weakAbyssNow', { name: p.name, ap: p.ap }, 'danger');
            } else {
              p.apPenaltyNext += 1;
              logI18n('log.weakAbyssNext', { name: p.name }, 'danger');
            }
          }
        } else {
          if (!consumeShield(drawer)) {
            applyDamage(drawer.id, 1, '弱點・深淵回響（尚未抽身分卡改受 1 傷）', causePlayerId);
          }
        }
        break;
      }
    }

    return { shielded };
  }

  function confirmWeaknessReveal() {
    if (!state || !state.weaknessReveal) return false;
    const reveal = state.weaknessReveal;
    state.weaknessReveal = state.weaknessQueue.length > 0 ? state.weaknessQueue.shift() : null;

    applyWeaknessCardEffect(reveal.card, reveal.drawerId, reveal.causePlayerId);

    if (!checkGameOverConditions()) {
      const active = getActivePlayer();
      if (active.dead && !hasBlockingModal()) {
        finishCurrentTurn();
        return true;
      }
    }

    emit();
    return true;
  }

  function confirmWeaknessModal() {
    return confirmWeaknessReveal();
  }

  function resolveErgotDiscard(playerId, cardUid) {
    const idx = state.pendingModals.findIndex((m) => m.type === 'ergot_discard');
    if (idx === -1) return;
    const modal = state.pendingModals[idx];
    const p = getPlayer(playerId);
    const cIdx = p.hand.findIndex((c) => c.uid === cardUid);
    if (cIdx === -1) return;

    const dropped = p.hand.splice(cIdx, 1)[0];
    state.discardPile.push(dropped);
    logI18n('log.weakErgotPick', { name: p.name, cardId: dropped.cardId }, 'danger');

    modal.playerIds = modal.playerIds.filter((id) => id !== playerId);
    if (modal.playerIds.length === 0) {
      state.pendingModals.splice(idx, 1);
    }
    emit();
  }

  function resolveExcessDiscard(playerId, cardUid) {
    const idx = state.pendingModals.findIndex((m) => m.type === 'discard_excess');
    if (idx === -1) return;
    const modal = state.pendingModals[idx];
    if (modal.playerId !== playerId) return;
    const p = getPlayer(playerId);
    const cIdx = p.hand.findIndex((c) => c.uid === cardUid);
    if (cIdx === -1) return;

    const dropped = p.hand.splice(cIdx, 1)[0];
    state.discardPile.push(dropped);
    logI18n('log.discardExcess', { name: p.name, cardId: dropped.cardId, reasonParen: modal.reason || '' }, 'info');

    modal.required -= 1;
    if (modal.required <= 0 || p.hand.length === 0) {
      const wasEndTurn = !modal.reason;
      state.pendingModals.splice(idx, 1);
      if (wasEndTurn) {
        finishCurrentTurn();
        return;
      }
    }
    emit();
  }

  function dismissStageModal() {
    const idx = state.pendingModals.findIndex((m) => m.type === 'stage');
    if (idx === -1) return;
    state.pendingModals.splice(idx, 1);
    emit();
  }

  function confirmTurnHandoff() {
    const idx = state.pendingModals.findIndex((m) => m.type === 'turn_handoff');
    if (idx === -1) return;
    state.pendingModals.splice(idx, 1);
    state.handHidden = false;
    emit();
  }

  function toggleHandHidden() {
    state.handHidden = !state.handHidden;
    emit();
  }

  // ================================
  // 結局與防死局檢查
  // ================================
  function checkGameOverConditions() {
    if (!state || state.phase === 'ended') return true;

    const living = getLivingActivePlayers();
    if (living.length === 0) {
      triggerEnding(2, '全體未逃離玩家皆已陣亡');
      return true;
    }

    // 防死局：檢查場上剩餘線索 + 掉落線索 + 存活玩家持有線索是否已不足以推進或祭壇擲骰
    const teamClues = getTotalTeamClues();
    const mapClues = getMapRemainingClues();
    const totalPossible = teamClues + mapClues;

    if (state.stage === 1 && !state.stage1Submitted) {
      const hospAvail =
        state.locations.hospital.clues + state.locations.hospital.droppedClues + teamClues;
      if (hospAvail < state.players.length * 2 && !living.some((p) => p.ignoreRestrictionCharges > 0)) {
        triggerEnding(2, '醫院可用線索已不足以完成階段一上繳門檻');
        return true;
      }
    } else if (state.stage === 2) {
      if (totalPossible < state.players.length * 2) {
        triggerEnding(2, '全場與存活玩家總線索已不足以推進階段三');
        return true;
      }
    } else if (state.stage === 3) {
      const hasEscapableChronicler = living.some(
        (p) => p.roleId === 'role_chronicler' && p.clues >= getChroniclerClueThreshold()
      );
      if (totalPossible < 2 && !hasEscapableChronicler) {
        triggerEnding(2, '全場與存活玩家總線索不足 2 個，已無法於村郊祭壇擲骰');
        return true;
      }
    }

    return false;
  }

  function triggerEnding(endingNum, reason) {
    if (state.phase === 'ended') return;
    state.phase = 'ended';
    state.ending = endingNum;
    state.endingReason = reason;
    state.activeRoll = null;
    state.clueRequest = null;
    state.weaknessReveal = null;
    state.weaknessQueue = [];
    state.pendingModals = [];

    // 若單人局或隊長已死或結局 2，自動鎖定無需隊長猜測；若隊長為 AI 則自動推測並鎖定
    const captain = getCaptain();
    if (endingNum !== 1 || state.players.length === 1 || !captain || captain.dead) {
      state.captainGuessesLocked = true;
    } else if (captain.isAI) {
      for (const m of state.players) {
        if (m.isCaptain) continue;
        if (m.escaped) {
          state.captainGuesses[m.id] = 'role_chronicler';
        } else {
          const choices = ['role_investigator', 'role_realist', 'role_cultist', 'role_chronicler'];
          state.captainGuesses[m.id] = choices[Math.floor(Math.random() * choices.length)];
        }
      }
      state.captainGuessesLocked = true;
    }

    logI18n('log.ending', { endingNum, reason }, 'story');
  }

  function setCaptainGuess(playerId, roleId) {
    if (!state || state.phase !== 'ended') return;
    state.captainGuesses[playerId] = roleId;
    emit();
  }

  function lockCaptainGuesses() {
    if (!state || state.phase !== 'ended') return;
    state.captainGuessesLocked = true;
    emit();
  }

  function toggleCultistKillOverride(playerId) {
    if (!state || state.phase !== 'ended') return;
    state.cultistKillOverrides[playerId] = !state.cultistKillOverrides[playerId];
    emit();
  }

  function computePlayerOutcomes() {
    const n = state.players.length;
    const allAlive = state.players.every((p) => !p.dead);
    const totalHp = state.players.reduce((s, p) => s + p.hp, 0);
    const realistThreshold = n * 3;

    const maxDamage = Math.max(0, ...state.players.map((p) => p.stats.damageTaken));
    const maxClues = Math.max(0, ...state.players.map((p) => p.stats.cluesGained));
    const maxSupport = Math.max(0, ...state.players.map((p) => p.stats.supportActions));
    const nameJoiner = typeof I18N !== 'undefined' && I18N.getLocale() === 'en' ? ', ' : '、';

    const makeBadge = (key, icon, tone) => {
      const b = typeof I18N !== 'undefined' ? I18N.getBadge(key) : { title: key, reason: '' };
      return { icon, title: b.title, tone, reason: b.reason };
    };

    const results = state.players.map((p) => {
      const roleId = p.roleId || (p.isCaptain ? 'role_captain' : null);
      const roleDef = roleId ? ROLE_DEFS[roleId] : null;
      let won = false;
      let detail = '';
      let canToggleCultistIndirect = false;

      if (p.isCaptain) {
        won = !p.dead && state.ending === 1;
        if (n > 1 && state.identitiesDealt) {
          const teammates = state.players.filter((m) => !m.isCaptain);
          const correct = teammates.filter((m) => state.captainGuesses[m.id] === m.roleId).length;
          detail = won
            ? _t('outcome.capWinGuess', { correct, total: teammates.length })
            : _t('outcome.capLoseGuess', {
                reason: p.dead ? _t('outcome.capDead') : _t('outcome.capNoEnd1'),
                correct,
                total: teammates.length,
              });
        } else {
          detail = won ? _t('outcome.capSoloWin') : p.dead ? _t('outcome.capSoloDead') : _t('outcome.capSoloEnd2');
        }
      } else if (roleId === 'role_investigator') {
        won = state.ending === 1;
        detail = won ? _t('outcome.invWin') : _t('outcome.invLose');
      } else if (roleId === 'role_realist') {
        won = allAlive && totalHp >= realistThreshold;
        detail = won
          ? _t('outcome.realistWin', { hp: totalHp, threshold: realistThreshold })
          : !allAlive
          ? _t('outcome.realistDead')
          : _t('outcome.realistLowHp', { hp: totalHp, threshold: realistThreshold });
      } else if (roleId === 'role_cultist') {
        const deadInvestigators = state.players.filter((m) => m.dead || m.hp <= 0);
        won = Boolean(state.cultistVictoryAchieved || deadInvestigators.length > 0);
        canToggleCultistIndirect = false;
        if (won) {
          const names = deadInvestigators.map((m) => m.name).join(nameJoiner) || _t('rail.roleInvestigator');
          detail = _t('outcome.cultistWin', { names });
        } else {
          detail = _t('outcome.cultistLose');
        }
      } else if (roleId === 'role_chronicler') {
        won = Boolean(p.escaped);
        detail = won ? _t('outcome.chronWin') : _t('outcome.chronLose', { need: getChroniclerClueThreshold() });
      } else {
        won = state.ending === 1;
        detail = _t('outcome.noId');
      }

      // 依優先順序頒發 1 個專屬個人稱號徽章（取代單一 MVP）
      let badge = makeBadge('default', '🧭', 'slate');
      if (
        p.isCaptain &&
        ((p.stats.damageTaken > 0 && p.stats.damageTaken === maxDamage) || (!p.dead && state.ending === 1))
      ) {
        badge = makeBadge('captain', '🛡️', 'gold');
      } else if (p.stats.jackpotCount > 0 || p.stats.altarSuccess) {
        badge = makeBadge('miracle', '✨', 'gold');
      } else if (roleId === 'role_cultist' && won) {
        badge = makeBadge('cultist', '🐙', 'crimson');
      } else if (roleId === 'role_realist' && won) {
        badge = makeBadge('realist', '⚖️', 'mist');
      } else if (roleId === 'role_chronicler' && Boolean(p.escaped)) {
        badge = makeBadge('chronicler', '✒️', 'gold');
      } else if (p.stats.cluesGained > 0 && p.stats.cluesGained === maxClues) {
        badge = makeBadge('clues', '🏮', 'gold');
      } else if (p.stats.supportActions > 0 && p.stats.supportActions === maxSupport) {
        badge = makeBadge('healer', '🩹', 'sage');
      }

      return {
        player: p,
        roleDef,
        won,
        detail,
        canToggleCultistIndirect,
        stats: { ...p.stats },
        badge,
        isHighlight: false,
      };
    });

    // 在達成個人勝利條件且數據表現最突出的一位玩家旁加上低調【本局亮點】標記（不排總分名次）
    const winners = results.filter((r) => r.won);
    if (winners.length > 0) {
      let best = winners[0];
      let bestScore = -1;
      for (const r of winners) {
        const s = r.stats;
        const score =
          s.cluesGained * 3 +
          s.supportActions * 2 +
          s.damageTaken +
          s.cardsPlayed +
          (s.altarSuccess ? 6 : 0) +
          s.jackpotCount * 4;
        if (score > bestScore) {
          bestScore = score;
          best = r;
        }
      }
      best.isHighlight = true;
    }

    return results;
  }

  // =========================================================================
  // 線上房間遠端同步代理（保留 100% 單機／離線 Hotseat 與 AI 執行路徑不變）
  // =========================================================================
  let remoteMode = false;
  let remoteBridge = null;

  function setRemoteMode(enabled, bridge = null) {
    remoteMode = Boolean(enabled && bridge);
    remoteBridge = remoteMode ? bridge : null;
  }

  function isRemoteMode() {
    return remoteMode;
  }

  function applyRemoteSnapshot(snapshot) {
    if (!snapshot) return;
    state = snapshot;
    emit();
  }

  function dispatchRemoteEvent(evt) {
    if (!evt) return;
    emitEvent(evt);
  }

  function exportRawState() {
    if (!state) return null;
    return {
      uidCounter,
      state: JSON.parse(JSON.stringify(state)),
    };
  }

  function importRawState(saved) {
    if (!saved || !saved.state) return false;
    uidCounter = Math.max(1, Number(saved.uidCounter) || 1);
    state = JSON.parse(JSON.stringify(saved.state));
    return true;
  }

  function remoteWrap(actionType, mapArgs, localFn) {
    return function (...args) {
      if (remoteMode && remoteBridge && typeof remoteBridge.sendAction === 'function') {
        const payload = typeof mapArgs === 'function' ? mapArgs(...args) : {};
        remoteBridge.sendAction(actionType, payload || {});
        return true;
      }
      return localFn(...args);
    };
  }

  return {
    subscribe,
    onEvent,
    getState,
    exportRawState,
    importRawState,
    setRemoteMode,
    isRemoteMode,
    applyRemoteSnapshot,
    dispatchRemoteEvent,
    getPlayer,
    getActivePlayer,
    getCaptain,
    getHandLimit,
    getChroniclerClueThreshold,
    getLivingActivePlayers,
    getTotalTeamClues,
    getMapRemainingClues,
    syncLocalizedNames,
    startGame,
    resetState,
    hasBlockingModal,
    getHumanActiveCount,
    canMoveTo,
    moveActivePlayer: remoteWrap('MOVE_PLAYER', (locationId) => ({ locationId }), moveActivePlayer),
    canSubmitStageClues,
    submitStageClues: remoteWrap(
      'SHARE_CLUE',
      (contributions) => ({ mode: 'request', contributions }),
      submitStageClues
    ),
    requestStageClueSubmission: remoteWrap(
      'SHARE_CLUE',
      (contributions) => ({ mode: 'request', contributions }),
      requestStageClueSubmission
    ),
    respondClueRequest: remoteWrap(
      'SHARE_CLUE',
      (accept, reason) => ({ mode: 'respond', accept: Boolean(accept), reason: reason || '' }),
      respondClueRequest
    ),
    cancelClueRequest: remoteWrap('CANCEL_CLUE_REQUEST', () => ({}), cancelClueRequest),
    getDeclinedClueDonorsThisRound,
    pickupDroppedClues: remoteWrap('PICKUP_CLUES', () => ({}), pickupDroppedClues),
    canChroniclerEscape,
    executeChroniclerEscape: remoteWrap('CHRONICLER_ESCAPE', () => ({}), executeChroniclerEscape),
    evaluateRoll,
    startSearchRoll: remoteWrap('ROLL_3D6', () => ({}), startSearchRoll),
    canStartAltarRoll,
    startAltarRoll: remoteWrap('ROLL_4D6_ALTAR', () => ({}), startAltarRoll),
    applyRollCard: remoteWrap(
      'APPLY_ROLL_CARD',
      (ownerId, cardUid, payload) => ({ ownerId, cardUid, payload: payload || {} }),
      applyRollCard
    ),
    resolveActiveRoll: remoteWrap('RESOLVE_ROLL', () => ({}), resolveActiveRoll),
    resolveInnPeek: remoteWrap(
      'RESOLVE_MODAL',
      (keepUid) => ({ modalType: 'inn_peek', keepUid }),
      resolveInnPeek
    ),
    resolveTownhallHeal: remoteWrap(
      'RESOLVE_MODAL',
      (targetId) => ({ modalType: 'townhall_heal', targetId }),
      resolveTownhallHeal
    ),
    skipTownhallHeal: remoteWrap(
      'RESOLVE_MODAL',
      () => ({ modalType: 'skip_townhall_heal' }),
      skipTownhallHeal
    ),
    resolveBelltowerChoice: remoteWrap(
      'RESOLVE_MODAL',
      (choice) => ({ modalType: 'belltower_choice', choice }),
      resolveBelltowerChoice
    ),
    playActionCard: remoteWrap(
      'PLAY_CARD',
      (cardUid, targetId, extraChoice) => ({ cardUid, targetId: targetId || null, extraChoice: extraChoice || null }),
      playActionCard
    ),
    confirmWeaknessReveal: remoteWrap('CONFIRM_WEAKNESS', () => ({}), confirmWeaknessReveal),
    confirmWeaknessModal: remoteWrap('CONFIRM_WEAKNESS', () => ({}), confirmWeaknessModal),
    resolveErgotDiscard: remoteWrap(
      'RESOLVE_MODAL',
      (playerId, cardUid) => ({ modalType: 'ergot_discard', playerId, cardUid }),
      resolveErgotDiscard
    ),
    resolveExcessDiscard: remoteWrap(
      'RESOLVE_MODAL',
      (cardUid) => ({ modalType: 'discard_excess', cardUid }),
      resolveExcessDiscard
    ),
    dismissStageModal: remoteWrap('RESOLVE_MODAL', () => ({ modalType: 'dismiss_stage' }), dismissStageModal),
    confirmTurnHandoff,
    toggleHandHidden,
    requestEndTurn: remoteWrap('END_TURN', () => ({}), requestEndTurn),
    setCaptainGuess: remoteWrap(
      'SET_CAPTAIN_GUESS',
      (targetId, roleId) => ({ targetId, roleId }),
      setCaptainGuess
    ),
    lockCaptainGuesses: remoteWrap('LOCK_CAPTAIN_GUESSES', () => ({}), lockCaptainGuesses),
    toggleCultistKillOverride,
    computePlayerOutcomes,
  };
}

const GameEngine = createGameEngineInstance();

if (typeof module !== 'undefined' && module.exports) {
  module.exports = { createGameEngineInstance, GameEngine };
}
