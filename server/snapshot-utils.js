/**
 * 《1951：被詛咒的麵包》（1951: The Cursed Bread）
 * 共用權威協議工具（純 ES2020，零 Node 專用依賴，供本機 server.js 與 Cloudflare Workers Durable Objects 共用）
 *
 * 負責：
 * 1. publicState / privateStateBySeat 嚴格狀態拆分（隱藏他人手牌、秘密身分、僅抽牌者弱點確認、僅被索取者線索視窗）
 * 2. 權威遊戲動作派發（相容 START_GAME / START_MATCH、SHARE_CLUE / SUBMIT_CLUES / RESPOND_CLUE_REQUEST、ROLL_3D6、END_TURN 等）
 * 3. 公開大廳篩選與快速配對（同語言優先、人數多者優先、等待較久者優先）
 */

'use strict';

const PROTOCOL_VERSION = '1.1.0';
const SUPPORTED_LANGS = ['zh-Hant', 'zh-Hans', 'en'];
const QUICK_MATCH_AI_WAIT_SEC = 30;

function normalizeLang(lang) {
  const s = String(lang || '').trim();
  if (SUPPORTED_LANGS.includes(s)) return s;
  const lower = s.toLowerCase();
  if (lower.startsWith('en')) return 'en';
  if (lower.includes('hans') || lower === 'zh-cn' || lower === 'zh-sg') return 'zh-Hans';
  return 'zh-Hant';
}

function getClueRequestDonorId(clueReq) {
  if (!clueReq) return null;
  if (clueReq.currentDonor && clueReq.currentDonor.playerId) return clueReq.currentDonor.playerId;
  if (clueReq.donorId) return clueReq.donorId;
  return null;
}

/**
 * 依指定席位拆分權威遊戲快照：
 * - publicState：全房公開場況（階段、地點線索、角色 HP/AP、當前回合者、事件 Log、骰子結果、手牌張數）
 * - privateState：僅送達該席位的機密資訊（本人手牌、本人秘密身分卡、僅抽牌者可見的弱點確認彈窗、僅被索取者可見的線索索取視窗）
 */
