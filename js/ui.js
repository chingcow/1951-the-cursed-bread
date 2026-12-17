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
    rulesModal: false,
    rollCardDraft: null,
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
      if (uiState.codexCategory) {
        uiState.codexCategory = null;
        renderCodexOverlay();
      } else if (showDiscardHistoryModal) {
        showDiscardHistoryModal = false;
        renderModals();
      } else if (uiState.rulesModal) {
        uiState.rulesModal = false;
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
    modalRoot.innerHTML = '';
    if (aiSupportRoot) aiSupportRoot.innerHTML = '';

    appEl.innerHTML = `
      <main class="title-screen screen-enter" id="title-screen">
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
      if (currentScreen === 'setup') modalRoot.innerHTML = '';
      return;
    }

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
    if (aiSupportRoot) aiSupportRoot.innerHTML = '';

    const n = setupState.playerCount;
    if (setupState.captainIndex >= n) setupState.captainIndex = 0;
    if (n === 1) {
      setupState.isAI[0] = false;
      setupState.captainIndex = 0;
    }

    const categories = getCodexCategories();
    const roleCards = categories[0].cards; // 5 張代表性人物／身分辨認卡

    let humanCount = 0;
    let aiCount = 0;
    let rowsHtml = '';

    for (let i = 0; i < n; i++) {
      const isCap = n === 1 ? true : setupState.captainIndex === i;
      const isAI = n === 1 ? false : Boolean(setupState.isAI[i]);
      if (isAI) aiCount++;
      else humanCount++;

      rowsHtml += `
        <div class="player-setup-row">
          <span class="player-dot" style="background:${PLAYER_COLORS[i]}"></span>
          <input
            type="text"
            maxlength="14"
            value="${esc(setupState.names[i])}"
            data-player-name-idx="${i}"
            placeholder="玩家 ${i + 1} 名稱"
          />

          <div class="seg-toggle" role="group" aria-label="玩家 ${i + 1} 真人或 AI 切換">
            <button
              type="button"
              class="seg-btn ${!isAI ? 'active-human' : ''}"
              data-set-ai-idx="${i}"
              data-set-ai-val="0"
            >👤 真人</button>
            <button
              type="button"
              class="seg-btn ${isAI ? 'active-ai' : ''}"
              data-set-ai-idx="${i}"
              data-set-ai-val="1"
              ${n === 1 ? 'disabled title="1 人局固定為真人調查員"' : ''}
            >🤖 AI</button>
          </div>

          <div class="seg-toggle" role="group" aria-label="玩家 ${i + 1} 角色定位切換">
            <button
              type="button"
              class="seg-btn ${isCap ? 'active-cap' : ''}"
              data-set-cap-idx="${i}"
              title="隊長：8 HP、同地承傷與治療、多人局禁入聖堂樓閣（全隊固定 1 名）"
            >👑 隊長 (8HP)</button>
            <button
              type="button"
              class="seg-btn ${!isCap ? 'active-member' : ''}"
              data-set-member-idx="${i}"
              ${isCap ? 'disabled title="全隊至少且只能有 1 名隊長；請點選其他座位的「隊長」以轉移"' : ''}
            >其他調查員 (6HP)</button>
          </div>
        </div>
      `;
    }

    const capName = setupState.names[setupState.captainIndex] || `玩家 ${setupState.captainIndex + 1}`;
    const mixText =
      n === 1
        ? `1 真人（隊長：${capName}）｜共同牌庫 37 張（無幫助卡）｜第 1 次抽乾觸發結局 2`
        : `${humanCount} 真人 ＋ ${aiCount} AI｜隊長：${capName}（8 HP，禁入聖堂樓閣）｜共同牌庫 49 張｜第 ${
            n <= 2 ? '1' : '2'
          } 次抽乾觸發結局 2`;

    appEl.innerHTML = `
      <main class="setup-screen screen-enter" id="setup-screen">
        <div class="setup-ambient-bg" aria-hidden="true">
          <img src="${esc(SCENE_IMAGES.titleVillage)}" alt="" />
        </div>
        <div class="setup-shell">
          <section class="setup-hero">
            <div class="setup-kicker">1951 • Pont-Saint-Esprit • Card Codex &amp; Roster</div>
            <h1 class="setup-title">1951：被詛咒的麵包</h1>
            <p class="setup-subtitle">
              五位身懷隱秘的調查員即將踏入河谷小鎮。點選下方人物卡可高清翻閱，或開啟分類圖鑑瀏覽全套 39 張實體卡面。
            </p>

            <!-- 焦點區：5 張代表性人物／身分辨認卡牌 -->
            <div class="setup-roles-showcase">
              <div class="showcase-label-row">
                <span>${SVG_ICONS.roles} 人物與身分辨認卡（5 張）</span>
                <span class="showcase-hint">點擊卡面放大與左右翻閱</span>
              </div>
              <div class="setup-roles-fan" aria-label="五張人物與身分辨認卡">
                ${roleCards
                  .map(
                    (c, idx) => `
                  <div
                    class="card-frame role-fan-card"
                    data-role-preview-idx="${idx}"
                    data-zoom-src="${esc(c.src)}"
                    data-zoom-title="${esc(c.title)}"
                    title="${esc(c.title)}（點擊放大並左右翻閱）"
                  >
                    ${cardImgHtml(c.src, c.title)}
                  </div>
                `
                  )
                  .join('')}
              </div>
            </div>

            <!-- 卡牌分類圖鑑入口 -->
            <div class="codex-entry-panel">
              <div class="showcase-label-row">
                <span>${SVG_ICONS.book} 全套卡牌分類圖鑑（39 張原圖）</span>
                <span class="showcase-hint">點選類別開啟圖鑑</span>
              </div>
              <div class="codex-entry-grid">
                ${categories
                  .map(
                    (cat) => `
                  <button type="button" class="codex-entry-btn" data-open-codex="${cat.id}">
                    <span class="codex-entry-ico">${cat.icon}</span>
                    <span class="codex-entry-name">${esc(cat.label)}</span>
                    <span class="codex-entry-count">${cat.cards.length}</span>
                  </button>
                `
                  )
                  .join('')}
              </div>
            </div>
          </section>

          <section class="setup-card glass-panel">
            <div class="setup-card-top">
              <div class="setup-panel-heading">對戰與角色設定</div>
              <button type="button" class="btn-ghost btn-sm" id="btn-back-title">← 返回封面</button>
            </div>

            <div>
              <div class="setup-section-label">1. 調查人數</div>
              <div class="count-picker">
                ${[1, 2, 3, 4]
                  .map(
                    (num) => `
                  <button type="button" class="count-btn ${n === num ? 'active' : ''}" data-set-count="${num}">
                    ${num} 人局
                  </button>
                `
                  )
                  .join('')}
              </div>
            </div>

            <div>
              <div class="setup-section-label">2. 席次設定（真人／AI 與唯一隊長）</div>
              <div class="player-rows">${rowsHtml}</div>
            </div>

            <div class="setup-meta-note">
              ${esc(mixText)}
              ${
                n > 1 && humanCount === 0
                  ? '<br/><span style="color:#f0a8b2;">提示：目前為全 AI 觀戰局，可隨時將任一座位切回【真人】。</span>'
                  : ''
              }
            </div>

            <button type="button" class="btn-gold start-game-btn" id="btn-start-game">
              點亮提燈・正式開始遊戲
            </button>
          </section>
        </div>
      </main>
    `;

    // 綁定設定事件
    document.getElementById('btn-back-title').addEventListener('click', () => {
      SoundFX.playSoftClick();
      uiState.codexCategory = null;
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

    appEl.querySelectorAll('[data-role-preview-idx]').forEach((el) => {
      el.addEventListener('click', () => {
        const idx = Number(el.dataset.rolePreviewIdx);
        openLightbox(roleCards[idx].src, roleCards[idx].title, roleCards, idx);
      });
    });

    appEl.querySelectorAll('[data-open-codex]').forEach((btn) => {
      btn.addEventListener('click', () => {
        SoundFX.playSoftClick();
        uiState.codexCategory = btn.dataset.openCodex;
        renderCodexOverlay();
      });
    });

    document.getElementById('btn-start-game').addEventListener('click', () => {
      SoundFX.playSoftClick();
      uiState.codexCategory = null;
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
  let shouldFlashBoardThisRender = false;
  let rollFeedback = null; // { kind: 'pass' | 'jackpot' | 'fail' | 'rolling', locationId, until }
  let rollFeedbackClearTimer = null;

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

  function renderAvatarHtml(player, size = 'md') {
    const customUrl =
      (player.isCaptain && UI_ASSET_IMAGES?.avatars?.captain) ||
      UI_ASSET_IMAGES?.avatars?.[`seat${player.index}`] ||
      null;
    const svg = NOIR_AVATAR_SVGS[player.isCaptain ? 0 : (player.index % 3) + 1] || NOIR_AVATAR_SVGS[0];
    return `
      <div class="inv-avatar size-${size} ${player.isCaptain ? 'is-captain' : ''}" style="--pawn-color:${player.color};">
        ${
          customUrl
            ? `<img class="avatar-img" src="${esc(customUrl)}" alt="${esc(player.name)}" loading="eager" />`
            : svg
        }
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
        el.textContent = String(Math.floor(Math.random() * 6) + 1);
      });
    }, 68);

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
  // 第三頁：主遊戲桌面（Steam 數位桌遊四大區域空間架構）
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

    const active = GameEngine.getActivePlayer();
    const isAiTurn = Boolean(active && active.isAI);
    const stageDef = STAGE_DEFS[state.stage];
    const teamClues = GameEngine.getTotalTeamClues();
    const stageClueReq = !isAiTurn ? GameEngine.canSubmitStageClues() : null;
    const currLoc = state.locations[active.location];
    const currLocDef = LOCATION_DEFS[active.location];
    const exhaustLimit = state.players.length <= 2 ? 1 : 2;
    const isBlocked = Boolean(
      isAiTurn || isTrayRolling || state.activeRoll || state.pendingModals.length > 0 || state.phase === 'ended'
    );

    // 輪到真人玩家回合：在無阻擋彈窗時觸發鐘鳴音效＋中央「✦ 輪到你的回合 ✦」橫幅＋底部板塊金光
    shouldFlashBoardThisRender = false;
    if (
      state.phase === 'playing' &&
      !isAiTurn &&
      state.pendingModals.length === 0 &&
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

    // 左側垂直隊友狀態列（頭像、名稱、隊長皇冠、HP、AP、線索、公開手牌數、地點、目前回合標示）
    const leftRailPlayersHtml = state.players
      .map((p) => {
        const isAct = p.id === active.id && state.phase === 'playing';
        const locShort = LOCATION_DEFS[p.location].shortName;
        const apShown = isAct ? p.ap : Math.max(0, 2 + p.pendingBonusAp - p.apPenaltyNext);
        const hpPct = Math.max(0, Math.min(100, Math.round((p.hp / p.maxHp) * 100)));
        const statusBadge = p.dead
          ? '<span class="rail-turn-tag dead">陣亡</span>'
          : p.escaped
          ? '<span class="rail-turn-tag escaped">已逃離</span>'
          : isAct
          ? '<span class="rail-turn-tag active">✦ 目前回合</span>'
          : '';

        return `
          <article class="rail-player-card ${isAct ? 'is-active' : ''} ${p.dead ? 'is-dead' : ''}" title="${esc(p.name)}｜${p.isCaptain ? '隊長' : '調查員'}｜位於 ${esc(LOCATION_DEFS[p.location].name)}">
            <div class="rail-card-top">
              ${renderAvatarHtml(p, 'sm')}
              <div class="rail-card-id">
                <div class="rail-name-row">
                  <span class="rail-player-name">${esc(p.name)}</span>
                  ${p.isAI ? '<span class="rail-ai-chip">AI</span>' : ''}
                </div>
                <div class="rail-sub-row">
                  <span class="rail-loc-chip">${SVG_ICONS.pin} ${esc(locShort)}</span>
                  ${statusBadge}
                </div>
              </div>
            </div>

            <div class="rail-hp-bar" aria-label="生命值 ${p.hp}/${p.maxHp}">
              <div class="rail-hp-fill" style="width:${hpPct}%;"></div>
            </div>

            <div class="rail-metrics-row">
              <span class="rail-metric crimson">${SVG_ICONS.heart} <strong>${p.hp}</strong>/${p.maxHp}</span>
              <span class="rail-metric gold">${SVG_ICONS.bolt} <strong>${apShown}</strong></span>
              <span class="rail-metric">${SVG_ICONS.clue} <strong>${p.clues}</strong></span>
              <span class="rail-metric">${SVG_ICONS.cards} ${p.hand.length}/${GameEngine.getHandLimit(p)}</span>
            </div>
          </article>
        `;
      })
      .join('');

    // 階段進度簡短文字（放在第 9 張版圖卡下方）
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
      stageShortProgress = `祭壇 4D6 阻止典禮`;
    }

    // 中央版圖：8 張動態地點卡 + 第 9 張左上角階段任務卡
    const activeFb = rollFeedback && rollFeedback.until > Date.now() ? rollFeedback : null;
    const mapNodesHtml = LOCATION_ORDER.map((locId, idx) => {
      const def = LOCATION_DEFS[locId];
      const locState = state.locations[locId];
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

      return `
        <div class="location-node" data-loc-node="${locId}" style="grid-column:${def.col};grid-row:${def.row};">
          <div
            class="card-frame living-card location-card-wrap ${isCurrent ? 'is-current' : ''} ${moveCheck.ok ? 'is-reachable' : ''} ${isCaptainBlocked ? 'is-forbidden' : ''} ${locFxCls}"
            style="--anim-delay:${delaySec}s;"
            data-loc-click="${locId}"
            data-zoom-src="${esc(def.image)}"
            data-zoom-title="${def.number}. ${esc(def.name)}"
            title="${moveCheck.ok ? `點擊移動至【${def.name}】（消耗 ${moveCheck.cost} AP）；點 🔍 或右鍵放大` : `【${def.name}】點擊或右鍵放大檢視`}"
          >
            ${cardImgHtml(def.image, def.name)}
            <button type="button" class="loc-zoom-btn" data-loc-zoom="${locId}" title="放大檢視地點卡">🔍</button>
            <div class="loc-badge-top">
              ${
                locId !== 'altar'
                  ? `<span class="mini-pill clues">線索 ${locState.clues}</span>`
                  : `<span class="mini-pill clues">終局祭壇</span>`
              }
              ${locState.droppedClues > 0 ? `<span class="mini-pill dropped">掉落 +${locState.droppedClues}</span>` : ''}
              ${moveCheck.ok ? `<span class="mini-pill move-tag">${moveCheck.cost === 0 ? '免費移動' : `移動 ${moveCheck.cost}AP`}</span>` : ''}
              ${isCaptainBlocked ? `<span class="mini-pill forbid-tag">隊長禁入</span>` : ''}
            </div>
          </div>
        </div>
      `;
    }).join('');

    // 棋子指示物層（存活且未逃離玩家）
    const pawnsHtml = state.players
      .filter((p) => !p.dead && !p.escaped)
      .map(
        (p) => `
        <div
          class="board-pawn ${p.id === active.id ? 'is-active' : ''}"
          data-pawn-id="${p.id}"
          data-pawn-loc="${p.location}"
          style="--pawn-color:${p.color};"
        >
          <span class="pawn-gem"></span>
          <span>${p.isCaptain ? '👑' : ''}${p.isAI ? '🤖' : ''}${esc(p.name)}</span>
        </div>
      `
      )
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

    const displayDice = state.activeRoll
      ? state.activeRoll.dice
      : state.lastRollSummary && state.lastRollSummary.dice.length === diceCountHere
      ? state.lastRollSummary.dice
      : Array.from({ length: diceCountHere }, (_, i) => ((i * 2 + 1) % 6) + 1);

    const trayDiceHtml = displayDice
      .map((v, idx) => `<div class="tray-die" data-tray-die="${idx}">${v}</div>`)
      .join('');

    const lastRollBadgeHtml = state.lastRollSummary
      ? `<div class="tray-result-tag ${state.lastRollSummary.pass ? 'pass' : 'fail'}">
          上次：${esc(state.lastRollSummary.playerName)} [${state.lastRollSummary.dice.join(',')}]${
            state.lastRollSummary.sumBonus ? ` ${state.lastRollSummary.sumBonus > 0 ? '+' : ''}${state.lastRollSummary.sumBonus}` : ''
          } = ${state.lastRollSummary.totalSum} ${state.lastRollSummary.jackpot ? '✨王炸' : state.lastRollSummary.pass ? '✅成功' : '❌失敗'}
        </div>`
      : `<div class="tray-result-tag">準備就緒（${diceCountHere}D6）</div>`;

    // 精簡事件／行動記錄（僅呈現最新 26 則關鍵短句，不讓文字牆擠爆右側）
    const logsHtml = state.logs
      .slice(0, 26)
      .map(
        (l) => `
        <div class="log-item ${l.tone}">
          <span class="log-round">R${l.round}</span> ${esc(l.text)}
        </div>
      `
      )
      .join('');

    // 下方目前玩家專屬板塊（Player Board）
    const handLimit = GameEngine.getHandLimit(active);
    const hasMultipleHumans = GameEngine.getHumanActiveCount() > 1;
    const hpPipsHtml = Array.from({ length: active.maxHp }, (_, i) => `<span class="hp-pip ${i < active.hp ? 'filled' : ''}"></span>`).join('');
    const apPipsCount = Math.max(2, active.ap);
    const apPipsHtml = Array.from({ length: apPipsCount }, (_, i) => `<span class="ap-pip ${i < active.ap ? 'filled' : ''}"></span>`).join('');

    const activeStatusTags = [];
    if (active.weaknessShield) activeStatusTags.push('<span class="status-tag">🛡️ 破除幻覺護盾</span>');
    if (active.freeMoveThisTurn) activeStatusTags.push('<span class="status-tag">🏃 本回免費移動</span>');
    if (active.ignoreRestrictionCharges > 0) activeStatusTags.push(`<span class="status-tag">🗝️ 無視限制×${active.ignoreRestrictionCharges}</span>`);
    if (active.visionDistorted) activeStatusTags.push('<span class="status-tag bad">👁️ 視線扭曲+2</span>');
    if (active.apPenaltyNext > 0) activeStatusTags.push(`<span class="status-tag bad">🌀 下回-${active.apPenaltyNext}AP</span>`);

    // 身分辨認卡槽（預設蓋牌：牌背朝上，提供按住窺視與點擊開視窗）
    const activeRoleDef = active.roleId ? ROLE_DEFS[active.roleId] : null;
    const canHoldPeek = !isAiTurn && Boolean(activeRoleDef);
    const idCardDefaultSrc = active.isCaptain ? CARD_IMAGES.role_captain : CARD_IMAGES.cardBack;
    const idCardDefaultAlt = active.isCaptain ? '隊長角色卡' : '身分辨認卡（牌背）';

    let handHtml = '';
    if (isAiTurn) {
      handHtml = `
        <div style="display:flex;flex-direction:column;gap:8px;width:100%;">
          <div class="ai-turn-bar" style="justify-content:space-between;flex-wrap:wrap;">
            <div style="display:flex;align-items:center;gap:9px;">
              <span class="ai-pulse-dot"></span>
              <span>🤖 智能 AI 調查員「<strong>${esc(active.name)}</strong>」正在緩慢演出行動（每步約 1.2 秒）…</span>
            </div>
            <button type="button" class="btn-gold btn-sm" id="btn-ai-fast-forward-bar">
              ⏩ 略過此 AI 動畫 / 快轉本回合
            </button>
          </div>
          <div style="display:flex;gap:8px;flex-wrap:wrap;">
            ${active.hand
              .map(
                () => `
              <div class="card-frame" style="width:74px;" title="AI 手牌（牌背）">
                ${cardImgHtml(CARD_IMAGES.cardBack, 'AI 手牌背面')}
              </div>
            `
              )
              .join('')}
          </div>
        </div>
      `;
    } else if (state.handHidden) {
      handHtml = `
        <div class="hand-empty-note" style="display:flex;align-items:center;gap:12px;">
          <div class="card-frame" style="width:66px;">
            ${cardImgHtml(CARD_IMAGES.cardBack, '隱藏手牌')}
          </div>
          <div>
            <div style="color:var(--parchment);margin-bottom:6px;">手牌已遮蔽（防同螢幕偷看模式）</div>
            <button type="button" class="btn-gold btn-sm" id="btn-unhide-hand">顯示「${esc(active.name)}」的手牌（${active.hand.length} 張）</button>
          </div>
        </div>
      `;
    } else if (active.hand.length === 0) {
      handHtml = `<div class="hand-empty-note">目前沒有手牌。</div>`;
    } else {
      handHtml = active.hand
        .map((c) => {
          const def = CARD_DEFS[c.cardId];
          const canPlayNow = !isBlocked && def.timing === 'action' && active.cardsPlayedThisTurn < 3;
          const playLabel = def.timing === 'roll' ? '擲骰時用' : '打出';
          return `
            <div class="hand-card-slot ${canPlayNow ? 'is-playable' : ''}">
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
    const cluePct = Math.max(0, Math.min(100, Math.round((teamClues / Math.max(1, clueTarget)) * 100)));
    const clueMeterLabel =
      state.stage === 1
        ? state.stage1Submitted
          ? '階段一線索已上繳（前往聖堂樓閣）'
          : `團隊線索 ${teamClues} / ${needStageClues}`
        : state.stage === 2
        ? `團隊線索 ${teamClues} / ${needStageClues}`
        : `團隊線索 ${teamClues}（祭壇檢定需 2 索）`;

    const tabletopBgStyle = UI_ASSET_IMAGES?.tabletopBg
      ? `style="background-image:url('${esc(UI_ASSET_IMAGES.tabletopBg)}');"`
      : '';
    const diceTrayBgStyle = UI_ASSET_IMAGES?.diceTrayBg
      ? `style="background-image:url('${esc(UI_ASSET_IMAGES.diceTrayBg)}');background-size:cover;background-position:center;"`
      : '';
    const activeRoleLabel = active.isCaptain
      ? '👑 調查隊長（同地承傷／治療）'
      : active.isAI
      ? '🤖 AI 調查員'
      : '🕵️ 調查員';
    const checkTypeTitle = isAtAltar ? '4D6 終局祭壇檢定' : '3D6 搜證檢定';

    appEl.innerHTML = `
      <div class="app-shell steam-tabletop" ${tabletopBgStyle}>
        <!-- 哥德石板氛圍、四邊暗角暈影與角落微光提燈 -->
        <div class="tabletop-atmosphere" aria-hidden="true">
          <div class="tabletop-stone-grain"></div>
          <div class="tabletop-lantern-corner tl"></div>
          <div class="tabletop-lantern-corner br"></div>
          <div class="tabletop-vignette"></div>
        </div>

        <!-- 區域一（頂部左側）：目前階段名稱＋團隊線索進度條＋公用工具列 -->
        <header class="topbar steam-topbar">
          <div class="topbar-stage-group">
            <div class="topbar-brand">
              <span class="brand-emblem" aria-hidden="true">✦</span>
              <h1>1951：被詛咒的麵包</h1>
            </div>

            <div class="topbar-stage-pill" data-zoom-src="${esc(stageDef.image)}" data-zoom-title="${esc(stageDef.name)}" title="點擊放大檢視階段任務卡">
              <span class="stage-num-tag">階段 ${state.stage}/3</span>
              <span class="stage-name-text">${esc(stageDef.name)}</span>
            </div>

            <div class="team-clue-meter" title="${esc(clueMeterLabel)}">
              <div class="team-clue-meter-top">
                <span class="team-clue-label">${SVG_ICONS.clue} ${esc(clueMeterLabel)}</span>
                ${
                  stageClueReq
                    ? `<button type="button" class="btn-gold btn-xs" id="btn-topbar-clue-submit">📜 上繳線索</button>`
                    : ''
                }
              </div>
              <div class="clue-progress-track">
                <div class="clue-progress-fill ${state.stage === 1 && state.stage1Submitted ? 'is-complete' : ''}" style="width:${state.stage === 1 && state.stage1Submitted ? 100 : cluePct}%;"></div>
              </div>
            </div>

            <div class="stat-chip">第 <strong>${state.round}</strong> 輪</div>
            ${state.lockdownRoundsLeft > 0 ? `<div class="stat-chip danger">⛓️ 封鎖戒嚴（進祭壇 +1 AP）</div>` : ''}
          </div>

          <div class="topbar-actions">
            <button type="button" class="btn-ghost btn-sm" id="btn-toggle-mute" title="切換遊戲音效開關">
              ${isMuted ? '🔇 靜音' : '🔊 音效'}
            </button>
            <button type="button" class="btn-ghost btn-sm" id="btn-open-rules">規則速查</button>
            <button type="button" class="btn-ghost btn-sm" id="btn-restart-game">重開新局</button>
          </div>
        </header>

        <!-- 主體三欄空間：左側垂直玩家狀態列｜中央地點版圖｜右側牌桌工具區 -->
        <div class="tabletop-arena steam-arena">
          <!-- 區域一（左側）：垂直排列各玩家狀態卡 -->
          <aside class="left-roster-rail" aria-label="調查小隊狀態">
            <div class="rail-header">
              <span>${SVG_ICONS.roles} 調查小隊</span>
              <span class="rail-count">${state.players.length} 人</span>
            </div>
            <div class="rail-players-stack">${leftRailPlayersHtml}</div>
          </aside>

          <!-- 區域二（中央）：主版圖區（8 張地點卡＋階段任務卡＋相連方向箭頭＋玩家棋子） -->
          <section class="board-center-panel">
            <div class="board-header-strip">
              <div class="board-header-title">
                <span>🗺️ 河谷小鎮調查版圖</span>
                <span class="board-sub-tip">點擊高亮地點移動・點 🔍 或右鍵放大原圖</span>
              </div>
              <div class="board-header-hint">
                當前位置：<strong>${esc(currLocDef.name)}</strong>（${esc(currLocDef.checkLabel)}）
              </div>
            </div>

            <div class="map-canvas">
              <div class="map-stage" id="map-stage">
                <svg class="map-routes-svg" id="map-routes-svg"></svg>

                <!-- 左上第 9 張版圖卡：當前階段任務卡 -->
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
                  ${
                    stageClueReq
                      ? `<button type="button" class="btn-gold btn-sm" id="btn-open-clue-submit" style="width:100%;max-width:142px;">📜 ${esc(
                          stageClueReq.stage === 1 ? `上繳 ${stageClueReq.needed} 索離院` : `獻上 ${stageClueReq.needed} 索進階段三`
                        )}</button>`
                      : ''
                  }
                </div>

                ${mapNodesHtml}

                <div class="board-tokens-layer" id="board-tokens-layer">
                  ${pawnsHtml}
                </div>
              </div>
            </div>
          </section>

          <!-- 區域三（右側）：上骰盅檢定區／中共同牌庫與棄牌堆／下精簡事件記錄框 -->
          <aside class="table-side-tray">
            <!-- 右上：骰盅／檢定區 -->
            <div class="tray-module dice-module">
              <div class="tray-title">
                <span>${SVG_ICONS.dice} ${checkTypeTitle}</span>
                <span class="tray-meta-chip">${diceCountHere}D6</span>
              </div>
              <div class="dice-tray-well ${activeFb ? `fx-${activeFb.kind}` : ''}" ${diceTrayBgStyle}>
                <div class="tray-loc-cond">
                  <strong>${esc(currLocDef.shortName)}</strong>・${esc(currLocDef.checkLabel)}
                </div>
                <div class="tray-dice-row" id="tray-dice-row">${trayDiceHtml}</div>
                ${lastRollBadgeHtml}
                <div class="tray-actions-col">
                  ${
                    isAtAltar
                      ? `<button type="button" class="btn-gold" id="btn-search-loc" ${canAltarAction ? '' : 'disabled'} title="${esc(altarDisabledReason || '於祭壇擲 4D6 阻止典禮')}">
                          ${SVG_ICONS.altar} 祭壇檢定 4D6（1 AP + 2 索）
                        </button>`
                      : `<button type="button" class="btn-gold" id="btn-search-loc" ${canSearchHere ? '' : 'disabled'} title="${esc(searchDisabledReason || '於目前地點擲 3D6 搜證')}">
                          ${SVG_ICONS.dice} 擲骰搜證 3D6（1 AP）
                        </button>`
                  }
                  ${
                    canPickupDropped
                      ? `<button type="button" class="btn-gold btn-sm" id="btn-pickup-dropped">
                          ${SVG_ICONS.pickup} 拾取掉落線索 +${currLoc.droppedClues}（1 AP）
                        </button>`
                      : ''
                  }
                </div>
              </div>
            </div>

            <!-- 右中：並排共同牌庫（背面上）與棄牌堆（正面上） -->
            <div class="tray-module piles-module">
              <div class="tray-title">
                <span>${SVG_ICONS.cards} 牌庫與棄牌堆</span>
                <span class="tray-meta-chip">抽乾 ${state.deckExhaustCount}/${exhaustLimit}</span>
              </div>
              <div class="piles-row">
                <div class="pile-col">
                  <div class="pile-counter-badge">共同牌庫 <strong>${state.deck.length}</strong></div>
                  ${
                    state.deck.length > 0
                      ? `<div class="deck-stack-wrap">
                          <div class="card-frame" data-zoom-src="${esc(CARD_IMAGES.cardBack)}" data-zoom-title="共同牌庫（剩餘 ${state.deck.length} 張）" style="cursor:zoom-in;">
                            ${cardImgHtml(CARD_IMAGES.cardBack, '共同牌庫牌背')}
                          </div>
                        </div>`
                      : `<div class="empty-pile-well">牌庫已空</div>`
                  }
                  <div class="pile-sub-note">背面朝上</div>
                </div>

                <div class="pile-col">
                  <div class="pile-counter-badge">棄牌堆 <strong>${state.discardPile.length}</strong></div>
                  ${
                    topDiscardDef
                      ? `<div class="deck-stack-wrap">
                          <div class="card-frame" id="discard-top-card" data-zoom-src="${esc(topDiscardDef.image)}" data-zoom-title="棄牌堆頂：${esc(topDiscardDef.name)}" style="cursor:zoom-in;" title="點擊放大檢視棄牌堆最上方卡牌">
                            ${cardImgHtml(topDiscardDef.image, topDiscardDef.name)}
                          </div>
                        </div>`
                      : `<div class="empty-pile-well">尚無棄牌</div>`
                  }
                  ${
                    state.discardPile.length > 1
                      ? `<button type="button" class="btn-ghost btn-sm" id="btn-view-discards" style="padding:2px 7px;font-size:10.5px;">檢視全部 (${state.discardPile.length})</button>`
                      : `<div class="pile-sub-note">正面朝上</div>`
                  }
                </div>
              </div>
            </div>

            <!-- 右下：精簡事件／行動記錄框 -->
            <div class="tray-module log-module">
              <div class="tray-title">
                <span>${SVG_ICONS.scroll} 事件／行動記錄</span>
                <span class="tray-meta-chip">${state.logs.length} 則</span>
              </div>
              <div class="log-list">${logsHtml}</div>
            </div>
          </aside>
        </div>

        ${
          isAiTurn && state.phase === 'playing'
            ? `<div class="ai-skip-float" id="ai-skip-float">
                <span class="ai-pulse-dot"></span>
                <span style="font-size:12.5px;color:var(--parchment);font-weight:600;">🤖 ${esc(active.name)} 行動中</span>
                <button type="button" class="btn-gold btn-sm" id="btn-ai-fast-forward">⏩ 快轉此 AI 回合</button>
              </div>`
            : ''
        }

        <!-- 區域四（下方）：當前玩家板塊（1.詳細狀態｜2.身分辨認卡｜3.核心行動｜4.手牌） -->
        <footer class="player-board steam-bottom-bar ${!isAiTurn && state.phase === 'playing' ? 'my-turn-glow' : ''} ${shouldFlashBoardThisRender ? 'turn-flash' : ''}">
          <!-- 1. 左側：目前玩家詳細狀態（頭像、角色定位、HP、AP、線索、手牌上限） -->
          <section class="pb-vitals-panel">
            <div class="pb-vitals-head">
              ${renderAvatarHtml(active, 'md')}
              <div class="pb-vitals-title">
                <div class="pb-name-row">
                  <span class="active-name">${esc(active.name)}</span>
                  <span class="pb-loc-pill">${SVG_ICONS.pin} ${esc(currLocDef.shortName)}</span>
                </div>
                <div class="pb-role-sub">${esc(activeRoleLabel)}</div>
              </div>
            </div>

            <div class="pb-meters">
              <div class="pb-meter-box">
                <span class="pb-meter-label">${SVG_ICONS.heart} 生命值</span>
                <span class="pb-meter-val crimson">${active.hp}<small>/${active.maxHp}</small></span>
                <div class="hp-pips-row">${hpPipsHtml}</div>
              </div>
              <div class="pb-meter-box">
                <span class="pb-meter-label">${SVG_ICONS.bolt} 行動力</span>
                <span class="pb-meter-val gold">${active.ap}<small> AP</small></span>
                <div class="ap-pips-row">${apPipsHtml}</div>
              </div>
              <div class="pb-meter-box compact">
                <span class="pb-meter-label">${SVG_ICONS.clue} 持有線索</span>
                <span class="pb-meter-val gold">${active.clues}</span>
              </div>
              <div class="pb-meter-box compact">
                <span class="pb-meter-label">${SVG_ICONS.cards} 手牌上限</span>
                <span class="pb-meter-val">${active.hand.length}<small>/${handLimit}</small></span>
              </div>
            </div>

            ${activeStatusTags.length > 0 ? `<div class="status-tags">${activeStatusTags.join('')}</div>` : ''}

            ${
              hasMultipleHumans && !isAiTurn
                ? `<div class="pb-turn-btns">
                    <button type="button" class="btn-ghost btn-sm" id="btn-toggle-hand">
                      ${state.handHidden ? '👁️ 顯示手牌' : '🙈 隱藏手牌'}
                    </button>
                  </div>`
                : ''
            }
          </section>

          <!-- 2. 中間偏左：身分辨認卡（預設牌背＋按住秘密查看） -->
          <section class="pb-identity-panel" aria-label="身分辨認卡">
            <div class="pb-slot-label">身分辨認卡</div>
            <div
              class="card-frame pb-id-card-frame"
              id="pb-id-card-frame"
              data-zoom-src="${esc(idCardDefaultSrc)}"
              data-zoom-title="${esc(idCardDefaultAlt)}"
              title="${active.isCaptain ? '點擊放大隊長角色卡' : '預設牌背覆蓋，請按住下方按鈕秘密查看'}"
            >
              ${cardImgHtml(idCardDefaultSrc, idCardDefaultAlt)}
            </div>
            <div class="pb-id-actions">
              ${
                canHoldPeek && !active.isCaptain
                  ? `<button type="button" class="btn-gold" id="btn-hold-peek-id" title="按住不放立即翻開秘密身分，鬆手自動蓋回">${SVG_ICONS.eye} 按住秘密查看</button>`
                  : ''
              }
              ${
                state.players.some((p) => !p.isAI) && state.players.length > 1
                  ? `<button type="button" class="btn-ghost" id="btn-secret-peek">🎭 身分視窗</button>`
                  : `<span class="pb-id-tag">${active.isCaptain ? '公開隊長' : isAiTurn ? 'AI 秘密身分' : '階段二抽取'}</span>`
              }
            </div>
          </section>

          <!-- 3. 中間：核心行動按鈕（清楚標示 AP 消耗，不可用時灰暗提示） -->
          <section class="pb-actions-panel" aria-label="核心行動">
            <div class="pb-actions-head">
              <span class="pb-actions-title">${SVG_ICONS.bolt} 核心行動</span>
              <span class="pb-play-quota">出牌 <strong>${active.cardsPlayedThisTurn}/3</strong></span>
            </div>

            <button
              type="button"
              class="action-row-btn"
              id="btn-act-move"
              ${canMoveAny ? '' : 'disabled'}
              title="${esc(canMoveAny ? `點擊版圖金框地點前往：${reachableLocs.map((id) => LOCATION_DEFS[id].shortName).join('、')}` : moveDisabledReason)}"
            >
              <span class="act-label">${SVG_ICONS.walk} 移動</span>
              <span class="action-cost-tag">${moveCostLabel}</span>
            </button>

            <button
              type="button"
              class="action-row-btn"
              id="btn-act-search"
              ${canSearchHere ? '' : 'disabled'}
              title="${esc(canSearchHere ? `於【${currLocDef.name}】進行 3D6 搜證（剩餘 ${currLoc.clues} 線索）` : searchDisabledReason)}"
            >
              <span class="act-label">${SVG_ICONS.dice} 搜證擲骰</span>
              <span class="action-cost-tag">1 AP</span>
            </button>

            <button
              type="button"
              class="action-row-btn"
              id="btn-act-pickup"
              ${canPickupDropped ? '' : 'disabled'}
              title="${esc(canPickupDropped ? `拾取掉落於此的 ${currLoc.droppedClues} 個線索` : pickupDisabledReason)}"
            >
              <span class="act-label">${SVG_ICONS.pickup} 拾取線索</span>
              <span class="action-cost-tag">1 AP</span>
            </button>

            ${
              state.stage < 3
                ? `<button
                    type="button"
                    class="action-row-btn"
                    id="btn-act-submit"
                    ${stageClueReq ? '' : 'disabled'}
                    title="${esc(stageClueReq ? stageClueReq.label : stageSubmitDisabledReason)}"
                  >
                    <span class="act-label">${SVG_ICONS.scroll} ${state.stage === 1 ? '上繳線索' : '醫院獻索'}</span>
                    <span class="action-cost-tag">${needStageClues} 索</span>
                  </button>`
                : `<button
                    type="button"
                    class="action-row-btn"
                    id="btn-act-altar"
                    ${canAltarAction ? '' : 'disabled'}
                    title="${esc(canAltarAction ? '於村郊祭壇擲 4D6 阻止奉獻典禮' : altarDisabledReason)}"
                  >
                    <span class="act-label">${SVG_ICONS.altar} 祭壇檢定</span>
                    <span class="action-cost-tag">1AP+2索</span>
                  </button>`
            }

            <button
              type="button"
              class="action-row-btn is-end-turn"
              id="btn-end-turn"
              ${isBlocked ? 'disabled' : ''}
              title="${isBlocked ? '請先完成目前彈窗或等待 AI 結束回合' : '結束本回合並輪到下一位調查員'}"
            >
              <span class="act-label">${SVG_ICONS.next} 結束回合</span>
              <span class="action-cost-tag">0 AP</span>
            </button>
          </section>

          <!-- 4. 右側：目前玩家手牌列（滑鼠移過微微浮起，點擊放大高清原圖） -->
          <section class="pb-hand-zone">
            <div class="pb-hand-header">
              <span class="pb-hand-title">${SVG_ICONS.cards} <strong>${esc(active.name)}</strong> 的手牌</span>
              <span class="pb-hand-sub">出牌 <strong>${active.cardsPlayedThisTurn}/3</strong>（不耗 AP）・點卡面放大</span>
            </div>
            <div class="hand-strip">${handHtml}</div>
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
          active.isAI || isTrayRolling || state.activeRoll || state.pendingModals.length > 0 || state.phase === 'ended'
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

    appEl.querySelectorAll('.stage-board-card, .topbar-stage-pill, #discard-top-card, .deck-stack-wrap .card-frame').forEach((el) => {
      el.addEventListener('click', () => {
        if (el.dataset.zoomSrc) openLightbox(el.dataset.zoomSrc, el.dataset.zoomTitle || '');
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
        holdBtn.innerHTML = `${SVG_ICONS.eye} 按住秘密查看`;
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

    const searchBtn = document.getElementById('btn-search-loc');
    if (searchBtn) {
      searchBtn.addEventListener('click', () => {
        const diceCount = GameEngine.getActivePlayer().location === 'altar' ? 4 : 3;
        triggerDiceTrayRoll(diceCount);
      });
    }

    // 可用行動面板按鈕連動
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
          document.querySelector('.board-center-panel')?.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
        }
      });
    }

    const actSearchBtn = document.getElementById('btn-act-search');
    if (actSearchBtn) {
      actSearchBtn.addEventListener('click', () => triggerDiceTrayRoll(3));
    }

    const actAltarBtn = document.getElementById('btn-act-altar');
    if (actAltarBtn) {
      actAltarBtn.addEventListener('click', () => triggerDiceTrayRoll(4));
    }

    const actPickupBtn = document.getElementById('btn-act-pickup');
    if (actPickupBtn) {
      actPickupBtn.addEventListener('click', () => GameEngine.pickupDroppedClues());
    }

    const actSubmitBtn = document.getElementById('btn-act-submit');
    if (actSubmitBtn) {
      actSubmitBtn.addEventListener('click', () => openClueSubmitModal());
    }

    // AI 快轉本回合按鈕（角落浮動條＋底部列雙入口）
    ['btn-ai-fast-forward', 'btn-ai-fast-forward-bar'].forEach((id) => {
      const el = document.getElementById(id);
      if (el) {
        el.addEventListener('click', () => {
          pushActionToast('⏩ 已略過此 AI 動畫，快速完成本回合行動…', 'gold');
          GameAI.fastForwardCurrentTurn();
        });
      }
    });

    // 右上角靜音開關
    const muteBtn = document.getElementById('btn-toggle-mute');
    if (muteBtn) {
      muteBtn.addEventListener('click', () => {
        const nowMuted = SoundFX.toggleMute();
        muteBtn.textContent = nowMuted ? '🔇 靜音' : '🔊 音效';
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
        uiState.rulesModal = true;
        renderModals();
      });
    }

    const restartBtn = document.getElementById('btn-restart-game');
    if (restartBtn) {
      restartBtn.addEventListener('click', () => {
        if (confirm('確定要放棄目前進度並回到對戰設定面板嗎？')) {
          GameAI.stop();
          stopTrayRollAnim();
          prevPawnCoords = {};
          showDiscardHistoryModal = false;
          uiState.targetPicker = null;
          uiState.clueSubmitModal = false;
          uiState.secretPeek = null;
          uiState.rulesModal = false;
          uiState.rollCardDraft = null;
          currentScreen = 'setup';
          GameEngine.resetState();
        }
      });
    }
  }

  // 計算兩張卡邊框之間的精準箭頭起終點（箭頭清晰停在卡緣外側，不被卡圖遮住）
  function clipSegmentToBoxes(rectA, rectB, pad = 6) {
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
      active.isAI || isTrayRolling || state.activeRoll || state.pendingModals.length > 0 || state.phase === 'ended'
    );

    const defs = `
      <defs>
        <marker id="arrow-muted-end" markerWidth="8" markerHeight="8" refX="6.5" refY="4" orient="auto">
          <path d="M1,1.2 L7,4 L1,6.8 L2.4,4 Z" fill="rgba(216, 204, 184, 0.52)" />
        </marker>
        <marker id="arrow-muted-start" markerWidth="8" markerHeight="8" refX="1.5" refY="4" orient="auto">
          <path d="M7,1.2 L1,4 L7,6.8 L5.6,4 Z" fill="rgba(216, 204, 184, 0.52)" />
        </marker>
        <marker id="arrow-gold-end" markerWidth="9" markerHeight="9" refX="7" refY="4.5" orient="auto">
          <path d="M0.8,1 L8,4.5 L0.8,8 L2.6,4.5 Z" fill="#e8c484" />
        </marker>
        <marker id="arrow-crimson-end" markerWidth="8" markerHeight="8" refX="6.5" refY="4" orient="auto">
          <path d="M1,1.2 L7,4 L1,6.8 L2.4,4 Z" fill="rgba(195, 76, 94, 0.8)" />
        </marker>
      </defs>
    `;

    const drawn = new Set();
    let paths = '';
    for (const locId of LOCATION_ORDER) {
      for (const adj of LOCATION_DEFS[locId].connections) {
        const key = [locId, adj].sort().join('--');
        if (drawn.has(key)) continue;
        drawn.add(key);

        let fromId = locId;
        let toId = adj;
        let cls = 'route-arrow-base';
        let markers = 'marker-start="url(#arrow-muted-start)" marker-end="url(#arrow-muted-end)"';

        if (!isBlocked && active.location === locId) {
          if (GameEngine.canMoveTo(active, adj).ok) {
            fromId = locId;
            toId = adj;
            cls = 'route-arrow-reachable';
            markers = 'marker-end="url(#arrow-gold-end)"';
          } else if (adj === 'attic' && active.isCaptain && state.players.length > 1) {
            fromId = locId;
            toId = adj;
            cls = 'route-arrow-forbidden';
            markers = 'marker-end="url(#arrow-crimson-end)"';
          }
        } else if (!isBlocked && active.location === adj) {
          if (GameEngine.canMoveTo(active, locId).ok) {
            fromId = adj;
            toId = locId;
            cls = 'route-arrow-reachable';
            markers = 'marker-end="url(#arrow-gold-end)"';
          } else if (locId === 'attic' && active.isCaptain && state.players.length > 1) {
            fromId = adj;
            toId = locId;
            cls = 'route-arrow-forbidden';
            markers = 'marker-end="url(#arrow-crimson-end)"';
          }
        }

        const seg = boxes[fromId] && boxes[toId] ? clipSegmentToBoxes(boxes[fromId], boxes[toId], 5) : null;
        if (!seg) continue;

        paths += `<line class="${cls}" x1="${seg.x1.toFixed(1)}" y1="${seg.y1.toFixed(1)}" x2="${seg.x2.toFixed(1)}" y2="${seg.y2.toFixed(1)}" ${markers} />`;
      }
    }

    svgEl.innerHTML = defs + paths;
  }

  // 平滑定位並滑行玩家棋子指示物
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
      const baseBottom = r.bottom - stageRect.top + 4;

      group.forEach((p, idx) => {
        const pawnEl = layerEl.querySelector(`[data-pawn-id="${p.id}"]`);
        if (!pawnEl) return;

        // 同地多人時上下兩排或水平微展開，清晰不互擋
        const colOffset =
          group.length === 1
            ? 0
            : group.length === 2
            ? (idx === 0 ? -32 : 32)
            : (idx % 2 === 0 ? -34 : 34);
        const rowOffset = group.length > 2 && idx >= 2 ? 22 : 0;

        const targetX = baseCx + colOffset;
        const targetY = baseBottom + rowOffset;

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
    const living = GameEngine.getLivingActivePlayers();
    const contrib = {};
    let rem = req.needed;
    for (const p of living) {
      const take = Math.min(p.clues, rem);
      contrib[p.id] = take;
      rem -= take;
    }
    uiState.clueContributions = contrib;
    uiState.clueSubmitModal = true;
    renderModals();
  }

  // ================================
  // 彈窗渲染（大幅減少 AI 強制大彈窗干擾，保留劇情卡／弱點卡／真人決策儀式感）
  // ================================
  function renderModals() {
    const state = GameEngine.getState();
    if (!state) {
      modalRoot.innerHTML = '';
      aiSupportRoot.innerHTML = '';
      return;
    }

    if (state.phase === 'ended') {
      aiSupportRoot.innerHTML = '';
      renderEndingModal(state);
      return;
    }

    if (state.pendingModals.length > 0) {
      aiSupportRoot.innerHTML = '';
      const m = state.pendingModals[0];
      if (m.type === 'turn_handoff') return renderTurnHandoffModal(state, m);
      if (m.type === 'stage') return renderStageModal(state, m);
      if (m.type === 'weakness') return renderWeaknessModal(state, m);
      if (m.type === 'ergot_discard') return renderErgotDiscardModal(state, m);
      if (m.type === 'inn_peek') return renderInnPeekModal(state, m);
      if (m.type === 'townhall_heal') return renderTownhallHealModal(state, m);
      if (m.type === 'belltower_choice') return renderBelltowerChoiceModal(state, m);
      if (m.type === 'discard_excess') return renderDiscardExcessModal(state, m);
    }

    if (state.activeRoll) {
      const roller = GameEngine.getPlayer(state.activeRoll.playerId);
      if (roller && roller.isAI) {
        // AI 擲骰絕不彈出全螢幕大視窗遮擋版圖！
        modalRoot.innerHTML = '';
        if (GameAI.hasHumanSupportForActiveRoll(state)) {
          renderAiSupportFloat(state);
        } else {
          renderAiRollCompactRibbon(state);
        }
        return;
      }
      aiSupportRoot.innerHTML = '';
      renderRollModal(state);
      return;
    }

    aiSupportRoot.innerHTML = '';
    if (uiState.targetPicker) return renderTargetPickerModal(state);
    if (uiState.clueSubmitModal) return renderClueSubmitModal(state);
    if (uiState.secretPeek) return renderSecretPeekModal(state);
    if (showDiscardHistoryModal) return renderDiscardHistoryModal(state);
    if (uiState.rulesModal) return renderRulesModal(state);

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
          <span class="ai-roll-sum">${ev.totalSum} ${ev.pass ? '✅ 過關' : '❌ 未達'}</span>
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
            <strong>${ev.totalSum}</strong>
            <span>${ev.pass ? '✅ 達標' : '❌ 未達'}</span>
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

  function renderStageModal(state, m) {
    const def = STAGE_DEFS[m.stage];
    const soundKey = `stage-${m.stage}-${state.round}`;
    if (lastPlayedModalSoundKey !== soundKey) {
      lastPlayedModalSoundKey = soundKey;
      SoundFX.playStageTransition();
    }

    const stageHeadline = m.stage === 1 ? '✦ 調查啟程・階段一開啟' : m.stage === 2 ? '✦ 迷霧加深・階段二開啟' : '✦ 終局迫近・階段三開啟';
    let conciseCallout = def.shortObjective(state.players.length);
    if (m.stage === 2 && state.players.length > 1) {
      conciseCallout = `除隊長外所有玩家已秘密抽取【身分辨認卡】！全隊須累積 ${state.players.length * 2} 個線索並前往【聖心市立醫院】獻上以推進階段三。`;
    } else if (m.stage === 3) {
      conciseCallout = '前往【村郊祭壇】，花費 1 AP 並消耗 2 線索擲 4D6（至少 3 粒數字相同）阻止典禮以達成結局 1！';
    }

    modalRoot.innerHTML = `
      <div class="modal-backdrop ritual-backdrop gold-ritual">
        <div class="modal-box story-reveal-modal ritual-modal-enter">
          <div class="ritual-banner gold">${stageHeadline}</div>
          <div class="modal-header" style="width:100%;">
            <h2 class="modal-title">${SVG_ICONS.scroll} ${esc(def.name)}</h2>
            <span class="stat-chip">階段 ${m.stage} / 3</span>
          </div>
          <div class="card-frame story-reveal-card" data-zoom-src="${esc(def.image)}" data-zoom-title="${esc(def.name)}" id="stage-modal-img" title="點擊全螢幕放大閱讀">
            ${cardImgHtml(def.image, def.name)}
          </div>
          <div class="story-reveal-objective">
            <strong style="color:var(--gold-bright);">【新階段目標】</strong>${esc(conciseCallout)}
          </div>
          <div class="modal-footer" style="width:100%;justify-content:center;">
            <button type="button" class="btn-gold" id="btn-dismiss-stage" style="padding:10px 36px;font-size:15px;">
              確認並繼續
            </button>
          </div>
        </div>
      </div>
    `;
    document.getElementById('stage-modal-img').addEventListener('click', () => openLightbox(def.image, def.name));
    document.getElementById('btn-dismiss-stage').addEventListener('click', () => {
      SoundFX.playSoftClick();
      GameEngine.dismissStageModal();
    });
  }

  function renderWeaknessModal(state, m) {
    const def = CARD_DEFS[m.card.cardId];
    const drawer = GameEngine.getPlayer(m.drawerId);
    const shielded = drawer && drawer.weaknessShield && ['weak_burn', 'weak_vision', 'weak_lockdown'].includes(m.card.cardId);
    const soundKey = `weak-${m.card.uid}`;
    if (lastPlayedModalSoundKey !== soundKey) {
      lastPlayedModalSoundKey = soundKey;
      SoundFX.playWeaknessSting();
    }

    modalRoot.innerHTML = `
      <div class="modal-backdrop ritual-backdrop crimson-ritual">
        <div class="modal-box weakness-modal ritual-modal-enter">
          <div class="ritual-banner crimson">⚠️ 弱點觸發 • CURSED WEAKNESS</div>
          <div class="modal-header">
            <h2 class="modal-title crimson">${esc(def.name)}</h2>
            <span class="stat-chip danger">${drawer.isAI ? '🤖 ' : ''}${esc(drawer.name)} 抽到</span>
          </div>
          <div class="modal-card-showcase" style="grid-template-columns:210px 1fr;">
            <div class="card-frame weakness-card-glow" data-zoom-src="${esc(def.image)}" data-zoom-title="${esc(def.name)}" id="weak-modal-img">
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
            <button type="button" class="btn-crimson" id="btn-confirm-weakness" style="padding:10px 24px;font-size:14px;">確認並結算弱點效果</button>
          </div>
        </div>
      </div>
    `;
    document.getElementById('weak-modal-img').addEventListener('click', () => openLightbox(def.image, def.name));
    document.getElementById('btn-confirm-weakness').addEventListener('click', () => {
      SoundFX.playSoftClick();
      GameEngine.confirmWeaknessModal();
    });
  }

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
              <div style="font-size:15px;font-weight:700;color:${ev.pass ? '#bfe3ca' : '#f2b7be'};">
                目前總和：${ev.totalSum}${roll.sumBonus !== 0 ? `（骰面 ${ev.rawSum} ${roll.sumBonus > 0 ? '+' : ''}${roll.sumBonus}）` : ''} —
                ${ev.pass ? '✅ 達成檢定條件！' : '❌ 未達檢定條件'}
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
                    ${ev.pass ? '確認最終結果（成功結算）' : '確認最終結果（失敗結算）'}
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
        GameEngine.resolveActiveRoll();
      });
    }

    const aiContinueBtn = document.getElementById('btn-ai-continue-roll');
    if (aiContinueBtn) {
      aiContinueBtn.addEventListener('click', () => {
        uiState.rollCardDraft = null;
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

    const living = GameEngine.getLivingActivePlayers();
    const currentSum = Object.values(uiState.clueContributions).reduce((a, b) => a + (Number(b) || 0), 0);

    modalRoot.innerHTML = `
      <div class="modal-backdrop">
        <div class="modal-box" style="max-width:480px;">
          <div class="modal-header">
            <h2 class="modal-title">📜 ${esc(req.label)}</h2>
          </div>
          <p style="margin:0;color:var(--parchment-dim);font-size:13px;">
            請分配各玩家上繳的線索數（合計須剛好為 <strong>${req.needed}</strong> 個）：
          </p>
          <div style="display:flex;flex-direction:column;gap:8px;">
            ${living
              .map((p) => {
                const val = uiState.clueContributions[p.id] || 0;
                return `
                  <div class="clue-contrib-row">
                    <span>${p.isCaptain ? '👑 ' : ''}${p.isAI ? '🤖 ' : ''}${esc(p.name)}（持有 ${p.clues}）</span>
                    <div class="clue-stepper">
                      <button type="button" class="btn-sm" data-clue-step="${p.id}" data-delta="-1" ${val <= 0 ? 'disabled' : ''}>-</button>
                      <strong style="min-width:22px;text-align:center;">${val}</strong>
                      <button type="button" class="btn-sm" data-clue-step="${p.id}" data-delta="1" ${val >= p.clues ? 'disabled' : ''}>+</button>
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
            <button type="button" class="btn-gold" id="btn-confirm-clue" ${currentSum === req.needed ? '' : 'disabled'}>確認上繳線索</button>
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
      renderModals();
    });

    document.getElementById('btn-confirm-clue').addEventListener('click', () => {
      const ok = GameEngine.submitStageClues(uiState.clueContributions);
      if (ok) uiState.clueSubmitModal = false;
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

  function renderRulesModal(state) {
    modalRoot.innerHTML = `
      <div class="modal-backdrop">
        <div class="modal-box" style="max-width:680px;">
          <div class="modal-header">
            <h2 class="modal-title">📖 調查規則速查</h2>
          </div>
          <div style="display:flex;flex-direction:column;gap:10px;font-size:13px;color:var(--parchment-dim);line-height:1.68;">
            <div><strong style="color:var(--gold-bright);">1. 隊長規則：</strong>初始 8 HP（其餘 6 HP）。與隊長同地點時，所有傷害皆由隊長承受，且僅隊長能接受治療。多人局隊長禁入【聖堂樓閣】。隊長死亡不直接導致結局 1 失敗。</div>
            <div><strong style="color:var(--gold-bright);">2. 手牌上限與出牌：</strong>滿血上限 3 張，每損 1 HP 上限 +1。打出手牌不耗 AP，但每回合主動出牌上限 3 張。幫助卡可指定全場任意玩家，其餘限對自己使用。</div>
            <div><strong style="color:var(--gold-bright);">3. 弱點卡強制規則：</strong>抽到立即亮出並生效，不佔手牌上限與出牌額度，不可棄掉規避，結算後進棄牌堆。</div>
            <div><strong style="color:var(--gold-bright);">4. 王炸規則：</strong>原始擲骰或經調整／幫助卡湊出 6-6-6 時，直接獲得 1 線索並抽 1 牌。</div>
            <div><strong style="color:var(--gold-bright);">5. 死亡掉落與結局 2：</strong>玩家陣亡時線索掉落在當地，其他人可花 1 AP 拾取。1～2 人局牌庫第 1 次抽乾、3～4 人局第 2 次抽乾，或全員陣亡／全場無線索可推進時，立即觸發結局 2。</div>
            <div><strong style="color:var(--gold-bright);">6. 偏執的記錄者逃離：</strong>本局第 3 階段於【村郊祭壇】自持至少 ${GameEngine.getChroniclerClueThreshold()} 線索時，可在「秘密查看身分」視窗內點擊逃離按鈕（耗 1 AP），避免提前洩漏身分。</div>
          </div>
          <div class="modal-footer">
            <button type="button" class="btn-gold" id="btn-close-rules">關閉</button>
          </div>
        </div>
      </div>
    `;
    document.getElementById('btn-close-rules').addEventListener('click', () => {
      uiState.rulesModal = false;
      renderModals();
    });
  }

  function renderEndingModal(state) {
    const endDef = ENDING_DEFS[state.ending];
    const soundKey = `ending-${state.ending}-${state.round}`;
    if (lastPlayedModalSoundKey !== soundKey) {
      lastPlayedModalSoundKey = soundKey;
      SoundFX.playStageTransition();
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

                                ${
                                  o.canToggleCultistIndirect
                                    ? `<label style="font-size:11.5px;color:var(--gold-bright);display:flex;align-items:center;gap:6px;cursor:pointer;">
                                        <input type="checkbox" data-cultist-override="${o.player.id}" ${state.cultistKillOverrides[o.player.id] ? 'checked' : ''} />
                                        桌遊判定：認定為狂信徒間接害死
                                      </label>`
                                    : ''
                                }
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

    modalRoot.querySelectorAll('[data-cultist-override]').forEach((chk) => {
      chk.addEventListener('change', () => GameEngine.toggleCultistKillOverride(chk.dataset.cultistOverride));
    });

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

  GameEngine.onEvent((evt) => {
    if (!evt) return;
    if (evt.type === 'action_toast') {
      pushActionToast(evt.text, evt.tone);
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

  GameEngine.subscribe(renderGame);
  preloadAllCardImages();
  renderTitle();

  return { openLightbox, closeLightbox };
})();
