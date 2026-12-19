/**
 * 《1951：被詛咒的麵包》（1951: The Cursed Bread）
 * 動態 Web Audio 音頻引擎（三階段 BGM 狀態機 ＋ 八大場景環境底噪 ＋ 弱點牌分級音效）
 * 完全與遊戲邏輯狀態機解耦，支援外部 .mp3 / .ogg 導入與缺檔零 404 安全降級。
 */

// 集中管理音檔路徑常數（支援 .mp3 / .ogg 雙格式；預設 enableExternalFiles: false 使用內建輕量 Web Audio 合成器，絕不拋出 404；
// 日後將音檔放入對應資料夾並將 enableExternalFiles 設為 true 即可自動載入，缺檔時仍靜默降級）
const AUDIO_ASSETS = {
  enableExternalFiles: false,
  bgm: {
    stage1: {
      mp3: './assets/audio/bgm/bgm_stage1_chamber.mp3',
      ogg: './assets/audio/bgm/bgm_stage1_chamber.ogg',
    },
    stage2: {
      mp3: './assets/audio/bgm/bgm_stage2_tension.mp3',
      ogg: './assets/audio/bgm/bgm_stage2_tension.ogg',
    },
    stage3_victory: {
      mp3: './assets/audio/bgm/bgm_stage3_victory.mp3',
      ogg: './assets/audio/bgm/bgm_stage3_victory.ogg',
    },
    stage3_altar_ritual: {
      mp3: './assets/audio/bgm/bgm_stage3_altar_ritual.mp3',
      ogg: './assets/audio/bgm/bgm_stage3_altar_ritual.ogg',
    },
  },
  ambience: {
    hospital: {
      mp3: './assets/audio/ambience/amb_hospital_ward.mp3',
      ogg: './assets/audio/ambience/amb_hospital_ward.ogg',
    },
    attic: {
      mp3: './assets/audio/ambience/amb_attic_wind.mp3',
      ogg: './assets/audio/ambience/amb_attic_wind.ogg',
    },
    square: {
      mp3: './assets/audio/ambience/amb_square_bakery.mp3',
      ogg: './assets/audio/ambience/amb_square_bakery.ogg',
    },
    mill: {
      mp3: './assets/audio/ambience/amb_mill_river.mp3',
      ogg: './assets/audio/ambience/amb_mill_river.ogg',
    },
    inn: {
      mp3: './assets/audio/ambience/amb_inn_rain.mp3',
      ogg: './assets/audio/ambience/amb_inn_rain.ogg',
    },
    townhall: {
      mp3: './assets/audio/ambience/amb_townhall_telegraph.mp3',
      ogg: './assets/audio/ambience/amb_townhall_telegraph.ogg',
    },
    belltower: {
      mp3: './assets/audio/ambience/amb_belltower_crypt.mp3',
      ogg: './assets/audio/ambience/amb_belltower_crypt.ogg',
    },
    altar: {
      mp3: './assets/audio/ambience/amb_altar_ritual.mp3',
      ogg: './assets/audio/ambience/amb_altar_ritual.ogg',
    },
  },
  sfx: {
    card_draw: {
      mp3: './assets/audio/sfx/sfx_card_draw.mp3',
      ogg: './assets/audio/sfx/sfx_card_draw.ogg',
    },
    card_flip: {
      mp3: './assets/audio/sfx/sfx_card_flip.mp3',
      ogg: './assets/audio/sfx/sfx_card_flip.ogg',
    },
    dice_roll: {
      mp3: './assets/audio/sfx/sfx_dice_roll.mp3',
      ogg: './assets/audio/sfx/sfx_dice_roll.ogg',
    },
    roll_success: {
      mp3: './assets/audio/sfx/sfx_roll_success.mp3',
      ogg: './assets/audio/sfx/sfx_roll_success.ogg',
    },
    roll_fail: {
      mp3: './assets/audio/sfx/sfx_roll_fail.mp3',
      ogg: './assets/audio/sfx/sfx_roll_fail.ogg',
    },
    lantern_ignite: {
      mp3: './assets/audio/sfx/sfx_lantern_ignite.mp3',
      ogg: './assets/audio/sfx/sfx_lantern_ignite.ogg',
    },
    clue_accept: {
      mp3: './assets/audio/sfx/sfx_clue_accept.mp3',
      ogg: './assets/audio/sfx/sfx_clue_accept.ogg',
    },
    clue_decline: {
      mp3: './assets/audio/sfx/sfx_clue_decline.mp3',
      ogg: './assets/audio/sfx/sfx_clue_decline.ogg',
    },
    weakness_drawer: {
      mp3: './assets/audio/sfx/sfx_weakness_drawer.mp3',
      ogg: './assets/audio/sfx/sfx_weakness_drawer.ogg',
    },
    weakness_observer: {
      mp3: './assets/audio/sfx/sfx_weakness_observer.mp3',
      ogg: './assets/audio/sfx/sfx_weakness_observer.ogg',
    },
    turn_bell: {
      mp3: './assets/audio/sfx/sfx_turn_bell.mp3',
      ogg: './assets/audio/sfx/sfx_turn_bell.ogg',
    },
    stage_transition: {
      mp3: './assets/audio/sfx/sfx_stage_transition.mp3',
      ogg: './assets/audio/sfx/sfx_stage_transition.ogg',
    },
    soft_click: {
      mp3: './assets/audio/sfx/sfx_soft_click.mp3',
      ogg: './assets/audio/sfx/sfx_soft_click.ogg',
    },
  },
};

