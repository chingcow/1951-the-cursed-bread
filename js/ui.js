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
    lightbox: null,
    targetPicker: null,
    clueSubmitModal: false,
    clueContributions: {},
    secretPeek: null,
    rulesModal: false,
    rollCardDraft: null,
  };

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
    return `<img class="card-img" src="${esc(src)}" data-orig-src="${esc(src)}" alt="${esc(alt)}" loading="eager" onerror="window.__onCardImgError(this)" />`;
  }

  function openLightbox(src, title = '') {
    uiState.lightbox = { src, title };
    renderLightbox();
  }

  function closeLightbox() {
    uiState.lightbox = null;
    renderLightbox();
  }

  document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape') {
      if (uiState.lightbox) {
        closeLightbox();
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

    // 緩慢飄動的冷霧團
    const fogs = Array.from({ length: 12 }, (_, i) => ({
      x: Math.random() * (w || 1280),
      y: (0.52 + Math.random() * 0.45) * (h || 720),
      rx: 180 + Math.random() * 240,
      ry: 55 + Math.random() * 85,
      vx: (i % 2 === 0 ? 1 : -1) * (0.12 + Math.random() * 0.22),
      alpha: 0.045 + Math.random() * 0.065,
      phase: Math.random() * Math.PI * 2,
    }));

    // 細小灰燼／麥角塵埃粒子
    const motes = Array.from({ length: 78 }, () => ({
      x: Math.random() * (w || 1280),
      y: Math.random() * (h || 720),
      r: 0.8 + Math.random() * 2.1,
      vx: 0.16 + Math.random() * 0.42,
      vy: -0.18 - Math.random() * 0.34,
      alpha: 0.18 + Math.random() * 0.52,
      warm: Math.random() < 0.36,
      wobble: Math.random() * Math.PI * 2,
      wobbleSpeed: 0.008 + Math.random() * 0.02,
    }));

    // 對齊背景街燈與破敗店舖微弱窗光的位置（相對比例）
    const lanterns = [
      { rx: 0.185, ry: 0.425, rad: 95, base: 0.26, speed: 0.0042, offset: 0.4 },
      { rx: 0.845, ry: 0.315, rad: 100, base: 0.28, speed: 0.0051, offset: 2.1 },
      { rx: 0.305, ry: 0.675, rad: 64, base: 0.16, speed: 0.0063, offset: 4.0 },
      { rx: 0.745, ry: 0.665, rad: 68, base: 0.17, speed: 0.0048, offset: 1.2 },
    ];

    const renderFrame = (t) => {
      ctx.clearRect(0, 0, w, h);

      // 1. 昏黃閃爍燈籠／老店窗光
      for (const l of lanterns) {
        const flicker =
          Math.sin(t * l.speed + l.offset) * 0.18 +
          Math.sin(t * l.speed * 2.7 + l.offset * 1.9) * 0.11 +
          Math.cos(t * l.speed * 4.3) * 0.05;
        const a = Math.max(0.05, l.base + flicker * l.base);
        const cx = l.rx * w;
        const cy = l.ry * h;
        const g = ctx.createRadialGradient(cx, cy, 4, cx, cy, l.rad * (0.94 + flicker * 0.12));
        g.addColorStop(0, `rgba(232, 185, 112, ${a.toFixed(3)})`);
        g.addColorStop(0.45, `rgba(197, 155, 95, ${(a * 0.42).toFixed(3)})`);
        g.addColorStop(1, 'rgba(197, 155, 95, 0)');
        ctx.fillStyle = g;
        ctx.beginPath();
        ctx.arc(cx, cy, l.rad, 0, Math.PI * 2);
        ctx.fill();
      }

      // 2. 緩慢飄動的冷灰霧氣
      for (const f of fogs) {
        f.x += f.vx;
        if (f.x - f.rx > w + 60) f.x = -f.rx - 40;
        if (f.x + f.rx < -60) f.x = w + f.rx + 40;
        const breath = 0.85 + 0.15 * Math.sin(t * 0.0005 + f.phase);
        const g = ctx.createRadialGradient(f.x, f.y, 10, f.x, f.y, f.rx);
        g.addColorStop(0, `rgba(182, 194, 204, ${(f.alpha * breath).toFixed(3)})`);
        g.addColorStop(0.6, `rgba(140, 154, 166, ${(f.alpha * 0.4 * breath).toFixed(3)})`);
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

      // 3. 隨風飄散的細小灰燼與麥角塵埃
      for (const m of motes) {
        m.wobble += m.wobbleSpeed;
        m.x += m.vx + Math.sin(m.wobble) * 0.25;
        m.y += m.vy;
        if (m.x > w + 12) m.x = -12;
        if (m.y < -12) {
          m.y = h + 12;
          m.x = Math.random() * w;
        }
        const twinkle = 0.65 + 0.35 * Math.sin(t * 0.002 + m.wobble * 2);
        ctx.fillStyle = m.warm
          ? `rgba(218, 184, 126, ${(m.alpha * twinkle).toFixed(3)})`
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
    GameAI.stop();
    modalRoot.innerHTML = '';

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
        </div>
      </main>
    `;

    startTitleFx();

    document.getElementById('btn-enter-setup').addEventListener('click', () => {
      const screenEl = document.getElementById('title-screen');
      if (screenEl) screenEl.classList.add('screen-leave');
      setTimeout(() => {
        stopTitleFx();
        renderSetup();
      }, 390);
    });
  }

  // ================================
  // 第二頁：對戰與角色設定面板（Setup Screen）
  // ================================
  function renderSetup() {
    currentScreen = 'setup';
    stopTitleFx();
    GameAI.stop();
    modalRoot.innerHTML = '';

    const n = setupState.playerCount;
    if (setupState.captainIndex >= n) setupState.captainIndex = 0;
    if (n === 1) {
      setupState.isAI[0] = false;
      setupState.captainIndex = 0;
    }

    const previewCards = [
      { src: CARD_IMAGES.stage_1, title: STAGE_DEFS[1].name },
      { src: LOCATION_IMAGES.hospital, title: LOCATION_DEFS.hospital.name },
      { src: CARD_IMAGES.role_captain, title: ROLE_DEFS.role_captain.name },
      { src: CARD_IMAGES.cardBack, title: '牌背' },
    ];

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
        ? `1 位真人（隊長：${capName}），不使用 12 張幫助卡牌（共同牌庫 37 張），不抽身分辨認卡，牌庫第 1 次抽乾觸發結局 2。`
        : `${humanCount} 位真人 ＋ ${aiCount} 位智能 AI｜隊長：${capName}（8 HP，禁入聖堂樓閣）。使用完整 49 張共同牌庫，階段二秘密抽取身分辨認卡，牌庫第 ${
            n <= 2 ? '1' : '2'
          } 次抽乾觸發結局 2。`;

    appEl.innerHTML = `
      <main class="setup-screen screen-enter" id="setup-screen">
        <div class="setup-shell">
          <section class="setup-hero">
            <div class="setup-kicker">1951 • Pont-Saint-Esprit • Investigation Briefing</div>
            <h1 class="setup-title">1951：被詛咒的麵包</h1>
            <p class="setup-subtitle">
              請在右側配置本次調查隊的人數、真人與智能 AI 席次，以及唯一 1 名負責扛下同地傷害與治療的【隊長】。
              確認配置無誤後，點亮提燈踏入【聖心市立醫院】展開搜證。
            </p>
            <div class="setup-fan" aria-label="實卡預覽">
              ${previewCards
                .map(
                  (c) => `
                <div class="card-frame" data-zoom-src="${esc(c.src)}" data-zoom-title="${esc(c.title)}" title="點擊或右鍵放大檢視">
                  ${cardImgHtml(c.src, c.title)}
                </div>
              `
                )
                .join('')}
            </div>
            <div style="font-size:12px;color:var(--parchment-dim);">
              💡 遊戲中點擊或右鍵任何一張卡面（地點卡、手牌、階段卡、身分卡、弱點卡）皆可放大檢視完整原圖。
            </div>
          </section>

          <section class="setup-card">
            <div class="setup-card-top">
              <div style="font-family:var(--font-serif);font-size:16px;color:#f0e4cd;letter-spacing:0.08em;">
                對戰與角色設定面板
              </div>
              <button type="button" class="btn-ghost btn-sm" id="btn-back-title">← 返回動態封面</button>
            </div>

            <div>
              <div class="setup-section-label">1. 選擇玩家人數</div>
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
              <div class="setup-section-label">2. 真人／智能 AI 混合席次與角色定位（全隊嚴格 1 名隊長）</div>
              <div class="player-rows">${rowsHtml}</div>
            </div>

            <div class="setup-meta-note">
              <strong>本局配置摘要：</strong>${esc(mixText)}
              ${
                n > 1 && humanCount === 0
                  ? '<br/><span style="color:#f0a8b2;">提示：目前全數為 AI 觀戰局；你隨時可將任一座位切回【真人】親自操作。</span>'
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
      const el = document.getElementById('setup-screen');
      if (el) el.classList.add('screen-leave');
      setTimeout(() => renderTitle(), 350);
    });

    appEl.querySelectorAll('[data-set-count]').forEach((btn) => {
      btn.addEventListener('click', () => {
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
        const idx = Number(btn.dataset.setAiIdx);
        setupState.isAI[idx] = btn.dataset.setAiVal === '1';
        renderSetup();
      });
    });

    appEl.querySelectorAll('[data-set-cap-idx]').forEach((btn) => {
      btn.addEventListener('click', () => {
        setupState.captainIndex = Number(btn.dataset.setCapIdx);
        renderSetup();
      });
    });

    appEl.querySelectorAll('.setup-fan [data-zoom-src]').forEach((el) => {
      el.addEventListener('click', () => openLightbox(el.dataset.zoomSrc, el.dataset.zoomTitle));
    });

    document.getElementById('btn-start-game').addEventListener('click', () => {
      currentScreen = 'game';
      GameEngine.startGame({
        playerCount: setupState.playerCount,
        names: setupState.names.slice(0, setupState.playerCount),
        isAI: setupState.isAI.slice(0, setupState.playerCount),
        captainIndex: setupState.captainIndex,
      });
    });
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

  // 持久浮動層（不隨 #app 重繪中斷淡出動畫）
  const turnBannerRoot = document.createElement('div');
  turnBannerRoot.id = 'turn-banner-root';
  document.body.appendChild(turnBannerRoot);

  const actionToastRoot = document.createElement('div');
  actionToastRoot.id = 'action-toast-root';
  actionToastRoot.className = 'action-toast-stack';
  document.body.appendChild(actionToastRoot);

  function showTurnBanner(playerName, isCaptain) {
    turnBannerRoot.innerHTML = '';
    const el = document.createElement('div');
    el.className = 'turn-banner-overlay';
    el.innerHTML = `
      <div class="turn-banner-kicker">INVESTIGATOR TURN</div>
      <div class="turn-banner-text">輪到【${isCaptain ? '👑 ' : ''}${esc(playerName)}】的回合</div>
    `;
    turnBannerRoot.appendChild(el);
    setTimeout(() => {
      if (el.parentNode) el.remove();
    }, 1400);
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
    const trayDiceEls = appEl.querySelectorAll('.tray-die');
    trayDiceEls.forEach((el) => el.classList.add('rolling'));
    const btn = document.getElementById('btn-search-loc');
    if (btn) btn.disabled = true;

    trayRollInterval = setInterval(() => {
      appEl.querySelectorAll('.tray-die').forEach((el) => {
        el.textContent = String(Math.floor(Math.random() * 6) + 1);
      });
    }, 72);

    trayRollTimeout = setTimeout(() => {
      stopTrayRollAnim();
      uiState.rollCardDraft = null;
      GameEngine.startSearchRoll();
    }, 540);
  }

  // ================================
  // 第三頁：主遊戲桌面（Steam 數位桌遊沉浸式牌桌）
  // ================================
  function renderGame(state) {
    if (!state) {
      prevPawnCoords = {};
      stopTrayRollAnim();
      showDiscardHistoryModal = false;
      lastAnnouncedTurnKey = '';
      lastPlayedModalSoundKey = '';
      actionToastRoot.innerHTML = '';
      turnBannerRoot.innerHTML = '';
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

    // 輪到真人玩家回合：在無阻擋彈窗時觸發鐘鳴音效＋中央橫幅＋底部板塊金光閃爍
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

    // 共同資訊常駐區：所有隊友（含 AI）公開資訊卡（頭像、隊長、HP、AP、線索、公開手牌數、地點、行動中）
    const rosterHtml = state.players
      .map((p) => {
        const isAct = p.id === active.id && state.phase === 'playing';
        const locShort = LOCATION_DEFS[p.location].shortName;
        const statusLabel = p.dead ? '陣亡' : p.escaped ? '逃離' : isAct ? '行動中' : '';
        return `
          <div class="roster-card ${isAct ? 'is-active' : ''} ${p.dead ? 'is-dead' : ''}" title="${esc(p.name)}｜位置：${esc(LOCATION_DEFS[p.location].name)}｜手牌 ${p.hand.length}/${GameEngine.getHandLimit(p)}">
            <div class="roster-card-head">
              <span class="roster-name">
                <span class="pawn-gem" style="--pawn-color:${p.color};"></span>
                <span>${p.isCaptain ? '👑' : ''}${p.isAI ? '🤖' : ''}${esc(p.name)}</span>
              </span>
              ${statusLabel ? `<span class="roster-acting-badge">${statusLabel}</span>` : ''}
            </div>
            <div class="roster-stats-row">
              <span>❤️${p.hp}/${p.maxHp}</span>
              <span>⚡${isAct ? p.ap : 2 + p.pendingBonusAp - p.apPenaltyNext}</span>
              <span>🔍${p.clues}</span>
              <span>🃏${p.hand.length}/${GameEngine.getHandLimit(p)}</span>
              <span class="roster-loc-tag">📍${esc(locShort)}</span>
            </div>
          </div>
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
    const mapNodesHtml = LOCATION_ORDER.map((locId, idx) => {
      const def = LOCATION_DEFS[locId];
      const locState = state.locations[locId];
      const isCurrent = active.location === locId && !active.dead && !active.escaped;
      const moveCheck = !isBlocked ? GameEngine.canMoveTo(active, locId) : { ok: false };
      const isCaptainBlocked = locId === 'attic' && active.isCaptain && state.players.length > 1;
      const delaySec = -(idx * 2.1).toFixed(1);

      return `
        <div class="location-node" data-loc-node="${locId}" style="grid-column:${def.col};grid-row:${def.row};">
          <div
            class="card-frame living-card location-card-wrap ${isCurrent ? 'is-current' : ''} ${moveCheck.ok ? 'is-reachable' : ''} ${isCaptainBlocked ? 'is-forbidden' : ''}"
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

    // 精簡日誌
    const logsHtml = state.logs
      .map(
        (l) => `
        <div class="log-item ${l.tone}">
          <span style="opacity:0.65;">[R${l.round}]</span> ${esc(l.text)}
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

    appEl.innerHTML = `
      <div class="app-shell">
        <header class="topbar">
          <div class="topbar-left">
            <div class="topbar-brand">
              <h1>1951：被詛咒的麵包</h1>
            </div>
            <div class="stat-chip">第 <strong>${state.round}</strong> 輪</div>
            <div class="stat-chip">階段 <strong>${state.stage}/3</strong></div>
            ${state.lockdownRoundsLeft > 0 ? `<div class="stat-chip danger">⛓️ 封鎖戒嚴（進祭壇 +1 AP）</div>` : ''}
          </div>

          <div class="topbar-roster">${rosterHtml}</div>

          <div class="topbar-actions">
            <button type="button" class="btn-ghost btn-sm" id="btn-toggle-mute" title="切換遊戲音效開關">
              ${isMuted ? '🔇 靜音' : '🔊 音效'}
            </button>
            <button type="button" class="btn-ghost btn-sm" id="btn-open-rules">規則速查</button>
            <button type="button" class="btn-ghost btn-sm" id="btn-restart-game">重開新局</button>
          </div>
        </header>

        <div class="tabletop-arena">
          <!-- 中央地點卡牌版圖（8 地點卡 + 第 9 張階段任務卡 + 方向箭頭 + 平滑棋子層） -->
          <section class="board-center-panel">
            <div class="board-header-strip">
              <div class="board-header-title">
                <span>🗺️ 小鎮調查版圖</span>
                <span style="font-size:11.5px;color:var(--parchment-dim);font-family:var(--font-sans);">點擊高亮地點移動・點 🔍 或右鍵放大原圖</span>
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

          <!-- 地點版圖側區：共同牌庫（背面上）、棄牌堆（正面上）、骰盅與精簡日誌 -->
          <aside class="table-side-tray">
            <div class="tray-module">
              <div class="tray-title">
                <span>🃏 牌桌牌堆</span>
                <span style="font-size:11px;color:var(--parchment-dim);">抽乾 ${state.deckExhaustCount}/${exhaustLimit}</span>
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

            <div class="tray-module">
              <div class="tray-title">
                <span>🎲 調查骰盅（Dice Tray）</span>
                <span style="font-size:11px;color:var(--parchment-dim);">${diceCountHere}D6</span>
              </div>
              <div class="dice-tray-well">
                <div class="tray-loc-cond">
                  <strong>${esc(currLocDef.shortName)}</strong>：${esc(currLocDef.checkLabel)}
                </div>
                <div class="tray-dice-row" id="tray-dice-row">${trayDiceHtml}</div>
                ${lastRollBadgeHtml}
                <div class="tray-actions-col">
                  ${
                    isAtAltar
                      ? `<button type="button" class="btn-gold" id="btn-search-loc" ${canAltarAction ? '' : 'disabled'} title="${esc(altarDisabledReason || '於祭壇擲 4D6 阻止典禮')}">
                          🕯️ 祭壇擲骰 4D6（1 AP + 2 索）
                        </button>`
                      : `<button type="button" class="btn-gold" id="btn-search-loc" ${canSearchHere ? '' : 'disabled'} title="${esc(searchDisabledReason || '於目前地點擲 3D6 搜證')}">
                          🎲 擲骰搜證 3D6（1 AP）
                        </button>`
                  }
                  ${
                    canPickupDropped
                      ? `<button type="button" class="btn-gold btn-sm" id="btn-pickup-dropped">
                          🔎 拾取掉落線索 +${currLoc.droppedClues}（1 AP）
                        </button>`
                      : ''
                  }
                </div>
              </div>
            </div>

            <div class="tray-module" style="flex:1;">
              <div class="tray-title">
                <span>📜 調查紀錄</span>
                <span style="font-size:11px;color:var(--parchment-dim);">${state.logs.length} 則</span>
              </div>
              <div class="log-list">${logsHtml}</div>
            </div>
          </aside>
        </div>

        ${
          isAiTurn && state.phase === 'playing'
            ? `<div class="ai-skip-float" id="ai-skip-float">
                <span class="ai-pulse-dot"></span>
                <span style="font-size:12px;color:var(--parchment);">🤖 ${esc(active.name)} 行動中</span>
                <button type="button" class="btn-gold btn-sm" id="btn-ai-fast-forward">⏩ 快轉本回合</button>
              </div>`
            : ''
        }

        <!-- 畫面下方：目前玩家專屬板塊（Player Board） -->
        <footer class="player-board ${!isAiTurn && state.phase === 'playing' ? 'my-turn-glow' : ''} ${shouldFlashBoardThisRender ? 'turn-flash' : ''}">
          <!-- 左：血量、AP、手牌上限、線索 -->
          <section class="pb-vitals">
            <div class="pb-name-row">
              <div class="active-name">
                <span class="pawn-gem" style="--pawn-color:${active.color};width:11px;height:11px;"></span>
                <span>${active.isCaptain ? '👑 ' : ''}${active.isAI ? '🤖 ' : ''}${esc(active.name)}</span>
              </div>
              <span style="font-size:11px;color:var(--parchment-dim);">📍 ${esc(currLocDef.shortName)}</span>
            </div>

            <div class="pb-meters">
              <div class="pb-meter-box">
                <span class="pb-meter-label">生命值 HP</span>
                <span class="pb-meter-val crimson">❤️ ${active.hp} / ${active.maxHp}</span>
                <div class="hp-pips-row">${hpPipsHtml}</div>
              </div>
              <div class="pb-meter-box">
                <span class="pb-meter-label">行動力 AP</span>
                <span class="pb-meter-val gold">⚡ ${active.ap} AP</span>
                <div class="ap-pips-row">${apPipsHtml}</div>
              </div>
              <div class="pb-meter-box">
                <span class="pb-meter-label">手牌／上限</span>
                <span class="pb-meter-val">🃏 ${active.hand.length} / ${handLimit}</span>
              </div>
              <div class="pb-meter-box">
                <span class="pb-meter-label">持有線索</span>
                <span class="pb-meter-val gold">🔍 ${active.clues}</span>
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

          <!-- 左二：本回合可執行行動面板（簡潔圖示＋消耗標記＋原因提示） -->
          <section class="pb-actions-panel" aria-label="本回合可用行動">
            <div class="pb-actions-head">
              <span class="pb-actions-title">⚡ 可用行動</span>
              <span class="pb-play-quota">出牌 <strong>${active.cardsPlayedThisTurn}/3</strong></span>
            </div>

            <button
              type="button"
              class="action-row-btn"
              id="btn-act-move"
              ${canMoveAny ? '' : 'disabled'}
              title="${esc(canMoveAny ? `可點擊版圖亮框地點前往：${reachableLocs.map((id) => LOCATION_DEFS[id].shortName).join('、')}` : moveDisabledReason)}"
            >
              <span>🚶 移動地點</span>
              <span class="action-cost-tag">${moveCostLabel}</span>
            </button>

            <button
              type="button"
              class="action-row-btn"
              id="btn-act-search"
              ${canSearchHere ? '' : 'disabled'}
              title="${esc(canSearchHere ? `於【${currLocDef.name}】進行 3D6 搜證（剩餘 ${currLoc.clues} 線索）` : searchDisabledReason)}"
            >
              <span>🎲 搜證擲骰</span>
              <span class="action-cost-tag">1 AP</span>
            </button>

            <button
              type="button"
              class="action-row-btn"
              id="btn-act-pickup"
              ${canPickupDropped ? '' : 'disabled'}
              title="${esc(canPickupDropped ? `拾取掉落於此的 ${currLoc.droppedClues} 個線索` : pickupDisabledReason)}"
            >
              <span>🔎 拾取掉落線索</span>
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
                    <span>📜 ${state.stage === 1 ? '上繳離院線索' : '醫院獻索進階'}</span>
                    <span class="action-cost-tag">${needStageClues} 索</span>
                  </button>`
                : `<button
                    type="button"
                    class="action-row-btn"
                    id="btn-act-altar"
                    ${canAltarAction ? '' : 'disabled'}
                    title="${esc(canAltarAction ? '於村郊祭壇擲 4D6 阻止奉獻典禮' : altarDisabledReason)}"
                  >
                    <span>🕯️ 祭壇檢定</span>
                    <span class="action-cost-tag">1 AP+2索</span>
                  </button>`
            }

            <button
              type="button"
              class="action-row-btn is-end-turn"
              id="btn-end-turn"
              ${isBlocked ? 'disabled' : ''}
              title="${isBlocked ? '請先完成目前彈窗或等待 AI 結束回合' : '結束本回合並輪到下一位調查員'}"
            >
              <span>⏭️ 結束回合</span>
              <span class="action-cost-tag">0 AP</span>
            </button>
          </section>

          <!-- 中左：身分辨認卡專屬槽（預設蓋牌，支援按住偷看／點擊視窗） -->
          <section class="pb-identity-slot">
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
                  ? `<button type="button" class="btn-gold" id="btn-hold-peek-id" title="按住不放立即翻開秘密身分，鬆手自動蓋回">👁️ 按住看身分</button>`
                  : ''
              }
              ${
                state.players.some((p) => !p.isAI) && state.players.length > 1
                  ? `<button type="button" class="btn-ghost" id="btn-secret-peek">🎭 秘密視窗</button>`
                  : `<span style="font-size:10.5px;color:var(--parchment-dim);text-align:center;">${active.isCaptain ? '公開隊長' : isAiTurn ? 'AI 秘密身分' : '階段二抽取'}</span>`
              }
            </div>
          </section>

          <!-- 右：目前玩家手牌列 -->
          <section class="pb-hand-zone">
            <div class="pb-hand-header">
              <span><strong>${esc(active.name)}</strong> 的手牌（點擊出牌・點卡圖或右鍵放大檢視）</span>
              <span>本回合已主動出牌：<strong>${active.cardsPlayedThisTurn} / 3</strong> 張（出牌不耗 AP）</span>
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

    appEl.querySelectorAll('.stage-board-card, #discard-top-card, .deck-stack-wrap .card-frame').forEach((el) => {
      el.addEventListener('click', () => {
        if (el.dataset.zoomSrc) openLightbox(el.dataset.zoomSrc, el.dataset.zoomTitle || '');
      });
    });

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
        holdBtn.textContent = '👁️ 按住看身分';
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
  // 彈窗渲染
  // ================================
  function renderModals() {
    const state = GameEngine.getState();
    if (!state) {
      modalRoot.innerHTML = '';
      return;
    }

    if (state.phase === 'ended') {
      renderEndingModal(state);
      return;
    }

    if (state.pendingModals.length > 0) {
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
      renderRollModal(state);
      return;
    }

    if (uiState.targetPicker) return renderTargetPickerModal(state);
    if (uiState.clueSubmitModal) return renderClueSubmitModal(state);
    if (uiState.secretPeek) return renderSecretPeekModal(state);
    if (showDiscardHistoryModal) return renderDiscardHistoryModal(state);
    if (uiState.rulesModal) return renderRulesModal(state);

    modalRoot.innerHTML = '';
  }

  function renderDiscardHistoryModal(state) {
    const cards = [...state.discardPile].reverse();
    modalRoot.innerHTML = `
      <div class="modal-backdrop">
        <div class="modal-box" style="max-width:740px;">
          <div class="modal-header">
            <h2 class="modal-title">🃏 棄牌堆一覽（共 ${cards.length} 張，由最新排列）</h2>
            <span class="stat-chip">點擊任一張可放大檢視</span>
          </div>
          <div class="card-choice-row" style="justify-content:flex-start;">
            ${cards
              .map((c) => {
                const def = CARD_DEFS[c.cardId];
                return `
                  <div class="card-choice-option" style="width:128px;">
                    <div class="card-frame" data-zoom-src="${esc(def.image)}" data-zoom-title="${esc(def.name)}">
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
    modalRoot.querySelectorAll('[data-zoom-src]').forEach((el) => {
      el.addEventListener('click', () => openLightbox(el.dataset.zoomSrc, el.dataset.zoomTitle));
    });
    document.getElementById('btn-close-discards').addEventListener('click', () => {
      showDiscardHistoryModal = false;
      renderModals();
    });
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

    let conciseCallout = def.shortObjective(state.players.length);
    if (m.stage === 2 && state.players.length > 1) {
      conciseCallout = `階段二開啟：除隊長外所有玩家已秘密抽取【身分辨認卡】！全隊須累積 ${state.players.length * 2} 個線索並前往【聖心市立醫院】獻上以推進階段三。`;
    } else if (m.stage === 3) {
      conciseCallout = '階段三開啟：前往【村郊祭壇】，花費 1 AP 並消耗 2 線索擲 4D6（至少 3 粒數字相同）阻止典禮以達成結局 1！';
    }

    modalRoot.innerHTML = `
      <div class="modal-backdrop">
        <div class="modal-box story-reveal-modal">
          <div class="modal-header" style="width:100%;">
            <h2 class="modal-title">📜 ${esc(def.name)}</h2>
            <span class="stat-chip">劇情推進・階段 ${m.stage} / 3</span>
          </div>
          <div class="card-frame story-reveal-card" data-zoom-src="${esc(def.image)}" data-zoom-title="${esc(def.name)}" id="stage-modal-img" title="點擊全螢幕放大閱讀">
            ${cardImgHtml(def.image, def.name)}
          </div>
          <div class="story-reveal-objective">
            <strong style="color:var(--gold-bright);">【新階段目標】</strong>${esc(conciseCallout)}
          </div>
          <div class="modal-footer" style="width:100%;justify-content:center;">
            <button type="button" class="btn-gold" id="btn-dismiss-stage" style="padding:10px 32px;font-size:15px;">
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
      <div class="modal-backdrop">
        <div class="modal-box weakness-modal">
          <div class="modal-header">
            <h2 class="modal-title crimson">⚠️ 抽到弱點卡：${esc(def.name)}</h2>
          </div>
          <div class="modal-card-showcase" style="grid-template-columns:205px 1fr;">
            <div class="card-frame" data-zoom-src="${esc(def.image)}" data-zoom-title="${esc(def.name)}" id="weak-modal-img">
              ${cardImgHtml(def.image, def.name)}
            </div>
            <div style="display:flex;flex-direction:column;gap:10px;">
              <div style="font-size:13px;color:var(--parchment-dim);">
                抽牌玩家：<strong style="color:${drawer.color};">${drawer.isAI ? '🤖 ' : ''}${esc(drawer.name)}</strong>
              </div>
              <div style="font-size:14px;line-height:1.65;color:#f4d7da;">
                ${esc(def.summary)}
              </div>
              <div style="font-size:12px;color:var(--parchment-dim);">
                弱點卡不佔手牌上限、不可棄掉規避、不佔出牌額度，結算後直接移入棄牌堆。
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
            <button type="button" class="btn-crimson" id="btn-confirm-weakness">確認並結算弱點效果</button>
          </div>
        </div>
      </div>
    `;
    document.getElementById('weak-modal-img').addEventListener('click', () => openLightbox(def.image, def.name));
    document.getElementById('btn-confirm-weakness').addEventListener('click', () => GameEngine.confirmWeaknessModal());
  }

  function renderErgotDiscardModal(state, m) {
    const p = GameEngine.getPlayer(m.playerIds[0]);
    if (p.isAI) {
      modalRoot.innerHTML = `
        <div class="modal-backdrop">
          <div class="modal-box" style="max-width:440px;">
            <div class="modal-header"><h2 class="modal-title crimson">🌾 弱點・麥角與夢魔</h2></div>
            <div class="ai-turn-bar"><span class="ai-pulse-dot"></span><span>🤖 AI「${esc(p.name)}」正在選擇棄牌…</span></div>
          </div>
        </div>
      `;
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
      modalRoot.innerHTML = `
        <div class="modal-backdrop">
          <div class="modal-box" style="max-width:440px;">
            <div class="modal-header"><h2 class="modal-title">🗝️ 河畔旅店秘密閣樓</h2></div>
            <div class="ai-turn-bar"><span class="ai-pulse-dot"></span><span>🤖 AI「${esc(p.name)}」正在檢視牌庫頂 2 張牌並決定保留…</span></div>
          </div>
        </div>
      `;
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
      modalRoot.innerHTML = `
        <div class="modal-backdrop">
          <div class="modal-box" style="max-width:440px;">
            <div class="modal-header"><h2 class="modal-title">🏛️ 鎮公所與電報室</h2></div>
            <div class="ai-turn-bar"><span class="ai-pulse-dot"></span><span>🤖 AI「${esc(p.name)}」正在分配 2 點治療…</span></div>
          </div>
        </div>
      `;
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
      modalRoot.innerHTML = `
        <div class="modal-backdrop">
          <div class="modal-box" style="max-width:440px;">
            <div class="modal-header"><h2 class="modal-title">🔔 鐘樓與地下聖堂</h2></div>
            <div class="ai-turn-bar"><span class="ai-pulse-dot"></span><span>🤖 AI「${esc(p.name)}」正在選擇鐘樓獎勵…</span></div>
          </div>
        </div>
      `;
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
      modalRoot.innerHTML = `
        <div class="modal-backdrop">
          <div class="modal-box" style="max-width:440px;">
            <div class="modal-header"><h2 class="modal-title">🃏 AI 棄牌中</h2></div>
            <div class="ai-turn-bar"><span class="ai-pulse-dot"></span><span>🤖 AI「${esc(p.name)}」正在棄置多餘手牌…</span></div>
          </div>
        </div>
      `;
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

    modalRoot.innerHTML = `
      <div class="modal-backdrop">
        <div class="modal-box">
          <div class="modal-header">
            <h2 class="modal-title">🎲 ${esc(locDef.name)}・${roll.kind === 'altar' ? '祭壇 4D6 檢定' : '3D6 搜證檢定'}</h2>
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
    const { src, title } = uiState.lightbox;
    lightboxRoot.innerHTML = `
      <div class="lightbox-backdrop" id="lightbox-backdrop">
        <div class="card-frame lightbox-card">
          ${cardImgHtml(src, title)}
        </div>
        <div class="lightbox-caption">
          <span>${esc(title)}</span>
          <button type="button" class="btn-ghost btn-sm" id="btn-close-lightbox">關閉（ESC）</button>
        </div>
      </div>
    `;
    document.getElementById('lightbox-backdrop').addEventListener('click', (e) => {
      if (e.target.id === 'lightbox-backdrop' || e.target.id === 'btn-close-lightbox') closeLightbox();
    });
  }

  // 分批柔和預載全部 41 張原圖（每批 6 張，優先載入封面與 8 張地點卡，避免瞬間塞爆連線）
  function preloadAllImagesGently() {
    const bin = document.createElement('div');
    bin.setAttribute('aria-hidden', 'true');
    bin.style.cssText = 'position:fixed;width:1px;height:1px;overflow:hidden;opacity:0;pointer-events:none;left:-9999px;top:-9999px;';
    document.body.appendChild(bin);

    const priorityUrls = Array.from(
      new Set([
        SCENE_IMAGES.titleVillage,
        CARD_IMAGES.cardBack,
        ...Object.values(LOCATION_IMAGES),
        ...Object.values(CARD_IMAGES),
      ])
    );

    const BATCH = 6;
    let cursor = 0;

    function loadNextBatch() {
      if (cursor >= priorityUrls.length) return;
      const slice = priorityUrls.slice(cursor, cursor + BATCH);
      cursor += BATCH;
      let done = 0;
      const onSettled = () => {
        done += 1;
        if (done === slice.length) loadNextBatch();
      };
      for (const src of slice) {
        const img = document.createElement('img');
        img.decoding = 'async';
        img.onload = onSettled;
        img.onerror = onSettled;
        img.src = src;
        bin.appendChild(img);
      }
    }

    loadNextBatch();
  }

  GameEngine.onEvent((evt) => {
    if (evt && evt.type === 'action_toast') {
      pushActionToast(evt.text, evt.tone);
    }
  });
  GameEngine.subscribe(renderGame);
  preloadAllImagesGently();
  renderTitle();

  return { openLightbox, closeLightbox };
})();
