/**
 * 《1951：被詛咒的麵包》（1951: The Cursed Bread）
 * 智能 AI 調查員決策引擎（支援真人／AI 混合對戰）
 */

function createGameAIInstance(engineRef) {
  const GameEngine = engineRef;
  let timerId = null;
  let fastForwardPlayerId = null;
  let skippedSupportRollRef = null;

  // 自然慢節奏延遲（約 1.15～1.35 秒，讓玩家看清棋子位移、擲骰與卡片效果）
  const NORMAL_STEP_MS = 1200;
  const NORMAL_ROLL_MS = 1250;
  const NORMAL_MODAL_MS = 950;
  const FAST_MS = 25;

  function stop() {
    if (timerId) {
      clearTimeout(timerId);
      timerId = null;
    }
    fastForwardPlayerId = null;
    skippedSupportRollRef = null;
  }

  function isFastForwarding() {
    return Boolean(fastForwardPlayerId);
  }

  function fastForwardCurrentTurn() {
    if (typeof GameEngine.isRemoteMode === 'function' && GameEngine.isRemoteMode()) {
      if (typeof NetClient !== 'undefined') NetClient.sendPacket({ type: 'FAST_FORWARD_AI' });
      return;
    }
    const state = GameEngine.getState();
    if (!state || state.phase !== 'playing') return;
    const active = GameEngine.getActivePlayer();
    if (!active || !active.isAI) return;
    fastForwardPlayerId = active.id;
    scheduleIfNeeded(state);
  }

  function hasHumanSupportForActiveRoll(state) {
    if (!state || !state.activeRoll) return false;
    const roller = GameEngine.getPlayer(state.activeRoll.playerId);
    if (!roller || !roller.isAI) return false;
    if (fastForwardPlayerId && fastForwardPlayerId === roller.id) return false;
    if (skippedSupportRollRef === state.activeRoll) return false;
    return GameEngine.getLivingActivePlayers().some(
      (p) => !p.isAI && p.hand.some((c) => c.cardId === 'help_support')
    );
  }

  function skipHumanSupportAndContinue() {
    if (typeof GameEngine.isRemoteMode === 'function' && GameEngine.isRemoteMode()) {
      if (typeof NetClient !== 'undefined') NetClient.sendPacket({ type: 'SKIP_AI_SUPPORT' });
      return;
    }
    const state = GameEngine.getState();
    if (!state || !state.activeRoll) return;
    skippedSupportRollRef = state.activeRoll;
    aiStepRoll(state);
  }

  function scheduleIfNeeded(state) {
    if (timerId) {
      clearTimeout(timerId);
      timerId = null;
    }
    // 線上權威模式由伺服器統一排程 AI 回合，瀏覽器端絕不重複執行本地 AI
    if (typeof GameEngine.isRemoteMode === 'function' && GameEngine.isRemoteMode()) {
      fastForwardPlayerId = null;
      skippedSupportRollRef = null;
      return;
    }
    if (!state || state.phase !== 'playing') {
      fastForwardPlayerId = null;
      skippedSupportRollRef = null;
      return;
    }

    if (!state.activeRoll) {
      skippedSupportRollRef = null;
    }

    const active = GameEngine.getActivePlayer();
    // 一旦換到另一位玩家（真人或下一位 AI），立刻結束本回合快轉
    if (fastForwardPlayerId && (!active || active.id !== fastForwardPlayerId)) {
      fastForwardPlayerId = null;
    }

    const isFast = Boolean(fastForwardPlayerId && active && active.id === fastForwardPlayerId);
    const stepDelay = isFast ? FAST_MS : NORMAL_STEP_MS;
    const rollDelay = isFast ? FAST_MS : NORMAL_ROLL_MS;
    const modalDelay = isFast ? FAST_MS : NORMAL_MODAL_MS;

    // 1. 檢查待處理彈窗：階段卡與真人輪流交接一律暫停等待玩家操作；AI 弱點已即時結算不阻斷
    if (state.pendingModals.length > 0) {
      const m = state.pendingModals[0];
      if (m.type === 'stage' || m.type === 'turn_handoff') {
        if (m.type === 'stage') fastForwardPlayerId = null;
        return;
      }
      if (m.type === 'clue_request' && state.clueRequest && state.clueRequest.currentDonor) {
        const donor = GameEngine.getPlayer(state.clueRequest.currentDonor.playerId);
        if (donor && donor.isAI) {
          timerId = setTimeout(() => aiResolveClueRequest(state), Math.min(modalDelay, 820));
        } else {
          // 詢問真人隊友時一律暫停快轉並等待真人表態
          fastForwardPlayerId = null;
        }
        return;
      }
      if (m.type === 'inn_peek' && GameEngine.getPlayer(m.playerId)?.isAI) {
        timerId = setTimeout(() => aiResolveInnPeek(m), modalDelay);
        return;
      }
      if (m.type === 'townhall_heal' && GameEngine.getPlayer(m.playerId)?.isAI) {
        timerId = setTimeout(() => aiResolveTownhallHeal(m), modalDelay);
        return;
      }
      if (m.type === 'belltower_choice' && GameEngine.getPlayer(m.playerId)?.isAI) {
        timerId = setTimeout(() => aiResolveBelltowerChoice(m), modalDelay);
        return;
      }
      if (m.type === 'ergot_discard' && GameEngine.getPlayer(m.playerIds[0])?.isAI) {
        timerId = setTimeout(() => aiResolveErgotDiscard(m), modalDelay);
        return;
      }
      if (m.type === 'discard_excess' && GameEngine.getPlayer(m.playerId)?.isAI) {
        timerId = setTimeout(() => aiResolveExcessDiscard(m), modalDelay);
        return;
      }
      return;
    }

    // 1b. 若目前有真人抽牌者尚未確認其個人弱點牌，暫停 AI 推進等待抽牌者本人確認
    if (state.weaknessReveal) {
      return;
    }

    // 2. 檢查是否正在進行 AI 的擲骰階段（僅當真人有「臨場支援」且未選擇略過時才短暫等待）
    if (state.activeRoll) {
      const roller = GameEngine.getPlayer(state.activeRoll.playerId);
      if (roller && roller.isAI) {
        if (!hasHumanSupportForActiveRoll(state)) {
          timerId = setTimeout(() => aiStepRoll(state), rollDelay);
        }
      }
      return;
    }

    // 3. 若目前輪到 AI 行動，排程下一步動作
    if (active && active.isAI && !active.dead && !active.escaped) {
      timerId = setTimeout(() => aiStepTurn(state), stepDelay);
    }
  }

  // AI 依陣營與局勢評估是否同意隊友的線索索取要求（絕不硬扣）
  function decideClueRequest(state, donor, amount, reqObj) {
    // 階段一（尚未抽身分卡）或隊長、清醒調查員：一致配合推進任務
    if (reqObj.stage === 1 || donor.isCaptain || !donor.roleId || donor.roleId === 'role_investigator') {
      return { accept: true, reason: '' };
    }
    if (donor.roleId === 'role_chronicler') {
      const keepNeed = GameEngine.getChroniclerClueThreshold();
      if (donor.clues - amount < keepNeed) {
        return { accept: false, reason: '想保留自身線索以備不時之需' };
      }
      return { accept: true, reason: '' };
    }
    if (donor.roleId === 'role_cultist') {
      // 古神狂信徒於階段二高度傾向推託阻撓，但偶爾偽裝配合
      if (Math.random() < 0.72) {
        return { accept: false, reason: '態度猶豫、婉拒交出線索' };
      }
      return { accept: true, reason: '' };
    }
    if (donor.roleId === 'role_realist') {
      const totalHp = state.players.reduce((s, m) => s + (m.dead ? 0 : m.hp), 0);
      if (totalHp < state.players.length * 3 && amount > 1 && Math.random() < 0.45) {
        return { accept: false, reason: '認為應先穩住隊伍傷勢' };
      }
      return { accept: true, reason: '' };
    }
    return { accept: true, reason: '' };
  }

  function aiResolveClueRequest(state) {
    if (!state || !state.clueRequest || !state.clueRequest.currentDonor) return;
    const reqObj = state.clueRequest;
    const { playerId, amount } = reqObj.currentDonor;
    const donor = GameEngine.getPlayer(playerId);
    if (!donor || !donor.isAI) return;
    const decision = decideClueRequest(state, donor, amount, reqObj);
    GameEngine.respondClueRequest(decision.accept, decision.reason);
  }

  // BFS 計算從 startId 到 goalIds 之一的最短路徑第一步
  function nextStepToward(player, goalIds) {
    const goals = new Set(goalIds);
    if (goals.has(player.location)) return null;
    const state = GameEngine.getState();
    const queue = [[player.location]];
    const visited = new Set([player.location]);

    while (queue.length > 0) {
      const path = queue.shift();
      const curr = path[path.length - 1];
      for (const adj of LOCATION_DEFS[curr].connections) {
        if (visited.has(adj)) continue;
        if (adj === 'attic' && player.isCaptain && state.players.length > 1) continue;
        const nextPath = [...path, adj];
        if (goals.has(adj)) return nextPath[1];
        visited.add(adj);
        queue.push(nextPath);
      }
    }
    return null;
  }

  // AI 主行動步驟
  function aiStepTurn(state) {
    const p = GameEngine.getActivePlayer();
    if (!p || !p.isAI || state.phase !== 'playing') return;

    // 0. 偏執的記錄者：第 3 階段滿足條件於祭壇直接逃離！
    if (GameEngine.canChroniclerEscape(p)) {
      GameEngine.executeChroniclerEscape();
      return;
    }

    // 1. 檢查階段線索上繳（階段一離院、階段二於醫院推進階段三；須經隊友同意流程，絕不硬扣）
    const clueReq = GameEngine.canSubmitStageClues();
    if (clueReq) {
      const declined = new Set(GameEngine.getDeclinedClueDonorsThisRound(p.id));
      const eligible = GameEngine.getLivingActivePlayers().filter((m) => m.id === p.id || !declined.has(m.id));
      const contrib = {};
      let rem = clueReq.needed;
      // 優先使用自己的線索，不足再向隊友索取（記錄者階段二保留自身線索）
      const sorted = [...eligible].sort((a, b) => {
        if (p.roleId === 'role_chronicler' && state.stage >= 2) {
          if (a.id === p.id) return 1;
          if (b.id === p.id) return -1;
        } else {
          if (a.id === p.id) return -1;
          if (b.id === p.id) return 1;
        }
        return b.clues - a.clues;
      });
      for (const m of sorted) {
        const take = Math.min(m.clues, rem);
        if (take > 0) {
          contrib[m.id] = take;
          rem -= take;
        }
      }
      if (rem === 0) {
        const res = GameEngine.requestStageClueSubmission(contrib);
        if (res && res.ok) return;
      }
    }

    // 2. 評估打出自身行動卡或幫助卡（不耗 AP，上限 3 張）
    if (p.cardsPlayedThisTurn < 3 && p.hand.length > 0) {
      if (aiTryPlayActionCard(state, p)) return;
    }

    // 3. 若當地有掉落線索且有 AP，優先撿取
    const currLoc = state.locations[p.location];
    if (currLoc.droppedClues > 0 && p.ap >= 1) {
      if (GameEngine.pickupDroppedClues()) return;
    }

    // 4. 決定目標地點與是否搜證
    const desiredAction = decideObjective(state, p);

    if (desiredAction.type === 'altar_roll') {
      if (GameEngine.canStartAltarRoll().ok) {
        GameEngine.startAltarRoll();
        return;
      }
    }

    if (desiredAction.type === 'search') {
      if (p.ap >= 1 && p.location !== 'altar' && currLoc.clues > 0) {
        GameEngine.startSearchRoll();
        return;
      }
    }

    if (desiredAction.type === 'move' && desiredAction.dest) {
      const check = GameEngine.canMoveTo(p, desiredAction.dest);
      if (check.ok) {
        GameEngine.moveActivePlayer(desiredAction.dest);
        return;
      }
    }

    // 備用：若還有 AP 且所在地有線索可搜，就搜證
    if (p.ap >= 1 && p.location !== 'altar' && currLoc.clues > 0) {
      GameEngine.startSearchRoll();
      return;
    }

    // 無事可做 -> 結束回合
    GameEngine.requestEndTurn();
  }

  function decideObjective(state, p) {
    const teamClues = GameEngine.getTotalTeamClues();
    const needClues = state.players.length * 2;
    const clueLocs = LOCATION_ORDER.filter(
      (id) =>
        id !== 'altar' &&
        (state.locations[id].clues > 0 || state.locations[id].droppedClues > 0) &&
        !(id === 'attic' && p.isCaptain && state.players.length > 1)
    );

    // 階段一
    if (state.stage === 1) {
      if (!state.stage1Submitted) {
        return { type: 'search' };
      }
      // 已上繳線索：非隊長往聖堂樓閣，隊長外出搜證
      if (!p.isCaptain || state.players.length === 1) {
        if (p.location !== 'attic') {
          const step = nextStepToward(p, ['attic']);
          if (step) return { type: 'move', dest: step };
        }
        return { type: 'search' };
      }
      if (state.locations[p.location].clues > 0) return { type: 'search' };
      const step = nextStepToward(p, clueLocs);
      return step ? { type: 'move', dest: step } : { type: 'none' };
    }

    // 階段二
    if (state.stage === 2) {
      if (teamClues >= needClues) {
        if (p.location !== 'hospital') {
          const step = nextStepToward(p, ['hospital']);
          if (step) return { type: 'move', dest: step };
        }
        return { type: 'none' };
      }
      if (p.location !== 'altar' && state.locations[p.location].clues > 0) {
        return { type: 'search' };
      }
      const step = nextStepToward(p, clueLocs);
      return step ? { type: 'move', dest: step } : { type: 'none' };
    }

    // 階段三
    if (p.roleId === 'role_chronicler') {
      const need = GameEngine.getChroniclerClueThreshold();
      if (p.clues >= need) {
        const step = nextStepToward(p, ['altar']);
        return step ? { type: 'move', dest: step } : { type: 'none' };
      }
      if (p.location !== 'altar' && state.locations[p.location].clues > 0) return { type: 'search' };
      const step = nextStepToward(p, clueLocs);
      return step ? { type: 'move', dest: step } : { type: 'none' };
    }

    // 其他角色於階段三：至少持有 2 線索（或祭壇隊友合計 >= 2）就去祭壇擲 4D6
    const altarPool = GameEngine.getLivingActivePlayers()
      .filter((m) => m.location === 'altar')
      .reduce((s, m) => s + m.clues, 0);

    if (p.location === 'altar' && (p.clues >= 2 || altarPool >= 2)) {
      return { type: 'altar_roll' };
    }
    if (p.clues >= 2 || (altarPool + p.clues >= 2 && clueLocs.length === 0)) {
      const step = nextStepToward(p, ['altar']);
      if (step) return { type: 'move', dest: step };
    }
    if (p.location !== 'altar' && state.locations[p.location].clues > 0) {
      return { type: 'search' };
    }
    const step = nextStepToward(p, clueLocs);
    if (step) return { type: 'move', dest: step };

    const toAltar = nextStepToward(p, ['altar']);
    return toAltar ? { type: 'move', dest: toAltar } : { type: 'none' };
  }

  function aiTryPlayActionCard(state, p) {
    const captain = GameEngine.getCaptain();
    const living = GameEngine.getLivingActivePlayers();
    const hurtTarget = [...living]
      .filter((m) => m.hp < m.maxHp)
      .sort((a, b) => a.hp / a.maxHp - b.hp / b.maxHp)[0];

    // 狂信徒不主動幫受傷的別人補血
    const isCultist = p.roleId === 'role_cultist';

    for (const c of p.hand) {
      if (CARD_DEFS[c.cardId].timing !== 'action') continue;

      if (c.cardId === 'self_deep_heal') {
        const effTarget = captain && !captain.dead && captain.location === p.location ? captain : p;
        if (effTarget.maxHp - effTarget.hp >= 2) {
          return GameEngine.playActionCard(c.uid);
        }
      }
      if (c.cardId === 'self_sedative') {
        const effTarget = captain && !captain.dead && captain.location === p.location ? captain : p;
        if (effTarget.hp < effTarget.maxHp) {
          return GameEngine.playActionCard(c.uid);
        }
      }
      if (c.cardId === 'self_adrenaline' && p.ap <= 1) {
        return GameEngine.playActionCard(c.uid);
      }
      if (c.cardId === 'self_calm_search' && p.hand.length - 1 < GameEngine.getHandLimit(p)) {
        return GameEngine.playActionCard(c.uid);
      }
      if (c.cardId === 'self_shortcut' && !p.freeMoveThisTurn) {
        const obj = decideObjective(state, p);
        if (obj.type === 'move') return GameEngine.playActionCard(c.uid);
      }
      if (c.cardId === 'help_firstaid' && hurtTarget) {
        if (!isCultist || hurtTarget.id === p.id) {
          if (hurtTarget.maxHp - hurtTarget.hp >= 2 || hurtTarget.hp <= 2) {
            return GameEngine.playActionCard(c.uid, hurtTarget.id);
          }
        }
      }
      if (c.cardId === 'help_burden') {
        const target = isCultist ? p : p;
        if (p.ap <= 1) return GameEngine.playActionCard(c.uid, target.id);
      }
      if (c.cardId === 'help_guide' && !p.freeMoveThisTurn) {
        const obj = decideObjective(state, p);
        if (obj.type === 'move') return GameEngine.playActionCard(c.uid, p.id);
      }
      if (c.cardId === 'help_awaken') {
        const target = isCultist ? p : living.find((m) => m.hand.length < GameEngine.getHandLimit(m)) || p;
        return GameEngine.playActionCard(c.uid, target.id);
      }
      if (c.cardId === 'help_dispel') {
        const target = isCultist ? p : living.find((m) => m.visionDistorted || !m.weaknessShield) || p;
        const extra = target.visionDistorted ? 'cleanse' : 'shield';
        return GameEngine.playActionCard(c.uid, target.id, extra);
      }
    }
    return false;
  }

  // AI 擲骰調整決策
  function aiStepRoll(state) {
    const roll = state.activeRoll;
    if (!roll) return;
    const roller = GameEngine.getPlayer(roll.playerId);
    const ev = GameEngine.evaluateRoll(roll);

    // 若已過關，直接結算
    if (ev.pass) {
      GameEngine.resolveActiveRoll();
      return;
    }

    // 若尚有出牌額度，嘗試尋找一張能直接翻盤為 PASS 的調整卡
    if (roller.cardsPlayedThisTurn < 3 && !roller.dead) {
      // 1. 嘗試微調直覺
      const intCard = roller.hand.find((c) => c.cardId === 'dice_intuition');
      if (intCard) {
        for (let i = 0; i < roll.dice.length; i++) {
          for (const delta of [1, -1]) {
            const testDice = [...roll.dice];
            let v = testDice[i] + delta;
            if (v > 6) v = 1;
            if (v < 1) v = 6;
            testDice[i] = v;
            if (GameEngine.evaluateRoll({ ...roll, dice: testDice }).pass) {
              GameEngine.applyRollCard(roller.id, intCard.uid, { dieIndex: i, delta, wrap: true });
              return;
            }
          }
        }
      }

      // 2. 嘗試雙重校準
      const dblCard = roller.hand.find((c) => c.cardId === 'dice_double');
      if (dblCard) {
        for (let i = 0; i < roll.dice.length; i++) {
          for (let j = i + 1; j < roll.dice.length; j++) {
            const testDice = [...roll.dice];
            testDice[i] = Math.min(6, testDice[i] + 1);
            testDice[j] = Math.min(6, testDice[j] + 1);
            if (GameEngine.evaluateRoll({ ...roll, dice: testDice }).pass) {
              GameEngine.applyRollCard(roller.id, dblCard.uid, { dieIndices: [i, j] });
              return;
            }
          }
        }
      }

      // 3. 嘗試命運翻轉（翻相對面）
      const flipCard = roller.hand.find((c) => c.cardId === 'dice_flip');
      if (flipCard) {
        for (let i = 0; i < roll.dice.length; i++) {
          const testDice = [...roll.dice];
          testDice[i] = 7 - testDice[i];
          if (GameEngine.evaluateRoll({ ...roll, dice: testDice }).pass) {
            GameEngine.applyRollCard(roller.id, flipCard.uid, { dieIndex: i, mode: 'opposite' });
            return;
          }
        }
      }

      // 4. 嘗試臨場支援 +2
      const supCard = roller.hand.find((c) => c.cardId === 'help_support');
      if (supCard) {
        if (GameEngine.evaluateRoll({ ...roll, sumBonus: roll.sumBonus + 2 }).pass) {
          GameEngine.applyRollCard(roller.id, supCard.uid, { mode: 'plus2' });
          return;
        }
      }

      // 5. 嘗試孤注一擲（僅當不會把自己或隊長打死且能翻盤時）
      const allinCard = roller.hand.find((c) => c.cardId === 'dice_allin');
      if (allinCard && roller.hp > 2) {
        const testDice = roll.dice.map((d) => Math.min(6, d + 1));
        if (GameEngine.evaluateRoll({ ...roll, dice: testDice }).pass) {
          GameEngine.applyRollCard(roller.id, allinCard.uid, {});
          return;
        }
      }
    }

    GameEngine.resolveActiveRoll();
  }

  // AI 解決各項選擇視窗
  function aiResolveInnPeek(m) {
    const nonWeak = m.cards.find((c) => CARD_DEFS[c.cardId].category !== 'weakness');
    GameEngine.resolveInnPeek((nonWeak || m.cards[0]).uid);
  }

  function aiResolveTownhallHeal(m) {
    const living = GameEngine.getLivingActivePlayers();
    const hurt = [...living].filter((p) => p.hp < p.maxHp).sort((a, b) => a.hp - b.hp)[0];
    if (hurt) GameEngine.resolveTownhallHeal(hurt.id);
    else GameEngine.skipTownhallHeal();
  }

  function aiResolveBelltowerChoice(m) {
    const p = GameEngine.getPlayer(m.playerId);
    GameEngine.resolveBelltowerChoice(p && p.hp < p.maxHp ? 'heal' : 'freemove');
  }

  function aiResolveErgotDiscard(m) {
    const p = GameEngine.getPlayer(m.playerIds[0]);
    if (p && p.hand.length > 0) {
      GameEngine.resolveErgotDiscard(p.id, p.hand[0].uid);
    }
  }

  function aiResolveExcessDiscard(m) {
    const p = GameEngine.getPlayer(m.playerId);
    if (p && p.hand.length > 0) {
      GameEngine.resolveExcessDiscard(p.id, p.hand[p.hand.length - 1].uid);
    }
  }

  if (GameEngine && typeof GameEngine.subscribe === 'function') {
    GameEngine.subscribe(scheduleIfNeeded);
  }

  return {
    stop,
    scheduleIfNeeded,
    aiStepRoll,
    fastForwardCurrentTurn,
    isFastForwarding,
    hasHumanSupportForActiveRoll,
    skipHumanSupportAndContinue,
  };
}

const GameAI = typeof GameEngine !== 'undefined' ? createGameAIInstance(GameEngine) : null;

if (typeof module !== 'undefined' && module.exports) {
  module.exports = { createGameAIInstance, GameAI };
}
