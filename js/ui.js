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

  // 本機開局設定狀態（預設 3 人局：1 真人隊長 + 2 智能 AI，玩家可自由切換為全真人或任意混合）
  let setupState = {
    playerCount: 3,
    names: ['艾倫', '克萊兒', '馬修', '蘇菲'],
    isAI: [false, true, true, true],
    captainIndex: 0,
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

  // 設定頁卡牌圖鑑分類定義（涵蓋全部 39 張上載實卡）
  function getCodexCategories() {
    const roleOrder = ['role_captain', 'role_investigator', 'role_chronicler', 'role_cultist', 'role_realist'];
    const allCards = Object.values(CARD_DEFS);
    return [
      {
        id: 'roles',
        label: '人物／身分卡',
        icon: SVG_ICONS.roles,
        desc: '1 位公開隊長與 4 種階段二秘密抽取的身分辨認卡（各自擁有獨立勝利條件）',
        cards: roleOrder.map((id) => ({
          src: ROLE_DEFS[id].image,
          title: ROLE_DEFS[id].name,
          subtitle: ROLE_DEFS[id].goalSummary,
          badge: id === 'role_captain' ? '公開隊長' : '秘密身分',
        })),
      },
      {
        id: 'locations',
        label: '地點卡牌',
        icon: SVG_ICONS.pin,
        desc: '1951 年河谷小鎮 8 大探索與終局地點，各具專屬 3D6 / 4D6 檢定條件與獎懲',
        cards: LOCATION_ORDER.map((id) => {
          const d = LOCATION_DEFS[id];
          return {
            src: d.image,
            title: `${d.number}. ${d.name}`,
            subtitle: d.checkLabel,
            badge: id === 'hospital' ? '起點' : id === 'altar' ? '終局' : id === 'attic' ? '隊長禁入' : '探索',
          };
        }),
      },
      {
        id: 'story',
        label: '階段與結局卡',
        icon: SVG_ICONS.scroll,
        desc: '三段主線劇情任務卡與兩大結局分支卡，達成條件時全體翻開推進',
        cards: [
          ...[1, 2, 3].map((s) => ({
            src: STAGE_DEFS[s].image,
            title: STAGE_DEFS[s].name,
            subtitle: STAGE_DEFS[s].shortObjective(3),
            badge: `階段 ${s}`,
          })),
          ...[1, 2].map((e) => ({
            src: ENDING_DEFS[e].image,
            title: ENDING_DEFS[e].name,
            subtitle: e === 1 ? '成功阻止奉獻典禮的倖存結局' : '災難失控或牌庫耗盡的沉沒結局',
            badge: `結局 ${e}`,
          })),
        ],
      },
      {
        id: 'actions',
        label: '行動／調整／幫助卡',
        icon: SVG_ICONS.cards,
        desc: '共同牌庫核心手牌：骰子調整卡（4 種）、生存行動卡（5 種）與多人局幫助卡（6 種）',
        cards: allCards
          .filter((c) => c.category !== 'weakness')
          .map((c) => ({
            src: c.image,
            title: c.name,
            subtitle: c.summary,
            badge: `${c.category === 'dice' ? '調骰' : c.category === 'help' ? '幫助' : '生存'} ×${c.count}`,
          })),
      },
      {
        id: 'weakness',
        label: '弱點卡牌',
        icon: SVG_ICONS.skull,
        desc: '抽到時強制立即亮出並生效，不佔手牌上限、不可棄掉規避，結算後進棄牌堆',
        cards: allCards
          .filter((c) => c.category === 'weakness')
          .map((c) => ({
            src: c.image,
            title: c.name,
            subtitle: c.summary,
            badge: `弱點 ×${c.count}`,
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

  // 全域圖片 onerror 自動重試與除錯提示（絕不顯示沉默黑框）
  window.__onCardImgError = function (imgEl) {
    if (!imgEl) return;
    const origSrc = imgEl.dataset.origSrc || imgEl.getAttribute('src') || '';
    const retries = Number(imgEl.dataset.retryCount || 0);
    if (retries < 1) {
      imgEl.dataset.retryCount = String(retries + 1);
      const sep = origSrc.includes('?') ? '&' : '?';
      setTimeout(() => {
        imgEl.src = `${origSrc}${sep}retry=${Date.now()}`;
      }, 320);
      return;
    }

    console.error(`[1951 卡圖載入失敗] ${imgEl.alt || '未命名'} -> ${origSrc}`);
    const parent = imgEl.parentElement;
    if (!parent || parent.querySelector('.img-error-box')) return;
    imgEl.style.opacity = '0.08';

    const box = document.createElement('div');
    box.className = 'img-error-box';
    box.innerHTML = `
      <div>⚠️ 圖片載入失敗</div>
      <div style="font-weight:600;">${esc(imgEl.alt || '卡牌')}</div>
      <div class="img-error-path">${esc(origSrc)}</div>
      <button type="button" class="btn-sm btn-gold">重試</button>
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
    return `<img class="card-img" src="${esc(src)}" data-orig-src="${esc(src)}" alt="${esc(alt)}" loading="eager" decoding="sync" onerror="window.__onCardImgError(this)" />`;
  }

  let lastFocusedAmbienceLoc = 'hospital';

  function syncAudioButtonsUI() {
    const audio = SoundFX.getAudioState();

    const titleMuteBtn = document.getElementById('btn-title-mute');
    if (titleMuteBtn) {
      titleMuteBtn.innerHTML = audio.muted ? '🔇 靜音中' : '🔊 音效開';
      titleMuteBtn.classList.toggle('is-audio-off', audio.muted);
      titleMuteBtn.setAttribute('aria-pressed', audio.muted ? 'true' : 'false');
    }
    const titleBgmBtn = document.getElementById('btn-title-bgm');
    if (titleBgmBtn) {
      titleBgmBtn.innerHTML = audio.bgmMuted ? '🎵 配樂關' : '🎵 配樂開';
      titleBgmBtn.classList.toggle('is-audio-off', audio.bgmMuted);
      titleBgmBtn.setAttribute('aria-pressed', audio.bgmMuted ? 'true' : 'false');
    }
    const titleAmbBtn = document.getElementById('btn-title-amb');
    if (titleAmbBtn) {
      titleAmbBtn.innerHTML = `${SVG_ICONS.mist}<span>${audio.ambienceMuted ? '環境關' : '環境開'}</span>`;
      titleAmbBtn.classList.toggle('is-audio-off', audio.ambienceMuted);
      titleAmbBtn.setAttribute('aria-pressed', audio.ambienceMuted ? 'true' : 'false');
    }

    const setupMuteBtn = document.getElementById('btn-setup-toggle-mute');
    if (setupMuteBtn) {
      setupMuteBtn.innerHTML = audio.muted ? '<span>🔇 靜音</span>' : '<span>🔊 音效</span>';
      setupMuteBtn.classList.toggle('is-audio-off', audio.muted);
      setupMuteBtn.setAttribute('aria-pressed', audio.muted ? 'true' : 'false');
    }
    const setupBgmBtn = document.getElementById('btn-setup-toggle-bgm');
    if (setupBgmBtn) {
      setupBgmBtn.innerHTML = audio.bgmMuted ? '<span>🎵 關樂</span>' : '<span>🎵 配樂</span>';
      setupBgmBtn.classList.toggle('is-audio-off', audio.bgmMuted);
      setupBgmBtn.setAttribute('aria-pressed', audio.bgmMuted ? 'true' : 'false');
    }
    const setupAmbBtn = document.getElementById('btn-setup-toggle-amb');
    if (setupAmbBtn) {
      setupAmbBtn.innerHTML = `${SVG_ICONS.mist}<span>${audio.ambienceMuted ? '關景' : '環境'}</span>`;
      setupAmbBtn.classList.toggle('is-audio-off', audio.ambienceMuted);
      setupAmbBtn.setAttribute('aria-pressed', audio.ambienceMuted ? 'true' : 'false');
    }

    const topMuteBtn = document.getElementById('btn-toggle-mute');
    if (topMuteBtn) {
      topMuteBtn.textContent = audio.muted ? '🔇' : '🔊';
      topMuteBtn.title = audio.muted ? '開啟全部音訊' : '總靜音（全部音軌）';
      topMuteBtn.classList.toggle('is-audio-off', audio.muted);
      topMuteBtn.setAttribute('aria-pressed', audio.muted ? 'true' : 'false');
    }
    const topBgmBtn = document.getElementById('btn-toggle-bgm');
    if (topBgmBtn) {
      topBgmBtn.textContent = '🎵';
      topBgmBtn.title = audio.bgmMuted ? '開啟背景配樂（BGM）' : '關閉背景配樂（BGM）';
      topBgmBtn.classList.toggle('is-audio-off', audio.bgmMuted);
      topBgmBtn.setAttribute('aria-pressed', audio.bgmMuted ? 'true' : 'false');
    }
    const topAmbBtn = document.getElementById('btn-toggle-amb');
    if (topAmbBtn) {
      topAmbBtn.innerHTML = SVG_ICONS.mist;
      topAmbBtn.title = audio.ambienceMuted ? '開啟場景環境底噪（Ambience）' : '關閉場景環境底噪（Ambience）';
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
    SoundFX.setDucking('lightbox', false);
    renderLightbox();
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
      el.textContent = `✦ 全部 ${preloadStatus.total} 張高清卡圖已預載就緒`;
      el.classList.add('is-done');
    } else if (preloadStatus.total > 0) {
      el.textContent = `正在預載卡圖至記憶體 ${preloadStatus.loaded} / ${preloadStatus.total}…`;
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
        <div class="title-audio-bar" aria-label="音訊設定">
          <button type="button" class="title-audio-btn ${audio.bgmMuted ? 'is-audio-off' : ''}" id="btn-title-bgm" aria-pressed="${audio.bgmMuted ? 'true' : 'false'}">
            ${audio.bgmMuted ? '🎵 配樂關' : '🎵 配樂開'}
          </button>
          <button type="button" class="title-audio-btn ${audio.ambienceMuted ? 'is-audio-off' : ''}" id="btn-title-amb" aria-pressed="${audio.ambienceMuted ? 'true' : 'false'}">
            ${SVG_ICONS.mist}<span>${audio.ambienceMuted ? '環境關' : '環境開'}</span>
          </button>
          <button type="button" class="title-audio-btn ${audio.muted ? 'is-audio-off' : ''}" id="btn-title-mute" aria-pressed="${audio.muted ? 'true' : 'false'}">
            ${audio.muted ? '🔇 靜音中' : '🔊 音效開'}
          </button>
        </div>

        <div class="title-bg-wrap">
          <img
            class="title-bg-img"
            src="${esc(SCENE_IMAGES.titleVillage)}"
            data-orig-src="${esc(SCENE_IMAGES.titleVillage)}"
            alt="1951 年荒廢的法國村落廣場"
            onerror="window.__onCardImgError(this)"
          />
        </div>
        <div class="title-mist-css"></div>
        <div class="title-mist-css layer-2"></div>
        <canvas class="title-fx-canvas" id="title-fx-canvas"></canvas>
        <div class="title-vignette"></div>

        <header class="title-header-block">
          <div class="title-dateline">1951 年 8 月 16 日 • PONT-SAINT-ESPRIT</div>
          <h1 class="title-main-heading">1951：被詛咒的麵包</h1>
          <div class="title-en-sub">1951: The Cursed Bread</div>
          <p class="title-tagline">
            法國河谷小鎮麥角異變 × 克蘇魯暗黑調查桌遊<br />
            在狂亂與猜忌吞噬整座村莊之前，找出真相並阻止祭壇典禮
          </p>
        </header>

        <div class="title-cta-block">
          <button type="button" class="btn-title-start" id="btn-enter-setup">
            調查開始
          </button>
          <div class="title-footnote">支援 1～4 人單機輪流（Hotseat）與真人／智能 AI 混合對戰</div>
          <div class="title-preload-pill ${preloadStatus.done ? 'is-done' : ''}" id="title-preload-status">
            ${
              preloadStatus.done
                ? `✦ 全部 ${preloadStatus.total} 張高清卡圖已預載就緒`
                : `正在預載卡圖至記憶體 ${preloadStatus.loaded} / ${preloadStatus.total || 41}…`
            }
          </div>
        </div>
      </main>
    `;

    startTitleFx();
    updatePreloadBadge();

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

    document.getElementById('btn-enter-setup').addEventListener('click', () => {
      SoundFX.playSoftClick();
      const screenEl = document.getElementById('title-screen');
      if (screenEl) screenEl.classList.add('screen-leave');
      setTimeout(() => {
        stopTitleFx();
        renderSetup();
      }, 390);
    });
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
        <div class="modal-box codex-modal" role="dialog" aria-modal="true" aria-label="卡牌分類圖鑑">
          <div class="modal-header codex-header">
            <div class="codex-title-group">
              <span class="codex-kicker">CARD ARCHIVE • 1951 實卡圖鑑</span>
              <h2 class="modal-title">${activeCat.icon} ${esc(activeCat.label)}（${activeCat.cards.length} 張）</h2>
            </div>
            <button type="button" class="btn-ghost codex-close-btn" id="btn-close-codex" aria-label="關閉圖鑑">
              ✕ 關閉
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

          <div class="codex-desc">${esc(activeCat.desc)}（點擊任意卡面可放大並左右翻閱高清原圖）</div>

          <div class="codex-grid">
            ${activeCat.cards
              .map(
                (card, idx) => `
              <article class="codex-card-item" data-codex-card-idx="${idx}" title="點擊放大檢視【${esc(card.title)}】">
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
            <button type="button" class="btn-gold" id="btn-close-codex-foot">關閉圖鑑</button>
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
              placeholder="玩家 ${i + 1}"
              aria-label="玩家 ${i + 1} 名稱"
            />
          </div>

          <div class="seat-toggle-group mode-group" role="group" aria-label="玩家 ${i + 1} 真人或 AI 切換">
            <button
              type="button"
              class="seat-pill-btn ${!isAI ? 'is-active-human' : ''}"
              data-set-ai-idx="${i}"
              data-set-ai-val="0"
            >${humanIconSvg}<span>真人</span></button>
            <button
              type="button"
              class="seat-pill-btn ${isAI ? 'is-active-ai' : ''}"
              data-set-ai-idx="${i}"
              data-set-ai-val="1"
              ${n === 1 ? 'disabled title="1 人局固定為真人調查員"' : ''}
            >${aiIconSvg}<span>AI</span></button>
          </div>

          <div class="seat-toggle-group role-group" role="group" aria-label="玩家 ${i + 1} 角色定位切換">
            <button
              type="button"
              class="seat-pill-btn ${isCap ? 'is-active-cap' : ''}"
              data-set-cap-idx="${i}"
              title="隊長：8 HP、同地承傷與治療、多人局禁入聖堂樓閣（全隊固定 1 名）"
            >${crownIconSvg}<span>隊長 (8HP)</span></button>
            <button
              type="button"
              class="seat-pill-btn ${!isCap ? 'is-active-member' : ''}"
              data-set-member-idx="${i}"
              ${isCap ? 'disabled title="全隊至少且只能有 1 名隊長；請點選其他座位的「隊長」以轉移"' : ''}
            ><span>其他調查員 (6HP)</span></button>
          </div>
        </div>
      `;
    }

    const capName = setupState.names[setupState.captainIndex] || `玩家 ${setupState.captainIndex + 1}`;
    const mixText =
      n === 1
        ? `1 真人（隊長：${capName}，8 HP） ｜ 共同牌庫 37 張（無幫助卡） ｜ 第 1 次抽乾觸發結局 2`
        : `${humanCount} 真人 + ${aiCount} AI  |  隊長：${capName}（8 HP，禁入聖堂樓閣） |  共同牌庫 49 張  |  第 ${
            n <= 2 ? '1' : '2'
          } 次抽乾觸發結局 2`;

    appEl.innerHTML = `
      <main class="setup-screen setup-v2 screen-enter" id="setup-screen">
        <div class="setup-ambient-bg" aria-hidden="true">
          <img src="${esc(SCENE_IMAGES.titleVillage)}" alt="" />
        </div>

        <div class="setup-v2-shell">
          <!-- 頂部抬頭列：左標題＋巴洛克卷草｜右「遊戲說明書」與「返回封面」 -->
          <header class="setup-masthead">
            <div class="setup-brand-block">
              <div class="setup-v2-kicker">1951 • PONT-SAINT-ESPRIT</div>
              <div class="setup-v2-title-row">
                <h1 class="setup-v2-title">1951：被詛咒的麵包</h1>
                <svg class="title-flourish-svg" viewBox="0 0 66 44" fill="none" aria-hidden="true">
                  <path d="M2 22h22c8 0 13-7 10-13-2.5-5-9.5-3-9 2.5.4 4.5 5 6.5 10 4.5 6-2.5 11-1 15 6-4 7-9 8.5-15 6-5-2-9.6 0-10 4.5-.5 5.5 6.5 7.5 9 2.5 3-6-2-13-10-13" stroke="#c59b5f" stroke-width="1.6" stroke-linecap="round"/>
                  <circle cx="57" cy="22" r="2.6" fill="#e6c483"/>
                </svg>
              </div>
              <div class="setup-v2-underline" aria-hidden="true"></div>
              <p class="setup-v2-subtitle">五位身懷隱秘的調查員即將踏入河谷小鎮。</p>
            </div>

            <div class="setup-top-actions">
              <button type="button" class="ornate-top-btn ${SoundFX.isBgmMuted() ? 'is-audio-off' : ''}" id="btn-setup-toggle-bgm" title="切換背景配樂（BGM）" aria-pressed="${SoundFX.isBgmMuted() ? 'true' : 'false'}">
                <span>${SoundFX.isBgmMuted() ? '🎵 關樂' : '🎵 配樂'}</span>
              </button>
              <button type="button" class="ornate-top-btn ${SoundFX.isAmbienceMuted() ? 'is-audio-off' : ''}" id="btn-setup-toggle-amb" title="切換場景環境底噪（Ambience）" aria-pressed="${SoundFX.isAmbienceMuted() ? 'true' : 'false'}">
                ${SVG_ICONS.mist}<span>${SoundFX.isAmbienceMuted() ? '關景' : '環境'}</span>
              </button>
              <button type="button" class="ornate-top-btn ${SoundFX.isMuted() ? 'is-audio-off' : ''}" id="btn-setup-toggle-mute" title="靜音切換（全部音效與配樂）" aria-pressed="${SoundFX.isMuted() ? 'true' : 'false'}">
                <span>${SoundFX.isMuted() ? '🔇 靜音' : '🔊 音效'}</span>
              </button>
              <button type="button" class="ornate-top-btn" id="btn-setup-open-manual">
                ${SVG_ICONS.book}<span>遊戲說明書</span>
              </button>
              <button type="button" class="ornate-top-btn" id="btn-back-title">
                <span>← 返回封面</span>
              </button>
            </div>
          </header>

          <!-- 主體左右雙欄：左五位調查員主視覺框＋羊皮紙綬帶｜右對戰與角色設定面板 -->
          <div class="setup-two-col">
            <section class="setup-artwork-col">
              <div class="ornate-frame setup-artwork-frame">
                <span class="orn-corner tl">${cornerFiligreeSvg}</span>
                <span class="orn-corner tr">${cornerFiligreeSvg}</span>
                <span class="orn-corner bl">${cornerFiligreeSvg}</span>
                <span class="orn-corner br">${cornerFiligreeSvg}</span>

                <div class="setup-artwork-inner" id="btn-artwork-codex" title="點擊瀏覽 5 張角色原卡與全套 39 張卡牌圖鑑">
                  <img
                    class="setup-artwork-img"
                    src="${esc(SCENE_IMAGES.setupInvestigators)}"
                    alt="五位調查員：隊長・清醒的調查員・偏執的記錄者・古神的狂信徒・冷酷的現實主義者"
                    loading="eager"
                    decoding="sync"
                  />
                  <div class="setup-artwork-vignette" aria-hidden="true"></div>
                  <button type="button" class="artwork-codex-chip" id="btn-setup-open-codex">
                    ${SVG_ICONS.cards} 瀏覽 39 張原卡圖鑑
                  </button>
                </div>

                <!-- 底部做舊羊皮紙綬帶（對齊設計圖） -->
                <div class="setup-ribbon-banner">
                  <span class="ribbon-tail left" aria-hidden="true"></span>
                  <span class="ribbon-text">五位調查員：隊長・清醒的調查員・偏執的記錄者・古神的狂信徒・冷酷的現實主義者</span>
                  <span class="ribbon-tail right" aria-hidden="true"></span>
                </div>
              </div>
            </section>

            <section class="ornate-frame setup-panel-ornate">
              <span class="orn-corner tl">${cornerFiligreeSvg}</span>
              <span class="orn-corner tr">${cornerFiligreeSvg}</span>
              <span class="orn-corner bl">${cornerFiligreeSvg}</span>
              <span class="orn-corner br">${cornerFiligreeSvg}</span>

              <div class="setup-panel-head-bar">
                <h2>對戰與角色設定</h2>
              </div>

              <div class="setup-panel-body">
                <div class="setup-group-block">
                  <div class="setup-v2-label">1. 調查員人數</div>
                  <div class="count-picker-v2">
                    ${[1, 2, 3, 4]
                      .map(
                        (num) => `
                      <button type="button" class="count-btn-v2 ${n === num ? 'active' : ''}" data-set-count="${num}">
                        ${num} 人局
                      </button>
                    `
                      )
                      .join('')}
                  </div>
                </div>

                <div class="setup-group-block seats-block">
                  <div class="setup-v2-label">2. 席次設定（真人／AI 與唯一隊長）</div>
                  <div class="seat-rows-stack">${rowsHtml}</div>
                </div>

                <div class="setup-summary-plaque">
                  ${esc(mixText)}
                  ${
                    n > 1 && humanCount === 0
                      ? '<div class="setup-all-ai-tip">提示：目前為全 AI 觀戰局，可隨時將任一座位切回【真人】。</div>'
                      : ''
                  }
                </div>

                <button type="button" class="btn-lantern-cta" id="btn-start-game">
                  <span class="cta-lantern" aria-hidden="true">${MINI_LANTERN_SVG}</span>
                  <span class="cta-text">點亮提燈・正式開始遊戲</span>
                  <span class="cta-lantern" aria-hidden="true">${MINI_LANTERN_SVG}</span>
                </button>
              </div>
            </section>
          </div>
        </div>
      </main>
    `;

    // 綁定設定事件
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
      uiState.codexCategory = null;
      closeGameManual();
      const el = document.getElementById('setup-screen');
      if (el) el.classList.add('screen-leave');
      setTimeout(() => renderTitle(), 350);
    });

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

    document.getElementById('btn-start-game').addEventListener('click', () => {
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

    renderCodexOverlay();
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

    const cardEl = document.createElement('div');
    cardEl.className = 'weakness-observer-card';
    cardEl.setAttribute('role', 'status');
    cardEl.setAttribute('aria-live', 'polite');
    cardEl.dataset.weaknessObserverId = String(payload.id || '');
    cardEl.innerHTML = `
      <div class="card-frame weakness-obs-thumb">
        ${cardImgHtml(payload.cardImage, payload.cardName)}
      </div>
      <div class="weakness-obs-body">
        <div class="weakness-obs-top">
          <span class="weakness-obs-kicker">⚠️ 弱點牌展示通知</span>
          <span class="weakness-obs-src">${esc(payload.source || '抽牌')}</span>
        </div>
        <div class="weakness-obs-title">
          ${payload.drawerIsAI ? '🤖 ' : ''}<strong>${esc(payload.drawerName)}</strong> 抽到了【${esc(payload.cardName)}】
        </div>
        <div class="weakness-obs-desc">
          ${
            payload.shielded
              ? '🛡️ 已由【破除幻覺】護盾抵銷本次弱點效果！'
              : esc(payload.summary || '立即生效並置入棄牌堆。')
          }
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

    // 階段翻牌或交接進行中先暫緩顯示，待前置彈窗關閉後無縫浮現，避免疊層衝突
    if (state.pendingModals.length > 0) {
      weaknessRevealState.activeId = null;
      weaknessRevealRoot.innerHTML = '';
      SoundFX.setDucking('weakness', false);
      return;
    }

    const reveal = state.weaknessReveal;

    // 非抽牌者（例如雙開／遠端其他玩家視角）：絕不顯示阻塞彈窗與確認按鈕！
    if (!isLocalDrawerForWeakness(reveal)) {
      weaknessRevealState.activeId = null;
      weaknessRevealRoot.innerHTML = '';
      SoundFX.setDucking('weakness', false);
      return;
    }

    SoundFX.setDucking('weakness', true);

    if (weaknessRevealState.activeId === reveal.id && weaknessRevealRoot.innerHTML !== '') {
      return;
    }
    weaknessRevealState.activeId = reveal.id;

    const def = CARD_DEFS[reveal.card.cardId];
    const drawer = GameEngine.getPlayer(reveal.drawerId);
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
        <div class="modal-box weakness-modal ritual-modal-enter" role="dialog" aria-modal="true" aria-label="弱點牌觸發確認">
          <div class="ritual-banner crimson">⚠️ 弱點牌觸發 • CURSED WEAKNESS</div>
          <div class="modal-header">
            <h2 class="modal-title crimson">${esc(def.name)}</h2>
            <div class="weakness-meta-chips">
              <span class="stat-chip danger">抽牌者：${esc(drawer.name)}</span>
              <span class="stat-chip">來源：${esc(reveal.source || '抽牌')}</span>
            </div>
          </div>
          <div class="modal-card-showcase" style="grid-template-columns:210px 1fr;">
            <div class="card-frame weakness-card-glow" data-zoom-src="${esc(def.image)}" data-zoom-title="${esc(def.name)}" id="weak-modal-img" title="點擊放大檢視完整卡面">
              ${cardImgHtml(def.image, def.name)}
            </div>
            <div style="display:flex;flex-direction:column;gap:10px;">
              <div style="font-size:14.5px;line-height:1.68;color:#f7dce0;font-weight:500;">
                ${esc(def.summary)}
              </div>
              <div style="font-size:12px;color:var(--parchment-dim);">
                抽到強制立即生效・不佔手牌上限與出牌額度・結算後進棄牌堆。
              </div>
              ${
                shielded
                  ? `<div class="setup-meta-note" style="border-left-color:var(--sage);color:#cce0d1;">
                      🛡️ 「${esc(drawer.name)}」身上有【破除幻覺】護盾，確認後將自動抵銷此弱點效果！
                    </div>`
                  : ''
              }
            </div>
          </div>
          <div class="modal-footer">
            <button type="button" class="btn-crimson" id="btn-confirm-weakness" style="padding:10px 28px;font-size:14.5px;">確認</button>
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
        // 先立即清空獨立遮罩與 pointer-events，再交由引擎結算，徹底杜絕黑屏或停滯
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
      <span><strong>任務線索已籌集</strong>（已獻上 ${count} 個線索）</span>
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
    // 隊長／提燈偵探禮帽剪影
    '<svg viewBox="0 0 64 64" class="avatar-svg" aria-hidden="true"><path d="M12 58c2-11 10-16 20-16s18 5 20 16H12z" fill="currentColor" opacity="0.9"/><circle cx="32" cy="27" r="10.5" fill="currentColor"/><path d="M15 22c4-1 30-1 34 0-3-2-6-3-7-8-2-4-18-4-20 0-1 5-4 6-7 8z" fill="#14181c" stroke="currentColor" stroke-width="1.6"/><path d="M22 44l10 8 10-8" fill="none" stroke="#14181c" stroke-width="2.4"/></svg>',
    // 貝雷帽記者剪影
    '<svg viewBox="0 0 64 64" class="avatar-svg" aria-hidden="true"><path d="M13 58c2-11 9-16 19-16s17 5 19 16H13z" fill="currentColor" opacity="0.9"/><circle cx="32" cy="29" r="10" fill="currentColor"/><path d="M18 22c2-9 18-12 28-5-4 4-11 6-28 5z" fill="#14181c" stroke="currentColor" stroke-width="1.6"/><circle cx="33" cy="12" r="1.8" fill="currentColor"/></svg>',
    // 高領醫師／學者剪影
    '<svg viewBox="0 0 64 64" class="avatar-svg" aria-hidden="true"><path d="M12 58c3-12 10-17 20-17s17 5 20 17H12z" fill="currentColor" opacity="0.9"/><circle cx="32" cy="27" r="10" fill="currentColor"/><path d="M22 25h20M26 27a3 3 0 1 0 6 0 3 3 0 1 0-6 0zm6 0a3 3 0 1 0 6 0 3 3 0 1 0-6 0z" fill="none" stroke="#14181c" stroke-width="1.6"/><path d="M26 42l6 9 6-9" fill="none" stroke="#14181c" stroke-width="2"/></svg>',
    // 斗篷抄寫員／旅人剪影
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
        ${player.isCaptain ? '<span class="avatar-crown" title="隊長（8 HP・同地承傷與治療）">👑</span>' : ''}
      </div>
    `;
  }

  function showTurnBanner(playerName, isCaptain) {
    turnBannerRoot.innerHTML = '';
    const el = document.createElement('div');
    el.className = 'turn-banner-overlay';
    el.innerHTML = `
      <div class="turn-banner-text">✦ 輪到你的回合 ✦</div>
      <div class="turn-banner-sub">${isCaptain ? '👑 ' : ''}${esc(playerName)}</div>
    `;
    turnBannerRoot.appendChild(el);
    setTimeout(() => {
      if (el.parentNode) el.remove();
    }, 1500);
  }

  function pushActionToast(text, tone = 'info') {
    if (currentScreen !== 'game') return;
    // 略過開局初始化純敘述行與回合分隔線，避免與中央回合橫幅重疊
    if (text.startsWith('調查開始！') || text.startsWith('── 第 ')) return;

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
    return `<div class="tray-die pip-die" data-tray-die="${idx}" data-die-val="${val}" style="--die-rot:${rot}deg;" aria-label="${val} 點">${renderDiePipsInner(val)}</div>`;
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
    const isAiTurn = Boolean(active && active.isAI);
    const stageDef = STAGE_DEFS[state.stage];
    const teamClues = GameEngine.getTotalTeamClues();
    const stageClueReq = !isAiTurn ? GameEngine.canSubmitStageClues() : null;
    const currLoc = state.locations[active.location];
    const currLocDef = LOCATION_DEFS[active.location];
    const exhaustLimit = state.players.length <= 2 ? 1 : 2;
    const isBlocked = Boolean(
      isAiTurn || isTrayRolling || state.activeRoll || GameEngine.hasBlockingModal() || state.phase === 'ended'
    );

    // 輪到真人玩家回合：在無阻擋彈窗時觸發鐘鳴音效＋短暫中央橫幅＋底部板塊金光
    shouldFlashBoardThisRender = false;
    if (
      state.phase === 'playing' &&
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
        const locShort = LOCATION_DEFS[p.location].shortName;
        const apShown = isAct ? p.ap : Math.max(0, 2 + p.pendingBonusAp - p.apPenaltyNext);
        const apBase = Math.max(2, apShown);
        const pHandLimit = GameEngine.getHandLimit(p);

        return `
          <div class="rail-player-wrap ${isAct ? 'is-active' : ''}">
            <article class="rail-player-card ${isAct ? 'is-active' : ''} ${p.dead ? 'is-dead' : ''}" data-rail-player="${p.id}" title="${esc(p.name)}｜${p.isCaptain ? '隊長' : '調查員'}｜位於 ${esc(LOCATION_DEFS[p.location].name)}｜線索 ${p.clues}｜手牌 ${p.hand.length}/${pHandLimit}">
              ${renderAvatarHtml(p, 'rail')}
              <div class="rail-card-body">
                <div class="rail-name-line">
                  <span class="rail-player-name">${esc(p.name)}${p.isCaptain ? ' <small class="cap-paren">(隊長)</small>' : ''}</span>
                  ${p.isAI ? '<span class="rail-ai-chip">AI</span>' : ''}
                </div>
                <div class="rail-stat-row row-primary">
                  <span class="rail-heart-stat">${SVG_ICONS.heart} <strong>${p.hp}/${p.maxHp}</strong></span>
                  <span class="rail-ap-text">AP <strong>${isAct ? `${apShown}/${apBase}` : apShown}</strong></span>
                </div>
                <div class="rail-stat-row row-secondary">
                  <span class="rail-clue-chip" title="持有線索">${SVG_ICONS.clue} <strong>${p.clues}</strong></span>
                  <span class="rail-hand-chip" title="手牌張數">手牌 <strong>${p.hand.length}/${pHandLimit}</strong></span>
                  <span class="rail-loc-chip" title="目前地點">${SVG_ICONS.pin} ${esc(locShort)}</span>
                </div>
              </div>
            </article>
            ${
              p.dead
                ? '<div class="rail-hanging-tab dead">✕ 已陣亡</div>'
                : p.escaped
                ? '<div class="rail-hanging-tab escaped">✦ 已逃離</div>'
                : isAct
                ? p.isAI
                  ? `<div class="rail-hanging-tab active is-ai"><span>🤖 行動中</span><button type="button" class="rail-ff-btn" id="btn-ai-fast-forward-board">⏩ 快轉</button></div>`
                  : `<div class="rail-hanging-tab active">★ 輪到你的回合</div>`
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
        stageShortProgress = `離院線索 <strong>${teamClues}/${needStageClues}</strong>`;
      } else {
        const nonCaps = state.players.filter((p) => !p.isCaptain && !p.dead && !p.escaped);
        const arrived =
          state.players.length === 1
            ? state.players[0].location === 'attic'
              ? 1
              : 0
            : nonCaps.filter((p) => p.location === 'attic').length;
        const totalNeed = state.players.length === 1 ? 1 : nonCaps.length;
        stageShortProgress = `樓閣集合 <strong>${arrived}/${totalNeed}</strong>`;
      }
    } else if (state.stage === 2) {
      stageShortProgress = `醫院獻索 <strong>${teamClues}/${needStageClues}</strong>`;
    } else {
      stageShortProgress = `祭壇 4D6`;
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

      // 全部 8 個地點皆統一由 location.clues 動態渲染放大鏡徽章（並以 min-height + flex-shrink: 0 鎖定卡底，絕不遺漏或被擠壓）
      const subBadges = [
        `<span class="loc-under-pill clues" data-loc-clues="${clueCount}" data-loc-id="${locId}">${SVG_ICONS.clue} ×${clueCount}</span>`,
      ];
      if (locId === 'altar') {
        subBadges.push('<span class="loc-under-pill end">終局地點</span>');
      }
      if (locId === 'attic') {
        subBadges.push(`<span class="loc-under-pill forbid ${isCaptainBlocked ? 'is-active' : ''}">隊長禁入</span>`);
      }
      if (locState.droppedClues > 0) {
        subBadges.push(`<span class="loc-under-pill dropped">掉落 +${locState.droppedClues}</span>`);
      }
      if (moveCheck.ok) {
        subBadges.push(`<span class="loc-under-pill move">${moveCheck.cost === 0 ? '免費移' : `${moveCheck.cost}AP`}</span>`);
      }

      return `
        <div class="location-node" data-loc-node="${locId}" style="grid-column:${def.col};grid-row:${def.row};">
          <div
            class="card-frame living-card location-card-wrap ${isCurrent ? 'is-current is-check-target' : ''} ${moveCheck.ok ? 'is-reachable' : ''} ${isCaptainBlocked ? 'is-forbidden' : ''} ${locFxCls}"
            style="--anim-delay:${delaySec}s;"
            data-loc-click="${locId}"
            data-zoom-src="${esc(def.image)}"
            data-zoom-title="${def.number}. ${esc(def.name)}"
            title="${moveCheck.ok ? `點擊移動至【${def.name}】（消耗 ${moveCheck.cost} AP）；點 🔍 或右鍵放大` : `【${def.name}】點擊或右鍵放大檢視`}"
          >
            ${cardImgHtml(def.image, def.name)}
            <button type="button" class="loc-zoom-btn" data-loc-zoom="${locId}" title="放大檢視地點卡">🔍</button>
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
          title="${esc(p.name)}（${p.isCaptain ? '隊長' : '調查員'}）"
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

    // 側區：共同牌庫與棄牌堆
    const topDiscard = state.discardPile.length > 0 ? state.discardPile[state.discardPile.length - 1] : null;
    const topDiscardDef = topDiscard ? CARD_DEFS[topDiscard.cardId] : null;

    // 側區：骰盅（Dice Tray）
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
              ? `${esc(state.lastRollSummary.playerName)} [6,6,6] ✨王炸！3 個 6 · 直接通過檢定`
              : `${esc(state.lastRollSummary.playerName)} [${state.lastRollSummary.dice.join(',')}] = ${state.lastRollSummary.totalSum} ${
                  state.lastRollSummary.jackpot ? '✨王炸' : state.lastRollSummary.pass ? '✅成功' : '❌失敗'
                }`
          }
        </div>`
      : `<div class="tray-result-tag">${esc(currLocDef.shortName)}・${esc(currLocDef.checkLabel)}</div>`;

    // 精簡事件／行動記錄（只顯示最新短句，對齊參考圖右下俐落事件框）
    const logsHtml = state.logs
      .slice(0, 18)
      .map(
        (l) => `
        <div class="log-item ${l.tone}">
          <span class="log-bullet">${l.tone === 'story' || l.tone === 'gold' ? '✦' : '•'}</span>
          <span>${esc(l.text)}</span>
        </div>
      `
      )
      .join('');

    // 下方目前玩家板塊：愛心血量列與復古懷錶／提燈行動力標記（精準還原參考圖）
    const handLimit = GameEngine.getHandLimit(active);
    const hasMultipleHumans = GameEngine.getHumanActiveCount() > 1;
    const hpHeartsHtml = Array.from(
      { length: active.maxHp },
      (_, i) => `<span class="heart-pip ${i < active.hp ? 'filled' : ''}">${SVG_ICONS.heart}</span>`
    ).join('');
    const apBaseCount = Math.max(2, active.ap);
    const apTokensHtml = Array.from(
      { length: apBaseCount },
      (_, i) => `<span class="ap-token-pip ${i < active.ap ? 'filled' : ''}" title="行動力 AP">${SVG_ICONS.bolt}</span>`
    ).join('');

    const activeStatusTags = [];
    if (active.weaknessShield) activeStatusTags.push('<span class="status-tag">🛡️ 護盾</span>');
    if (active.freeMoveThisTurn) activeStatusTags.push('<span class="status-tag">🏃 免費移</span>');
    if (active.ignoreRestrictionCharges > 0) activeStatusTags.push(`<span class="status-tag">🗝️ 無視×${active.ignoreRestrictionCharges}</span>`);
    if (active.visionDistorted) activeStatusTags.push('<span class="status-tag bad">👁️ 扭曲+2</span>');
    if (active.apPenaltyNext > 0) activeStatusTags.push(`<span class="status-tag bad">🌀 -${active.apPenaltyNext}AP</span>`);

    // 身分辨認卡槽（預設牌背，提供按住秘密查看）
    const activeRoleDef = active.roleId ? ROLE_DEFS[active.roleId] : null;
    const canHoldPeek = !isAiTurn && Boolean(activeRoleDef);
    const idCardDefaultSrc = active.isCaptain ? CARD_IMAGES.role_captain : CARD_IMAGES.cardBack;
    const idCardDefaultAlt = active.isCaptain ? '隊長角色卡' : '身分辨認卡（牌背）';

    let handHtml = '';
    const isFanned = !isAiTurn && !state.handHidden && active.hand.length > 0 && active.hand.length <= 5;
    if (isAiTurn) {
      handHtml = `
        <div class="ai-hand-strip">
          ${active.hand
            .map(
              (_, i) => `
            <div class="card-frame ai-back-card" style="--fan-rot:${((i - (active.hand.length - 1) / 2) * 3).toFixed(1)}deg;" title="AI 手牌（牌背）">
              ${cardImgHtml(CARD_IMAGES.cardBack, 'AI 手牌背面')}
            </div>
          `
            )
            .join('')}
          ${active.hand.length === 0 ? '<div class="hand-empty-note">AI 目前無手牌</div>' : ''}
        </div>
      `;
    } else if (state.handHidden) {
      handHtml = `
        <div class="hand-empty-note" style="display:flex;align-items:center;gap:12px;">
          <div class="card-frame" style="height:108px;aspect-ratio:3/4;">
            ${cardImgHtml(CARD_IMAGES.cardBack, '隱藏手牌')}
          </div>
          <div>
            <div style="color:var(--parchment);margin-bottom:6px;">手牌已遮蔽（防同螢幕偷看）</div>
            <button type="button" class="btn-gold btn-sm" id="btn-unhide-hand">顯示「${esc(active.name)}」手牌（${active.hand.length} 張）</button>
          </div>
        </div>
      `;
    } else if (active.hand.length === 0) {
      handHtml = `<div class="hand-empty-note">目前沒有手牌。</div>`;
    } else {
      const mid = (active.hand.length - 1) / 2;
      handHtml = active.hand
        .map((c, idx) => {
          const def = CARD_DEFS[c.cardId];
          const canPlayNow = !isBlocked && def.timing === 'action' && active.cardsPlayedThisTurn < 3;
          const playLabel = def.timing === 'roll' ? '擲骰用' : '打出';
          const rot = isFanned ? ((idx - mid) * 3.4).toFixed(1) : '0';
          const liftY = isFanned ? (Math.abs(idx - mid) * 4.5).toFixed(1) : '0';
          return `
            <div class="hand-card-slot ${canPlayNow ? 'is-playable' : ''} ${isFanned ? 'fanned-card' : ''}" style="--fan-rot:${rot}deg;--fan-y:${liftY}px;">
              <div
                class="card-frame"
                data-zoom-src="${esc(def.image)}"
                data-zoom-title="${esc(def.name)}"
                data-hand-zoom="${esc(c.uid)}"
                title="點擊或右鍵放大檢視【${esc(def.name)}】"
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
                >${playLabel}</button>
                <button
                  type="button"
                  class="btn-ghost"
                  data-zoom-btn-src="${esc(def.image)}"
                  data-zoom-btn-title="${esc(def.name)}"
                  title="放大檢視"
                >🔍</button>
              </div>
            </div>
          `;
        })
        .join('');
    }

    // 計算「可用行動面板」各項合法狀態與不可用原因提示
    const reachableLocs = LOCATION_ORDER.filter((id) => GameEngine.canMoveTo(active, id).ok);
    const canMoveAny = !isBlocked && reachableLocs.length > 0;
    let moveDisabledReason = '';
    if (isAiTurn) moveDisabledReason = '目前為 AI 行動回合';
    else if (state.stage === 1 && !state.stage1Submitted && active.location === 'hospital' && active.ignoreRestrictionCharges <= 0) {
      moveDisabledReason = `須先於醫院累積並上繳 ${needStageClues} 個線索才能離開`;
    } else if (active.ap < 1 && !active.freeMoveThisTurn) {
      moveDisabledReason = 'AP 不足（移動需 1 AP）';
    } else if (!canMoveAny) {
      const blockedAttic = currLocDef.connections.includes('attic') && active.isCaptain && state.players.length > 1;
      moveDisabledReason = blockedAttic ? '聖堂樓閣隊長禁入或無其他可前往地點' : '目前無可前往地點';
    }
    const moveCostLabel = active.freeMoveThisTurn ? '免費' : '1 AP';

    const searchDisabledReason = isAiTurn
      ? '目前為 AI 行動回合'
      : isAtAltar
      ? '村郊祭壇請使用「祭壇檢定」'
      : currLoc.clues <= 0
      ? '此地點線索已搜空'
      : active.ap < 1
      ? 'AP 不足（需 1 AP）'
      : '';

    const pickupDisabledReason = isAiTurn
      ? '目前為 AI 行動回合'
      : currLoc.droppedClues <= 0
      ? '目前地點無死亡隊友掉落線索'
      : active.ap < 1
      ? 'AP 不足（需 1 AP）'
      : '';

    const canAltarAction = !isBlocked && isAtAltar && altarCheck.ok;
    const altarDisabledReason = isAiTurn
      ? '目前為 AI 行動回合'
      : state.stage !== 3
      ? '須推進至階段三才可進行祭壇檢定'
      : !isAtAltar
      ? '須先移動至【村郊祭壇】'
      : altarCheck.reason || '';

    const stageSubmitDisabledReason = isAiTurn
      ? '目前為 AI 行動回合'
      : state.stage === 1 && state.stage1Submitted
      ? '階段一線索已上繳，請前往聖堂樓閣'
      : state.stage === 2 && active.location !== 'hospital'
      ? '須前往【聖心市立醫院】獻上線索'
      : teamClues < needStageClues
      ? `全隊線索不足（目前 ${teamClues}/${needStageClues}）`
      : '';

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
      ? `<img src="${esc(UI_ASSET_IMAGES.cornerLantern)}" alt="提燈" class="slab-lantern-img" />`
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

    const activeRoleShort = active.isCaptain ? '隊長' : active.isAI ? 'AI 調查員' : '調查員';

    // 精簡不可用原因短標（不可用時降低對比並直接標示原因）
    const moveShortReason = isAiTurn
      ? 'AI回合'
      : state.stage === 1 && !state.stage1Submitted && active.location === 'hospital' && active.ignoreRestrictionCharges <= 0
      ? '需先離院'
      : active.ap < 1 && !active.freeMoveThisTurn
      ? 'AP不足'
      : '無可移地';

    const searchShortReason = isAiTurn
      ? 'AI回合'
      : isAtAltar
      ? '用祭壇檢定'
      : currLoc.clues <= 0
      ? '已搜空'
      : active.ap < 1
      ? 'AP不足'
      : '';

    const pickupShortReason = isAiTurn
      ? 'AI回合'
      : currLoc.droppedClues <= 0
      ? '無掉落'
      : active.ap < 1
      ? 'AP不足'
      : '';

    const altarShortReason = isAiTurn
      ? 'AI回合'
      : state.stage !== 3
      ? '限階段三'
      : altarCheck.reason
      ? '條件未足'
      : '';

    // 核心 4 顆垂直按鈕：明確區分「推薦（燈籠金）」、「可用」與「不可用（低對比＋原因短標）」
    const showSubmitInSlot3 = Boolean(stageClueReq && !canPickupDropped);
    const recommendSearch = !showSubmitInSlot3 && (isAtAltar ? canAltarAction : canSearchHere);
    const recommendMove = !showSubmitInSlot3 && !recommendSearch && canMoveAny;

    const secondSlotBtnHtml = isAtAltar
      ? `<button
          type="button"
          class="dock-action-btn ${canAltarAction ? 'is-ready is-recommended' : 'is-disabled-action'}"
          id="btn-act-altar"
          ${canAltarAction ? '' : 'disabled'}
          title="${esc(canAltarAction ? '於村郊祭壇擲 4D6 阻止奉獻典禮' : altarDisabledReason)}"
        ><span class="act-main">【祭壇檢定】</span><span class="act-sub">${canAltarAction ? '(1AP+2索)' : esc(altarShortReason || '不可用')}</span></button>`
      : `<button
          type="button"
          class="dock-action-btn ${canSearchHere ? (recommendSearch ? 'is-ready is-recommended' : 'is-ready') : 'is-disabled-action'}"
          id="btn-act-search"
          ${canSearchHere ? '' : 'disabled'}
          title="${esc(canSearchHere ? `於【${currLocDef.name}】進行 3D6 搜證（剩餘 ${currLoc.clues} 線索）` : searchDisabledReason)}"
        ><span class="act-main">【搜證擲骰】</span><span class="act-sub">${canSearchHere ? '(1 AP)' : esc(searchShortReason || '不可用')}</span></button>`;

    const thirdSlotBtnHtml = showSubmitInSlot3
      ? `<button
          type="button"
          class="dock-action-btn is-ready is-recommended is-highlight"
          id="btn-act-submit"
          title="${esc(stageClueReq.label)}"
        ><span class="act-main">【${state.stage === 1 ? '上繳線索' : '醫院獻索'}】</span><span class="act-sub">(${needStageClues} 索)</span></button>`
      : `<button
          type="button"
          class="dock-action-btn ${canPickupDropped ? 'is-ready' : 'is-disabled-action'}"
          id="btn-act-pickup"
          ${canPickupDropped ? '' : 'disabled'}
          title="${esc(canPickupDropped ? `拾取掉落於此的 ${currLoc.droppedClues} 個線索` : pickupDisabledReason)}"
        ><span class="act-main">【拾取線索】</span><span class="act-sub">${canPickupDropped ? '(1 AP)' : esc(pickupShortReason || '不可用')}</span></button>`;

    const unlockedStages = Array.isArray(state.unlockedStages) ? state.unlockedStages : [state.stage];
    const romanLabels = { 1: '一', 2: '二', 3: '三' };
    const chapterArchiveHtml = unlockedStages
      .map(
        (sNum) => `
          <button
            type="button"
            class="chapter-pill ${sNum === state.stage ? 'is-current' : ''}"
            data-chapter-stage="${sNum}"
            title="隨時回看：${esc(STAGE_DEFS[sNum].name)}"
          >${romanLabels[sNum] || sNum}</button>
        `
      )
      .join('');

    appEl.innerHTML = `
      <div class="app-shell steam-tabletop mockup-tabletop" ${tabletopBgStyle}>
        <!-- 哥德深石板／舊木桌氛圍、暗角暈影與角落微光 -->
        <div class="tabletop-atmosphere" aria-hidden="true">
          <div class="tabletop-stone-grain"></div>
          <div class="tabletop-lantern-corner tr"></div>
          <div class="tabletop-lantern-corner bl"></div>
          <div class="tabletop-vignette"></div>
        </div>

        <!-- 區域一（頂部）：左階段與團隊線索｜中遊戲標題與輪數｜右音效、遊戲說明書、設定圖示 -->
        <header class="mockup-topbar">
          <div class="stage-plaque">
            <div class="stage-plaque-top">
              <button
                type="button"
                class="stage-plaque-title"
                data-zoom-src="${esc(stageDef.image)}"
                data-zoom-title="${esc(stageDef.name)}"
                title="點擊放大檢視階段任務卡"
              >【${esc(stageDef.name)}】</button>
              <div class="stage-plaque-right-tools">
                <div class="chapter-archive-strip" title="已解鎖章節（點擊隨時回看原圖）">
                  ${chapterArchiveHtml}
                </div>
                ${
                  stageClueReq
                    ? `<button type="button" class="btn-gold btn-xs" id="btn-topbar-clue-submit">📜 上繳線索</button>`
                    : ''
                }
              </div>
            </div>
            <div class="stage-plaque-meter">
              <span class="plaque-clue-text">團隊線索：<strong>${teamClues} / ${clueTarget}</strong> ${SVG_ICONS.clue}</span>
              <div class="clue-seg-track" title="團隊線索進度 ${teamClues}/${clueTarget}">${clueSegmentsHtml}</div>
            </div>
          </div>

          <div class="title-cartouche">
            <span class="cartouche-flourish left" aria-hidden="true">❧</span>
            <div class="cartouche-frame">
              <h1>1951：被詛咒的麵包</h1>
              <div class="cartouche-sub">
                <span>THE CURSED BREAD · DIGITAL TABLETOP</span>
                <span class="cartouche-meta-dot">·</span>
                <span>第 ${state.round} 輪</span>
                ${state.lockdownRoundsLeft > 0 ? `<span class="cartouche-lockdown">⛓️ 封鎖戒嚴</span>` : ''}
              </div>
            </div>
            <span class="cartouche-flourish right" aria-hidden="true">❧</span>
          </div>

          <div class="topbar-icon-btns">
            <button type="button" class="icon-sq-btn ${SoundFX.isBgmMuted() ? 'is-audio-off' : ''}" id="btn-toggle-bgm" title="${SoundFX.isBgmMuted() ? '開啟背景配樂（BGM）' : '關閉背景配樂（BGM）'}" aria-label="切換背景配樂" aria-pressed="${SoundFX.isBgmMuted() ? 'true' : 'false'}">🎵</button>
            <button type="button" class="icon-sq-btn ${SoundFX.isAmbienceMuted() ? 'is-audio-off' : ''}" id="btn-toggle-amb" title="${SoundFX.isAmbienceMuted() ? '開啟場景環境底噪（Ambience）' : '關閉場景環境底噪（Ambience）'}" aria-label="切換場景環境音" aria-pressed="${SoundFX.isAmbienceMuted() ? 'true' : 'false'}">${SVG_ICONS.mist}</button>
            <button type="button" class="icon-sq-btn ${isMuted ? 'is-audio-off' : ''}" id="btn-toggle-mute" title="${isMuted ? '開啟全部音訊' : '總靜音（全部音軌）'}" aria-label="靜音切換" aria-pressed="${isMuted ? 'true' : 'false'}">
              ${isMuted ? '🔇' : '🔊'}
            </button>
            <button type="button" class="icon-pill-btn" id="btn-open-rules" title="開啟調查員手冊・遊戲說明書" aria-label="開啟遊戲說明書">
              <span aria-hidden="true">📖</span><span>遊戲說明書</span>
            </button>
            <button type="button" class="icon-sq-btn" id="btn-restart-game" title="設定與重開新局" aria-label="設定與重開新局">⚙️</button>
          </div>
        </header>

        <!-- 主體三欄空間：左側直排玩家卡｜中央雕刻石板地圖｜右側骰盅・牌堆・事件框 -->
        <div class="mockup-arena">
          <!-- 區域一（左側）：1-4 位玩家狀態卡（含對應身分辨認卡插畫頭像、無截斷兩行狀態、整合式「★ 輪到你的回合」） -->
          <aside class="left-roster-rail" aria-label="調查小隊狀態">
            <div class="rail-players-stack">${leftRailPlayersHtml}</div>
          </aside>

          <!-- 區域二（中央）：雕刻石板主版圖（獨立左上階段 1 卡＋8 張原圖地點卡與動態 location.clues 徽章＋卡底緊湊頭像徽章列） -->
          <section class="stone-map-slab" ${stoneSlabBgStyle}>
            <div class="slab-parchment-corner" aria-hidden="true"></div>
            <div class="slab-corner-lantern" aria-hidden="true">
              <div class="slab-lantern-glow"></div>
              ${cornerLanternHtml}
            </div>

            <div class="map-canvas">
              <div class="map-stage" id="map-stage">
                <svg class="map-routes-svg" id="map-routes-svg"></svg>

                <!-- 左上獨立階段任務卡（不壓住地點卡或連線箭頭） -->
                <div class="stage-board-node">
                  <div
                    class="card-frame stage-board-card"
                    data-zoom-src="${esc(stageDef.image)}"
                    data-zoom-title="${esc(stageDef.name)}"
                    title="點擊放大檢視當前階段任務卡"
                  >
                    ${cardImgHtml(stageDef.image, stageDef.name)}
                    <div class="loc-badge-top"><span class="mini-pill clues">階段 ${state.stage}</span></div>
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

          <!-- 區域三（右側）：上骰盅與目標地點檢定連結｜中並排共同牌庫＆棄牌堆｜下精簡事件框 -->
          <aside class="right-tools-rail">
            <div class="dice-tray-module ${canRollInTray ? 'is-target-linked' : ''}">
              <div class="dice-tray-plaque">骰盅</div>
              <div
                class="dice-tray-well ${canRollInTray ? 'is-clickable' : ''} ${activeFb ? `fx-${activeFb.kind}` : ''}"
                id="dice-tray-well-click"
                ${diceTrayBgStyle}
                title="${esc(canRollInTray ? '點擊骰盅立即擲骰檢定' : isAtAltar ? altarDisabledReason : searchDisabledReason)}"
              >
                <div class="tray-dice-row" id="tray-dice-row">${trayDiceHtml}</div>
              </div>
              <div class="dice-tray-footer ${canRollInTray ? 'is-target-linked' : ''}">
                ${
                  isAtAltar
                    ? `<button type="button" class="dice-tray-trigger ${canAltarAction ? 'is-ready' : ''}" id="btn-search-loc" ${canAltarAction ? '' : 'disabled'} title="${esc(altarDisabledReason || '於祭壇擲 4D6 阻止典禮')}">4D6 祭壇檢定</button>`
                    : `<button type="button" class="dice-tray-trigger ${canSearchHere ? 'is-ready' : ''}" id="btn-search-loc" ${canSearchHere ? '' : 'disabled'} title="${esc(searchDisabledReason || '於目前地點擲 3D6 搜證')}">3D6 搜證檢定</button>`
                }
                <div class="tray-target-line" title="目前檢定目標地點與門檻">
                  <span class="tray-target-dot" aria-hidden="true"></span>
                  <span>${esc(currLocDef.shortName)}・${esc(currLocDef.checkLabel)}</span>
                </div>
                ${state.lastRollSummary ? lastRollBadgeHtml : ''}
              </div>
            </div>

            <!-- 右中：並排共同牌庫（真實卡背原圖）與棄牌堆（真實正面原圖） -->
            <div class="piles-module">
              <div class="piles-row">
                <div class="pile-col">
                  ${
                    state.deck.length > 0
                      ? `<div class="deck-stack-wrap">
                          <div class="card-frame" data-zoom-src="${esc(CARD_IMAGES.cardBack)}" data-zoom-title="共同牌庫（剩餘 ${state.deck.length} 張）" style="cursor:zoom-in;">
                            ${cardImgHtml(CARD_IMAGES.cardBack, '共同牌庫牌背')}
                          </div>
                        </div>`
                      : `<div class="empty-pile-well">牌庫已空</div>`
                  }
                  <div class="pile-caption">共同牌庫<span>(${state.deck.length} 張・抽乾 ${state.deckExhaustCount}/${exhaustLimit})</span></div>
                </div>

                <div class="pile-col">
                  ${
                    topDiscardDef
                      ? `<div class="deck-stack-wrap">
                          <div class="card-frame" id="discard-top-card" data-zoom-src="${esc(topDiscardDef.image)}" data-zoom-title="棄牌堆頂：${esc(topDiscardDef.name)}" style="cursor:zoom-in;" title="點擊放大檢視棄牌堆最上方卡牌">
                            ${cardImgHtml(topDiscardDef.image, topDiscardDef.name)}
                          </div>
                        </div>`
                      : `<div class="empty-pile-well">尚無棄牌</div>`
                  }
                  <div class="pile-caption">
                    棄牌堆<span>(${state.discardPile.length} 張)</span>
                    ${
                      state.discardPile.length > 1
                        ? `<button type="button" class="pile-view-link" id="btn-view-discards">檢視</button>`
                        : ''
                    }
                  </div>
                </div>
              </div>
            </div>

            <!-- 右下：精簡暗框事件／行動記錄 -->
            <div class="log-module">
              <div class="log-list">${logsHtml}</div>
            </div>
          </aside>
        </div>

        <!-- 區域四（下方）：當前玩家專屬板塊（1.頭像狀態｜2.身分辨認卡｜3.四顆核心行動鈕｜4.放大原圖手牌） -->
        <footer class="bottom-player-dock ${!isAiTurn && state.phase === 'playing' ? 'my-turn-glow' : ''} ${shouldFlashBoardThisRender ? 'turn-flash' : ''}">
          <!-- 1. 左側：目前玩家頭像、角色、愛心 HP、AP 標記與持有線索 -->
          <section class="dock-vitals">
            <div class="dock-portrait-wrap">
              ${renderAvatarHtml(active, 'dock')}
              <span class="dock-clue-corner" title="持有線索">${SVG_ICONS.clue}</span>
            </div>
            <div class="dock-vitals-info">
              <div class="dock-name-row">
                <span class="dock-player-name">${esc(active.name)}・${esc(activeRoleShort)}</span>
                <span class="dock-loc-chip">${esc(currLocDef.shortName)}</span>
              </div>
              <div class="dock-stat-line">
                <span class="dock-stat-lbl">生命值: <strong>${active.hp}/${active.maxHp}</strong></span>
                <div class="hp-hearts-row">${hpHeartsHtml}</div>
              </div>
              <div class="dock-stat-line">
                <span class="dock-stat-lbl">行動力: <strong>${active.ap}/${apBaseCount} AP</strong></span>
                <div class="ap-tokens-row">${apTokensHtml}</div>
              </div>
              <div class="dock-bottom-meta">
                <span class="dock-clues-stat">持有線索: <strong>${active.clues}</strong> ${SVG_ICONS.clue}</span>
                <span class="dock-hand-cap">手牌 <strong>${active.hand.length}/${handLimit}</strong></span>
                ${
                  hasMultipleHumans && !isAiTurn
                    ? `<button type="button" class="btn-ghost btn-xxs" id="btn-toggle-hand">${state.handHidden ? '👁️ 顯示' : '🙈 遮牌'}</button>`
                    : ''
                }
              </div>
              ${activeStatusTags.length > 0 ? `<div class="status-tags compact">${activeStatusTags.join('')}</div>` : ''}
            </div>
          </section>

          <!-- 2. 中偏左：身分辨認卡（真實卡背原圖＋按住秘密查看） -->
          <section class="dock-identity" aria-label="身分辨認卡">
            <div class="dock-id-title">身分辨認卡</div>
            <div
              class="card-frame pb-id-card-frame"
              id="pb-id-card-frame"
              data-zoom-src="${esc(idCardDefaultSrc)}"
              data-zoom-title="${esc(idCardDefaultAlt)}"
              title="${active.isCaptain ? '點擊放大隊長角色卡' : '預設牌背覆蓋，請按住下方按鈕秘密查看'}"
            >
              ${cardImgHtml(idCardDefaultSrc, idCardDefaultAlt)}
            </div>
            <div class="dock-id-btns">
              ${
                canHoldPeek && !active.isCaptain
                  ? `<button type="button" class="dock-peek-btn" id="btn-hold-peek-id" title="按住不放立即翻開秘密身分，鬆手自動蓋回">按住秘密查看</button>`
                  : `<span class="pb-id-tag">${active.isCaptain ? '公開隊長' : isAiTurn ? 'AI 秘密身分' : '階段二抽取'}</span>`
              }
              ${
                state.players.some((p) => !p.isAI) && state.players.length > 1
                  ? `<button type="button" class="dock-modal-peek-btn" id="btn-secret-peek" title="開啟秘密身分確認視窗">🎭</button>`
                  : ''
              }
            </div>
          </section>

          <!-- 3. 中間：4 顆垂直排列的核心行動按鈕（清楚區分推薦／可用／不可用原因） -->
          <section class="dock-actions" aria-label="核心行動">
            <button
              type="button"
              class="dock-action-btn ${canMoveAny ? (recommendMove ? 'is-ready is-recommended' : 'is-ready') : 'is-disabled-action'}"
              id="btn-act-move"
              ${canMoveAny ? '' : 'disabled'}
              title="${esc(canMoveAny ? `點擊版圖金框地點前往：${reachableLocs.map((id) => LOCATION_DEFS[id].shortName).join('、')}` : moveDisabledReason)}"
            ><span class="act-main">【移動】</span><span class="act-sub">${canMoveAny ? `(${moveCostLabel})` : esc(moveShortReason)}</span></button>

            ${secondSlotBtnHtml}
            ${thirdSlotBtnHtml}

            <button
              type="button"
              class="dock-action-btn is-end-turn ${isBlocked ? 'is-disabled-action' : 'is-ready'}"
              id="btn-end-turn"
              ${isBlocked ? 'disabled' : ''}
              title="${isBlocked ? '請先完成目前彈窗或等待 AI 結束回合' : '結束本回合並輪到下一位調查員'}"
            ><span class="act-main">【結束回合】</span></button>

            <div class="dock-quota-note">本回合出牌 <strong>${active.cardsPlayedThisTurn}/3</strong>（不耗 AP）</div>
          </section>

          <!-- 4. 右側：微微扇形展開的當前玩家手牌（真實原圖 3:4，hover 浮起） -->
          <section class="dock-hand">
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

    // 按住秘密查看身分（鬆手立刻翻回牌背）
    const active = GameEngine.getActivePlayer();
    const holdBtn = document.getElementById('btn-hold-peek-id');
    const idFrame = document.getElementById('pb-id-card-frame');
    if (holdBtn && idFrame && active && active.roleId && !active.isAI) {
      const roleDef = ROLE_DEFS[active.roleId];
      const showReal = (e) => {
        e.preventDefault();
        const img = idFrame.querySelector('img');
        if (img) img.src = roleDef.image;
        idFrame.classList.add('peeking');
        holdBtn.textContent = `🎭 ${roleDef.name}`;
      };
      const hideReal = () => {
        const img = idFrame.querySelector('img');
        if (img) img.src = CARD_IMAGES.cardBack;
        idFrame.classList.remove('peeking');
        holdBtn.textContent = '按住秘密查看';
      };
      holdBtn.addEventListener('pointerdown', showReal);
      holdBtn.addEventListener('pointerup', hideReal);
      holdBtn.addEventListener('pointerleave', hideReal);
      holdBtn.addEventListener('pointercancel', hideReal);
    } else if (idFrame && active && active.isCaptain) {
      idFrame.addEventListener('click', () => openLightbox(CARD_IMAGES.role_captain, '隊長角色卡'));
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

    // 核心行動面板按鈕連動
    const actMoveBtn = document.getElementById('btn-act-move');
    if (actMoveBtn) {
      actMoveBtn.addEventListener('click', () => {
        const curr = GameEngine.getActivePlayer();
        const targets = LOCATION_ORDER.filter((id) => GameEngine.canMoveTo(curr, id).ok);
        if (targets.length === 1) {
          GameEngine.moveActivePlayer(targets[0]);
        } else if (targets.length > 1) {
          pushActionToast(
            `🚶 請直接點擊版圖上金框亮起的相鄰地點移動（可前往：${targets.map((id) => LOCATION_DEFS[id].shortName).join('、')}）`,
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

    // AI 快轉本回合按鈕（版圖下緣內嵌入口）
    ['btn-ai-fast-forward', 'btn-ai-fast-forward-board'].forEach((id) => {
      const el = document.getElementById(id);
      if (el) {
        el.addEventListener('click', () => {
          pushActionToast('⏩ 已略過此 AI 動畫，快速完成本回合行動…', 'gold');
          GameAI.fastForwardCurrentTurn();
        });
      }
    });

    // 右上角獨立 BGM、環境底噪與總靜音開關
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
        if (confirm('確定要放棄目前進度並回到對戰設定面板嗎？')) {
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
      if (roller && roller.isAI) {
        // AI 擲骰絕不彈出全螢幕大視窗遮擋版圖！
        modalRoot.innerHTML = '';
        SoundFX.setDucking('modal', false);
        if (GameAI.hasHumanSupportForActiveRoll(state)) {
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

  // 非遮擋式 AI 擲骰輕量提示條（真人無可用支援牌時，不遮擋版圖、流暢呈現骰面）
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
          <span>於【${esc(locDef.shortName)}】${roll.kind === 'altar' ? '祭壇 4D6' : '搜證 3D6'}</span>
        </div>
        <div class="ai-roll-ribbon-dice">
          ${roll.dice.map((d) => `<span class="mini-die-chip">${d}</span>`).join('')}
          <span class="ai-roll-sum">${
            ev.jackpotAutoPass ? '✨ 王炸！3 個 6 · 直接通過檢定' : `${ev.totalSum} ${ev.pass ? '✅ 過關' : '❌ 未達'}`
          }</span>
        </div>
      </div>
    `;
  }

  // 非遮擋式側上方精簡提示框：僅在真人玩家手握【幫助卡牌・臨場支援】時短暫詢問是否插隊支援 AI 擲骰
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
      <aside class="ai-support-float-card" role="region" aria-label="臨場支援插隊提示">
        <div class="ai-sup-head">
          <span class="ai-sup-kicker">⚡ 可插隊支援 AI 擲骰</span>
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
              title="點選此骰可重擲"
            >${val}<small>#${idx + 1}</small></button>
          `
            )
            .join('')}
          <div class="ai-sup-verdict ${ev.pass ? 'pass' : 'fail'}">
            <strong>${ev.jackpotAutoPass ? '6-6-6' : ev.totalSum}</strong>
            <span>${ev.jackpotAutoPass ? '✨ 王炸通過' : ev.pass ? '✅ 達標' : '❌ 未達'}</span>
          </div>
        </div>

        <div class="ai-sup-cond">${esc(ev.conditionText)}</div>

        <div class="ai-sup-owner-row">
          <span>持牌支援者：</span>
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
              : `<strong style="color:${activeSup.owner.color};">${esc(activeSup.owner.name)}</strong>（臨場支援）`
          }
        </div>

        <div class="ai-sup-actions">
          <button type="button" class="btn-gold btn-sm" id="btn-aisup-plus2">總和 +2</button>
          <button type="button" class="btn-crimson btn-sm" id="btn-aisup-minus2">總和 -2</button>
          <button type="button" class="btn-gold btn-sm" id="btn-aisup-reroll">重擲 #${selectedDieIdx + 1}</button>
        </div>

        <button type="button" class="btn-ghost btn-sm ai-sup-skip-btn" id="btn-aisup-skip">
          略過不支援，讓 AI 繼續 →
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
            <h2 class="modal-title">🃏 棄牌堆一覽（共 ${cards.length} 張，由最新排列）</h2>
            <button type="button" class="btn-ghost btn-sm" id="btn-close-discards-top">✕ 關閉</button>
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
            <button type="button" class="btn-gold" id="btn-close-discards">關閉</button>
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
    modalRoot.innerHTML = `
      <div class="modal-backdrop">
        <div class="modal-box" style="max-width:440px;text-align:center;">
          <div class="modal-header" style="justify-content:center;">
            <h2 class="modal-title">本機輪流交接</h2>
          </div>
          <div style="display:flex;flex-direction:column;align-items:center;gap:14px;">
            <div class="card-frame" style="width:130px;">
              ${cardImgHtml(CARD_IMAGES.cardBack, '手牌保護')}
            </div>
            <p style="margin:0;color:var(--parchment-dim);">
              目前手牌已自動遮蔽。<br/>
              請將裝置交給 <strong style="color:${nextP.color};font-size:16px;">${nextP.isCaptain ? '👑 ' : ''}${esc(nextP.name)}</strong>。
            </p>
          </div>
          <div class="modal-footer" style="justify-content:center;">
            <button type="button" class="btn-gold" id="btn-confirm-handoff">我是 ${esc(nextP.name)}・展開手牌開始回合</button>
          </div>
        </div>
      </div>
    `;
    document.getElementById('btn-confirm-handoff').addEventListener('click', () => GameEngine.confirmTurnHandoff());
  }

  // ================================
  // video_1 模組：隊友線索索取要求（深色做舊羊皮紙通知框＋接受／拒絕）
  // ================================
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
        <div class="parchment-request-box" role="dialog" aria-modal="true" aria-label="隊友線索索取要求">
          <span class="parch-pin tl" aria-hidden="true">◆</span>
          <span class="parch-pin tr" aria-hidden="true">◆</span>
          <span class="parch-pin bl" aria-hidden="true">◆</span>
          <span class="parch-pin br" aria-hidden="true">◆</span>

          <div class="parch-req-header">
            <h2>隊友線索 索取要求</h2>
            <div class="parch-divider" aria-hidden="true"></div>
          </div>

          <div class="parch-req-emblems" aria-hidden="true">
            <span class="parch-emblem-ico">${SVG_ICONS.eye}</span>
            <span class="parch-emblem-ico">${SVG_ICONS.scroll}</span>
          </div>

          <div class="parch-req-body">
            <p class="parch-req-question">
              隊友尋求 <strong>${askAmt}</strong> 個線索以推進任務，<br/>是否提供？
            </p>
            <div class="parch-req-meta">
              <span>發起者：<strong>${esc(initiator.name)}</strong></span>
              <span>｜</span>
              <span>請求對象：<strong>${isAiDonor ? '🤖 ' : ''}${esc(donor.name)}</strong>（持有 ${donor.clues} 索）</span>
            </div>
            ${
              totalAsked > 1
                ? `<div class="parch-req-step">第 ${currentStep} / ${totalAsked} 位隊友確認</div>`
                : ''
            }
          </div>

          ${
            isAiDonor
              ? `
                <div class="parch-ai-wait">
                  <span class="ai-pulse-dot"></span>
                  <span>「${esc(donor.name)}」正依據自身立場評估是否交出線索…</span>
                </div>
                <div class="parch-req-actions single">
                  <button type="button" class="btn-parchment-decline" id="btn-clue-req-cancel">取消請求</button>
                </div>
              `
              : `
                <div class="parch-req-actions">
                  <button type="button" class="btn-parchment-accept" id="btn-clue-req-accept">接受</button>
                  <button type="button" class="btn-parchment-decline" id="btn-clue-req-decline">拒絕</button>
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
        // 立刻移除遮罩再觸發引擎與飛行動畫，確保絕不殘留黑屏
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

  // ================================
  // video_2 模組：故事卡／階段卡／結局卡 3D 翻牌轉場（rotateY＋柔霧暗角＋金光粒子＋嚴格防黑屏清理）
  // ================================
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

            <div class="story-flip-card ${alreadyFlipped ? 'is-flipped' : ''}" id="story-flip-card" title="點擊翻開或放大檢視原圖">
              <div class="flip-face flip-back card-frame">
                ${cardImgHtml(CARD_IMAGES.cardBack, '故事卡卡背')}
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
              <button type="button" class="btn-ghost btn-sm" id="btn-story-zoom" title="放大閱讀完整原圖">
                🔍 放大原圖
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
        // 立刻移除模糊遮罩與 pointer-events，徹底杜絕任何黑屏殘留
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

    const stageHeadline =
      m.stage === 1
        ? '✦ 第一章・故事啟程 ✦'
        : m.stage === 2
        ? '✦ 第二章・信仰的裂痕 ✦'
        : '✦ 第三章・瘋癲的奉獻典禮 ✦';

    let conciseCallout = def.shortObjective(state.players.length);
    if (m.stage === 2 && state.players.length > 1) {
      conciseCallout = `除隊長外所有玩家已秘密抽取【身分辨認卡】！全隊須累積 ${state.players.length * 2} 個線索並前往【聖心市立醫院】獻上以推進階段三。`;
    } else if (m.stage === 3) {
      conciseCallout = '前往【村郊祭壇】，花費 1 AP 並消耗 2 線索擲 4D6（至少 3 粒數字相同）阻止典禮以達成結局 1！';
    }

    mount3DStoryFlipModal({
      flipKey: `stage-${m.stage}-${state.round}`,
      kicker: stageHeadline,
      title: def.name,
      objective: conciseCallout,
      frontSrc: def.image,
      frontAlt: def.name,
      buttonLabel: '繼續調查',
      tone: 'gold',
      onContinue: () => GameEngine.dismissStageModal(),
    });
  }

  // 弱點牌展示已獨立抽離至 #weakness-root（syncWeaknessRevealUI）與 #weakness-observer-root（showWeaknessObserverNotice）

  function renderErgotDiscardModal(state, m) {
    const p = GameEngine.getPlayer(m.playerIds[0]);
    if (p.isAI) {
      // AI 棄牌不跳出置中阻擋彈窗，由引擎與 Toast 流暢呈現
      modalRoot.innerHTML = '';
      return;
    }
    modalRoot.innerHTML = `
      <div class="modal-backdrop">
        <div class="modal-box">
          <div class="modal-header">
            <h2 class="modal-title crimson">🌾 弱點・麥角與夢魔：請選擇棄牌</h2>
          </div>
          <p style="margin:0;color:var(--parchment-dim);">
            請 <strong style="color:${p.color};">${esc(p.name)}</strong> 選擇 1 張手牌棄入棄牌堆：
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
                    <button type="button" class="btn-crimson btn-sm" style="width:100%;" data-ergot-pick="${esc(c.uid)}">棄掉此牌</button>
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
            <h2 class="modal-title">🗝️ 河畔旅店秘密閣樓：檢視牌庫頂</h2>
          </div>
          <p style="margin:0;color:var(--parchment-dim);">
            「${esc(p.name)}」搜證成功！請選擇 <strong>1 張保留</strong>（其餘棄掉；若保留弱點卡將立即生效）：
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
                    <button type="button" class="btn-gold" style="width:100%;" data-inn-keep="${esc(c.uid)}">保留【${esc(def.name)}】</button>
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
            <h2 class="modal-title">🏛️ 鎮公所與電報室：分配治療</h2>
            <span class="stat-chip">剩餘 <strong>${m.remaining}</strong> 點</span>
          </div>
          <p style="margin:0;color:var(--parchment-dim);">
            請選擇要治療的隊友（可分配給不同地點的隊友；若目標與隊長同地，依規則改由隊長獲得治療）：
          </p>
          <div class="choice-grid">
            ${living
              .map(
                (t) => `
              <button type="button" class="btn-gold" data-th-heal="${t.id}">
                💚 ${t.isCaptain ? '👑' : ''}${t.isAI ? '🤖' : ''}${esc(t.name)}（HP ${t.hp}/${t.maxHp}・${esc(LOCATION_DEFS[t.location].shortName)}）
              </button>
            `
              )
              .join('')}
          </div>
          <div class="modal-footer">
            <button type="button" class="btn-ghost" id="btn-skip-th-heal">放棄剩餘治療</button>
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
            <h2 class="modal-title">🔔 鐘樓與地下聖堂：搜證獎勵</h2>
          </div>
          <p style="margin:0;color:var(--parchment-dim);">
            「${esc(p.name)}」已獲得 1 個線索，請從以下兩項額外獎勵中擇一：
          </p>
          <div class="choice-grid" style="flex-direction:column;">
            <button type="button" class="btn-gold" id="btn-bt-move">🏃 本回合移動不消耗 AP</button>
            <button type="button" class="btn-gold" id="btn-bt-heal">💚 治療 1 點傷害（與隊長同地改由隊長承受治療）</button>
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
    modalRoot.innerHTML = `
      <div class="modal-backdrop">
        <div class="modal-box">
          <div class="modal-header">
            <h2 class="modal-title">🃏 ${m.reason ? esc(m.reason) : '結束階段：手牌超過上限'}</h2>
            <span class="stat-chip">尚須棄掉 <strong>${m.required}</strong> 張</span>
          </div>
          <p style="margin:0;color:var(--parchment-dim);">
            請「${esc(p.name)}」選擇要棄入棄牌堆的手牌（目前手牌 ${p.hand.length} / 上限 ${GameEngine.getHandLimit(p)}）：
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
                    <button type="button" class="btn-crimson btn-sm" style="width:100%;" data-excess-discard="${esc(c.uid)}">棄掉</button>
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
          <div class="die-tile ${isSel ? 'selected' : ''}" data-select-die="${idx}" title="第 ${idx + 1} 粒骰子">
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
            <div><strong>【${esc(def.name)}】</strong>請先點選上方 <strong>1 粒骰子</strong>，再決定 +1 或 -1：</div>
            <div class="choice-grid">
              <button type="button" class="btn-gold" id="btn-roll-int-minus" ${chosen == null ? 'disabled' : ''}>
                -1（${chosen != null ? `${roll.dice[chosen]} → ${roll.dice[chosen] === 1 ? 6 : roll.dice[chosen] - 1}` : '請選骰'}）
              </button>
              <button type="button" class="btn-gold" id="btn-roll-int-plus" ${chosen == null ? 'disabled' : ''}>
                +1（${chosen != null ? `${roll.dice[chosen]} → ${roll.dice[chosen] === 6 ? 1 : roll.dice[chosen] + 1}` : '請選骰'}）
              </button>
              <button type="button" class="btn-ghost" id="btn-roll-draft-cancel">取消</button>
            </div>
          </div>
        `;
      } else if (draft.cardId === 'dice_double') {
        const ready = draft.selectedDice.length === 2;
        draftPanelHtml = `
          <div class="roll-subpanel">
            <div><strong>【${esc(def.name)}】</strong>請點選上方 <strong>2 粒不同骰子</strong>（已選 ${draft.selectedDice.length}/2），各 +1 點（上限 6）：</div>
            <div class="choice-grid">
              <button type="button" class="btn-gold" id="btn-roll-double-apply" ${ready ? '' : 'disabled'}>確認 2 粒骰子各 +1</button>
              <button type="button" class="btn-ghost" id="btn-roll-draft-cancel">取消</button>
            </div>
          </div>
        `;
      } else if (draft.cardId === 'dice_flip') {
        const chosen = draft.selectedDice[0];
        draftPanelHtml = `
          <div class="roll-subpanel">
            <div><strong>【${esc(def.name)}】</strong>請點選上方 <strong>1 粒骰子</strong>，選擇重擲或翻至相對面：</div>
            <div class="choice-grid">
              <button type="button" class="btn-gold" id="btn-roll-flip-opp" ${chosen == null ? 'disabled' : ''}>
                翻至相對面（${chosen != null ? `${roll.dice[chosen]} → ${7 - roll.dice[chosen]}` : '請選骰'}）
              </button>
              <button type="button" class="btn-gold" id="btn-roll-flip-reroll" ${chosen == null ? 'disabled' : ''}>重擲該粒骰子</button>
              <button type="button" class="btn-ghost" id="btn-roll-draft-cancel">取消</button>
            </div>
          </div>
        `;
      } else if (draft.cardId === 'dice_allin') {
        draftPanelHtml = `
          <div class="roll-subpanel">
            <div><strong>【${esc(def.name)}】</strong>承受 1 點傷害（同地由隊長承受），使所有骰子各 +1（上限 6）！</div>
            <div class="choice-grid">
              <button type="button" class="btn-crimson" id="btn-roll-allin-apply">承受 1 傷並全骰 +1</button>
              <button type="button" class="btn-ghost" id="btn-roll-draft-cancel">取消</button>
            </div>
          </div>
        `;
      } else if (draft.cardId === 'help_support') {
        const chosen = draft.selectedDice[0];
        draftPanelHtml = `
          <div class="roll-subpanel">
            <div><strong>${esc(owner.name)}【${esc(def.name)}】</strong>選擇對本次擲骰施加的效果（重擲需先點選 1 粒骰子）：</div>
            <div class="choice-grid">
              <button type="button" class="btn-gold" id="btn-roll-sup-plus2">本次總和 +2</button>
              <button type="button" class="btn-crimson" id="btn-roll-sup-minus2">本次總和 -2</button>
              <button type="button" class="btn-gold" id="btn-roll-sup-reroll" ${chosen == null ? 'disabled' : ''}>
                重擲選取的骰子（${chosen != null ? `#${chosen + 1}` : '請先點上方骰子'}）
              </button>
              <button type="button" class="btn-ghost" id="btn-roll-draft-cancel">取消</button>
            </div>
          </div>
        `;
      }
    }

    const cardsStripHtml =
      usableCards.length === 0
        ? `<div style="font-size:12.5px;color:var(--parchment-dim);">${
            roller.isAI ? '🤖 AI 正在決定是否使用骰子調整卡並結算…' : '目前無可打出的骰子調整卡或隊友臨場支援卡。'
          }</div>`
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
                      title="左鍵選用，右鍵放大檢視"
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
                      ${isSelf ? '使用' : `${esc(owner.name)}支援`}
                    </button>
                  </div>
                `;
              })
              .join('')}
          </div>`;

    const isJackpotNow = ev.jackpot || roll.rawDice.filter((d) => d === 6).length >= 3;
    const rollToneCls = isJackpotNow ? 'is-jackpot' : ev.pass ? 'is-pass' : 'is-fail';

    modalRoot.innerHTML = `
      <div class="modal-backdrop">
        <div class="modal-box roll-modal ${rollToneCls}">
          <div class="modal-header">
            <h2 class="modal-title">${SVG_ICONS.dice} ${esc(locDef.name)}・${roll.kind === 'altar' ? '祭壇 4D6 檢定' : '3D6 搜證檢定'}</h2>
            <span class="stat-chip">檢定者：<strong>${roller.isAI ? '🤖 ' : ''}${esc(roller.name)}</strong></span>
          </div>

          <div class="dice-stage">
            <div class="dice-row">${diceHtml}</div>

            <div class="roll-verdict ${ev.pass ? 'pass' : 'fail'}">
              <div style="font-size:15px;font-weight:700;color:${ev.jackpotAutoPass ? 'var(--gold-bright)' : ev.pass ? '#bfe3ca' : '#f2b7be'};">
                ${
                  ev.jackpotAutoPass
                    ? '✨ 王炸！3 個 6 · 直接通過檢定'
                    : `目前總和：${ev.totalSum}${roll.sumBonus !== 0 ? `（骰面 ${ev.rawSum} ${roll.sumBonus > 0 ? '+' : ''}${roll.sumBonus}）` : ''} — ${
                        ev.pass ? '✅ 達成檢定條件！' : '❌ 未達檢定條件'
                      }`
                }
              </div>
              <div style="font-size:12.5px;color:var(--parchment-dim);margin-top:4px;">
                條件：${esc(ev.conditionText)}
              </div>
              ${ev.bonusNote ? `<div style="font-size:12.5px;color:var(--gold-bright);margin-top:4px;">★ ${esc(ev.bonusNote)}</div>` : ''}
              ${
                ev.jackpot || roll.rawDice.filter((d) => d === 6).length >= 3
                  ? `<div style="font-size:13px;color:var(--gold-bright);font-weight:700;margin-top:5px;">✨ 王炸 6-6-6 生效！結算時額外直接獲 1 線索並抽 1 牌！</div>`
                  : ''
              }
            </div>

            ${
              roll.modifiersLog.length > 0
                ? `<div style="font-size:12px;color:var(--gold-bright);background:rgba(197,155,95,0.08);padding:8px 10px;border-radius:6px;">
                    已套用調整：${roll.modifiersLog.map(esc).join(' ／ ')}
                  </div>`
                : ''
            }

            ${draftPanelHtml}

            <div>
              <div class="setup-section-label" style="margin-bottom:6px;">
                ${
                  roller.isAI && usableCards.length > 0
                    ? '你有【幫助卡牌・臨場支援】可介入本次 AI 擲骰（+2 / -2 / 重擲），或不介入讓 AI 自行結算：'
                    : `是否打出骰子調整卡或隊友【臨場支援】？（本回合已主動出牌 ${roller.cardsPlayedThisTurn}/3）`
                }
              </div>
              ${cardsStripHtml}
            </div>
          </div>

          <div class="modal-footer">
            ${
              roller.isAI
                ? `<button type="button" class="btn-gold" id="btn-ai-continue-roll">不介入，讓 AI 決定並結算</button>`
                : `<button type="button" class="btn-gold" id="btn-resolve-roll">
                    ${
                      ev.jackpotAutoPass
                        ? '確認最終結果（王炸直接通過）'
                        : ev.pass
                        ? '確認最終結果（成功結算）'
                        : '確認最終結果（失敗結算）'
                    }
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
            <h2 class="modal-title">🤝 使用【${esc(def.name)}】</h2>
          </div>
          <div class="modal-card-showcase" style="grid-template-columns:160px 1fr;">
            <div class="card-frame" data-zoom-src="${esc(def.image)}" data-zoom-title="${esc(def.name)}" id="tp-img">
              ${cardImgHtml(def.image, def.name)}
            </div>
            <div style="display:flex;flex-direction:column;gap:10px;">
              <p style="margin:0;color:var(--parchment-dim);font-size:13.5px;">${esc(def.summary)}</p>
              <div style="font-size:12.5px;color:var(--gold);">選擇目標玩家：</div>
              <div class="choice-grid" style="flex-direction:column;">
                ${living
                  .map((p) => {
                    const hasNeg = p.visionDistorted || p.apPenaltyNext > 0 || state.lockdownRoundsLeft > 0;
                    if (cardId === 'help_dispel' && hasNeg) {
                      return `
                        <div style="display:flex;gap:6px;flex-wrap:wrap;">
                          <button type="button" class="btn-gold btn-sm" data-pick-target="${p.id}" data-extra="shield">
                            🛡️ ${esc(p.name)}（施加弱點護盾）
                          </button>
                          <button type="button" class="btn-gold btn-sm" data-pick-target="${p.id}" data-extra="cleanse">
                            ✨ ${esc(p.name)}（立刻解除負面限制）
                          </button>
                        </div>
                      `;
                    }
                    return `
                      <button type="button" class="btn-gold" data-pick-target="${p.id}">
                        ${p.isCaptain ? '👑 ' : ''}${p.isAI ? '🤖 ' : ''}${esc(p.name)}（HP ${p.hp}/${p.maxHp}・${esc(LOCATION_DEFS[p.location].shortName)}）
                      </button>
                    `;
                  })
                  .join('')}
              </div>
            </div>
          </div>
          <div class="modal-footer">
            <button type="button" class="btn-ghost" id="btn-cancel-tp">取消</button>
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
            請分配各玩家上繳的線索數（合計須剛好為 <strong>${req.needed}</strong> 個）。
            ${
              asksOtherTeammates
                ? '<br/><span style="color:var(--gold-bright);">✦ 若動用其他隊友線索，將逐一向該隊友送出「線索索取要求」，經對方同意才會扣除並飛入進度條。</span>'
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
                      ${p.isCaptain ? '👑 ' : ''}${p.isAI ? '🤖 ' : ''}${esc(p.name)}（持有 ${p.clues}）
                      ${p.id === active.id ? '<small style="color:var(--gold-bright);">・發起者</small>' : ''}
                      ${isDeclined ? '<small style="color:#f2b7be;">・本輪已拒絕</small>' : ''}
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
            目前已分配：<strong>${currentSum} / ${req.needed}</strong>
          </div>
          <div class="modal-footer">
            <button type="button" class="btn-ghost" id="btn-cancel-clue">取消</button>
            <button type="button" class="btn-gold" id="btn-confirm-clue" ${currentSum === req.needed ? '' : 'disabled'}>
              ${asksOtherTeammates ? '向隊友提出索取要求' : '確認獻上線索'}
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
              <h2 class="modal-title">🎭 秘密查看身分</h2>
            </div>
            <p style="margin:0;color:var(--parchment-dim);font-size:13px;">
              請選擇要查看身分的真人玩家（AI 隊友的秘密身分將於遊戲結束時揭曉）：
            </p>
            <div class="choice-grid" style="flex-direction:column;">
              ${viewablePlayers
                .map(
                  (p) => `
                <button type="button" class="btn-gold" data-peek-select="${p.id}">
                  ${p.isCaptain ? '👑 ' : ''}${p.isAI ? '🤖 ' : ''}${esc(p.name)} ${p.isCaptain ? '（公開身分：隊長）' : state.identitiesDealt ? '（秘密身分辨認卡）' : '（階段二才抽身分）'}
                </button>
              `
                )
                .join('')}
            </div>
            <div class="modal-footer">
              <button type="button" class="btn-ghost" id="btn-close-peek">關閉</button>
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
              <h2 class="modal-title">確認觀看身分</h2>
            </div>
            <div style="display:flex;flex-direction:column;align-items:center;gap:14px;">
              <div class="card-frame" style="width:140px;">
                ${cardImgHtml(CARD_IMAGES.cardBack, '身分卡背面')}
              </div>
              <p style="margin:0;color:var(--parchment-dim);">
                即將翻開 <strong style="color:${target.color};">${esc(target.name)}</strong> 的身分卡。<br/>
                請確認周圍沒有其他玩家正在看螢幕！
              </p>
            </div>
            <div class="modal-footer" style="justify-content:center;">
              <button type="button" class="btn-ghost" id="btn-back-peek">返回</button>
              <button type="button" class="btn-gold" id="btn-reveal-peek">翻開我的身分卡</button>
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
            <h2 class="modal-title">🎭 ${esc(target.name)} 的身分</h2>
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
                            目前你持有 <strong>${target.clues}</strong> 個線索（本局逃離門檻：<strong>${chroniclerNeed}</strong> 個，需於第 3 階段抵達【村郊祭壇】並花費 1 AP）。
                          </div>`
                        : ''
                    }
                    ${
                      canEscapeNow
                        ? `<button type="button" class="btn-crimson" id="btn-chronicler-escape">
                            🏃‍♂️ 消耗 1 AP 帶著 ${target.clues} 個線索獨自逃離！（揭露身分並達成個人勝利）
                          </button>`
                        : ''
                    }
                  </div>
                </div>`
              : `<p style="margin:0;color:var(--parchment-dim);">尚未進入階段二，非隊長玩家將於抵達【聖堂樓閣】觸發階段二後自動秘密抽取身分辨認卡。</p>`
          }
          <div class="modal-footer">
            <button type="button" class="btn-gold" id="btn-hide-peek">蓋上身分卡並返回</button>
          </div>
        </div>
      </div>
    `;

    const imgEl = document.getElementById('peek-role-img');
    if (imgEl && roleDef) imgEl.addEventListener('click', () => openLightbox(roleDef.image, roleDef.name));

    const escBtn = document.getElementById('btn-chronicler-escape');
    if (escBtn) {
      escBtn.addEventListener('click', () => {
        if (confirm('確定要立刻揭露【偏執的記錄者】身分，帶走手上全部線索並獨自逃離嗎？')) {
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
        <h2 class="dossier-left-title">30 秒速查 · 核心流程</h2>

        <div class="dossier-flow-stage">
          <div class="dossier-flow-node node-move">
            <div class="dossier-step-label">1. 移動探索</div>
            <div class="dossier-move-art">
              ${investigatorSvg}
              <svg class="dossier-dash-arrow" viewBox="0 0 56 26" fill="none" aria-hidden="true">
                <path d="M3 19 Q24 4 49 12" stroke="#3b2c1d" stroke-width="1.7" stroke-dasharray="4 3.5" stroke-linecap="round"/>
                <path d="M44 7l6 5-7 3" stroke="#3b2c1d" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"/>
              </svg>
              <div class="dossier-token-col">
                <span class="dossier-loc-token" aria-hidden="true"></span>
                <span class="dossier-mini-cap">地點卡牌</span>
              </div>
            </div>
          </div>

          <svg class="dossier-connector conn-1-2" viewBox="0 0 60 28" fill="none" aria-hidden="true">
            <path d="M4 11 Q30 4 54 18" stroke="#3b2c1d" stroke-width="1.8" stroke-linecap="round"/>
            <path d="M48 11l7 8-10 1" stroke="#3b2c1d" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"/>
          </svg>

          <div class="dossier-flow-node node-roll">
            <div class="dossier-step-label">2. 擲骰檢定</div>
            <div class="dossier-roll-art">
              ${diceSvg}
              <span class="dossier-plus">+</span>
              <div class="dossier-adj-wrap">
                ${adjCardSvg}
                <span class="dossier-mini-cap">調整卡</span>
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
            <div class="dossier-step-label">4. 推進階段</div>
            <button type="button" class="dossier-stage-card-btn" data-manual-zoom-src="${esc(stage1Img)}" data-manual-zoom-title="${esc(stage1Title)}" title="點擊檢視【階段一】高清原圖">
              <div class="dossier-stage-thumb">
                ${cardImgHtml(stage1Img, stage1Title)}
              </div>
              <span class="dossier-stage-caption">階段一：故事起始</span>
            </button>
          </div>

          <svg class="dossier-connector conn-4-3" viewBox="0 0 66 26" fill="none" aria-hidden="true">
            <path d="M4 14 Q34 20 60 9" stroke="#3b2c1d" stroke-width="1.8" stroke-linecap="round"/>
            <path d="M52 6l9 3-6 7" stroke="#3b2c1d" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"/>
          </svg>

          <div class="dossier-flow-node node-clue">
            <div class="dossier-step-label">3. 收集線索</div>
            <div class="dossier-clue-art">
              ${magnifierSvg}
            </div>
          </div>
        </div>

        <div class="dossier-left-bottom">
          <div class="dossier-sticky-note">
            <p><strong>提示：</strong>合作搜集線索，在牌庫耗盡前完成階段目標。</p>
          </div>

          <div class="dossier-deck-box">
            <div class="dossier-deck-title">卡牌配置：${C.cardAssetTotal} 張卡牌</div>
            <div class="dossier-deck-fan">
              <button type="button" class="dossier-mini-fan-card f1" data-manual-zoom-src="${esc(cardBackImg)}" data-manual-zoom-title="共同牌庫卡背">
                ${cardImgHtml(cardBackImg, '共同牌庫卡背')}
              </button>
              <button type="button" class="dossier-mini-fan-card f2" data-manual-zoom-src="${esc(tweakImg)}" data-manual-zoom-title="微調直覺">
                ${cardImgHtml(tweakImg, '微調直覺')}
              </button>
              <button type="button" class="dossier-mini-fan-card f3" data-manual-zoom-src="${esc(weakImg)}" data-manual-zoom-title="體內灼燒幻覺">
                ${cardImgHtml(weakImg, '體內灼燒幻覺')}
              </button>
            </div>
            <div class="dossier-deck-meta">目前 ${C.playerCount} 人局：${C.deckSize} 張共同牌庫 · 第 ${C.exhaustLimit} 次抽乾結局 2</div>
          </div>
        </div>
      </div>
    `;
  }

  function buildDossierRightTabHtml(tabId, C) {
    const inGame = Boolean(GameEngine.getState());
    const readyHintText = inGame
      ? '準備好了？點擊右上 [✕ 關閉] 返回牌桌，繼續本次調查。'
      : '準備好了？點擊右上 [✕ 關閉] 返回，並點亮提燈開始遊戲。';

    if (tabId === 'quickstart') {
      return `
        <div class="dossier-section-head">
          <h3>調查員基本行動與規則</h3>
          <span class="dossier-head-flourish" aria-hidden="true">❖</span>
        </div>

        <ul class="dossier-ink-list">
          <li>
            <strong>走訪調查：</strong>
            每回合預設 <b>${C.defaultAp} AP</b>，消耗 <b>1 AP</b> 移動到相鄰地點，或消耗 <b>1 AP</b> 執行 <b>3D6</b> 搜證檢定（主動出牌不耗 AP，每回合上限 <b>${C.maxActivePlays} 張</b>）。
          </li>
          <li>
            <strong>線索索取：</strong>
            推進階段缺少線索時可向隊友索取，隊友若拒絕<strong>不扣除任何資源</strong>。
          </li>
          <li>
            <strong>弱點牌觸發：</strong>
            抽到立即亮出並生效；<strong>僅抽牌者須點選確認</strong>，其他玩家僅作非阻斷式展示通知。
          </li>
          <li>
            <strong>隊長特權與限制：</strong>
            隊長擁有 <b>${C.captainHp} HP</b>（一般調查員 <b>${C.investigatorHp} HP</b>），與隊長同地時由隊長承受所有傷害並負責受療，但部分地點（如【${esc(C.atticName)}】）<strong>隊長禁入</strong>。
          </li>
          <li>
            <strong>階段與結局：</strong>
            全隊合力達成階段卡目標並於【${esc(C.altarName)}】以 4D6 阻止典禮；牌庫第 <b>${C.exhaustLimit} 次</b>抽乾（${C.playerCount <= 2 ? '1–2 人局第 1 次' : '3–4 人局第 2 次'}）觸發【結局 2】。
          </li>
        </ul>

        <div class="dossier-quick-chips">
          <span>滿血手牌上限 ${C.baseHandLimit} 張（每失 1 HP +1）</span>
          <span>王炸 6-6-6 直接通過檢定＋獲 1 線索＋抽 1 牌</span>
          <span>階段一／二各需 ${C.stageClueReq} 線索</span>
        </div>

        <div class="dossier-ready-box">
          ${esc(readyHintText)}
        </div>
      `;
    }

    if (tabId === 'clues') {
      return `
        <div class="dossier-section-head">
          <h3>線索索取與隊友拒絕權</h3>
          <span class="dossier-head-flourish" aria-hidden="true">❖</span>
        </div>

        <p class="dossier-ink-lead">
          當團隊累積線索達標（目前 ${C.playerCount} 人局每階段需 <b>${C.stageClueReq} 個線索</b>），而發起推進者身上線索不足時，可向持有線索的隊友發起「線索索取要求」。
        </p>

        <div class="dossier-rule-cards">
          <div class="dossier-rule-card accent-gold">
            <div class="dossier-rule-card-title">✦ 接受提供</div>
            <p>隊友點選「接受」後，金色發光放大鏡線索標記將飛向左上角「團隊線索進度條」，扣除其對應線索並立即更新團隊進度。</p>
          </div>
          <div class="dossier-rule-card accent-crimson">
            <div class="dossier-rule-card-title">✕ 拒絕權（不扣資源）</div>
            <p>隊友點選「拒絕」時<strong>絕不扣除任何線索或行動資源</strong>；視窗立即關閉並提示發起者改向其他隊友求助，或取消本次階段推進。</p>
          </div>
        </div>

        <ul class="dossier-ink-list compact">
          <li>
            <strong>AI 陣營策略判斷：</strong>
            AI 隊友收到索取要求時會依自身秘密身分（如清醒調查員配合、偏執記錄者保留逃離線索、古神狂信徒伺機阻撓）獨立表態，絕不強行扣除。
          </li>
          <li>
            <strong>連線隔離原則：</strong>
            多人連線／雙開情境下，線索索取通知僅送達被索取的隊友端，避免全場干擾或狀態不同步。
          </li>
        </ul>
      `;
    }

    if (tabId === 'weakness') {
      return `
        <div class="dossier-section-head">
          <h3>弱點牌抽牌與展示規則</h3>
          <span class="dossier-head-flourish" aria-hidden="true">❖</span>
        </div>

        <p class="dossier-ink-lead">
          共同牌庫內含 <b>10 張弱點牌</b>（體內灼燒幻覺×2、視線扭曲×1、封鎖與戒嚴×2、集體歇斯底里×1、麥角與夢魘×2、深淵回響×2）。抽到時立即亮出並生效，不佔手牌上限、不可棄置規避、不佔主動出牌額度。
        </p>

        <div class="dossier-rule-cards">
          <div class="dossier-rule-card accent-crimson">
            <div class="dossier-rule-card-title">⚠️ 抽牌者本人（聚焦確認）</div>
            <p>於獨立圖層 <code>#weakness-root</code> 置中展示完整弱點卡原圖、來源與結算效果，並顯示「確認」按鈕；點擊確認後立即結算並清空遮罩與 <code>pointer-events</code>。</p>
          </div>
          <div class="dossier-rule-card accent-gold">
            <div class="dossier-rule-card-title">👁 其他玩家與 AI（非阻斷展示）</div>
            <p>於獨立圖層 <code>#weakness-observer-root</code> 右上角顯示簡短卡面預覽通知（標示「誰抽到了哪張弱點牌」），<strong>無任何「確認／確定」按鈕</strong>、不阻斷點擊、不卡回合，約 4 秒自動回收；AI 抽牌不彈出阻塞視窗。</p>
          </div>
        </div>

        <div class="dossier-weak-strip">
          <button type="button" class="dossier-weak-mini" data-manual-zoom-src="${esc(CARD_DEFS.weak_burn.image)}" data-manual-zoom-title="體內灼燒幻覺">
            <div class="card-frame">${cardImgHtml(CARD_DEFS.weak_burn.image, '體內灼燒幻覺')}</div>
            <span>體內灼燒幻覺</span>
          </button>
          <button type="button" class="dossier-weak-mini" data-manual-zoom-src="${esc(CARD_DEFS.weak_lockdown.image)}" data-manual-zoom-title="封鎖與戒嚴">
            <div class="card-frame">${cardImgHtml(CARD_DEFS.weak_lockdown.image, '封鎖與戒嚴')}</div>
            <span>封鎖與戒嚴</span>
          </button>
          <button type="button" class="dossier-weak-mini" data-manual-zoom-src="${esc(CARD_DEFS.weak_abyss.image)}" data-manual-zoom-title="深淵回響">
            <div class="card-frame">${cardImgHtml(CARD_DEFS.weak_abyss.image, '深淵回響')}</div>
            <span>深淵回響</span>
          </button>
        </div>
      `;
    }

    return `
      <div class="dossier-section-head">
        <h3>完整條文與程式常數校對</h3>
        <span class="dossier-head-flourish" aria-hidden="true">❖</span>
      </div>

      <article class="dossier-full-article">
        <section class="dossier-article-sec">
          <h4>一、遊戲背景與目標</h4>
          <p>
            1951 年 8 月 16 日，河谷小鎮（Pont-Saint-Esprit）爆發詭異病徵，五位身懷秘密的調查員踏入鎮內展開調查。玩家需透過移動、調查、籌集線索與推進階段揭開異狀源頭，同時應對弱點與牌庫耗盡帶來的危機。
          </p>
        </section>

        <section class="dossier-article-sec">
          <h4>二、遊戲元件與開局設定</h4>
          <ul class="dossier-ink-list compact">
            <li><strong>角色與身分：</strong>隊長（${C.captainHp} HP，禁入【${esc(C.atticName)}】，同地代為承傷與唯一受療）、一般調查員（${C.investigatorHp} HP）及四類秘密身分辨認卡（清醒的調查員×3、冷酷的現實主義者×1、古神的狂信徒×1、偏執的記錄者×1）。</li>
            <li><strong>卡牌組成：</strong>全套共 ${C.cardAssetTotal} 張卡牌原圖；目前 ${C.playerCount} 人局使用 ${C.deckSize} 張共同牌庫（1 人局不加入 12 張幫助卡牌）。</li>
            <li><strong>保密原則：</strong>手牌與身分辨認卡屬私人資訊；設定頁不常駐攤開手牌，身分辨認卡預設蓋覆並提供秘密檢視機制。</li>
          </ul>
        </section>

        <section class="dossier-article-sec">
          <h4>三、回合流程與核心行動</h4>
          <ol class="dossier-ink-ol">
            <li><strong>回合開始：</strong>手牌未達上限（滿血 ${C.baseHandLimit} 張，每損失 1 HP 上限 +1）時自動抽 1 張牌。</li>
            <li><strong>行動階段（預設 ${C.defaultAp} AP）：</strong>可移動至相鄰地點（1 AP）、3D6 搜證檢定（1 AP）、拾取死亡隊友掉落線索（1 AP）、祭壇 4D6 檢定（${C.altarApCost} AP + ${C.altarClueCost} 線索）或記錄者逃離（1 AP）；主動出牌不耗 AP，上限 ${C.maxActivePlays} 張／回合。</li>
            <li><strong>階段推進與 3D 翻牌：</strong>階段一上繳 ${C.stageClueReq} 線索離院並赴【${esc(C.atticName)}】開啟階段二（秘密抽身分卡）；階段二累積 ${C.stageClueReq} 線索回【${esc(C.startLocationName)}】獻上推進階段三；階段三於【${esc(C.altarName)}】阻止典禮。</li>
          </ol>
        </section>

        <section class="dossier-article-sec">
          <h4>四、線索索取與拒絕權</h4>
          <p>
            推進任務缺少線索時可向隊友索取；接受後線索標記飛入團隊進度條，拒絕則不扣除任何資源並可改向其他隊友求助或取消推進。索取通知僅送達被索取者端，AI 亦依策略判斷而不硬扣。
          </p>
        </section>

        <section class="dossier-article-sec">
          <h4>五、弱點牌抽牌與展示規則</h4>
          <p>
            抽牌者本人於獨立層 <code>#weakness-root</code> 檢視弱點卡原圖、來源與效果並按「確認」完成結算；其他玩家與 AI 同步僅於 <code>#weakness-observer-root</code> 顯示非阻斷預覽通知（無確認鍵、約 4 秒自動清除、絕不卡回合）。
          </p>
        </section>

        <section class="dossier-article-sec">
          <h4>六、勝負與結局觸發</h4>
          <ul class="dossier-ink-list compact">
            <li><strong>結局 1：</strong>階段三於【${esc(C.altarName)}】消耗 ${C.altarClueCost} 線索與 ${C.altarApCost} AP 擲 4D6，至少 3 粒數字相同即阻止典禮。</li>
            <li><strong>結局 2：</strong>共同牌庫達抽乾上限（目前 ${C.playerCount} 人局為第 ${C.exhaustLimit} 次抽乾）、全員死亡或場上無線索可推進時立即觸發。</li>
            <li><strong>個人獨立勝利：</strong>現實主義者需全員存活且總血量 ≥ ${C.realistHpThreshold}；狂信徒只要遊戲結束前場上有任意一名調查員死亡（不論死因或最後傷害來源）即直接達成勝利要求；記錄者需於階段三自持 ≥ ${C.chroniclerThreshold} 線索至祭壇耗 1 AP 獨自逃離。</li>
          </ul>
        </section>

        <div class="dossier-const-box">
          <div class="dossier-const-title">【程式常數即時校對欄 · 目前 ${C.playerCount} 人局】</div>
          <div class="dossier-const-grid">
            <div class="dossier-const-item" data-const-key="CARD_ASSETS_TOTAL">
              <span>實卡原圖總數</span><strong>${C.cardAssetTotal} 張</strong><code>CARD_IMAGES + LOCATION_IMAGES</code>
            </div>
            <div class="dossier-const-item" data-const-key="DECK_SIZE">
              <span>共同牌庫張數</span><strong>${C.deckSize} 張</strong><code>playerCount === 1 ? 37 : 49</code>
            </div>
            <div class="dossier-const-item" data-const-key="CAPTAIN_INVESTIGATOR_HP">
              <span>初始血量（隊長／一般）</span><strong>${C.captainHp} / ${C.investigatorHp} HP</strong><code>maxHp: isCaptain ? 8 : 6</code>
            </div>
            <div class="dossier-const-item" data-const-key="DEFAULT_AP_PLAYS">
              <span>回合 AP／出牌上限</span><strong>${C.defaultAp} AP · ${C.maxActivePlays} 張</strong><code>ap: 2 / maxPlays: 3</code>
            </div>
            <div class="dossier-const-item" data-const-key="STAGE_CLUE_REQ">
              <span>階段一／二線索門檻</span><strong>${C.stageClueReq} 線索</strong><code>playerCount * 2</code>
            </div>
            <div class="dossier-const-item" data-const-key="DECK_EXHAUST_LIMIT">
              <span>牌庫抽乾結局 2 次數</span><strong>第 ${C.exhaustLimit} 次抽乾</strong><code>playerCount &lt;= 2 ? 1 : 2</code>
            </div>
            <div class="dossier-const-item" data-const-key="CHRONICLER_CLUE_REQ">
              <span>記錄者逃離門檻</span><strong>${C.chroniclerThreshold} 線索</strong><code>5 - Math.floor(n / 2)</code>
            </div>
            <div class="dossier-const-item" data-const-key="REALIST_HP_TOTAL">
              <span>現實主義者總血量</span><strong>≥ ${C.realistHpThreshold} HP</strong><code>playerCount * 3</code>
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
      { id: 'quickstart', label: '快速上手' },
      { id: 'clues', label: '線索與拒絕' },
      { id: 'weakness', label: '弱點展示' },
      { id: 'full', label: '完整條文' },
    ];
    if (!tabs.some((t) => t.id === manualState.activeTab)) {
      manualState.activeTab = 'quickstart';
    }

    const leftPageHtml = buildDossierLeftPageHtml(C);
    const rightTabHtml = buildDossierRightTabHtml(manualState.activeTab, C);

    manualRoot.innerHTML = `
      <div class="manual-backdrop dossier-backdrop" id="manual-backdrop" role="presentation">
        <div class="dossier-book compact-view-${manualState.compactPage}" role="dialog" aria-modal="true" aria-label="調查員手冊・遊戲說明書">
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
            <h2 class="dossier-masthead-title">調查員手冊 · 遊戲說明書</h2>
            <svg class="dossier-crest bottom" viewBox="0 0 180 14" fill="none" aria-hidden="true">
              <path d="M24 3 H72 Q84 3 90 11 Q96 3 108 3 H156" stroke="#c59b5f" stroke-width="1.1" opacity="0.82"/>
              <circle cx="90" cy="8" r="2" fill="#d9b46d"/>
            </svg>
          </header>

          <button type="button" class="dossier-close-btn" id="btn-close-manual-top" aria-label="關閉調查員手冊">
            <span aria-hidden="true">✕</span> 關閉
          </button>

          <div class="dossier-compact-switch" role="tablist" aria-label="檔案冊頁面切換">
            <button type="button" class="dossier-compact-btn ${manualState.compactPage === 'left' ? 'is-active' : ''}" data-compact-page="left">
              📄 30 秒速查
            </button>
            <button type="button" class="dossier-compact-btn ${manualState.compactPage === 'right' ? 'is-active' : ''}" data-compact-page="right">
              📑 規則詳解
            </button>
          </div>

          <div class="dossier-spread">
            <section class="dossier-page dossier-page-left" aria-label="30 秒速查視覺流程">
              ${leftPageHtml}
            </section>

            <div class="dossier-spine" aria-hidden="true"></div>

            <section class="dossier-page dossier-page-right" aria-label="詳細規則與分頁">
              <nav class="dossier-tabs" role="tablist" aria-label="說明書分頁">
                ${tabs
                  .map(
                    (t) => `
                  <button
                    type="button"
                    role="tab"
                    aria-selected="${t.id === manualState.activeTab ? 'true' : 'false'}"
                    class="dossier-tab-btn ${t.id === manualState.activeTab ? 'is-active' : ''}"
                    data-manual-tab="${t.id}"
                  >${esc(t.label)}</button>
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
            <span>五位調查員：隊長、清醒的調查員、偏執的記錄者、古神的狂信徒、冷酷的現實主義者</span>
            <span class="dossier-esc-hint">ESC 或點擊暗角關閉</span>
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

    // 先以 3D 翻牌轉場（video_2 規格）揭曉結局卡原圖，點擊主按鈕後進入完整身分與數據明細結算
    if (endingFlipViewedKey !== soundKey) {
      mount3DStoryFlipModal({
        flipKey: soundKey,
        kicker: state.ending === 1 ? '✦ 終章・黎明微光 ✦' : '✦ 終章・深淵降臨 ✦',
        title: endDef.name,
        objective: state.endingReason || (state.ending === 1 ? '祭壇奉獻典禮已被成功阻止。' : '小鎮陷入不可逆轉的麥角狂熱與深淵。'),
        frontSrc: endDef.image,
        frontAlt: endDef.name,
        buttonLabel: '揭曉身分與本局數據明細',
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
            <span class="stat-chip">${esc(state.endingReason)}</span>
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
                        👑 隊長最終推理：請「${esc(captain.name)}」猜測隊友的真實身分
                      </div>
                      <div style="font-size:12.5px;color:var(--parchment-dim);">
                        選擇完畢後點擊鎖定，即刻揭曉全體玩家的身分辨認卡與個人勝利結果。
                      </div>
                      ${teammates
                        .map((m) => {
                          const currentVal = state.captainGuesses[m.id] || 'role_investigator';
                          return `
                            <div class="guess-row">
                              <span><strong style="color:${m.color};">${m.isAI ? '🤖 ' : ''}${esc(m.name)}</strong>${m.escaped ? '（已逃離）' : m.dead ? '（已陣亡）' : ''}</span>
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
                        <button type="button" class="btn-gold" id="btn-lock-guesses">鎖定猜測並揭曉全體身分</button>
                      </div>
                    </div>
                  `
                  : `
                    <div>
                      <div class="setup-section-label">玩家身分揭曉、個人稱號與本局數據明細</div>
                      <div class="ending-outcomes">
                        ${outcomes
                          .map((o) => {
                            const rImg = o.roleDef ? o.roleDef.image : CARD_IMAGES.cardBack;
                            const rName = o.roleDef ? o.roleDef.name : '未抽取身分';
                            const st = o.stats;
                            const feats = [];
                            if (st.jackpotCount > 0) feats.push(`✨ 王炸 6-6-6 ×${st.jackpotCount}`);
                            if (st.altarSuccess) feats.push('🕯️ 祭壇檢定成功');
                            return `
                              <div class="outcome-card ${o.won ? 'won' : ''} ${o.isHighlight ? 'is-highlight' : ''}">
                                <div class="outcome-top">
                                  <div class="card-frame" data-zoom-src="${esc(rImg)}" data-zoom-title="${esc(o.player.name)}：${esc(rName)}">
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
                                      <span class="verdict-badge ${o.won ? 'win' : 'lose'}">${o.won ? '★ 勝利' : '未達成'}</span>
                                      ${o.isHighlight ? `<span class="highlight-tag" title="達成勝利條件且本局綜合表現最為突出">✦ 本局亮點</span>` : ''}
                                    </div>
                                    <div style="font-size:11px;color:var(--parchment-dim);">
                                      剩餘 HP ${o.player.hp}/${o.player.maxHp}・終局手持線索 ${o.player.clues}
                                    </div>
                                  </div>
                                </div>

                                <div style="font-size:12px;color:var(--parchment-dim);line-height:1.48;">${esc(o.detail)}</div>

                                <!-- 緊湊本局數據明細卡 -->
                                <div class="outcome-stats-card" aria-label="${esc(o.player.name)} 本局數據明細">
                                  <div class="outcome-stats-grid">
                                    <div class="stat-mini-cell" title="搜證獲得與拾取掉落的線索總數">
                                      <span class="stat-mini-label">🔍 線索</span>
                                      <span class="stat-mini-num gold">${st.cluesGained}</span>
                                    </div>
                                    <div class="stat-mini-cell" title="實際扣除的 HP 總數（含隊長同地代承傷害）">
                                      <span class="stat-mini-label">🩸 承傷</span>
                                      <span class="stat-mini-num crimson">${st.damageTaken}</span>
                                    </div>
                                    <div class="stat-mini-cell" title="使用治療卡或幫助卡支援他人的次數">
                                      <span class="stat-mini-label">🩹 支援</span>
                                      <span class="stat-mini-num">${st.supportActions}</span>
                                    </div>
                                    <div class="stat-mini-cell" title="本局主動打出的手牌總張數（不含弱點卡）">
                                      <span class="stat-mini-label">🃏 出牌</span>
                                      <span class="stat-mini-num">${st.cardsPlayed}</span>
                                    </div>
                                  </div>
                                  ${
                                    feats.length > 0
                                      ? `<div class="outcome-feats-row">${feats.map((f) => `<span class="feat-chip">${f}</span>`).join('')}</div>`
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
            <button type="button" class="btn-ghost" id="btn-back-title-end">返回封面</button>
            <button type="button" class="btn-gold" id="btn-play-again">返回設定・再來一局</button>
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
      lightboxRoot.innerHTML = '';
      return;
    }
    const { src, title, subtitle, gallery, index } = uiState.lightbox;
    const hasNav = Array.isArray(gallery) && gallery.length > 1;
    lightboxRoot.innerHTML = `
      <div class="lightbox-backdrop" id="lightbox-backdrop" role="dialog" aria-modal="true" aria-label="${esc(title)}">
        <button type="button" class="lightbox-close-corner" id="btn-close-lightbox-top" aria-label="關閉大圖">✕</button>

        <div class="lightbox-stage">
          ${
            hasNav
              ? `<button type="button" class="lightbox-nav-btn prev" id="btn-lb-prev" aria-label="上一張卡牌" title="上一張（←）">‹</button>`
              : ''
          }
          <div class="card-frame lightbox-card">
            ${cardImgHtml(src, title)}
          </div>
          ${
            hasNav
              ? `<button type="button" class="lightbox-nav-btn next" id="btn-lb-next" aria-label="下一張卡牌" title="下一張（→）">›</button>`
              : ''
          }
        </div>

        <div class="lightbox-caption">
          <div class="lightbox-caption-text">
            <span class="lightbox-title">${esc(title)}</span>
            ${hasNav ? `<span class="lightbox-counter">${index + 1} / ${gallery.length}</span>` : ''}
          </div>
          ${subtitle ? `<div class="lightbox-subtitle">${esc(subtitle)}</div>` : ''}
          <button type="button" class="btn-gold btn-sm" id="btn-close-lightbox">✕ 關閉（ESC）</button>
        </div>
      </div>
    `;

    const backdrop = document.getElementById('lightbox-backdrop');
    backdrop.addEventListener('click', (e) => {
      if (
        e.target.id === 'lightbox-backdrop' ||
        e.target.id === 'btn-close-lightbox' ||
        e.target.id === 'btn-close-lightbox-top'
      ) {
        closeLightbox();
      }
    });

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
            pushActionToast(`✋「${evt.donorName}」拒絕提供線索，可改向其他隊友求助或取消推進。`, 'danger');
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

  SoundFX.onChange(syncAudioButtonsUI);
  GameEngine.subscribe(renderGame);
  preloadAllCardImages();
  renderTitle();

  return { openLightbox, closeLightbox, setViewerId, showWeaknessObserverNotice };
})();
