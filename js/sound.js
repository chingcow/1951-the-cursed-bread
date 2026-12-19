/**
 * 《1951：被詛咒的麵包》（1951: The Cursed Bread）
 * 輕量、防重疊 Web Audio BGM 與 SFX 管理器（與遊戲狀態機完全解耦）
 *
 * 功能亮點：
 * 1. BGM 狀態機（4 軌：setup / investigation / tension / ending）+ 1.5–3.0s 平滑 Crossfade + 舊計時器清理防雙曲重疊
 * 2. 彈窗／說明書 Ducking（僅壓低 BGM 音量、不換曲；多來源計數，關閉必完整恢復）
 * 3. SFX 變體（抽牌／翻牌、3D6 檢定、點亮提燈、線索接受／拒絕、弱點牌抽牌者警示 vs 旁觀者輕提示）+ 短冷卻與隨機微音高／音量
 * 4. 首次使用者互動解鎖 + 獨立 Master／BGM／SFX 靜音狀態 + 音檔路徑常數與無音檔零 404 安全降級
 */

// 集中管理音檔路徑常數（預設使用內建 Web Audio 哥德合成器，不發起任何網路請求、零 404；
// 若日後放入對應音檔至 ./assets/audio/，將 enableExternalFiles 改為 true 即可自動載入並在缺檔時靜默降級）
const AUDIO_ASSETS = {
  enableExternalFiles: false,
  bgm: {
    setup: './assets/audio/bgm_setup.mp3',
    investigation: './assets/audio/bgm_investigation.mp3',
    tension: './assets/audio/bgm_tension.mp3',
    ending: './assets/audio/bgm_ending.mp3',
  },
  sfx: {
    card_draw: './assets/audio/sfx_card_draw.mp3',
    card_flip: './assets/audio/sfx_card_flip.mp3',
    dice_roll: './assets/audio/sfx_dice_roll.mp3',
    roll_success: './assets/audio/sfx_roll_success.mp3',
    roll_fail: './assets/audio/sfx_roll_fail.mp3',
    lantern_ignite: './assets/audio/sfx_lantern_ignite.mp3',
    clue_accept: './assets/audio/sfx_clue_accept.mp3',
    clue_decline: './assets/audio/sfx_clue_decline.mp3',
    weakness_drawer: './assets/audio/sfx_weakness_drawer.mp3',
    weakness_observer: './assets/audio/sfx_weakness_observer.mp3',
    turn_bell: './assets/audio/sfx_turn_bell.mp3',
    stage_transition: './assets/audio/sfx_stage_transition.mp3',
    soft_click: './assets/audio/sfx_soft_click.mp3',
  },
};

