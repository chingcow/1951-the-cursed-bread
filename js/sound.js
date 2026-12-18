/**
 * 《1951：被詛咒的麵包》（1951: The Cursed Bread）
 * Web Audio API 哥德氛圍音效合成器（零外部音檔依賴，支援右上角靜音切換）
 */

const SoundFX = (() => {
  let ctx = null;
  let muted = false;

  try {
    muted = localStorage.getItem('cursed_bread_muted') === '1';
  } catch (_) {
    muted = false;
  }

  function ensureContext() {
    if (muted) return null;
    const AudioCtx = window.AudioContext || window.webkitAudioContext;
    if (!AudioCtx) return null;
    if (!ctx) ctx = new AudioCtx();
    if (ctx.state === 'suspended') {
      ctx.resume().catch(() => {});
    }
    return ctx;
  }

  // 在使用者首次互動時解鎖 AudioContext
  const unlock = () => {
    if (!muted) ensureContext();
  };
  document.addEventListener('pointerdown', unlock, { passive: true });
  document.addEventListener('keydown', unlock, { passive: true });

  function isMuted() {
    return muted;
  }

  function toggleMute() {
    muted = !muted;
    try {
      localStorage.setItem('cursed_bread_muted', muted ? '1' : '0');
    } catch (_) {}
    if (!muted) {
      ensureContext();
      playSoftClick();
    }
    return muted;
  }

  // 1. 輪到玩家回合：低沉但清脆的銅鐘鳴響 + 柔和提燈亮起泛音
  function playTurnBell() {
    const ac = ensureContext();
    if (!ac) return;
    const now = ac.currentTime;

    const partials = [
      { freq: 293.66, type: 'sine', gain: 0.16, dur: 1.4 },      // D4 低沉鐘基頻
      { freq: 587.33, type: 'triangle', gain: 0.105, dur: 1.0 }, // D5 清脆鐘體
      { freq: 880.0, type: 'sine', gain: 0.06, dur: 0.78 },      // A5 泛音微光
      { freq: 1174.66, type: 'sine', gain: 0.036, dur: 0.58 },   // D6 提燈亮起清響
    ];

    partials.forEach((p, idx) => {
      const osc = ac.createOscillator();
      const gain = ac.createGain();
      osc.type = p.type;
      osc.frequency.setValueAtTime(p.freq, now + idx * 0.018);

      gain.gain.setValueAtTime(0.0001, now + idx * 0.018);
      gain.gain.linearRampToValueAtTime(p.gain, now + idx * 0.018 + 0.016);
      gain.gain.exponentialRampToValueAtTime(0.0001, now + idx * 0.018 + p.dur);

      osc.connect(gain);
      gain.connect(ac.destination);
      osc.start(now + idx * 0.018);
      osc.stop(now + idx * 0.018 + p.dur + 0.05);
    });
  }

  // 2. 階段任務卡／結局卡轉場：低沉聖堂管風琴＋深鐘轉場重音
  function playStageTransition() {
    const ac = ensureContext();
    if (!ac) return;
    const now = ac.currentTime;

    const notes = [
      { freq: 82.41, type: 'sawtooth', gain: 0.085, dur: 2.1, filter: 280 },  // E2 深沉底音
      { freq: 110.0, type: 'sawtooth', gain: 0.095, dur: 2.0, filter: 380 },  // A2 低沉管風琴
      { freq: 164.81, type: 'triangle', gain: 0.09, dur: 1.85, filter: 560 }, // E3 五度陰鬱共鳴
      { freq: 220.0, type: 'sine', gain: 0.12, dur: 1.75, filter: 980 },      // A3 聖堂鐘鳴
      { freq: 261.63, type: 'sine', gain: 0.065, dur: 1.55, filter: 980 },    // C4 小調宿命感
    ];

    notes.forEach((n, idx) => {
      const osc = ac.createOscillator();
      const filter = ac.createBiquadFilter();
      const gain = ac.createGain();

      osc.type = n.type;
      osc.frequency.setValueAtTime(n.freq, now + idx * 0.045);

      filter.type = 'lowpass';
      filter.frequency.setValueAtTime(n.filter, now);

      gain.gain.setValueAtTime(0.0001, now + idx * 0.045);
      gain.gain.linearRampToValueAtTime(n.gain, now + idx * 0.045 + 0.12);
      gain.gain.exponentialRampToValueAtTime(0.0001, now + idx * 0.045 + n.dur);

      osc.connect(filter);
      filter.connect(gain);
      gain.connect(ac.destination);
      osc.start(now + idx * 0.045);
      osc.stop(now + idx * 0.045 + n.dur + 0.08);
    });
  }

  // 3. 弱點卡觸發：低沉不協和驚悚重音＋暗紅餘韻
  function playWeaknessSting() {
    const ac = ensureContext();
    if (!ac) return;
    const now = ac.currentTime;

    const hits = [
      { freq: 103.83, type: 'sawtooth', gain: 0.11, start: 0, dur: 0.95, filter: 320 },
      { freq: 185.0, type: 'triangle', gain: 0.12, start: 0.02, dur: 0.68, filter: 720 },
      { freq: 174.61, type: 'triangle', gain: 0.125, start: 0.14, dur: 0.78, filter: 640 }, // 小二度不協和
      { freq: 130.81, type: 'sine', gain: 0.09, start: 0.22, dur: 0.85, filter: 480 },
    ];

    hits.forEach((h) => {
      const osc = ac.createOscillator();
      const filter = ac.createBiquadFilter();
      const gain = ac.createGain();
      osc.type = h.type;
      osc.frequency.setValueAtTime(h.freq, now + h.start);
      osc.frequency.exponentialRampToValueAtTime(h.freq * 0.94, now + h.start + h.dur);

      filter.type = 'lowpass';
      filter.frequency.setValueAtTime(h.filter, now + h.start);

      gain.gain.setValueAtTime(0.0001, now + h.start);
      gain.gain.linearRampToValueAtTime(h.gain, now + h.start + 0.025);
      gain.gain.exponentialRampToValueAtTime(0.0001, now + h.start + h.dur);

      osc.connect(filter);
      filter.connect(gain);
      gain.connect(ac.destination);
      osc.start(now + h.start);
      osc.stop(now + h.start + h.dur + 0.06);
    });
  }

  // 4. 真實感木質骰盅滾動與碰撞音效
  function playDiceClatter() {
    const ac = ensureContext();
    if (!ac) return;
    const now = ac.currentTime;

    const offsets = [0, 0.07, 0.135, 0.21, 0.30, 0.41];
    offsets.forEach((off, i) => {
      const t = now + off;
      const osc = ac.createOscillator();
      const filter = ac.createBiquadFilter();
      const gain = ac.createGain();

      osc.type = i % 2 === 0 ? 'triangle' : 'square';
      const baseFreq = 260 + Math.random() * 240 - i * 16;
      osc.frequency.setValueAtTime(baseFreq, t);
      osc.frequency.exponentialRampToValueAtTime(85 + Math.random() * 30, t + 0.048);

      filter.type = 'bandpass';
      filter.frequency.setValueAtTime(750 + Math.random() * 550, t);
      filter.Q.setValueAtTime(2.2, t);

      const amp = i === offsets.length - 1 ? 0.095 : 0.06 + (i === 0 ? 0.025 : 0);
      gain.gain.setValueAtTime(0.0001, t);
      gain.gain.linearRampToValueAtTime(amp, t + 0.006);
      gain.gain.exponentialRampToValueAtTime(0.0001, t + 0.058);

      osc.connect(filter);
      filter.connect(gain);
      gain.connect(ac.destination);
      osc.start(t);
      osc.stop(t + 0.068);
    });
  }

  // 5. 擲骰檢定成功／王炸 6-6-6 慶祝音效
  function playRollSuccess(isJackpot = false) {
    const ac = ensureContext();
    if (!ac) return;
    const now = ac.currentTime;

    const notes = isJackpot
      ? [
          { freq: 523.25, t: 0, dur: 0.7, gain: 0.12 },     // C5
          { freq: 659.25, t: 0.08, dur: 0.75, gain: 0.12 }, // E5
          { freq: 783.99, t: 0.16, dur: 0.85, gain: 0.13 }, // G5
          { freq: 1046.5, t: 0.25, dur: 1.15, gain: 0.14 }, // C6 王炸金光高音
        ]
      : [
          { freq: 392.0, t: 0, dur: 0.52, gain: 0.09 },     // G4
          { freq: 587.33, t: 0.08, dur: 0.68, gain: 0.1 },  // D5
          { freq: 783.99, t: 0.16, dur: 0.78, gain: 0.08 }, // G5
        ];

    notes.forEach((n) => {
      const osc = ac.createOscillator();
      const gain = ac.createGain();
      osc.type = isJackpot ? 'triangle' : 'sine';
      osc.frequency.setValueAtTime(n.freq, now + n.t);
      gain.gain.setValueAtTime(0.0001, now + n.t);
      gain.gain.linearRampToValueAtTime(n.gain, now + n.t + 0.015);
      gain.gain.exponentialRampToValueAtTime(0.0001, now + n.t + n.dur);
      osc.connect(gain);
      gain.connect(ac.destination);
      osc.start(now + n.t);
      osc.stop(now + n.t + n.dur + 0.05);
    });
  }

  // 6. 擲骰檢定失敗低沉悶響
  function playRollFail() {
    const ac = ensureContext();
    if (!ac) return;
    const now = ac.currentTime;

    [
      { freq: 165.0, t: 0, dur: 0.36, gain: 0.095 },
      { freq: 123.47, t: 0.11, dur: 0.5, gain: 0.1 },
    ].forEach((n) => {
      const osc = ac.createOscillator();
      const filter = ac.createBiquadFilter();
      const gain = ac.createGain();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(n.freq, now + n.t);
      osc.frequency.exponentialRampToValueAtTime(n.freq * 0.84, now + n.t + n.dur);
      filter.type = 'lowpass';
      filter.frequency.setValueAtTime(420, now + n.t);
      gain.gain.setValueAtTime(0.0001, now + n.t);
      gain.gain.linearRampToValueAtTime(n.gain, now + n.t + 0.018);
      gain.gain.exponentialRampToValueAtTime(0.0001, now + n.t + n.dur);
      osc.connect(filter);
      filter.connect(gain);
      gain.connect(ac.destination);
      osc.start(now + n.t);
      osc.stop(now + n.t + n.dur + 0.05);
    });
  }

  // 7. 輕微木質點擊
  function playSoftClick() {
    const ac = ensureContext();
    if (!ac) return;
    const now = ac.currentTime;
    const osc = ac.createOscillator();
    const gain = ac.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(460, now);
    osc.frequency.exponentialRampToValueAtTime(220, now + 0.055);
    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.linearRampToValueAtTime(0.055, now + 0.008);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.065);
    osc.connect(gain);
    gain.connect(ac.destination);
    osc.start(now);
    osc.stop(now + 0.075);
  }

  // 8. 線索飛向團隊進度條：柔和微光升調＋抵達金鈴清響
  function playClueFly() {
    const ac = ensureContext();
    if (!ac) return;
    const now = ac.currentTime;

    const notes = [
      { freq: 523.25, t: 0.0, dur: 0.36, gain: 0.055 },
      { freq: 659.25, t: 0.14, dur: 0.42, gain: 0.065 },
      { freq: 880.0, t: 0.56, dur: 0.65, gain: 0.1 },   // 抵達左上線索條金光清鳴
      { freq: 1174.66, t: 0.61, dur: 0.52, gain: 0.055 },
    ];
    notes.forEach((n) => {
      const osc = ac.createOscillator();
      const gain = ac.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(n.freq, now + n.t);
      gain.gain.setValueAtTime(0.0001, now + n.t);
      gain.gain.linearRampToValueAtTime(n.gain, now + n.t + 0.02);
      gain.gain.exponentialRampToValueAtTime(0.0001, now + n.t + n.dur);
      osc.connect(gain);
      gain.connect(ac.destination);
      osc.start(now + n.t);
      osc.stop(now + n.t + n.dur + 0.04);
    });
  }

  // 9. 故事卡／階段卡 3D 翻牌：羊皮紙翻動滑音＋古銅和弦綻放
  function playCardFlip() {
    const ac = ensureContext();
    if (!ac) return;
    const now = ac.currentTime;

    // 輕柔翻牌氣流 sweep
    const sweep = ac.createOscillator();
    const filter = ac.createBiquadFilter();
    const sGain = ac.createGain();
    sweep.type = 'triangle';
    sweep.frequency.setValueAtTime(190, now);
    sweep.frequency.exponentialRampToValueAtTime(520, now + 0.24);
    filter.type = 'bandpass';
    filter.frequency.setValueAtTime(640, now);
    filter.Q.setValueAtTime(1.5, now);
    sGain.gain.setValueAtTime(0.0001, now);
    sGain.gain.linearRampToValueAtTime(0.065, now + 0.06);
    sGain.gain.exponentialRampToValueAtTime(0.0001, now + 0.3);
    sweep.connect(filter);
    filter.connect(sGain);
    sGain.connect(ac.destination);
    sweep.start(now);
    sweep.stop(now + 0.34);

    // 翻開瞬間的聖堂微光和弦
    [
      { freq: 329.63, t: 0.16, dur: 0.9, gain: 0.08 },
      { freq: 440.0, t: 0.21, dur: 0.95, gain: 0.085 },
      { freq: 659.25, t: 0.26, dur: 1.05, gain: 0.065 },
    ].forEach((n) => {
      const osc = ac.createOscillator();
      const g = ac.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(n.freq, now + n.t);
      g.gain.setValueAtTime(0.0001, now + n.t);
      g.gain.linearRampToValueAtTime(n.gain, now + n.t + 0.025);
      g.gain.exponentialRampToValueAtTime(0.0001, now + n.t + n.dur);
      osc.connect(g);
      g.connect(ac.destination);
      osc.start(now + n.t);
      osc.stop(now + n.t + n.dur + 0.05);
    });
  }

  return {
    isMuted,
    toggleMute,
    playTurnBell,
    playStageTransition,
    playWeaknessSting,
    playDiceClatter,
    playRollSuccess,
    playRollFail,
    playSoftClick,
    playClueFly,
    playCardFlip,
  };
})();
