/**
 * 《1951：被詛咒的麵包》（1951: The Cursed Bread）
 * 遊戲核心規則引擎（Hotseat 單機／本機輪流）
 */

const GameEngine = (() => {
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

  function addLog(text, tone = 'info', opts = {}) {
    if (!state) return;
    const entry = {
      id: uidCounter++,
      round: state.round,
      text,
      tone, // info | gold | danger | success | story
    };
    state.logs.unshift(entry);
    if (state.logs.length > 120) state.logs.pop();
    if (!opts.silentToast) {
      emitEvent({ type: 'action_toast', text, tone });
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
    const modeDesc = aiCount > 0 ? `（${humanCount} 真人 ＋ ${aiCount} 智能 AI）` : `（${humanCount} 真人本機輪流）`;

    addLog(`調查開始！共 ${n} 名玩家${modeDesc}，共同牌庫 ${state.deck.length} 張，全員位於【聖心市立醫院】。`, 'story');
    addLog(`由隊長「${players[capIdx].name}」${players[capIdx].isAI ? '（AI）' : ''}擔任先手。`, 'gold');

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

    addLog(`── 第 ${state.round} 輪：輪到「${player.name}」${player.isAI ? '（AI）' : ''}行動（AP: ${player.ap}）──`, 'gold');

    // 開始階段：手牌未達上限時抽 1 牌
    const limit = getHandLimit(player);
    if (player.hand.length < limit) {
      drawCard(player.id, { reason: '回合開始抽牌', causePlayerId: player.id });
    } else {
      addLog(`「${player.name}」手牌已達目前上限（${player.hand.length}/${limit}），略過回合開始抽牌。`, 'info');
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
        addLog('【封鎖與戒嚴】效果已於本輪結束時解除。', 'info');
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
        triggerEnding(2, '已無可繼續行動的玩家');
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
      addLog('共同牌庫第 1 次抽乾（1～2 人局上限）！', 'danger');
      triggerEnding(2, '1～2 人局共同牌庫第 1 次抽乾');
      return false;
    }
    if (state.deckExhaustCount === 1) {
      if (state.discardPile.length === 0) {
        triggerEnding(2, '共同牌庫抽乾且棄牌堆無牌可洗混');
        return false;
      }
      state.deck = shuffle(state.discardPile);
      state.discardPile = [];
      addLog(`共同牌庫第 1 次抽乾！已將棄牌堆洗混重組（剩餘 ${state.deck.length} 張）。第 2 次抽乾將觸發結局 2。`, 'danger');
      return true;
    }
    addLog('共同牌庫第 2 次抽乾（3～4 人局上限）！', 'danger');
    triggerEnding(2, '3～4 人局共同牌庫第 2 次抽乾');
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
      addLog(`「${player.name}」抽了 1 張牌（${opts.reason || '抽牌'}）。`, 'info');
      emitEvent({
        type: 'card_drawn',
        playerId: player.id,
        isAI: Boolean(player.isAI),
        reason: opts.reason || '抽牌',
      });
    }

    if (deckNowEmpty && state.phase === 'playing') {
      // 若為弱點卡，先讓牌庫重組（3-4人第1次）；若達觸發結局上限，於弱點結算後或立刻觸發結局2
      if (state.players.length >= 3 && state.deckExhaustCount === 0) {
        handleDeckExhausted();
      } else {
        // 標記待觸發抽乾結局（若剛好沒弱點彈窗就直接觸發，有弱點則保留提示）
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
    if (
      captain &&
      !captain.dead &&
      !captain.escaped &&
      target.id !== captain.id &&
      captainAtLoc === target.location
    ) {
      actualVictim = captain;
      addLog(
        `🛡️ 因與隊長同地，${target.name} 來自「${sourceDesc}」的 ${amount} 點傷害改由隊長「${captain.name}」承受！`,
        'danger'
      );
    } else {
      addLog(`🩸「${actualVictim.name}」受到 ${amount} 點傷害（${sourceDesc}）。`, 'danger');
    }

    const hpBefore = actualVictim.hp;
    actualVictim.hp = Math.max(0, actualVictim.hp - amount);
    actualVictim.stats.damageTaken += Math.max(0, hpBefore - actualVictim.hp);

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
      state.locations[player.location].droppedClues += player.clues;
      addLog(
        `💀「${player.name}」陣亡（${sourceDesc}）！身上 ${player.clues} 個線索掉落於【${LOCATION_DEFS[player.location].name}】。`,
        'danger'
      );
      player.clues = 0;
    } else {
      addLog(`💀「${player.name}」陣亡（${sourceDesc}）！`, 'danger');
    }

    if (!wasAlreadyAchieved) {
      addLog('🐙 場上已有調查員陣亡（不論死因來源）——【古神的狂信徒】已達成勝利要求！', 'danger');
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
      addLog('⚠️ 隊長已陣亡！同地承傷／治療轉移失效，但遊戲仍可繼續推進結局 1。', 'danger');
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
    if (
      captain &&
      !captain.dead &&
      !captain.escaped &&
      target.id !== captain.id &&
      captain.location === target.location
    ) {
      actualTarget = captain;
      addLog(
        `🛡️ 因與隊長同地，依同地治療規則改由隊長「${captain.name}」接受治療（${sourceDesc}）。`,
        'info'
      );
    }

    const before = actualTarget.hp;
    actualTarget.hp = Math.min(actualTarget.maxHp, actualTarget.hp + amount);
    const healed = actualTarget.hp - before;
    if (healed > 0) {
      addLog(`💚「${actualTarget.name}」回復 ${healed} 點生命（${actualTarget.hp}/${actualTarget.maxHp}，${sourceDesc}）。`, 'success');
    } else {
      addLog(`「${actualTarget.name}」生命已滿（${actualTarget.hp}/${actualTarget.maxHp}）。`, 'info');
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
              addLog(`🏥 階段一醫院獎勵：全隊累積達 ${state.stage1CluesGained} 線索，隊長「${captain.name}」回復 1 點生命！`, 'success');
            }
          }
        }
      }
    }
    if (gained > 0) {
      player.stats.cluesGained += gained;
      addLog(`🔍「${player.name}」獲得 ${gained} 個線索（${sourceDesc}，現持 ${player.clues} 個）。`, 'gold');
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
    const fromName = LOCATION_DEFS[player.location].name;
    player.location = destId;
    addLog(
      `🚶「${player.name}」從【${fromName}】移動至【${LOCATION_DEFS[destId].name}】（消耗 ${check.cost} AP${check.usesIgnoreCharge ? '，使用暗巷捷徑無視限制' : ''}）。`,
      'info'
    );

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
          label: `上繳 ${needed} 線索以解鎖離開醫院`,
        };
      }
    }
    if (state.stage === 2 && active.location === 'hospital') {
      if (getTotalTeamClues() >= needed) {
        return {
          stage: 2,
          needed,
          label: `於醫院獻上 ${needed} 線索推進階段三`,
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
    // contributions: { [playerId]: amount }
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
      addLog(`📜 全隊已上繳 ${req.needed} 個線索，獲准離開【聖心市立醫院】！請非隊長成員（1人局為自己）前往【聖堂樓閣】推進階段二。`, 'story');
      checkStage2Trigger();
    } else if (req.stage === 2) {
      state.stage = 3;
      if (!state.unlockedStages.includes(3)) state.unlockedStages.push(3);
      addLog(`📜 已於【聖心市立醫院】獻上 ${req.needed} 個線索！劇情推進至【階段三・瘋癲的奉獻典禮】！`, 'story');
      state.pendingModals.push({ type: 'stage', stage: 3 });
    }

    checkGameOverConditions();
    emit();
    return true;
  }

  // 發起線索上繳／隊友線索索取流程（若動用他人線索，絕不硬扣，必先徵得該隊友同意或 AI 陣營判斷）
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

    // 僅由發起者本人提供，無需向隊友索取：直接獻上並觸發線索飛行動畫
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
    const firstDonor = getPlayer(pendingDonors[0].playerId);
    addLog(
      `📨「${initiator.name}」向「${firstDonor.name}」尋求 ${pendingDonors[0].amount} 個線索以推進階段任務…`,
      'gold',
      { silentToast: true }
    );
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
      // 拒絕：絕不扣除該隊友任何線索，清除請求視窗並提示改向其他隊友求助或取消
      recordDeclinedClueDonor(reqObj.initiatorId, donor.id);
      state.clueRequest = null;
      state.pendingModals = state.pendingModals.filter((m) => m.type !== 'clue_request');
      const reasonSuffix = reason ? `（${reason}）` : '';
      addLog(
        `✋「${donor.name}」拒絕提供線索${reasonSuffix}，未扣除其線索；可改向其他隊友求助或取消推進。`,
        'danger'
      );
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

    // 接受：立即播放發光金色放大鏡從該隊友飛向左上角團隊線索條
    emitEvent({
      type: 'clue_fly_fx',
      fromPlayerId: donor.id,
      amount: current.amount,
      delayMs: 0,
      stage: reqObj.stage,
    });
    addLog(`✨「${donor.name}」接受了線索索取，提供 ${current.amount} 個線索以推進任務！`, 'gold');

    reqObj.approvedDonors.push(current);
    reqObj.pendingDonors.shift();

    if (reqObj.pendingDonors.length > 0) {
      reqObj.currentDonor = reqObj.pendingDonors[0];
      emit();
      return true;
    }

    // 全部被索取的隊友皆已同意：正式扣除並推進任務！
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
    addLog('🕯️ 眾人抵達【聖堂樓閣】，劇情推進至【階段二・閣樓低語與分歧】！醫院回血效果即日起失效。', 'story');

    if (n > 1 && !state.identitiesDealt) {
      const pool = shuffle(IDENTITY_POOL);
      for (const p of state.players) {
        if (!p.isCaptain) {
          p.roleId = pool.pop();
        }
      }
      state.identitiesDealt = true;
      addLog('🎭 除隊長以外的玩家皆已秘密抽取 1 張【身分辨認卡】！請輪流點擊「秘密查看身分」確認各自勝利條件。', 'story');
    }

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
    addLog(`🔎「${player.name}」花費 1 AP 拾取了掉落於【${LOCATION_DEFS[player.location].name}】的 ${count} 個線索。`, 'gold');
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
    addLog(
      `🏃‍♂️ 身分揭曉！「${player.name}」竟是【偏執的記錄者】！在【村郊祭壇】帶著 ${takenClues} 個線索獨自逃離（該批線索移出遊戲），達成個人勝利！`,
      'story'
    );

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
      const locBonusNotes = {
        bakery: '王炸！3 個 6 · 直接通過檢定（同時觸發麵包坊獎勵：額外多獲 1 線索）',
        mill: '王炸！3 個 6 · 直接通過檢定（同時觸發磨坊獎勵：額外獲得 +1 AP）',
        inn: '王炸！3 個 6 · 直接通過檢定（成功可檢視牌庫頂 2 張牌：1 保留、1 棄掉）',
        townhall: '王炸！3 個 6 · 直接通過檢定（成功可分配 2 點治療給任意地點的隊友）',
        belltower: '王炸！3 個 6 · 直接通過檢定（成功可二選一：本回合免費移動 或 治療 1 傷）',
      };
      return {
        rawSum,
        totalSum,
        pass: true,
        jackpot: true,
        jackpotAutoPass: true,
        conditionText: '王炸！3 個 6 · 直接通過檢定',
        bonusNote: locBonusNotes[roll.locationId] || '王炸！3 個 6 · 直接通過檢定',
        bakeryExtraClue: roll.locationId === 'bakery',
        millExtraAp: roll.locationId === 'mill',
      };
    }

    const jackpot = isTriple6(dice);

    let pass = false;
    let conditionText = '';
    let bonusNote = '';
    let bakeryExtraClue = false;
    let millExtraAp = false;

    switch (roll.locationId) {
      case 'hospital': {
        const target = 11 + mod;
        pass = totalSum >= target;
        conditionText = `總和 ≥ ${target}${mod ? '（含視線扭曲 +2）' : ''}`;
        break;
      }
      case 'attic': {
        const maxSum = 15 - mod;
        pass = hasPair(dice) && totalSum <= maxSum;
        conditionText = `擲出一對且總和 ≤ ${maxSum}${mod ? '（含視線扭曲 -2）' : ''}`;
        break;
      }
      case 'bakery': {
        const target = 12 + mod;
        const straight = isStraight3(dice);
        pass = totalSum >= target || straight;
        conditionText = `總和 ≥ ${target} 或順子${mod ? '（含視線扭曲 +2）' : ''}`;
        if (pass && (jackpot || totalSum >= target + 4)) {
          bakeryExtraClue = true;
          bonusNote = '觸發麵包坊獎勵：額外多獲 1 線索！';
        }
        break;
      }
      case 'mill': {
        const target = 14 + mod;
        pass = totalSum >= target;
        conditionText = `總和 ≥ ${target}${mod ? '（含視線扭曲 +2）' : ''}`;
        if (pass && totalSum > 15) {
          millExtraAp = true;
          bonusNote = '觸發磨坊獎勵：總和 > 15，額外獲得 +1 AP！';
        }
        break;
      }
      case 'inn': {
        const target = 10 + mod;
        pass = hasPair(dice) && totalSum > target;
        conditionText = `擲出一對且總和 > ${target}${mod ? '（含視線扭曲 +2）' : ''}`;
        if (pass) bonusNote = '成功可檢視牌庫頂 2 張牌（1 保留、1 棄掉）';
        break;
      }
      case 'townhall': {
        const target = 15 + mod;
        pass = isThreeOfAKind(dice) || totalSum > target;
        conditionText = `三粒相同，或總和 > ${target}${mod ? '（含視線扭曲 +2）' : ''}`;
        if (pass) bonusNote = '成功可分配 2 點治療給任意地點的隊友';
        break;
      }
      case 'belltower': {
        const target = 9 + mod;
        pass = totalSum > target && isStraight3(dice);
        conditionText = `總和 > ${target} 且擲出順子${mod ? '（含視線扭曲 +2）' : ''}`;
        if (pass) bonusNote = '成功可二選一：本回合免費移動 或 治療 1 傷';
        break;
      }
      case 'altar': {
        pass = isThreeOfAKind(dice);
        conditionText = '4D6 至少 3 粒數字相同';
        if (pass) bonusNote = '成功阻止奉獻典禮，推進結局 1！';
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
      addLog('AP 不足，無法搜證。', 'danger');
      emit();
      return false;
    }
    if (loc.clues <= 0) {
      addLog(`【${LOCATION_DEFS[locId].name}】已無剩餘線索可搜證。`, 'danger');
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

    addLog(`🎲「${player.name}」於【${LOCATION_DEFS[locId].name}】進行 3D6 搜證，擲出 [${dice.join(', ')}]！`, 'info');
    emitEvent({ type: 'roll_started', kind: 'search', playerId: player.id, isAI: player.isAI, locationId: locId, dice: [...dice] });
    emit();
    return true;
  }

  function canStartAltarRoll() {
    if (!state || state.phase !== 'playing' || state.stage !== 3) return { ok: false, reason: '須推進至階段三' };
    const player = getActivePlayer();
    if (player.location !== 'altar') return { ok: false, reason: '須位於【村郊祭壇】' };
    if (player.ap < 1) return { ok: false, reason: 'AP 不足' };
    const coLocatedClues = getLivingActivePlayers()
      .filter((p) => p.location === 'altar')
      .reduce((s, p) => s + p.clues, 0);
    if (player.clues < 2 && coLocatedClues < 2) {
      return { ok: false, reason: '線索不足（需消耗 2 個線索）' };
    }
    return { ok: true, needsPool: player.clues < 2 };
  }

  function startAltarRoll() {
    if (state.phase !== 'playing' || state.activeRoll || hasBlockingModal()) return false;
    const check = canStartAltarRoll();
    if (!check.ok) {
      addLog(`無法於祭壇擲骰：${check.reason}`, 'danger');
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

    addLog(`🕯️「${player.name}」於【村郊祭壇】消耗 1 AP 與 2 線索擲出 4D6：[${dice.join(', ')}]！`, 'story');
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
      addLog(
        `✨ 王炸！3 個 6 · 直接通過檢定（「${player.name}」於【${locDef.name}】[${roll.dice.join(', ')}]）`,
        'gold'
      );
    }
    if ((hadRawJackpot || evalRes.jackpot) && !roll.jackpotAwarded) {
      roll.jackpotAwarded = true;
      player.stats.jackpotCount += 1;
      addLog(`✨ 王炸（6-6-6）額外獎勵：「${player.name}」直接獲得 1 線索並抽 1 張牌！`, 'gold');
      if (!player.dead) {
        const fromLoc = state.locations[locId].clues > 0 ? locId : null;
        grantClue(player, 1, fromLoc, '王炸 6-6-6');
        drawCard(player.id, { reason: '王炸 6-6-6 獎勵', causePlayerId: player.id });
      }
    }

    // 2. 依地點結算成功／失敗
    if (roll.kind === 'altar') {
      if (evalRes.pass) {
        player.stats.altarSuccess = true;
        addLog(`🌟 祭壇 4D6 檢定成功（[${roll.dice.join(', ')}]）！成功阻止奉獻典禮，推進結局 1！`, 'success');
        triggerEnding(1, '於【村郊祭壇】成功擲出 4D6 至少 3 粒相同，阻止奉獻典禮');
        emit();
        return;
      } else {
        addLog(`❌ 祭壇 4D6 檢定失敗（[${roll.dice.join(', ')}]），消耗的 2 個線索不予退還。`, 'danger');
      }
    } else if (evalRes.pass) {
      if (!evalRes.jackpotAutoPass) {
        addLog(
          `✅「${player.name}」於【${locDef.name}】搜證成功（[${roll.dice.join(', ')}]${roll.sumBonus ? ` ${roll.sumBonus > 0 ? '+' : ''}${roll.sumBonus}` : ''} = ${evalRes.totalSum}）！`,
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
          addLog(`⚙️ 水車磨坊獎勵：「${player.name}」額外獲得 +1 AP！`, 'gold');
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
      addLog(
        `❌「${player.name}」於【${locDef.name}】搜證失敗（[${roll.dice.join(', ')}]${roll.sumBonus ? ` ${roll.sumBonus > 0 ? '+' : ''}${roll.sumBonus}` : ''} = ${evalRes.totalSum}）。`,
        'danger'
      );

      if (locId === 'attic') {
        if (!player.dead && player.hand.length > 0) {
          state.pendingModals.push({ type: 'discard_excess', playerId: player.id, required: 1, reason: '聖堂樓閣搜證失敗懲罰' });
        } else {
          addLog(`「${player.name}」無手牌可棄。`, 'info');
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
    if (peekCards.length === 1) {
      // 只剩 1 張時仍讓玩家看到並保留
      state.pendingModals.push({ type: 'inn_peek', playerId, cards: peekCards });
    } else {
      state.pendingModals.push({ type: 'inn_peek', playerId, cards: peekCards });
    }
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
          handleWeaknessDrawn(card, player, player.id, '旅店閣樓保留');
        } else {
          player.hand.push(card);
          addLog(`🗝️「${player.name}」於旅店閣樓保留了 1 張牌，其餘棄入棄牌堆。`, 'info');
        }
      } else {
        state.discardPile.push(card);
      }
    }

    // 若剛剛把牌庫抽到 0，檢查抽乾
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
    applyHeal(targetId, 1, '鎮公所電報室搜證獎勵');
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
      addLog(`🔔 鐘樓獎勵：「${player.name}」本回合移動不消耗 AP！`, 'gold');
    } else {
      applyHeal(player.id, 1, '鐘樓與地下聖堂搜證獎勵');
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
        addLog(`⚡「${player.name}」打出【腎上腺素爆發】，獲得 +1 AP（現有 ${player.ap} AP）！`, 'gold');
        break;
      case 'self_calm_search':
        addLog(`🔎「${player.name}」打出【冷靜搜查】，從共同牌庫額外抽 1 張牌。`, 'info');
        drawCard(player.id, { reason: '冷靜搜查', causePlayerId: player.id });
        break;
      case 'self_shortcut':
        player.freeMoveThisTurn = true;
        player.ignoreRestrictionCharges += 1;
        addLog(`🗝️「${player.name}」打出【暗巷捷徑】：本回合移動 0 AP，且可無視 1 次地點移動限制（隊長禁入聖堂樓閣除外）！`, 'gold');
        break;
      case 'help_firstaid':
        addLog(`🩹「${player.name}」對「${target.name}」使用【幫助卡牌・急救包】！`, 'success');
        applyHeal(target.id, 2, `${player.name} 的急救包`);
        break;
      case 'help_burden':
        if (target.id === player.id) {
          target.ap += 1;
          addLog(`🤝「${player.name}」使用【分擔重擔】，本回合獲得 +1 AP！`, 'gold');
        } else {
          target.pendingBonusAp += 1;
          addLog(`🤝「${player.name}」對「${target.name}」使用【分擔重擔】，其下回合將額外獲得 +1 AP！`, 'gold');
        }
        break;
      case 'help_guide':
        if (target.id === player.id) {
          target.freeMoveThisTurn = true;
          addLog(`🏮「${player.name}」使用【引路同行】，本回合移動至相鄰地點不消耗 AP！`, 'gold');
        } else {
          target.freeMoveNextTurn = true;
          addLog(`🏮「${player.name}」對「${target.name}」使用【引路同行】，其下回合移動至相鄰地點不消耗 AP！`, 'gold');
        }
        break;
      case 'help_awaken':
        addLog(`✨「${player.name}」對「${target.name}」使用【幫助卡牌・清醒喚醒】！`, 'gold');
        drawCard(target.id, { reason: '清醒喚醒', causePlayerId: player.id });
        break;
      case 'help_dispel': {
        const hasNeg = target.visionDistorted || target.apPenaltyNext > 0 || state.lockdownRoundsLeft > 0;
        if (extraOption === 'cleanse' && hasNeg) {
          if (target.visionDistorted) {
            target.visionDistorted = false;
            addLog(`🛡️「${player.name}」使用【破除幻覺】，解除了「${target.name}」的【視線扭曲】！`, 'success');
          } else if (target.apPenaltyNext > 0) {
            target.apPenaltyNext = Math.max(0, target.apPenaltyNext - 1);
            addLog(`🛡️「${player.name}」使用【破除幻覺】，解除了「${target.name}」的【深淵回響 -1 AP】！`, 'success');
          } else if (state.lockdownRoundsLeft > 0) {
            state.lockdownRoundsLeft = 0;
            addLog(`🛡️「${player.name}」使用【破除幻覺】，解除了【封鎖與戒嚴】移動限制！`, 'success');
          }
        } else {
          target.weaknessShield = true;
          addLog(`🛡️「${player.name}」對「${target.name}」施加【破除幻覺】護盾：下一次弱點卡效果將無效！`, 'success');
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
  // - AI 抽到：立即結算並發送非阻斷式觀察者通知（絕不彈出阻塞確認視窗）
  // - 真人抽到：進入獨立 state.weaknessReveal（與故事翻牌／線索索取分離），僅抽牌者顯示「確認」鍵
  // ================================
  function handleWeaknessDrawn(card, player, causePlayerId, source = '抽牌') {
    const def = CARD_DEFS[card.cardId];
    addLog(`⚠️「${player.name}」抽到弱點卡【${def.name}】（${source}），立即亮出並生效！`, 'danger', {
      silentToast: true,
    });

    if (player.isAI) {
      // AI 隊友不彈出任何阻塞視窗：立即結算並對其他人發送非阻斷式展示通知（無確認鍵）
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

    // 真人玩家抽到：進入獨立 weaknessReveal（佇列支援連抽防覆蓋）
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

    // 同時發送事件供非抽牌端（如雙開／遠端觀察者視角）以非阻斷預覽通知顯示，無確認鍵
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
    const def = CARD_DEFS[card.cardId];
    let shielded = false;

    // 弱點卡先放回棄牌堆
    state.discardPile.push(card);

    // 檢查單體目標是否擁有破除幻覺護盾
    const consumeShield = (p) => {
      if (p && p.weaknessShield) {
        p.weaknessShield = false;
        shielded = true;
        addLog(`🛡️「${p.name}」身上的【破除幻覺】護盾發動，抵銷了【${def.name}】的效果！`, 'success');
        return true;
      }
      return false;
    };

    switch (card.cardId) {
      case 'weak_burn': {
        if (!consumeShield(drawer)) {
          applyDamage(drawer.id, 1, '弱點：體內灼燒幻覺', causePlayerId);
          if (!drawer.dead && drawer.hand.length > 0) {
            const randIdx = Math.floor(Math.random() * drawer.hand.length);
            const dropped = drawer.hand.splice(randIdx, 1)[0];
            state.discardPile.push(dropped);
            addLog(`🔥「${drawer.name}」因【體內灼燒幻覺】隨機棄掉了【${CARD_DEFS[dropped.cardId].name}】。`, 'danger');
          }
        }
        break;
      }
      case 'weak_vision': {
        if (!consumeShield(drawer)) {
          drawer.visionDistorted = true;
          addLog(`👁️「${drawer.name}」受到【視線扭曲】：本回合搜證擲骰條件難度 +2！`, 'danger');
        }
        break;
      }
      case 'weak_lockdown': {
        if (!consumeShield(drawer)) {
          state.lockdownRoundsLeft = Math.max(state.lockdownRoundsLeft, getLivingActivePlayers().length);
          addLog('⛓️【封鎖與戒嚴】生效：本輪所有玩家移動至【村郊祭壇】須額外消耗 1 AP！', 'danger');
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
              applyDamage(t.id, 1, '弱點：集體歇斯底里（血量最高者）', causePlayerId, { snapshotCaptainLocation: capLoc });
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
            applyDamage(p.id, 1, '弱點：麥角與夢魔（無手牌改受傷害）', causePlayerId, { snapshotCaptainLocation: capLoc });
          } else if (p.hand.length === 1) {
            const dropped = p.hand.pop();
            state.discardPile.push(dropped);
            addLog(`🌾「${p.name}」因【麥角與夢魔】棄掉僅有的手牌【${CARD_DEFS[dropped.cardId].name}】。`, 'danger');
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
              addLog(`🌀「${p.name}」因【深淵回響】本回合減少 1 AP（現剩 ${p.ap} AP）！`, 'danger');
            } else {
              p.apPenaltyNext += 1;
              addLog(`🌀「${p.name}」因【深淵回響】下回合行動階段將減少 1 AP！`, 'danger');
            }
          }
        } else {
          if (!consumeShield(drawer)) {
            applyDamage(drawer.id, 1, '弱點：深淵回響（尚未抽身分卡前）', causePlayerId);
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
    // 先移除目前 weaknessReveal 並推進佇列，杜絕任何重入或殘留鎖定
    state.weaknessReveal = state.weaknessQueue.length > 0 ? state.weaknessQueue.shift() : null;

    applyWeaknessCardEffect(reveal.card, reveal.drawerId, reveal.causePlayerId);

    // 若抽牌者剛死亡且正是其回合、且沒有剩餘彈窗，換下一位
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

  // 向下相容別名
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
    addLog(`🌾「${p.name}」因【麥角與夢魔】棄掉了【${CARD_DEFS[dropped.cardId].name}】。`, 'danger');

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
    addLog(`「${p.name}」棄掉了【${CARD_DEFS[dropped.cardId].name}】${modal.reason ? `（${modal.reason}）` : ''}。`, 'info');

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

    addLog(`═══ 遊戲結束：達成【${ENDING_DEFS[endingNum].name}】（${reason}）═══`, 'story');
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
            ? `存活並成功推進結局 1！隊友身分猜測：${correct} / ${teammates.length} 正確。`
            : `${p.dead ? '隊長未能存活' : '未能達成結局 1'}（隊友猜測：${correct}/${teammates.length}）。`;
        } else {
          detail = won ? '成功存活並推進結局 1！' : p.dead ? '隊長陣亡，未能達成勝利目標。' : '未能阻止災難（結局 2）。';
        }
      } else if (roleId === 'role_investigator') {
        won = state.ending === 1;
        detail = won ? '成功協助阻止災難，達成結局 1！' : '災難失控（結局 2），未能守住村莊。';
      } else if (roleId === 'role_realist') {
        won = allAlive && totalHp >= realistThreshold;
        detail = won
          ? `全員存活且總血量 ${totalHp} ≥ ${realistThreshold}，全身而退！`
          : `${!allAlive ? '有隊員死亡' : `總血量 ${totalHp} 未達門檻 ${realistThreshold}`}，未能達成目標。`;
      } else if (roleId === 'role_cultist') {
        const deadInvestigators = state.players.filter((m) => m.dead || m.hp <= 0);
        won = Boolean(state.cultistVictoryAchieved || deadInvestigators.length > 0);
        canToggleCultistIndirect = false;
        if (won) {
          const names = deadInvestigators.map((m) => m.name).join('、') || '調查員';
          detail = `場上已有調查員陣亡（${names}），不論死因或最後傷害來源，【古神的狂信徒】直接達成勝利要求！`;
        } else {
          detail = '遊戲結束前場上無任何調查員陣亡，未能達成勝利要求。';
        }
      } else if (roleId === 'role_chronicler') {
        won = Boolean(p.escaped);
        detail = won
          ? '於第 3 階段成功在村郊祭壇帶著足夠線索獨自逃離！'
          : `未能於第 3 階段在祭壇帶走至少 ${getChroniclerClueThreshold()} 個線索逃離。`;
      } else {
        won = state.ending === 1;
        detail = '尚未進入階段二抽取身分辨認卡，依團隊結局判定。';
      }

      // 依優先順序頒發 1 個專屬個人稱號徽章（取代單一 MVP）
      let badge = { icon: '🧭', title: '無畏調查員', tone: 'slate', reason: '勇敢直面 1951 河谷迷霧與未知異變' };
      if (
        p.isCaptain &&
        ((p.stats.damageTaken > 0 && p.stats.damageTaken === maxDamage) || (!p.dead && state.ending === 1))
      ) {
        badge = { icon: '🛡️', title: '鋼鐵隊長', tone: 'gold', reason: '以血肉扛起隊伍重擔，守護同伴前行' };
      } else if (p.stats.jackpotCount > 0 || p.stats.altarSuccess) {
        badge = { icon: '✨', title: '奇蹟之手', tone: 'gold', reason: '在關鍵命運檢定中擲出扭轉乾坤的奇蹟' };
      } else if (roleId === 'role_cultist' && won) {
        badge = { icon: '🐙', title: '深淵低語者', tone: 'crimson', reason: '在暗處引導災厄，完成古神的血色獻祭' };
      } else if (roleId === 'role_realist' && won) {
        badge = { icon: '⚖️', title: '冷酷精算師', tone: 'mist', reason: '理性控血、保全全員性命全身而退' };
      } else if (roleId === 'role_chronicler' && Boolean(p.escaped)) {
        badge = { icon: '✒️', title: '孤獨的抄寫員', tone: 'gold', reason: '攜帶禁忌證據獨自逃離受詛咒的村莊' };
      } else if (p.stats.cluesGained > 0 && p.stats.cluesGained === maxClues) {
        badge = { icon: '🏮', title: '燈火引路人', tone: 'gold', reason: '全隊獲取最多線索，撥開小鎮重重迷霧' };
      } else if (p.stats.supportActions > 0 && p.stats.supportActions === maxSupport) {
        badge = { icon: '🩹', title: '守望醫者', tone: 'sage', reason: '全隊最多次治療與支援，穩住眾人防線' };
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

  return {
    subscribe,
    onEvent,
    getState,
    getPlayer,
    getActivePlayer,
    getCaptain,
    getHandLimit,
    getChroniclerClueThreshold,
    getLivingActivePlayers,
    getTotalTeamClues,
    getMapRemainingClues,
    startGame,
    resetState,
    hasBlockingModal,
    getHumanActiveCount,
    canMoveTo,
    moveActivePlayer,
    canSubmitStageClues,
    submitStageClues,
    requestStageClueSubmission,
    respondClueRequest,
    cancelClueRequest,
    getDeclinedClueDonorsThisRound,
    pickupDroppedClues,
    canChroniclerEscape,
    executeChroniclerEscape,
    evaluateRoll,
    startSearchRoll,
    canStartAltarRoll,
    startAltarRoll,
    applyRollCard,
    resolveActiveRoll,
    resolveInnPeek,
    resolveTownhallHeal,
    skipTownhallHeal,
    resolveBelltowerChoice,
    playActionCard,
    confirmWeaknessReveal,
    confirmWeaknessModal,
    resolveErgotDiscard,
    resolveExcessDiscard,
    dismissStageModal,
    confirmTurnHandoff,
    toggleHandHidden,
    requestEndTurn,
    setCaptainGuess,
    lockCaptainGuesses,
    toggleCultistKillOverride,
    computePlayerOutcomes,
  };
})();