const SoundFX = (() => {
  // 三階段＋結局 BGM 狀態鍵值（含舊版別名相容）
  const BGM_STATE_ALIASES = {
    stage1: 'stage1',
    setup: 'stage1',
    investigation: 'stage1',
    stage2: 'stage2',
    tension: 'stage2',
    stage3_victory: 'stage3_victory',
    stage3_altar_ritual: 'stage3_altar_ritual',
    ending: 'stage3_altar_ritual',
  };

  // 八大場景環境底噪鍵值
  const VALID_AMBIENCE_LOCS = [
    'hospital',
    'attic',
    'square',
    'mill',
    'inn',
    'townhall',
    'belltower',
    'altar',
  ];

  const STORAGE_KEYS = {
    muted: 'cursed_bread_muted',
    bgmMuted: 'cursed_bread_bgm_muted',
    ambienceMuted: 'cursed_bread_ambience_muted',
    sfxMuted: 'cursed_bread_sfx_muted',
  };

  const AudioCtxClass =
    typeof window !== 'undefined' ? window.AudioContext || window.webkitAudioContext : null;

  let ctx = null;
  let masterGain = null;
  let bgmMasterGain = null;
  let bgmDuckGain = null;
  let ambienceMasterGain = null;
  let ambienceDuckGain = null;
  let sfxMasterGain = null;
  let sharedNoiseBuffer = null;

  let unlocked = false;
  let muted = false;
  let bgmMuted = false;
  let ambienceMuted = false;
  let sfxMuted = false;
  let observerWeaknessMode = 'soft'; // 'soft'（極輕微提示音）| 'silent'（完全靜音）

  // BGM 狀態與防重疊音軌管理
  let desiredBgmState = 'stage1';
  let currentBgmState = null;
  let activeBgmTrack = null;
  const fadingBgmTracks = new Set();
  const bgmCleanupTimers = new Set();
  let bgmTransitionSeq = 0;

  // 八大場景 Ambience 狀態與防抖／防爆音管理
  let desiredAmbienceLoc = null; // null = 封面／設定頁不播場景底噪
  let currentAmbienceLoc = null;
  let activeAmbienceTrack = null;
  const fadingAmbienceTracks = new Set();
  const ambienceCleanupTimers = new Set();
  let ambienceDebounceTimer = null;
  let ambienceTransitionSeq = 0;

  const duckSources = new Set();
  const sfxCooldownMap = new Map();
  const externalBufferCache = new Map();
  const externalLoadingPromises = new Map();
  const changeListeners = new Set();

  // 讀取使用者靜音偏好
  try {
    muted = localStorage.getItem(STORAGE_KEYS.muted) === '1';
    bgmMuted = localStorage.getItem(STORAGE_KEYS.bgmMuted) === '1';
    ambienceMuted = localStorage.getItem(STORAGE_KEYS.ambienceMuted) === '1';
    sfxMuted = localStorage.getItem(STORAGE_KEYS.sfxMuted) === '1';
  } catch (_) {
    muted = false;
    bgmMuted = false;
    ambienceMuted = false;
    sfxMuted = false;
  }

  function persistMuteFlags() {
    try {
      localStorage.setItem(STORAGE_KEYS.muted, muted ? '1' : '0');
      localStorage.setItem(STORAGE_KEYS.bgmMuted, bgmMuted ? '1' : '0');
      localStorage.setItem(STORAGE_KEYS.ambienceMuted, ambienceMuted ? '1' : '0');
      localStorage.setItem(STORAGE_KEYS.sfxMuted, sfxMuted ? '1' : '0');
    } catch (_) {}
  }

  function notifyListeners() {
    const snap = getAudioState();
    changeListeners.forEach((fn) => {
      try {
        fn(snap);
      } catch (_) {}
    });
  }

  function normalizeBgmKey(key) {
    return BGM_STATE_ALIASES[key] || null;
  }

  function clampBgmFadeSec(sec) {
    const num = Number(sec);
    if (!Number.isFinite(num)) return 2.4;
    return Math.max(2.0, Math.min(3.0, num));
  }

  function clampAmbienceFadeSec(sec) {
    const num = Number(sec);
    if (!Number.isFinite(num)) return 2.2;
    return Math.max(1.5, Math.min(3.0, num));
  }

  function jitter(base, ratio = 0.04) {
    return base * (1 + (Math.random() * 2 - 1) * ratio);
  }

  function canPlaySfx(key, cooldownMs = 85) {
    if (muted || sfxMuted) return false;
    const nowMs = Date.now();
    const lastMs = sfxCooldownMap.get(key) || 0;
    if (nowMs - lastMs < cooldownMs) return false;
    sfxCooldownMap.set(key, nowMs);
    return true;
  }

  function getSharedNoiseBuffer(ac) {
    if (sharedNoiseBuffer && sharedNoiseBuffer.sampleRate === ac.sampleRate) {
      return sharedNoiseBuffer;
    }
    try {
      const length = Math.floor(ac.sampleRate * 3.0);
      const buffer = ac.createBuffer(1, length, ac.sampleRate);
      const data = buffer.getChannelData(0);
      // 柔和粉紅噪聲近似（避免刺耳白噪，更貼合室內與石室氛圍）
      let b0 = 0;
      let b1 = 0;
      let b2 = 0;
      for (let i = 0; i < length; i++) {
        const white = Math.random() * 2 - 1;
        b0 = 0.997 * b0 + white * 0.029;
        b1 = 0.985 * b1 + white * 0.032;
        b2 = 0.95 * b2 + white * 0.048;
        data[i] = Math.max(-1, Math.min(1, (b0 + b1 + b2 + white * 0.08) * 1.4));
      }
      sharedNoiseBuffer = buffer;
      return buffer;
    } catch (_) {
      return null;
    }
  }

  function initGraph() {
    if (!AudioCtxClass) return null;
    if (!ctx) {
      try {
        ctx = new AudioCtxClass();
      } catch (_) {
        return null;
      }
      masterGain = ctx.createGain();
      bgmMasterGain = ctx.createGain();
      bgmDuckGain = ctx.createGain();
      ambienceMasterGain = ctx.createGain();
      ambienceDuckGain = ctx.createGain();
      sfxMasterGain = ctx.createGain();

      bgmDuckGain.gain.value = duckSources.size > 0 ? 0.3 : 1.0;
      bgmMasterGain.gain.value = muted || bgmMuted ? 0.0001 : 0.24;

      ambienceDuckGain.gain.value = duckSources.size > 0 ? 0.45 : 1.0;
      ambienceMasterGain.gain.value = muted || ambienceMuted ? 0.0001 : 0.2;

      sfxMasterGain.gain.value = muted || sfxMuted ? 0.0001 : 0.92;
      masterGain.gain.value = muted ? 0.0001 : 1.0;

      bgmDuckGain.connect(bgmMasterGain);
      bgmMasterGain.connect(masterGain);

      ambienceDuckGain.connect(ambienceMasterGain);
      ambienceMasterGain.connect(masterGain);

      sfxMasterGain.connect(masterGain);
      masterGain.connect(ctx.destination);
    }
    return ctx;
  }

  function applyBusVolumes(rampSec = 0.2) {
    if (!ctx || !masterGain || !bgmMasterGain || !bgmDuckGain || !ambienceMasterGain || !ambienceDuckGain || !sfxMasterGain) {
      return;
    }
    const now = ctx.currentTime;
    const isDucked = duckSources.size > 0;

    const pairs = [
      [masterGain.gain, muted ? 0.0001 : 1.0],
      [bgmMasterGain.gain, muted || bgmMuted ? 0.0001 : 0.24],
      [bgmDuckGain.gain, isDucked ? 0.3 : 1.0],
      [ambienceMasterGain.gain, muted || ambienceMuted ? 0.0001 : 0.2],
      [ambienceDuckGain.gain, isDucked ? 0.45 : 1.0],
      [sfxMasterGain.gain, muted || sfxMuted ? 0.0001 : 0.92],
    ];

    pairs.forEach(([param, target]) => {
      try {
        param.cancelScheduledValues(now);
        param.setValueAtTime(Math.max(0.0001, param.value), now);
        param.linearRampToValueAtTime(target, now + rampSec);
      } catch (_) {}
    });
  }

  function ensureContext(allowWhenMuted = false) {
    if (!allowWhenMuted && muted) return null;
    const ac = initGraph();
    if (!ac) return null;
    if (ac.state === 'suspended') {
      ac.resume()
        .then(() => {
          if (ac.state === 'running') {
            unlocked = true;
            syncPlaybackAfterUnlock();
            notifyListeners();
          }
        })
        .catch(() => {});
    } else if (ac.state === 'running') {
      unlocked = true;
    }
    return ac;
  }

  function syncPlaybackAfterUnlock() {
    applyBusVolumes(0.22);
    if (!muted && !bgmMuted && desiredBgmState && (!activeBgmTrack || currentBgmState !== desiredBgmState)) {
      startBgmTransition(desiredBgmState, 2.2);
    }
    if (!muted && !ambienceMuted && desiredAmbienceLoc && (!activeAmbienceTrack || currentAmbienceLoc !== desiredAmbienceLoc)) {
      startAmbienceTransition(desiredAmbienceLoc, 2.0);
    }
  }

  function handleFirstInteraction() {
    const ac = initGraph();
    if (!ac) return;
    const finishUnlock = () => {
      unlocked = true;
      syncPlaybackAfterUnlock();
      notifyListeners();
      if (typeof document !== 'undefined') {
        document.removeEventListener('pointerdown', handleFirstInteraction);
        document.removeEventListener('keydown', handleFirstInteraction);
        document.removeEventListener('touchstart', handleFirstInteraction);
      }
    };

    if (ac.state === 'suspended') {
      ac.resume().then(finishUnlock).catch(() => {});
    } else {
      finishUnlock();
    }
  }

  if (typeof document !== 'undefined') {
    document.addEventListener('pointerdown', handleFirstInteraction, { passive: true });
    document.addEventListener('keydown', handleFirstInteraction, { passive: true });
    document.addEventListener('touchstart', handleFirstInteraction, { passive: true });
  }

  // ========================================================
  // 外部音檔載入（支援 .mp3 / .ogg；預設關閉零 404，缺檔靜默降級）
  // ========================================================
  function pickCandidateUrls(entry) {
    if (!entry) return [];
    if (typeof entry === 'string') return [entry];
    const urls = [];
    let preferOgg = false;
    try {
      if (typeof document !== 'undefined') {
        const probe = document.createElement('audio');
        preferOgg = Boolean(probe && probe.canPlayType && probe.canPlayType('audio/ogg; codecs="vorbis"'));
      }
    } catch (_) {}
    if (preferOgg) {
      if (entry.ogg) urls.push(entry.ogg);
      if (entry.mp3) urls.push(entry.mp3);
    } else {
      if (entry.mp3) urls.push(entry.mp3);
      if (entry.ogg) urls.push(entry.ogg);
    }
    return urls;
  }

  async function loadExternalBuffer(cacheKey, entry) {
    if (!AUDIO_ASSETS.enableExternalFiles || !entry) return null;
    if (externalBufferCache.has(cacheKey)) return externalBufferCache.get(cacheKey);
    if (externalLoadingPromises.has(cacheKey)) return externalLoadingPromises.get(cacheKey);

    const ac = initGraph();
    const urls = pickCandidateUrls(entry);
    if (!ac || typeof fetch !== 'function' || urls.length === 0) return null;

    const promise = (async () => {
      for (const url of urls) {
        try {
          const res = await fetch(url);
          if (!res || !res.ok) continue;
          const arr = await res.arrayBuffer();
          const buf = await ac.decodeAudioData(arr);
          if (buf) {
            externalBufferCache.set(cacheKey, buf);
            externalLoadingPromises.delete(cacheKey);
            return buf;
          }
        } catch (_) {
          // 單一格式缺檔或解碼失敗時自動嘗試下一格式
        }
      }
      externalBufferCache.set(cacheKey, null);
      externalLoadingPromises.delete(cacheKey);
      return null;
    })();

    externalLoadingPromises.set(cacheKey, promise);
    return promise;
  }

  function tryPlayExternalSfx(assetKey, gainScale = 1.0, pitchRate = 1.0) {
    if (!AUDIO_ASSETS.enableExternalFiles) return false;
    const entry = AUDIO_ASSETS.sfx[assetKey];
    if (!entry) return false;
    const cacheKey = `sfx:${assetKey}`;
    const cached = externalBufferCache.get(cacheKey);
    if (cached === null) return false;
    if (!cached) {
      loadExternalBuffer(cacheKey, entry);
      return false;
    }
    const ac = ensureContext();
    if (!ac || !sfxMasterGain) return false;
    try {
      const src = ac.createBufferSource();
      const g = ac.createGain();
      src.buffer = cached;
      src.playbackRate.value = pitchRate;
      g.gain.value = gainScale;
      src.connect(g);
      g.connect(sfxMasterGain);
      src.start();
      return true;
    } catch (_) {
      return false;
    }
  }

  function createLoopingBufferTrack(stateName, ac, buffer, destinationGain, fadeInSec, fadingSet, timerSet) {
    const now = ac.currentTime;
    const trackGain = ac.createGain();
    trackGain.gain.setValueAtTime(0.0001, now);
    trackGain.gain.linearRampToValueAtTime(1.0, now + fadeInSec);
    trackGain.connect(destinationGain);

    const src = ac.createBufferSource();
    src.buffer = buffer;
    src.loop = true;
    src.connect(trackGain);
    src.start(now);

    let stopped = false;
    const handle = {
      state: stateName,
      sourceType: 'external',
      gainNode: trackGain,
      stopTimer: null,
      stopImmediate() {
        if (stopped) return;
        stopped = true;
        if (handle.stopTimer) {
          clearTimeout(handle.stopTimer);
          timerSet.delete(handle.stopTimer);
          handle.stopTimer = null;
        }
        try {
          src.stop();
          src.disconnect();
          trackGain.disconnect();
        } catch (_) {}
        fadingSet.delete(handle);
      },
      fadeOutAndStop(fadeSec) {
        if (stopped) return;
        if (handle.stopTimer) {
          clearTimeout(handle.stopTimer);
          timerSet.delete(handle.stopTimer);
          handle.stopTimer = null;
        }
        fadingSet.add(handle);
        if (ctx) {
          const t = ctx.currentTime;
          try {
            trackGain.gain.cancelScheduledValues(t);
            trackGain.gain.setValueAtTime(Math.max(0.0001, trackGain.gain.value), t);
            trackGain.gain.linearRampToValueAtTime(0.0001, t + fadeSec);
          } catch (_) {}
        }
        const timer = setTimeout(() => {
          timerSet.delete(timer);
          handle.stopTimer = null;
          handle.stopImmediate();
        }, Math.round((fadeSec + 0.14) * 1000));
        handle.stopTimer = timer;
        timerSet.add(timer);
      },
    };
    return handle;
  }

  // ========================================================
  // 1. 三階段 BGM 狀態機（2.0–3.0s Crossfade + 清除舊計時器防雙曲重疊）
  // ========================================================
  function createSynthBgmTrack(stateName, ac, fadeInSec) {
    const now = ac.currentTime;
    const trackGain = ac.createGain();
    trackGain.gain.setValueAtTime(0.0001, now);
    trackGain.gain.linearRampToValueAtTime(1.0, now + fadeInSec);
    trackGain.connect(bgmDuckGain);

    const nodes = [];
    const oscillators = [];
    const intervals = [];
    let stopped = false;

    const filter = ac.createBiquadFilter();
    filter.type = 'lowpass';
    filter.Q.setValueAtTime(1.2, now);
    filter.connect(trackGain);
    nodes.push(filter);

    if (stateName === 'stage1') {
      // 【階段一：開場／調查初期】低調懸疑室內樂（D minor 柔和大提琴低鳴）＋微弱撥弦（Pizzicato）
      filter.frequency.setValueAtTime(430, now);
      const lfo = ac.createOscillator();
      const lfoGain = ac.createGain();
      lfo.type = 'sine';
      lfo.frequency.setValueAtTime(0.11, now);
      lfoGain.gain.setValueAtTime(90, now);
      lfo.connect(lfoGain);
      lfoGain.connect(filter.frequency);
      lfo.start(now);
      oscillators.push(lfo);
      nodes.push(lfoGain);

      [
        { freq: 73.42, type: 'sine', gain: 0.23 },      // D2 大提琴低音
        { freq: 110.0, type: 'triangle', gain: 0.12 },  // A2 五度室內樂
        { freq: 146.83, type: 'sine', gain: 0.085 },    // D3
        { freq: 174.61, type: 'sine', gain: 0.055 },    // F3 懸疑小三度
      ].forEach((d) => {
        const osc = ac.createOscillator();
        const g = ac.createGain();
        osc.type = d.type;
        osc.frequency.setValueAtTime(d.freq, now);
        g.gain.setValueAtTime(d.gain, now);
        osc.connect(g);
        g.connect(filter);
        osc.start(now);
        oscillators.push(osc);
        nodes.push(g);
      });

      // 微弱撥弦（Pizzicato）探索動機，加入非對稱節奏避免單調循環
      const pluckScale = [293.66, 349.23, 329.63, 261.63, 220.0, 293.66, 440.0, 329.63];
      let pIdx = 0;
      const pluckTimer = setInterval(() => {
        if (stopped || muted || bgmMuted || !ctx || ctx.state !== 'running') return;
        const t = ctx.currentTime;
        const freq = pluckScale[pIdx % pluckScale.length];
        pIdx += 1;

        const osc = ctx.createOscillator();
        const pf = ctx.createBiquadFilter();
        const g = ctx.createGain();
        osc.type = 'triangle';
        osc.frequency.setValueAtTime(jitter(freq, 0.008), t);
        pf.type = 'lowpass';
        pf.frequency.setValueAtTime(1400, t);
        pf.frequency.exponentialRampToValueAtTime(340, t + 0.42);

        g.gain.setValueAtTime(0.0001, t);
        g.gain.linearRampToValueAtTime(jitter(0.082, 0.15), t + 0.012);
        g.gain.exponentialRampToValueAtTime(0.0001, t + 0.62);

        osc.connect(pf);
        pf.connect(g);
        g.connect(trackGain);
        osc.start(t);
        osc.stop(t + 0.68);
      }, 1850);
      intervals.push(pluckTimer);
    } else if (stateName === 'stage2') {
      // 【階段二：危機升溫】加重低頻脈動＋不和諧弦樂鋪底（A minor / Eb 三全音與小二度張力）
      filter.frequency.setValueAtTime(520, now);
      const lfo = ac.createOscillator();
      const lfoGain = ac.createGain();
      lfo.type = 'sine';
      lfo.frequency.setValueAtTime(0.36, now);
      lfoGain.gain.setValueAtTime(155, now);
      lfo.connect(lfoGain);
      lfoGain.connect(filter.frequency);
      lfo.start(now);
      oscillators.push(lfo);
      nodes.push(lfoGain);

      // 不和諧拉奏弦樂鋪底（輕微失諧雙鋸齒波）
      [
        { freq: 55.0, type: 'triangle', gain: 0.2 },     // A1 深沉低音
        { freq: 110.0, type: 'sawtooth', gain: 0.095 },  // A2
        { freq: 116.54, type: 'sawtooth', gain: 0.068 }, // Bb2 小二度不安鋪底
        { freq: 155.56, type: 'sawtooth', gain: 0.055 }, // Eb3 三全音不和諧弦樂
      ].forEach((d) => {
        const osc = ac.createOscillator();
        const g = ac.createGain();
        osc.type = d.type;
        osc.frequency.setValueAtTime(d.freq, now);
        g.gain.setValueAtTime(d.gain, now);
        osc.connect(g);
        g.connect(filter);
        osc.start(now);
        oscillators.push(osc);
        nodes.push(g);
      });

      // 加重低頻脈動（約 68 BPM 緊張節奏感）
      let beatCount = 0;
      const pulseTimer = setInterval(() => {
        if (stopped || muted || bgmMuted || !ctx || ctx.state !== 'running') return;
        const t = ctx.currentTime;
        const isAccent = beatCount % 4 === 0;
        beatCount += 1;

        const osc = ctx.createOscillator();
        const g = ctx.createGain();
        osc.type = 'sine';
        osc.frequency.setValueAtTime(isAccent ? 72 : 58, t);
        osc.frequency.exponentialRampToValueAtTime(36, t + 0.24);
        g.gain.setValueAtTime(0.0001, t);
        g.gain.linearRampToValueAtTime(isAccent ? 0.19 : 0.11, t + 0.02);
        g.gain.exponentialRampToValueAtTime(0.0001, t + 0.34);
        osc.connect(g);
        g.connect(trackGain);
        osc.start(t);
        osc.stop(t + 0.38);

        // 每 4 拍疊加一道尖銳微弱不和諧高弦切分
        if (isAccent) {
          const sOsc = ctx.createOscillator();
          const sg = ctx.createGain();
          sOsc.type = 'triangle';
          sOsc.frequency.setValueAtTime(beatCount % 8 === 0 ? 311.13 : 233.08, t + 0.08);
          sg.gain.setValueAtTime(0.0001, t + 0.08);
          sg.gain.linearRampToValueAtTime(0.055, t + 0.32);
          sg.gain.exponentialRampToValueAtTime(0.0001, t + 1.45);
          sOsc.connect(sg);
          sg.connect(filter);
          sOsc.start(t + 0.08);
          sOsc.stop(t + 1.55);
        }
      }, 880);
      intervals.push(pulseTimer);
    } else if (stateName === 'stage3_victory') {
      // 【階段三結局 1：倖存收束】清冷莊嚴聖堂安魂弦樂＋遠處餘韻鐘聲
      filter.frequency.setValueAtTime(500, now);
      [
        { freq: 65.41, type: 'sine', gain: 0.22 },     // C2
        { freq: 130.81, type: 'triangle', gain: 0.12 }, // C3
        { freq: 196.0, type: 'sine', gain: 0.095 },     // G3 明亮五度解放感
        { freq: 246.94, type: 'sine', gain: 0.06 },     // B3 莊嚴大七和弦
      ].forEach((d) => {
        const osc = ac.createOscillator();
        const g = ac.createGain();
        osc.type = d.type;
        osc.frequency.setValueAtTime(d.freq, now);
        g.gain.setValueAtTime(d.gain, now);
        osc.connect(g);
        g.connect(filter);
        osc.start(now);
        oscillators.push(osc);
        nodes.push(g);
      });

      const chimeNotes = [392.0, 329.63, 293.66, 261.63];
      let cIdx = 0;
      const chimeTimer = setInterval(() => {
        if (stopped || muted || bgmMuted || !ctx || ctx.state !== 'running') return;
        const t = ctx.currentTime;
        const f = chimeNotes[cIdx % chimeNotes.length];
        cIdx += 1;
        [1, 2].forEach((mult, idx) => {
          const osc = ctx.createOscillator();
          const g = ctx.createGain();
          osc.type = 'sine';
          osc.frequency.setValueAtTime(f * mult, t);
          g.gain.setValueAtTime(0.0001, t);
          g.gain.linearRampToValueAtTime(idx === 0 ? 0.068 : 0.032, t + 0.06);
          g.gain.exponentialRampToValueAtTime(0.0001, t + 2.8);
          osc.connect(g);
          g.connect(trackGain);
          osc.start(t);
          osc.stop(t + 2.95);
        });
      }, 3600);
      intervals.push(chimeTimer);
    } else {
      // 【階段三：祭壇收束／結局 2 沉淪】邪惡版宗教儀式合唱（共振峰人聲合成）＋低沉巨鐘＋祭壇次低頻共鳴
      filter.frequency.setValueAtTime(420, now);

      // 1) 祭壇次低頻共鳴（Sub-bass drone）
      [
        { freq: 41.2, type: 'sine', gain: 0.24 },      // E1 祭壇深淵共鳴
        { freq: 82.41, type: 'triangle', gain: 0.16 }, // E2
        { freq: 116.54, type: 'sine', gain: 0.085 },   // Bb2 邪惡三全音
      ].forEach((d) => {
        const osc = ac.createOscillator();
        const g = ac.createGain();
        osc.type = d.type;
        osc.frequency.setValueAtTime(d.freq, now);
        g.gain.setValueAtTime(d.gain, now);
        osc.connect(g);
        g.connect(filter);
        osc.start(now);
        oscillators.push(osc);
        nodes.push(g);
      });

      // 2) 邪惡宗教儀式合唱（Formant-filtered dark choir: "Oo / Ah" 共振峰濾波群）
      const choirSourceMix = ac.createGain();
      choirSourceMix.gain.setValueAtTime(0.26, now);
      nodes.push(choirSourceMix);

      [123.47, 155.56, 185.0, 233.08].forEach((freq, idx) => {
        const voice = ac.createOscillator();
        voice.type = 'sawtooth';
        voice.frequency.setValueAtTime(freq * (1 + (idx % 2 === 0 ? -0.004 : 0.004)), now);
        const vg = ac.createGain();
        vg.gain.setValueAtTime(0.24, now);
        voice.connect(vg);
        vg.connect(choirSourceMix);
        voice.start(now);
        oscillators.push(voice);
        nodes.push(vg);
      });

      // 三組共振峰帶通濾波器模擬暗黑聖詠合唱質感
      const formants = [
        { freq: 340, q: 4.5, gain: 0.55 },
        { freq: 780, q: 5.5, gain: 0.36 },
        { freq: 1950, q: 7.0, gain: 0.12 },
      ];
      formants.forEach((fm) => {
        const bp = ac.createBiquadFilter();
        bp.type = 'bandpass';
        bp.frequency.setValueAtTime(fm.freq, now);
        bp.Q.setValueAtTime(fm.q, now);
        const fg = ac.createGain();
        fg.gain.setValueAtTime(fm.gain, now);
        choirSourceMix.connect(bp);
        bp.connect(fg);
        fg.connect(trackGain);
        nodes.push(bp, fg);
      });

      // 合唱呼吸 LFO（緩慢起伏）
      const choirLfo = ac.createOscillator();
      const choirLfoGain = ac.createGain();
      choirLfo.type = 'sine';
      choirLfo.frequency.setValueAtTime(0.14, now);
      choirLfoGain.gain.setValueAtTime(0.1, now);
      choirLfo.connect(choirLfoGain);
      choirLfoGain.connect(choirSourceMix.gain);
      choirLfo.start(now);
      oscillators.push(choirLfo);
      nodes.push(choirLfoGain);

      // 3) 低沉聖堂巨鐘定期敲響（含金屬泛音與餘震）
      const bellTimer = setInterval(() => {
        if (stopped || muted || bgmMuted || !ctx || ctx.state !== 'running') return;
        const t = ctx.currentTime;
        const bellPartials = [
          { freq: 110.0, gain: 0.14, dur: 3.4 },
          { freq: 220.0, gain: 0.085, dur: 2.7 },
          { freq: 261.63, gain: 0.06, dur: 2.3 }, // 小三度鐘體泛音
          { freq: 329.63, gain: 0.04, dur: 1.9 },
        ];
        bellPartials.forEach((bp) => {
          const osc = ctx.createOscillator();
          const g = ctx.createGain();
          osc.type = 'sine';
          osc.frequency.setValueAtTime(jitter(bp.freq, 0.005), t);
          g.gain.setValueAtTime(0.0001, t);
          g.gain.linearRampToValueAtTime(bp.gain, t + 0.03);
          g.gain.exponentialRampToValueAtTime(0.0001, t + bp.dur);
          osc.connect(g);
          g.connect(trackGain);
          osc.start(t);
          osc.stop(t + bp.dur + 0.1);
        });
      }, 4200);
      intervals.push(bellTimer);
    }

    const handle = {
      state: stateName,
      sourceType: 'synth',
      gainNode: trackGain,
      stopTimer: null,
      stopImmediate() {
        if (stopped) return;
        stopped = true;
        if (handle.stopTimer) {
          clearTimeout(handle.stopTimer);
          bgmCleanupTimers.delete(handle.stopTimer);
          handle.stopTimer = null;
        }
        intervals.forEach((id) => clearInterval(id));
        intervals.length = 0;
        oscillators.forEach((osc) => {
          try {
            osc.stop();
            osc.disconnect();
          } catch (_) {}
        });
        nodes.forEach((n) => {
          try {
            n.disconnect();
          } catch (_) {}
        });
        try {
          trackGain.disconnect();
        } catch (_) {}
        fadingBgmTracks.delete(handle);
      },
      fadeOutAndStop(fadeSec) {
        if (stopped) return;
        if (handle.stopTimer) {
          clearTimeout(handle.stopTimer);
          bgmCleanupTimers.delete(handle.stopTimer);
          handle.stopTimer = null;
        }
        fadingBgmTracks.add(handle);
        if (ctx) {
          const t = ctx.currentTime;
          try {
            trackGain.gain.cancelScheduledValues(t);
            trackGain.gain.setValueAtTime(Math.max(0.0001, trackGain.gain.value), t);
            trackGain.gain.linearRampToValueAtTime(0.0001, t + fadeSec);
          } catch (_) {}
        }
        const timer = setTimeout(() => {
          bgmCleanupTimers.delete(timer);
          handle.stopTimer = null;
          handle.stopImmediate();
        }, Math.round((fadeSec + 0.14) * 1000));
        handle.stopTimer = timer;
        bgmCleanupTimers.add(timer);
      },
    };
    return handle;
  }

  function clearFadingBgmTracks() {
    fadingBgmTracks.forEach((t) => {
      if (t !== activeBgmTrack) t.stopImmediate();
    });
    fadingBgmTracks.clear();
  }

  function startBgmTransition(canonicalState, fadeSec = 2.4) {
    const clampedFade = clampBgmFadeSec(fadeSec);
    bgmTransitionSeq += 1;
    const seq = bgmTransitionSeq;

    const ac = initGraph();
    if (!ac) {
      currentBgmState = canonicalState;
      notifyListeners();
      return;
    }

    if (activeBgmTrack && currentBgmState === canonicalState) {
      return;
    }

    // 取消更早殘留的淡出計時器並立即清理，嚴防快速切階段造成雙曲重疊
    clearFadingBgmTracks();
    if (activeBgmTrack) {
      const prev = activeBgmTrack;
      activeBgmTrack = null;
      prev.fadeOutAndStop(clampedFade);
    }

    currentBgmState = canonicalState;
    if (ac.state !== 'running' || muted || bgmMuted) {
      notifyListeners();
      return;
    }

    // 若啟用外部音檔且已快取則直接播外部 BGM；否則以內建輕量合成器無縫承接
    const cacheKey = `bgm:${canonicalState}`;
    if (AUDIO_ASSETS.enableExternalFiles && AUDIO_ASSETS.bgm[canonicalState]) {
      const cached = externalBufferCache.get(cacheKey);
      if (cached) {
        activeBgmTrack = createLoopingBufferTrack(
          canonicalState,
          ac,
          cached,
          bgmDuckGain,
          clampedFade,
          fadingBgmTracks,
          bgmCleanupTimers
        );
        notifyListeners();
        return;
      }
      if (cached === undefined) {
        loadExternalBuffer(cacheKey, AUDIO_ASSETS.bgm[canonicalState]).then((buf) => {
          if (buf && seq === bgmTransitionSeq && currentBgmState === canonicalState && !muted && !bgmMuted && ctx && ctx.state === 'running') {
            if (activeBgmTrack && activeBgmTrack.sourceType === 'synth') {
              activeBgmTrack.fadeOutAndStop(2.0);
              activeBgmTrack = createLoopingBufferTrack(
                canonicalState,
                ctx,
                buf,
                bgmDuckGain,
                2.0,
                fadingBgmTracks,
                bgmCleanupTimers
              );
              notifyListeners();
            }
          }
        });
      }
    }

    activeBgmTrack = createSynthBgmTrack(canonicalState, ac, clampedFade);
    notifyListeners();
  }

  function setBgmState(nextState, opts = {}) {
    const canonical = normalizeBgmKey(nextState);
    if (!canonical) return;
    desiredBgmState = canonical;

    if (!ctx || ctx.state !== 'running') {
      if (currentBgmState !== canonical) {
        currentBgmState = canonical;
        notifyListeners();
      }
      return;
    }

    if (muted || bgmMuted) {
      if (activeBgmTrack) {
        activeBgmTrack.stopImmediate();
        activeBgmTrack = null;
      }
      clearFadingBgmTracks();
      currentBgmState = canonical;
      notifyListeners();
      return;
    }

    startBgmTransition(canonical, opts.fadeSec != null ? opts.fadeSec : 2.4);
  }

  // ========================================================
  // 2. 八大場景環境底噪（Ambience Layer，依聚焦地點平滑 Crossfade）
  // ========================================================
  function createSynthAmbienceTrack(locId, ac, fadeInSec) {
    const now = ac.currentTime;
    const trackGain = ac.createGain();
    trackGain.gain.setValueAtTime(0.0001, now);
    trackGain.gain.linearRampToValueAtTime(1.0, now + fadeInSec);
    trackGain.connect(ambienceDuckGain);

    const sources = [];
    const nodes = [];
    const intervals = [];
    let stopped = false;

    const noiseBuf = getSharedNoiseBuffer(ac);

    function spawnNoiseLayer(filterType, freq, q, gainVal, lfoRate = 0, lfoDepth = 0) {
      if (!noiseBuf) return null;
      const src = ac.createBufferSource();
      src.buffer = noiseBuf;
      src.loop = true;
      const flt = ac.createBiquadFilter();
      flt.type = filterType;
      flt.frequency.setValueAtTime(freq, now);
      flt.Q.setValueAtTime(q, now);
      const g = ac.createGain();
      g.gain.setValueAtTime(gainVal, now);
      src.connect(flt);
      flt.connect(g);
      g.connect(trackGain);
      src.start(now, Math.random() * 1.8);
      sources.push(src);
      nodes.push(flt, g);

      if (lfoRate > 0 && lfoDepth > 0) {
        const lfo = ac.createOscillator();
        const lg = ac.createGain();
        lfo.type = 'sine';
        lfo.frequency.setValueAtTime(lfoRate, now);
        lg.gain.setValueAtTime(lfoDepth, now);
        lfo.connect(lg);
        lg.connect(flt.frequency);
        lfo.start(now);
        sources.push(lfo);
        nodes.push(lg);
      }
      return { src, flt, g };
    }

    if (locId === 'hospital') {
      // 【1. 聖心市立醫院】嘈吵人群低語 murmur ＋ 遠處腳步 ＋ 精神病院陰冷壓迫底噪
      spawnNoiseLayer('bandpass', 620, 2.2, 0.24, 0.42, 180);  // 病房嘈雜人群低語共振
      spawnNoiseLayer('bandpass', 1280, 3.0, 0.12, 0.65, 240); // 遠處交談雜訊
      // 醫院日光燈／精神病院陰冷壓迫低頻嗡鳴
      const hum = ac.createOscillator();
      const humG = ac.createGain();
      hum.type = 'sine';
      hum.frequency.setValueAtTime(100, now);
      humG.gain.setValueAtTime(0.055, now);
      hum.connect(humG);
      humG.connect(trackGain);
      hum.start(now);
      sources.push(hum);
      nodes.push(humG);

      // 遠處走廊不規則腳步聲
      const stepTimer = setInterval(() => {
        if (stopped || muted || ambienceMuted || !ctx || ctx.state !== 'running') return;
        const t = ctx.currentTime;
        const steps = 2 + Math.floor(Math.random() * 3);
        for (let i = 0; i < steps; i++) {
          const st = t + i * (0.46 + Math.random() * 0.08);
          const osc = ctx.createOscillator();
          const g = ctx.createGain();
          osc.type = 'triangle';
          osc.frequency.setValueAtTime(jitter(115, 0.14), st);
          osc.frequency.exponentialRampToValueAtTime(48, st + 0.06);
          g.gain.setValueAtTime(0.0001, st);
          g.gain.linearRampToValueAtTime(jitter(0.06, 0.22), st + 0.01);
          g.gain.exponentialRampToValueAtTime(0.0001, st + 0.085);
          osc.connect(g);
          g.connect(trackGain);
          osc.start(st);
          osc.stop(st + 0.1);
        }
      }, 3400);
      intervals.push(stepTimer);
    } else if (locId === 'altar') {
      // 【8. 村郊祭壇】邪惡宗教儀式低語 ＋ 深淵祭壇低頻共鳴
      spawnNoiseLayer('bandpass', 480, 5.2, 0.24, 0.24, 140);  // 邪惡低語氣流
      spawnNoiseLayer('bandpass', 1080, 6.0, 0.14, 0.31, 220); // 儀式呢喃齒音共振
      [55.0, 77.78].forEach((f, idx) => {
        const osc = ac.createOscillator();
        const g = ac.createGain();
        osc.type = idx === 0 ? 'sine' : 'triangle';
        osc.frequency.setValueAtTime(f, now);
        g.gain.setValueAtTime(idx === 0 ? 0.16 : 0.06, now);
        osc.connect(g);
        g.connect(trackGain);
        osc.start(now);
        sources.push(osc);
        nodes.push(g);
      });
    } else if (locId === 'mill') {
      // 【4. 隆河河畔水車磨坊】隆河流水底噪 ＋ 慢速木質水車規律低鳴
      spawnNoiseLayer('lowpass', 540, 0.8, 0.26, 0.18, 120);
      const wheelTimer = setInterval(() => {
        if (stopped || muted || ambienceMuted || !ctx || ctx.state !== 'running') return;
        const t = ctx.currentTime;
        const osc = ctx.createOscillator();
        const g = ctx.createGain();
        osc.type = 'triangle';
        osc.frequency.setValueAtTime(jitter(74, 0.06), t);
        osc.frequency.exponentialRampToValueAtTime(48, t + 0.45);
        g.gain.setValueAtTime(0.0001, t);
        g.gain.linearRampToValueAtTime(0.075, t + 0.08);
        g.gain.exponentialRampToValueAtTime(0.0001, t + 0.52);
        osc.connect(g);
        g.connect(trackGain);
        osc.start(t);
        osc.stop(t + 0.56);
      }, 2400);
      intervals.push(wheelTimer);
    } else if (locId === 'townhall') {
      // 【6. 鎮公所與電報室】靜謐木室底噪 ＋ 間歇微弱電報摩斯脈衝
      spawnNoiseLayer('lowpass', 320, 0.9, 0.12);
      const morseTimer = setInterval(() => {
        if (stopped || muted || ambienceMuted || !ctx || ctx.state !== 'running') return;
        const t = ctx.currentTime;
        const pattern = [0.06, 0.14, 0.06];
        let cursor = 0;
        pattern.forEach((dur) => {
          const osc = ctx.createOscillator();
          const g = ctx.createGain();
          osc.type = 'sine';
          osc.frequency.setValueAtTime(860, t + cursor);
          g.gain.setValueAtTime(0.0001, t + cursor);
          g.gain.linearRampToValueAtTime(0.026, t + cursor + 0.006);
          g.gain.exponentialRampToValueAtTime(0.0001, t + cursor + dur);
          osc.connect(g);
          g.connect(trackGain);
          osc.start(t + cursor);
          osc.stop(t + cursor + dur + 0.02);
          cursor += dur + 0.09;
        });
      }, 3900);
      intervals.push(morseTimer);
    } else if (locId === 'belltower') {
      // 【7. 鐘樓與地下聖堂】地下石室陰冷氣流 ＋ 滴水迴響
      spawnNoiseLayer('bandpass', 290, 2.4, 0.16, 0.12, 60);
      const dripTimer = setInterval(() => {
        if (stopped || muted || ambienceMuted || !ctx || ctx.state !== 'running') return;
        const t = ctx.currentTime;
        const osc = ctx.createOscillator();
        const g = ctx.createGain();
        osc.type = 'sine';
        osc.frequency.setValueAtTime(jitter(1120, 0.12), t);
        osc.frequency.exponentialRampToValueAtTime(jitter(1640, 0.08), t + 0.09);
        g.gain.setValueAtTime(0.0001, t);
        g.gain.linearRampToValueAtTime(0.042, t + 0.01);
        g.gain.exponentialRampToValueAtTime(0.0001, t + 0.22);
        osc.connect(g);
        g.connect(trackGain);
        osc.start(t);
        osc.stop(t + 0.25);
      }, 3100);
      intervals.push(dripTimer);
    } else if (locId === 'attic') {
      // 【2. 聖堂樓閣】高處冷風穿過石窗縫隙
      spawnNoiseLayer('bandpass', 520, 3.6, 0.2, 0.16, 170);
    } else if (locId === 'inn') {
      // 【5. 河畔旅店與秘密閣樓】細雨敲窗＋老木閣樓微暗靜謐
      spawnNoiseLayer('bandpass', 1420, 1.1, 0.14, 0.22, 210);
      spawnNoiseLayer('lowpass', 280, 0.8, 0.12);
    } else {
      // 【3. 聖母廣場與老麵包坊】空曠石板廣場夜風＋遠處微弱餘燼
      spawnNoiseLayer('bandpass', 410, 1.8, 0.18, 0.15, 110);
    }

    const handle = {
      state: locId,
      sourceType: 'synth',
      gainNode: trackGain,
      stopTimer: null,
      stopImmediate() {
        if (stopped) return;
        stopped = true;
        if (handle.stopTimer) {
          clearTimeout(handle.stopTimer);
          ambienceCleanupTimers.delete(handle.stopTimer);
          handle.stopTimer = null;
        }
        intervals.forEach((id) => clearInterval(id));
        intervals.length = 0;
        sources.forEach((s) => {
          try {
            s.stop();
            s.disconnect();
          } catch (_) {}
        });
        nodes.forEach((n) => {
          try {
            n.disconnect();
          } catch (_) {}
        });
        try {
          trackGain.disconnect();
        } catch (_) {}
        fadingAmbienceTracks.delete(handle);
      },
      fadeOutAndStop(fadeSec) {
        if (stopped) return;
        if (handle.stopTimer) {
          clearTimeout(handle.stopTimer);
          ambienceCleanupTimers.delete(handle.stopTimer);
          handle.stopTimer = null;
        }
        fadingAmbienceTracks.add(handle);
        if (ctx) {
          const t = ctx.currentTime;
          try {
            trackGain.gain.cancelScheduledValues(t);
            trackGain.gain.setValueAtTime(Math.max(0.0001, trackGain.gain.value), t);
            trackGain.gain.linearRampToValueAtTime(0.0001, t + fadeSec);
          } catch (_) {}
        }
        const timer = setTimeout(() => {
          ambienceCleanupTimers.delete(timer);
          handle.stopTimer = null;
          handle.stopImmediate();
        }, Math.round((fadeSec + 0.14) * 1000));
        handle.stopTimer = timer;
        ambienceCleanupTimers.add(timer);
      },
    };
    return handle;
  }

  function clearFadingAmbienceTracks() {
    fadingAmbienceTracks.forEach((t) => {
      if (t !== activeAmbienceTrack) t.stopImmediate();
    });
    fadingAmbienceTracks.clear();
  }

  function stopAmbience(fadeSec = 1.6) {
    if (ambienceDebounceTimer) {
      clearTimeout(ambienceDebounceTimer);
      ambienceDebounceTimer = null;
    }
    desiredAmbienceLoc = null;
    currentAmbienceLoc = null;
    clearFadingAmbienceTracks();
    if (activeAmbienceTrack) {
      const prev = activeAmbienceTrack;
      activeAmbienceTrack = null;
      prev.fadeOutAndStop(Math.max(0.35, fadeSec));
    }
    notifyListeners();
  }

  function startAmbienceTransition(locId, fadeSec = 2.2) {
    const clampedFade = clampAmbienceFadeSec(fadeSec);
    ambienceTransitionSeq += 1;
    const seq = ambienceTransitionSeq;

    const ac = initGraph();
    if (!ac) {
      currentAmbienceLoc = locId;
      notifyListeners();
      return;
    }

    if (activeAmbienceTrack && currentAmbienceLoc === locId) {
      return;
    }

    clearFadingAmbienceTracks();
    if (activeAmbienceTrack) {
      const prev = activeAmbienceTrack;
      activeAmbienceTrack = null;
      prev.fadeOutAndStop(clampedFade);
    }

    currentAmbienceLoc = locId;
    if (ac.state !== 'running' || muted || ambienceMuted) {
      notifyListeners();
      return;
    }

    const cacheKey = `amb:${locId}`;
    if (AUDIO_ASSETS.enableExternalFiles && AUDIO_ASSETS.ambience[locId]) {
      const cached = externalBufferCache.get(cacheKey);
      if (cached) {
        activeAmbienceTrack = createLoopingBufferTrack(
          locId,
          ac,
          cached,
          ambienceDuckGain,
          clampedFade,
          fadingAmbienceTracks,
          ambienceCleanupTimers
        );
        notifyListeners();
        return;
      }
      if (cached === undefined) {
        loadExternalBuffer(cacheKey, AUDIO_ASSETS.ambience[locId]).then((buf) => {
          if (buf && seq === ambienceTransitionSeq && currentAmbienceLoc === locId && !muted && !ambienceMuted && ctx && ctx.state === 'running') {
            if (activeAmbienceTrack && activeAmbienceTrack.sourceType === 'synth') {
              activeAmbienceTrack.fadeOutAndStop(1.8);
              activeAmbienceTrack = createLoopingBufferTrack(
                locId,
                ctx,
                buf,
                ambienceDuckGain,
                1.8,
                fadingAmbienceTracks,
                ambienceCleanupTimers
              );
              notifyListeners();
            }
          }
        });
      }
    }

    activeAmbienceTrack = createSynthAmbienceTrack(locId, ac, clampedFade);
    notifyListeners();
  }

  function setAmbienceLocation(locId, opts = {}) {
    if (!locId) {
      stopAmbience(opts.fadeSec != null ? opts.fadeSec : 1.5);
      return;
    }
    if (!VALID_AMBIENCE_LOCS.includes(locId)) return;

    // 避免同一場景重複觸發或連續點擊爆音
    if (desiredAmbienceLoc === locId && activeAmbienceTrack && currentAmbienceLoc === locId) {
      return;
    }
    desiredAmbienceLoc = locId;

    if (ambienceDebounceTimer) {
      clearTimeout(ambienceDebounceTimer);
      ambienceDebounceTimer = null;
    }

    const fadeSec = opts.fadeSec != null ? opts.fadeSec : 2.2;
    const debounceMs = opts.debounceMs != null ? Number(opts.debounceMs) : 260;

    if (!ctx || ctx.state !== 'running') {
      currentAmbienceLoc = locId;
      notifyListeners();
      return;
    }

    if (muted || ambienceMuted) {
      if (activeAmbienceTrack) {
        activeAmbienceTrack.stopImmediate();
        activeAmbienceTrack = null;
      }
      clearFadingAmbienceTracks();
      currentAmbienceLoc = locId;
      notifyListeners();
      return;
    }

    if (debounceMs <= 0) {
      startAmbienceTransition(locId, fadeSec);
    } else {
      ambienceDebounceTimer = setTimeout(() => {
        ambienceDebounceTimer = null;
        if (desiredAmbienceLoc === locId) {
          startAmbienceTransition(locId, fadeSec);
        }
      }, debounceMs);
    }
  }

  // ========================================================
  // Ducking（開啟說明書／彈窗僅壓低音量，絕不換曲）
  // ========================================================
  function setDucking(sourceKey = 'modal', isDucked = false) {
    const key = String(sourceKey || 'modal');
    const prevDucked = duckSources.size > 0;
    if (isDucked) duckSources.add(key);
    else duckSources.delete(key);
    const nextDucked = duckSources.size > 0;

    if (prevDucked !== nextDucked) {
      applyBusVolumes(nextDucked ? 0.35 : 0.45);
      notifyListeners();
    }
  }

  function clearAllDucking() {
    if (duckSources.size === 0) return;
    duckSources.clear();
    applyBusVolumes(0.35);
    notifyListeners();
  }

  // ========================================================
  // 靜音開關與狀態查詢（總靜音 ＋ 獨立 BGM / 環境音 / SFX 分軌）
  // ========================================================
  function isMuted() {
    return muted;
  }

  function isBgmMuted() {
    return muted || bgmMuted;
  }

  function isAmbienceMuted() {
    return muted || ambienceMuted;
  }

  function isSfxMuted() {
    return muted || sfxMuted;
  }

  function setObserverWeaknessMode(mode) {
    observerWeaknessMode = mode === 'silent' ? 'silent' : 'soft';
    notifyListeners();
  }

  function setMuted(nextMuted) {
    muted = Boolean(nextMuted);
    persistMuteFlags();
    if (muted) {
      applyBusVolumes(0.14);
      if (activeBgmTrack) {
        activeBgmTrack.fadeOutAndStop(0.25);
        activeBgmTrack = null;
      }
      if (activeAmbienceTrack) {
        activeAmbienceTrack.fadeOutAndStop(0.25);
        activeAmbienceTrack = null;
      }
    } else {
      const ac = ensureContext(true);
      applyBusVolumes(0.2);
      if (ac && !bgmMuted && desiredBgmState) {
        currentBgmState = null;
        startBgmTransition(desiredBgmState, 2.0);
      }
      if (ac && !ambienceMuted && desiredAmbienceLoc) {
        currentAmbienceLoc = null;
        startAmbienceTransition(desiredAmbienceLoc, 1.8);
      }
      playSoftClick();
    }
    notifyListeners();
    return muted;
  }

  function toggleMute() {
    return setMuted(!muted);
  }

  function toggleBgmMute() {
    if (muted) {
      muted = false;
      bgmMuted = false;
    } else {
      bgmMuted = !bgmMuted;
    }
    persistMuteFlags();
    if (bgmMuted) {
      applyBusVolumes(0.18);
      if (activeBgmTrack) {
        activeBgmTrack.fadeOutAndStop(0.45);
        activeBgmTrack = null;
      }
    } else {
      const ac = ensureContext(true);
      applyBusVolumes(0.22);
      if (ac && desiredBgmState) {
        currentBgmState = null;
        startBgmTransition(desiredBgmState, 2.0);
      }
    }
    notifyListeners();
    return bgmMuted;
  }

  function toggleAmbienceMute() {
    if (muted) {
      muted = false;
      ambienceMuted = false;
    } else {
      ambienceMuted = !ambienceMuted;
    }
    persistMuteFlags();
    if (ambienceMuted) {
      applyBusVolumes(0.18);
      if (activeAmbienceTrack) {
        activeAmbienceTrack.fadeOutAndStop(0.45);
        activeAmbienceTrack = null;
      }
    } else {
      const ac = ensureContext(true);
      applyBusVolumes(0.22);
      if (ac && desiredAmbienceLoc) {
        currentAmbienceLoc = null;
        startAmbienceTransition(desiredAmbienceLoc, 1.8);
      }
    }
    notifyListeners();
    return ambienceMuted;
  }

  function toggleSfxMute() {
    if (muted) {
      muted = false;
      sfxMuted = false;
    } else {
      sfxMuted = !sfxMuted;
    }
    persistMuteFlags();
    applyBusVolumes(0.14);
    if (!sfxMuted) {
      ensureContext(true);
      playSoftClick();
    }
    notifyListeners();
    return sfxMuted;
  }

  function getAudioState() {
    return {
      supported: Boolean(AudioCtxClass),
      unlocked,
      muted,
      bgmMuted: muted || bgmMuted,
      ambienceMuted: muted || ambienceMuted,
      sfxMuted: muted || sfxMuted,
      bgmState: currentBgmState || desiredBgmState,
      desiredBgmState,
      ambienceLocation: currentAmbienceLoc || desiredAmbienceLoc,
      desiredAmbienceLoc,
      ducked: duckSources.size > 0,
      duckSources: Array.from(duckSources),
      observerWeaknessMode,
      activeTrackCount: (activeBgmTrack ? 1 : 0) + fadingBgmTracks.size,
      activeAmbienceCount: (activeAmbienceTrack ? 1 : 0) + fadingAmbienceTracks.size,
      pendingTimers: bgmCleanupTimers.size + ambienceCleanupTimers.size + (ambienceDebounceTimer ? 1 : 0),
      externalFilesEnabled: Boolean(AUDIO_ASSETS.enableExternalFiles),
    };
  }

  function onChange(listener) {
    if (typeof listener !== 'function') return () => {};
    changeListeners.add(listener);
    return () => changeListeners.delete(listener);
  }

  // ========================================================
  // 3. 弱點牌分級音效 ＋ 核心 SFX 變體（含冷卻與隨機微音高／音量）
  // ========================================================

  // 【弱點牌・抽牌者本人】：不和諧弦樂 ＋ 高頻微弱耳鳴 ＋ 低頻衝擊 ＋ 短促心跳
  function playWeaknessDrawer() {
    if (!canPlaySfx('weakness_drawer', 220)) return;
    const pitch = jitter(1, 0.025);
    const vol = jitter(1, 0.07);
    if (tryPlayExternalSfx('weakness_drawer', 0.92 * vol, pitch)) return;

    const ac = ensureContext();
    if (!ac || !sfxMasterGain) return;
    const now = ac.currentTime;

    // (A) 低頻衝擊（Sub-bass impact drop）
    const subOsc = ac.createOscillator();
    const subGain = ac.createGain();
    subOsc.type = 'sine';
    subOsc.frequency.setValueAtTime(98 * pitch, now);
    subOsc.frequency.exponentialRampToValueAtTime(34, now + 0.55);
    subGain.gain.setValueAtTime(0.0001, now);
    subGain.gain.linearRampToValueAtTime(0.24 * vol, now + 0.018);
    subGain.gain.exponentialRampToValueAtTime(0.0001, now + 0.68);
    subOsc.connect(subGain);
    subGain.connect(sfxMasterGain);
    subOsc.start(now);
    subOsc.stop(now + 0.72);

    // (B) 不和諧尖銳弦樂（小二度＋三全音拉奏）
    const strings = [
      { freq: 185.0, start: 0.02, dur: 1.05, gain: 0.11, filter: 820 },
      { freq: 196.0, start: 0.05, dur: 1.0, gain: 0.105, filter: 920 },  // 小二度摩擦
      { freq: 261.63, start: 0.1, dur: 0.92, gain: 0.085, filter: 1050 }, // 三全音張力
    ];
    strings.forEach((s) => {
      const osc = ac.createOscillator();
      const flt = ac.createBiquadFilter();
      const g = ac.createGain();
      osc.type = 'sawtooth';
      osc.frequency.setValueAtTime(s.freq * pitch, now + s.start);
      osc.frequency.exponentialRampToValueAtTime(s.freq * pitch * 0.96, now + s.start + s.dur);
      flt.type = 'lowpass';
      flt.frequency.setValueAtTime(s.filter, now + s.start);
      g.gain.setValueAtTime(0.0001, now + s.start);
      g.gain.linearRampToValueAtTime(s.gain * vol, now + s.start + 0.04);
      g.gain.exponentialRampToValueAtTime(0.0001, now + s.start + s.dur);
      osc.connect(flt);
      flt.connect(g);
      g.connect(sfxMasterGain);
      osc.start(now + s.start);
      osc.stop(now + s.start + s.dur + 0.06);
    });

    // (C) 輕微耳鳴嘯音（安全低音量 3120Hz，製造壓迫感而不刺耳）
    const ringOsc = ac.createOscillator();
    const ringGain = ac.createGain();
    ringOsc.type = 'sine';
    ringOsc.frequency.setValueAtTime(3120 * jitter(1, 0.015), now + 0.04);
    ringGain.gain.setValueAtTime(0.0001, now + 0.04);
    ringGain.gain.linearRampToValueAtTime(0.024 * vol, now + 0.16);
    ringGain.gain.exponentialRampToValueAtTime(0.0001, now + 1.15);
    ringOsc.connect(ringGain);
    ringGain.connect(sfxMasterGain);
    ringOsc.start(now + 0.04);
    ringOsc.stop(now + 1.2);

    // (D) 短促心跳（三組急速雙拍）
    [0.24, 0.42, 0.72, 0.89].forEach((offset, idx) => {
      const hb = ac.createOscillator();
      const hg = ac.createGain();
      hb.type = 'sine';
      hb.frequency.setValueAtTime(idx % 2 === 0 ? 64 : 52, now + offset);
      hb.frequency.exponentialRampToValueAtTime(32, now + offset + 0.13);
      hg.gain.setValueAtTime(0.0001, now + offset);
      hg.gain.linearRampToValueAtTime((idx % 2 === 0 ? 0.14 : 0.095) * vol, now + offset + 0.015);
      hg.gain.exponentialRampToValueAtTime(0.0001, now + offset + 0.16);
      hb.connect(hg);
      hg.connect(sfxMasterGain);
      hb.start(now + offset);
      hb.stop(now + offset + 0.19);
    });
  }

  // 【弱點牌・其他玩家（非抽牌者）】：極輕微提示音或保持靜音，不製造全場驚嚇
  function playWeaknessObserver() {
    if (observerWeaknessMode === 'silent') return;
    if (!canPlaySfx('weakness_observer', 200)) return;
    const pitch = jitter(1, 0.03);
    const vol = jitter(1, 0.08);
    if (tryPlayExternalSfx('weakness_observer', 0.45 * vol, pitch)) return;

    const ac = ensureContext();
    if (!ac || !sfxMasterGain) return;
    const now = ac.currentTime;

    [
      { freq: 349.23, t: 0, dur: 0.2, gain: 0.03 },
      { freq: 311.13, t: 0.085, dur: 0.26, gain: 0.025 },
    ].forEach((n) => {
      const osc = ac.createOscillator();
      const flt = ac.createBiquadFilter();
      const gain = ac.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(n.freq * pitch, now + n.t);
      flt.type = 'lowpass';
      flt.frequency.setValueAtTime(640, now + n.t);
      gain.gain.setValueAtTime(0.0001, now + n.t);
      gain.gain.linearRampToValueAtTime(n.gain * vol, now + n.t + 0.016);
      gain.gain.exponentialRampToValueAtTime(0.0001, now + n.t + n.dur);
      osc.connect(flt);
      flt.connect(gain);
      gain.connect(sfxMasterGain);
      osc.start(now + n.t);
      osc.stop(now + n.t + n.dur + 0.03);
    });
  }

  function playWeaknessSting() {
    playWeaknessDrawer();
  }

  // 抽牌
  function playCardDraw() {
    if (!canPlaySfx('card_draw', 95)) return;
    const pitch = jitter(1, 0.05);
    const vol = jitter(1, 0.1);
    if (tryPlayExternalSfx('card_draw', 0.8 * vol, pitch)) return;

    const ac = ensureContext();
    if (!ac || !sfxMasterGain) return;
    const now = ac.currentTime;

    const osc = ac.createOscillator();
    const filter = ac.createBiquadFilter();
    const gain = ac.createGain();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(jitter(310, 0.06), now);
    osc.frequency.exponentialRampToValueAtTime(jitter(590, 0.05), now + 0.095);
    filter.type = 'bandpass';
    filter.frequency.setValueAtTime(jitter(980, 0.08), now);
    filter.Q.setValueAtTime(1.8, now);
    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.linearRampToValueAtTime(0.068 * vol, now + 0.018);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.125);
    osc.connect(filter);
    filter.connect(gain);
    gain.connect(sfxMasterGain);
    osc.start(now);
    osc.stop(now + 0.14);
  }

  // 翻牌（3D 故事／階段卡）
  function playCardFlip() {
    if (!canPlaySfx('card_flip', 140)) return;
    const pitch = jitter(1, 0.035);
    const vol = jitter(1, 0.08);
    if (tryPlayExternalSfx('card_flip', 0.85 * vol, pitch)) return;

    const ac = ensureContext();
    if (!ac || !sfxMasterGain) return;
    const now = ac.currentTime;

    const sweep = ac.createOscillator();
    const filter = ac.createBiquadFilter();
    const sGain = ac.createGain();
    sweep.type = 'triangle';
    sweep.frequency.setValueAtTime(190 * pitch, now);
    sweep.frequency.exponentialRampToValueAtTime(520 * pitch, now + 0.24);
    filter.type = 'bandpass';
    filter.frequency.setValueAtTime(640 * pitch, now);
    filter.Q.setValueAtTime(1.5, now);
    sGain.gain.setValueAtTime(0.0001, now);
    sGain.gain.linearRampToValueAtTime(0.068 * vol, now + 0.06);
    sGain.gain.exponentialRampToValueAtTime(0.0001, now + 0.3);
    sweep.connect(filter);
    filter.connect(sGain);
    sGain.connect(sfxMasterGain);
    sweep.start(now);
    sweep.stop(now + 0.34);

    [
      { freq: 329.63, t: 0.16, dur: 0.9, gain: 0.08 },
      { freq: 440.0, t: 0.21, dur: 0.95, gain: 0.085 },
      { freq: 659.25, t: 0.26, dur: 1.05, gain: 0.065 },
    ].forEach((n) => {
      const osc = ac.createOscillator();
      const g = ac.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(n.freq * pitch, now + n.t);
      g.gain.setValueAtTime(0.0001, now + n.t);
      g.gain.linearRampToValueAtTime(n.gain * vol, now + n.t + 0.025);
      g.gain.exponentialRampToValueAtTime(0.0001, now + n.t + n.dur);
      osc.connect(g);
      g.connect(sfxMasterGain);
      osc.start(now + n.t);
      osc.stop(now + n.t + n.dur + 0.05);
    });
  }

  // 點亮提燈・正式開始遊戲
  function playLanternIgnite() {
    if (!canPlaySfx('lantern_ignite', 240)) return;
    const pitch = jitter(1, 0.025);
    const vol = jitter(1, 0.07);
    if (tryPlayExternalSfx('lantern_ignite', 0.9 * vol, pitch)) return;

    const ac = ensureContext();
    if (!ac || !sfxMasterGain) return;
    const now = ac.currentTime;

    const bufferSize = Math.floor(ac.sampleRate * 0.22);
    const noiseBuf = ac.createBuffer(1, bufferSize, ac.sampleRate);
    const data = noiseBuf.getChannelData(0);
    for (let i = 0; i < bufferSize; i++) {
      data[i] = (Math.random() * 2 - 1) * Math.exp(-i / (bufferSize * 0.42));
    }
    const noise = ac.createBufferSource();
    noise.buffer = noiseBuf;
    const nFilter = ac.createBiquadFilter();
    nFilter.type = 'bandpass';
    nFilter.frequency.setValueAtTime(1250, now);
    nFilter.frequency.exponentialRampToValueAtTime(420, now + 0.2);
    const nGain = ac.createGain();
    nGain.gain.setValueAtTime(0.0001, now);
    nGain.gain.linearRampToValueAtTime(0.11 * vol, now + 0.02);
    nGain.gain.exponentialRampToValueAtTime(0.0001, now + 0.22);
    noise.connect(nFilter);
    nFilter.connect(nGain);
    nGain.connect(sfxMasterGain);
    noise.start(now);

    [
      { freq: 293.66, t: 0.04, dur: 1.15, gain: 0.11 },
      { freq: 440.0, t: 0.09, dur: 1.05, gain: 0.095 },
      { freq: 587.33, t: 0.15, dur: 1.1, gain: 0.09 },
      { freq: 739.99, t: 0.22, dur: 0.95, gain: 0.055 },
    ].forEach((n) => {
      const osc = ac.createOscillator();
      const g = ac.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(n.freq * pitch, now + n.t);
      g.gain.setValueAtTime(0.0001, now + n.t);
      g.gain.linearRampToValueAtTime(n.gain * vol, now + n.t + 0.03);
      g.gain.exponentialRampToValueAtTime(0.0001, now + n.t + n.dur);
      osc.connect(g);
      g.connect(sfxMasterGain);
      osc.start(now + n.t);
      osc.stop(now + n.t + n.dur + 0.05);
    });
  }

  // 輪到玩家回合銅鐘
  function playTurnBell() {
    if (!canPlaySfx('turn_bell', 220)) return;
    const pitch = jitter(1, 0.02);
    const vol = jitter(1, 0.07);
    if (tryPlayExternalSfx('turn_bell', 0.85 * vol, pitch)) return;

    const ac = ensureContext();
    if (!ac || !sfxMasterGain) return;
    const now = ac.currentTime;

    [
      { freq: 293.66, type: 'sine', gain: 0.15, dur: 1.35 },
      { freq: 587.33, type: 'triangle', gain: 0.1, dur: 0.98 },
      { freq: 880.0, type: 'sine', gain: 0.058, dur: 0.76 },
      { freq: 1174.66, type: 'sine', gain: 0.034, dur: 0.56 },
    ].forEach((p, idx) => {
      const osc = ac.createOscillator();
      const gain = ac.createGain();
      osc.type = p.type;
      osc.frequency.setValueAtTime(p.freq * pitch, now + idx * 0.018);
      gain.gain.setValueAtTime(0.0001, now + idx * 0.018);
      gain.gain.linearRampToValueAtTime(p.gain * vol, now + idx * 0.018 + 0.016);
      gain.gain.exponentialRampToValueAtTime(0.0001, now + idx * 0.018 + p.dur);
      osc.connect(gain);
      gain.connect(sfxMasterGain);
      osc.start(now + idx * 0.018);
      osc.stop(now + idx * 0.018 + p.dur + 0.05);
    });
  }

  // 階段／結局轉場重音
  function playStageTransition() {
    if (!canPlaySfx('stage_transition', 320)) return;
    const pitch = jitter(1, 0.018);
    const vol = jitter(1, 0.06);
    if (tryPlayExternalSfx('stage_transition', 0.9 * vol, pitch)) return;

    const ac = ensureContext();
    if (!ac || !sfxMasterGain) return;
    const now = ac.currentTime;

    [
      { freq: 82.41, type: 'sawtooth', gain: 0.085, dur: 2.1, filter: 280 },
      { freq: 110.0, type: 'sawtooth', gain: 0.095, dur: 2.0, filter: 380 },
      { freq: 164.81, type: 'triangle', gain: 0.09, dur: 1.85, filter: 560 },
      { freq: 220.0, type: 'sine', gain: 0.12, dur: 1.75, filter: 980 },
      { freq: 261.63, type: 'sine', gain: 0.065, dur: 1.55, filter: 980 },
    ].forEach((n, idx) => {
      const osc = ac.createOscillator();
      const filter = ac.createBiquadFilter();
      const gain = ac.createGain();
      osc.type = n.type;
      osc.frequency.setValueAtTime(n.freq * pitch, now + idx * 0.045);
      filter.type = 'lowpass';
      filter.frequency.setValueAtTime(n.filter, now);
      gain.gain.setValueAtTime(0.0001, now + idx * 0.045);
      gain.gain.linearRampToValueAtTime(n.gain * vol, now + idx * 0.045 + 0.12);
      gain.gain.exponentialRampToValueAtTime(0.0001, now + idx * 0.045 + n.dur);
      osc.connect(filter);
      filter.connect(gain);
      gain.connect(sfxMasterGain);
      osc.start(now + idx * 0.045);
      osc.stop(now + idx * 0.045 + n.dur + 0.08);
    });
  }

  // 3D6 / 4D6 骰盅碰撞
  function playDiceClatter() {
    if (!canPlaySfx('dice_roll', 160)) return;
    const pitch = jitter(1, 0.06);
    const vol = jitter(1, 0.1);
    if (tryPlayExternalSfx('dice_roll', 0.85 * vol, pitch)) return;

    const ac = ensureContext();
    if (!ac || !sfxMasterGain) return;
    const now = ac.currentTime;

    const offsets = [0, 0.07, 0.135, 0.21, 0.3, 0.41];
    offsets.forEach((off, i) => {
      const t = now + off * jitter(1, 0.06);
      const osc = ac.createOscillator();
      const filter = ac.createBiquadFilter();
      const gain = ac.createGain();
      osc.type = i % 2 === 0 ? 'triangle' : 'square';
      const baseFreq = (260 + Math.random() * 240 - i * 16) * pitch;
      osc.frequency.setValueAtTime(baseFreq, t);
      osc.frequency.exponentialRampToValueAtTime((85 + Math.random() * 30) * pitch, t + 0.048);
      filter.type = 'bandpass';
      filter.frequency.setValueAtTime(750 + Math.random() * 550, t);
      filter.Q.setValueAtTime(2.2, t);
      const amp = (i === offsets.length - 1 ? 0.095 : 0.06 + (i === 0 ? 0.025 : 0)) * vol;
      gain.gain.setValueAtTime(0.0001, t);
      gain.gain.linearRampToValueAtTime(amp, t + 0.006);
      gain.gain.exponentialRampToValueAtTime(0.0001, t + 0.058);
      osc.connect(filter);
      filter.connect(gain);
      gain.connect(sfxMasterGain);
      osc.start(t);
      osc.stop(t + 0.068);
    });
  }

  // 檢定成功／王炸
  function playRollSuccess(isJackpot = false) {
    if (!canPlaySfx('roll_success', 140)) return;
    const pitch = jitter(1, 0.025);
    const vol = jitter(1, 0.08);
    if (tryPlayExternalSfx('roll_success', 0.88 * vol, pitch)) return;

    const ac = ensureContext();
    if (!ac || !sfxMasterGain) return;
    const now = ac.currentTime;

    const notes = isJackpot
      ? [
          { freq: 523.25, t: 0, dur: 0.7, gain: 0.12 },
          { freq: 659.25, t: 0.08, dur: 0.75, gain: 0.12 },
          { freq: 783.99, t: 0.16, dur: 0.85, gain: 0.13 },
          { freq: 1046.5, t: 0.25, dur: 1.15, gain: 0.14 },
        ]
      : [
          { freq: 392.0, t: 0, dur: 0.52, gain: 0.09 },
          { freq: 587.33, t: 0.08, dur: 0.68, gain: 0.1 },
          { freq: 783.99, t: 0.16, dur: 0.78, gain: 0.08 },
        ];

    notes.forEach((n) => {
      const osc = ac.createOscillator();
      const gain = ac.createGain();
      osc.type = isJackpot ? 'triangle' : 'sine';
      osc.frequency.setValueAtTime(n.freq * pitch, now + n.t);
      gain.gain.setValueAtTime(0.0001, now + n.t);
      gain.gain.linearRampToValueAtTime(n.gain * vol, now + n.t + 0.015);
      gain.gain.exponentialRampToValueAtTime(0.0001, now + n.t + n.dur);
      osc.connect(gain);
      gain.connect(sfxMasterGain);
      osc.start(now + n.t);
      osc.stop(now + n.t + n.dur + 0.05);
    });
  }

  // 檢定失敗
  function playRollFail() {
    if (!canPlaySfx('roll_fail', 140)) return;
    const pitch = jitter(1, 0.035);
    const vol = jitter(1, 0.09);
    if (tryPlayExternalSfx('roll_fail', 0.85 * vol, pitch)) return;

    const ac = ensureContext();
    if (!ac || !sfxMasterGain) return;
    const now = ac.currentTime;

    [
      { freq: 165.0, t: 0, dur: 0.36, gain: 0.095 },
      { freq: 123.47, t: 0.11, dur: 0.5, gain: 0.1 },
    ].forEach((n) => {
      const osc = ac.createOscillator();
      const filter = ac.createBiquadFilter();
      const gain = ac.createGain();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(n.freq * pitch, now + n.t);
      osc.frequency.exponentialRampToValueAtTime(n.freq * pitch * 0.84, now + n.t + n.dur);
      filter.type = 'lowpass';
      filter.frequency.setValueAtTime(420, now + n.t);
      gain.gain.setValueAtTime(0.0001, now + n.t);
      gain.gain.linearRampToValueAtTime(n.gain * vol, now + n.t + 0.018);
      gain.gain.exponentialRampToValueAtTime(0.0001, now + n.t + n.dur);
      osc.connect(filter);
      filter.connect(gain);
      gain.connect(sfxMasterGain);
      osc.start(now + n.t);
      osc.stop(now + n.t + n.dur + 0.05);
    });
  }

  // 線索索取：接受
  function playClueAccept() {
    if (!canPlaySfx('clue_accept', 120)) return;
    const pitch = jitter(1, 0.03);
    const vol = jitter(1, 0.08);
    if (tryPlayExternalSfx('clue_accept', 0.85 * vol, pitch)) return;

    const ac = ensureContext();
    if (!ac || !sfxMasterGain) return;
    const now = ac.currentTime;

    [
      { freq: 523.25, t: 0.0, dur: 0.36, gain: 0.055 },
      { freq: 659.25, t: 0.14, dur: 0.42, gain: 0.068 },
      { freq: 880.0, t: 0.54, dur: 0.65, gain: 0.105 },
      { freq: 1174.66, t: 0.59, dur: 0.52, gain: 0.058 },
    ].forEach((n) => {
      const osc = ac.createOscillator();
      const gain = ac.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(n.freq * pitch, now + n.t);
      gain.gain.setValueAtTime(0.0001, now + n.t);
      gain.gain.linearRampToValueAtTime(n.gain * vol, now + n.t + 0.02);
      gain.gain.exponentialRampToValueAtTime(0.0001, now + n.t + n.dur);
      osc.connect(gain);
      gain.connect(sfxMasterGain);
      osc.start(now + n.t);
      osc.stop(now + n.t + n.dur + 0.04);
    });
  }

  // 線索索取：拒絕
  function playClueDecline() {
    if (!canPlaySfx('clue_decline', 120)) return;
    const pitch = jitter(1, 0.035);
    const vol = jitter(1, 0.08);
    if (tryPlayExternalSfx('clue_decline', 0.8 * vol, pitch)) return;

    const ac = ensureContext();
    if (!ac || !sfxMasterGain) return;
    const now = ac.currentTime;

    [
      { freq: 293.66, t: 0.0, dur: 0.2, gain: 0.072 },
      { freq: 220.0, t: 0.11, dur: 0.28, gain: 0.068 },
    ].forEach((n) => {
      const osc = ac.createOscillator();
      const filter = ac.createBiquadFilter();
      const gain = ac.createGain();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(n.freq * pitch, now + n.t);
      osc.frequency.exponentialRampToValueAtTime(n.freq * pitch * 0.92, now + n.t + n.dur);
      filter.type = 'lowpass';
      filter.frequency.setValueAtTime(520, now + n.t);
      gain.gain.setValueAtTime(0.0001, now + n.t);
      gain.gain.linearRampToValueAtTime(n.gain * vol, now + n.t + 0.012);
      gain.gain.exponentialRampToValueAtTime(0.0001, now + n.t + n.dur);
      osc.connect(filter);
      filter.connect(gain);
      gain.connect(sfxMasterGain);
      osc.start(now + n.t);
      osc.stop(now + n.t + n.dur + 0.04);
    });
  }

  function playClueFly() {
    playClueAccept();
  }

  // 輕微木質點擊
  function playSoftClick() {
    if (!canPlaySfx('soft_click', 55)) return;
    const pitch = jitter(1, 0.055);
    const vol = jitter(1, 0.1);
    if (tryPlayExternalSfx('soft_click', 0.65 * vol, pitch)) return;

    const ac = ensureContext();
    if (!ac || !sfxMasterGain) return;
    const now = ac.currentTime;

    const osc = ac.createOscillator();
    const gain = ac.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(460 * pitch, now);
    osc.frequency.exponentialRampToValueAtTime(220 * pitch, now + 0.055);
    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.linearRampToValueAtTime(0.055 * vol, now + 0.008);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.065);
    osc.connect(gain);
    gain.connect(sfxMasterGain);
    osc.start(now);
    osc.stop(now + 0.075);
  }

  return {
    ASSETS: AUDIO_ASSETS,
    VALID_AMBIENCE_LOCS,
    // 狀態與開關
    isMuted,
    isBgmMuted,
    isAmbienceMuted,
    isSfxMuted,
    setMuted,
    toggleMute,
    toggleBgmMute,
    toggleAmbienceMute,
    toggleSfxMute,
    setObserverWeaknessMode,
    getAudioState,
    onChange,
    // 三階段 BGM 狀態機＋Ducking
    setBgmState,
    setDucking,
    clearAllDucking,
    // 八大場景環境底噪（Ambience Layer）
    setAmbienceLocation,
    stopAmbience,
    // 弱點分級與核心 SFX
    playWeaknessDrawer,
    playWeaknessObserver,
    playWeaknessSting,
    playCardDraw,
    playCardFlip,
    playLanternIgnite,
    playTurnBell,
    playStageTransition,
    playDiceClatter,
    playRollSuccess,
    playRollFail,
    playClueAccept,
    playClueDecline,
    playClueFly,
    playSoftClick,
  };
})();

const AudioManager = SoundFX;