function buildPublicAndPrivateSnapshot(raw, lobbyPayload, seats, seatId, seq) {
  if (!raw) {
    return {
      seq,
      serverTime: Date.now(),
      room: lobbyPayload,
      publicState: null,
      privateState: {
        seatId,
        hand: [],
        roleId: null,
        clueRequest: null,
        weaknessReveal: null,
        personalModals: [],
      },
    };
  }

  const revealAllRoles = raw.phase === 'ended' && raw.captainGuessesLocked;

  const publicPlayers = raw.players.map((p, idx) => {
    const seat = seats[idx];
    const showRole = p.isCaptain || p.escaped || revealAllRoles;
    return {
      id: p.id,
      index: p.index,
      name: p.name,
      color: p.color,
      isCaptain: p.isCaptain,
      isAI: p.isAI,
      connected: seat ? Boolean(seat.connected) : false,
      aiTakeover: seat ? Boolean(seat.aiTakeover) : false,
      isHumanJoined: seat ? Boolean(seat.isHumanJoined) : false,
      hp: p.hp,
      maxHp: p.maxHp,
      ap: p.ap,
      pendingBonusAp: p.pendingBonusAp,
      apPenaltyNext: p.apPenaltyNext,
      location: p.location,
      clues: p.clues,
      handCount: p.hand.length,
      hand: [],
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
    weaknessBannerMeta: raw.weaknessReveal
      ? {
          id: raw.weaknessReveal.id,
          drawerId: raw.weaknessReveal.drawerId,
          drawerName: raw.weaknessReveal.drawerName,
          cardId: raw.weaknessReveal.cardId,
        }
      : null,
  };

  const me = raw.players.find((p) => p.id === seatId);
  const donorId = getClueRequestDonorId(raw.clueRequest);
  const activeClueReq =
    raw.clueRequest && donorId === seatId ? JSON.parse(JSON.stringify(raw.clueRequest)) : null;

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
    seq,
    serverTime: Date.now(),
    room: lobbyPayload,
    publicState,
    privateState,
  };
}

/**
 * 伺服器權威動作派發器：校驗席位權限後呼叫 GameEngine / GameAI。
 * 回傳 `{ ok: true }` 或 `{ error: 'CODE', message?: string }`。
 */
function dispatchAuthoritativeGameAction({ engine, ai, seat, msg }) {
  const st = engine.getState();
  if (!st) {
    return { error: 'MATCH_NOT_STARTED', message: 'Match has not started.' };
  }

  const active = engine.getActivePlayer();
  const isMyTurn = Boolean(active && active.id === seat.seatId);
  const type = msg.type;

  // 1) 非回合限定權限動作
  if (type === 'CONFIRM_WEAKNESS') {
    if (!st.weaknessReveal || st.weaknessReveal.drawerId !== seat.seatId) {
      return { error: 'NOT_WEAKNESS_DRAWER', message: 'Only the weakness drawer can confirm.' };
    }
    engine.confirmWeaknessReveal();
    return { ok: true };
  }

  if (
    type === 'RESPOND_CLUE_REQUEST' ||
    (type === 'SHARE_CLUE' && (msg.mode === 'respond' || (msg.accept !== undefined && !msg.contributions)))
  ) {
    const donorId = getClueRequestDonorId(st.clueRequest);
    if (!st.clueRequest || donorId !== seat.seatId) {
      return { error: 'NOT_CLUE_DONOR', message: 'Only the requested ally can respond.' };
    }
    engine.respondClueRequest(Boolean(msg.accept), msg.reason || '');
    return { ok: true };
  }

  if (type === 'APPLY_ROLL_CARD') {
    const ownerId = msg.ownerId || seat.seatId;
    if (ownerId !== seat.seatId) {
      return { error: 'CANNOT_PLAY_OTHER_HAND', message: 'Cannot play another player card.' };
    }
    engine.applyRollCard(seat.seatId, msg.cardUid, msg.payload || {});
    return { ok: true };
  }

  if (type === 'SKIP_AI_SUPPORT') {
    if (ai && typeof ai.skipHumanSupportAndContinue === 'function') {
      ai.skipHumanSupportAndContinue();
    }
    return { ok: true };
  }

  if (type === 'FAST_FORWARD_AI') {
    if (ai && typeof ai.fastForwardCurrentTurn === 'function') {
      ai.fastForwardCurrentTurn();
    }
    return { ok: true };
  }

  if (type === 'RESOLVE_MODAL') {
    const sub = msg.modalType;
    if (sub === 'dismiss_stage') {
      engine.dismissStageModal();
      return { ok: true };
    }
    if (sub === 'ergot_discard') {
      const m = st.pendingModals.find((x) => x.type === 'ergot_discard');
      if (!m || m.playerIds[0] !== seat.seatId) {
        return { error: 'NOT_MODAL_OWNER' };
      }
      engine.resolveErgotDiscard(seat.seatId, msg.cardUid);
      return { ok: true };
    }
    if (sub === 'inn_peek') {
      const m = st.pendingModals.find((x) => x.type === 'inn_peek');
      if (!m || m.playerId !== seat.seatId) return { ok: true };
      engine.resolveInnPeek(msg.keepUid);
      return { ok: true };
    }
    if (sub === 'townhall_heal') {
      const m = st.pendingModals.find((x) => x.type === 'townhall_heal');
      if (!m || m.playerId !== seat.seatId) return { ok: true };
      engine.resolveTownhallHeal(msg.targetId);
      return { ok: true };
    }
    if (sub === 'skip_townhall_heal') {
      const m = st.pendingModals.find((x) => x.type === 'townhall_heal');
      if (!m || m.playerId !== seat.seatId) return { ok: true };
      engine.skipTownhallHeal();
      return { ok: true };
    }
    if (sub === 'belltower_choice') {
      const m = st.pendingModals.find((x) => x.type === 'belltower_choice');
      if (!m || m.playerId !== seat.seatId) return { ok: true };
      engine.resolveBelltowerChoice(msg.choice);
      return { ok: true };
    }
    if (sub === 'discard_excess') {
      const m = st.pendingModals.find((x) => x.type === 'discard_excess');
      if (!m || m.playerId !== seat.seatId) return { ok: true };
      engine.resolveExcessDiscard(msg.cardUid);
      return { ok: true };
    }
    return { ok: true };
  }

  if (type === 'SET_CAPTAIN_GUESS') {
    const cap = engine.getCaptain();
    if (!cap || cap.id !== seat.seatId) return { ok: true };
    engine.setCaptainGuess(msg.targetId, msg.roleId);
    return { ok: true };
  }

  if (type === 'LOCK_CAPTAIN_GUESSES') {
    const cap = engine.getCaptain();
    if (!cap || cap.id !== seat.seatId) return { ok: true };
    engine.lockCaptainGuesses();
    return { ok: true };
  }

  // 2) 回合行動（必須輪到該席位）
  if (!isMyTurn) {
    return {
      error: 'NOT_YOUR_TURN',
      message: `Currently ${active ? active.name : 'another player'}'s turn.`,
    };
  }

  switch (type) {
    case 'MOVE_PLAYER':
      engine.moveActivePlayer(msg.locationId);
      return { ok: true };
    case 'ROLL_3D6':
      engine.startSearchRoll();
      return { ok: true };
    case 'ROLL_4D6_ALTAR':
      engine.startAltarRoll();
      return { ok: true };
    case 'RESOLVE_ROLL':
      engine.resolveActiveRoll();
      return { ok: true };
    case 'DRAW_CARD':
      if (msg.cardUid) {
        engine.playActionCard(msg.cardUid, msg.targetId || null, msg.extraChoice || null);
      }
      return { ok: true };
    case 'PLAY_CARD':
      engine.playActionCard(msg.cardUid, msg.targetId || null, msg.extraChoice || null);
      return { ok: true };
    case 'SUBMIT_CLUES':
    case 'SHARE_CLUE':
      engine.requestStageClueSubmission(msg.contributions || {});
      return { ok: true };
    case 'CANCEL_CLUE_REQUEST':
      engine.cancelClueRequest();
      return { ok: true };
    case 'PICKUP_CLUES':
      engine.pickupDroppedClues();
      return { ok: true };
    case 'CHRONICLER_ESCAPE':
      engine.executeChroniclerEscape();
      return { ok: true };
    case 'END_TURN':
      engine.requestEndTurn();
      return { ok: true };
    default:
      return { error: 'UNKNOWN_ACTION', message: `Unknown action: ${type}` };
  }
}

/**
 * 篩選並排序「公開房間大廳」清單：
 * 僅回傳「公開、未開局、至少 1 位真人且未滿員」的房間；優先顯示同語言與較接近滿員者。
 */
function filterAndSortPublicRooms(rooms, preferredLang = null) {
  const normPref = preferredLang ? normalizeLang(preferredLang) : null;
  return rooms
    .filter((r) => r && r.isPublic && !r.started && r.humanCount > 0 && r.humanCount < r.maxPlayers)
    .sort((a, b) => {
      if (normPref) {
        const aSame = a.lang === normPref ? 1 : 0;
        const bSame = b.lang === normPref ? 1 : 0;
        if (aSame !== bSame) return bSame - aSame;
      }
      if (b.humanCount !== a.humanCount) return b.humanCount - a.humanCount;
      return (a.createdAt || 0) - (b.createdAt || 0);
    });
}

/**
 * 快速配對（Quick Match）選房演算法：
 * 嚴格優先配對「同語言且未滿員、未開局」的公開等待房（人數最多者優先，其次最久等待者）；
 * 若無同語言合適房，回傳 null（由呼叫端自動建立新公開房並進入等待狀態）。
 */
function pickQuickMatchRoom(rooms, requestedLang) {
  const targetLang = normalizeLang(requestedLang);
  const candidates = rooms
    .filter(
      (r) =>
        r &&
        r.isPublic &&
        !r.started &&
        r.humanCount > 0 &&
        r.humanCount < r.maxPlayers &&
        r.lang === targetLang
    )
    .sort((a, b) => {
      if (b.humanCount !== a.humanCount) return b.humanCount - a.humanCount;
      return (a.createdAt || 0) - (b.createdAt || 0);
    });
  return candidates[0] || null;
}

module.exports = {
  PROTOCOL_VERSION,
  SUPPORTED_LANGS,
  QUICK_MATCH_AI_WAIT_SEC,
  normalizeLang,
  getClueRequestDonorId,
  buildPublicAndPrivateSnapshot,
  dispatchAuthoritativeGameAction,
  filterAndSortPublicRooms,
  pickQuickMatchRoom,
};
