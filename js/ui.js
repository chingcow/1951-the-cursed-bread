/**
 * 《1951：被詛咒的麵包》（1951: The Cursed Bread）
 * UI 渲染與互動控制器
 * 三段流程：
 *   1. 動態開場封面（Title Screen：Ken Burns + Canvas 冷霧／閃爍燈籠／灰燼麥角粒子）
 *   2. 對戰與角色設定面板（Setup Screen：1~4人、每座位獨立 真人/AI 開關、隊長防呆）
 *   3. 主遊戲桌面（3:4 零裁切原圖、onerror 除錯重試、互動式地圖、擲骰調整、Lightbox）
 */

const GameUI = (() => {
  const appEl = document.getElementById('app');
  const modalRoot = document.getElementById('modal-root');
  const lightboxRoot = document.getElementById('lightbox-root');

  // 畫面路由：'title' | 'setup' | 'game'
  let currentScreen = 'title';
  let titleFxAnimId = null;
  let titleFxResizeHandler = null;

  const t = (key, params) => (typeof I18N !== 'undefined' ? I18N.t(key, params) : key);

  // 本機開局設定與線上 6 碼房間大廳狀態（預設保留本機離線模式作為 fallback）
  let setupState = {
    mode: 'local', // 'local' | 'online'
    onlineSubTab: 'private', // 'private' | 'public' | 'quick'
    playerCount: 3,
    names: typeof I18N !== 'undefined' ? I18N.getDefaultNames() : ['艾倫', '克萊兒', '馬修', '蘇菲'],
    isAI: [false, true, true, true],
    captainIndex: 0,
    onlineName: typeof I18N !== 'undefined' ? I18N.getDefaultNames()[0] : '艾倫',
    onlineMaxPlayers: 4,
    joinCodeInput: '',
    wsEndpointInput: typeof NetClient !== 'undefined' ? NetClient.resolveWsUrl() : '',
    wsSavedNotice: false,
    copiedMsg: '',
  };

  // UI 互動暫存狀態
  let uiState = {
    lightbox: null, // { src, title, subtitle?, gallery?: Array<{src,title,subtitle?}>, index?: number }
    codexCategory: null, // 'roles' | 'locations' | 'story' | 'actions' | 'weakness' | null
    targetPicker: null,
    clueSubmitModal: false,
    clueContributions: {},
    secretPeek: null,
    rollCardDraft: null,
    hoveredHandCardId: null,
  };

  // 獨立「調查員手冊 · 遊戲說明書」雙頁檔案冊狀態（與故事翻牌、線索索取、弱點牌展示完全分離）
  let manualState = {
    open: false,
    activeTab: 'quickstart', // 'quickstart' | 'clues' | 'weakness' | 'full'
    compactPage: 'right', // 窄螢幕／iPad 單頁收合時切換 'left'（30 秒速查）或 'right'（規則詳解）
  };

  // 精簡哥德線性 SVG 圖示集（取代冗長文字與雜亂符號）
  const SVG_ICONS = {
    heart: '<svg class="ui-ico" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="M12 21.35l-1.45-1.32C5.4 15.36 2 12.28 2 8.5 2 5.42 4.42 3 7.5 3c1.74 0 3.41.81 4.5 2.09C13.09 3.81 14.76 3 16.5 3 19.58 3 22 5.42 22 8.5c0 3.78-3.4 6.86-8.55 11.54L12 21.35z"/></svg>',
    bolt: '<svg class="ui-ico" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="M13 2L4 14h6l-1 8 9-12h-6l1-8z"/></svg>',
    clue: '<svg class="ui-ico" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.1" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="11" cy="11" r="7"/><path d="M21 21l-4.35-4.35"/></svg>',
    cards: '<svg class="ui-ico" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="6" y="3" width="13" height="18" rx="2"/><path d="M3 7v12a2 2 0 0 0 2 2h9"/></svg>',
    pin: '<svg class="ui-ico" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12 21s-6-5.2-6-10a6 6 0 1 1 12 0c0 4.8-6 10-6 10z"/><circle cx="12" cy="11" r="2.2"/></svg>',
    walk: '<svg class="ui-ico" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M5 12h14"/><path d="M13 6l6 6-6 6"/></svg>',
    dice: '<svg class="ui-ico" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="3" y="3" width="18" height="18" rx="3"/><circle cx="8.5" cy="8.5" r="1.2" fill="currentColor"/><circle cx="15.5" cy="8.5" r="1.2" fill="currentColor"/><circle cx="12" cy="12" r="1.2" fill="currentColor"/><circle cx="8.5" cy="15.5" r="1.2" fill="currentColor"/><circle cx="15.5" cy="15.5" r="1.2" fill="currentColor"/></svg>',
    pickup: '<svg class="ui-ico" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12 3v12"/><path d="M7 10l5 5 5-5"/><path d="M5 20h14"/></svg>',
    scroll: '<svg class="ui-ico" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M6 4h11a2 2 0 0 1 2 2v12a2 2 0 0 1-2 2H7a3 3 0 0 1-3-3V6a2 2 0 0 1 2-2z"/><path d="M8 9h7M8 13h7M8 17h4"/></svg>',
    mist: '<svg class="ui-ico" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M3 8h11.5a2.5 2.5 0 1 0-2.5-2.5"/><path d="M2 13h16.5a2.5 2.5 0 1 1-2.5 2.5"/><path d="M4 18h8.5a2 2 0 1 1-2 2"/></svg>',
    altar: '<svg class="ui-ico" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12 3c2 2.6 2 4.6 0 6.5-2-1.9-2-3.9 0-6.5z"/><path d="M9 11h6l1 10H8l1-10z"/><path d="M6 21h12"/></svg>',
    next: '<svg class="ui-ico" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><polygon points="5 4 15 12 5 20 5 4"/><line x1="19" y1="5" x2="19" y2="19"/></svg>',
    eye: '<svg class="ui-ico" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M2 12s3.5-7 10-7 10 7 10 7-3.5 7-10 7-10-7-10-7z"/><circle cx="12" cy="12" r="3"/></svg>',
    book: '<svg class="ui-ico" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M4 19.5A2.5 2.5 0 0 1 6.5 17H20"/><path d="M6.5 2H20v20H6.5A2.5 2.5 0 0 1 4 19.5v-15A2.5 2.5 0 0 1 6.5 2z"/></svg>',
    skull: '<svg class="ui-ico" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="12" cy="10" r="7"/><path d="M9 17v3h6v-3"/><circle cx="9.5" cy="10" r="1" fill="currentColor"/><circle cx="14.5" cy="10" r="1" fill="currentColor"/></svg>',
    roles: '<svg class="ui-ico" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M17 21v-2a4 4 0 0 0-4-4H7a4 4 0 0 0-4 4v2"/><circle cx="10" cy="7" r="4"/><path d="M21 21v-2a4 4 0 0 0-3-3.87"/><path d="M16 3.13a4 4 0 0 1 0 7.75"/></svg>',
  };

  // 設定頁卡牌圖鑑分類定義（涵蓋全部 39 張上載實卡，隨目前語系動態顯示名稱與純文字說明）
  function getCodexCategories() {
    const roleOrder = ['role_captain', 'role_investigator', 'role_chronicler', 'role_cultist', 'role_realist'];
    const allCards = Object.values(CARD_DEFS);
    return [
      {
        id: 'roles',
        label: t('codex.cat.roles'),
        icon: SVG_ICONS.roles,
        desc: t('codex.cat.rolesDesc'),
        cards: roleOrder.map((id) => ({
          src: ROLE_DEFS[id].image,
          title: ROLE_DEFS[id].name,
          subtitle: ROLE_DEFS[id].goalSummary,
          badge: id === 'role_captain' ? t('codex.badge.publicCap') : t('codex.badge.secretId'),
        })),
      },
      {
        id: 'locations',
        label: t('codex.cat.locations'),
        icon: SVG_ICONS.pin,
        desc: t('codex.cat.locationsDesc'),
        cards: LOCATION_ORDER.map((id) => {
          const d = LOCATION_DEFS[id];
          return {
            src: d.image,
            title: `${d.number}. ${d.name}`,
            subtitle: `${d.checkLabel}${d.effectDesc ? ` — ${d.effectDesc}` : ''}`,
            badge:
              id === 'hospital'
                ? t('codex.badge.start')
                : id === 'altar'
                ? t('codex.badge.finale')
                : id === 'attic'
                ? t('codex.badge.forbid')
                : t('codex.badge.explore'),
          };
        }),
      },
      {
        id: 'story',
        label: t('codex.cat.story'),
        icon: SVG_ICONS.scroll,
        desc: t('codex.cat.storyDesc'),
        cards: [
          ...[1, 2, 3].map((s) => ({
            src: STAGE_DEFS[s].image,
            title: STAGE_DEFS[s].name,
            subtitle: STAGE_DEFS[s].shortObjective(setupState.playerCount || 3),
            badge: t('codex.badge.stage', { n: s }),
          })),
          ...[1, 2].map((e) => ({
            src: ENDING_DEFS[e].image,
            title: ENDING_DEFS[e].name,
            subtitle: ENDING_DEFS[e].codexDesc || '',
            badge: t('codex.badge.ending', { n: e }),
          })),
        ],
      },
      {
        id: 'actions',
        label: t('codex.cat.actions'),
        icon: SVG_ICONS.cards,
        desc: t('codex.cat.actionsDesc'),
        cards: allCards
          .filter((c) => c.category !== 'weakness')
          .map((c) => ({
            src: c.image,
            title: c.name,
            subtitle: c.summary,
            badge:
              c.category === 'dice'
                ? t('codex.badge.dice', { n: c.count })
                : c.category === 'help'
                ? t('codex.badge.help', { n: c.count })
                : t('codex.badge.self', { n: c.count }),
          })),
      },
      {
        id: 'weakness',
        label: t('codex.cat.weakness'),
        icon: SVG_ICONS.skull,
        desc: t('codex.cat.weaknessDesc'),
        cards: allCards
          .filter((c) => c.category === 'weakness')
          .map((c) => ({
            src: c.image,
            title: c.name,
            subtitle: c.summary,
            badge: t('codex.badge.weak', { n: c.count }),
          })),
      },
    ];
  }

  function esc(str) {
    return String(str ?? '')
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;');
  }

  function bindLangSwitchers(container) {
    if (!container || typeof I18N === 'undefined') return;
    container.querySelectorAll('[data-set-locale]').forEach((btn) => {
      btn.addEventListener('click', () => {
        SoundFX.playSoftClick();
        I18N.setLocale(btn.dataset.setLocale);
      });
    });
  }

  // 全域圖片 onerror 自動重試與除錯提示（若日後獨立語系卡圖缺檔，先自動回退原圖，絕不顯示沉默黑框）
  window.__onCardImgError = function (imgEl) {
    if (!imgEl) return;
    const origSrc = imgEl.dataset.origSrc || imgEl.getAttribute('src') || '';
    const retries = Number(imgEl.dataset.retryCount || 0);
    if (retries === 0 && origSrc && imgEl.getAttribute('src') !== origSrc) {
      imgEl.dataset.retryCount = '1';
      imgEl.src = origSrc;
      return;
    }
    if (retries < 1) {
      imgEl.dataset.retryCount = String(retries + 1);
      const sep = origSrc.includes('?') ? '&' : '?';
      setTimeout(() => {
        imgEl.src = `${origSrc}${sep}retry=${Date.now()}`;
      }, 320);
      return;
    }

    console.error(`[1951 Card Image Load Failed] ${imgEl.alt || 'Unnamed'} -> ${origSrc}`);
    const parent = imgEl.parentElement;
    if (!parent || parent.querySelector('.img-error-box')) return;
    imgEl.style.opacity = '0.08';

    const box = document.createElement('div');
    box.className = 'img-error-box';
    box.innerHTML = `
      <div>⚠️ Image Load Failed</div>
      <div style="font-weight:600;">${esc(imgEl.alt || 'Card')}</div>
      <div class="img-error-path">${esc(origSrc)}</div>
      <button type="button" class="btn-sm btn-gold">Retry</button>
    `;
    box.querySelector('button').addEventListener('click', (e) => {
      e.stopPropagation();
      box.remove();
      imgEl.style.opacity = '1';
      imgEl.dataset.retryCount = '0';
      const sep = origSrc.includes('?') ? '&' : '?';
      imgEl.src = `${origSrc}${sep}manual=${Date.now()}`;
    });
    parent.appendChild(box);
  };

  function cardImgHtml(src, alt) {
    const resolvedSrc = typeof I18N !== 'undefined' ? I18N.resolveCardImage(src) : src;
    return `<img class="card-img" src="${esc(resolvedSrc)}" data-orig-src="${esc(src)}" alt="${esc(alt)}" loading="eager" decoding="sync" onerror="window.__onCardImgError(this)" />`;
  }

  let lastFocusedAmbienceLoc = 'hospital';

  function syncAudioButtonsUI() {
    const audio = SoundFX.getAudioState();

    const titleMuteBtn = document.getElementById('btn-title-mute');
    if (titleMuteBtn) {
      titleMuteBtn.innerHTML = audio.muted ? t('audio.sfxOffTitle') : t('audio.sfxOnTitle');
      titleMuteBtn.classList.toggle('is-audio-off', audio.muted);
      titleMuteBtn.setAttribute('aria-pressed', audio.muted ? 'true' : 'false');
    }
    const titleBgmBtn = document.getElementById('btn-title-bgm');
    if (titleBgmBtn) {
      titleBgmBtn.innerHTML = audio.bgmMuted ? t('audio.bgmOffTitle') : t('audio.bgmOnTitle');
      titleBgmBtn.classList.toggle('is-audio-off', audio.bgmMuted);
      titleBgmBtn.setAttribute('aria-pressed', audio.bgmMuted ? 'true' : 'false');
    }
    const titleAmbBtn = document.getElementById('btn-title-amb');
    if (titleAmbBtn) {
      titleAmbBtn.innerHTML = `${SVG_ICONS.mist}<span>${audio.ambienceMuted ? t('audio.ambOffTitle') : t('audio.ambOnTitle')}</span>`;
      titleAmbBtn.classList.toggle('is-audio-off', audio.ambienceMuted);
      titleAmbBtn.setAttribute('aria-pressed', audio.ambienceMuted ? 'true' : 'false');
    }

    const setupMuteBtn = document.getElementById('btn-setup-toggle-mute');
    if (setupMuteBtn) {
      setupMuteBtn.innerHTML = `<span>${audio.muted ? t('audio.sfxOffSetup') : t('audio.sfxOnSetup')}</span>`;
      setupMuteBtn.classList.toggle('is-audio-off', audio.muted);
      setupMuteBtn.setAttribute('aria-pressed', audio.muted ? 'true' : 'false');
    }
    const setupBgmBtn = document.getElementById('btn-setup-toggle-bgm');
    if (setupBgmBtn) {
      setupBgmBtn.innerHTML = `<span>${audio.bgmMuted ? t('audio.bgmOffSetup') : t('audio.bgmOnSetup')}</span>`;
      setupBgmBtn.classList.toggle('is-audio-off', audio.bgmMuted);
      setupBgmBtn.setAttribute('aria-pressed', audio.bgmMuted ? 'true' : 'false');
    }
    const setupAmbBtn = document.getElementById('btn-setup-toggle-amb');
    if (setupAmbBtn) {
      setupAmbBtn.innerHTML = `${SVG_ICONS.mist}<span>${audio.ambienceMuted ? t('audio.ambOffSetup') : t('audio.ambOnSetup')}</span>`;
      setupAmbBtn.classList.toggle('is-audio-off', audio.ambienceMuted);
      setupAmbBtn.setAttribute('aria-pressed', audio.ambienceMuted ? 'true' : 'false');
    }

    const topMuteBtn = document.getElementById('btn-toggle-mute');
    if (topMuteBtn) {
      topMuteBtn.textContent = audio.muted ? '🔇' : '🔊';
      topMuteBtn.title = audio.muted ? t('audio.muteTipOn') : t('audio.muteTipOff');
      topMuteBtn.classList.toggle('is-audio-off', audio.muted);
      topMuteBtn.setAttribute('aria-pressed', audio.muted ? 'true' : 'false');
    }
    const topBgmBtn = document.getElementById('btn-toggle-bgm');
    if (topBgmBtn) {
      topBgmBtn.textContent = '🎵';
      topBgmBtn.title = audio.bgmMuted ? t('audio.bgmTipOn') : t('audio.bgmTipOff');
      topBgmBtn.classList.toggle('is-audio-off', audio.bgmMuted);
      topBgmBtn.setAttribute('aria-pressed', audio.bgmMuted ? 'true' : 'false');
    }
    const topAmbBtn = document.getElementById('btn-toggle-amb');
    if (topAmbBtn) {
      topAmbBtn.innerHTML = SVG_ICONS.mist;
      topAmbBtn.title = audio.ambienceMuted ? t('audio.ambTipOn') : t('audio.ambTipOff');
      topAmbBtn.classList.toggle('is-audio-off', audio.ambienceMuted);
      topAmbBtn.setAttribute('aria-pressed', audio.ambienceMuted ? 'true' : 'false');
    }
  }

  // 解析目前環境底噪應跟隨的場景 ID（多人／AI 切換視角時僅隨目前控制者或聚焦地點平滑過渡，避免每按一下就爆音）
  function resolveAmbienceLocation(state) {
    if (!state) return null;
    const active = GameEngine.getActivePlayer();

    // 結局時若於祭壇觸發或結局 2 沉淪，鎖定祭壇低語與共鳴底噪
    if (state.phase === 'ended') {
      const altarRelated =
        state.ending === 2 ||
        state.stage === 3 ||
        (active && active.location === 'altar') ||
        state.players.some((p) => !p.dead && p.location === 'altar');
      return altarRelated ? 'altar' : lastFocusedAmbienceLoc || 'hospital';
    }

    // 雙開／指定本端玩家視角時，跟隨該名玩家的所在地點
    if (typeof window.__CURSED_BREAD_VIEWER_ID__ === 'string' && window.__CURSED_BREAD_VIEWER_ID__) {
      const viewer = GameEngine.getPlayer(window.__CURSED_BREAD_VIEWER_ID__);
      if (viewer && !viewer.dead && !viewer.escaped && viewer.location) {
        lastFocusedAmbienceLoc = viewer.location;
        return viewer.location;
      }
    }

    // 真人控制中：跟隨當前行動真人所在場景
    if (active && !active.isAI && !active.dead && !active.escaped && active.location) {
      lastFocusedAmbienceLoc = active.location;
      return active.location;
    }

    // AI 回合：若場上有存活真人，維持真人所在場景不亂跳爆音；全 AI 觀戰局則平滑跟隨行動者
    const firstLivingHuman = state.players.find((p) => !p.isAI && !p.dead && !p.escaped);
    if (firstLivingHuman && firstLivingHuman.location) {
      lastFocusedAmbienceLoc = firstLivingHuman.location;
      return firstLivingHuman.location;
    }
    if (active && active.location) {
      lastFocusedAmbienceLoc = active.location;
      return active.location;
    }
    return lastFocusedAmbienceLoc || 'hospital';
  }

  // 三階段 BGM 狀態機＋八大場景環境底噪同步（僅在階段／地點實質改變時 2–3 秒 Crossfade）
  function syncBgmStateForGame(state) {
    if (!state) {
      SoundFX.setBgmState('stage1', { fadeSec: 2.2 });
      SoundFX.stopAmbience(1.6);
      return;
    }

    const active = GameEngine.getActivePlayer();
    const ambLoc = resolveAmbienceLocation(state);
    if (ambLoc) {
      SoundFX.setAmbienceLocation(ambLoc, { fadeSec: 2.2, debounceMs: 280 });
    }

    if (state.phase === 'ended') {
      const isAltarEnding =
        state.ending === 2 ||
        (active && active.location === 'altar') ||
        state.players.some((p) => !p.dead && p.location === 'altar');
      // 結局勝敗分流：於祭壇觸發結局 2 或祭壇收束疊加邪惡宗教儀式合唱＋低沉鐘聲；結局 1 勝出則切為莊嚴收束並保留祭壇餘韻底噪
      if (state.ending === 2) {
        SoundFX.setBgmState('stage3_altar_ritual', { fadeSec: 2.6 });
      } else if (isAltarEnding && state.ending !== 1) {
        SoundFX.setBgmState('stage3_altar_ritual', { fadeSec: 2.6 });
      } else {
        SoundFX.setBgmState('stage3_victory', { fadeSec: 2.6 });
      }
      return;
    }

    const isLowDeck = state.deck.length <= 6 || (state.players.length >= 3 && state.deckExhaustCount >= 1);
    const isLowHp = state.players.some((p) => !p.dead && !p.escaped && p.hp <= 2);

    if (state.stage >= 3 || (active && active.location === 'altar')) {
      // 階段三／祭壇收束：邪惡宗教儀式合唱＋低沉鐘聲＋祭壇共鳴
      SoundFX.setBgmState('stage3_altar_ritual', { fadeSec: 2.6 });
    } else if (state.stage === 2 || isLowDeck || isLowHp) {
      // 階段二／危機升溫：低頻脈動加重＋不和諧弦樂鋪底
      SoundFX.setBgmState('stage2', { fadeSec: 2.4 });
    } else {
      // 階段一（開場／調查初期）：低調懸疑室內樂與微弱撥弦
      SoundFX.setBgmState('stage1', { fadeSec: 2.2 });
    }
  }

  function openLightbox(src, title = '', gallery = null, index = 0) {
    if (Array.isArray(gallery) && gallery.length > 0) {
      const safeIdx = Math.max(0, Math.min(gallery.length - 1, index));
      const item = gallery[safeIdx];
      uiState.lightbox = {
        src: item.src,
        title: item.title || '',
        subtitle: item.subtitle || '',
        gallery,
        index: safeIdx,
      };
    } else {
      uiState.lightbox = { src, title, subtitle: '', gallery: null, index: 0 };
    }
    if (lightboxRoot) lightboxRoot.style.pointerEvents = '';
    SoundFX.setDucking('lightbox', true);
    renderLightbox();
  }

  function stepLightbox(delta) {
    const lb = uiState.lightbox;
    if (!lb || !lb.gallery || lb.gallery.length <= 1) return;
    const nextIdx = (lb.index + delta + lb.gallery.length) % lb.gallery.length;
    const item = lb.gallery[nextIdx];
    uiState.lightbox = {
      ...lb,
      src: item.src,
      title: item.title || '',
      subtitle: item.subtitle || '',
      index: nextIdx,
    };
    SoundFX.playSoftClick();
    renderLightbox();
  }

  function closeLightbox() {
    uiState.lightbox = null;
    if (lightboxRoot) {
      lightboxRoot.innerHTML = '';
      lightboxRoot.style.pointerEvents = 'none';
    }
    SoundFX.setDucking('lightbox', false);
  }

  document.addEventListener('keydown', (e) => {
    if (uiState.lightbox) {
      if (e.key === 'Escape') {
        closeLightbox();
        return;
      }
      if (e.key === 'ArrowLeft') {
        e.preventDefault();
        stepLightbox(-1);
        return;
      }
      if (e.key === 'ArrowRight') {
        e.preventDefault();
        stepLightbox(1);
        return;
      }
    }
    if (e.key === 'Escape') {
      if (manualState.open) {
        closeGameManual();
        return;
      }
      if (uiState.codexCategory) {
        uiState.codexCategory = null;
        renderCodexOverlay();
      } else if (showDiscardHistoryModal) {
        showDiscardHistoryModal = false;
        renderModals();
      } else if (uiState.secretPeek) {
        uiState.secretPeek = null;
        renderModals();
      } else if (uiState.targetPicker) {
        uiState.targetPicker = null;
        renderModals();
      } else if (uiState.clueSubmitModal) {
        uiState.clueSubmitModal = false;
        renderModals();
      }
    }
  });

  document.addEventListener('contextmenu', (e) => {
    const zoomEl = e.target.closest('[data-zoom-src]');
    if (zoomEl) {
      e.preventDefault();
      openLightbox(zoomEl.dataset.zoomSrc, zoomEl.dataset.zoomTitle || '');
    }
  });

  // ================================
  // 第一頁：動態開場封面（Title Screen）
  // ================================
  function stopTitleFx() {
    if (titleFxAnimId) {
      cancelAnimationFrame(titleFxAnimId);
      titleFxAnimId = null;
    }
    if (titleFxResizeHandler) {
      window.removeEventListener('resize', titleFxResizeHandler);
      titleFxResizeHandler = null;
    }
  }

  // 預載進度狀態（供開場封面低調顯示，完成後自動淡出）
  const preloadStatus = { loaded: 0, total: 0, done: false };

  function updatePreloadBadge() {
    const el = document.getElementById('title-preload-status');
    if (!el) return;
    if (preloadStatus.done) {
      el.textContent = t('game.preloadDone', { total: preloadStatus.total });
      el.classList.add('is-done');
    } else if (preloadStatus.total > 0) {
      el.textContent = t('game.preloadLoading', { loaded: preloadStatus.loaded, total: preloadStatus.total });
    }
  }

  function startTitleFx() {
    stopTitleFx();
    const canvas = document.getElementById('title-fx-canvas');
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    let w = 0;
    let h = 0;
    const resize = () => {
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      w = window.innerWidth;
      h = window.innerHeight;
      canvas.width = Math.floor(w * dpr);
      canvas.height = Math.floor(h * dpr);
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    };
    resize();
    titleFxResizeHandler = resize;
    window.addEventListener('resize', resize);

    // 雙層緩慢飄動的冷霧團（遠景厚霧 + 近景低空冷霧）
    const fogs = Array.from({ length: 18 }, (_, i) => {
      const near = i >= 10;
      return {
        x: Math.random() * (w || 1280),
        y: (near ? 0.62 + Math.random() * 0.36 : 0.38 + Math.random() * 0.42) * (h || 720),
        rx: (near ? 240 : 190) + Math.random() * 260,
        ry: (near ? 68 : 52) + Math.random() * 88,
        vx: (i % 2 === 0 ? 1 : -1) * ((near ? 0.22 : 0.1) + Math.random() * 0.22),
        alpha: (near ? 0.065 : 0.048) + Math.random() * 0.06,
        phase: Math.random() * Math.PI * 2,
      };
    });

    // 隨風飄散的細小灰燼／麥角孢子粒子（景深分層）
    const motes = Array.from({ length: 108 }, () => {
      const depth = Math.random();
      return {
        x: Math.random() * (w || 1280),
        y: Math.random() * (h || 720),
        r: 0.7 + depth * 2.2,
        vx: 0.14 + depth * 0.48,
        vy: -0.15 - depth * 0.36,
        alpha: 0.16 + depth * 0.56,
        warm: Math.random() < 0.42,
        wobble: Math.random() * Math.PI * 2,
        wobbleSpeed: 0.008 + Math.random() * 0.022,
      };
    });

    // 對齊背景街燈與老店破窗昏黃燈光（含核心燈芯與擴散光暈）
    const lanterns = [
      { rx: 0.185, ry: 0.425, rad: 120, base: 0.34, speed: 0.0044, offset: 0.4 },
      { rx: 0.845, ry: 0.315, rad: 126, base: 0.35, speed: 0.0053, offset: 2.1 },
      { rx: 0.305, ry: 0.675, rad: 82, base: 0.22, speed: 0.0065, offset: 4.0 },
      { rx: 0.745, ry: 0.665, rad: 86, base: 0.23, speed: 0.0049, offset: 1.2 },
      { rx: 0.515, ry: 0.545, rad: 92, base: 0.14, speed: 0.0036, offset: 3.1 },
    ];

    const renderFrame = (t) => {
      ctx.clearRect(0, 0, w, h);

      // 1. 昏黃微弱搖曳的燈籠／窗光
      for (const l of lanterns) {
        const flicker =
          Math.sin(t * l.speed + l.offset) * 0.2 +
          Math.sin(t * l.speed * 2.9 + l.offset * 1.7) * 0.12 +
          Math.cos(t * l.speed * 5.1) * 0.06;
        const a = Math.max(0.06, l.base + flicker * l.base);
        const cx = l.rx * w;
        const cy = l.ry * h;
        const radius = l.rad * (0.94 + flicker * 0.14);
        const g = ctx.createRadialGradient(cx, cy, 2, cx, cy, radius);
        g.addColorStop(0, `rgba(246, 206, 132, ${Math.min(0.65, a * 1.25).toFixed(3)})`);
        g.addColorStop(0.35, `rgba(216, 168, 98, ${(a * 0.52).toFixed(3)})`);
        g.addColorStop(0.7, `rgba(170, 122, 62, ${(a * 0.18).toFixed(3)})`);
        g.addColorStop(1, 'rgba(197, 155, 95, 0)');
        ctx.fillStyle = g;
        ctx.beginPath();
        ctx.arc(cx, cy, radius, 0, Math.PI * 2);
        ctx.fill();
      }

      // 2. 緩慢飄過的冷霧層
      for (const f of fogs) {
        f.x += f.vx;
        if (f.x - f.rx > w + 70) f.x = -f.rx - 50;
        if (f.x + f.rx < -70) f.x = w + f.rx + 50;
        const breath = 0.82 + 0.18 * Math.sin(t * 0.00055 + f.phase);
        const g = ctx.createRadialGradient(f.x, f.y, 12, f.x, f.y, f.rx);
        g.addColorStop(0, `rgba(186, 198, 208, ${(f.alpha * breath).toFixed(3)})`);
        g.addColorStop(0.58, `rgba(136, 150, 162, ${(f.alpha * 0.42 * breath).toFixed(3)})`);
        g.addColorStop(1, 'rgba(45, 53, 60, 0)');
        ctx.save();
        ctx.translate(f.x, f.y);
        ctx.scale(1, f.ry / f.rx);
        ctx.fillStyle = g;
        ctx.beginPath();
        ctx.arc(0, 0, f.rx, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
      }

      // 3. 隨風斜飄的細小灰燼與麥角塵埃
      for (const m of motes) {
        m.wobble += m.wobbleSpeed;
        m.x += m.vx + Math.sin(m.wobble) * 0.3;
        m.y += m.vy;
        if (m.x > w + 14) m.x = -14;
        if (m.y < -14) {
          m.y = h + 14;
          m.x = Math.random() * w;
        }
        const twinkle = 0.6 + 0.4 * Math.sin(t * 0.0024 + m.wobble * 2);
        ctx.fillStyle = m.warm
          ? `rgba(228, 192, 128, ${(m.alpha * twinkle).toFixed(3)})`
          : `rgba(216, 204, 184, ${(m.alpha * 0.72 * twinkle).toFixed(3)})`;
        ctx.beginPath();
        ctx.arc(m.x, m.y, m.r, 0, Math.PI * 2);
        ctx.fill();
      }

      titleFxAnimId = requestAnimationFrame(renderFrame);
    };

    titleFxAnimId = requestAnimationFrame(renderFrame);
  }

  function renderTitle() {
    currentScreen = 'title';
    uiState.codexCategory = null;
    GameAI.stop();
    SoundFX.clearAllDucking();
    SoundFX.stopAmbience(1.4);
    SoundFX.setBgmState('stage1', { fadeSec: 2.2 });
    modalRoot.innerHTML = '';
    if (aiSupportRoot) aiSupportRoot.innerHTML = '';

    const audio = SoundFX.getAudioState();

    appEl.innerHTML = `
      <main class="title-screen screen-enter" id="title-screen">
        <div class="title-audio-bar" aria-label="${esc(t('audio.aria'))}">
          ${typeof I18N !== 'undefined' ? I18N.renderSwitcherHtml('title') : ''}
          <button type="button" class="title-audio-btn ${audio.bgmMuted ? 'is-audio-off' : ''}" id="btn-title-bgm" aria-pressed="${audio.bgmMuted ? 'true' : 'false'}">
            ${audio.bgmMuted ? t('audio.bgmOffTitle') : t('audio.bgmOnTitle')}
          </button>
          <button type="button" class="title-audio-btn ${audio.ambienceMuted ? 'is-audio-off' : ''}" id="btn-title-amb" aria-pressed="${audio.ambienceMuted ? 'true' : 'false'}">
            ${SVG_ICONS.mist}<span>${audio.ambienceMuted ? t('audio.ambOffTitle') : t('audio.ambOnTitle')}</span>
          </button>
          <button type="button" class="title-audio-btn ${audio.muted ? 'is-audio-off' : ''}" id="btn-title-mute" aria-pressed="${audio.muted ? 'true' : 'false'}">
            ${audio.muted ? t('audio.sfxOffTitle') : t('audio.sfxOnTitle')}
          </button>
        </div>

        <div class="title-bg-wrap">
          <img
            class="title-bg-img"
            src="${esc(SCENE_IMAGES.titleVillage)}"
            data-orig-src="${esc(SCENE_IMAGES.titleVillage)}"
            alt="${esc(t('game.title'))}"
            onerror="window.__onCardImgError(this)"
          />
        </div>
        <div class="title-mist-css"></div>
        <div class="title-mist-css layer-2"></div>
        <canvas class="title-fx-canvas" id="title-fx-canvas"></canvas>
        <div class="title-vignette"></div>

        <header class="title-header-block">
          <div class="title-dateline">${esc(t('game.dateline'))}</div>
          <h1 class="title-main-heading">${esc(t('game.title'))}</h1>
          <div class="title-en-sub">${esc(t('game.titleEnSub'))}</div>
          <p class="title-tagline">
            ${esc(t('game.taglineLine1'))}<br />
            ${esc(t('game.taglineLine2'))}
          </p>
        </header>

        <div class="title-cta-block">
          <div class="title-cta-row">
            <button type="button" class="btn-title-start" id="btn-enter-setup">
              ${esc(t('game.ctaStart'))}
            </button>
            <button type="button" class="btn-title-online" id="btn-enter-online-lobby">
              <span class="title-online-icon" aria-hidden="true">🌐</span>
              <span>${esc(t('net.titleOnlineCta'))}</span>
            </button>
          </div>
          <div class="title-footnote">${esc(t('game.footnote'))}</div>
          <div class="title-preload-pill ${preloadStatus.done ? 'is-done' : ''}" id="title-preload-status">
            ${
              preloadStatus.done
                ? esc(t('game.preloadDone', { total: preloadStatus.total }))
                : esc(t('game.preloadLoading', { loaded: preloadStatus.loaded, total: preloadStatus.total || 41 }))
            }
          </div>
        </div>
      </main>
    `;

    startTitleFx();
    updatePreloadBadge();
    bindLangSwitchers(appEl);

    const titleMuteBtn = document.getElementById('btn-title-mute');
    if (titleMuteBtn) {
      titleMuteBtn.addEventListener('click', () => SoundFX.toggleMute());
    }
    const titleBgmBtn = document.getElementById('btn-title-bgm');
    if (titleBgmBtn) {
      titleBgmBtn.addEventListener('click', () => SoundFX.toggleBgmMute());
    }
    const titleAmbBtn = document.getElementById('btn-title-amb');
    if (titleAmbBtn) {
      titleAmbBtn.addEventListener('click', () => SoundFX.toggleAmbienceMute());
    }

    const goSetupWithMode = (targetMode) => {
      SoundFX.playSoftClick();
      setupState.mode = targetMode;
      const screenEl = document.getElementById('title-screen');
      if (screenEl) screenEl.classList.add('screen-leave');
      setTimeout(() => {
        stopTitleFx();
        renderSetup();
        if (
          targetMode === 'online' &&
          typeof NetClient !== 'undefined' &&
          NetClient.hasConfiguredEndpoint() &&
          !NetClient.getRoomCode()
        ) {
          NetClient.connectLobby(typeof I18N !== 'undefined' ? I18N.getLocale() : 'zh-Hant').catch(() => {});
        }
      }, 390);
    };

    document.getElementById('btn-enter-setup').addEventListener('click', () => goSetupWithMode('local'));
    const enterOnlineBtn = document.getElementById('btn-enter-online-lobby');
    if (enterOnlineBtn) {
      enterOnlineBtn.addEventListener('click', () => goSetupWithMode('online'));
    }
  }

  // ================================
  // 第二頁：對戰與角色設定面板（Setup Screen）＋卡牌分類圖鑑
  // ================================
  function renderCodexOverlay() {
    if (!uiState.codexCategory) {
      SoundFX.setDucking('codex', false);
      if (currentScreen === 'setup') modalRoot.innerHTML = '';
      return;
    }
    SoundFX.setDucking('codex', true);

    const categories = getCodexCategories();
    const activeCat = categories.find((c) => c.id === uiState.codexCategory) || categories[0];

    modalRoot.innerHTML = `
      <div class="modal-backdrop codex-backdrop" id="codex-backdrop">
        <div class="modal-box codex-modal" role="dialog" aria-modal="true" aria-label="${esc(t('codex.kicker'))}">
          <div class="modal-header codex-header">
            <div class="codex-title-group">
              <span class="codex-kicker">${esc(t('codex.kicker'))}</span>
              <h2 class="modal-title">${activeCat.icon} ${esc(t('codex.titleCount', { label: activeCat.label, count: activeCat.cards.length }))}</h2>
            </div>
            <button type="button" class="btn-ghost codex-close-btn" id="btn-close-codex" aria-label="${esc(t('codex.closeBtn'))}">
              ${esc(t('codex.close'))}
            </button>
          </div>

          <div class="codex-tabs" role="tablist">
            ${categories
              .map(
                (cat) => `
              <button
                type="button"
                role="tab"
                aria-selected="${cat.id === activeCat.id ? 'true' : 'false'}"
                class="codex-tab-btn ${cat.id === activeCat.id ? 'active' : ''}"
                data-codex-tab="${cat.id}"
              >
                ${cat.icon}
                <span>${esc(cat.label)}</span>
                <span class="codex-tab-count">${cat.cards.length}</span>
              </button>
            `
              )
              .join('')}
          </div>

          <div class="codex-desc">${esc(activeCat.desc)}${esc(t('codex.zoomHint'))}</div>

          <div class="codex-grid">
            ${activeCat.cards
              .map(
                (card, idx) => `
              <article class="codex-card-item" data-codex-card-idx="${idx}" title="${esc(card.title)}">
                <div class="card-frame">
                  ${cardImgHtml(card.src, card.title)}
                  ${card.badge ? `<span class="codex-card-badge">${esc(card.badge)}</span>` : ''}
                </div>
                <div class="codex-card-name">${esc(card.title)}</div>
              </article>
            `
              )
              .join('')}
          </div>

          <div class="modal-footer">
            <button type="button" class="btn-gold" id="btn-close-codex-foot">${esc(t('codex.closeBtn'))}</button>
          </div>
        </div>
      </div>
    `;

    const closeCodex = () => {
      SoundFX.playSoftClick();
      uiState.codexCategory = null;
      renderCodexOverlay();
    };

    document.getElementById('btn-close-codex').addEventListener('click', closeCodex);
    document.getElementById('btn-close-codex-foot').addEventListener('click', closeCodex);
    document.getElementById('codex-backdrop').addEventListener('click', (e) => {
      if (e.target.id === 'codex-backdrop') closeCodex();
    });

    modalRoot.querySelectorAll('[data-codex-tab]').forEach((btn) => {
      btn.addEventListener('click', () => {
        SoundFX.playSoftClick();
        uiState.codexCategory = btn.dataset.codexTab;
        renderCodexOverlay();
      });
    });

    modalRoot.querySelectorAll('[data-codex-card-idx]').forEach((el) => {
      el.addEventListener('click', () => {
        const idx = Number(el.dataset.codexCardIdx);
        openLightbox(activeCat.cards[idx].src, activeCat.cards[idx].title, activeCat.cards, idx);
      });
    });
  }

  function renderSetup() {
    currentScreen = 'setup';
    stopTitleFx();
    GameAI.stop();
    clearWeaknessUI({ clearObservers: true });
    SoundFX.clearAllDucking();
    SoundFX.stopAmbience(1.4);
    SoundFX.setBgmState('stage1', { fadeSec: 2.2 });
    if (aiSupportRoot) aiSupportRoot.innerHTML = '';

    const n = setupState.playerCount;
    if (setupState.captainIndex >= n) setupState.captainIndex = 0;
    if (n === 1) {
      setupState.isAI[0] = false;
      setupState.captainIndex = 0;
    }

    const humanIconSvg = '<svg class="seat-ico" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><circle cx="12" cy="7.5" r="4"/><path d="M4.5 20c.8-4.4 3.8-6.8 7.5-6.8s6.7 2.4 7.5 6.8H4.5z"/></svg>';
    const aiIconSvg = '<svg class="seat-ico" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="M12 3a1.5 1.5 0 0 1 1.5 1.5v1.1A6.5 6.5 0 0 1 18.5 12v4.5l1.5 1.5v1H4v-1l1.5-1.5V12a6.5 6.5 0 0 1 5-6.4V4.5A1.5 1.5 0 0 1 12 3zm-2.5 18h5a2.5 2.5 0 0 1-5 0z"/></svg>';
    const crownIconSvg = '<svg class="seat-ico crown" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="M3 18h18v2H3v-2zm0-2L1.5 7l5.2 4L12 5l5.3 6 5.2-4L21 16H3z"/></svg>';
    const cornerFiligreeSvg = '<svg class="orn-corner-svg" viewBox="0 0 36 36" fill="none" aria-hidden="true"><path d="M2 34V6C2 3.8 3.8 2 6 2h28" stroke="#c59b5f" stroke-width="1.6"/><path d="M7 28V9c0-1.1.9-2 2-2h19" stroke="rgba(197,155,95,0.55)" stroke-width="1"/><path d="M6 14c4-1 7-4 8-8M11 11c2 2 5 2 7 0" stroke="#d8b574" stroke-width="1.2" stroke-linecap="round"/><circle cx="7" cy="7" r="1.6" fill="#e6c483"/></svg>';

    let humanCount = 0;
    let aiCount = 0;
    let rowsHtml = '';

    for (let i = 0; i < n; i++) {
      const isCap = n === 1 ? true : setupState.captainIndex === i;
      const isAI = n === 1 ? false : Boolean(setupState.isAI[i]);
      if (isAI) aiCount++;
      else humanCount++;

      rowsHtml += `
        <div class="seat-row-v2">
          <div class="seat-name-cell">
            <span class="seat-color-dot" style="background:${PLAYER_COLORS[i]};box-shadow:0 0 8px ${PLAYER_COLORS[i]}66;"></span>
            <input
              type="text"
              class="seat-name-input"
              maxlength="14"
              value="${esc(setupState.names[i])}"
              data-player-name-idx="${i}"
              placeholder="${esc(t('setup.playerPlaceholder', { n: i + 1 }))}"
              aria-label="${esc(t('setup.playerPlaceholder', { n: i + 1 }))}"
            />
          </div>

          <div class="seat-toggle-group mode-group" role="group">
            <button
              type="button"
              class="seat-pill-btn ${!isAI ? 'is-active-human' : ''}"
              data-set-ai-idx="${i}"
              data-set-ai-val="0"
            >${humanIconSvg}<span>${esc(t('setup.human'))}</span></button>
            <button
              type="button"
              class="seat-pill-btn ${isAI ? 'is-active-ai' : ''}"
              data-set-ai-idx="${i}"
              data-set-ai-val="1"
              ${n === 1 ? `disabled title="${esc(t('setup.soloHumanTip'))}"` : ''}
            >${aiIconSvg}<span>${esc(t('setup.ai'))}</span></button>
          </div>

          <div class="seat-toggle-group role-group" role="group">
            <button
              type="button"
              class="seat-pill-btn ${isCap ? 'is-active-cap' : ''}"
              data-set-cap-idx="${i}"
              title="${esc(t('setup.captainTip'))}"
            >${crownIconSvg}<span>${esc(t('setup.captainBtn'))}</span></button>
            <button
              type="button"
              class="seat-pill-btn ${!isCap ? 'is-active-member' : ''}"
              data-set-member-idx="${i}"
              ${isCap ? `disabled title="${esc(t('setup.memberDisabledTip'))}"` : ''}
            ><span>${esc(t('setup.memberBtn'))}</span></button>
          </div>
        </div>
      `;
    }

    const capName = setupState.names[setupState.captainIndex] || t('setup.playerPlaceholder', { n: setupState.captainIndex + 1 });
    const mixText =
      n === 1
        ? t('setup.mixSolo', { capName })
        : t('setup.mixMulti', { humanCount, aiCount, capName, exhaust: n <= 2 ? '1' : '2' });

    appEl.innerHTML = `
      <main class="setup-screen setup-v2 screen-enter" id="setup-screen">
        <div class="setup-ambient-bg" aria-hidden="true">
          <img src="${esc(SCENE_IMAGES.titleVillage)}" alt="" />
        </div>

        <div class="setup-v2-shell">
          <header class="setup-masthead">
            <div class="setup-brand-block">
              <div class="setup-v2-kicker">1951 • PONT-SAINT-ESPRIT</div>
              <div class="setup-v2-title-row">
                <h1 class="setup-v2-title">${esc(t('game.title'))}</h1>
                <svg class="title-flourish-svg" viewBox="0 0 66 44" fill="none" aria-hidden="true">
                  <path d="M2 22h22c8 0 13-7 10-13-2.5-5-9.5-3-9 2.5.4 4.5 5 6.5 10 4.5 6-2.5 11-1 15 6-4 7-9 8.5-15 6-5-2-9.6 0-10 4.5-.5 5.5 6.5 7.5 9 2.5 3-6-2-13-10-13" stroke="#c59b5f" stroke-width="1.6" stroke-linecap="round"/>
                  <circle cx="57" cy="22" r="2.6" fill="#e6c483"/>
                </svg>
              </div>
              <div class="setup-v2-underline" aria-hidden="true"></div>
              <p class="setup-v2-subtitle">${esc(t('setup.subtitle'))}</p>
            </div>

            <div class="setup-top-actions">
              ${typeof I18N !== 'undefined' ? I18N.renderSwitcherHtml('setup') : ''}
              <button type="button" class="ornate-top-btn ${SoundFX.isBgmMuted() ? 'is-audio-off' : ''}" id="btn-setup-toggle-bgm" title="${esc(SoundFX.isBgmMuted() ? t('audio.bgmTipOn') : t('audio.bgmTipOff'))}" aria-pressed="${SoundFX.isBgmMuted() ? 'true' : 'false'}">
                <span>${SoundFX.isBgmMuted() ? t('audio.bgmOffSetup') : t('audio.bgmOnSetup')}</span>
              </button>
              <button type="button" class="ornate-top-btn ${SoundFX.isAmbienceMuted() ? 'is-audio-off' : ''}" id="btn-setup-toggle-amb" title="${esc(SoundFX.isAmbienceMuted() ? t('audio.ambTipOn') : t('audio.ambTipOff'))}" aria-pressed="${SoundFX.isAmbienceMuted() ? 'true' : 'false'}">
                ${SVG_ICONS.mist}<span>${SoundFX.isAmbienceMuted() ? t('audio.ambOffSetup') : t('audio.ambOnSetup')}</span>
              </button>
              <button type="button" class="ornate-top-btn ${SoundFX.isMuted() ? 'is-audio-off' : ''}" id="btn-setup-toggle-mute" title="${esc(SoundFX.isMuted() ? t('audio.muteTipOn') : t('audio.muteTipOff'))}" aria-pressed="${SoundFX.isMuted() ? 'true' : 'false'}">
                <span>${SoundFX.isMuted() ? t('audio.sfxOffSetup') : t('audio.sfxOnSetup')}</span>
              </button>
              <button type="button" class="ornate-top-btn" id="btn-setup-open-manual">
                ${SVG_ICONS.book}<span>${esc(t('setup.manualBtn'))}</span>
              </button>
              <button type="button" class="ornate-top-btn" id="btn-back-title">
                <span>${esc(t('setup.backTitle'))}</span>
              </button>
            </div>
          </header>

          <div class="setup-two-col">
            <section class="setup-artwork-col">
              <div class="ornate-frame setup-artwork-frame">
                <span class="orn-corner tl">${cornerFiligreeSvg}</span>
                <span class="orn-corner tr">${cornerFiligreeSvg}</span>
                <span class="orn-corner bl">${cornerFiligreeSvg}</span>
                <span class="orn-corner br">${cornerFiligreeSvg}</span>

                <div class="setup-artwork-inner" id="btn-artwork-codex" title="${esc(t('setup.codexArtworkTip'))}">
                  <img
                    class="setup-artwork-img"
                    src="${esc(SCENE_IMAGES.setupInvestigators)}"
                    alt="${esc(t('setup.ribbonText'))}"
                    loading="eager"
                    decoding="sync"
                  />
                  <div class="setup-artwork-vignette" aria-hidden="true"></div>
                  <button type="button" class="artwork-codex-chip" id="btn-setup-open-codex">
                    ${SVG_ICONS.cards} ${esc(t('setup.codexChip'))}
                  </button>
                </div>

                <div class="setup-ribbon-banner">
                  <span class="ribbon-tail left" aria-hidden="true"></span>
                  <span class="ribbon-text">${esc(t('setup.ribbonText'))}</span>
                  <span class="ribbon-tail right" aria-hidden="true"></span>
                </div>
              </div>
            </section>

            <section class="ornate-frame setup-panel-ornate">
              <span class="orn-corner tl">${cornerFiligreeSvg}</span>
              <span class="orn-corner tr">${cornerFiligreeSvg}</span>
              <span class="orn-corner bl">${cornerFiligreeSvg}</span>
              <span class="orn-corner br">${cornerFiligreeSvg}</span>

              <div class="setup-panel-head-bar setup-head-with-tabs">
                <h2>${esc(t('setup.panelTitle'))}</h2>
                <div class="setup-mode-tabs" role="tablist" aria-label="Game Mode">
                  <button
                    type="button"
                    role="tab"
                    aria-selected="${setupState.mode === 'local' ? 'true' : 'false'}"
                    class="setup-mode-tab ${setupState.mode === 'local' ? 'is-active' : ''}"
                    id="btn-mode-local"
                  >${esc(t('net.tabLocal'))}</button>
                  <button
                    type="button"
                    role="tab"
                    aria-selected="${setupState.mode === 'online' ? 'true' : 'false'}"
                    class="setup-mode-tab ${setupState.mode === 'online' ? 'is-active' : ''}"
                    id="btn-mode-online"
                  >🌐 ${esc(t('net.tabOnline'))}</button>
                </div>
              </div>

              <div class="setup-panel-body">
                ${
                  setupState.mode === 'local'
                    ? `
                      <div class="setup-group-block">
                        <div class="setup-v2-label">${esc(t('setup.stepCount'))}</div>
                        <div class="count-picker-v2">
                          ${[1, 2, 3, 4]
                            .map(
                              (num) => `
                            <button type="button" class="count-btn-v2 ${n === num ? 'active' : ''}" data-set-count="${num}">
                              ${esc(t('setup.countUnit', { n: num }))}
                            </button>
                          `
                            )
                            .join('')}
                        </div>
                      </div>

                      <div class="setup-group-block seats-block">
                        <div class="setup-v2-label">${esc(t('setup.stepSeats'))}</div>
                        <div class="seat-rows-stack">${rowsHtml}</div>
                      </div>

                      <div class="setup-summary-plaque">
                        ${esc(mixText)}
                        ${
                          n > 1 && humanCount === 0
                            ? `<div class="setup-all-ai-tip">${esc(t('setup.allAiTip'))}</div>`
                            : ''
                        }
                      </div>

                      <button type="button" class="btn-lantern-cta" id="btn-start-game">
                        <span class="cta-lantern" aria-hidden="true">${MINI_LANTERN_SVG}</span>
                        <span class="cta-text">${esc(t('setup.ctaIgnite'))}</span>
                        <span class="cta-lantern" aria-hidden="true">${MINI_LANTERN_SVG}</span>
                      </button>
                    `
                    : buildOnlineLobbyHtml()
                }
              </div>
            </section>
          </div>
        </div>
      </main>
    `;

    bindLangSwitchers(appEl);

    const setupMuteBtn = document.getElementById('btn-setup-toggle-mute');
    if (setupMuteBtn) {
      setupMuteBtn.addEventListener('click', () => SoundFX.toggleMute());
    }
    const setupBgmBtn = document.getElementById('btn-setup-toggle-bgm');
    if (setupBgmBtn) {
      setupBgmBtn.addEventListener('click', () => SoundFX.toggleBgmMute());
    }
    const setupAmbBtn = document.getElementById('btn-setup-toggle-amb');
    if (setupAmbBtn) {
      setupAmbBtn.addEventListener('click', () => SoundFX.toggleAmbienceMute());
    }

    const setupManualBtn = document.getElementById('btn-setup-open-manual');
    if (setupManualBtn) {
      setupManualBtn.addEventListener('click', () => openGameManual());
    }

    const modeLocalBtn = document.getElementById('btn-mode-local');
    if (modeLocalBtn) {
      modeLocalBtn.addEventListener('click', () => {
        SoundFX.playSoftClick();
        stopQuickMatchTimer();
        setupState.mode = 'local';
        renderSetup();
      });
    }
    const modeOnlineBtn = document.getElementById('btn-mode-online');
    if (modeOnlineBtn) {
      modeOnlineBtn.addEventListener('click', () => {
        SoundFX.playSoftClick();
        setupState.mode = 'online';
        renderSetup();
        if (typeof NetClient !== 'undefined' && NetClient.hasConfiguredEndpoint() && !NetClient.getRoomCode()) {
          NetClient.connectLobby(typeof I18N !== 'undefined' ? I18N.getLocale() : 'zh-Hant').catch(() => {});
        }
      });
    }

    const openRolesCodex = () => {
      SoundFX.playSoftClick();
      uiState.codexCategory = 'roles';
      renderCodexOverlay();
    };
    const codexChipBtn = document.getElementById('btn-setup-open-codex');
    if (codexChipBtn) {
      codexChipBtn.addEventListener('click', (e) => {
        e.stopPropagation();
        openRolesCodex();
      });
    }
    const artworkEl = document.getElementById('btn-artwork-codex');
    if (artworkEl) {
      artworkEl.addEventListener('click', openRolesCodex);
    }

    document.getElementById('btn-back-title').addEventListener('click', () => {
      SoundFX.playSoftClick();
      stopQuickMatchTimer();
      uiState.codexCategory = null;
      closeGameManual();
      const el = document.getElementById('setup-screen');
      if (el) el.classList.add('screen-leave');
      setTimeout(() => renderTitle(), 350);
    });

    if (setupState.mode === 'local') {
      stopQuickMatchTimer();
      appEl.querySelectorAll('[data-set-count]').forEach((btn) => {
        btn.addEventListener('click', () => {
          SoundFX.playSoftClick();
          setupState.playerCount = Number(btn.dataset.setCount);
          if (setupState.captainIndex >= setupState.playerCount) setupState.captainIndex = 0;
          if (setupState.playerCount === 1) setupState.isAI[0] = false;
          renderSetup();
        });
      });

      appEl.querySelectorAll('[data-player-name-idx]').forEach((inp) => {
        inp.addEventListener('input', () => {
          setupState.names[Number(inp.dataset.playerNameIdx)] = inp.value;
        });
      });

      appEl.querySelectorAll('[data-set-ai-idx]').forEach((btn) => {
        btn.addEventListener('click', () => {
          SoundFX.playSoftClick();
          const idx = Number(btn.dataset.setAiIdx);
          setupState.isAI[idx] = btn.dataset.setAiVal === '1';
          renderSetup();
        });
      });

      appEl.querySelectorAll('[data-set-cap-idx]').forEach((btn) => {
        btn.addEventListener('click', () => {
          SoundFX.playSoftClick();
          setupState.captainIndex = Number(btn.dataset.setCapIdx);
          renderSetup();
        });
      });

      const startBtn = document.getElementById('btn-start-game');
      if (startBtn) {
        startBtn.addEventListener('click', () => {
          if (typeof NetClient !== 'undefined' && NetClient.getRoomCode()) {
            NetClient.disconnectAndReset({ clearSession: false });
          }
          SoundFX.playLanternIgnite();
          SoundFX.clearAllDucking();
          uiState.codexCategory = null;
          closeGameManual();
          currentScreen = 'game';
          GameEngine.startGame({
            playerCount: setupState.playerCount,
            names: setupState.names.slice(0, setupState.playerCount),
            isAI: setupState.isAI.slice(0, setupState.playerCount),
            captainIndex: setupState.captainIndex,
          });
        });
      }
    } else {
      bindOnlineLobbyEvents();
      syncQuickMatchTimer();
    }

    renderCodexOverlay();
  }

  let quickMatchTickTimer = null;

  function stopQuickMatchTimer() {
    if (quickMatchTickTimer) {
      clearInterval(quickMatchTickTimer);
      quickMatchTickTimer = null;
    }
  }

  function syncQuickMatchTimer() {
    stopQuickMatchTimer();
    if (currentScreen !== 'setup' || setupState.mode !== 'online' || typeof NetClient === 'undefined') return;
    const snap = NetClient.getSnapshot();
    const room = snap && snap.room;
    if (!room || room.started || !room.quickMatch) return;
    const humanCount = (room.seats || []).filter((s) => s.isHumanJoined).length;
    if (humanCount >= room.maxPlayers) return;

    const aiWaitSec = Number(room.aiTakeoverWaitSec) || 30;
    const startedAt = Number(room.waitStartedAt || room.createdAt) || Date.now();
    let wasReady = Math.floor((Date.now() - startedAt) / 1000) >= aiWaitSec;

    quickMatchTickTimer = setInterval(() => {
      if (currentScreen !== 'setup' || setupState.mode !== 'online') {
        stopQuickMatchTimer();
        return;
      }
      const curSnap = NetClient.getSnapshot();
      const curRoom = curSnap && curSnap.room;
      if (!curRoom || curRoom.started || !curRoom.quickMatch) {
        stopQuickMatchTimer();
        return;
      }
      const curHumans = (curRoom.seats || []).filter((s) => s.isHumanJoined).length;
      if (curHumans >= curRoom.maxPlayers) {
        stopQuickMatchTimer();
        return;
      }
      const elapsed = Math.max(0, Math.floor((Date.now() - startedAt) / 1000));
      const isReady = elapsed >= aiWaitSec;
      if (isReady && !wasReady) {
        wasReady = true;
        renderSetup();
        return;
      }
      const left = Math.max(0, aiWaitSec - elapsed);
      const langBadge = t(`net.langBadge.${curRoom.lang || 'zh-Hant'}`);
      const hostSeat = (curRoom.seats || []).find((s) => s.isHost) || (curRoom.seats || [])[0];
      const textEl = document.getElementById('quick-wait-text');
      if (textEl) {
        textEl.textContent = curSnap.isHost
          ? isReady
            ? t('net.quickWaitReady')
            : t('net.quickWaiting', { lang: langBadge, sec: elapsed, left })
          : t('net.quickWaitNonHost', { host: hostSeat ? hostSeat.name : 'Host', sec: elapsed });
      }
      const barEl = document.getElementById('quick-wait-bar-fill');
      if (barEl) {
        barEl.style.width = `${Math.min(100, Math.round((elapsed / aiWaitSec) * 100))}%`;
      }
    }, 1000);
  }

  function buildOnlineWsFooterHtml(snap, status, statusLabel) {
    const endpointVal =
      setupState.wsEndpointInput !== ''
        ? setupState.wsEndpointInput
        : snap && snap.wsUrl
        ? snap.wsUrl
        : '';
    return `
      <div class="online-ws-footer ${snap && snap.needsServerUrl ? 'is-attention' : ''}">
        <div class="online-ws-status">
          <span class="net-dot status-${status}"></span>
          <span>${esc(statusLabel)}</span>
          ${
            setupState.wsSavedNotice
              ? `<span class="online-ws-saved-tag">${esc(t('net.wsSavedToast'))}</span>`
              : ''
          }
        </div>
        <div class="online-ws-endpoint">
          <label for="inp-ws-url">${esc(t('net.wsLabel'))}</label>
          <input
            type="text"
            id="inp-ws-url"
            class="online-ws-input"
            value="${esc(endpointVal)}"
            placeholder="${esc(t('net.wsPlaceholder'))}"
            autocomplete="off"
            spellcheck="false"
          />
          <button type="button" class="btn-gold btn-xxs" id="btn-save-ws-url">${esc(t('net.wsSave'))}</button>
        </div>
      </div>
    `;
  }

  function buildOnlineLobbyHtml() {
    const snap = typeof NetClient !== 'undefined' ? NetClient.getSnapshot() : null;
    const status = snap ? snap.status : 'disconnected';
    const needsUrl = Boolean(snap && snap.needsServerUrl);
    const statusLabel =
      status === 'connected'
        ? t('net.statusConnected')
        : status === 'connecting'
        ? t('net.statusConnecting')
        : status === 'reconnecting'
        ? t('net.statusReconnecting')
        : status === 'unconfigured' || needsUrl
        ? t('net.statusUnconfigured')
        : t('net.statusOffline');

    const errHtml =
      snap && snap.lastError && !(needsUrl && snap.lastError === 'WS_URL_REQUIRED')
        ? `<div class="online-error-banner">⚠️ ${esc(t(`net.err.${snap.lastError}`, {}, snap.lastError))}</div>`
        : '';

    const unconfiguredBannerHtml = needsUrl
      ? `
        <div class="online-unconfigured-card" id="online-unconfigured-notice">
          <div class="online-unconfigured-head">🕯️ ${esc(t('net.unconfiguredTitle'))}</div>
          <p class="online-unconfigured-desc">${esc(t('net.unconfiguredDesc'))}</p>
          <div class="online-unconfigured-actions">
            <button type="button" class="btn-sm btn-ghost" id="btn-switch-local-fallback">${esc(t('net.switchLocalBtn'))}</button>
          </div>
        </div>
      `
      : '';

    // 狀態 A：已進入 6 碼房間（私人房／公開房／快速配對等待中）
    if (snap && snap.room && snap.roomCode) {
      const room = snap.room;
      const isHost = snap.isHost;
      const hostSeat = room.seats.find((s) => s.isHost) || room.seats[0];
      const humanCount = room.seats.filter((s) => s.isHumanJoined).length;
      const isRoomFull = humanCount >= room.maxPlayers;
      const roomLangBadge = t(`net.langBadge.${room.lang || 'zh-Hant'}`);
      const roomTypeLabel = room.quickMatch
        ? t('net.roomTypeQuick')
        : room.isPublic
        ? t('net.roomTypePublic')
        : t('net.roomTypePrivate');
      const aiWaitSec = Number(room.aiTakeoverWaitSec) || 30;
      const elapsedSec = Math.max(0, Math.floor((Date.now() - (room.waitStartedAt || room.createdAt || Date.now())) / 1000));
      const leftSec = Math.max(0, aiWaitSec - elapsedSec);
      const aiFillUnlocked = !room.quickMatch || isRoomFull || elapsedSec >= aiWaitSec;

      const seatsHtml = room.seats
        .map((s) => {
          const isMe = s.seatId === snap.seatId;
          const badgeHtml = !s.isHumanJoined
            ? `<span class="online-seat-pill is-ai">${esc(t('net.aiSlotTag'))}</span>`
            : s.connected
            ? `<span class="online-seat-pill is-on">${esc(t('net.connectedTag'))}</span>`
            : `<span class="online-seat-pill is-off">${esc(t('net.offlineTag'))}</span>`;
          return `
            <div class="online-seat-row ${isMe ? 'is-me' : ''}">
              <span class="seat-dot" style="background:${PLAYER_COLORS[s.seatIndex] || '#c59b5f'};"></span>
              <span class="online-seat-name">
                ${esc(s.name)}
                ${s.isHost ? `<small class="seat-meta-tag gold">${esc(t('net.hostTag'))}</small>` : ''}
                ${isMe ? `<small class="seat-meta-tag">${esc(t('net.youTag'))}</small>` : ''}
              </span>
              ${badgeHtml}
              <button
                type="button"
                class="role-pill-v2 ${s.isCaptain ? 'is-captain' : ''}"
                data-online-cap="${s.seatIndex}"
                ${isHost ? '' : 'disabled'}
                title="${esc(t('setup.captainTip'))}"
              >${s.isCaptain ? `👑 ${esc(t('rail.roleCaptain'))}` : esc(t('rail.roleInvestigator'))}</button>
            </div>
          `;
        })
        .join('');

      const quickWaitPanelHtml =
        room.quickMatch && !isRoomFull
          ? `
            <div class="quick-wait-banner ${elapsedSec >= aiWaitSec ? 'is-ready' : ''}">
              <div class="quick-wait-text" id="quick-wait-text">
                ${esc(
                  isHost
                    ? elapsedSec >= aiWaitSec
                      ? t('net.quickWaitReady')
                      : t('net.quickWaiting', { lang: roomLangBadge, sec: elapsedSec, left: leftSec })
                    : t('net.quickWaitNonHost', { host: hostSeat ? hostSeat.name : 'Host', sec: elapsedSec })
                )}
              </div>
              <div class="quick-wait-bar" aria-hidden="true">
                <div class="quick-wait-bar-fill" id="quick-wait-bar-fill" style="width:${Math.min(100, Math.round((elapsedSec / aiWaitSec) * 100))}%;"></div>
              </div>
            </div>
          `
          : '';

      const startBtnLabel =
        room.quickMatch && !isRoomFull ? t('net.startAiFillBtn') : t('net.startMatchBtn');

      return `
        <div class="online-lobby-box">
          ${errHtml}
          <div class="room-code-plaque">
            <div class="room-code-left">
              <div class="room-plaque-tags">
                <span class="room-type-chip ${room.quickMatch ? 'is-quick' : room.isPublic ? 'is-public' : 'is-private'}">${esc(roomTypeLabel)}</span>
                <span class="room-lang-chip">${esc(roomLangBadge)}</span>
                <span class="room-occ-chip">${humanCount}/${room.maxPlayers}</span>
              </div>
              <strong class="room-code-value" id="online-room-code-val">${esc(room.roomCode)}</strong>
            </div>
            <div class="room-code-actions">
              <button type="button" class="btn-sm btn-gold" id="btn-copy-room-code">${esc(setupState.copiedMsg === 'code' ? t('net.copied') : t('net.copyCode'))}</button>
              <button type="button" class="btn-sm btn-ghost" id="btn-copy-room-link">${esc(setupState.copiedMsg === 'link' ? t('net.copied') : t('net.copyLink'))}</button>
              <button type="button" class="btn-sm btn-crimson" id="btn-leave-online-room">${esc(room.quickMatch ? t('net.cancelMatchBtn') : t('net.leaveRoom'))}</button>
            </div>
          </div>

          ${quickWaitPanelHtml}

          ${
            isHost && !room.quickMatch
              ? `<div class="setup-group-block">
                  <div class="setup-v2-label">${esc(t('setup.stepCount'))}</div>
                  <div class="count-picker-v2 count-3">
                    ${[2, 3, 4]
                      .map(
                        (num) => `
                      <button type="button" class="count-btn-v2 ${room.maxPlayers === num ? 'active' : ''}" data-online-count="${num}">
                        ${esc(t('setup.countUnit', { n: num }))}
                      </button>
                    `
                      )
                      .join('')}
                  </div>
                </div>`
              : ''
          }

          <div class="online-seats-list">${seatsHtml}</div>

          ${
            isHost && aiFillUnlocked
              ? `<button type="button" class="btn-lantern-cta" id="btn-online-start-match">
                  <span class="cta-lantern" aria-hidden="true">${MINI_LANTERN_SVG}</span>
                  <span class="cta-text">${esc(startBtnLabel)}</span>
                  <span class="cta-lantern" aria-hidden="true">${MINI_LANTERN_SVG}</span>
                </button>`
              : !isHost
              ? `<div class="setup-summary-plaque online-wait-box">
                  ⏳ ${esc(t('net.waitHostHint', { host: hostSeat ? hostSeat.name : 'Host' }))}
                </div>`
              : ''
          }
        </div>
      `;
    }

    // 狀態 B：尚未入房 — 三種連線模式子分頁（私人開房 / 公開房間 / 快速配對）
    const saved = snap ? snap.savedSession : null;
    const publicRooms = snap && Array.isArray(snap.publicRooms) ? snap.publicRooms : [];
    const activeSub = setupState.onlineSubTab || 'private';
    const currentLang = typeof I18N !== 'undefined' ? I18N.getLocale() : 'zh-Hant';
    const currentLangBadge = t(`net.langBadge.${currentLang}`);
    const actionDisabledAttr = status === 'connecting' || needsUrl ? 'disabled' : '';

    let subBodyHtml = '';
    if (activeSub === 'private') {
      subBodyHtml = `
        <div class="online-form-card">
          <div class="setup-v2-label">${esc(t('net.yourName'))}</div>
          <input
            type="text"
            class="online-input"
            id="inp-online-name"
            maxlength="20"
            value="${esc(setupState.onlineName)}"
            placeholder="${esc(t('net.yourName'))}"
            autocomplete="off"
          />

          <div class="online-create-row">
            <div class="count-picker-v2 count-3">
              ${[2, 3, 4]
                .map(
                  (num) => `
                <button type="button" class="count-btn-v2 ${setupState.onlineMaxPlayers === num ? 'active' : ''}" data-online-create-count="${num}">
                  ${esc(t('setup.countUnit', { n: num }))}
                </button>
              `
                )
                .join('')}
            </div>
            <button type="button" class="btn-gold online-create-btn" id="btn-create-room" ${actionDisabledAttr}>
              🔒 ${esc(t('net.createPrivateBtn'))}
            </button>
          </div>
        </div>

        <div class="online-form-card">
          <div class="setup-v2-label">${esc(t('net.joinCodeLabel'))}</div>
          <div class="online-join-row">
            <input
              type="text"
              class="online-code-input"
              id="inp-join-code"
              maxlength="6"
              value="${esc(setupState.joinCodeInput)}"
              placeholder="${esc(t('net.joinPlaceholder'))}"
              autocomplete="off"
              spellcheck="false"
            />
            <button type="button" class="btn-gold" id="btn-join-room" ${actionDisabledAttr}>
              ${esc(t('net.joinBtn'))}
            </button>
          </div>
        </div>
      `;
    } else if (activeSub === 'public') {
      const listHtml =
        snap && snap.publicRoomsLoading
          ? `<div class="public-rooms-empty">${esc(t('net.publicLoading'))}</div>`
          : publicRooms.length === 0
          ? `<div class="public-rooms-empty">${esc(t('net.publicEmpty'))}</div>`
          : publicRooms
              .map((r) => {
                const lBadge = t(`net.langBadge.${r.lang || 'zh-Hant'}`);
                return `
                  <div class="public-room-row">
                    <div class="public-room-main">
                      <span class="public-room-code">${esc(r.roomCode)}</span>
                      <span class="room-lang-chip">${esc(lBadge)}</span>
                      <span class="public-room-host">${esc(t('net.publicHostBy', { host: r.hostName }))}</span>
                    </div>
                    <div class="public-room-right">
                      <span class="public-room-occ">${r.humanCount}/${r.maxPlayers}</span>
                      <button
                        type="button"
                        class="btn-sm btn-gold"
                        data-join-public-code="${esc(r.roomCode)}"
                        ${actionDisabledAttr}
                      >${esc(t('net.publicJoinBtn'))}</button>
                    </div>
                  </div>
                `;
              })
              .join('');

      subBodyHtml = `
        <div class="online-form-card public-lobby-card">
          <div class="public-lobby-head">
            <span class="setup-v2-label">${esc(t('net.publicTitle'))}</span>
            <div class="public-lobby-head-btns">
              <button type="button" class="btn-ghost btn-xxs" id="btn-refresh-public-rooms" ${actionDisabledAttr}>↻ ${esc(t('net.publicRefresh'))}</button>
              <button type="button" class="btn-gold btn-xxs" id="btn-create-public-room" ${actionDisabledAttr}>+ ${esc(t('net.createPublicBtn'))}</button>
            </div>
          </div>
          <div class="public-rooms-list" id="public-rooms-list">${listHtml}</div>
        </div>
      `;
    } else {
      // 快速配對（Quick Match）
      subBodyHtml = `
        <div class="online-form-card quick-match-card">
          <div class="setup-v2-label">${esc(t('net.yourName'))}</div>
          <input
            type="text"
            class="online-input"
            id="inp-online-name"
            maxlength="20"
            value="${esc(setupState.onlineName)}"
            placeholder="${esc(t('net.yourName'))}"
            autocomplete="off"
          />

          <div class="setup-v2-label">${esc(t('setup.stepCount'))}</div>
          <div class="count-picker-v2 count-3">
            ${[2, 3, 4]
              .map(
                (num) => `
              <button type="button" class="count-btn-v2 ${setupState.onlineMaxPlayers === num ? 'active' : ''}" data-online-create-count="${num}">
                ${esc(t('setup.countUnit', { n: num }))}
              </button>
            `
              )
              .join('')}
          </div>

          <p class="quick-match-desc">
            <span class="room-lang-chip">${esc(currentLangBadge)}</span>
            <span>${esc(t('net.quickDesc', { lang: currentLangBadge }))}</span>
          </p>

          <button type="button" class="btn-lantern-cta quick-match-cta" id="btn-quick-match" ${actionDisabledAttr}>
            <span class="cta-lantern" aria-hidden="true">${MINI_LANTERN_SVG}</span>
            <span class="cta-text">⚡ ${esc(t('net.quickBtn'))}</span>
            <span class="cta-lantern" aria-hidden="true">${MINI_LANTERN_SVG}</span>
          </button>
        </div>
      `;
    }

    return `
      <div class="online-lobby-box">
        ${unconfiguredBannerHtml}
        ${errHtml}

        ${
          saved && !needsUrl
            ? `<div class="online-reconnect-banner">
                <span>🔄 ${esc(t('net.reconnectBanner', { code: saved.roomCode, seat: saved.seatId }))}</span>
                <div class="online-reconnect-btns">
                  <button type="button" class="btn-sm btn-gold" id="btn-online-reconnect">${esc(t('net.reconnectBtn'))}</button>
                  <button type="button" class="btn-sm btn-ghost" id="btn-online-clear-sess">${esc(t('net.dismissSession'))}</button>
                </div>
              </div>`
            : ''
        }

        <div class="online-subtabs" role="tablist">
          <button
            type="button"
            role="tab"
            aria-selected="${activeSub === 'private' ? 'true' : 'false'}"
            class="online-subtab ${activeSub === 'private' ? 'is-active' : ''}"
            data-online-sub="private"
          >🔒 ${esc(t('net.subPrivate'))}</button>
          <button
            type="button"
            role="tab"
            aria-selected="${activeSub === 'public' ? 'true' : 'false'}"
            class="online-subtab ${activeSub === 'public' ? 'is-active' : ''}"
            data-online-sub="public"
          >🌐 ${esc(t('net.subPublic'))} <span class="online-sub-count" id="online-public-tab-count">${publicRooms.length}</span></button>
          <button
            type="button"
            role="tab"
            aria-selected="${activeSub === 'quick' ? 'true' : 'false'}"
            class="online-subtab ${activeSub === 'quick' ? 'is-active' : ''}"
            data-online-sub="quick"
          >⚡ ${esc(t('net.subQuick'))}</button>
        </div>

        ${subBodyHtml}

        ${buildOnlineWsFooterHtml(snap, status, statusLabel)}
      </div>
    `;
  }

  function bindOnlineLobbyEvents() {
    if (typeof NetClient === 'undefined') return;

    const switchLocalBtn = document.getElementById('btn-switch-local-fallback');
    if (switchLocalBtn) {
      switchLocalBtn.addEventListener('click', () => {
        SoundFX.playSoftClick();
        stopQuickMatchTimer();
        setupState.mode = 'local';
        renderSetup();
      });
    }

    appEl.querySelectorAll('[data-online-sub]').forEach((btn) => {
      btn.addEventListener('click', () => {
        SoundFX.playSoftClick();
        setupState.onlineSubTab = btn.dataset.onlineSub;
        renderSetup();
        if (setupState.onlineSubTab === 'public' && NetClient.hasConfiguredEndpoint()) {
          NetClient.refreshPublicRooms(typeof I18N !== 'undefined' ? I18N.getLocale() : 'zh-Hant').catch(() => {});
        }
      });
    });

    const nameInp = document.getElementById('inp-online-name');
    if (nameInp) {
      nameInp.addEventListener('input', () => {
        setupState.onlineName = nameInp.value;
      });
    }

    const joinInp = document.getElementById('inp-join-code');
    if (joinInp) {
      joinInp.addEventListener('input', () => {
        const clean = joinInp.value.toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 6);
        joinInp.value = clean;
        setupState.joinCodeInput = clean;
      });
    }

    const wsInp = document.getElementById('inp-ws-url');
    if (wsInp) {
      wsInp.addEventListener('input', () => {
        setupState.wsEndpointInput = wsInp.value;
      });
    }

    const saveWsBtn = document.getElementById('btn-save-ws-url');
    if (saveWsBtn) {
      saveWsBtn.addEventListener('click', () => {
        SoundFX.playSoftClick();
        const res = NetClient.setCustomWsUrl(setupState.wsEndpointInput);
        if (res && res.ok && !res.cleared) {
          setupState.wsEndpointInput = res.wsUrl || setupState.wsEndpointInput;
          setupState.wsSavedNotice = true;
          NetClient.connectLobby(typeof I18N !== 'undefined' ? I18N.getLocale() : 'zh-Hant').catch(() => {});
          setTimeout(() => {
            setupState.wsSavedNotice = false;
            if (currentScreen === 'setup') renderSetup();
          }, 2200);
        }
        renderSetup();
      });
    }

    appEl.querySelectorAll('[data-online-create-count]').forEach((btn) => {
      btn.addEventListener('click', () => {
        SoundFX.playSoftClick();
        setupState.onlineMaxPlayers = Number(btn.dataset.onlineCreateCount);
        renderSetup();
      });
    });

    const createBtn = document.getElementById('btn-create-room');
    if (createBtn) {
      createBtn.addEventListener('click', () => {
        SoundFX.playSoftClick();
        NetClient.createRoom({
          playerName: setupState.onlineName,
          maxPlayers: setupState.onlineMaxPlayers,
          isPublic: false,
          lang: typeof I18N !== 'undefined' ? I18N.getLocale() : 'zh-Hant',
        }).catch(() => {});
      });
    }

    const createPublicBtn = document.getElementById('btn-create-public-room');
    if (createPublicBtn) {
      createPublicBtn.addEventListener('click', () => {
        SoundFX.playSoftClick();
        NetClient.createRoom({
          playerName: setupState.onlineName,
          maxPlayers: setupState.onlineMaxPlayers,
          isPublic: true,
          lang: typeof I18N !== 'undefined' ? I18N.getLocale() : 'zh-Hant',
        }).catch(() => {});
      });
    }

    const refreshPubBtn = document.getElementById('btn-refresh-public-rooms');
    if (refreshPubBtn) {
      refreshPubBtn.addEventListener('click', () => {
        SoundFX.playSoftClick();
        NetClient.refreshPublicRooms(typeof I18N !== 'undefined' ? I18N.getLocale() : 'zh-Hant').catch(() => {});
      });
    }

    appEl.querySelectorAll('[data-join-public-code]').forEach((btn) => {
      btn.addEventListener('click', () => {
        SoundFX.playSoftClick();
        NetClient.joinRoom({
          roomCode: btn.dataset.joinPublicCode,
          playerName: setupState.onlineName,
        }).catch(() => {});
      });
    });

    const quickMatchBtn = document.getElementById('btn-quick-match');
    if (quickMatchBtn) {
      quickMatchBtn.addEventListener('click', () => {
        SoundFX.playSoftClick();
        NetClient.quickMatch({
          playerName: setupState.onlineName,
          lang: typeof I18N !== 'undefined' ? I18N.getLocale() : 'zh-Hant',
          maxPlayers: setupState.onlineMaxPlayers,
        }).catch(() => {});
      });
    }

    const joinBtn = document.getElementById('btn-join-room');
    if (joinBtn) {
      joinBtn.addEventListener('click', () => {
        SoundFX.playSoftClick();
        NetClient.joinRoom({
          roomCode: setupState.joinCodeInput,
          playerName: setupState.onlineName,
        }).catch(() => {});
      });
    }

    const reconnBtn = document.getElementById('btn-online-reconnect');
    if (reconnBtn) {
      reconnBtn.addEventListener('click', () => {
        SoundFX.playSoftClick();
        NetClient.reconnectSavedSession().catch(() => {});
      });
    }

    const clearSessBtn = document.getElementById('btn-online-clear-sess');
    if (clearSessBtn) {
      clearSessBtn.addEventListener('click', () => {
        SoundFX.playSoftClick();
        NetClient.clearSavedSession();
        renderSetup();
      });
    }

    const copyCodeBtn = document.getElementById('btn-copy-room-code');
    if (copyCodeBtn) {
      copyCodeBtn.addEventListener('click', () => {
        const code = NetClient.getRoomCode();
        if (code && navigator.clipboard) navigator.clipboard.writeText(code).catch(() => {});
        setupState.copiedMsg = 'code';
        renderSetup();
        setTimeout(() => {
          setupState.copiedMsg = '';
          if (currentScreen === 'setup') renderSetup();
        }, 1600);
      });
    }

    const copyLinkBtn = document.getElementById('btn-copy-room-link');
    if (copyLinkBtn) {
      copyLinkBtn.addEventListener('click', () => {
        const code = NetClient.getRoomCode();
        if (code) {
          const shareUrl = NetClient.buildInviteLink(code);
          if (shareUrl && navigator.clipboard) navigator.clipboard.writeText(shareUrl).catch(() => {});
        }
        setupState.copiedMsg = 'link';
        renderSetup();
        setTimeout(() => {
          setupState.copiedMsg = '';
          if (currentScreen === 'setup') renderSetup();
        }, 1600);
      });
    }

    const leaveBtn = document.getElementById('btn-leave-online-room');
    if (leaveBtn) {
      leaveBtn.addEventListener('click', () => {
        SoundFX.playSoftClick();
        stopQuickMatchTimer();
        NetClient.leaveRoom();
        renderSetup();
      });
    }

    appEl.querySelectorAll('[data-online-count]').forEach((btn) => {
      btn.addEventListener('click', () => {
        SoundFX.playSoftClick();
        NetClient.configureRoom({ maxPlayers: Number(btn.dataset.onlineCount) });
      });
    });

    appEl.querySelectorAll('[data-online-cap]').forEach((btn) => {
      btn.addEventListener('click', () => {
        SoundFX.playSoftClick();
        NetClient.configureRoom({ captainIndex: Number(btn.dataset.onlineCap) });
      });
    });

    const startOnlineBtn = document.getElementById('btn-online-start-match');
    if (startOnlineBtn) {
      startOnlineBtn.addEventListener('click', () => {
        SoundFX.playLanternIgnite();
        SoundFX.clearAllDucking();
        stopQuickMatchTimer();
        uiState.codexCategory = null;
        closeGameManual();
        NetClient.startMatch();
      });
    }
  }

  // 棋子平滑移動位置紀錄、骰盅動畫與演出狀態
  let prevPawnCoords = {};
  let trayRollInterval = null;
  let trayRollTimeout = null;
  let isTrayRolling = false;
  let showDiscardHistoryModal = false;
  let lastAnnouncedTurnKey = '';
  let lastPlayedModalSoundKey = '';
  let lastFlippedStageKey = '';
  let endingFlipViewedKey = '';
  let stageFlipTimer = null;
  let shouldFlashBoardThisRender = false;
  let rollFeedback = null; // { kind: 'pass' | 'jackpot' | 'fail' | 'rolling', locationId, until }
  let rollFeedbackClearTimer = null;

  function clearStageFlipTimer() {
    if (stageFlipTimer) {
      clearTimeout(stageFlipTimer);
      stageFlipTimer = null;
    }
  }

  // 持久浮動層（不隨 #app 重繪中斷淡出動畫）
  const turnBannerRoot = document.createElement('div');
  turnBannerRoot.id = 'turn-banner-root';
  document.body.appendChild(turnBannerRoot);

  const actionToastRoot = document.createElement('div');
  actionToastRoot.id = 'action-toast-root';
  actionToastRoot.className = 'action-toast-stack';
  document.body.appendChild(actionToastRoot);

  // 非遮擋式 AI 擲骰／臨場支援浮動提示層（不覆蓋中央版圖）
  const aiSupportRoot = document.createElement('div');
  aiSupportRoot.id = 'ai-support-root';
  document.body.appendChild(aiSupportRoot);

  // 獨立非阻塞特效層（pointer-events 永遠為 none，絕不會造成黑屏或卡死點擊）
  const fxRoot = document.createElement('div');
  fxRoot.id = 'fx-root';
  fxRoot.className = 'fx-nonblocking-layer';
  document.body.appendChild(fxRoot);

  // 獨立「遊戲說明書」抽屜層（與故事翻牌、線索索取、弱點牌展示完全分離，關閉必定清空遮罩）
  const manualRoot = document.createElement('div');
  manualRoot.id = 'manual-root';
  document.body.appendChild(manualRoot);

  // 獨立「弱點牌抽牌者確認層」（僅抽牌者本人顯示「確認」按鈕，與故事翻牌／線索索取分離）
  const weaknessRevealRoot = document.createElement('div');
  weaknessRevealRoot.id = 'weakness-root';
  document.body.appendChild(weaknessRevealRoot);

  // 獨立「非抽牌者弱點展示通知層」（嚴格 pointer-events: none、無確認鍵、3.8~4.3 秒自動回收）
  const weaknessObserverRoot = document.createElement('div');
  weaknessObserverRoot.id = 'weakness-observer-root';
  weaknessObserverRoot.className = 'weakness-observer-stack';
  document.body.appendChild(weaknessObserverRoot);

  const weaknessRevealState = {
    activeId: null,
    observerTimers: new Set(),
  };

  function isLocalDrawerForWeakness(reveal) {
    if (!reveal) return false;
    // AI 隊友永遠不彈出任何阻塞確認視窗
    if (reveal.drawerIsAI) return false;
    // 若處於雙開／遠端房間同步模式（有指定本端座位 ID），僅抽牌者本人端顯示確認鍵
    if (typeof window.__CURSED_BREAD_VIEWER_ID__ === 'string' && window.__CURSED_BREAD_VIEWER_ID__) {
      return reveal.drawerId === window.__CURSED_BREAD_VIEWER_ID__;
    }
    return true;
  }

  function clearWeaknessUI(opts = {}) {
    weaknessRevealState.activeId = null;
    weaknessRevealRoot.innerHTML = '';
    SoundFX.setDucking('weakness', false);
    if (opts.clearObservers) {
      weaknessRevealState.observerTimers.forEach((t) => clearTimeout(t));
      weaknessRevealState.observerTimers.clear();
      weaknessObserverRoot.innerHTML = '';
    }
  }

  // 非抽牌者（其他玩家／AI 抽牌同步）專用：非阻斷式弱點牌預覽通知，嚴禁顯示確認鍵，自動逾時回收
  function showWeaknessObserverNotice(payload) {
    if (!payload) return;
    if (!GameAI.isFastForwarding()) {
      SoundFX.playWeaknessObserver();
    }

    const def = payload.cardId && CARD_DEFS[payload.cardId] ? CARD_DEFS[payload.cardId] : null;
    const cardName = def ? def.name : payload.cardName;
    const cardSummary = def ? def.summary : payload.summary;
    const srcText = typeof I18N !== 'undefined' ? I18N.translatePhrase(payload.source || '抽牌') : payload.source || '抽牌';

    const cardEl = document.createElement('div');
    cardEl.className = 'weakness-observer-card';
    cardEl.setAttribute('role', 'status');
    cardEl.setAttribute('aria-live', 'polite');
    cardEl.dataset.weaknessObserverId = String(payload.id || '');
    cardEl.innerHTML = `
      <div class="card-frame weakness-obs-thumb">
        ${cardImgHtml(payload.cardImage, cardName)}
      </div>
      <div class="weakness-obs-body">
        <div class="weakness-obs-top">
          <span class="weakness-obs-kicker">${esc(t('weak.obsKicker'))}</span>
          <span class="weakness-obs-src">${esc(srcText)}</span>
        </div>
        <div class="weakness-obs-title">
          ${payload.drawerIsAI ? '🤖 ' : ''}${t('weak.obsDrew', { name: esc(payload.drawerName), card: esc(cardName) })}
        </div>
        <div class="weakness-obs-desc">
          ${payload.shielded ? esc(t('weak.obsShielded')) : esc(cardSummary || t('weak.obsDefault'))}
        </div>
      </div>
      <div class="weakness-obs-progress" aria-hidden="true"></div>
    `;

    weaknessObserverRoot.appendChild(cardEl);
    while (weaknessObserverRoot.children.length > 3) {
      weaknessObserverRoot.firstElementChild.remove();
    }

    const fadeTimer = setTimeout(() => {
      weaknessRevealState.observerTimers.delete(fadeTimer);
      cardEl.classList.add('is-leaving');
    }, 3800);
    const removeTimer = setTimeout(() => {
      weaknessRevealState.observerTimers.delete(removeTimer);
      if (cardEl.parentNode) cardEl.remove();
    }, 4350);

    weaknessRevealState.observerTimers.add(fadeTimer);
    weaknessRevealState.observerTimers.add(removeTimer);
  }

  // 同步獨立 weaknessReveal 狀態至 #weakness-root（僅抽牌者本人顯示置中聚焦卡面與「確認」按鈕）
  function syncWeaknessRevealUI(state) {
    if (!state || state.phase !== 'playing' || !state.weaknessReveal) {
      clearWeaknessUI();
      return;
    }

    if (state.pendingModals.length > 0) {
      weaknessRevealState.activeId = null;
      weaknessRevealRoot.innerHTML = '';
      SoundFX.setDucking('weakness', false);
      return;
    }

    const reveal = state.weaknessReveal;

    if (!isLocalDrawerForWeakness(reveal)) {
      weaknessRevealState.activeId = null;
      weaknessRevealRoot.innerHTML = '';
      SoundFX.setDucking('weakness', false);
      return;
    }

    SoundFX.setDucking('weakness', true);

    const activeLocale = typeof I18N !== 'undefined' ? I18N.getLocale() : 'zh-Hant';
    if (
      weaknessRevealState.activeId === reveal.id &&
      weaknessRevealState.activeLocale === activeLocale &&
      weaknessRevealRoot.innerHTML !== ''
    ) {
      return;
    }
    weaknessRevealState.activeId = reveal.id;
    weaknessRevealState.activeLocale = activeLocale;

    const def = CARD_DEFS[reveal.card.cardId];
    const drawer = GameEngine.getPlayer(reveal.drawerId);
    const srcText = typeof I18N !== 'undefined' ? I18N.translatePhrase(reveal.source || '抽牌') : reveal.source || '抽牌';
    const shielded = Boolean(
      drawer && drawer.weaknessShield && ['weak_burn', 'weak_vision', 'weak_lockdown'].includes(reveal.card.cardId)
    );
    const soundKey = `weak-${reveal.id}`;
    if (lastPlayedModalSoundKey !== soundKey) {
      lastPlayedModalSoundKey = soundKey;
      SoundFX.playWeaknessDrawer();
    }

    weaknessRevealRoot.innerHTML = `
      <div class="modal-backdrop ritual-backdrop crimson-ritual weakness-reveal-backdrop" id="weakness-reveal-backdrop">
        <div class="modal-box weakness-modal ritual-modal-enter" role="dialog" aria-modal="true" aria-label="${esc(t('weak.modalBanner'))}">
          <div class="ritual-banner crimson">${esc(t('weak.modalBanner'))}</div>
          <div class="modal-header">
            <h2 class="modal-title crimson">${esc(def.name)}</h2>
            <div class="weakness-meta-chips">
              <span class="stat-chip danger">${esc(t('weak.drawer', { name: drawer.name }))}</span>
              <span class="stat-chip">${esc(t('weak.source', { source: srcText }))}</span>
            </div>
          </div>
          <div class="modal-card-showcase" style="grid-template-columns:210px 1fr;">
            <div class="card-frame weakness-card-glow" data-zoom-src="${esc(def.image)}" data-zoom-title="${esc(def.name)}" id="weak-modal-img" title="${esc(def.name)}">
              ${cardImgHtml(def.image, def.name)}
            </div>
            <div style="display:flex;flex-direction:column;gap:10px;">
              <div style="font-size:14.5px;line-height:1.68;color:#f7dce0;font-weight:500;">
                ${esc(def.summary)}
              </div>
              <div style="font-size:12px;color:var(--parchment-dim);">
                ${esc(t('weak.ruleNote'))}
              </div>
              ${
                shielded
                  ? `<div class="setup-meta-note" style="border-left-color:var(--sage);color:#cce0d1;">
                      ${esc(t('weak.shieldNote', { name: drawer.name }))}
                    </div>`
                  : ''
              }
            </div>
          </div>
          <div class="modal-footer">
            <button type="button" class="btn-crimson" id="btn-confirm-weakness" style="padding:10px 28px;font-size:14.5px;">${esc(t('weak.confirm'))}</button>
          </div>
        </div>
      </div>
    `;

    const imgEl = document.getElementById('weak-modal-img');
    if (imgEl) imgEl.addEventListener('click', () => openLightbox(def.image, def.name));

    const confirmBtn = document.getElementById('btn-confirm-weakness');
    if (confirmBtn) {
      confirmBtn.addEventListener('click', () => {
        SoundFX.playSoftClick();
        clearWeaknessUI();
        GameEngine.confirmWeaknessReveal();
      });
    }
  }

  // 播放發光金色放大鏡線索從隊友板塊／地點飛向左上角團隊線索進度條
  function spawnFlyingClueOrb(fromPlayerId, amount = 1, delayMs = 0) {
    const launch = () => {
      const state = GameEngine.getState();
      const donor = state ? GameEngine.getPlayer(fromPlayerId) : null;

      // 定位起點：優先從左側該隊友卡片飛出，次選其所在地點卡，保底為畫面中央
      const sourceEl =
        document.querySelector(`[data-rail-player="${fromPlayerId}"]`) ||
        (donor && document.querySelector(`[data-loc-click="${donor.location}"]`));
      const targetEl =
        document.querySelector('.stage-plaque .clue-seg-track') ||
        document.querySelector('.stage-plaque');

      const startRect = sourceEl
        ? sourceEl.getBoundingClientRect()
        : { left: window.innerWidth * 0.45, top: window.innerHeight * 0.48, width: 40, height: 40 };
      const endRect = targetEl
        ? targetEl.getBoundingClientRect()
        : { left: 160, top: 38, width: 120, height: 14 };

      const sx = startRect.left + startRect.width * 0.5;
      const sy = startRect.top + startRect.height * 0.5;
      const ex = endRect.left + endRect.width * 0.55;
      const ey = endRect.top + endRect.height * 0.5;
      // 柔和弧線控制點（略微偏中上）
      const cx = (sx + ex) * 0.5 + (sx < ex ? 45 : -60);
      const cy = Math.min(sy, ey) - 68;

      const orb = document.createElement('div');
      orb.className = 'flying-clue-orb';
      orb.innerHTML = `
        <span class="flying-clue-halo"></span>
        <span class="flying-clue-core">${SVG_ICONS.clue}</span>
        ${amount > 1 ? `<span class="flying-clue-amt">+${amount}</span>` : ''}
      `;
      orb.style.transform = `translate3d(${sx}px, ${sy}px, 0) translate(-50%, -50%) scale(0.75)`;
      fxRoot.appendChild(orb);

      SoundFX.playClueFly();

      const duration = 740;
      const t0 = performance.now();
      let lastSpark = 0;
      let cleaned = false;

      const cleanup = () => {
        if (cleaned) return;
        cleaned = true;
        if (orb.parentNode) orb.remove();
        // 抵達時點亮左上團隊線索進度條
        const plaque = document.querySelector('.stage-plaque');
        const track = document.querySelector('.stage-plaque .clue-seg-track');
        if (plaque) {
          plaque.classList.remove('clue-bar-pulse');
          void plaque.offsetWidth;
          plaque.classList.add('clue-bar-pulse');
          setTimeout(() => plaque.classList.remove('clue-bar-pulse'), 900);
        }
        if (track) {
          track.classList.remove('clue-bar-pulse');
          void track.offsetWidth;
          track.classList.add('clue-bar-pulse');
          setTimeout(() => track.classList.remove('clue-bar-pulse'), 900);
        }
      };

      // 保底清理機制，確保分頁切換時也不會殘留節點
      setTimeout(cleanup, duration + 350);

      const step = (now) => {
        if (cleaned) return;
        const p = Math.min(1, (now - t0) / duration);
        // easeInOutCubic
        const e = p < 0.5 ? 4 * p * p * p : 1 - Math.pow(-2 * p + 2, 3) / 2;
        const inv = 1 - e;
        const x = inv * inv * sx + 2 * inv * e * cx + e * e * ex;
        const y = inv * inv * sy + 2 * inv * e * cy + e * e * ey;
        const scale = 0.85 + Math.sin(p * Math.PI) * 0.42;

        orb.style.transform = `translate3d(${x.toFixed(1)}px, ${y.toFixed(1)}px, 0) translate(-50%, -50%) scale(${scale.toFixed(2)})`;
        orb.style.opacity = p > 0.88 ? String(Math.max(0, (1 - p) / 0.12)) : '1';

        if (now - lastSpark > 85 && p < 0.88) {
          lastSpark = now;
          const spark = document.createElement('span');
          spark.className = 'flying-clue-spark';
          spark.style.left = `${x.toFixed(1)}px`;
          spark.style.top = `${y.toFixed(1)}px`;
          fxRoot.appendChild(spark);
          setTimeout(() => {
            if (spark.parentNode) spark.remove();
          }, 420);
        }

        if (p < 1) {
          requestAnimationFrame(step);
        } else {
          cleanup();
        }
      };

      requestAnimationFrame(step);
    };

    if (delayMs > 0) setTimeout(launch, delayMs);
    else launch();
  }

  // 左上角顯示「任務線索已籌集」簡短提示（位於非阻塞特效層，自動淡出清理）
  function showClueGatheredBanner(count) {
    fxRoot.querySelectorAll('.clue-gathered-pill').forEach((n) => n.remove());
    const pill = document.createElement('div');
    pill.className = 'clue-gathered-pill';
    pill.innerHTML = `
      <span class="clue-gathered-ico">${SVG_ICONS.clue}</span>
      <span>${t('clue.gatheredBanner', { count })}</span>
    `;
    fxRoot.appendChild(pill);
    setTimeout(() => pill.classList.add('is-fading'), 2200);
    setTimeout(() => {
      if (pill.parentNode) pill.remove();
    }, 2750);
  }

  function setRollFeedback(kind, locationId = null, durationMs = 1350) {
    rollFeedback = { kind, locationId, until: Date.now() + durationMs };
    if (rollFeedbackClearTimer) clearTimeout(rollFeedbackClearTimer);
    rollFeedbackClearTimer = setTimeout(() => {
      rollFeedback = null;
      const trayEl = document.querySelector('.dice-tray-well');
      if (trayEl) trayEl.classList.remove('fx-pass', 'fx-jackpot', 'fx-fail', 'fx-rolling');
      document.querySelectorAll('.location-card-wrap.fx-loc-pass, .location-card-wrap.fx-loc-fail').forEach((el) => {
        el.classList.remove('fx-loc-pass', 'fx-loc-fail');
      });
    }, durationMs);
  }

  // 1951 法國暗黑調查員單色剪影 SVG（當 UI_ASSET_IMAGES.avatars 未設定自訂圖檔時自動呈現）
  const NOIR_AVATAR_SVGS = [
    '<svg viewBox="0 0 64 64" class="avatar-svg" aria-hidden="true"><path d="M12 58c2-11 10-16 20-16s18 5 20 16H12z" fill="currentColor" opacity="0.9"/><circle cx="32" cy="27" r="10.5" fill="currentColor"/><path d="M15 22c4-1 30-1 34 0-3-2-6-3-7-8-2-4-18-4-20 0-1 5-4 6-7 8z" fill="#14181c" stroke="currentColor" stroke-width="1.6"/><path d="M22 44l10 8 10-8" fill="none" stroke="#14181c" stroke-width="2.4"/></svg>',
    '<svg viewBox="0 0 64 64" class="avatar-svg" aria-hidden="true"><path d="M13 58c2-11 9-16 19-16s17 5 19 16H13z" fill="currentColor" opacity="0.9"/><circle cx="32" cy="29" r="10" fill="currentColor"/><path d="M18 22c2-9 18-12 28-5-4 4-11 6-28 5z" fill="#14181c" stroke="currentColor" stroke-width="1.6"/><circle cx="33" cy="12" r="1.8" fill="currentColor"/></svg>',
    '<svg viewBox="0 0 64 64" class="avatar-svg" aria-hidden="true"><path d="M12 58c3-12 10-17 20-17s17 5 20 17H12z" fill="currentColor" opacity="0.9"/><circle cx="32" cy="27" r="10" fill="currentColor"/><path d="M22 25h20M26 27a3 3 0 1 0 6 0 3 3 0 1 0-6 0zm6 0a3 3 0 1 0 6 0 3 3 0 1 0-6 0z" fill="none" stroke="#14181c" stroke-width="1.6"/><path d="M26 42l6 9 6-9" fill="none" stroke="#14181c" stroke-width="2"/></svg>',
    '<svg viewBox="0 0 64 64" class="avatar-svg" aria-hidden="true"><path d="M10 58c2-15 8-22 22-22s20 7 22 22H10z" fill="currentColor" opacity="0.9"/><path d="M20 35c-1-12 4-22 12-22s13 10 12 22c-3-3-7-4-12-4s-9 1-12 4z" fill="#14181c" stroke="currentColor" stroke-width="1.6"/><circle cx="32" cy="27" r="7.5" fill="currentColor"/></svg>',
  ];

  // 依座位與隊長身分指派對應身分辨認卡插畫頭像（不洩漏階段二秘密陣營，同時取代單色剪影）
  function getPlayerPortraitSrc(player) {
    if (!player) return CARD_IMAGES.role_captain;
    if (player.isCaptain) {
      return UI_ASSET_IMAGES?.avatars?.captain || CARD_IMAGES.role_captain;
    }
    const customSeat = UI_ASSET_IMAGES?.avatars?.[`seat${player.index}`];
    if (customSeat) return customSeat;
    const investigatorPool = [
      CARD_IMAGES.role_investigator,
      CARD_IMAGES.role_realist,
      CARD_IMAGES.role_chronicler,
      CARD_IMAGES.role_cultist,
    ];
    return investigatorPool[player.index % investigatorPool.length] || CARD_IMAGES.role_investigator;
  }

  function renderAvatarHtml(player, size = 'md') {
    const portraitUrl = getPlayerPortraitSrc(player);
    return `
      <div class="inv-avatar size-${size} ${player.isCaptain ? 'is-captain' : ''}" style="--pawn-color:${player.color};">
        <img
          class="avatar-img role-portrait-crop"
          src="${esc(portraitUrl)}"
          data-orig-src="${esc(portraitUrl)}"
          alt="${esc(player.name)}"
          loading="eager"
          decoding="sync"
          onerror="window.__onCardImgError(this)"
        />
        ${player.isCaptain ? `<span class="avatar-crown" title="${esc(t('setup.captainTip'))}">👑</span>` : ''}
      </div>
    `;
  }

  function showTurnBanner(playerName, isCaptain) {
    turnBannerRoot.innerHTML = '';
    const el = document.createElement('div');
    el.className = 'turn-banner-overlay';
    el.innerHTML = `
      <div class="turn-banner-text">${esc(t('rail.turnBanner'))}</div>
      <div class="turn-banner-sub">${isCaptain ? '👑 ' : ''}${esc(playerName)}</div>
    `;
    turnBannerRoot.appendChild(el);
    setTimeout(() => {
      if (el.parentNode) el.remove();
    }, 1500);
  }

  function pushActionToast(text, tone = 'info') {
    if (currentScreen !== 'game') return;
    if (
      text.startsWith('調查開始！') ||
      text.startsWith('调查开始！') ||
      text.startsWith('Investigation begins!') ||
      text.startsWith('── ')
    ) {
      return;
    }

    const pill = document.createElement('div');
    pill.className = `action-toast-pill ${tone}`;
    pill.textContent = text;
    actionToastRoot.appendChild(pill);

    // 同時最多保留 3 則即時行動提示
    while (actionToastRoot.children.length > 3) {
      actionToastRoot.removeChild(actionToastRoot.firstChild);
    }

    setTimeout(() => {
      pill.classList.add('fade-out');
      setTimeout(() => {
        if (pill.parentNode) pill.remove();
      }, 360);
    }, 3100);
  }

  function stopTrayRollAnim() {
    if (trayRollInterval) {
      clearInterval(trayRollInterval);
      trayRollInterval = null;
    }
    if (trayRollTimeout) {
      clearTimeout(trayRollTimeout);
      trayRollTimeout = null;
    }
    isTrayRolling = false;
  }

  // 立體象牙圓點骰面渲染（1–6 真實骰點）
  const DIE_PIP_MAP = {
    1: [4],
    2: [2, 6],
    3: [2, 4, 6],
    4: [0, 2, 6, 8],
    5: [0, 2, 4, 6, 8],
    6: [0, 2, 3, 5, 6, 8],
  };

  function renderDiePipsInner(val) {
    const activeSet = new Set(DIE_PIP_MAP[val] || DIE_PIP_MAP[1]);
    let html = '';
    for (let i = 0; i < 9; i++) {
      html += `<span class="die-pip ${activeSet.has(i) ? 'on' : ''}"></span>`;
    }
    return html;
  }

  function renderPipDieHtml(val, idx) {
    const tilts = [-11, 8, -5, 10];
    const rot = tilts[idx % tilts.length];
    return `<div class="tray-die pip-die" data-tray-die="${idx}" data-die-val="${val}" style="--die-rot:${rot}deg;" aria-label="${val}">${renderDiePipsInner(val)}</div>`;
  }

  // 精巧油燈 SVG（用於版圖右上與底部「輪到你的回合」橫幅兩側）
  const MINI_LANTERN_SVG =
    '<svg class="mini-lantern-svg" viewBox="0 0 24 30" aria-hidden="true"><path d="M9 3h6M10 6h4l2 4H8l2-4z" fill="none" stroke="#c59b5f" stroke-width="1.6" stroke-linecap="round"/><rect x="7" y="10" width="10" height="12" rx="3" fill="rgba(244,196,112,0.22)" stroke="#c59b5f" stroke-width="1.6"/><ellipse cx="12" cy="16" rx="2.8" ry="4" fill="#f7d288"/><path d="M6 22h12l1 4H5l1-4z" fill="#2a231c" stroke="#c59b5f" stroke-width="1.4"/></svg>';

  function triggerDiceTrayRoll(diceCount) {
    if (isTrayRolling) return;
    isTrayRolling = true;
    SoundFX.playDiceClatter();
    const trayWell = appEl.querySelector('.dice-tray-well');
    if (trayWell) trayWell.classList.add('fx-rolling');
    const trayDiceEls = appEl.querySelectorAll('.tray-die');
    trayDiceEls.forEach((el) => el.classList.add('rolling'));
    const btn = document.getElementById('btn-search-loc');
    if (btn) btn.disabled = true;

    trayRollInterval = setInterval(() => {
      appEl.querySelectorAll('.tray-die').forEach((el) => {
        const v = Math.floor(Math.random() * 6) + 1;
        el.innerHTML = renderDiePipsInner(v);
      });
    }, 72);

    trayRollTimeout = setTimeout(() => {
      stopTrayRollAnim();
      uiState.rollCardDraft = null;
      const activeP = GameEngine.getActivePlayer();
      if (diceCount === 4 || (activeP && activeP.location === 'altar')) {
        GameEngine.startAltarRoll();
      } else {
        GameEngine.startSearchRoll();
      }
    }, 560);
  }

  // ================================
  // 第三頁：主遊戲桌面（16:9／16:10 單頁滿版 Steam 數位桌遊精準架構）
  // ================================
  function renderGame(state) {
    if (!state) {
      prevPawnCoords = {};
      stopTrayRollAnim();
      showDiscardHistoryModal = false;
      lastAnnouncedTurnKey = '';
      lastPlayedModalSoundKey = '';
      rollFeedback = null;
      actionToastRoot.innerHTML = '';
      turnBannerRoot.innerHTML = '';
      aiSupportRoot.innerHTML = '';
      if (currentScreen === 'title') renderTitle();
      else renderSetup();
      return;
    }

    currentScreen = 'game';
    stopTitleFx();
    syncBgmStateForGame(state);

    const active = GameEngine.getActivePlayer();
    const isOnline = Boolean(state.isRemote && state.mySeatId);
    const mySeatPlayer = isOnline ? GameEngine.getPlayer(state.mySeatId) : null;
    const dockPlayer = mySeatPlayer || active;
    const isAiTurn = Boolean(active && active.isAI);
    const isMyTurn = isOnline ? Boolean(active && active.id === state.mySeatId && !active.isAI) : !isAiTurn;
    const stageDef = STAGE_DEFS[state.stage];
    const teamClues = GameEngine.getTotalTeamClues();
    const stageClueReq = isMyTurn ? GameEngine.canSubmitStageClues() : null;
    const currLoc = state.locations[active.location];
    const currLocDef = LOCATION_DEFS[active.location];
    const dockLocDef = LOCATION_DEFS[dockPlayer.location];
    const exhaustLimit = state.players.length <= 2 ? 1 : 2;
    const isBlocked = Boolean(
      !isMyTurn || isAiTurn || isTrayRolling || state.activeRoll || GameEngine.hasBlockingModal() || state.phase === 'ended'
    );

    // 輪到自己回合（本機真人或線上輪到本端席位）：觸發鐘鳴音效＋短暫中央橫幅＋底部板塊金光
    shouldFlashBoardThisRender = false;
    if (
      state.phase === 'playing' &&
      isMyTurn &&
      !isAiTurn &&
      !GameEngine.hasBlockingModal() &&
      !state.activeRoll
    ) {
      const turnKey = `${state.round}-${state.turnOrderCount}-${active.id}`;
      if (lastAnnouncedTurnKey !== turnKey) {
        lastAnnouncedTurnKey = turnKey;
        shouldFlashBoardThisRender = true;
        SoundFX.playTurnBell();
        showTurnBanner(active.name, active.isCaptain);
      }
    }

    // 左側直排玩家狀態卡：採用對應身分辨認卡插畫頭像＋清晰兩行狀態（禁止 … 截斷）＋整合「★ 輪到你的回合」於目前行動者卡內
    const leftRailPlayersHtml = state.players
      .map((p) => {
        const isAct = p.id === active.id && state.phase === 'playing';
        const isMe = isOnline && p.id === state.mySeatId;
        const locShort = LOCATION_DEFS[p.location].shortName;
        const apShown = isAct ? p.ap : Math.max(0, 2 + p.pendingBonusAp - p.apPenaltyNext);
        const apBase = Math.max(2, apShown);
        const pHandLimit = GameEngine.getHandLimit(p);
        const pHandLen = typeof p.handCount === 'number' && p.hand.length === 0 ? p.handCount : p.hand.length;

        return `
          <div class="rail-player-wrap ${isAct ? 'is-active' : ''}">
            <article class="rail-player-card ${isAct ? 'is-active' : ''} ${p.dead ? 'is-dead' : ''} ${isMe ? 'is-local-seat' : ''}" data-rail-player="${p.id}" title="${esc(p.name)} | ${esc(p.isCaptain ? t('rail.roleCaptain') : t('rail.roleInvestigator'))} | ${esc(LOCATION_DEFS[p.location].name)} | ${p.clues} | ${pHandLen}/${pHandLimit}">
              ${renderAvatarHtml(p, 'rail')}
              <div class="rail-card-body">
                <div class="rail-name-line">
                  <span class="rail-player-name">${esc(p.name)}${p.isCaptain ? ` <small class="cap-paren">${esc(t('rail.captainTag'))}</small>` : ''}${isMe ? ` <small class="rail-you-chip">${esc(t('net.youTag'))}</small>` : ''}</span>
                  ${p.isAI ? '<span class="rail-ai-chip">AI</span>' : isOnline ? `<span class="rail-conn-dot ${p.connected ? 'is-on' : 'is-off'}" title="${esc(p.connected ? t('net.connectedTag') : t('net.offlineTag'))}"></span>` : ''}
                </div>
                <div class="rail-stat-row row-primary">
                  <span class="rail-heart-stat">${SVG_ICONS.heart} <strong>${p.hp}/${p.maxHp}</strong></span>
                  <span class="rail-ap-text">AP <strong>${isAct ? `${apShown}/${apBase}` : apShown}</strong></span>
                </div>
                <div class="rail-stat-row row-secondary">
                  <span class="rail-clue-chip">${SVG_ICONS.clue} <strong>${p.clues}</strong></span>
                  <span class="rail-hand-chip">${esc(t('rail.hand'))} <strong>${pHandLen}/${pHandLimit}</strong></span>
                  <span class="rail-loc-chip">${SVG_ICONS.pin} ${esc(locShort)}</span>
                </div>
              </div>
            </article>
            ${
              p.dead
                ? `<div class="rail-hanging-tab dead">${esc(t('rail.dead'))}</div>`
                : p.escaped
                ? `<div class="rail-hanging-tab escaped">${esc(t('rail.escaped'))}</div>`
                : isAct
                ? p.isAI
                  ? `<div class="rail-hanging-tab active is-ai"><span>${esc(t('rail.aiActing'))}</span><button type="button" class="rail-ff-btn" id="btn-ai-fast-forward-board">${esc(t('rail.fastForward'))}</button></div>`
                  : `<div class="rail-hanging-tab active">${esc(t('rail.yourTurn'))}</div>`
                : ''
            }
          </div>
        `;
      })
      .join('');

    // 階段進度簡短文字
    let stageShortProgress = '';
    const needStageClues = state.players.length * 2;
    if (state.stage === 1) {
      if (!state.stage1Submitted) {
        stageShortProgress = t('map.stage1Clues', { cur: teamClues, need: needStageClues });
      } else {
        const nonCaps = state.players.filter((p) => !p.isCaptain && !p.dead && !p.escaped);
        const arrived =
          state.players.length === 1
            ? state.players[0].location === 'attic'
              ? 1
              : 0
            : nonCaps.filter((p) => p.location === 'attic').length;
        const totalNeed = state.players.length === 1 ? 1 : nonCaps.length;
        stageShortProgress = t('map.stage1Attic', { cur: arrived, need: totalNeed });
      }
    } else if (state.stage === 2) {
      stageShortProgress = t('map.stage2Clues', { cur: teamClues, need: needStageClues });
    } else {
      stageShortProgress = t('map.stage3Altar');
    }

    // 中央石板版圖：8 張原圖地點卡（3:4 零白邊）；所有地點皆由 state.locations[locId].clues 動態渲染放大鏡線索數量徽章
    const activeFb = rollFeedback && rollFeedback.until > Date.now() ? rollFeedback : null;
    const mapNodesHtml = LOCATION_ORDER.map((locId, idx) => {
      const def = LOCATION_DEFS[locId];
      const locState = state.locations[locId];
      const clueCount = Number.isFinite(locState?.clues) ? locState.clues : 0;
      const isCurrent = active.location === locId && !active.dead && !active.escaped;
      const moveCheck = !isBlocked ? GameEngine.canMoveTo(active, locId) : { ok: false };
      const isCaptainBlocked = locId === 'attic' && active.isCaptain && state.players.length > 1;
      const delaySec = -(idx * 2.1).toFixed(1);
      const locFxCls =
        activeFb && activeFb.locationId === locId
          ? activeFb.kind === 'fail'
            ? 'fx-loc-fail'
            : activeFb.kind === 'pass' || activeFb.kind === 'jackpot'
            ? 'fx-loc-pass'
            : ''
          : '';

      const subBadges = [
        `<span class="loc-under-pill clues" data-loc-clues="${clueCount}" data-loc-id="${locId}">${SVG_ICONS.clue} ×${clueCount}</span>`,
      ];
      if (locId === 'altar') {
        subBadges.push(`<span class="loc-under-pill end">${esc(t('map.finale'))}</span>`);
      }
      if (locId === 'attic') {
        subBadges.push(`<span class="loc-under-pill forbid ${isCaptainBlocked ? 'is-active' : ''}">${esc(t('map.forbid'))}</span>`);
      }
      if (locState.droppedClues > 0) {
        subBadges.push(`<span class="loc-under-pill dropped">${esc(t('map.dropped', { n: locState.droppedClues }))}</span>`);
      }
      if (moveCheck.ok) {
        subBadges.push(`<span class="loc-under-pill move">${moveCheck.cost === 0 ? esc(t('map.freeMove')) : `${moveCheck.cost}AP`}</span>`);
      }

      return `
        <div class="location-node" data-loc-node="${locId}" style="grid-column:${def.col};grid-row:${def.row};">
          <div
            class="card-frame living-card location-card-wrap ${isCurrent ? 'is-current is-check-target' : ''} ${moveCheck.ok ? 'is-reachable' : ''} ${isCaptainBlocked ? 'is-forbidden' : ''} ${locFxCls}"
            style="--anim-delay:${delaySec}s;"
            data-loc-click="${locId}"
            data-zoom-src="${esc(def.image)}"
            data-zoom-title="${def.number}. ${esc(def.name)}"
            title="${esc(moveCheck.ok ? t('map.moveTip', { name: def.name, cost: moveCheck.cost }) : t('map.zoomTip', { name: def.name }))}"
          >
            ${cardImgHtml(def.image, def.name)}
            <button type="button" class="loc-zoom-btn" data-loc-zoom="${locId}" title="${esc(def.name)}">🔍</button>
          </div>
          <div class="loc-under-strip" data-loc-strip="${locId}">${subBadges.join('')}</div>
        </div>
      `;
    }).join('');

    // 調查員緊湊頭像徽章列（固定於所處地點卡底部邊緣，不遮擋頂部卡名與主插畫，移動時平滑滑行）
    const pawnsHtml = state.players
      .filter((p) => !p.dead && !p.escaped)
      .map((p) => {
        const portraitUrl = getPlayerPortraitSrc(p);
        return `
        <div
          class="board-pawn avatar-token ${p.id === active.id ? 'is-active' : ''} ${p.isCaptain ? 'is-captain' : ''}"
          data-pawn-id="${p.id}"
          data-pawn-loc="${p.location}"
          style="--pawn-color:${p.color};"
          title="${esc(p.name)} (${esc(p.isCaptain ? t('rail.roleCaptain') : t('rail.roleInvestigator'))})"
        >
          ${p.isCaptain ? '<span class="token-crown" aria-hidden="true">👑</span>' : ''}
          <span class="token-portrait-ring">
            <img
              class="token-portrait-img"
              src="${esc(portraitUrl)}"
              data-orig-src="${esc(portraitUrl)}"
              alt="${esc(p.name)}"
              loading="eager"
              decoding="sync"
              onerror="window.__onCardImgError(this)"
            />
          </span>
          <span class="token-name-pill">${esc(p.name)}</span>
        </div>
      `;
      })
      .join('');

    const topDiscard = state.discardPile.length > 0 ? state.discardPile[state.discardPile.length - 1] : null;
    const topDiscardDef = topDiscard ? CARD_DEFS[topDiscard.cardId] : null;

    const isAtAltar = active.location === 'altar';
    const diceCountHere = isAtAltar ? 4 : 3;
    const altarCheck = isAtAltar ? GameEngine.canStartAltarRoll() : { ok: false };
    const canSearchHere = !isBlocked && !isAtAltar && active.ap >= 1 && currLoc.clues > 0;
    const canPickupDropped = !isBlocked && currLoc.droppedClues > 0 && active.ap >= 1;
    const canAltarHere = !isBlocked && isAtAltar && altarCheck.ok;
    const canRollInTray = isAtAltar ? canAltarHere : canSearchHere;

    const displayDice = state.activeRoll
      ? state.activeRoll.dice
      : state.lastRollSummary && state.lastRollSummary.dice.length === diceCountHere
      ? state.lastRollSummary.dice
      : isAtAltar
      ? [5, 3, 5, 2]
      : [4, 3, 5];

    const trayDiceHtml = displayDice.map((v, idx) => renderPipDieHtml(v, idx)).join('');

    const lastRollBadgeHtml = state.lastRollSummary
      ? `<div class="tray-result-tag ${state.lastRollSummary.pass ? 'pass' : 'fail'}">
          ${
            state.lastRollSummary.jackpotAutoPass
              ? esc(t('tray.jackpotBadge', { player: state.lastRollSummary.playerName }))
              : `${esc(state.lastRollSummary.playerName)} [${state.lastRollSummary.dice.join(',')}] = ${state.lastRollSummary.totalSum} ${
                  state.lastRollSummary.jackpot ? t('tray.jackpotShort') : state.lastRollSummary.pass ? t('tray.passShort') : t('tray.failShort')
                }`
          }
        </div>`
      : `<div class="tray-result-tag">${esc(currLocDef.shortName)}・${esc(currLocDef.checkLabel)}</div>`;

    // 精簡事件／行動記錄（透過 I18N.formatLogEntry 即時隨語系轉換！）
    const logsHtml = state.logs
      .slice(0, 18)
      .map((l) => {
        const logText = typeof I18N !== 'undefined' ? I18N.formatLogEntry(l) : l.text;
        return `
        <div class="log-item ${l.tone}">
          <span class="log-bullet">${l.tone === 'story' || l.tone === 'gold' ? '✦' : '•'}</span>
          <span>${esc(logText)}</span>
        </div>
      `;
      })
      .join('');

    const handLimit = GameEngine.getHandLimit(dockPlayer);
    const hasMultipleHumans = !isOnline && GameEngine.getHumanActiveCount() > 1;
    const dockRoleShort = dockPlayer.isCaptain
      ? t('rail.roleCaptain')
      : dockPlayer.isAI
      ? t('rail.roleAiInvestigator')
      : t('rail.roleInvestigator');
    const hpHeartsHtml = Array.from(
      { length: dockPlayer.maxHp },
      (_, i) => `<span class="heart-pip ${i < dockPlayer.hp ? 'filled' : ''}">${SVG_ICONS.heart}</span>`
    ).join('');
    const dockApShown = isOnline && !isMyTurn ? Math.max(0, 2 + dockPlayer.pendingBonusAp - dockPlayer.apPenaltyNext) : dockPlayer.ap;
    const apBaseCount = Math.max(2, dockApShown);
    const apTokensHtml = Array.from(
      { length: apBaseCount },
      (_, i) => `<span class="ap-token-pip ${i < dockApShown ? 'filled' : ''}" title="AP">${SVG_ICONS.bolt}</span>`
    ).join('');

    const activeStatusTags = [];
    if (dockPlayer.weaknessShield) activeStatusTags.push(`<span class="status-tag">${esc(t('dock.statusShield'))}</span>`);
    if (dockPlayer.freeMoveThisTurn) activeStatusTags.push(`<span class="status-tag">${esc(t('dock.statusFreeMove'))}</span>`);
    if (dockPlayer.ignoreRestrictionCharges > 0) activeStatusTags.push(`<span class="status-tag">${esc(t('dock.statusIgnore', { n: dockPlayer.ignoreRestrictionCharges }))}</span>`);
    if (dockPlayer.visionDistorted) activeStatusTags.push(`<span class="status-tag bad">${esc(t('dock.statusVision'))}</span>`);
    if (dockPlayer.apPenaltyNext > 0) activeStatusTags.push(`<span class="status-tag bad">${esc(t('dock.statusApPen', { n: dockPlayer.apPenaltyNext }))}</span>`);

    const dockRoleDef = dockPlayer.roleId ? ROLE_DEFS[dockPlayer.roleId] : null;
    const showAiDockBack = !isOnline && isAiTurn;
    const canHoldPeek = !showAiDockBack && Boolean(dockRoleDef);
    const idCardDefaultSrc = dockPlayer.isCaptain ? CARD_IMAGES.role_captain : CARD_IMAGES.cardBack;
    const idCardDefaultAlt = dockPlayer.isCaptain ? t('dock.idCapCard') : t('dock.idBackCard');

    // 手牌詳情條（在簡體／英文語系下即時呈現目前滑鼠移過或聚焦卡牌的譯名與完整效果純文字）
    const hoveredDef =
      uiState.hoveredHandCardId && CARD_DEFS[uiState.hoveredHandCardId]
        ? CARD_DEFS[uiState.hoveredHandCardId]
        : !showAiDockBack && !state.handHidden && dockPlayer.hand.length > 0
        ? CARD_DEFS[dockPlayer.hand[0].cardId]
        : null;
    const handDetailHtml = hoveredDef
      ? `<strong class="hand-detail-name">${esc(hoveredDef.name)}</strong><span class="hand-detail-sep">·</span><span class="hand-detail-summary">${esc(hoveredDef.summary)}</span>`
      : `<span class="hand-detail-placeholder">${esc(t('hand.detailHint'))}</span>`;

    let handHtml = '';
    const isFanned = !showAiDockBack && !state.handHidden && dockPlayer.hand.length > 0 && dockPlayer.hand.length <= 5;
    if (showAiDockBack) {
      handHtml = `
        <div class="ai-hand-strip">
          ${dockPlayer.hand
            .map(
              (_, i) => `
            <div class="card-frame ai-back-card" style="--fan-rot:${((i - (dockPlayer.hand.length - 1) / 2) * 3).toFixed(1)}deg;">
              ${cardImgHtml(CARD_IMAGES.cardBack, 'AI')}
            </div>
          `
            )
            .join('')}
          ${dockPlayer.hand.length === 0 ? `<div class="hand-empty-note">${esc(t('hand.aiEmpty'))}</div>` : ''}
        </div>
      `;
    } else if (!isOnline && state.handHidden) {
      handHtml = `
        <div class="hand-empty-note" style="display:flex;align-items:center;gap:12px;">
          <div class="card-frame" style="height:108px;aspect-ratio:3/4;">
            ${cardImgHtml(CARD_IMAGES.cardBack, t('hand.hidden'))}
          </div>
          <div>
            <div style="color:var(--parchment);margin-bottom:6px;">${esc(t('hand.hidden'))}</div>
            <button type="button" class="btn-gold btn-sm" id="btn-unhide-hand">${esc(t('hand.revealBtn', { name: dockPlayer.name, count: dockPlayer.hand.length }))}</button>
          </div>
        </div>
      `;
    } else if (dockPlayer.hand.length === 0) {
      handHtml = `<div class="hand-empty-note">${esc(t('hand.empty'))}</div>`;
    } else {
      const mid = (dockPlayer.hand.length - 1) / 2;
      handHtml = dockPlayer.hand
        .map((c, idx) => {
          const def = CARD_DEFS[c.cardId];
          const canPlayNow = !isBlocked && def.timing === 'action' && dockPlayer.cardsPlayedThisTurn < 3;
          const playLabel = def.timing === 'roll' ? t('hand.rollOnly') : t('hand.play');
          const rot = isFanned ? ((idx - mid) * 3.4).toFixed(1) : '0';
          const liftY = isFanned ? (Math.abs(idx - mid) * 4.5).toFixed(1) : '0';
          return `
            <div class="hand-card-slot ${canPlayNow ? 'is-playable' : ''} ${isFanned ? 'fanned-card' : ''}" data-hand-card-id="${esc(c.cardId)}" style="--fan-rot:${rot}deg;--fan-y:${liftY}px;">
              <div
                class="card-frame"
                data-zoom-src="${esc(def.image)}"
                data-zoom-title="${esc(def.name)}"
                data-hand-zoom="${esc(c.uid)}"
                title="${esc(def.name)} — ${esc(def.summary)}"
              >
                ${cardImgHtml(def.image, def.name)}
              </div>
              <div class="hand-card-btns">
                <button
                  type="button"
                  class="${canPlayNow ? 'btn-gold' : 'btn-ghost'}"
                  data-play-card="${esc(c.uid)}"
                  ${canPlayNow ? '' : 'disabled'}
                  title="${esc(def.summary)}"
                >${esc(playLabel)}</button>
                <button
                  type="button"
                  class="btn-ghost"
                  data-zoom-btn-src="${esc(def.image)}"
                  data-zoom-btn-title="${esc(def.name)}"
                  title="${esc(def.name)}"
                >🔍</button>
              </div>
            </div>
          `;
        })
        .join('');
    }

    const reachableLocs = LOCATION_ORDER.filter((id) => GameEngine.canMoveTo(active, id).ok);
    const canMoveAny = !isBlocked && reachableLocs.length > 0;
    const locJoiner = typeof I18N !== 'undefined' && I18N.getLocale() === 'en' ? ', ' : '、';
    let moveDisabledReason = '';
    if (isAiTurn) moveDisabledReason = t('act.tipAi');
    else if (state.stage === 1 && !state.stage1Submitted && active.location === 'hospital' && active.ignoreRestrictionCharges <= 0) {
      moveDisabledReason = t('act.tipLeaveHosp', { need: needStageClues });
    } else if (active.ap < 1 && !active.freeMoveThisTurn) {
      moveDisabledReason = t('act.tipNoApMove');
    } else if (!canMoveAny) {
      const blockedAttic = currLocDef.connections.includes('attic') && active.isCaptain && state.players.length > 1;
      moveDisabledReason = blockedAttic ? t('act.tipNoDestAttic') : t('act.tipNoDest');
    }
    const moveCostLabel = active.freeMoveThisTurn ? t('act.free') : '1 AP';

    const searchDisabledReason = isAiTurn
      ? t('act.tipAi')
      : isAtAltar
      ? t('act.tipUseAltar')
      : currLoc.clues <= 0
      ? t('act.tipNoClues')
      : active.ap < 1
      ? t('act.tipNoAp')
      : '';

    const pickupDisabledReason = isAiTurn
      ? t('act.tipAi')
      : currLoc.droppedClues <= 0
      ? t('act.tipNoDrop')
      : active.ap < 1
      ? t('act.tipNoAp')
      : '';

    const canAltarAction = !isBlocked && isAtAltar && altarCheck.ok;
    const altarDisabledReason = isAiTurn
      ? t('act.tipAi')
      : state.stage !== 3
      ? t('act.tipStage3')
      : !isAtAltar
      ? t('act.tipNeedAltar')
      : altarCheck.reason || '';

    const isMuted = SoundFX.isMuted();
    const clueTarget = state.stage === 3 ? 2 : needStageClues;
    const clueFilledCount = state.stage === 1 && state.stage1Submitted ? clueTarget : Math.min(clueTarget, teamClues);
    const segTotal = Math.max(2, Math.min(10, clueTarget));
    const segFilled = Math.round((clueFilledCount / Math.max(1, clueTarget)) * segTotal);
    const clueSegmentsHtml = Array.from(
      { length: segTotal },
      (_, idx) => `<span class="clue-seg ${idx < segFilled ? 'filled' : ''}"></span>`
    ).join('');

    const tabletopBgStyle = UI_ASSET_IMAGES?.tabletopBg
      ? `style="background-image:url('${esc(UI_ASSET_IMAGES.tabletopBg)}');"`
      : '';
    const stoneSlabBgStyle = UI_ASSET_IMAGES?.stoneSlabBg
      ? `style="background-image:url('${esc(UI_ASSET_IMAGES.stoneSlabBg)}');background-size:cover;background-position:center;"`
      : '';
    const diceTrayBgStyle = UI_ASSET_IMAGES?.diceTrayBg
      ? `style="background-image:url('${esc(UI_ASSET_IMAGES.diceTrayBg)}');background-size:cover;background-position:center;"`
      : '';
    const cornerLanternHtml = UI_ASSET_IMAGES?.cornerLantern
      ? `<img src="${esc(UI_ASSET_IMAGES.cornerLantern)}" alt="Lantern" class="slab-lantern-img" />`
      : `<svg viewBox="0 0 64 82" class="slab-lantern-svg" aria-hidden="true">
          <defs>
            <radialGradient id="cornerLampFlame" cx="50%" cy="54%" r="50%">
              <stop offset="0%" stop-color="#fff4cc"/>
              <stop offset="45%" stop-color="#e8b85e" stop-opacity="0.95"/>
              <stop offset="100%" stop-color="#c57d2b" stop-opacity="0"/>
            </radialGradient>
          </defs>
          <path d="M22 14 C22 5, 42 5, 42 14" fill="none" stroke="#8e754f" stroke-width="2.6"/>
          <ellipse cx="32" cy="18" rx="13" ry="4.5" fill="#463a2a" stroke="#a68a5c" stroke-width="1.4"/>
          <path d="M21 20 L43 20 L46 28 L18 28 Z" fill="#322a20" stroke="#9e8256" stroke-width="1.3"/>
          <path d="M20 28 C16 40, 17 52, 22 61 L42 61 C47 52, 48 40, 44 28 Z" fill="rgba(235, 185, 92, 0.24)" stroke="#b3925d" stroke-width="1.5"/>
          <ellipse cx="32" cy="45" rx="14" ry="16" fill="url(#cornerLampFlame)"/>
          <path d="M32 35 C36 42, 36 49, 32 53 C28 49, 28 42, 32 35 Z" fill="#fff1be"/>
          <line x1="25" y1="28" x2="24" y2="61" stroke="#6f5a3c" stroke-width="1.4"/>
          <line x1="39" y1="28" x2="40" y2="61" stroke="#6f5a3c" stroke-width="1.4"/>
          <path d="M18 61 L46 61 L50 71 L14 71 Z" fill="#3a3024" stroke="#a68a5c" stroke-width="1.4"/>
          <ellipse cx="32" cy="72" rx="18" ry="4.5" fill="#2a2219" stroke="#8a7048" stroke-width="1.3"/>
        </svg>`;

    const activeRoleShort = active.isCaptain
      ? t('rail.roleCaptain')
      : active.isAI
      ? t('rail.roleAiInvestigator')
      : t('rail.roleInvestigator');

    const moveShortReason = isAiTurn
      ? t('act.rAi')
      : state.stage === 1 && !state.stage1Submitted && active.location === 'hospital' && active.ignoreRestrictionCharges <= 0
      ? t('act.rLeaveHosp')
      : active.ap < 1 && !active.freeMoveThisTurn
      ? t('act.rNoAp')
      : t('act.rNoDest');

    const searchShortReason = isAiTurn
      ? t('act.rAi')
      : isAtAltar
      ? t('act.rUseAltar')
      : currLoc.clues <= 0
      ? t('act.rEmpty')
      : active.ap < 1
      ? t('act.rNoAp')
      : '';

    const pickupShortReason = isAiTurn
      ? t('act.rAi')
      : currLoc.droppedClues <= 0
      ? t('act.rNoDrop')
      : active.ap < 1
      ? t('act.rNoAp')
      : '';

    const altarShortReason = isAiTurn
      ? t('act.rAi')
      : state.stage !== 3
      ? t('act.rStage3')
      : altarCheck.reason
      ? t('act.rCond')
      : '';

    const showSubmitInSlot3 = Boolean(stageClueReq && !canPickupDropped);
    const recommendSearch = !showSubmitInSlot3 && (isAtAltar ? canAltarAction : canSearchHere);
    const recommendMove = !showSubmitInSlot3 && !recommendSearch && canMoveAny;

    const secondSlotBtnHtml = isAtAltar
      ? `<button
          type="button"
          class="dock-action-btn ${canAltarAction ? 'is-ready is-recommended' : 'is-disabled-action'}"
          id="btn-act-altar"
          ${canAltarAction ? '' : 'disabled'}
          title="${esc(canAltarAction ? t('tray.altarBtn') : altarDisabledReason)}"
        ><span class="act-main">${esc(t('act.altar'))}</span><span class="act-sub">${canAltarAction ? esc(t('act.altarCost')) : esc(altarShortReason || t('act.unavail'))}</span></button>`
      : `<button
          type="button"
          class="dock-action-btn ${canSearchHere ? (recommendSearch ? 'is-ready is-recommended' : 'is-ready') : 'is-disabled-action'}"
          id="btn-act-search"
          ${canSearchHere ? '' : 'disabled'}
          title="${esc(canSearchHere ? `${currLocDef.name} (${currLocDef.checkLabel})` : searchDisabledReason)}"
        ><span class="act-main">${esc(t('act.search'))}</span><span class="act-sub">${canSearchHere ? '(1 AP)' : esc(searchShortReason || t('act.unavail'))}</span></button>`;

    const thirdSlotBtnHtml = showSubmitInSlot3
      ? `<button
          type="button"
          class="dock-action-btn is-ready is-recommended is-highlight"
          id="btn-act-submit"
          title="${esc(stageClueReq.label)}"
        ><span class="act-main">${esc(state.stage === 1 ? t('act.submit1') : t('act.submit2'))}</span><span class="act-sub">${esc(t('act.clueCost', { n: needStageClues }))}</span></button>`
      : `<button
          type="button"
          class="dock-action-btn ${canPickupDropped ? 'is-ready' : 'is-disabled-action'}"
          id="btn-act-pickup"
          ${canPickupDropped ? '' : 'disabled'}
          title="${esc(canPickupDropped ? `${t('act.pickup')} (+${currLoc.droppedClues})` : pickupDisabledReason)}"
        ><span class="act-main">${esc(t('act.pickup'))}</span><span class="act-sub">${canPickupDropped ? '(1 AP)' : esc(pickupShortReason || t('act.unavail'))}</span></button>`;

    const unlockedStages = Array.isArray(state.unlockedStages) ? state.unlockedStages : [state.stage];
    const romanLabels = typeof I18N !== 'undefined' && I18N.getLocale() === 'en' ? { 1: 'I', 2: 'II', 3: 'III' } : { 1: '一', 2: '二', 3: '三' };
    const chapterArchiveHtml = unlockedStages
      .map(
        (sNum) => `
          <button
            type="button"
            class="chapter-pill ${sNum === state.stage ? 'is-current' : ''}"
            data-chapter-stage="${sNum}"
            title="${esc(STAGE_DEFS[sNum].name)}"
          >${romanLabels[sNum] || sNum}</button>
        `
      )
      .join('');

    appEl.innerHTML = `
      <div class="app-shell steam-tabletop mockup-tabletop" ${tabletopBgStyle}>
        <div class="tabletop-atmosphere" aria-hidden="true">
          <div class="tabletop-stone-grain"></div>
          <div class="tabletop-lantern-corner tr"></div>
          <div class="tabletop-lantern-corner bl"></div>
          <div class="tabletop-vignette"></div>
        </div>

        <header class="mockup-topbar">
          <div class="stage-plaque">
            <div class="stage-plaque-top">
              <button
                type="button"
                class="stage-plaque-title"
                data-zoom-src="${esc(stageDef.image)}"
                data-zoom-title="${esc(stageDef.name)}"
                title="${esc(t('top.stageZoomTip'))}"
              >${esc(stageDef.name)}</button>
              <div class="stage-plaque-right-tools">
                <div class="chapter-archive-strip" title="${esc(t('top.chapterTip'))}">
                  ${chapterArchiveHtml}
                </div>
                ${
                  stageClueReq
                    ? `<button type="button" class="btn-gold btn-xs" id="btn-topbar-clue-submit">${esc(t('top.submitClues'))}</button>`
                    : ''
                }
              </div>
            </div>
            <div class="stage-plaque-meter">
              <span class="plaque-clue-text">${esc(t('top.teamClues'))}<strong>${teamClues} / ${clueTarget}</strong> ${SVG_ICONS.clue}</span>
              <div class="clue-seg-track" title="${teamClues}/${clueTarget}">${clueSegmentsHtml}</div>
            </div>
          </div>

          <div class="title-cartouche">
            <span class="cartouche-flourish left" aria-hidden="true">❧</span>
            <div class="cartouche-frame">
              <h1>${esc(t('game.title'))}</h1>
              <div class="cartouche-sub">
                <span>${esc(t('top.subtitle'))}</span>
                <span class="cartouche-meta-dot">·</span>
                <span>${esc(t('top.round', { n: state.round }))}</span>
                ${state.lockdownRoundsLeft > 0 ? `<span class="cartouche-lockdown">${esc(t('top.lockdown'))}</span>` : ''}
              </div>
            </div>
            <span class="cartouche-flourish right" aria-hidden="true">❧</span>
          </div>

          <div class="topbar-icon-btns">
            ${
              isOnline && state.roomCode
                ? (() => {
                    const netSnap = typeof NetClient !== 'undefined' ? NetClient.getSnapshot() : null;
                    const stCls = netSnap ? netSnap.status : 'connected';
                    return `<button type="button" class="topbar-room-pill" id="btn-topbar-room-pill" title="${esc(t('net.copyCode'))} (${esc(state.roomCode)})">
                      <span class="net-dot status-${stCls}"></span>
                      <span class="room-pill-code">${esc(state.roomCode)}</span>
                    </button>`;
                  })()
                : ''
            }
            ${typeof I18N !== 'undefined' ? I18N.renderSwitcherHtml('topbar') : ''}
            <button type="button" class="icon-sq-btn ${SoundFX.isBgmMuted() ? 'is-audio-off' : ''}" id="btn-toggle-bgm" title="${esc(SoundFX.isBgmMuted() ? t('audio.bgmTipOn') : t('audio.bgmTipOff'))}" aria-label="BGM" aria-pressed="${SoundFX.isBgmMuted() ? 'true' : 'false'}">🎵</button>
            <button type="button" class="icon-sq-btn ${SoundFX.isAmbienceMuted() ? 'is-audio-off' : ''}" id="btn-toggle-amb" title="${esc(SoundFX.isAmbienceMuted() ? t('audio.ambTipOn') : t('audio.ambTipOff'))}" aria-label="Ambience" aria-pressed="${SoundFX.isAmbienceMuted() ? 'true' : 'false'}">${SVG_ICONS.mist}</button>
            <button type="button" class="icon-sq-btn ${isMuted ? 'is-audio-off' : ''}" id="btn-toggle-mute" title="${esc(isMuted ? t('audio.muteTipOn') : t('audio.muteTipOff'))}" aria-label="Mute" aria-pressed="${isMuted ? 'true' : 'false'}">
              ${isMuted ? '🔇' : '🔊'}
            </button>
            <button type="button" class="icon-pill-btn" id="btn-open-rules" title="${esc(t('top.manualTip'))}" aria-label="${esc(t('setup.manualBtn'))}">
              <span aria-hidden="true">📖</span><span>${esc(t('setup.manualBtn'))}</span>
            </button>
            <button type="button" class="icon-sq-btn" id="btn-restart-game" title="${esc(isOnline ? t('net.leaveRoom') : t('top.restartTip'))}" aria-label="${esc(isOnline ? t('net.leaveRoom') : t('top.restartTip'))}">⚙️</button>
          </div>
        </header>

        <div class="mockup-arena">
          <aside class="left-roster-rail" aria-label="Roster">
            <div class="rail-players-stack">${leftRailPlayersHtml}</div>
          </aside>

          <section class="stone-map-slab" ${stoneSlabBgStyle}>
            <div class="slab-parchment-corner" aria-hidden="true"></div>
            <div class="slab-corner-lantern" aria-hidden="true">
              <div class="slab-lantern-glow"></div>
              ${cornerLanternHtml}
            </div>

            <div class="map-canvas">
              <div class="map-stage" id="map-stage">
                <svg class="map-routes-svg" id="map-routes-svg"></svg>

                <div class="stage-board-node">
                  <div
                    class="card-frame stage-board-card"
                    data-zoom-src="${esc(stageDef.image)}"
                    data-zoom-title="${esc(stageDef.name)}"
                    title="${esc(t('top.stageZoomTip'))}"
                  >
                    ${cardImgHtml(stageDef.image, stageDef.name)}
                    <div class="loc-badge-top"><span class="mini-pill clues">${esc(t('map.stageTag', { n: state.stage }))}</span></div>
                  </div>
                  <div class="stage-board-meta">${stageShortProgress}</div>
                </div>

                ${mapNodesHtml}

                <div class="board-tokens-layer" id="board-tokens-layer">
                  ${pawnsHtml}
                </div>
              </div>
            </div>
          </section>

          <aside class="right-tools-rail">
            <div class="dice-tray-module ${canRollInTray ? 'is-target-linked' : ''}">
              <div class="dice-tray-plaque">${esc(t('tray.title'))}</div>
              <div
                class="dice-tray-well ${canRollInTray ? 'is-clickable' : ''} ${activeFb ? `fx-${activeFb.kind}` : ''}"
                id="dice-tray-well-click"
                ${diceTrayBgStyle}
                title="${esc(canRollInTray ? t('tray.clickTip') : isAtAltar ? altarDisabledReason : searchDisabledReason)}"
              >
                <div class="tray-dice-row" id="tray-dice-row">${trayDiceHtml}</div>
              </div>
              <div class="dice-tray-footer ${canRollInTray ? 'is-target-linked' : ''}">
                ${
                  isAtAltar
                    ? `<button type="button" class="dice-tray-trigger ${canAltarAction ? 'is-ready' : ''}" id="btn-search-loc" ${canAltarAction ? '' : 'disabled'} title="${esc(altarDisabledReason || t('tray.altarBtn'))}">${esc(t('tray.altarBtn'))}</button>`
                    : `<button type="button" class="dice-tray-trigger ${canSearchHere ? 'is-ready' : ''}" id="btn-search-loc" ${canSearchHere ? '' : 'disabled'} title="${esc(searchDisabledReason || t('tray.searchBtn'))}">${esc(t('tray.searchBtn'))}</button>`
                }
                <div class="tray-target-line" title="${esc(currLocDef.effectDesc || currLocDef.checkLabel)}">
                  <span class="tray-target-dot" aria-hidden="true"></span>
                  <span>${esc(currLocDef.shortName)}・${esc(currLocDef.checkLabel)}</span>
                </div>
                ${state.lastRollSummary ? lastRollBadgeHtml : ''}
              </div>
            </div>

            <div class="piles-module">
              <div class="piles-row">
                <div class="pile-col">
                  ${
                    state.deck.length > 0
                      ? `<div class="deck-stack-wrap">
                          <div class="card-frame" data-zoom-src="${esc(CARD_IMAGES.cardBack)}" data-zoom-title="${esc(t('tray.deckZoom', { count: state.deck.length }))}" style="cursor:zoom-in;">
                            ${cardImgHtml(CARD_IMAGES.cardBack, t('tray.deckTitle'))}
                          </div>
                        </div>`
                      : `<div class="empty-pile-well">${esc(t('tray.deckEmpty'))}</div>`
                  }
                  <div class="pile-caption">${esc(t('tray.deckTitle'))}<span>${esc(t('tray.deckMeta', { count: state.deck.length, cur: state.deckExhaustCount, max: exhaustLimit }))}</span></div>
                </div>

                <div class="pile-col">
                  ${
                    topDiscardDef
                      ? `<div class="deck-stack-wrap">
                          <div class="card-frame" id="discard-top-card" data-zoom-src="${esc(topDiscardDef.image)}" data-zoom-title="${esc(t('tray.discardTopZoom', { name: topDiscardDef.name }))}" style="cursor:zoom-in;" title="${esc(topDiscardDef.name)}">
                            ${cardImgHtml(topDiscardDef.image, topDiscardDef.name)}
                          </div>
                        </div>`
                      : `<div class="empty-pile-well">${esc(t('tray.discardEmpty'))}</div>`
                  }
                  <div class="pile-caption">
                    ${esc(t('tray.discardTitle'))}<span>${esc(t('tray.discardMeta', { count: state.discardPile.length }))}</span>
                    ${
                      state.discardPile.length > 1
                        ? `<button type="button" class="pile-view-link" id="btn-view-discards">${esc(t('tray.viewDiscards'))}</button>`
                        : ''
                    }
                  </div>
                </div>
              </div>
            </div>

            <div class="log-module">
              <div class="log-list">${logsHtml}</div>
            </div>
          </aside>
        </div>

        <footer class="bottom-player-dock ${isMyTurn && state.phase === 'playing' ? 'my-turn-glow' : ''} ${shouldFlashBoardThisRender ? 'turn-flash' : ''}">
          <section class="dock-vitals">
            <div class="dock-portrait-wrap">
              ${renderAvatarHtml(dockPlayer, 'dock')}
              <span class="dock-clue-corner" title="${esc(t('dock.clues'))}">${SVG_ICONS.clue}</span>
            </div>
            <div class="dock-vitals-info">
              <div class="dock-name-row">
                <span class="dock-player-name">${esc(dockPlayer.name)}・${esc(dockRoleShort)}</span>
                <span class="dock-loc-chip">${esc(dockLocDef.shortName)}</span>
              </div>
              <div class="dock-stat-line">
                <span class="dock-stat-lbl">${esc(t('dock.hp'))} <strong>${dockPlayer.hp}/${dockPlayer.maxHp}</strong></span>
                <div class="hp-hearts-row">${hpHeartsHtml}</div>
              </div>
              <div class="dock-stat-line">
                <span class="dock-stat-lbl">${esc(t('dock.ap'))} <strong>${dockApShown}/${apBaseCount} AP</strong></span>
                <div class="ap-tokens-row">${apTokensHtml}</div>
              </div>
              <div class="dock-bottom-meta">
                <span class="dock-clues-stat">${esc(t('dock.clues'))} <strong>${dockPlayer.clues}</strong> ${SVG_ICONS.clue}</span>
                <span class="dock-hand-cap">${esc(t('dock.hand'))} <strong>${dockPlayer.hand.length}/${handLimit}</strong></span>
                ${
                  hasMultipleHumans && !isAiTurn
                    ? `<button type="button" class="btn-ghost btn-xxs" id="btn-toggle-hand">${esc(state.handHidden ? t('dock.showHand') : t('dock.hideHand'))}</button>`
                    : ''
                }
              </div>
              ${activeStatusTags.length > 0 ? `<div class="status-tags compact">${activeStatusTags.join('')}</div>` : ''}
            </div>
          </section>

          <section class="dock-identity" aria-label="${esc(t('dock.idTitle'))}">
            <div class="dock-id-title">${esc(t('dock.idTitle'))}</div>
            <div
              class="card-frame pb-id-card-frame"
              id="pb-id-card-frame"
              data-zoom-src="${esc(idCardDefaultSrc)}"
              data-zoom-title="${esc(idCardDefaultAlt)}"
              title="${esc(idCardDefaultAlt)}"
            >
              ${cardImgHtml(idCardDefaultSrc, idCardDefaultAlt)}
            </div>
            <div class="dock-id-btns">
              ${
                canHoldPeek && !dockPlayer.isCaptain
                  ? `<button type="button" class="dock-peek-btn" id="btn-hold-peek-id">${esc(t('dock.idHoldPeek'))}</button>`
                  : `<span class="pb-id-tag">${esc(dockPlayer.isCaptain ? t('dock.idPublicCap') : showAiDockBack ? t('dock.idAiSecret') : t('dock.idStage2'))}</span>`
              }
              ${
                !isOnline && state.players.some((p) => !p.isAI) && state.players.length > 1
                  ? `<button type="button" class="dock-modal-peek-btn" id="btn-secret-peek" title="${esc(t('dock.idModalTip'))}">🎭</button>`
                  : ''
              }
            </div>
          </section>

          <section class="dock-actions" aria-label="Actions">
            <button
              type="button"
              class="dock-action-btn ${canMoveAny ? (recommendMove ? 'is-ready is-recommended' : 'is-ready') : 'is-disabled-action'}"
              id="btn-act-move"
              ${canMoveAny ? '' : 'disabled'}
              title="${esc(canMoveAny ? t('act.tipMoveTargets', { targets: reachableLocs.map((id) => LOCATION_DEFS[id].shortName).join(locJoiner) }) : moveDisabledReason)}"
            ><span class="act-main">${esc(t('act.move'))}</span><span class="act-sub">${canMoveAny ? `(${esc(moveCostLabel)})` : esc(moveShortReason)}</span></button>

            ${secondSlotBtnHtml}
            ${thirdSlotBtnHtml}

            <button
              type="button"
              class="dock-action-btn is-end-turn ${isBlocked ? 'is-disabled-action' : 'is-ready'}"
              id="btn-end-turn"
              ${isBlocked ? 'disabled' : ''}
              title="${esc(isBlocked ? t('act.tipEndBlocked') : t('act.tipEndReady'))}"
            ><span class="act-main">${esc(t('act.endTurn'))}</span></button>

            <div class="dock-quota-note">
              ${
                isOnline && !isMyTurn && state.phase === 'playing'
                  ? `<span class="dock-waiting-ally">⏳ ${esc(t('net.waitingTurn', { name: active.name }))}</span>`
                  : t('act.quota', { cur: dockPlayer.cardsPlayedThisTurn })
              }
            </div>
          </section>

          <section class="dock-hand">
            <div class="hand-detail-strip" id="hand-detail-strip">${handDetailHtml}</div>
            <div class="hand-strip ${isFanned ? 'is-fanned' : ''}">${handHtml}</div>
          </section>
        </footer>
      </div>
    `;

    bindGameEvents(state);
    requestAnimationFrame(() => {
      drawMapRoutes(state);
      positionBoardPawns(state);
    });
    renderModals();
  }

  function bindGameEvents(state) {
    bindLangSwitchers(appEl);

    const roomPillBtn = document.getElementById('btn-topbar-room-pill');
    if (roomPillBtn && state.roomCode) {
      roomPillBtn.addEventListener('click', () => {
        SoundFX.playSoftClick();
        if (navigator.clipboard) navigator.clipboard.writeText(state.roomCode).catch(() => {});
        pushActionToast(`🌐 ${t('net.roomCodeLabel')}: ${state.roomCode} (${t('net.copied')})`, 'gold');
      });
    }

    // 手牌懸停／聚焦即時更新手牌詳情列（多語純文字效果說明）
    const handDetailEl = document.getElementById('hand-detail-strip');
    if (handDetailEl) {
      appEl.querySelectorAll('.hand-card-slot[data-hand-card-id]').forEach((slot) => {
        const showDetail = () => {
          const cid = slot.dataset.handCardId;
          const def = CARD_DEFS[cid];
          if (!def) return;
          uiState.hoveredHandCardId = cid;
          handDetailEl.innerHTML = `<strong class="hand-detail-name">${esc(def.name)}</strong><span class="hand-detail-sep">·</span><span class="hand-detail-summary">${esc(def.summary)}</span>`;
        };
        slot.addEventListener('mouseenter', showDetail);
        slot.addEventListener('focusin', showDetail);
      });
    }

    appEl.querySelectorAll('[data-loc-click]').forEach((el) => {
      el.addEventListener('click', (e) => {
        if (e.target.closest('[data-loc-zoom]')) return;
        const locId = el.dataset.locClick;
        const active = GameEngine.getActivePlayer();
        const isBlocked = Boolean(
          active.isAI || isTrayRolling || state.activeRoll || GameEngine.hasBlockingModal() || state.phase === 'ended'
        );
        if (!isBlocked && GameEngine.canMoveTo(active, locId).ok) {
          GameEngine.moveActivePlayer(locId);
        } else {
          openLightbox(LOCATION_DEFS[locId].image, `${LOCATION_DEFS[locId].number}. ${LOCATION_DEFS[locId].name}`);
        }
      });
    });

    appEl.querySelectorAll('[data-loc-zoom]').forEach((btn) => {
      btn.addEventListener('click', (e) => {
        e.stopPropagation();
        const locId = btn.dataset.locZoom;
        openLightbox(LOCATION_DEFS[locId].image, `${LOCATION_DEFS[locId].number}. ${LOCATION_DEFS[locId].name}`);
      });
    });

    appEl.querySelectorAll('.stage-board-card, .stage-plaque-title, #discard-top-card, .deck-stack-wrap .card-frame').forEach((el) => {
      el.addEventListener('click', () => {
        if (el.dataset.zoomSrc) openLightbox(el.dataset.zoomSrc, el.dataset.zoomTitle || '');
      });
    });

    appEl.querySelectorAll('[data-chapter-stage]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const sNum = Number(btn.dataset.chapterStage);
        const unlocked = Array.isArray(state.unlockedStages) ? state.unlockedStages : [state.stage];
        const gallery = unlocked.map((n) => ({
          src: STAGE_DEFS[n].image,
          title: STAGE_DEFS[n].name,
          subtitle: STAGE_DEFS[n].shortObjective(state.players.length),
        }));
        const idx = Math.max(0, unlocked.indexOf(sNum));
        SoundFX.playSoftClick();
        openLightbox(gallery[idx].src, gallery[idx].title, gallery, idx);
      });
    });

    const topbarClueBtn = document.getElementById('btn-topbar-clue-submit');
    if (topbarClueBtn) topbarClueBtn.addEventListener('click', () => openClueSubmitModal());

    const viewDiscardsBtn = document.getElementById('btn-view-discards');
    if (viewDiscardsBtn) {
      viewDiscardsBtn.addEventListener('click', () => {
        showDiscardHistoryModal = true;
        renderModals();
      });
    }

    const active = GameEngine.getActivePlayer();
    const holdBtn = document.getElementById('btn-hold-peek-id');
    const idFrame = document.getElementById('pb-id-card-frame');
    if (holdBtn && idFrame && active && active.roleId && !active.isAI) {
      const roleDef = ROLE_DEFS[active.roleId];
      const showReal = (e) => {
        e.preventDefault();
        const img = idFrame.querySelector('img');
        if (img) img.src = typeof I18N !== 'undefined' ? I18N.resolveCardImage(roleDef.image) : roleDef.image;
        idFrame.classList.add('peeking');
        holdBtn.textContent = `🎭 ${roleDef.name}`;
      };
      const hideReal = () => {
        const img = idFrame.querySelector('img');
        if (img) img.src = CARD_IMAGES.cardBack;
        idFrame.classList.remove('peeking');
        holdBtn.textContent = t('dock.idHoldPeek');
      };
      holdBtn.addEventListener('pointerdown', showReal);
      holdBtn.addEventListener('pointerup', hideReal);
      holdBtn.addEventListener('pointerleave', hideReal);
      holdBtn.addEventListener('pointercancel', hideReal);
    } else if (idFrame && active && active.isCaptain) {
      idFrame.addEventListener('click', () => openLightbox(CARD_IMAGES.role_captain, t('dock.idCapCard')));
    }

    appEl.querySelectorAll('[data-hand-zoom]').forEach((el) => {
      el.addEventListener('click', () => openLightbox(el.dataset.zoomSrc, el.dataset.zoomTitle || ''));
    });

    appEl.querySelectorAll('[data-zoom-btn-src]').forEach((btn) => {
      btn.addEventListener('click', () => openLightbox(btn.dataset.zoomBtnSrc, btn.dataset.zoomBtnTitle || ''));
    });

    appEl.querySelectorAll('[data-play-card]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const uid = btn.dataset.playCard;
        const currActive = GameEngine.getActivePlayer();
        const card = currActive.hand.find((c) => c.uid === uid);
        if (!card) return;
        const def = CARD_DEFS[card.cardId];
        if (def.requiresTarget) {
          uiState.targetPicker = { cardUid: uid, cardId: card.cardId };
          renderModals();
        } else {
          GameEngine.playActionCard(uid);
        }
      });
    });

    const triggerCurrentRoll = () => {
      const curr = GameEngine.getActivePlayer();
      const diceCount = curr.location === 'altar' ? 4 : 3;
      triggerDiceTrayRoll(diceCount);
    };

    const searchBtn = document.getElementById('btn-search-loc');
    if (searchBtn) searchBtn.addEventListener('click', triggerCurrentRoll);

    const diceWellEl = document.getElementById('dice-tray-well-click');
    if (diceWellEl && diceWellEl.classList.contains('is-clickable')) {
      diceWellEl.addEventListener('click', triggerCurrentRoll);
    }

    const actMoveBtn = document.getElementById('btn-act-move');
    if (actMoveBtn) {
      actMoveBtn.addEventListener('click', () => {
        const curr = GameEngine.getActivePlayer();
        const targets = LOCATION_ORDER.filter((id) => GameEngine.canMoveTo(curr, id).ok);
        if (targets.length === 1) {
          GameEngine.moveActivePlayer(targets[0]);
        } else if (targets.length > 1) {
          const joiner = typeof I18N !== 'undefined' && I18N.getLocale() === 'en' ? ', ' : '、';
          pushActionToast(
            t('act.toastPickLoc', { targets: targets.map((id) => LOCATION_DEFS[id].shortName).join(joiner) }),
            'gold'
          );
        }
      });
    }

    const actSearchBtn = document.getElementById('btn-act-search');
    if (actSearchBtn) actSearchBtn.addEventListener('click', () => triggerDiceTrayRoll(3));

    const actAltarBtn = document.getElementById('btn-act-altar');
    if (actAltarBtn) actAltarBtn.addEventListener('click', () => triggerDiceTrayRoll(4));

    const actPickupBtn = document.getElementById('btn-act-pickup');
    if (actPickupBtn) actPickupBtn.addEventListener('click', () => GameEngine.pickupDroppedClues());

    const actSubmitBtn = document.getElementById('btn-act-submit');
    if (actSubmitBtn) actSubmitBtn.addEventListener('click', () => openClueSubmitModal());

    ['btn-ai-fast-forward', 'btn-ai-fast-forward-board'].forEach((id) => {
      const el = document.getElementById(id);
      if (el) {
        el.addEventListener('click', () => {
          pushActionToast(t('act.toastFastForward'), 'gold');
          GameAI.fastForwardCurrentTurn();
        });
      }
    });

    const bgmBtn = document.getElementById('btn-toggle-bgm');
    if (bgmBtn) {
      bgmBtn.addEventListener('click', () => {
        SoundFX.toggleBgmMute();
      });
    }
    const ambBtn = document.getElementById('btn-toggle-amb');
    if (ambBtn) {
      ambBtn.addEventListener('click', () => {
        SoundFX.toggleAmbienceMute();
      });
    }
    const muteBtn = document.getElementById('btn-toggle-mute');
    if (muteBtn) {
      muteBtn.addEventListener('click', () => {
        SoundFX.toggleMute();
      });
    }

    const pickupBtn = document.getElementById('btn-pickup-dropped');
    if (pickupBtn) pickupBtn.addEventListener('click', () => GameEngine.pickupDroppedClues());

    const endTurnBtn = document.getElementById('btn-end-turn');
    if (endTurnBtn) endTurnBtn.addEventListener('click', () => GameEngine.requestEndTurn());

    const toggleHandBtn = document.getElementById('btn-toggle-hand');
    if (toggleHandBtn) toggleHandBtn.addEventListener('click', () => GameEngine.toggleHandHidden());

    const unhideBtn = document.getElementById('btn-unhide-hand');
    if (unhideBtn) unhideBtn.addEventListener('click', () => GameEngine.toggleHandHidden());

    const submitClueBtn = document.getElementById('btn-open-clue-submit');
    if (submitClueBtn) submitClueBtn.addEventListener('click', () => openClueSubmitModal());

    const secretPeekBtn = document.getElementById('btn-secret-peek');
    if (secretPeekBtn) {
      secretPeekBtn.addEventListener('click', () => {
        const firstHuman = state.players.find((p) => !p.isAI) || state.players[0];
        uiState.secretPeek = { step: 'select', playerId: firstHuman.id };
        renderModals();
      });
    }

    const rulesBtn = document.getElementById('btn-open-rules');
    if (rulesBtn) {
      rulesBtn.addEventListener('click', () => {
        openGameManual();
      });
    }

    const restartBtn = document.getElementById('btn-restart-game');
    if (restartBtn) {
      restartBtn.addEventListener('click', () => {
        const isOnlineMatch = Boolean(state && state.isRemote);
        if (confirm(isOnlineMatch ? t('net.leaveConfirm') : t('top.restartConfirm'))) {
          if (isOnlineMatch && typeof NetClient !== 'undefined') {
            NetClient.leaveRoom();
          }
          GameAI.stop();
          stopTrayRollAnim();
          clearStageFlipTimer();
          clearWeaknessUI({ clearObservers: true });
          closeGameManual();
          SoundFX.clearAllDucking();
          SoundFX.stopAmbience(1.2);
          lastFlippedStageKey = '';
          endingFlipViewedKey = '';
          fxRoot.innerHTML = '';
          prevPawnCoords = {};
          showDiscardHistoryModal = false;
          uiState.targetPicker = null;
          uiState.clueSubmitModal = false;
          uiState.secretPeek = null;
          uiState.rollCardDraft = null;
          uiState.hoveredHandCardId = null;
          currentScreen = 'setup';
          GameEngine.resetState();
        }
      });
    }
  }

  // 計算兩張卡邊框之間的精準箭頭起終點（箭頭清晰停在卡緣外側，不被卡圖遮住）
  function clipSegmentToBoxes(rectA, rectB, pad = 5) {
    const ax = rectA.cx;
    const ay = rectA.cy;
    const bx = rectB.cx;
    const by = rectB.cy;
    const dx = bx - ax;
    const dy = by - ay;

    const exitDist = (rect, vx, vy) => {
      const hw = rect.w / 2 + pad;
      const hh = rect.h / 2 + pad;
      const tx = vx !== 0 ? Math.abs(hw / vx) : Infinity;
      const ty = vy !== 0 ? Math.abs(hh / vy) : Infinity;
      return Math.min(tx, ty);
    };

    const t1 = exitDist(rectA, dx, dy);
    const t2 = exitDist(rectB, -dx, -dy);
    if (t1 + t2 >= 0.96) return null;

    return {
      x1: ax + dx * t1,
      y1: ay + dy * t1,
      x2: bx - dx * t2,
      y2: by - dy * t2,
    };
  }

  // 繪製古銅雙線箭頭與路徑中點微光提燈節點（完全對齊參考圖美學）
  function drawMapRoutes(state) {
    const stageEl = document.getElementById('map-stage');
    const svgEl = document.getElementById('map-routes-svg');
    if (!stageEl || !svgEl) return;

    const stageRect = stageEl.getBoundingClientRect();
    if (stageRect.width === 0) return;

    const boxes = {};
    for (const locId of LOCATION_ORDER) {
      const cardEl = stageEl.querySelector(`[data-loc-click="${locId}"]`);
      if (!cardEl) continue;
      const r = cardEl.getBoundingClientRect();
      boxes[locId] = {
        cx: r.left - stageRect.left + r.width / 2,
        cy: r.top - stageRect.top + r.height / 2,
        w: r.width,
        h: r.height,
      };
    }

    const active = GameEngine.getActivePlayer();
    const isBlocked = Boolean(
      active.isAI || isTrayRolling || state.activeRoll || GameEngine.hasBlockingModal() || state.phase === 'ended'
    );

    const defs = `
      <defs>
        <radialGradient id="routeLanternHalo" cx="50%" cy="50%" r="50%">
          <stop offset="0%" stop-color="#fff4c4" stop-opacity="1" />
          <stop offset="42%" stop-color="#e5b459" stop-opacity="0.72" />
          <stop offset="100%" stop-color="#c58c34" stop-opacity="0" />
        </radialGradient>
        <marker id="arrow-muted-end" markerWidth="8" markerHeight="8" refX="6.5" refY="4" orient="auto">
          <path d="M1,1.2 L7,4 L1,6.8 L2.4,4 Z" fill="rgba(197, 155, 95, 0.72)" />
        </marker>
        <marker id="arrow-muted-start" markerWidth="8" markerHeight="8" refX="1.5" refY="4" orient="auto">
          <path d="M7,1.2 L1,4 L7,6.8 L5.6,4 Z" fill="rgba(197, 155, 95, 0.72)" />
        </marker>
        <marker id="arrow-gold-end" markerWidth="9" markerHeight="9" refX="7" refY="4.5" orient="auto">
          <path d="M0.8,1 L8,4.5 L0.8,8 L2.6,4.5 Z" fill="#f3d28e" />
        </marker>
        <marker id="arrow-crimson-end" markerWidth="8" markerHeight="8" refX="6.5" refY="4" orient="auto">
          <path d="M1,1.2 L7,4 L1,6.8 L2.4,4 Z" fill="rgba(195, 76, 94, 0.85)" />
        </marker>
      </defs>
    `;

    const drawn = new Set();
    let paths = '';
    let lanterns = '';
    for (const locId of LOCATION_ORDER) {
      for (const adj of LOCATION_DEFS[locId].connections) {
        const key = [locId, adj].sort().join('--');
        if (drawn.has(key)) continue;
        drawn.add(key);

        let fromId = locId;
        let toId = adj;
        let cls = 'route-arrow-base';
        let markers = 'marker-start="url(#arrow-muted-start)" marker-end="url(#arrow-muted-end)"';
        let isReachableRoute = false;
        let isForbiddenRoute = false;

        if (!isBlocked && active.location === locId) {
          if (GameEngine.canMoveTo(active, adj).ok) {
            fromId = locId;
            toId = adj;
            cls = 'route-arrow-reachable';
            markers = 'marker-end="url(#arrow-gold-end)"';
            isReachableRoute = true;
          } else if (adj === 'attic' && active.isCaptain && state.players.length > 1) {
            fromId = locId;
            toId = adj;
            cls = 'route-arrow-forbidden';
            markers = 'marker-end="url(#arrow-crimson-end)"';
            isForbiddenRoute = true;
          }
        } else if (!isBlocked && active.location === adj) {
          if (GameEngine.canMoveTo(active, locId).ok) {
            fromId = adj;
            toId = locId;
            cls = 'route-arrow-reachable';
            markers = 'marker-end="url(#arrow-gold-end)"';
            isReachableRoute = true;
          } else if (locId === 'attic' && active.isCaptain && state.players.length > 1) {
            fromId = adj;
            toId = locId;
            cls = 'route-arrow-forbidden';
            markers = 'marker-end="url(#arrow-crimson-end)"';
            isForbiddenRoute = true;
          }
        }

        const seg = boxes[fromId] && boxes[toId] ? clipSegmentToBoxes(boxes[fromId], boxes[toId], 5) : null;
        if (!seg) continue;

        // 雙層復古路徑底線＋主線
        paths += `<line class="route-arrow-casing ${isReachableRoute ? 'is-gold' : ''}" x1="${seg.x1.toFixed(1)}" y1="${seg.y1.toFixed(1)}" x2="${seg.x2.toFixed(1)}" y2="${seg.y2.toFixed(1)}" />`;
        paths += `<line class="${cls}" x1="${seg.x1.toFixed(1)}" y1="${seg.y1.toFixed(1)}" x2="${seg.x2.toFixed(1)}" y2="${seg.y2.toFixed(1)}" ${markers} />`;

        // 中點小提燈光球（長度足夠時渲染）
        const dist = Math.hypot(seg.x2 - seg.x1, seg.y2 - seg.y1);
        if (dist >= 24 && !isForbiddenRoute) {
          const mx = (seg.x1 + seg.x2) / 2;
          const my = (seg.y1 + seg.y2) / 2;
          lanterns += `
            <g class="route-lantern-node ${isReachableRoute ? 'is-bright' : ''}" transform="translate(${mx.toFixed(1)}, ${my.toFixed(1)})">
              <circle r="${isReachableRoute ? 11 : 8}" fill="url(#routeLanternHalo)" />
              <rect x="-3.4" y="-4.8" width="6.8" height="8.6" rx="2.4" fill="rgba(42,33,22,0.88)" stroke="${isReachableRoute ? '#f3d28e' : '#9c7e4c'}" stroke-width="1" />
              <circle cy="-0.4" r="${isReachableRoute ? 2.5 : 1.9}" fill="${isReachableRoute ? '#fff2be' : '#e4b767'}" />
            </g>
          `;
        }
      }
    }

    // 若右側「3D6 搜證檢定／4D6 祭壇檢定」處於可檢定目標狀態，繪製細緻燈籠金高亮連結引導至右側檢定面板
    let targetLinkHtml = '';
    const activeBox = active && !active.dead && !active.escaped ? boxes[active.location] : null;
    const diceFooterEl = document.querySelector('.dice-tray-footer');
    if (activeBox && diceFooterEl) {
      const dfRect = diceFooterEl.getBoundingClientRect();
      const targetEndX = stageRect.width + 14;
      const targetEndY = Math.max(24, Math.min(stageRect.height - 24, dfRect.top + dfRect.height / 2 - stageRect.top));
      const startX = activeBox.cx + activeBox.w / 2 + 4;
      const startY = activeBox.cy;
      // 僅在目前位於最右側終局地點時以平滑弧線直連檢定區；其餘地點於右側邊緣顯示呼應金光導引弧，避免斜線穿過中間卡牌
      if (active.location === 'altar') {
        const ctrlX = (startX + targetEndX) / 2;
        targetLinkHtml = `
          <path class="route-check-link-glow" d="M ${startX.toFixed(1)} ${startY.toFixed(1)} Q ${ctrlX.toFixed(1)} ${startY.toFixed(1)}, ${targetEndX.toFixed(1)} ${targetEndY.toFixed(1)}" />
          <path class="route-check-link" d="M ${startX.toFixed(1)} ${startY.toFixed(1)} Q ${ctrlX.toFixed(1)} ${startY.toFixed(1)}, ${targetEndX.toFixed(1)} ${targetEndY.toFixed(1)}" />
        `;
      } else {
        const altarBox = boxes.altar;
        if (altarBox) {
          const bridgeStartX = altarBox.cx + altarBox.w / 2 + 8;
          const bridgeStartY = altarBox.cy;
          const ctrlX = (bridgeStartX + targetEndX) / 2;
          targetLinkHtml = `
            <path class="route-check-link-glow subtle" d="M ${bridgeStartX.toFixed(1)} ${bridgeStartY.toFixed(1)} Q ${ctrlX.toFixed(1)} ${bridgeStartY.toFixed(1)}, ${targetEndX.toFixed(1)} ${targetEndY.toFixed(1)}" />
            <path class="route-check-link subtle" d="M ${bridgeStartX.toFixed(1)} ${bridgeStartY.toFixed(1)} Q ${ctrlX.toFixed(1)} ${bridgeStartY.toFixed(1)}, ${targetEndX.toFixed(1)} ${targetEndY.toFixed(1)}" />
          `;
        }
      }
    }

    svgEl.innerHTML = defs + paths + targetLinkHtml + lanterns;
  }

  // 平滑定位並滑行調查員緊湊頭像徽章列（固定於所處地點卡底部，不遮擋頂部卡名與主插畫，亦不壓掉卡下線索徽章）
  function positionBoardPawns(state) {
    const stageEl = document.getElementById('map-stage');
    const layerEl = document.getElementById('board-tokens-layer');
    if (!stageEl || !layerEl) return;

    const stageRect = stageEl.getBoundingClientRect();
    if (stageRect.width === 0) return;

    const groups = {};
    for (const p of state.players) {
      if (p.dead || p.escaped) continue;
      if (!groups[p.location]) groups[p.location] = [];
      groups[p.location].push(p);
    }

    for (const [locId, group] of Object.entries(groups)) {
      const cardEl = stageEl.querySelector(`[data-loc-click="${locId}"]`);
      if (!cardEl) continue;
      const r = cardEl.getBoundingClientRect();
      const baseCx = r.left - stageRect.left + r.width / 2;
      // 固定於地點卡下半底緣（不遮擋卡片頂部標題，同時留出下方 .loc-under-strip 線索徽章空間）
      const baseCy = r.top - stageRect.top + r.height * 0.84;
      const count = group.length;
      const stepX = count <= 1 ? 0 : Math.min(31, (r.width + 26) / count);

      group.forEach((p, idx) => {
        const pawnEl = layerEl.querySelector(`[data-pawn-id="${p.id}"]`);
        if (!pawnEl) return;

        const colOffset = (idx - (count - 1) / 2) * stepX;
        const targetX = baseCx + colOffset;
        const targetY = baseCy;

        const prev = prevPawnCoords[p.id];
        if (prev && (Math.abs(prev.x - targetX) > 2 || Math.abs(prev.y - targetY) > 2)) {
          pawnEl.style.transition = 'none';
          pawnEl.style.transform = `translate3d(${prev.x.toFixed(1)}px, ${prev.y.toFixed(1)}px, 0) translate(-50%, -50%)`;
          void pawnEl.offsetWidth;
          pawnEl.classList.add('gliding');
          pawnEl.style.transition = 'transform 0.65s cubic-bezier(0.22, 1, 0.36, 1)';
          pawnEl.style.transform = `translate3d(${targetX.toFixed(1)}px, ${targetY.toFixed(1)}px, 0) translate(-50%, -50%)`;
          setTimeout(() => pawnEl.classList.remove('gliding'), 680);
        } else {
          pawnEl.style.transition = 'none';
          pawnEl.style.transform = `translate3d(${targetX.toFixed(1)}px, ${targetY.toFixed(1)}px, 0) translate(-50%, -50%)`;
        }

        prevPawnCoords[p.id] = { x: targetX, y: targetY };
      });
    }
  }

  window.addEventListener('resize', () => {
    const s = GameEngine.getState();
    if (s && currentScreen === 'game') {
      drawMapRoutes(s);
      positionBoardPawns(s);
    }
  });

  function openClueSubmitModal() {
    const req = GameEngine.canSubmitStageClues();
    if (!req) return;
    const active = GameEngine.getActivePlayer();
    const declinedSet = new Set(GameEngine.getDeclinedClueDonorsThisRound(active.id));
    const living = GameEngine.getLivingActivePlayers();
    // 優先使用發起者自己的線索，不足部分才由未拒絕的隊友補足
    const eligible = living.filter((p) => p.id === active.id || !declinedSet.has(p.id));
    const ordered = [...eligible].sort((a, b) => {
      if (a.id === active.id) return -1;
      if (b.id === active.id) return 1;
      return b.clues - a.clues;
    });

    const contrib = {};
    let rem = req.needed;
    for (const p of ordered) {
      const take = Math.min(p.clues, rem);
      contrib[p.id] = take;
      rem -= take;
    }

    // 若未拒絕的隊友線索總和不足以湊齊，仍開啟分配器清楚標示已拒絕者供玩家檢視或取消
    const otherClueHolders = ordered.filter((p) => p.id !== active.id && p.clues > 0);
    const totalEligibleClues = ordered.reduce((s, p) => s + p.clues, 0);

    // 若發起者自身線索不足，且只有唯一合法分攤方案（只有 1 位隊友有線索或總和剛好等於需求），直接彈出羊皮紙「隊友線索索取要求」！
    if (rem === 0 && active.clues < req.needed && (otherClueHolders.length === 1 || totalEligibleClues === req.needed)) {
      GameEngine.requestStageClueSubmission(contrib);
      return;
    }

    // 若發起者獨自持有足夠線索，預設全部由自己獻上，仍讓玩家可在分配器確認或調整
    uiState.clueContributions = contrib;
    uiState.clueSubmitModal = true;
    renderModals();
  }

  // ================================
  // 彈窗渲染（模組化封裝：關閉時必清遮罩與 pointer-events，嚴防黑屏或卡死）
  // ================================
  function renderModals() {
    const state = GameEngine.getState();
    syncWeaknessRevealUI(state);
    if (!state) {
      clearStageFlipTimer();
      modalRoot.innerHTML = '';
      aiSupportRoot.innerHTML = '';
      SoundFX.setDucking('modal', false);
      return;
    }

    if (state.phase === 'ended') {
      aiSupportRoot.innerHTML = '';
      SoundFX.setDucking('modal', false);
      renderEndingModal(state);
      return;
    }

    if (state.pendingModals.length > 0) {
      aiSupportRoot.innerHTML = '';
      const m = state.pendingModals[0];
      if (m.type !== 'stage') clearStageFlipTimer();
      SoundFX.setDucking('modal', true);
      if (m.type === 'clue_request') return renderClueRequestModal(state);
      if (m.type === 'turn_handoff') return renderTurnHandoffModal(state, m);
      if (m.type === 'stage') return renderStageModal(state, m);
      if (m.type === 'ergot_discard') return renderErgotDiscardModal(state, m);
      if (m.type === 'inn_peek') return renderInnPeekModal(state, m);
      if (m.type === 'townhall_heal') return renderTownhallHealModal(state, m);
      if (m.type === 'belltower_choice') return renderBelltowerChoiceModal(state, m);
      if (m.type === 'discard_excess') return renderDiscardExcessModal(state, m);
    }

    clearStageFlipTimer();

    if (state.weaknessReveal && isLocalDrawerForWeakness(state.weaknessReveal)) {
      aiSupportRoot.innerHTML = '';
      modalRoot.innerHTML = '';
      SoundFX.setDucking('modal', false);
      return;
    }

    if (state.activeRoll) {
      const roller = GameEngine.getPlayer(state.activeRoll.playerId);
      const isRemoteOtherRoll = Boolean(state.isRemote && state.mySeatId && state.activeRoll.playerId !== state.mySeatId);
      if ((roller && roller.isAI) || isRemoteOtherRoll) {
        // AI 或遠端隊友擲骰絕不彈出全螢幕大視窗遮擋版圖！
        modalRoot.innerHTML = '';
        SoundFX.setDucking('modal', false);
        const mySeat = isRemoteOtherRoll ? GameEngine.getPlayer(state.mySeatId) : null;
        const canISupport = isRemoteOtherRoll
          ? Boolean(mySeat && !mySeat.dead && !mySeat.escaped && mySeat.hand.some((c) => c.cardId === 'help_support'))
          : GameAI.hasHumanSupportForActiveRoll(state);
        if (canISupport) {
          renderAiSupportFloat(state);
        } else {
          renderAiRollCompactRibbon(state);
        }
        return;
      }
      aiSupportRoot.innerHTML = '';
      SoundFX.setDucking('modal', true);
      renderRollModal(state);
      return;
    }

    aiSupportRoot.innerHTML = '';
    if (uiState.targetPicker) {
      SoundFX.setDucking('modal', true);
      return renderTargetPickerModal(state);
    }
    if (uiState.clueSubmitModal) {
      SoundFX.setDucking('modal', true);
      return renderClueSubmitModal(state);
    }
    if (uiState.secretPeek) {
      SoundFX.setDucking('modal', true);
      return renderSecretPeekModal(state);
    }
    if (showDiscardHistoryModal) {
      SoundFX.setDucking('modal', true);
      return renderDiscardHistoryModal(state);
    }

    SoundFX.setDucking('modal', false);
    modalRoot.innerHTML = '';
  }

  function renderAiRollCompactRibbon(state) {
    const roll = state.activeRoll;
    if (!roll) {
      aiSupportRoot.innerHTML = '';
      return;
    }
    const roller = GameEngine.getPlayer(roll.playerId);
    const locDef = LOCATION_DEFS[roll.locationId];
    const ev = GameEngine.evaluateRoll(roll);
    aiSupportRoot.innerHTML = `
      <div class="ai-roll-ribbon ${ev.pass ? 'pass' : 'fail'}">
        <div class="ai-roll-ribbon-head">
          <span class="ai-pulse-dot"></span>
          <strong>🤖 ${esc(roller.name)}</strong>
          <span>${esc(locDef.shortName)} · ${roll.kind === 'altar' ? '4D6' : '3D6'}</span>
        </div>
        <div class="ai-roll-ribbon-dice">
          ${roll.dice.map((d) => `<span class="mini-die-chip">${d}</span>`).join('')}
          <span class="ai-roll-sum">${
            ev.jackpotAutoPass
              ? esc(t('roll.jackpotHeadline'))
              : `${ev.totalSum} ${ev.pass ? t('roll.aiRibbonPass') : t('roll.aiRibbonFail')}`
          }</span>
        </div>
      </div>
    `;
  }

  function renderAiSupportFloat(state) {
    const roll = state.activeRoll;
    if (!roll) {
      aiSupportRoot.innerHTML = '';
      return;
    }
    const roller = GameEngine.getPlayer(roll.playerId);
    const locDef = LOCATION_DEFS[roll.locationId];
    const ev = GameEngine.evaluateRoll(roll);
    const draft = uiState.rollCardDraft;

    const supportOptions = [];
    for (const mate of GameEngine.getLivingActivePlayers()) {
      if (mate.id === roller.id || mate.isAI) continue;
      for (const c of mate.hand) {
        if (c.cardId === 'help_support') {
          supportOptions.push({ owner: mate, card: c });
        }
      }
    }

    if (supportOptions.length === 0) {
      renderAiRollCompactRibbon(state);
      return;
    }

    const activeSup =
      (draft && supportOptions.find((x) => x.card.uid === draft.cardUid)) || supportOptions[0];
    const selectedDieIdx = draft && draft.selectedDice && draft.selectedDice[0] != null ? draft.selectedDice[0] : 0;

    aiSupportRoot.innerHTML = `
      <aside class="ai-support-float-card" role="region" aria-label="${esc(t('roll.aiSupKicker'))}">
        <div class="ai-sup-head">
          <span class="ai-sup-kicker">${esc(t('roll.aiSupKicker'))}</span>
          <span class="ai-sup-loc">${esc(roller.name)}・${esc(locDef.shortName)}</span>
        </div>

        <div class="ai-sup-dice-row">
          ${roll.dice
            .map(
              (val, idx) => `
            <button
              type="button"
              class="ai-sup-die ${selectedDieIdx === idx ? 'selected' : ''}"
              data-aisup-die="${idx}"
            >${val}<small>#${idx + 1}</small></button>
          `
            )
            .join('')}
          <div class="ai-sup-verdict ${ev.pass ? 'pass' : 'fail'}">
            <strong>${ev.jackpotAutoPass ? '6-6-6' : ev.totalSum}</strong>
            <span>${ev.jackpotAutoPass ? esc(t('roll.aiSupJackpot')) : ev.pass ? esc(t('roll.aiSupPass')) : esc(t('roll.aiSupFail'))}</span>
          </div>
        </div>

        <div class="ai-sup-cond">${esc(ev.conditionText)}</div>

        <div class="ai-sup-owner-row">
          <span>${esc(t('roll.aiSupHolder'))}</span>
          ${
            supportOptions.length > 1
              ? supportOptions
                  .map(
                    (opt) => `
                  <button
                    type="button"
                    class="btn-sm ${opt.card.uid === activeSup.card.uid ? 'btn-gold' : 'btn-ghost'}"
                    data-aisup-pick="${esc(opt.card.uid)}"
                    data-aisup-owner="${opt.owner.id}"
                  >${esc(opt.owner.name)}</button>
                `
                  )
                  .join('')
              : `<strong style="color:${activeSup.owner.color};">${esc(activeSup.owner.name)}</strong> (${esc(CARD_DEFS.help_support.name)})`
          }
        </div>

        <div class="ai-sup-actions">
          <button type="button" class="btn-gold btn-sm" id="btn-aisup-plus2">${esc(t('roll.aiSupPlus2'))}</button>
          <button type="button" class="btn-crimson btn-sm" id="btn-aisup-minus2">${esc(t('roll.aiSupMinus2'))}</button>
          <button type="button" class="btn-gold btn-sm" id="btn-aisup-reroll">${esc(t('roll.aiSupReroll', { n: selectedDieIdx + 1 }))}</button>
        </div>

        <button type="button" class="btn-ghost btn-sm ai-sup-skip-btn" id="btn-aisup-skip">
          ${esc(t('roll.aiSupSkip'))}
        </button>
      </aside>
    `;

    aiSupportRoot.querySelectorAll('[data-aisup-die]').forEach((btn) => {
      btn.addEventListener('click', () => {
        uiState.rollCardDraft = {
          ownerId: activeSup.owner.id,
          cardUid: activeSup.card.uid,
          cardId: 'help_support',
          selectedDice: [Number(btn.dataset.aisupDie)],
        };
        renderAiSupportFloat(GameEngine.getState());
      });
    });

    aiSupportRoot.querySelectorAll('[data-aisup-pick]').forEach((btn) => {
      btn.addEventListener('click', () => {
        uiState.rollCardDraft = {
          ownerId: btn.dataset.aisupOwner,
          cardUid: btn.dataset.aisupPick,
          cardId: 'help_support',
          selectedDice: [selectedDieIdx],
        };
        renderAiSupportFloat(GameEngine.getState());
      });
    });

    const applySup = (payload) => {
      SoundFX.playSoftClick();
      const ok = GameEngine.applyRollCard(activeSup.owner.id, activeSup.card.uid, payload);
      if (ok) uiState.rollCardDraft = null;
    };
    document.getElementById('btn-aisup-plus2').addEventListener('click', () => applySup({ mode: 'plus2' }));
    document.getElementById('btn-aisup-minus2').addEventListener('click', () => applySup({ mode: 'minus2' }));
    document.getElementById('btn-aisup-reroll').addEventListener('click', () => applySup({ mode: 'reroll', dieIndex: selectedDieIdx }));
    document.getElementById('btn-aisup-skip').addEventListener('click', () => {
      SoundFX.playSoftClick();
      uiState.rollCardDraft = null;
      GameAI.skipHumanSupportAndContinue();
    });
  }

  function renderDiscardHistoryModal(state) {
    const cards = [...state.discardPile].reverse();
    const gallery = cards.map((c) => {
      const def = CARD_DEFS[c.cardId];
      return { src: def.image, title: def.name, subtitle: def.summary };
    });
    modalRoot.innerHTML = `
      <div class="modal-backdrop">
        <div class="modal-box" style="max-width:740px;">
          <div class="modal-header">
            <h2 class="modal-title">${esc(t('modal.discardTitle', { n: cards.length }))}</h2>
            <button type="button" class="btn-ghost btn-sm" id="btn-close-discards-top">${esc(t('codex.close'))}</button>
          </div>
          <div class="card-choice-row" style="justify-content:flex-start;">
            ${cards
              .map((c, idx) => {
                const def = CARD_DEFS[c.cardId];
                return `
                  <div class="card-choice-option" style="width:128px;">
                    <div class="card-frame" data-discard-zoom-idx="${idx}" data-zoom-src="${esc(def.image)}" data-zoom-title="${esc(def.name)}">
                      ${cardImgHtml(def.image, def.name)}
                    </div>
                    <div style="font-size:11.5px;color:var(--parchment-dim);text-align:center;">${esc(def.name)}</div>
                  </div>
                `;
              })
              .join('')}
          </div>
          <div class="modal-footer">
            <button type="button" class="btn-gold" id="btn-close-discards">${esc(t('modal.close'))}</button>
          </div>
        </div>
      </div>
    `;
    modalRoot.querySelectorAll('[data-discard-zoom-idx]').forEach((el) => {
      el.addEventListener('click', () => {
        const idx = Number(el.dataset.discardZoomIdx);
        openLightbox(gallery[idx].src, gallery[idx].title, gallery, idx);
      });
    });
    const closeFn = () => {
      showDiscardHistoryModal = false;
      renderModals();
    };
    document.getElementById('btn-close-discards').addEventListener('click', closeFn);
    document.getElementById('btn-close-discards-top').addEventListener('click', closeFn);
  }

  function renderTurnHandoffModal(state, m) {
    const nextP = GameEngine.getPlayer(m.nextPlayerId);
    const fullNextName = `${nextP.isCaptain ? '👑 ' : ''}${esc(nextP.name)}`;
    modalRoot.innerHTML = `
      <div class="modal-backdrop">
        <div class="modal-box" style="max-width:440px;text-align:center;">
          <div class="modal-header" style="justify-content:center;">
            <h2 class="modal-title">${esc(t('modal.handoffTitle'))}</h2>
          </div>
          <div style="display:flex;flex-direction:column;align-items:center;gap:14px;">
            <div class="card-frame" style="width:130px;">
              ${cardImgHtml(CARD_IMAGES.cardBack, t('modal.handoffTitle'))}
            </div>
            <p style="margin:0;color:var(--parchment-dim);">
              ${t('modal.handoffDesc', { color: nextP.color, name: fullNextName })}
            </p>
          </div>
          <div class="modal-footer" style="justify-content:center;">
            <button type="button" class="btn-gold" id="btn-confirm-handoff">${esc(t('modal.handoffBtn', { name: nextP.name }))}</button>
          </div>
        </div>
      </div>
    `;
    document.getElementById('btn-confirm-handoff').addEventListener('click', () => GameEngine.confirmTurnHandoff());
  }

  function renderClueRequestModal(state) {
    const reqObj = state.clueRequest;
    if (!reqObj || !reqObj.currentDonor) {
      modalRoot.innerHTML = '';
      return;
    }
    const initiator = GameEngine.getPlayer(reqObj.initiatorId);
    const donor = GameEngine.getPlayer(reqObj.currentDonor.playerId);
    const askAmt = reqObj.currentDonor.amount;
    if (!initiator || !donor) {
      GameEngine.cancelClueRequest();
      return;
    }

    const totalAsked = reqObj.approvedDonors.length + reqObj.pendingDonors.length;
    const currentStep = reqObj.approvedDonors.length + 1;
    const isAiDonor = Boolean(donor.isAI);

    modalRoot.innerHTML = `
      <div class="modal-backdrop clue-req-backdrop">
        <div class="parchment-request-box" role="dialog" aria-modal="true" aria-label="${esc(t('clue.reqTitle'))}">
          <span class="parch-pin tl" aria-hidden="true">◆</span>
          <span class="parch-pin tr" aria-hidden="true">◆</span>
          <span class="parch-pin bl" aria-hidden="true">◆</span>
          <span class="parch-pin br" aria-hidden="true">◆</span>

          <div class="parch-req-header">
            <h2>${esc(t('clue.reqTitle'))}</h2>
            <div class="parch-divider" aria-hidden="true"></div>
          </div>

          <div class="parch-req-emblems" aria-hidden="true">
            <span class="parch-emblem-ico">${SVG_ICONS.eye}</span>
            <span class="parch-emblem-ico">${SVG_ICONS.scroll}</span>
          </div>

          <div class="parch-req-body">
            <p class="parch-req-question">
              ${t('clue.reqQuestion', { amt: askAmt })}
            </p>
            <div class="parch-req-meta">
              <span>${t('clue.reqInitiator', { name: esc(initiator.name) })}</span>
              <span>|</span>
              <span>${t('clue.reqDonor', { name: `${isAiDonor ? '🤖 ' : ''}${esc(donor.name)}`, clues: donor.clues })}</span>
            </div>
            ${
              totalAsked > 1
                ? `<div class="parch-req-step">${esc(t('clue.reqStep', { cur: currentStep, total: totalAsked }))}</div>`
                : ''
            }
          </div>

          ${
            isAiDonor
              ? `
                <div class="parch-ai-wait">
                  <span class="ai-pulse-dot"></span>
                  <span>${esc(t('clue.reqAiWait', { name: donor.name }))}</span>
                </div>
                <div class="parch-req-actions single">
                  <button type="button" class="btn-parchment-decline" id="btn-clue-req-cancel">${esc(t('clue.cancel'))}</button>
                </div>
              `
              : `
                <div class="parch-req-actions">
                  <button type="button" class="btn-parchment-accept" id="btn-clue-req-accept">${esc(t('clue.accept'))}</button>
                  <button type="button" class="btn-parchment-decline" id="btn-clue-req-decline">${esc(t('clue.decline'))}</button>
                </div>
              `
          }
        </div>
      </div>
    `;

    const acceptBtn = document.getElementById('btn-clue-req-accept');
    if (acceptBtn) {
      acceptBtn.addEventListener('click', () => {
        SoundFX.playClueAccept();
        modalRoot.innerHTML = '';
        GameEngine.respondClueRequest(true);
      });
    }

    const declineBtn = document.getElementById('btn-clue-req-decline');
    if (declineBtn) {
      declineBtn.addEventListener('click', () => {
        SoundFX.playClueDecline();
        modalRoot.innerHTML = '';
        GameEngine.respondClueRequest(false, '已婉拒提供');
      });
    }

    const cancelBtn = document.getElementById('btn-clue-req-cancel');
    if (cancelBtn) {
      cancelBtn.addEventListener('click', () => {
        SoundFX.playSoftClick();
        modalRoot.innerHTML = '';
        GameEngine.cancelClueRequest();
      });
    }
  }

  function mount3DStoryFlipModal({
    flipKey,
    kicker,
    title,
    objective,
    frontSrc,
    frontAlt,
    buttonLabel,
    tone = 'gold',
    onContinue,
  }) {
    clearStageFlipTimer();

    const alreadyFlipped = lastFlippedStageKey === flipKey;
    const sparksHtml = Array.from({ length: 12 }, (_, i) => {
      const ang = (i / 12) * 360;
      const dist = 54 + (i % 3) * 14;
      const delay = (i * 0.22).toFixed(2);
      const size = i % 2 === 0 ? 5 : 3.5;
      return `<span class="flip-spark" style="--spark-ang:${ang}deg;--spark-dist:${dist}%;--spark-delay:${delay}s;--spark-size:${size}px;"></span>`;
    }).join('');

    modalRoot.innerHTML = `
      <div class="modal-backdrop story-flip-backdrop ${tone === 'crimson' ? 'tone-crimson' : 'tone-gold'}" id="story-flip-backdrop">
        <div class="story-flip-stage" role="dialog" aria-modal="true" aria-label="${esc(title)}">
          <div class="story-flip-kicker ${alreadyFlipped ? 'is-visible' : ''}" id="story-flip-kicker">${esc(kicker)}</div>

          <div class="story-flip-scene">
            <div class="flip-gold-aura ${tone === 'crimson' ? 'crimson' : ''}" aria-hidden="true"></div>
            <div class="flip-sparks-ring" aria-hidden="true">${sparksHtml}</div>

            <div class="story-flip-card ${alreadyFlipped ? 'is-flipped' : ''}" id="story-flip-card">
              <div class="flip-face flip-back card-frame">
                ${cardImgHtml(CARD_IMAGES.cardBack, t('dock.idBackCard'))}
              </div>
              <div class="flip-face flip-front card-frame">
                ${cardImgHtml(frontSrc, frontAlt)}
                <span class="flip-sheen" aria-hidden="true"></span>
              </div>
            </div>
          </div>

          <div class="story-flip-info ${alreadyFlipped ? 'is-visible' : ''}" id="story-flip-info">
            <h2 class="story-flip-title">${esc(title)}</h2>
            <p class="story-flip-objective">${esc(objective)}</p>
            <div class="story-flip-actions">
              <button type="button" class="btn-gold story-continue-btn" id="btn-story-continue">
                ${esc(buttonLabel)}
              </button>
              <button type="button" class="btn-ghost btn-sm" id="btn-story-zoom">
                ${esc(t('modal.zoomArt'))}
              </button>
            </div>
          </div>
        </div>
      </div>
    `;

    const cardEl = document.getElementById('story-flip-card');
    const infoEl = document.getElementById('story-flip-info');
    const kickerEl = document.getElementById('story-flip-kicker');

    const triggerFlip = () => {
      clearStageFlipTimer();
      lastFlippedStageKey = flipKey;
      if (cardEl && !cardEl.classList.contains('is-flipped')) {
        SoundFX.playCardFlip();
        cardEl.classList.add('is-flipped');
      }
      if (infoEl) infoEl.classList.add('is-visible');
      if (kickerEl) kickerEl.classList.add('is-visible');
    };

    if (!alreadyFlipped) {
      stageFlipTimer = setTimeout(triggerFlip, 520);
    }

    if (cardEl) {
      cardEl.addEventListener('click', () => {
        if (!cardEl.classList.contains('is-flipped')) {
          triggerFlip();
        } else {
          openLightbox(frontSrc, frontAlt);
        }
      });
    }

    const zoomBtn = document.getElementById('btn-story-zoom');
    if (zoomBtn) {
      zoomBtn.addEventListener('click', () => openLightbox(frontSrc, frontAlt));
    }

    const contBtn = document.getElementById('btn-story-continue');
    if (contBtn) {
      contBtn.addEventListener('click', () => {
        clearStageFlipTimer();
        SoundFX.playSoftClick();
        modalRoot.innerHTML = '';
        onContinue();
      });
    }
  }

  function renderStageModal(state, m) {
    const def = STAGE_DEFS[m.stage];
    const soundKey = `stage-${m.stage}-${state.round}`;
    if (lastPlayedModalSoundKey !== soundKey) {
      lastPlayedModalSoundKey = soundKey;
      SoundFX.playStageTransition();
    }

    mount3DStoryFlipModal({
      flipKey: `stage-${m.stage}-${state.round}`,
      kicker: def.kicker || t('map.stageTag', { n: m.stage }),
      title: def.name,
      objective: def.shortObjective(state.players.length),
      frontSrc: def.image,
      frontAlt: def.name,
      buttonLabel: t('modal.continue'),
      tone: 'gold',
      onContinue: () => GameEngine.dismissStageModal(),
    });
  }

  function renderErgotDiscardModal(state, m) {
    const p = GameEngine.getPlayer(m.playerIds[0]);
    if (p.isAI) {
      modalRoot.innerHTML = '';
      return;
    }
    modalRoot.innerHTML = `
      <div class="modal-backdrop">
        <div class="modal-box">
          <div class="modal-header">
            <h2 class="modal-title crimson">${esc(t('modal.ergotTitle'))}</h2>
          </div>
          <p style="margin:0;color:var(--parchment-dim);">
            ${t('modal.ergotDesc', { color: p.color, name: esc(p.name) })}
          </p>
          <div class="card-choice-row">
            ${p.hand
              .map((c) => {
                const def = CARD_DEFS[c.cardId];
                return `
                  <div class="card-choice-option" style="width:140px;">
                    <div class="card-frame" data-zoom-src="${esc(def.image)}" data-zoom-title="${esc(def.name)}">
                      ${cardImgHtml(def.image, def.name)}
                    </div>
                    <button type="button" class="btn-crimson btn-sm" style="width:100%;" data-ergot-pick="${esc(c.uid)}">${esc(t('modal.ergotBtn'))}</button>
                  </div>
                `;
              })
              .join('')}
          </div>
        </div>
      </div>
    `;
    modalRoot.querySelectorAll('[data-ergot-pick]').forEach((btn) => {
      btn.addEventListener('click', () => GameEngine.resolveErgotDiscard(p.id, btn.dataset.ergotPick));
    });
    modalRoot.querySelectorAll('[data-zoom-src]').forEach((el) => {
      el.addEventListener('click', () => openLightbox(el.dataset.zoomSrc, el.dataset.zoomTitle));
    });
  }

  function renderInnPeekModal(state, m) {
    const p = GameEngine.getPlayer(m.playerId);
    if (p.isAI) {
      modalRoot.innerHTML = '';
      return;
    }
    modalRoot.innerHTML = `
      <div class="modal-backdrop">
        <div class="modal-box" style="max-width:560px;">
          <div class="modal-header">
            <h2 class="modal-title">${esc(t('modal.innTitle'))}</h2>
          </div>
          <p style="margin:0;color:var(--parchment-dim);">
            ${t('modal.innDesc', { name: esc(p.name) })}
          </p>
          <div class="card-choice-row">
            ${m.cards
              .map((c) => {
                const def = CARD_DEFS[c.cardId];
                return `
                  <div class="card-choice-option">
                    <div class="card-frame" data-zoom-src="${esc(def.image)}" data-zoom-title="${esc(def.name)}">
                      ${cardImgHtml(def.image, def.name)}
                    </div>
                    <button type="button" class="btn-gold" style="width:100%;" data-inn-keep="${esc(c.uid)}">${esc(t('modal.innKeep', { card: def.name }))}</button>
                  </div>
                `;
              })
              .join('')}
          </div>
        </div>
      </div>
    `;
    modalRoot.querySelectorAll('[data-inn-keep]').forEach((btn) => {
      btn.addEventListener('click', () => GameEngine.resolveInnPeek(btn.dataset.innKeep));
    });
    modalRoot.querySelectorAll('[data-zoom-src]').forEach((el) => {
      el.addEventListener('click', () => openLightbox(el.dataset.zoomSrc, el.dataset.zoomTitle));
    });
  }

  function renderTownhallHealModal(state, m) {
    const p = GameEngine.getPlayer(m.playerId);
    if (p.isAI) {
      modalRoot.innerHTML = '';
      return;
    }
    const living = GameEngine.getLivingActivePlayers();
    modalRoot.innerHTML = `
      <div class="modal-backdrop">
        <div class="modal-box" style="max-width:520px;">
          <div class="modal-header">
            <h2 class="modal-title">${esc(t('modal.thTitle'))}</h2>
            <span class="stat-chip">${t('modal.thRemain', { n: m.remaining })}</span>
          </div>
          <p style="margin:0;color:var(--parchment-dim);">
            ${esc(t('modal.thDesc'))}
          </p>
          <div class="choice-grid">
            ${living
              .map(
                (target) => `
              <button type="button" class="btn-gold" data-th-heal="${target.id}">
                💚 ${target.isCaptain ? '👑' : ''}${target.isAI ? '🤖' : ''}${esc(target.name)} (HP ${target.hp}/${target.maxHp} · ${esc(LOCATION_DEFS[target.location].shortName)})
              </button>
            `
              )
              .join('')}
          </div>
          <div class="modal-footer">
            <button type="button" class="btn-ghost" id="btn-skip-th-heal">${esc(t('modal.thSkip'))}</button>
          </div>
        </div>
      </div>
    `;
    modalRoot.querySelectorAll('[data-th-heal]').forEach((btn) => {
      btn.addEventListener('click', () => GameEngine.resolveTownhallHeal(btn.dataset.thHeal));
    });
    document.getElementById('btn-skip-th-heal').addEventListener('click', () => GameEngine.skipTownhallHeal());
  }

  function renderBelltowerChoiceModal(state, m) {
    const p = GameEngine.getPlayer(m.playerId);
    if (p.isAI) {
      modalRoot.innerHTML = '';
      return;
    }
    modalRoot.innerHTML = `
      <div class="modal-backdrop">
        <div class="modal-box" style="max-width:480px;">
          <div class="modal-header">
            <h2 class="modal-title">${esc(t('modal.btTitle'))}</h2>
          </div>
          <p style="margin:0;color:var(--parchment-dim);">
            ${esc(t('modal.btDesc', { name: p.name }))}
          </p>
          <div class="choice-grid" style="flex-direction:column;">
            <button type="button" class="btn-gold" id="btn-bt-move">${esc(t('modal.btMove'))}</button>
            <button type="button" class="btn-gold" id="btn-bt-heal">${esc(t('modal.btHeal'))}</button>
          </div>
        </div>
      </div>
    `;
    document.getElementById('btn-bt-move').addEventListener('click', () => GameEngine.resolveBelltowerChoice('freemove'));
    document.getElementById('btn-bt-heal').addEventListener('click', () => GameEngine.resolveBelltowerChoice('heal'));
  }

  function renderDiscardExcessModal(state, m) {
    const p = GameEngine.getPlayer(m.playerId);
    if (p.isAI) {
      modalRoot.innerHTML = '';
      return;
    }
    const reasonText = m.reason && typeof I18N !== 'undefined' ? I18N.translatePhrase(m.reason) : m.reason;
    modalRoot.innerHTML = `
      <div class="modal-backdrop">
        <div class="modal-box">
          <div class="modal-header">
            <h2 class="modal-title">🃏 ${reasonText ? esc(reasonText) : esc(t('modal.excessTitle'))}</h2>
            <span class="stat-chip">${t('modal.excessRemain', { n: m.required })}</span>
          </div>
          <p style="margin:0;color:var(--parchment-dim);">
            ${esc(t('modal.excessDesc', { name: p.name, cur: p.hand.length, max: GameEngine.getHandLimit(p) }))}
          </p>
          <div class="card-choice-row">
            ${p.hand
              .map((c) => {
                const def = CARD_DEFS[c.cardId];
                return `
                  <div class="card-choice-option" style="width:140px;">
                    <div class="card-frame" data-zoom-src="${esc(def.image)}" data-zoom-title="${esc(def.name)}">
                      ${cardImgHtml(def.image, def.name)}
                    </div>
                    <button type="button" class="btn-crimson btn-sm" style="width:100%;" data-excess-discard="${esc(c.uid)}">${esc(t('modal.excessBtn'))}</button>
                  </div>
                `;
              })
              .join('')}
          </div>
        </div>
      </div>
    `;
    modalRoot.querySelectorAll('[data-excess-discard]').forEach((btn) => {
      btn.addEventListener('click', () => GameEngine.resolveExcessDiscard(p.id, btn.dataset.excessDiscard));
    });
    modalRoot.querySelectorAll('[data-zoom-src]').forEach((el) => {
      el.addEventListener('click', () => openLightbox(el.dataset.zoomSrc, el.dataset.zoomTitle));
    });
  }

  // ================================
  // 擲骰結果與調整視窗
  // ================================
  function renderRollModal(state) {
    const roll = state.activeRoll;
    const roller = GameEngine.getPlayer(roll.playerId);
    const locDef = LOCATION_DEFS[roll.locationId];
    const ev = GameEngine.evaluateRoll(roll);
    const draft = uiState.rollCardDraft;

    // 收集可由真人操作的卡片（若擲骰者為真人，列出自己可打的卡＋其他真人隊友的臨場支援；若為 AI，僅列出真人隊友的臨場支援）
    const usableCards = [];
    if (!roller.isAI && roller.cardsPlayedThisTurn < 3 && !roller.dead) {
      for (const c of roller.hand) {
        if (CARD_DEFS[c.cardId].timing === 'roll') {
          usableCards.push({ owner: roller, card: c, isSelf: true });
        }
      }
    }
    for (const mate of GameEngine.getLivingActivePlayers()) {
      if (mate.id === roller.id || mate.isAI) continue;
      for (const c of mate.hand) {
        if (c.cardId === 'help_support') {
          usableCards.push({ owner: mate, card: c, isSelf: false });
        }
      }
    }

    const diceHtml = roll.dice
      .map((val, idx) => {
        const isSel = draft && draft.selectedDice.includes(idx);
        return `
          <div class="die-tile ${isSel ? 'selected' : ''}" data-select-die="${idx}" title="#${idx + 1}">
            <span>${val}</span>
            <small>#${idx + 1}</small>
          </div>
        `;
      })
      .join('');

    let draftPanelHtml = '';
    if (draft) {
      const def = CARD_DEFS[draft.cardId];
      const owner = GameEngine.getPlayer(draft.ownerId);
      if (draft.cardId === 'dice_intuition') {
        const chosen = draft.selectedDice[0];
        draftPanelHtml = `
          <div class="roll-subpanel">
            <div>${t('roll.draftIntuition', { name: esc(def.name) })}</div>
            <div class="choice-grid">
              <button type="button" class="btn-gold" id="btn-roll-int-minus" ${chosen == null ? 'disabled' : ''}>
                -1 (${chosen != null ? `${roll.dice[chosen]} → ${roll.dice[chosen] === 1 ? 6 : roll.dice[chosen] - 1}` : esc(t('roll.draftPickDie'))})
              </button>
              <button type="button" class="btn-gold" id="btn-roll-int-plus" ${chosen == null ? 'disabled' : ''}>
                +1 (${chosen != null ? `${roll.dice[chosen]} → ${roll.dice[chosen] === 6 ? 1 : roll.dice[chosen] + 1}` : esc(t('roll.draftPickDie'))})
              </button>
              <button type="button" class="btn-ghost" id="btn-roll-draft-cancel">${esc(t('roll.cancelDraft'))}</button>
            </div>
          </div>
        `;
      } else if (draft.cardId === 'dice_double') {
        const ready = draft.selectedDice.length === 2;
        draftPanelHtml = `
          <div class="roll-subpanel">
            <div>${t('roll.draftDouble', { name: esc(def.name) })}</div>
            <div class="choice-grid">
              <button type="button" class="btn-gold" id="btn-roll-double-apply" ${ready ? '' : 'disabled'}>${esc(t('roll.draftDoubleBtn', { n: draft.selectedDice.length }))}</button>
              <button type="button" class="btn-ghost" id="btn-roll-draft-cancel">${esc(t('roll.cancelDraft'))}</button>
            </div>
          </div>
        `;
      } else if (draft.cardId === 'dice_flip') {
        const chosen = draft.selectedDice[0];
        draftPanelHtml = `
          <div class="roll-subpanel">
            <div>${t('roll.draftFlip', { name: esc(def.name) })}</div>
            <div class="choice-grid">
              <button type="button" class="btn-gold" id="btn-roll-flip-opp" ${chosen == null ? 'disabled' : ''}>
                ${chosen != null ? esc(t('roll.draftFlipOpp', { from: roll.dice[chosen], to: 7 - roll.dice[chosen] })) : esc(t('roll.draftPickDie'))}
              </button>
              <button type="button" class="btn-gold" id="btn-roll-flip-reroll" ${chosen == null ? 'disabled' : ''}>${esc(t('roll.draftFlipReroll'))}</button>
              <button type="button" class="btn-ghost" id="btn-roll-draft-cancel">${esc(t('roll.cancelDraft'))}</button>
            </div>
          </div>
        `;
      } else if (draft.cardId === 'dice_allin') {
        draftPanelHtml = `
          <div class="roll-subpanel">
            <div>${t('roll.draftAllin', { name: esc(def.name) })}</div>
            <div class="choice-grid">
              <button type="button" class="btn-crimson" id="btn-roll-allin-apply">${esc(t('roll.draftAllinBtn'))}</button>
              <button type="button" class="btn-ghost" id="btn-roll-draft-cancel">${esc(t('roll.cancelDraft'))}</button>
            </div>
          </div>
        `;
      } else if (draft.cardId === 'help_support') {
        const chosen = draft.selectedDice[0];
        draftPanelHtml = `
          <div class="roll-subpanel">
            <div>${t('roll.draftSupport', { name: esc(def.name), owner: esc(owner.name) })}</div>
            <div class="choice-grid">
              <button type="button" class="btn-gold" id="btn-roll-sup-plus2">${esc(t('roll.draftSupPlus2'))}</button>
              <button type="button" class="btn-crimson" id="btn-roll-sup-minus2">${esc(t('roll.draftSupMinus2'))}</button>
              <button type="button" class="btn-gold" id="btn-roll-sup-reroll" ${chosen == null ? 'disabled' : ''}>
                ${chosen != null ? esc(t('roll.draftSupReroll', { n: chosen + 1 })) : esc(t('roll.draftSupPick'))}
              </button>
              <button type="button" class="btn-ghost" id="btn-roll-draft-cancel">${esc(t('roll.cancelDraft'))}</button>
            </div>
          </div>
        `;
      }
    }

    const cardsStripHtml =
      usableCards.length === 0
        ? `<div style="font-size:12.5px;color:var(--parchment-dim);">${esc(t('roll.noCards'))}</div>`
        : `<div class="roll-cards-strip">
            ${usableCards
              .map(({ owner, card, isSelf }) => {
                const def = CARD_DEFS[card.cardId];
                const isSelected = draft && draft.cardUid === card.uid;
                return `
                  <div class="roll-card-item">
                    <div
                      class="card-frame ${isSelected ? 'selected' : ''}"
                      data-roll-pick-card="${esc(card.uid)}"
                      data-roll-owner="${owner.id}"
                      data-zoom-src="${esc(def.image)}"
                      data-zoom-title="${esc(def.name)}"
                      title="${esc(def.name)} — ${esc(def.summary)}"
                    >
                      ${cardImgHtml(def.image, def.name)}
                    </div>
                    <button
                      type="button"
                      class="btn-sm ${isSelected ? 'btn-gold' : 'btn-ghost'}"
                      style="width:100%;"
                      data-roll-pick-card="${esc(card.uid)}"
                      data-roll-owner="${owner.id}"
                    >
                      ${isSelf ? esc(t('roll.btnUse')) : esc(t('roll.btnSupport', { name: owner.name }))}
                    </button>
                  </div>
                `;
              })
              .join('')}
          </div>`;

    const isJackpotNow = ev.jackpot || roll.rawDice.filter((d) => d === 6).length >= 3;
    const rollToneCls = isJackpotNow ? 'is-jackpot' : ev.pass ? 'is-pass' : 'is-fail';
    const rawBonusStr =
      roll.sumBonus !== 0
        ? t('roll.rawBonus', { raw: ev.rawSum, sign: roll.sumBonus > 0 ? '+' : '', bonus: roll.sumBonus })
        : '';

    modalRoot.innerHTML = `
      <div class="modal-backdrop">
        <div class="modal-box roll-modal ${rollToneCls}">
          <div class="modal-header">
            <h2 class="modal-title">${SVG_ICONS.dice} ${esc(locDef.name)} · ${esc(roll.kind === 'altar' ? t('roll.altarTitle') : t('roll.searchTitle'))}</h2>
            <span class="stat-chip">${esc(t('roll.roller'))}<strong>${roller.isAI ? '🤖 ' : ''}${esc(roller.name)}</strong></span>
          </div>

          <div class="dice-stage">
            <div class="dice-row">${diceHtml}</div>

            <div class="roll-verdict ${ev.pass ? 'pass' : 'fail'}">
              <div style="font-size:15px;font-weight:700;color:${ev.jackpotAutoPass ? 'var(--gold-bright)' : ev.pass ? '#bfe3ca' : '#f2b7be'};">
                ${
                  ev.jackpotAutoPass
                    ? esc(t('roll.jackpotHeadline'))
                    : esc(
                        t('roll.sumVerdict', {
                          total: ev.totalSum,
                          bonus: rawBonusStr,
                          status: ev.pass ? t('roll.passText') : t('roll.failText'),
                        })
                      )
                }
              </div>
              <div style="font-size:12.5px;color:var(--parchment-dim);margin-top:4px;">
                ${esc(t('roll.condLabel', { cond: ev.conditionText }))}
              </div>
              ${ev.bonusNote ? `<div style="font-size:12.5px;color:var(--gold-bright);margin-top:4px;">★ ${esc(ev.bonusNote)}</div>` : ''}
              ${
                ev.jackpot || roll.rawDice.filter((d) => d === 6).length >= 3
                  ? `<div style="font-size:13px;color:var(--gold-bright);font-weight:700;margin-top:5px;">${esc(t('roll.jackpotBonusLine'))}</div>`
                  : ''
              }
            </div>

            ${
              roll.modifiersLog.length > 0
                ? `<div style="font-size:12px;color:var(--gold-bright);background:rgba(197,155,95,0.08);padding:8px 10px;border-radius:6px;">
                    ${esc(t('roll.appliedMods', { mods: roll.modifiersLog.map((m) => I18N.translatePhrase(m)).join(' / ') }))}
                  </div>`
                : ''
            }

            ${draftPanelHtml}

            <div>
              <div class="setup-section-label" style="margin-bottom:6px;">
                ${
                  roller.isAI && usableCards.length > 0
                    ? esc(t('roll.aiIntervenePrompt'))
                    : esc(t('roll.humanModPrompt', { used: roller.cardsPlayedThisTurn }))
                }
              </div>
              ${cardsStripHtml}
            </div>
          </div>

          <div class="modal-footer">
            ${
              roller.isAI
                ? `<button type="button" class="btn-gold" id="btn-ai-continue-roll">${esc(t('roll.btnAiContinue'))}</button>`
                : `<button type="button" class="btn-gold" id="btn-resolve-roll">
                    ${esc(
                      ev.jackpotAutoPass
                        ? t('roll.btnResolveJackpot')
                        : ev.pass
                        ? t('roll.btnResolvePass')
                        : t('roll.btnResolveFail')
                    )}
                  </button>`
            }
          </div>
        </div>
      </div>
    `;

    modalRoot.querySelectorAll('[data-select-die]').forEach((tile) => {
      tile.addEventListener('click', () => {
        if (!uiState.rollCardDraft) return;
        const idx = Number(tile.dataset.selectDie);
        const d = uiState.rollCardDraft;
        if (d.cardId === 'dice_double') {
          if (d.selectedDice.includes(idx)) {
            d.selectedDice = d.selectedDice.filter((i) => i !== idx);
          } else if (d.selectedDice.length < 2) {
            d.selectedDice.push(idx);
          } else {
            d.selectedDice = [d.selectedDice[1], idx];
          }
        } else {
          d.selectedDice = [idx];
        }
        renderModals();
      });
    });

    modalRoot.querySelectorAll('[data-roll-pick-card]').forEach((el) => {
      el.addEventListener('click', () => {
        const uid = el.dataset.rollPickCard;
        const ownerId = el.dataset.rollOwner;
        const owner = GameEngine.getPlayer(ownerId);
        const card = owner.hand.find((c) => c.uid === uid);
        if (!card) return;
        uiState.rollCardDraft = { ownerId, cardUid: uid, cardId: card.cardId, selectedDice: [] };
        renderModals();
      });
    });

    const cancelDraft = document.getElementById('btn-roll-draft-cancel');
    if (cancelDraft) {
      cancelDraft.addEventListener('click', () => {
        uiState.rollCardDraft = null;
        renderModals();
      });
    }

    const bindApply = (id, getPayload) => {
      const btn = document.getElementById(id);
      if (!btn) return;
      btn.addEventListener('click', () => {
        const d = uiState.rollCardDraft;
        if (!d) return;
        const ok = GameEngine.applyRollCard(d.ownerId, d.cardUid, getPayload(d));
        if (ok) uiState.rollCardDraft = null;
      });
    };

    bindApply('btn-roll-int-minus', (d) => ({ dieIndex: d.selectedDice[0], delta: -1, wrap: true }));
    bindApply('btn-roll-int-plus', (d) => ({ dieIndex: d.selectedDice[0], delta: +1, wrap: true }));
    bindApply('btn-roll-double-apply', (d) => ({ dieIndices: d.selectedDice }));
    bindApply('btn-roll-flip-opp', (d) => ({ dieIndex: d.selectedDice[0], mode: 'opposite' }));
    bindApply('btn-roll-flip-reroll', (d) => ({ dieIndex: d.selectedDice[0], mode: 'reroll' }));
    bindApply('btn-roll-allin-apply', () => ({}));
    bindApply('btn-roll-sup-plus2', () => ({ mode: 'plus2' }));
    bindApply('btn-roll-sup-minus2', () => ({ mode: 'minus2' }));
    bindApply('btn-roll-sup-reroll', (d) => ({ mode: 'reroll', dieIndex: d.selectedDice[0] }));

    const resolveBtn = document.getElementById('btn-resolve-roll');
    if (resolveBtn) {
      resolveBtn.addEventListener('click', () => {
        uiState.rollCardDraft = null;
        // 立即清除遮罩與 pointer-events，避免結算後殘留黑屏或卡死
        modalRoot.innerHTML = '';
        SoundFX.setDucking('modal', false);
        GameEngine.resolveActiveRoll();
      });
    }

    const aiContinueBtn = document.getElementById('btn-ai-continue-roll');
    if (aiContinueBtn) {
      aiContinueBtn.addEventListener('click', () => {
        uiState.rollCardDraft = null;
        modalRoot.innerHTML = '';
        SoundFX.setDucking('modal', false);
        GameAI.aiStepRoll(GameEngine.getState());
      });
    }
  }

  function renderTargetPickerModal(state) {
    const { cardUid, cardId } = uiState.targetPicker;
    const def = CARD_DEFS[cardId];
    const living = GameEngine.getLivingActivePlayers();

    modalRoot.innerHTML = `
      <div class="modal-backdrop">
        <div class="modal-box" style="max-width:540px;">
          <div class="modal-header">
            <h2 class="modal-title">${esc(t('modal.targetTitle', { card: def.name }))}</h2>
          </div>
          <div class="modal-card-showcase" style="grid-template-columns:160px 1fr;">
            <div class="card-frame" data-zoom-src="${esc(def.image)}" data-zoom-title="${esc(def.name)}" id="tp-img">
              ${cardImgHtml(def.image, def.name)}
            </div>
            <div style="display:flex;flex-direction:column;gap:10px;">
              <p style="margin:0;color:var(--parchment-dim);font-size:13.5px;">${esc(def.summary)}</p>
              <div style="font-size:12.5px;color:var(--gold);">${esc(t('modal.targetPrompt'))}</div>
              <div class="choice-grid" style="flex-direction:column;">
                ${living
                  .map((p) => {
                    const hasNeg = p.visionDistorted || p.apPenaltyNext > 0 || state.lockdownRoundsLeft > 0;
                    if (cardId === 'help_dispel' && hasNeg) {
                      return `
                        <div style="display:flex;gap:6px;flex-wrap:wrap;">
                          <button type="button" class="btn-gold btn-sm" data-pick-target="${p.id}" data-extra="shield">
                            ${esc(t('modal.targetShield', { name: p.name }))}
                          </button>
                          <button type="button" class="btn-gold btn-sm" data-pick-target="${p.id}" data-extra="cleanse">
                            ${esc(t('modal.targetCleanse', { name: p.name }))}
                          </button>
                        </div>
                      `;
                    }
                    return `
                      <button type="button" class="btn-gold" data-pick-target="${p.id}">
                        ${p.isCaptain ? '👑 ' : ''}${p.isAI ? '🤖 ' : ''}${esc(p.name)} (HP ${p.hp}/${p.maxHp} · ${esc(LOCATION_DEFS[p.location].shortName)})
                      </button>
                    `;
                  })
                  .join('')}
              </div>
            </div>
          </div>
          <div class="modal-footer">
            <button type="button" class="btn-ghost" id="btn-cancel-tp">${esc(t('modal.cancel'))}</button>
          </div>
        </div>
      </div>
    `;

    document.getElementById('tp-img').addEventListener('click', () => openLightbox(def.image, def.name));
    document.getElementById('btn-cancel-tp').addEventListener('click', () => {
      uiState.targetPicker = null;
      renderModals();
    });
    modalRoot.querySelectorAll('[data-pick-target]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const targetId = btn.dataset.pickTarget;
        const extra = btn.dataset.extra || null;
        uiState.targetPicker = null;
        GameEngine.playActionCard(cardUid, targetId, extra);
      });
    });
  }

  function renderClueSubmitModal(state) {
    const req = GameEngine.canSubmitStageClues();
    if (!req) {
      uiState.clueSubmitModal = false;
      modalRoot.innerHTML = '';
      return;
    }

    const active = GameEngine.getActivePlayer();
    const declinedSet = new Set(GameEngine.getDeclinedClueDonorsThisRound(active.id));
    const living = GameEngine.getLivingActivePlayers();
    const currentSum = Object.values(uiState.clueContributions).reduce((a, b) => a + (Number(b) || 0), 0);
    const asksOtherTeammates = Object.entries(uiState.clueContributions).some(
      ([pid, amt]) => pid !== active.id && (Number(amt) || 0) > 0
    );

    modalRoot.innerHTML = `
      <div class="modal-backdrop">
        <div class="modal-box" style="max-width:500px;">
          <div class="modal-header">
            <h2 class="modal-title">📜 ${esc(req.label)}</h2>
          </div>
          <p style="margin:0;color:var(--parchment-dim);font-size:13px;line-height:1.55;">
            ${t('clue.submitDesc', { needed: req.needed })}
            ${
              asksOtherTeammates
                ? `<br/><span style="color:var(--gold-bright);">${esc(t('clue.submitAskNote'))}</span>`
                : ''
            }
          </p>
          <div style="display:flex;flex-direction:column;gap:8px;">
            ${living
              .map((p) => {
                const isDeclined = p.id !== active.id && declinedSet.has(p.id);
                const val = isDeclined ? 0 : uiState.clueContributions[p.id] || 0;
                return `
                  <div class="clue-contrib-row ${isDeclined ? 'is-declined' : ''}">
                    <span>
                      ${p.isCaptain ? '👑 ' : ''}${p.isAI ? '🤖 ' : ''}${esc(p.name)}${esc(t('clue.held', { clues: p.clues }))}
                      ${p.id === active.id ? `<small style="color:var(--gold-bright);">${esc(t('clue.initiatorTag'))}</small>` : ''}
                      ${isDeclined ? `<small style="color:#f2b7be;">${esc(t('clue.declinedTag'))}</small>` : ''}
                    </span>
                    <div class="clue-stepper">
                      <button type="button" class="btn-sm" data-clue-step="${p.id}" data-delta="-1" ${val <= 0 || isDeclined ? 'disabled' : ''}>-</button>
                      <strong style="min-width:22px;text-align:center;">${val}</strong>
                      <button type="button" class="btn-sm" data-clue-step="${p.id}" data-delta="1" ${val >= p.clues || isDeclined ? 'disabled' : ''}>+</button>
                    </div>
                  </div>
                `;
              })
              .join('')}
          </div>
          <div style="text-align:right;font-size:13px;color:${currentSum === req.needed ? '#bfe3ca' : '#f2b7be'};">
            ${t('clue.allocated', { cur: currentSum, needed: req.needed })}
          </div>
          <div class="modal-footer">
            <button type="button" class="btn-ghost" id="btn-cancel-clue">${esc(t('modal.cancel'))}</button>
            <button type="button" class="btn-gold" id="btn-confirm-clue" ${currentSum === req.needed ? '' : 'disabled'}>
              ${esc(asksOtherTeammates ? t('clue.btnAskTeammates') : t('clue.btnConfirmSubmit'))}
            </button>
          </div>
        </div>
      </div>
    `;

    modalRoot.querySelectorAll('[data-clue-step]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const pid = btn.dataset.clueStep;
        const delta = Number(btn.dataset.delta);
        const p = GameEngine.getPlayer(pid);
        const next = Math.max(0, Math.min(p.clues, (uiState.clueContributions[pid] || 0) + delta));
        uiState.clueContributions[pid] = next;
        renderModals();
      });
    });

    document.getElementById('btn-cancel-clue').addEventListener('click', () => {
      uiState.clueSubmitModal = false;
      modalRoot.innerHTML = '';
      renderModals();
    });

    document.getElementById('btn-confirm-clue').addEventListener('click', () => {
      SoundFX.playSoftClick();
      const contribCopy = { ...uiState.clueContributions };
      uiState.clueSubmitModal = false;
      modalRoot.innerHTML = '';
      GameEngine.requestStageClueSubmission(contribCopy);
    });
  }

  function renderSecretPeekModal(state) {
    const peek = uiState.secretPeek;
    const target = GameEngine.getPlayer(peek.playerId);
    const viewablePlayers = state.players.filter((p) => !p.isAI || p.isCaptain);

    if (peek.step === 'select') {
      modalRoot.innerHTML = `
        <div class="modal-backdrop">
          <div class="modal-box" style="max-width:460px;">
            <div class="modal-header">
              <h2 class="modal-title">${esc(t('modal.peekTitle'))}</h2>
            </div>
            <p style="margin:0;color:var(--parchment-dim);font-size:13px;">
              ${esc(t('modal.peekDesc'))}
            </p>
            <div class="choice-grid" style="flex-direction:column;">
              ${viewablePlayers
                .map(
                  (p) => `
                <button type="button" class="btn-gold" data-peek-select="${p.id}">
                  ${p.isCaptain ? '👑 ' : ''}${p.isAI ? '🤖 ' : ''}${esc(p.name)} ${esc(p.isCaptain ? t('modal.peekCapTag') : state.identitiesDealt ? t('modal.peekSecretTag') : t('modal.peekWaitTag'))}
                </button>
              `
                )
                .join('')}
            </div>
            <div class="modal-footer">
              <button type="button" class="btn-ghost" id="btn-close-peek">${esc(t('modal.close'))}</button>
            </div>
          </div>
        </div>
      `;
      modalRoot.querySelectorAll('[data-peek-select]').forEach((btn) => {
        btn.addEventListener('click', () => {
          uiState.secretPeek = { step: 'confirm', playerId: btn.dataset.peekSelect };
          renderModals();
        });
      });
      document.getElementById('btn-close-peek').addEventListener('click', () => {
        uiState.secretPeek = null;
        renderModals();
      });
      return;
    }

    if (peek.step === 'confirm') {
      modalRoot.innerHTML = `
        <div class="modal-backdrop">
          <div class="modal-box" style="max-width:430px;text-align:center;">
            <div class="modal-header" style="justify-content:center;">
              <h2 class="modal-title">${esc(t('modal.peekConfirmTitle'))}</h2>
            </div>
            <div style="display:flex;flex-direction:column;align-items:center;gap:14px;">
              <div class="card-frame" style="width:140px;">
                ${cardImgHtml(CARD_IMAGES.cardBack, t('dock.idBackCard'))}
              </div>
              <p style="margin:0;color:var(--parchment-dim);">
                ${t('modal.peekConfirmDesc', { color: target.color, name: esc(target.name) })}
              </p>
            </div>
            <div class="modal-footer" style="justify-content:center;">
              <button type="button" class="btn-ghost" id="btn-back-peek">${esc(t('modal.back'))}</button>
              <button type="button" class="btn-gold" id="btn-reveal-peek">${esc(t('modal.peekRevealBtn'))}</button>
            </div>
          </div>
        </div>
      `;
      document.getElementById('btn-back-peek').addEventListener('click', () => {
        uiState.secretPeek = { step: 'select', playerId: target.id };
        renderModals();
      });
      document.getElementById('btn-reveal-peek').addEventListener('click', () => {
        uiState.secretPeek = { step: 'reveal', playerId: target.id };
        renderModals();
      });
      return;
    }

    const roleDef = target.roleId ? ROLE_DEFS[target.roleId] : null;
    const canEscapeNow = GameEngine.canChroniclerEscape(target);
    const chroniclerNeed = GameEngine.getChroniclerClueThreshold();

    modalRoot.innerHTML = `
      <div class="modal-backdrop">
        <div class="modal-box" style="max-width:580px;">
          <div class="modal-header">
            <h2 class="modal-title">${esc(t('modal.peekOf', { name: target.name }))}</h2>
          </div>
          ${
            roleDef
              ? `<div class="modal-card-showcase" style="grid-template-columns:210px 1fr;">
                  <div class="card-frame" data-zoom-src="${esc(roleDef.image)}" data-zoom-title="${esc(roleDef.name)}" id="peek-role-img">
                    ${cardImgHtml(roleDef.image, roleDef.name)}
                  </div>
                  <div style="display:flex;flex-direction:column;gap:10px;">
                    <div style="font-family:var(--font-serif);font-size:18px;color:var(--gold-bright);">${esc(roleDef.name)}</div>
                    <p style="margin:0;font-size:13.5px;color:var(--parchment);line-height:1.65;">${esc(roleDef.goalSummary)}</p>
                    ${
                      target.roleId === 'role_chronicler'
                        ? `<div class="setup-meta-note">
                            ${t('modal.peekChroniclerNote', { clues: target.clues, need: chroniclerNeed })}
                          </div>`
                        : ''
                    }
                    ${
                      canEscapeNow
                        ? `<button type="button" class="btn-crimson" id="btn-chronicler-escape">
                            ${esc(t('modal.peekEscapeBtn', { clues: target.clues }))}
                          </button>`
                        : ''
                    }
                  </div>
                </div>`
              : `<p style="margin:0;color:var(--parchment-dim);">${esc(t('modal.peekNotYet'))}</p>`
          }
          <div class="modal-footer">
            <button type="button" class="btn-gold" id="btn-hide-peek">${esc(t('modal.peekHideBtn'))}</button>
          </div>
        </div>
      </div>
    `;

    const imgEl = document.getElementById('peek-role-img');
    if (imgEl && roleDef) imgEl.addEventListener('click', () => openLightbox(roleDef.image, roleDef.name));

    const escBtn = document.getElementById('btn-chronicler-escape');
    if (escBtn) {
      escBtn.addEventListener('click', () => {
        if (confirm(t('modal.peekEscapeConfirm'))) {
          uiState.secretPeek = null;
          GameEngine.executeChroniclerEscape();
        }
      });
    }
    document.getElementById('btn-hide-peek').addEventListener('click', () => {
      uiState.secretPeek = null;
      renderModals();
    });
  }

  // ================================
  // 獨立「遊戲說明書」抽屜／彈窗元件
  // 與故事翻牌、線索索取、弱點牌展示完全分離；關閉或按 ESC 必清空遮罩與 pointer-events
  // ================================
  function getManualConstants() {
    const state = GameEngine.getState();
    const playerCount = state ? state.players.length : setupState.playerCount;
    const deckSize = playerCount === 1 ? 37 : 49;
    const exhaustLimit = playerCount <= 2 ? 1 : 2;
    const stageClueReq = playerCount * 2;
    const realistHpThreshold = playerCount * 3;
    const chroniclerThreshold = state ? GameEngine.getChroniclerClueThreshold() : Math.floor(5 - playerCount / 2);

    return {
      playerCount,
      locationCount: LOCATION_ORDER.length,
      stageCount: Object.keys(STAGE_DEFS).length,
      endingCount: Object.keys(ENDING_DEFS).length,
      cardAssetTotal: 39,
      captainHp: 8,
      investigatorHp: 6,
      baseHandLimit: 3,
      defaultAp: 2,
      maxActivePlays: 3,
      deckSize,
      exhaustLimit,
      stageClueReq,
      altarClueCost: 2,
      altarApCost: 1,
      realistHpThreshold,
      chroniclerThreshold,
      startLocationName: LOCATION_DEFS.hospital.name,
      atticName: LOCATION_DEFS.attic.name,
      altarName: LOCATION_DEFS.altar.name,
    };
  }

  function openGameManual(tabId = null) {
    SoundFX.playSoftClick();
    if (tabId && ['quickstart', 'clues', 'weakness', 'full'].includes(tabId)) {
      manualState.activeTab = tabId;
    }
    manualState.open = true;
    manualRoot.classList.add('is-open');
    manualRoot.style.pointerEvents = '';
    // 開啟說明書僅壓低 BGM 音量（ducking），絕不換曲
    SoundFX.setDucking('manual', true);
    renderManualDrawer();
  }

  function closeGameManual() {
    manualState.open = false;
    manualRoot.classList.remove('is-open');
    // 立刻清空獨立容器、pointer-events 與 ducking 狀態，確保絕不殘留遮罩或音訊鎖
    manualRoot.innerHTML = '';
    manualRoot.style.pointerEvents = 'none';
    SoundFX.setDucking('manual', false);
  }

  function buildDossierLeftPageHtml(C) {
    const stage1Img = STAGE_DEFS[1].image;
    const stage1Title = STAGE_DEFS[1].name;
    const cardBackImg = CARD_IMAGES.cardBack;
    const tweakImg = CARD_DEFS.dice_intuition.image;
    const weakImg = CARD_DEFS.weak_burn.image;

    const investigatorSvg = `
      <svg class="dossier-sketch-svg investigator" viewBox="0 0 64 74" fill="none" aria-hidden="true">
        <ellipse cx="34" cy="68" rx="16" ry="3.5" fill="rgba(56,42,28,0.22)"/>
        <path d="M22 14c4-5 16-5 20 0l4 2c-5 2-23 2-28 0l4-2z" fill="#5b4938" stroke="#2c2117" stroke-width="1.6"/>
        <circle cx="32" cy="21" r="5" fill="#d7c29f" stroke="#2c2117" stroke-width="1.5"/>
        <path d="M23 30c3-4 15-4 18 0l5 22H18l5-22z" fill="#988267" stroke="#2c2117" stroke-width="1.6" stroke-linejoin="round"/>
        <path d="M27 29l5 9 5-9" stroke="#2c2117" stroke-width="1.4"/>
        <path d="M26 52l-3 14M38 52l4 14" stroke="#2c2117" stroke-width="2.4" stroke-linecap="round"/>
        <rect x="11" y="42" width="10" height="12" rx="1.5" fill="#6b5038" stroke="#2c2117" stroke-width="1.4"/>
        <path d="M14 42v-2.5c0-1 4-1 4 0V42" stroke="#2c2117" stroke-width="1.3"/>
      </svg>`;

    const diceSvg = `
      <svg class="dossier-sketch-svg die" viewBox="0 0 68 68" fill="none" aria-hidden="true">
        <polygon points="34,7 58,19 34,31 10,19" fill="#e6d9be" stroke="#2f2318" stroke-width="1.8" stroke-linejoin="round"/>
        <polygon points="10,19 34,31 34,59 10,47" fill="#c9b898" stroke="#2f2318" stroke-width="1.8" stroke-linejoin="round"/>
        <polygon points="58,19 34,31 34,59 58,47" fill="#b4a07f" stroke="#2f2318" stroke-width="1.8" stroke-linejoin="round"/>
        <circle cx="34" cy="19" r="2.2" fill="#2b2016"/>
        <circle cx="24" cy="19" r="1.9" fill="#2b2016"/>
        <circle cx="44" cy="19" r="1.9" fill="#2b2016"/>
        <circle cx="17" cy="30" r="2.1" fill="#2b2016"/>
        <circle cx="27" cy="36" r="2.1" fill="#2b2016"/>
        <circle cx="22" cy="40" r="2.1" fill="#2b2016"/>
        <circle cx="17" cy="44" r="2.1" fill="#2b2016"/>
        <circle cx="27" cy="50" r="2.1" fill="#2b2016"/>
        <circle cx="42" cy="35" r="2.1" fill="#2b2016"/>
        <circle cx="51" cy="30" r="2.1" fill="#2b2016"/>
        <circle cx="46" cy="41" r="2.1" fill="#2b2016"/>
        <circle cx="42" cy="48" r="2.1" fill="#2b2016"/>
        <circle cx="51" cy="43" r="2.1" fill="#2b2016"/>
      </svg>`;

    const adjCardSvg = `
      <svg class="dossier-sketch-svg adj-card" viewBox="0 0 42 54" fill="none" aria-hidden="true">
        <rect x="6" y="4" width="30" height="44" rx="4" transform="rotate(6 21 26)" fill="#d8c8a9" stroke="#36281c" stroke-width="1.6"/>
        <rect x="10" y="9" width="22" height="34" rx="2" transform="rotate(6 21 26)" fill="none" stroke="rgba(54,40,28,0.45)" stroke-width="1"/>
        <path d="M21 19v12M15 25h12" stroke="#3c2c1d" stroke-width="1.8" stroke-linecap="round"/>
      </svg>`;

    const magnifierSvg = `
      <svg class="dossier-sketch-svg magnifier" viewBox="0 0 88 64" fill="none" aria-hidden="true">
        <circle cx="32" cy="24" r="16" fill="#d9ccb2" stroke="#35271b" stroke-width="2.4"/>
        <circle cx="32" cy="24" r="12" fill="rgba(232,220,196,0.78)" stroke="#7c6548" stroke-width="1.2"/>
        <path d="M25 18c2-2 5-3 8-3" stroke="rgba(244,232,204,0.85)" stroke-width="1.8" stroke-linecap="round"/>
        <path d="M21 36L8 52c-1.5 1.8 1.5 4.2 3.2 2.4L25 39" fill="#6f533a" stroke="#2c2015" stroke-width="1.8" stroke-linejoin="round"/>
        <circle cx="62" cy="41" r="12" fill="#d1be9a" stroke="#35271b" stroke-width="1.8"/>
        <circle cx="62" cy="39" r="4.2" fill="none" stroke="#35271b" stroke-width="1.6"/>
        <path d="M65 42.5l4 4" stroke="#35271b" stroke-width="1.8" stroke-linecap="round"/>
      </svg>`;

    return `
      <div class="dossier-page-inner left-inner">
        <div class="dossier-page-frame" aria-hidden="true"></div>
        <h2 class="dossier-left-title">${esc(t('manual.leftTitle'))}</h2>

        <div class="dossier-flow-stage">
          <div class="dossier-flow-node node-move">
            <div class="dossier-step-label">${esc(t('manual.step1'))}</div>
            <div class="dossier-move-art">
              ${investigatorSvg}
              <svg class="dossier-dash-arrow" viewBox="0 0 56 26" fill="none" aria-hidden="true">
                <path d="M3 19 Q24 4 49 12" stroke="#3b2c1d" stroke-width="1.7" stroke-dasharray="4 3.5" stroke-linecap="round"/>
                <path d="M44 7l6 5-7 3" stroke="#3b2c1d" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"/>
              </svg>
              <div class="dossier-token-col">
                <span class="dossier-loc-token" aria-hidden="true"></span>
                <span class="dossier-mini-cap">${esc(t('manual.locCardCap'))}</span>
              </div>
            </div>
          </div>

          <svg class="dossier-connector conn-1-2" viewBox="0 0 60 28" fill="none" aria-hidden="true">
            <path d="M4 11 Q30 4 54 18" stroke="#3b2c1d" stroke-width="1.8" stroke-linecap="round"/>
            <path d="M48 11l7 8-10 1" stroke="#3b2c1d" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"/>
          </svg>

          <div class="dossier-flow-node node-roll">
            <div class="dossier-step-label">${esc(t('manual.step2'))}</div>
            <div class="dossier-roll-art">
              ${diceSvg}
              <span class="dossier-plus">+</span>
              <div class="dossier-adj-wrap">
                ${adjCardSvg}
                <span class="dossier-mini-cap">${esc(t('manual.adjCardCap'))}</span>
              </div>
            </div>
          </div>

          <svg class="dossier-connector conn-2-3" viewBox="0 0 36 44" fill="none" aria-hidden="true">
            <path d="M12 4 Q12 24 25 38" stroke="#3b2c1d" stroke-width="1.8" stroke-linecap="round"/>
            <path d="M17 37l9 2-1-9" stroke="#3b2c1d" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"/>
          </svg>
          <svg class="dossier-connector conn-2-4" viewBox="0 0 72 48" fill="none" aria-hidden="true">
            <path d="M64 6 Q40 24 10 38" stroke="#3b2c1d" stroke-width="1.8" stroke-linecap="round"/>
            <path d="M17 41L8 39l6-8" stroke="#3b2c1d" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"/>
          </svg>

          <div class="dossier-flow-node node-stage">
            <div class="dossier-step-label">${esc(t('manual.step4'))}</div>
            <button type="button" class="dossier-stage-card-btn" data-manual-zoom-src="${esc(stage1Img)}" data-manual-zoom-title="${esc(stage1Title)}" title="${esc(stage1Title)}">
              <div class="dossier-stage-thumb">
                ${cardImgHtml(stage1Img, stage1Title)}
              </div>
              <span class="dossier-stage-caption">${esc(t('manual.stage1Cap'))}</span>
            </button>
          </div>

          <svg class="dossier-connector conn-4-3" viewBox="0 0 66 26" fill="none" aria-hidden="true">
            <path d="M4 14 Q34 20 60 9" stroke="#3b2c1d" stroke-width="1.8" stroke-linecap="round"/>
            <path d="M52 6l9 3-6 7" stroke="#3b2c1d" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"/>
          </svg>

          <div class="dossier-flow-node node-clue">
            <div class="dossier-step-label">${esc(t('manual.step3'))}</div>
            <div class="dossier-clue-art">
              ${magnifierSvg}
            </div>
          </div>
        </div>

        <div class="dossier-left-bottom">
          <div class="dossier-sticky-note">
            <p>${t('manual.tipSticky')}</p>
          </div>

          <div class="dossier-deck-box">
            <div class="dossier-deck-title">${esc(t('manual.deckTitle', { total: C.cardAssetTotal }))}</div>
            <div class="dossier-deck-fan">
              <button type="button" class="dossier-mini-fan-card f1" data-manual-zoom-src="${esc(cardBackImg)}" data-manual-zoom-title="${esc(t('dock.idBackCard'))}">
                ${cardImgHtml(cardBackImg, t('dock.idBackCard'))}
              </button>
              <button type="button" class="dossier-mini-fan-card f2" data-manual-zoom-src="${esc(tweakImg)}" data-manual-zoom-title="${esc(CARD_DEFS.dice_intuition.name)}">
                ${cardImgHtml(tweakImg, CARD_DEFS.dice_intuition.name)}
              </button>
              <button type="button" class="dossier-mini-fan-card f3" data-manual-zoom-src="${esc(weakImg)}" data-manual-zoom-title="${esc(CARD_DEFS.weak_burn.name)}">
                ${cardImgHtml(weakImg, CARD_DEFS.weak_burn.name)}
              </button>
            </div>
            <div class="dossier-deck-meta">${esc(t('manual.deckMeta', { n: C.playerCount, deck: C.deckSize, exhaust: C.exhaustLimit }))}</div>
          </div>
        </div>
      </div>
    `;
  }

  function buildDossierRightTabHtml(tabId, C) {
    const inGame = Boolean(GameEngine.getState());
    const readyHintText = inGame ? t('manual.qsReadyGame') : t('manual.qsReadySetup');

    if (tabId === 'quickstart') {
      return `
        <div class="dossier-section-head">
          <h3>${esc(t('manual.qsHead'))}</h3>
          <span class="dossier-head-flourish" aria-hidden="true">❖</span>
        </div>

        <ul class="dossier-ink-list">
          <li>${t('manual.qsLi1', { ap: C.defaultAp, plays: C.maxActivePlays })}</li>
          <li>${t('manual.qsLi2')}</li>
          <li>${t('manual.qsLi3', { capHp: C.captainHp, invHp: C.investigatorHp, attic: esc(C.atticName) })}</li>
          <li>${t('manual.qsLi4', { altar: esc(C.altarName), exhaust: C.exhaustLimit })}</li>
        </ul>

        <div class="dossier-quick-chips">
          <span>${esc(t('manual.qsChip1', { base: C.baseHandLimit }))}</span>
          <span>${esc(t('manual.qsChip2'))}</span>
          <span>${esc(t('manual.qsChip3', { req: C.stageClueReq }))}</span>
        </div>

        <div class="dossier-ready-box">
          ${esc(readyHintText)}
        </div>
      `;
    }

    if (tabId === 'clues') {
      return `
        <div class="dossier-section-head">
          <h3>${esc(t('manual.cluesHead'))}</h3>
          <span class="dossier-head-flourish" aria-hidden="true">❖</span>
        </div>

        <p class="dossier-ink-lead">
          ${t('manual.cluesLead', { n: C.playerCount, req: C.stageClueReq })}
        </p>

        <div class="dossier-rule-cards">
          <div class="dossier-rule-card accent-gold">
            <div class="dossier-rule-card-title">${esc(t('manual.cluesAcceptTitle'))}</div>
            <p>${t('manual.cluesAcceptDesc')}</p>
          </div>
          <div class="dossier-rule-card accent-crimson">
            <div class="dossier-rule-card-title">${esc(t('manual.cluesDeclineTitle'))}</div>
            <p>${t('manual.cluesDeclineDesc')}</p>
          </div>
        </div>

        <ul class="dossier-ink-list compact">
          <li>
            <strong>${esc(t('manual.cluesIsoTitle'))}${I18N.getLocale() === 'en' ? ': ' : '：'}</strong>
            ${t('manual.cluesIsoDesc')}
          </li>
        </ul>
      `;
    }

    if (tabId === 'weakness') {
      return `
        <div class="dossier-section-head">
          <h3>${esc(t('manual.weakHead'))}</h3>
          <span class="dossier-head-flourish" aria-hidden="true">❖</span>
        </div>

        <p class="dossier-ink-lead">
          ${t('manual.weakLead')}
        </p>

        <div class="dossier-rule-cards">
          <div class="dossier-rule-card accent-crimson">
            <div class="dossier-rule-card-title">⚠️ ${esc(t('manual.weakDrawerTitle'))}</div>
            <p>${t('manual.weakDrawerDesc')}</p>
          </div>
          <div class="dossier-rule-card accent-gold">
            <div class="dossier-rule-card-title">👁 ${esc(t('manual.weakObsTitle'))}</div>
            <p>${t('manual.weakObsDesc')}</p>
          </div>
        </div>

        <p class="dossier-ink-lead" style="margin-top:8px;font-size:12px;">${t('manual.weakNote')}</p>

        <div class="dossier-weak-strip">
          <button type="button" class="dossier-weak-mini" data-manual-zoom-src="${esc(CARD_DEFS.weak_burn.image)}" data-manual-zoom-title="${esc(CARD_DEFS.weak_burn.name)}">
            <div class="card-frame">${cardImgHtml(CARD_DEFS.weak_burn.image, CARD_DEFS.weak_burn.name)}</div>
            <span>${esc(CARD_DEFS.weak_burn.name)}</span>
          </button>
          <button type="button" class="dossier-weak-mini" data-manual-zoom-src="${esc(CARD_DEFS.weak_lockdown.image)}" data-manual-zoom-title="${esc(CARD_DEFS.weak_lockdown.name)}">
            <div class="card-frame">${cardImgHtml(CARD_DEFS.weak_lockdown.image, CARD_DEFS.weak_lockdown.name)}</div>
            <span>${esc(CARD_DEFS.weak_lockdown.name)}</span>
          </button>
          <button type="button" class="dossier-weak-mini" data-manual-zoom-src="${esc(CARD_DEFS.weak_abyss.image)}" data-manual-zoom-title="${esc(CARD_DEFS.weak_abyss.name)}">
            <div class="card-frame">${cardImgHtml(CARD_DEFS.weak_abyss.image, CARD_DEFS.weak_abyss.name)}</div>
            <span>${esc(CARD_DEFS.weak_abyss.name)}</span>
          </button>
        </div>
      `;
    }

    return `
      <div class="dossier-section-head">
        <h3>${esc(t('manual.fullHead'))}</h3>
        <span class="dossier-head-flourish" aria-hidden="true">❖</span>
      </div>

      <article class="dossier-full-article">
        <section class="dossier-article-sec">
          <h4>${esc(t('manual.fullSec1H'))}</h4>
          <p>${t('manual.fullSec1P')}</p>
        </section>

        <section class="dossier-article-sec">
          <h4>${esc(t('manual.fullSec2H'))}</h4>
          <ul class="dossier-ink-list compact">
            <li>${t('manual.fullSec2Li1', { capHp: C.captainHp, invHp: C.investigatorHp, attic: esc(C.atticName) })}</li>
            <li>${t('manual.fullSec2Li2', { total: C.cardAssetTotal, n: C.playerCount, deck: C.deckSize })}</li>
            <li>${t('manual.fullSec2Li3')}</li>
          </ul>
        </section>

        <section class="dossier-article-sec">
          <h4>${esc(t('manual.fullSec3H'))}</h4>
          <ol class="dossier-ink-ol">
            <li>${t('manual.fullSec3Li1', { base: C.baseHandLimit })}</li>
            <li>${t('manual.fullSec3Li2', { ap: C.defaultAp, plays: C.maxActivePlays })}</li>
            <li>${t('manual.fullSec3Li3', { req: C.stageClueReq, attic: esc(C.atticName), start: esc(C.startLocationName), altar: esc(C.altarName) })}</li>
          </ol>
        </section>

        <section class="dossier-article-sec">
          <h4>${esc(t('manual.fullSec4H'))}</h4>
          <p>${t('manual.fullSec4P')}</p>
        </section>

        <section class="dossier-article-sec">
          <h4>${esc(t('manual.fullSec5H'))}</h4>
          <p>${t('manual.fullSec5P')}</p>
        </section>

        <section class="dossier-article-sec">
          <h4>${esc(t('manual.fullSec6H'))}</h4>
          <ul class="dossier-ink-list compact">
            <li>${t('manual.fullSec6Li1', { altar: esc(C.altarName) })}</li>
            <li>${t('manual.fullSec6Li2', { n: C.playerCount, exhaust: C.exhaustLimit })}</li>
            <li>${t('manual.fullSec6Li3', { realist: C.realistHpThreshold, chronicler: C.chroniclerThreshold, altar: esc(C.altarName) })}</li>
          </ul>
        </section>

        <div class="dossier-const-box">
          <div class="dossier-const-title">${esc(t('manual.constTitle', { n: C.playerCount }))}</div>
          <div class="dossier-const-grid">
            <div class="dossier-const-item" data-const-key="CARD_ASSETS_TOTAL">
              <span>${esc(t('manual.constAssets'))}</span><strong>${esc(t('manual.unitCards', { n: C.cardAssetTotal }))}</strong><code>CARD_IMAGES + LOCATION_IMAGES</code>
            </div>
            <div class="dossier-const-item" data-const-key="DECK_SIZE">
              <span>${esc(t('manual.constDeck'))}</span><strong>${esc(t('manual.unitCards', { n: C.deckSize }))}</strong><code>playerCount === 1 ? 37 : 49</code>
            </div>
            <div class="dossier-const-item" data-const-key="CAPTAIN_INVESTIGATOR_HP">
              <span>${esc(t('manual.constHp'))}</span><strong>${C.captainHp} / ${C.investigatorHp} HP</strong><code>maxHp: isCaptain ? 8 : 6</code>
            </div>
            <div class="dossier-const-item" data-const-key="DEFAULT_AP_PLAYS">
              <span>${esc(t('manual.constAp'))}</span><strong>${C.defaultAp} AP · ${esc(t('manual.unitCards', { n: C.maxActivePlays }))}</strong><code>ap: 2 / maxPlays: 3</code>
            </div>
            <div class="dossier-const-item" data-const-key="STAGE_CLUE_REQ">
              <span>${esc(t('manual.constStageClue'))}</span><strong>${esc(t('manual.unitClues', { n: C.stageClueReq }))}</strong><code>playerCount * 2</code>
            </div>
            <div class="dossier-const-item" data-const-key="DECK_EXHAUST_LIMIT">
              <span>${esc(t('manual.constExhaust'))}</span><strong>${esc(t('manual.unitExhaust', { n: C.exhaustLimit }))}</strong><code>playerCount &lt;= 2 ? 1 : 2</code>
            </div>
            <div class="dossier-const-item" data-const-key="CHRONICLER_CLUE_REQ">
              <span>${esc(t('manual.constChronicler'))}</span><strong>${esc(t('manual.unitClues', { n: C.chroniclerThreshold }))}</strong><code>5 - Math.floor(n / 2)</code>
            </div>
            <div class="dossier-const-item" data-const-key="REALIST_HP_TOTAL">
              <span>${esc(t('manual.constRealist'))}</span><strong>≥ ${C.realistHpThreshold} HP</strong><code>playerCount * 3</code>
            </div>
          </div>
        </div>
      </article>
    `;
  }

  function renderManualDrawer() {
    if (!manualState.open) {
      manualRoot.classList.remove('is-open');
      manualRoot.innerHTML = '';
      manualRoot.style.pointerEvents = 'none';
      return;
    }

    const C = getManualConstants();
    const tabs = [
      { id: 'quickstart', label: t('manual.tab.quickstart') },
      { id: 'clues', label: t('manual.tab.clues') },
      { id: 'weakness', label: t('manual.tab.weakness') },
      { id: 'full', label: t('manual.tab.full') },
    ];
    if (!tabs.some((tab) => tab.id === manualState.activeTab)) {
      manualState.activeTab = 'quickstart';
    }

    const leftPageHtml = buildDossierLeftPageHtml(C);
    const rightTabHtml = buildDossierRightTabHtml(manualState.activeTab, C);

    manualRoot.innerHTML = `
      <div class="manual-backdrop dossier-backdrop" id="manual-backdrop" role="presentation">
        <div class="dossier-book compact-view-${manualState.compactPage}" role="dialog" aria-modal="true" aria-label="${esc(t('manual.masthead'))}">
          <span class="dossier-corner tl" aria-hidden="true"></span>
          <span class="dossier-corner tr" aria-hidden="true"></span>
          <span class="dossier-corner bl" aria-hidden="true"></span>
          <span class="dossier-corner br" aria-hidden="true"></span>
          <div class="dossier-leather-stitch" aria-hidden="true"></div>

          <header class="dossier-masthead-plaque">
            <svg class="dossier-crest top" viewBox="0 0 180 18" fill="none" aria-hidden="true">
              <path d="M12 14 H66 Q80 14 90 4 Q100 14 114 14 H168" stroke="#c59b5f" stroke-width="1.3"/>
              <circle cx="90" cy="7" r="2.6" fill="#e8c783"/>
              <circle cx="62" cy="14" r="1.6" fill="#c59b5f"/>
              <circle cx="118" cy="14" r="1.6" fill="#c59b5f"/>
            </svg>
            <h2 class="dossier-masthead-title">${esc(t('manual.masthead'))}</h2>
            <svg class="dossier-crest bottom" viewBox="0 0 180 14" fill="none" aria-hidden="true">
              <path d="M24 3 H72 Q84 3 90 11 Q96 3 108 3 H156" stroke="#c59b5f" stroke-width="1.1" opacity="0.82"/>
              <circle cx="90" cy="8" r="2" fill="#d9b46d"/>
            </svg>
          </header>

          <button type="button" class="dossier-close-btn" id="btn-close-manual-top" aria-label="${esc(t('manual.close'))}">
            <span aria-hidden="true">✕</span> ${esc(t('manual.close'))}
          </button>

          <div class="dossier-compact-switch" role="tablist" aria-label="Dossier Page Switch">
            <button type="button" class="dossier-compact-btn ${manualState.compactPage === 'left' ? 'is-active' : ''}" data-compact-page="left">
              ${esc(t('manual.compactLeft'))}
            </button>
            <button type="button" class="dossier-compact-btn ${manualState.compactPage === 'right' ? 'is-active' : ''}" data-compact-page="right">
              ${esc(t('manual.compactRight'))}
            </button>
          </div>

          <div class="dossier-spread">
            <section class="dossier-page dossier-page-left" aria-label="${esc(t('manual.leftTitle'))}">
              ${leftPageHtml}
            </section>

            <div class="dossier-spine" aria-hidden="true"></div>

            <section class="dossier-page dossier-page-right" aria-label="${esc(t('manual.masthead'))}">
              <nav class="dossier-tabs" role="tablist" aria-label="${esc(t('manual.masthead'))}">
                ${tabs
                  .map(
                    (tab) => `
                  <button
                    type="button"
                    role="tab"
                    aria-selected="${tab.id === manualState.activeTab ? 'true' : 'false'}"
                    class="dossier-tab-btn ${tab.id === manualState.activeTab ? 'is-active' : ''}"
                    data-manual-tab="${tab.id}"
                  >${esc(tab.label)}</button>
                `
                  )
                  .join('')}
              </nav>

              <div class="dossier-right-sheet">
                <div class="dossier-scroll-body" id="manual-body">
                  ${rightTabHtml}
                </div>
              </div>
            </section>
          </div>

          <footer class="dossier-footer-ribbon">
            <span>${esc(t('setup.ribbonText'))}</span>
            <span class="dossier-esc-hint">${esc(t('manual.escHint'))}</span>
          </footer>
        </div>
      </div>
    `;

    const backdrop = document.getElementById('manual-backdrop');
    if (backdrop) {
      backdrop.addEventListener('click', (e) => {
        if (e.target.id === 'manual-backdrop') {
          SoundFX.playSoftClick();
          closeGameManual();
        }
      });
    }

    const closeTopBtn = document.getElementById('btn-close-manual-top');
    if (closeTopBtn) {
      closeTopBtn.addEventListener('click', () => {
        SoundFX.playSoftClick();
        closeGameManual();
      });
    }

    manualRoot.querySelectorAll('[data-manual-tab]').forEach((btn) => {
      btn.addEventListener('click', () => {
        SoundFX.playSoftClick();
        manualState.activeTab = btn.dataset.manualTab;
        manualState.compactPage = 'right';
        renderManualDrawer();
        const bodyEl = document.getElementById('manual-body');
        if (bodyEl) bodyEl.scrollTop = 0;
      });
    });

    manualRoot.querySelectorAll('[data-compact-page]').forEach((btn) => {
      btn.addEventListener('click', () => {
        SoundFX.playSoftClick();
        manualState.compactPage = btn.dataset.compactPage;
        renderManualDrawer();
      });
    });

    manualRoot.querySelectorAll('[data-manual-zoom-src]').forEach((card) => {
      card.addEventListener('click', () => {
        openLightbox(card.dataset.manualZoomSrc, card.dataset.manualZoomTitle || '');
      });
    });
  }

  function renderEndingModal(state) {
    const endDef = ENDING_DEFS[state.ending];
    const soundKey = `ending-${state.ending}-${state.round}`;
    if (lastPlayedModalSoundKey !== soundKey) {
      lastPlayedModalSoundKey = soundKey;
      SoundFX.playStageTransition();
    }

    const endingReasonText = state.endingReason
      ? I18N.translatePhrase(state.endingReason)
      : endDef.defaultReason || '';

    // 先以 3D 翻牌轉場（video_2 規格）揭曉結局卡原圖，點擊主按鈕後進入完整身分與數據明細結算
    if (endingFlipViewedKey !== soundKey) {
      mount3DStoryFlipModal({
        flipKey: soundKey,
        kicker: endDef.kicker || (state.ending === 1 ? '✦ FINALE · DAWN ✦' : '✦ FINALE · ABYSS ✦'),
        title: endDef.name,
        objective: endingReasonText,
        frontSrc: endDef.image,
        frontAlt: endDef.name,
        buttonLabel: t('end.flipBtn'),
        tone: state.ending === 1 ? 'gold' : 'crimson',
        onContinue: () => {
          endingFlipViewedKey = soundKey;
          renderModals();
        },
      });
      return;
    }

    const captain = GameEngine.getCaptain();
    const showCaptainGuess =
      state.ending === 1 &&
      state.players.length > 1 &&
      captain &&
      !captain.dead &&
      !captain.isAI &&
      !state.captainGuessesLocked &&
      state.identitiesDealt;

    const teammates = state.players.filter((p) => !p.isCaptain);
    const guessableRoles = ['role_investigator', 'role_realist', 'role_cultist', 'role_chronicler'];
    const outcomes = state.captainGuessesLocked ? GameEngine.computePlayerOutcomes() : [];

    modalRoot.innerHTML = `
      <div class="modal-backdrop">
        <div class="modal-box ending-modal">
          <div class="modal-header">
            <h2 class="modal-title">${state.ending === 1 ? '🌅' : '🌑'} ${esc(endDef.name)}</h2>
            <span class="stat-chip">${esc(endingReasonText)}</span>
          </div>

          <div class="ending-grid">
            <div class="card-frame" data-zoom-src="${esc(endDef.image)}" data-zoom-title="${esc(endDef.name)}" id="ending-card-img">
              ${cardImgHtml(endDef.image, endDef.name)}
            </div>

            <div style="display:flex;flex-direction:column;gap:14px;">
              ${
                showCaptainGuess
                  ? `
                    <div class="captain-guess-box">
                      <div style="font-family:var(--font-serif);font-size:15px;color:var(--gold-bright);">
                        ${esc(t('end.capGuessTitle', { name: captain.name }))}
                      </div>
                      <div style="font-size:12.5px;color:var(--parchment-dim);">
                        ${esc(t('end.capGuessDesc'))}
                      </div>
                      ${teammates
                        .map((m) => {
                          const currentVal = state.captainGuesses[m.id] || 'role_investigator';
                          return `
                            <div class="guess-row">
                              <span><strong style="color:${m.color};">${m.isAI ? '🤖 ' : ''}${esc(m.name)}</strong>${esc(m.escaped ? t('end.escapedTag') : m.dead ? t('end.deadTag') : '')}</span>
                              <select data-cap-guess="${m.id}">
                                ${guessableRoles
                                  .map(
                                    (rid) => `
                                  <option value="${rid}" ${currentVal === rid ? 'selected' : ''}>${esc(ROLE_DEFS[rid].name)}</option>
                                `
                                  )
                                  .join('')}
                              </select>
                            </div>
                          `;
                        })
                        .join('')}
                      <div style="display:flex;justify-content:flex-end;gap:8px;margin-top:4px;">
                        <button type="button" class="btn-gold" id="btn-lock-guesses">${esc(t('end.lockGuesses'))}</button>
                      </div>
                    </div>
                  `
                  : `
                    <div>
                      <div class="setup-section-label">${esc(t('end.outcomesHeading'))}</div>
                      <div class="ending-outcomes">
                        ${outcomes
                          .map((o) => {
                            const rImg = o.roleDef ? o.roleDef.image : CARD_IMAGES.cardBack;
                            const rName = o.roleDef ? o.roleDef.name : t('end.noRole');
                            const st = o.stats;
                            const feats = [];
                            if (st.jackpotCount > 0) feats.push(t('end.featJackpot', { n: st.jackpotCount }));
                            if (st.altarSuccess) feats.push(t('end.featAltar'));
                            return `
                              <div class="outcome-card ${o.won ? 'won' : ''} ${o.isHighlight ? 'is-highlight' : ''}">
                                <div class="outcome-top">
                                  <div class="card-frame" data-zoom-src="${esc(rImg)}" data-zoom-title="${esc(o.player.name)}: ${esc(rName)}">
                                    ${cardImgHtml(rImg, rName)}
                                  </div>
                                  <div class="outcome-meta">
                                    <div class="outcome-name-line">
                                      <span class="outcome-player-name" style="color:${o.player.color};">
                                        ${o.player.isCaptain ? '👑 ' : ''}${o.player.isAI ? '🤖 ' : ''}${esc(o.player.name)}
                                      </span>
                                      <span class="title-badge-pill tone-${o.badge.tone}" title="${esc(o.badge.reason)}">
                                        ${o.badge.icon} ${esc(o.badge.title)}
                                      </span>
                                    </div>
                                    <div class="verdict-row">
                                      <span style="font-size:12px;color:var(--parchment);">${esc(rName)}</span>
                                      <span class="verdict-badge ${o.won ? 'win' : 'lose'}">${esc(o.won ? t('end.verdictWin') : t('end.verdictLose'))}</span>
                                      ${o.isHighlight ? `<span class="highlight-tag" title="${esc(t('end.highlightTip'))}">${esc(t('end.highlightTag'))}</span>` : ''}
                                    </div>
                                    <div style="font-size:11px;color:var(--parchment-dim);">
                                      ${esc(t('end.hpClueLine', { hp: o.player.hp, maxHp: o.player.maxHp, clues: o.player.clues }))}
                                    </div>
                                  </div>
                                </div>

                                <div style="font-size:12px;color:var(--parchment-dim);line-height:1.48;">${esc(o.detail)}</div>

                                <!-- 緊湊本局數據明細卡 -->
                                <div class="outcome-stats-card" aria-label="${esc(o.player.name)}">
                                  <div class="outcome-stats-grid">
                                    <div class="stat-mini-cell">
                                      <span class="stat-mini-label">${esc(t('end.statClues'))}</span>
                                      <span class="stat-mini-num gold">${st.cluesGained}</span>
                                    </div>
                                    <div class="stat-mini-cell">
                                      <span class="stat-mini-label">${esc(t('end.statDmg'))}</span>
                                      <span class="stat-mini-num crimson">${st.damageTaken}</span>
                                    </div>
                                    <div class="stat-mini-cell">
                                      <span class="stat-mini-label">${esc(t('end.statSup'))}</span>
                                      <span class="stat-mini-num">${st.supportActions}</span>
                                    </div>
                                    <div class="stat-mini-cell">
                                      <span class="stat-mini-label">${esc(t('end.statCards'))}</span>
                                      <span class="stat-mini-num">${st.cardsPlayed}</span>
                                    </div>
                                  </div>
                                  ${
                                    feats.length > 0
                                      ? `<div class="outcome-feats-row">${feats.map((f) => `<span class="feat-chip">${esc(f)}</span>`).join('')}</div>`
                                      : ''
                                  }
                                </div>
                              </div>
                            `;
                          })
                          .join('')}
                      </div>
                    </div>
                  `
              }
            </div>
          </div>

          <div class="modal-footer">
            <button type="button" class="btn-ghost" id="btn-back-title-end">${esc(t('end.backTitle'))}</button>
            <button type="button" class="btn-gold" id="btn-play-again">${esc(t('end.playAgain'))}</button>
          </div>
        </div>
      </div>
    `;

    document.getElementById('ending-card-img').addEventListener('click', () => openLightbox(endDef.image, endDef.name));
    modalRoot.querySelectorAll('.outcome-card [data-zoom-src]').forEach((el) => {
      el.addEventListener('click', () => openLightbox(el.dataset.zoomSrc, el.dataset.zoomTitle));
    });

    if (showCaptainGuess) {
      for (const m of teammates) {
        if (!state.captainGuesses[m.id]) state.captainGuesses[m.id] = 'role_investigator';
      }
      modalRoot.querySelectorAll('[data-cap-guess]').forEach((sel) => {
        sel.addEventListener('change', () => GameEngine.setCaptainGuess(sel.dataset.capGuess, sel.value));
      });
      document.getElementById('btn-lock-guesses').addEventListener('click', () => GameEngine.lockCaptainGuesses());
    }

    document.getElementById('btn-back-title-end').addEventListener('click', () => {
      currentScreen = 'title';
      GameEngine.resetState();
    });
    document.getElementById('btn-play-again').addEventListener('click', () => {
      currentScreen = 'setup';
      GameEngine.resetState();
    });
  }

  function renderLightbox() {
    if (!uiState.lightbox) {
      if (lightboxRoot) {
        lightboxRoot.innerHTML = '';
        lightboxRoot.style.pointerEvents = 'none';
      }
      return;
    }
    if (lightboxRoot) lightboxRoot.style.pointerEvents = '';

    const { src, title, subtitle, gallery, index } = uiState.lightbox;
    const state = GameEngine.getState();
    const playerCount = state ? state.players.length : setupState.playerCount;
    const locale = typeof I18N !== 'undefined' ? I18N.getLocale() : 'zh-Hant';
    const showParchment = locale === 'en' || locale === 'zh-Hans';

    // 依當前語系反查四段式結構化翻譯（標題、出現／觸發時機、背景故事、任務目標／卡牌效果）
    const meta = typeof I18N !== 'undefined' ? I18N.describeCardByImage(src, playerCount) : null;
    const displayTitle = meta ? meta.title : title;
    const displayCategory = meta ? meta.category : '';
    const displayEffect = meta && meta.effect ? meta.effect : subtitle;
    const displayTiming = meta && meta.timing ? meta.timing : '';
    const displayStory = meta && meta.story ? meta.story : '';
    const resolvedSrc = typeof I18N !== 'undefined' ? I18N.resolveCardImage(src) : src;
    const hasNav = Array.isArray(gallery) && gallery.length > 1;

    const langSwitcherHtml = typeof I18N !== 'undefined' ? I18N.renderSwitcherHtml('lightbox') : '';

    const parchmentSectionHtml = showParchment
      ? `
        <div class="lb-trans-divider" aria-hidden="true">
          <span class="lb-trans-rule"></span>
          <span class="lb-trans-ribbon">
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" aria-hidden="true">
              <circle cx="12" cy="12" r="9"/>
              <path d="M3 12h18M12 3a13 13 0 0 1 0 18M12 3a13 13 0 0 0 0 18"/>
            </svg>
            <span>${esc(meta ? meta.ribbon : locale === 'en' ? 'ENGLISH TRANSLATION' : '简体中文翻译')}</span>
          </span>
          <span class="lb-trans-rule"></span>
        </div>

        <section class="lb-parchment-panel" aria-label="${esc(displayTitle)}">
          <div class="lb-parchment-meta">
            <div class="lb-parchment-meta-left">
              ${displayCategory ? `<span class="lb-parchment-cat">${esc(displayCategory)}</span>` : ''}
              ${hasNav ? `<span class="lb-parchment-counter">${index + 1} / ${gallery.length}</span>` : ''}
            </div>
            <span class="lb-parchment-lang">[${esc(meta ? meta.langTag : locale === 'en' ? 'EN' : '简')}]</span>
          </div>

          <h3 class="lb-parchment-title">${esc(displayTitle)}</h3>

          ${
            displayTiming
              ? `<p class="lb-parchment-field">
                  <strong class="lb-field-label">${esc(meta ? meta.timingLabel : locale === 'en' ? '[TIMING]' : '【出现时间】')}</strong>
                  <span>${esc(displayTiming)}</span>
                </p>`
              : ''
          }

          ${
            displayStory
              ? `<p class="lb-parchment-field is-story">
                  <strong class="lb-field-label">${esc(meta ? meta.storyLabel : locale === 'en' ? '[STORY]' : '【背景故事】')}</strong>
                  <span class="${locale === 'en' ? 'is-italic' : ''}">${esc(displayStory)}</span>
                </p>`
              : ''
          }

          ${
            displayEffect
              ? `<div class="lb-parchment-objective">
                  <strong class="lb-field-label">${esc(meta ? meta.effectLabel : locale === 'en' ? '[EFFECT]' : '【卡牌效果】')}</strong>
                  <span>${esc(displayEffect)}</span>
                </div>`
              : ''
          }
        </section>
      `
      : `
        <div class="lightbox-tc-bar">
          ${displayCategory ? `<span class="lightbox-cat-pill">${esc(displayCategory)}</span>` : ''}
          <span class="lightbox-title">${esc(displayTitle)}</span>
          ${hasNav ? `<span class="lightbox-counter">${index + 1} / ${gallery.length}</span>` : ''}
        </div>
      `;

    lightboxRoot.innerHTML = `
      <div class="lightbox-backdrop" id="lightbox-backdrop" role="presentation">
        <div
          class="lightbox-dialog ${showParchment ? 'is-translated' : 'is-compact-tc'}"
          role="dialog"
          aria-modal="true"
          aria-label="${esc(displayTitle)}"
        >
          <div class="lightbox-dialog-bar">
            ${langSwitcherHtml}
            <button type="button" class="lightbox-close-corner" id="btn-close-lightbox-top" aria-label="${esc(t('lb.close'))}" title="${esc(t('lb.close'))}">✕</button>
          </div>

          <div class="lightbox-stage">
            ${
              hasNav
                ? `<button type="button" class="lightbox-nav-btn prev" id="btn-lb-prev" aria-label="${esc(t('lb.prev'))}" title="${esc(t('lb.prev'))}">‹</button>`
                : ''
            }
            <div class="lightbox-art-wrap">
              <img
                class="lightbox-art-img"
                src="${esc(resolvedSrc)}"
                data-orig-src="${esc(src)}"
                alt="${esc(displayTitle)}"
                decoding="async"
                draggable="false"
                onerror="window.__onCardImgError && window.__onCardImgError(this)"
              />
            </div>
            ${
              hasNav
                ? `<button type="button" class="lightbox-nav-btn next" id="btn-lb-next" aria-label="${esc(t('lb.next'))}" title="${esc(t('lb.next'))}">›</button>`
                : ''
            }
          </div>

          ${parchmentSectionHtml}
        </div>
      </div>
    `;

    bindLangSwitchers(lightboxRoot);

    const backdrop = document.getElementById('lightbox-backdrop');
    backdrop.addEventListener('click', (e) => {
      if (e.target.id === 'lightbox-backdrop') {
        closeLightbox();
      }
    });

    const closeBtn = document.getElementById('btn-close-lightbox-top');
    if (closeBtn) {
      closeBtn.addEventListener('click', (e) => {
        e.stopPropagation();
        closeLightbox();
      });
    }

    const prevBtn = document.getElementById('btn-lb-prev');
    const nextBtn = document.getElementById('btn-lb-next');
    if (prevBtn) {
      prevBtn.addEventListener('click', (e) => {
        e.stopPropagation();
        stepLightbox(-1);
      });
    }
    if (nextBtn) {
      nextBtn.addEventListener('click', (e) => {
        e.stopPropagation();
        stepLightbox(1);
      });
    }
  }

  // 全量預載並解碼全部 41 張原圖（39 張卡圖＋牌背＋開場封面）到常駐記憶體快取，徹底消除彈窗黑框閃爍
  const PRELOADED_IMAGE_CACHE = new Map();

  function preloadAllCardImages() {
    const priorityUrls = Array.from(
      new Set([
        SCENE_IMAGES.titleVillage,
        SCENE_IMAGES.setupInvestigators,
        CARD_IMAGES.cardBack,
        // 優先預載弱點卡、階段卡、結局卡與 5 張人物卡，確保任何彈窗與圖鑑瞬間零閃爍
        CARD_IMAGES.weak_burn,
        CARD_IMAGES.weak_vision,
        CARD_IMAGES.weak_lockdown,
        CARD_IMAGES.weak_hysteria,
        CARD_IMAGES.weak_ergot,
        CARD_IMAGES.weak_abyss,
        CARD_IMAGES.stage_1,
        CARD_IMAGES.stage_2,
        CARD_IMAGES.stage_3,
        CARD_IMAGES.ending_1,
        CARD_IMAGES.ending_2,
        CARD_IMAGES.role_captain,
        CARD_IMAGES.role_investigator,
        CARD_IMAGES.role_chronicler,
        CARD_IMAGES.role_cultist,
        CARD_IMAGES.role_realist,
        ...Object.values(LOCATION_IMAGES),
        ...Object.values(CARD_IMAGES),
      ])
    );

    preloadStatus.total = priorityUrls.length;
    preloadStatus.loaded = 0;
    preloadStatus.done = false;
    updatePreloadBadge();

    const BATCH = 8;
    let cursor = 0;

    function finishOne() {
      preloadStatus.loaded += 1;
      if (preloadStatus.loaded >= preloadStatus.total) {
        preloadStatus.done = true;
      }
      updatePreloadBadge();
    }

    function loadNextBatch() {
      if (cursor >= priorityUrls.length) return;
      const slice = priorityUrls.slice(cursor, cursor + BATCH);
      cursor += BATCH;
      let batchDone = 0;

      const onSettled = () => {
        finishOne();
        batchDone += 1;
        if (batchDone === slice.length) loadNextBatch();
      };

      for (const src of slice) {
        if (PRELOADED_IMAGE_CACHE.has(src)) {
          onSettled();
          continue;
        }
        const img = new Image();
        img.decoding = 'async';
        PRELOADED_IMAGE_CACHE.set(src, img);
        img.onload = () => {
          if (typeof img.decode === 'function') {
            img.decode().catch(() => {}).finally(onSettled);
          } else {
            onSettled();
          }
        };
        img.onerror = onSettled;
        img.src = src;
      }
    }

    loadNextBatch();
  }

  // 支援以網址參數 ?viewer=p2 或 GameUI.setViewerId('p2') 指定本端玩家座位（供雙開房間／遠端非抽牌者同步驗證）
  try {
    const viewerParam = new URLSearchParams(window.location.search).get('viewer');
    if (viewerParam) {
      window.__CURSED_BREAD_VIEWER_ID__ = viewerParam;
    }
  } catch (e) {
    // 忽略非標準環境
  }

  function setViewerId(playerId) {
    window.__CURSED_BREAD_VIEWER_ID__ = playerId || null;
    syncWeaknessRevealUI(GameEngine.getState());
  }

  GameEngine.onEvent((evt) => {
    if (!evt) return;
    if (evt.type === 'action_toast') {
      pushActionToast(evt.text, evt.tone);
    } else if (evt.type === 'card_drawn') {
      // 抽牌輕柔紙張音效（含冷卻與隨機微音高；AI 快轉時略過）
      if (!GameAI.isFastForwarding()) {
        SoundFX.playCardDraw();
      }
    } else if (evt.type === 'weakness_observer_notice') {
      // AI 隊友或其他非阻塞弱點抽牌：所有觀戰／隊友端一律以非阻斷式卡片預覽通知，絕不顯示確認鍵
      showWeaknessObserverNotice(evt);
    } else if (evt.type === 'weakness_human_drawn') {
      // 真人抽到弱點牌時：若本端不是抽牌者（雙開／遠端其他玩家視角），改顯示非阻斷式通知且絕不顯示確認鍵
      if (!isLocalDrawerForWeakness({ drawerId: evt.drawerId, drawerIsAI: false })) {
        showWeaknessObserverNotice(evt);
      }
    } else if (evt.type === 'clue_fly_fx') {
      spawnFlyingClueOrb(evt.fromPlayerId, evt.amount || 1, evt.delayMs || 0);
    } else if (evt.type === 'clue_gathered_toast') {
      setTimeout(() => showClueGatheredBanner(evt.count), 420);
    } else if (evt.type === 'clue_request_declined') {
      if (!GameAI.isFastForwarding()) {
        SoundFX.playClueDecline();
      }
      // 隊友拒絕提供線索：確保清除任何殘留彈窗並提示可改向其他隊友求助或取消
      const st = GameEngine.getState();
      const initiator = st ? GameEngine.getPlayer(evt.initiatorId) : null;
      if (initiator && !initiator.isAI) {
        const req = GameEngine.canSubmitStageClues();
        if (req) {
          const declinedSet = new Set(GameEngine.getDeclinedClueDonorsThisRound(initiator.id));
          const otherPool = GameEngine.getLivingActivePlayers()
            .filter((p) => p.id === initiator.id || !declinedSet.has(p.id))
            .reduce((s, p) => s + p.clues, 0);
          if (otherPool >= req.needed) {
            pushActionToast(t('clue.declinedToast', { name: evt.donorName }), 'danger');
          }
        }
      }
    } else if (evt.type === 'roll_started') {
      // AI 擲骰時於側區骰盅同步觸發碰撞音效與滾動視覺回饋（快轉模式靜音略過）
      if (evt.isAI && !GameAI.isFastForwarding()) {
        SoundFX.playDiceClatter();
        setRollFeedback('rolling', evt.locationId, 700);
      }
    } else if (evt.type === 'roll_resolved') {
      if (!GameAI.isFastForwarding()) {
        if (evt.pass) {
          SoundFX.playRollSuccess(Boolean(evt.jackpot));
          setRollFeedback(evt.jackpot ? 'jackpot' : 'pass', evt.locationId, evt.jackpot ? 1850 : 1250);
        } else {
          SoundFX.playRollFail();
          setRollFeedback('fail', evt.locationId, 1100);
        }
      }
    }
  });

  // 即時語系切換訂閱：在不重置對局進度、不刷新頁面的前提下同步重繪全部介面、說明書、圖鑑、彈窗與日誌
  if (typeof I18N !== 'undefined' && I18N.subscribe) {
    I18N.subscribe(() => {
      setupState.names = setupState.names.map((name) => I18N.localizeDefaultName(name));
      setupState.onlineName = I18N.localizeDefaultName(setupState.onlineName);
      if (typeof GameEngine.syncLocalizedNames === 'function') {
        GameEngine.syncLocalizedNames();
      }
      const st = GameEngine.getState();
      if (currentScreen === 'game' && st) {
        renderGame(st);
      } else if (currentScreen === 'setup') {
        renderSetup();
      } else {
        renderTitle();
      }
      if (manualState.open) {
        renderManualDrawer();
      }
      if (uiState.codexCategory) {
        renderCodexOverlay();
      }
      if (uiState.lightbox) {
        renderLightbox();
      }
      syncAudioButtonsUI();
    });
  }

  // 訂閱線上房間與公開大廳狀態變更：即時同步大廳成員、公開房清單、斷線重連與自動切入牌桌
  if (typeof NetClient !== 'undefined' && NetClient.subscribe) {
    NetClient.subscribe((netSnap) => {
      if (netSnap.inMatch && GameEngine.getState()) {
        stopQuickMatchTimer();
        if (currentScreen !== 'game') {
          currentScreen = 'game';
          renderGame(GameEngine.getState());
        } else {
          const pill = document.getElementById('btn-topbar-room-pill');
          if (pill) {
            const dot = pill.querySelector('.net-dot');
            if (dot) dot.className = `net-dot status-${netSnap.status}`;
          }
        }
        return;
      }
      if (currentScreen === 'setup' && setupState.mode === 'online') {
        const activeId = document.activeElement ? document.activeElement.id : '';
        const isTypingInput =
          activeId === 'inp-online-name' || activeId === 'inp-join-code' || activeId === 'inp-ws-url';
        if (isTypingInput && !netSnap.roomCode) {
          // 玩家正在輸入文字時僅局部刷新公開房徽章與連線點，避免中斷打字焦點
          const pubCountEl = document.getElementById('online-public-tab-count');
          if (pubCountEl) pubCountEl.textContent = String((netSnap.publicRooms || []).length);
          const wsDotEl = document.querySelector('.online-ws-status .net-dot');
          if (wsDotEl) wsDotEl.className = `net-dot status-${netSnap.status}`;
          return;
        }
        renderSetup();
      }
    });
  }

  SoundFX.onChange(syncAudioButtonsUI);
  GameEngine.subscribe(renderGame);
  preloadAllCardImages();

  // 啟動時檢查：1) 邀請連結 ?room=XXXXXX → 直達線上私人開房並自動填入房號；2) 已儲存 seatToken 且有有效後端 → 自動斷線重連
  const initNetSnap = typeof NetClient !== 'undefined' ? NetClient.getSnapshot() : null;
  if (initNetSnap && initNetSnap.inviteCodeFromUrl) {
    setupState.mode = 'online';
    setupState.onlineSubTab = 'private';
    setupState.joinCodeInput = initNetSnap.inviteCodeFromUrl;
    renderSetup();
    if (
      !initNetSnap.needsServerUrl &&
      initNetSnap.savedSession &&
      initNetSnap.savedSession.roomCode === initNetSnap.inviteCodeFromUrl
    ) {
      NetClient.reconnectSavedSession(initNetSnap.savedSession).catch(() => {});
    }
  } else if (initNetSnap && initNetSnap.savedSession && !initNetSnap.needsServerUrl) {
    setupState.mode = 'online';
    renderSetup();
    NetClient.reconnectSavedSession(initNetSnap.savedSession).catch(() => {});
  } else {
    renderTitle();
  }

  return { openLightbox, closeLightbox, setViewerId, showWeaknessObserverNotice };
})();
