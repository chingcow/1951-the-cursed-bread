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
      { freq: 293.66, type: 'sine', gain: 0.16, dur: 1.35 },     // D4 低沉鐘基頻
      { freq: 587.33, type: 'triangle', gain: 0.10, dur: 0.95 }, // D5 清脆鐘體
      { freq: 880.0, type: 'sine', gain: 0.055, dur: 0.72 },     // A5 泛音微光
      { freq: 1174.66, type: 'sine', gain: 0.032, dur: 0.55 },   // D6 提燈亮起清響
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

  // 2. 階段任務卡／結局卡轉場：低沉哥德聖堂轉場和弦
  function playStageTransition() {
    const ac = ensureContext();
    if (!ac) return;
    const now = ac.currentTime;

    const notes = [
      { freq: 110.0, type: 'sawtooth', gain: 0.09, dur: 1.9, filter: 360 }, // A2 低沉管風琴底鳴
      { freq: 164.81, type: 'triangle', gain: 0.085, dur: 1.75, filter: 520 }, // E3 五度陰鬱共鳴
      { freq: 220.0, type: 'sine', gain: 0.11, dur: 1.65, filter: 900 },   // A3
      { freq: 261.63, type: 'sine', gain: 0.06, dur: 1.5, filter: 900 },   // C4 小調宿命感
    ];

    notes.forEach((n, idx) => {
      const osc = ac.createOscillator();
      const filter = ac.createBiquadFilter();
      const gain = ac.createGain();

      osc.type = n.type;
      osc.frequency.setValueAtTime(n.freq, now + idx * 0.05);

      filter.type = 'lowpass';
      filter.frequency.setValueAtTime(n.filter, now);

      gain.gain.setValueAtTime(0.0001, now + idx * 0.05);
      gain.gain.linearRampToValueAtTime(n.gain, now + idx * 0.05 + 0.14);
      gain.gain.exponentialRampToValueAtTime(0.0001, now + idx * 0.05 + n.dur);

      osc.connect(filter);
      filter.connect(gain);
      gain.connect(ac.destination);
      osc.start(now + idx * 0.05);
      osc.stop(now + idx * 0.05 + n.dur + 0.08);
    });
  }

  // 3. 弱點卡警示低沉警訊
  function playWeaknessSting() {
    const ac = ensureContext();
    if (!ac) return;
    const now = ac.currentTime;

    [185.0, 174.61].forEach((freq, i) => {
      const osc = ac.createOscillator();
      const gain = ac.createGain();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(freq, now + i * 0.12);
      gain.gain.setValueAtTime(0.0001, now + i * 0.12);
      gain.gain.linearRampToValueAtTime(0.11, now + i * 0.12 + 0.02);
      gain.gain.exponentialRampToValueAtTime(0.0001, now + i * 0.12 + 0.55);
      osc.connect(gain);
      gain.connect(ac.destination);
      osc.start(now + i * 0.12);
      osc.stop(now + i * 0.12 + 0.6);
    });
  }

  // 4. 輕柔骰盅滾動敲擊聲
  function playDiceClatter() {
    const ac = ensureContext();
    if (!ac) return;
    const now = ac.currentTime;

    for (let i = 0; i < 4; i++) {
      const t = now + i * 0.095;
      const osc = ac.createOscillator();
      const gain = ac.createGain();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(220 + Math.random() * 190, t);
      osc.frequency.exponentialRampToValueAtTime(90, t + 0.05);
      gain.gain.setValueAtTime(0.0001, t);
      gain.gain.linearRampToValueAtTime(0.07, t + 0.008);
      gain.gain.exponentialRampToValueAtTime(0.0001, t + 0.065);
      osc.connect(gain);
      gain.connect(ac.destination);
      osc.start(t);
      osc.stop(t + 0.075);
    }
  }

  // 5. 輕微木質點擊
  function playSoftClick() {
    const ac = ensureContext();
    if (!ac) return;
    const now = ac.currentTime;
    const osc = ac.createOscillator();
    const gain = ac.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(440, now);
    osc.frequency.exponentialRampToValueAtTime(220, now + 0.06);
    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.linearRampToValueAtTime(0.06, now + 0.01);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.07);
    osc.connect(gain);
    gain.connect(ac.destination);
    osc.start(now);
    osc.stop(now + 0.08);
  }

  return {
    isMuted,
    toggleMute,
    playTurnBell,
    playStageTransition,
    playWeaknessSting,
    playDiceClatter,
    playSoftClick,
  };
})();