const SoundFX = (() => {
  const VALID_BGM_STATES = ['setup', 'investigation', 'tension', 'ending'];
  const STORAGE_KEYS = {
    muted: 'cursed_bread_muted',
    bgmMuted: 'cursed_bread_bgm_muted',
    sfxMuted: 'cursed_bread_sfx_muted',
  };

  // 若執行環境完全不支援 Web Audio，安全降級為空函式介面，絕不報錯
  const AudioCtxClass =
    typeof window !== 'undefined' ? window.AudioContext || window.webkitAudioContext : null;

  let ctx = null;
  let masterGain = null;
  let bgmMasterGain = null;
  let bgmDuckGain = null;
  let sfxMasterGain = null;

  let unlocked = false;
  let muted = false;
  let bgmMuted = false;
  let sfxMuted = false;

  let desiredBgmState = 'setup';
  let currentBgmState = null;
  let activeTrack = null;
  const fadingTracks = new Set();
  const cleanupTimers = new Set();
  let bgmTransitionSeq = 0;

  const duckSources = new Set();
  const sfxCooldownMap = new Map();
  const externalBufferCache = new Map();
  const externalLoadingPromises = new Map();
  const changeListeners = new Set();

  // 讀取使用者靜音偏好
  try {
    muted = localStorage.getItem(STORAGE_KEYS.muted) === '1';
    bgmMuted = localStorage.getItem(STORAGE_KEYS.bgmMuted) === '1';
    sfxMuted = localStorage.getItem(STORAGE_KEYS.sfxMuted) === '1';
  } catch (_) {
    muted = false;
    bgmMuted = false;
    sfxMuted = false;
  }

  function persistMuteFlags() {
    try {
      localStorage.setItem(STORAGE_KEYS.muted, muted ? '1' : '0');
      localStorage.setItem(STORAGE_KEYS.bgmMuted, bgmMuted ? '1' : '0');
      localStorage.setItem(STORAGE_KEYS.sfxMuted, sfxMuted ? '1' : '0');
    } catch (_) {
      // 忽略隱私模式儲存限制
    }
  }

  function notifyListeners() {
    const snap = getAudioState();
    changeListeners.forEach((fn) => {
      try {
        fn(snap);
      } catch (_) {}
    });
  }

  function clampFadeSec(sec) {
    const num = Number(sec);
    if (!Number.isFinite(num)) return 2.0;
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
      sfxMasterGain = ctx.createGain();

      bgmDuckGain.gain.value = duckSources.size > 0 ? 0.32 : 1.0;
      bgmMasterGain.gain.value = muted || bgmMuted ? 0.0001 : 0.24;
      sfxMasterGain.gain.value = muted || sfxMuted ? 0.0001 : 0.92;
      masterGain.gain.value = muted ? 0.0001 : 1.0;

      bgmDuckGain.connect(bgmMasterGain);
      bgmMasterGain.connect(masterGain);
      sfxMasterGain.connect(masterGain);
      masterGain.connect(ctx.destination);
    }
    return ctx;
  }

  function applyBusVolumes(rampSec = 0.16) {
    if (!ctx || !masterGain || !bgmMasterGain || !sfxMasterGain || !bgmDuckGain) return;
    const now = ctx.currentTime;

    const targetMaster = muted ? 0.0001 : 1.0;
    const targetBgm = muted || bgmMuted ? 0.0001 : 0.24;
    const targetSfx = muted || sfxMuted ? 0.0001 : 0.92;
    const targetDuck = duckSources.size > 0 ? 0.32 : 1.0;

    [
      [masterGain.gain, targetMaster],
      [bgmMasterGain.gain, targetBgm],
      [sfxMasterGain.gain, targetSfx],
      [bgmDuckGain.gain, targetDuck],
    ].forEach(([param, target]) => {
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
            if (!muted && !bgmMuted && desiredBgmState && currentBgmState !== desiredBgmState) {
              startBgmTransition(desiredBgmState, 1.8);
            }
            notifyListeners();
          }
        })
        .catch(() => {});
    } else if (ac.state === 'running') {
      unlocked = true;
    }
    return ac;
  }

  // 在首次使用者互動時解鎖瀏覽器 AudioContext（不阻塞事件、解鎖後釋放監聽）
  function handleFirstInteraction() {
    const ac = initGraph();
    if (!ac) return;
    const finishUnlock = () => {
      unlocked = true;
      applyBusVolumes(0.18);
      if (!muted && !bgmMuted && desiredBgmState && (!activeTrack || currentBgmState !== desiredBgmState)) {
        startBgmTransition(desiredBgmState, 1.8);
      }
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

  // 選配：安全載入外部音檔（僅在 AUDIO_ASSETS.enableExternalFiles === true 時才發起 fetch；缺檔自動快取 null 降級）
  async function loadExternalBuffer(url) {
    if (!AUDIO_ASSETS.enableExternalFiles || !url) return null;
    if (externalBufferCache.has(url)) return externalBufferCache.get(url);
    if (externalLoadingPromises.has(url)) return externalLoadingPromises.get(url);

    const ac = initGraph();
    if (!ac || typeof fetch !== 'function') return null;

    const promise = fetch(url)
      .then((res) => (res.ok ? res.arrayBuffer() : null))
      .then((arr) => (arr ? ac.decodeAudioData(arr) : null))
      .catch(() => null)
      .then((buf) => {
        externalBufferCache.set(url, buf || null);
        externalLoadingPromises.delete(url);
        return buf || null;
      });

    externalLoadingPromises.set(url, promise);
    return promise;
  }

  function tryPlayExternalSfx(assetKey, gainScale = 1.0, pitchRate = 1.0) {
    if (!AUDIO_ASSETS.enableExternalFiles) return false;
    const url = AUDIO_ASSETS.sfx[assetKey];
    if (!url) return false;
    const cached = externalBufferCache.get(url);
    if (cached === null) return false;
    if (!cached) {
      loadExternalBuffer(url);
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

  // ========================================================
  // BGM 4 軌狀態機（setup / investigation / tension / ending）
  // ========================================================
  const BGM_PROFILES = {
    setup: {
      // 清冷法蘭西小鎮夜風與微光風琴（D minor 9th，平靜懸疑）
      drones: [
        { freq: 73.42, type: 'sine', gain: 0.24 },      // D2
        { freq: 110.0, type: 'triangle', gain: 0.14 },  // A2
        { freq: 146.83, type: 'sine', gain: 0.1 },      // D3
        { freq: 174.61, type: 'sine', gain: 0.065 },    // F3
      ],
      filterFreq: 380,
      lfoRate: 0.11,
      lfoDepth: 85,
      motifNotes: [293.66, 329.63, 349.23, 261.63, 220.0], // D4 E4 F4 C4 A3
      motifIntervalMs: 3600,
      motifGain: 0.055,
      motifType: 'sine',
    },
    investigation: {
      // 1951 深夜調查探索（A minor 陰鬱低音脈動＋輕柔古鐘餘韻）
      drones: [
        { freq: 55.0, type: 'sine', gain: 0.25 },       // A1
        { freq: 110.0, type: 'triangle', gain: 0.15 },  // A2
        { freq: 130.81, type: 'sine', gain: 0.095 },    // C3
        { freq: 164.81, type: 'sine', gain: 0.07 },     // E3
      ],
      filterFreq: 460,
      lfoRate: 0.18,
      lfoDepth: 115,
      motifNotes: [220.0, 261.63, 246.94, 196.0, 164.81], // A3 C4 B3 G3 E3
      motifIntervalMs: 2800,
      motifGain: 0.062,
      motifType: 'triangle',
    },
    tension: {
      // 階段三祭壇終局／牌庫危機（E minor + 三全音 Bb 低頻心跳壓迫感）
      drones: [
        { freq: 61.74, type: 'sawtooth', gain: 0.13 },  // B1 低沉張力
        { freq: 82.41, type: 'triangle', gain: 0.2 },   // E2
        { freq: 116.54, type: 'sine', gain: 0.09 },     // Bb2 三全音不安感
        { freq: 164.81, type: 'sine', gain: 0.065 },    // E3
      ],
      filterFreq: 340,
      lfoRate: 0.55,
      lfoDepth: 145,
      motifNotes: [164.81, 174.61, 155.56, 123.47, 116.54], // E3 F3 Eb3 B2 Bb2
      motifIntervalMs: 1750,
      motifGain: 0.072,
      motifType: 'triangle',
      pulseBpm: 58,
    },
    ending: {
      // 宿命終章聖堂安魂和弦（莊嚴深遠低鳴）
      drones: [
        { freq: 65.41, type: 'sine', gain: 0.24 },      // C2
        { freq: 98.0, type: 'triangle', gain: 0.13 },   // G2
        { freq: 130.81, type: 'sine', gain: 0.11 },     // C3
        { freq: 155.56, type: 'sine', gain: 0.075 },    // Eb3
      ],
      filterFreq: 420,
      lfoRate: 0.08,
      lfoDepth: 65,
      motifNotes: [261.63, 311.13, 392.0, 293.66, 261.63], // C4 Eb4 G4 D4 C4
      motifIntervalMs: 4200,
      motifGain: 0.065,
      motifType: 'sine',
    },
  };

  function createSynthBgmTrack(stateName, ac, fadeInSec) {
    const profile = BGM_PROFILES[stateName] || BGM_PROFILES.setup;
    const now = ac.currentTime;

    const trackGain = ac.createGain();
    trackGain.gain.setValueAtTime(0.0001, now);
    trackGain.gain.linearRampToValueAtTime(1.0, now + fadeInSec);
    trackGain.connect(bgmDuckGain);

    const filter = ac.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.setValueAtTime(profile.filterFreq, now);
    filter.Q.setValueAtTime(1.1, now);
    filter.connect(trackGain);

    const lfo = ac.createOscillator();
    const lfoGain = ac.createGain();
    lfo.type = 'sine';
    lfo.frequency.setValueAtTime(profile.lfoRate, now);
    lfoGain.gain.setValueAtTime(profile.lfoDepth, now);
    lfo.connect(lfoGain);
    lfoGain.connect(filter.frequency);
    lfo.start(now);

    const oscillators = [lfo];
    const intervals = [];
    let stopped = false;

    profile.drones.forEach((d) => {
      const osc = ac.createOscillator();
      const g = ac.createGain();
      osc.type = d.type;
      osc.frequency.setValueAtTime(d.freq, now);
      g.gain.setValueAtTime(d.gain, now);
      osc.connect(g);
      g.connect(filter);
      osc.start(now);
      oscillators.push(osc);
    });

    // 稀疏氛圍音型（避免靜態單調，並於切歌時 100% 清除計時器）
    let stepIdx = 0;
    const motifTimer = setInterval(() => {
      if (stopped || muted || bgmMuted || !ctx || ctx.state !== 'running') return;
      const t = ctx.currentTime;
      const baseFreq = profile.motifNotes[stepIdx % profile.motifNotes.length];
      stepIdx += 1;
      const osc = ctx.createOscillator();
      const g = ctx.createGain();
      osc.type = profile.motifType;
      osc.frequency.setValueAtTime(jitter(baseFreq, 0.008), t);
      g.gain.setValueAtTime(0.0001, t);
      g.gain.linearRampToValueAtTime(profile.motifGain, t + 0.25);
      g.gain.exponentialRampToValueAtTime(0.0001, t + 2.2);
      osc.connect(g);
      g.connect(filter);
      osc.start(t);
      osc.stop(t + 2.35);
    }, profile.motifIntervalMs);
    intervals.push(motifTimer);

    // 張力曲專屬低頻心跳脈衝
    if (profile.pulseBpm) {
      const beatMs = Math.round((60 / profile.pulseBpm) * 1000);
      const pulseTimer = setInterval(() => {
        if (stopped || muted || bgmMuted || !ctx || ctx.state !== 'running') return;
        const t = ctx.currentTime;
        [0, 0.22].forEach((offset, idx) => {
          const osc = ctx.createOscillator();
          const g = ctx.createGain();
          osc.type = 'sine';
          osc.frequency.setValueAtTime(idx === 0 ? 58 : 48, t + offset);
          osc.frequency.exponentialRampToValueAtTime(32, t + offset + 0.16);
          g.gain.setValueAtTime(0.0001, t + offset);
          g.gain.linearRampToValueAtTime(idx === 0 ? 0.16 : 0.1, t + offset + 0.025);
          g.gain.exponentialRampToValueAtTime(0.0001, t + offset + 0.2);
          osc.connect(g);
          g.connect(trackGain);
          osc.start(t + offset);
          osc.stop(t + offset + 0.24);
        });
      }, beatMs);
      intervals.push(pulseTimer);
    }

    const handle = {
      state: stateName,
      gainNode: trackGain,
      stopTimer: null,
      stopImmediate() {
        if (stopped) return;
        stopped = true;
        if (handle.stopTimer) {
          clearTimeout(handle.stopTimer);
          cleanupTimers.delete(handle.stopTimer);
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
        try {
          filter.disconnect();
          trackGain.disconnect();
        } catch (_) {}
        fadingTracks.delete(handle);
      },
      fadeOutAndStop(fadeSec) {
        if (stopped) return;
        // 若先前已有殘留清除計時器，先清除避免重疊排程
        if (handle.stopTimer) {
          clearTimeout(handle.stopTimer);
          cleanupTimers.delete(handle.stopTimer);
          handle.stopTimer = null;
        }
        fadingTracks.add(handle);
        if (ctx) {
          const t = ctx.currentTime;
          try {
            trackGain.gain.cancelScheduledValues(t);
            trackGain.gain.setValueAtTime(Math.max(0.0001, trackGain.gain.value), t);
            trackGain.gain.linearRampToValueAtTime(0.0001, t + fadeSec);
          } catch (_) {}
        }
        const timer = setTimeout(() => {
          cleanupTimers.delete(timer);
          handle.stopTimer = null;
          handle.stopImmediate();
        }, Math.round((fadeSec + 0.14) * 1000));
        handle.stopTimer = timer;
        cleanupTimers.add(timer);
      },
    };

    return handle;
  }

  function clearAllPendingFadeTimersAndStopFading() {
    fadingTracks.forEach((t) => {
      if (t !== activeTrack) {
        t.stopImmediate();
      }
    });
    fadingTracks.clear();
  }

  function startBgmTransition(nextState, fadeSec = 2.0) {
    if (!VALID_BGM_STATES.includes(nextState)) return;
    const clampedFade = clampFadeSec(fadeSec);
    bgmTransitionSeq += 1;

    const ac = initGraph();
    if (!ac) {
      currentBgmState = nextState;
      notifyListeners();
      return;
    }

    // 避免同曲重複重啟
    if (activeTrack && currentBgmState === nextState) {
      return;
    }

    // 快速連續切歌時：立即回收更舊的淡出殘留音軌，並平滑淡出目前音軌（嚴防雙曲重疊）
    clearAllPendingFadeTimersAndStopFading();
    if (activeTrack) {
      const prev = activeTrack;
      activeTrack = null;
      prev.fadeOutAndStop(clampedFade);
    }

    currentBgmState = nextState;
    if (ac.state === 'running' && !muted && !bgmMuted) {
      activeTrack = createSynthBgmTrack(nextState, ac, clampedFade);
    }
    notifyListeners();
  }

  function setBgmState(nextState, opts = {}) {
    if (!VALID_BGM_STATES.includes(nextState)) return;
    desiredBgmState = nextState;

    if (!ctx || ctx.state !== 'running') {
      // 尚未解鎖前只更新目標狀態，解鎖後自動以淡入啟動
      if (currentBgmState !== nextState) {
        currentBgmState = nextState;
        notifyListeners();
      }
      return;
    }

    if (muted || bgmMuted) {
      // 靜音時同步狀態但不建立多餘音軌
      if (activeTrack) {
        activeTrack.stopImmediate();
        activeTrack = null;
      }
      clearAllPendingFadeTimersAndStopFading();
      currentBgmState = nextState;
      notifyListeners();
      return;
    }

    startBgmTransition(nextState, opts.fadeSec != null ? opts.fadeSec : 2.0);
  }

  // 彈窗／遊戲說明書 Ducking（僅壓低 BGM 音量、絕不換曲）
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
  // 靜音開關與狀態查詢
  // ========================================================
  function isMuted() {
    return muted;
  }

  function isBgmMuted() {
    return muted || bgmMuted;
  }

  function isSfxMuted() {
    return muted || sfxMuted;
  }

  function setMuted(nextMuted) {
    muted = Boolean(nextMuted);
    persistMuteFlags();
    if (muted) {
      applyBusVolumes(0.14);
      if (activeTrack) {
        activeTrack.fadeOutAndStop(0.25);
        activeTrack = null;
      }
    } else {
      const ac = ensureContext(true);
      applyBusVolumes(0.18);
      if (ac && !bgmMuted && desiredBgmState) {
        currentBgmState = null;
        startBgmTransition(desiredBgmState, 1.5);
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
      // 若原本為全靜音，點擊 BGM 鍵會解除全靜音並開啟配樂
      muted = false;
      bgmMuted = false;
    } else {
      bgmMuted = !bgmMuted;
    }
    persistMuteFlags();

    if (bgmMuted) {
      applyBusVolumes(0.18);
      if (activeTrack) {
        activeTrack.fadeOutAndStop(0.45);
        activeTrack = null;
      }
    } else {
      const ac = ensureContext(true);
      applyBusVolumes(0.22);
      if (ac && desiredBgmState) {
        currentBgmState = null;
        startBgmTransition(desiredBgmState, 1.5);
      }
    }
    notifyListeners();
    return bgmMuted;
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
      sfxMuted: muted || sfxMuted,
      bgmState: currentBgmState || desiredBgmState,
      desiredBgmState,
      ducked: duckSources.size > 0,
      duckSources: Array.from(duckSources),
      activeTrackCount: (activeTrack ? 1 : 0) + fadingTracks.size,
      pendingTimers: cleanupTimers.size,
      externalFilesEnabled: Boolean(AUDIO_ASSETS.enableExternalFiles),
    };
  }

  function onChange(listener) {
    if (typeof listener !== 'function') return () => {};
    changeListeners.add(listener);
    return () => changeListeners.delete(listener);
  }

  // ========================================================
  // SFX 變體（含短冷卻 + 隨機微音高／音量變化 + 外接音檔安全降級）
  // ========================================================

  // 1. 抽牌：輕柔羊皮紙滑出氣流 + 微清脆落手點音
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

  // 2. 故事卡／階段卡 3D 翻牌：羊皮紙翻動滑音＋古銅微光和弦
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

  // 3. 點亮提燈・正式開始遊戲：火石擦燃暖光＋古銅提燈點亮和弦
  function playLanternIgnite() {
    if (!canPlaySfx('lantern_ignite', 240)) return;
    const pitch = jitter(1, 0.025);
    const vol = jitter(1, 0.07);
    if (tryPlayExternalSfx('lantern_ignite', 0.9 * vol, pitch)) return;

    const ac = ensureContext();
    if (!ac || !sfxMasterGain) return;
    const now = ac.currentTime;

    // 細微點火氣流暖噪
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

    // 提燈金光綻放和弦（D4 - A4 - D5 - F#5）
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

  // 4. 輪到玩家回合：低沉但清脆的銅鐘鳴響 + 柔和提燈亮起泛音
  function playTurnBell() {
    if (!canPlaySfx('turn_bell', 220)) return;
    const pitch = jitter(1, 0.02);
    const vol = jitter(1, 0.07);
    if (tryPlayExternalSfx('turn_bell', 0.85 * vol, pitch)) return;

    const ac = ensureContext();
    if (!ac || !sfxMasterGain) return;
    const now = ac.currentTime;

    const partials = [
      { freq: 293.66, type: 'sine', gain: 0.15, dur: 1.35 },
      { freq: 587.33, type: 'triangle', gain: 0.1, dur: 0.98 },
      { freq: 880.0, type: 'sine', gain: 0.058, dur: 0.76 },
      { freq: 1174.66, type: 'sine', gain: 0.034, dur: 0.56 },
    ];

    partials.forEach((p, idx) => {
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

  // 5. 階段任務卡／結局卡轉場：低沉聖堂管風琴＋深鐘轉場重音
  function playStageTransition() {
    if (!canPlaySfx('stage_transition', 320)) return;
    const pitch = jitter(1, 0.018);
    const vol = jitter(1, 0.06);
    if (tryPlayExternalSfx('stage_transition', 0.9 * vol, pitch)) return;

    const ac = ensureContext();
    if (!ac || !sfxMasterGain) return;
    const now = ac.currentTime;

    const notes = [
      { freq: 82.41, type: 'sawtooth', gain: 0.085, dur: 2.1, filter: 280 },
      { freq: 110.0, type: 'sawtooth', gain: 0.095, dur: 2.0, filter: 380 },
      { freq: 164.81, type: 'triangle', gain: 0.09, dur: 1.85, filter: 560 },
      { freq: 220.0, type: 'sine', gain: 0.12, dur: 1.75, filter: 980 },
      { freq: 261.63, type: 'sine', gain: 0.065, dur: 1.55, filter: 980 },
    ];

    notes.forEach((n, idx) => {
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

  // 6a. 弱點牌・抽牌者本人警示音（低沉不協和驚悚重音＋暗紅餘韻）
  function playWeaknessDrawer() {
    if (!canPlaySfx('weakness_drawer', 180)) return;
    const pitch = jitter(1, 0.03);
    const vol = jitter(1, 0.08);
    if (tryPlayExternalSfx('weakness_drawer', 0.9 * vol, pitch)) return;

    const ac = ensureContext();
    if (!ac || !sfxMasterGain) return;
    const now = ac.currentTime;

    const hits = [
      { freq: 103.83, type: 'sawtooth', gain: 0.115, start: 0, dur: 0.95, filter: 320 },
      { freq: 185.0, type: 'triangle', gain: 0.12, start: 0.02, dur: 0.68, filter: 720 },
      { freq: 174.61, type: 'triangle', gain: 0.125, start: 0.14, dur: 0.78, filter: 640 },
      { freq: 130.81, type: 'sine', gain: 0.09, start: 0.22, dur: 0.85, filter: 480 },
    ];

    hits.forEach((h) => {
      const osc = ac.createOscillator();
      const filter = ac.createBiquadFilter();
      const gain = ac.createGain();
      osc.type = h.type;
      osc.frequency.setValueAtTime(h.freq * pitch, now + h.start);
      osc.frequency.exponentialRampToValueAtTime(h.freq * pitch * 0.94, now + h.start + h.dur);

      filter.type = 'lowpass';
      filter.frequency.setValueAtTime(h.filter, now + h.start);

      gain.gain.setValueAtTime(0.0001, now + h.start);
      gain.gain.linearRampToValueAtTime(h.gain * vol, now + h.start + 0.025);
      gain.gain.exponentialRampToValueAtTime(0.0001, now + h.start + h.dur);

      osc.connect(filter);
      filter.connect(gain);
      gain.connect(sfxMasterGain);
      osc.start(now + h.start);
      osc.stop(now + h.start + h.dur + 0.06);
    });
  }

  // 6b. 弱點牌・其他玩家／AI 輕提示音（柔和短促低音微響，絕不驚擾旁觀者）
  function playWeaknessObserver() {
    if (!canPlaySfx('weakness_observer', 180)) return;
    const pitch = jitter(1, 0.04);
    const vol = jitter(1, 0.1);
    if (tryPlayExternalSfx('weakness_observer', 0.6 * vol, pitch)) return;

    const ac = ensureContext();
    if (!ac || !sfxMasterGain) return;
    const now = ac.currentTime;

    [
      { freq: 349.23, t: 0, dur: 0.26, gain: 0.048 },   // F4
      { freq: 311.13, t: 0.09, dur: 0.34, gain: 0.042 }, // Eb4 輕微下行提示
    ].forEach((n) => {
      const osc = ac.createOscillator();
      const filter = ac.createBiquadFilter();
      const gain = ac.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(n.freq * pitch, now + n.t);
      filter.type = 'lowpass';
      filter.frequency.setValueAtTime(760, now + n.t);
      gain.gain.setValueAtTime(0.0001, now + n.t);
      gain.gain.linearRampToValueAtTime(n.gain * vol, now + n.t + 0.018);
      gain.gain.exponentialRampToValueAtTime(0.0001, now + n.t + n.dur);
      osc.connect(filter);
      filter.connect(gain);
      gain.connect(sfxMasterGain);
      osc.start(now + n.t);
      osc.stop(now + n.t + n.dur + 0.04);
    });
  }

  // 相容舊呼叫名稱（預設對應抽牌者警示音）
  function playWeaknessSting() {
    playWeaknessDrawer();
  }

  // 7. 3D6 / 4D6 檢定木質骰盅滾動與碰撞音效（附隨機微音高變化）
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

  // 8. 擲骰檢定成功／王炸 6-6-6 慶祝音效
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

  // 9. 擲骰檢定失敗低沉悶響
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

  // 10a. 線索索取「接受」＋線索飛向進度條
  function playClueAccept() {
    if (!canPlaySfx('clue_accept', 120)) return;
    const pitch = jitter(1, 0.03);
    const vol = jitter(1, 0.08);
    if (tryPlayExternalSfx('clue_accept', 0.85 * vol, pitch)) return;

    const ac = ensureContext();
    if (!ac || !sfxMasterGain) return;
    const now = ac.currentTime;

    const notes = [
      { freq: 523.25, t: 0.0, dur: 0.36, gain: 0.055 },
      { freq: 659.25, t: 0.14, dur: 0.42, gain: 0.068 },
      { freq: 880.0, t: 0.54, dur: 0.65, gain: 0.105 },
      { freq: 1174.66, t: 0.59, dur: 0.52, gain: 0.058 },
    ];
    notes.forEach((n) => {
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

  // 10b. 線索索取「拒絕」：沉穩禮貌下行木質雙音（與接受明確區分）
  function playClueDecline() {
    if (!canPlaySfx('clue_decline', 120)) return;
    const pitch = jitter(1, 0.035);
    const vol = jitter(1, 0.08);
    if (tryPlayExternalSfx('clue_decline', 0.8 * vol, pitch)) return;

    const ac = ensureContext();
    if (!ac || !sfxMasterGain) return;
    const now = ac.currentTime;

    [
      { freq: 293.66, t: 0.0, dur: 0.2, gain: 0.072 },  // D4
      { freq: 220.0, t: 0.11, dur: 0.28, gain: 0.068 }, // A3 下行木響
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

  // 相容舊名稱
  function playClueFly() {
    playClueAccept();
  }

  // 11. 輕微木質點擊（帶冷卻與隨機微音高，連點自然不呆板）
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

  // 確保外部呼叫任何方法皆為安全函式（無音檔／無 Web Audio 降級空函式）
  return {
    ASSETS: AUDIO_ASSETS,
    // 狀態與開關
    isMuted,
    isBgmMuted,
    isSfxMuted,
    setMuted,
    toggleMute,
    toggleBgmMute,
    toggleSfxMute,
    getAudioState,
    onChange,
    // BGM 4 軌狀態機與 Ducking
    setBgmState,
    setDucking,
    clearAllDucking,
    // SFX 變體
    playCardDraw,
    playCardFlip,
    playLanternIgnite,
    playTurnBell,
    playStageTransition,
    playWeaknessDrawer,
    playWeaknessObserver,
    playWeaknessSting,
    playDiceClatter,
    playRollSuccess,
    playRollFail,
    playClueAccept,
    playClueDecline,
    playClueFly,
    playSoftClick,
  };
})();

// 提供 AudioManager 別名方便外部模組或除錯呼叫
const AudioManager = SoundFX;
