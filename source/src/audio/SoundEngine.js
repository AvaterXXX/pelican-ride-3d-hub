// Pure Web Audio API Hollywood procedural sound engine
export class SoundEngine {
  constructor() {
    this.ctx = null;
    this.masterGain = null;
    this.muted = false;
    this.initialized = false;

    // Continuous nodes
    this.windGain = null;
    this.windFilter = null;
    this.engineOsc1 = null;
    this.engineOsc2 = null;
    this.engineSub = null;
    this.engineGain = null;
    this.engineFilter = null;
    this.turboGain = null;
    this.turboOsc = null;
    this.screechGain = null;
    this.screechFilter = null;

    this.mode = 'bicycle'; // 'bicycle' | 'car' | 'transition'
    this.bikeTickAccum = 0;
  }

  init() {
    if (this.initialized) {
      if (this.ctx && this.ctx.state === 'suspended') {
        this.ctx.resume().catch(() => {});
      }
      return;
    }
    const AudioCtx = window.AudioContext || window.webkitAudioContext;
    if (!AudioCtx) return;

    this.ctx = new AudioCtx();
    this.masterGain = this.ctx.createGain();
    this.masterGain.gain.value = this.muted ? 0 : 0.42;
    this.masterGain.connect(this.ctx.destination);

    // Create shared noise buffer (2s)
    const bufferSize = this.ctx.sampleRate * 2;
    this.noiseBuffer = this.ctx.createBuffer(1, bufferSize, this.ctx.sampleRate);
    const data = this.noiseBuffer.getChannelData(0);
    for (let i = 0; i < bufferSize; i++) {
      data[i] = Math.random() * 2 - 1;
    }

    // 1. Ocean wind & road rush
    const windSrc = this.ctx.createBufferSource();
    windSrc.buffer = this.noiseBuffer;
    windSrc.loop = true;
    this.windFilter = this.ctx.createBiquadFilter();
    this.windFilter.type = 'bandpass';
    this.windFilter.frequency.value = 320;
    this.windFilter.Q.value = 0.7;
    this.windGain = this.ctx.createGain();
    this.windGain.gain.value = 0.04;
    windSrc.connect(this.windFilter);
    this.windFilter.connect(this.windGain);
    this.windGain.connect(this.masterGain);
    windSrc.start();

    // 2. Supercar V8 dual-oscillator growl + sub bass
    this.engineOsc1 = this.ctx.createOscillator();
    this.engineOsc2 = this.ctx.createOscillator();
    this.engineSub = this.ctx.createOscillator();
    this.engineOsc1.type = 'sawtooth';
    this.engineOsc2.type = 'triangle';
    this.engineSub.type = 'sine';
    this.engineOsc1.frequency.value = 55;
    this.engineOsc2.frequency.value = 82.5;
    this.engineSub.frequency.value = 27.5;

    this.engineFilter = this.ctx.createBiquadFilter();
    this.engineFilter.type = 'lowpass';
    this.engineFilter.frequency.value = 280;
    this.engineFilter.Q.value = 3.2;

    this.engineGain = this.ctx.createGain();
    this.engineGain.gain.value = 0.0001;

    const osc2Gain = this.ctx.createGain();
    osc2Gain.gain.value = 0.65;
    const subGain = this.ctx.createGain();
    subGain.gain.value = 0.9;

    this.engineOsc1.connect(this.engineFilter);
    this.engineOsc2.connect(osc2Gain);
    osc2Gain.connect(this.engineFilter);
    this.engineSub.connect(subGain);
    subGain.connect(this.engineFilter);
    this.engineFilter.connect(this.engineGain);
    this.engineGain.connect(this.masterGain);

    this.engineOsc1.start();
    this.engineOsc2.start();
    this.engineSub.start();

    // 3. Turbo jet / Nitro whine
    this.turboOsc = this.ctx.createOscillator();
    this.turboOsc.type = 'sine';
    this.turboOsc.frequency.value = 600;
    this.turboGain = this.ctx.createGain();
    this.turboGain.gain.value = 0.0001;
    this.turboOsc.connect(this.turboGain);
    this.turboGain.connect(this.masterGain);
    this.turboOsc.start();

    // 4. Tire screech / drift noise
    const screechSrc = this.ctx.createBufferSource();
    screechSrc.buffer = this.noiseBuffer;
    screechSrc.loop = true;
    this.screechFilter = this.ctx.createBiquadFilter();
    this.screechFilter.type = 'bandpass';
    this.screechFilter.frequency.value = 1450;
    this.screechFilter.Q.value = 8.0;
    this.screechGain = this.ctx.createGain();
    this.screechGain.gain.value = 0.0001;
    screechSrc.connect(this.screechFilter);
    this.screechFilter.connect(this.screechGain);
    this.screechGain.connect(this.masterGain);
    screechSrc.start();

    this.initialized = true;
  }

  setMuted(muted) {
    this.muted = muted;
    if (this.masterGain && this.ctx) {
      this.masterGain.gain.setTargetAtTime(muted ? 0 : 0.42, this.ctx.currentTime, 0.06);
    }
  }

  toggleMute() {
    this.setMuted(!this.muted);
    return this.muted;
  }

  update(dt, { mode, speedKmh, rpmNorm = 0, nitro = false, drifting = false, isInterior = false, timeScale = 1 }) {
    if (!this.initialized || !this.ctx || this.ctx.state !== 'running') return;
    const t = this.ctx.currentTime;
    const speedNorm = Math.min(1, Math.max(0, speedKmh / 240));
    const muffle = isInterior ? 0.58 : 1.0;

    // Wind rush scales with speed
    const targetWind = (0.025 + speedNorm * 0.14 + (nitro ? 0.09 : 0)) * muffle;
    this.windGain.gain.setTargetAtTime(targetWind, t, 0.08);
    this.windFilter.frequency.setTargetAtTime((240 + speedNorm * 1400) * Math.max(0.45, timeScale), t, 0.08);

    // Engine sound active in car mode
    if (mode === 'car') {
      const baseHz = (46 + rpmNorm * 115 + (nitro ? 35 : 0)) * Math.max(0.45, timeScale);
      this.engineOsc1.frequency.setTargetAtTime(baseHz, t, 0.05);
      this.engineOsc2.frequency.setTargetAtTime(baseHz * 1.505, t, 0.05);
      this.engineSub.frequency.setTargetAtTime(baseHz * 0.5, t, 0.05);
      this.engineFilter.frequency.setTargetAtTime((260 + rpmNorm * 1150 + (nitro ? 600 : 0)) * muffle, t, 0.06);
      this.engineGain.gain.setTargetAtTime((0.14 + rpmNorm * 0.14) * (isInterior ? 0.78 : 1.0), t, 0.08);
    } else {
      this.engineGain.gain.setTargetAtTime(0.0001, t, 0.12);
    }

    // Turbo / nitro whine
    if (nitro && (mode === 'car' || mode === 'bicycle')) {
      this.turboOsc.frequency.setTargetAtTime((mode === 'car' ? 920 : 1280) * Math.max(0.5, timeScale), t, 0.08);
      this.turboGain.gain.setTargetAtTime(0.06 * muffle, t, 0.06);
    } else {
      this.turboGain.gain.setTargetAtTime(0.0001, t, 0.1);
    }

    // Drift tire screech
    if (drifting && speedKmh > 18) {
      this.screechFilter.frequency.setTargetAtTime((1200 + speedNorm * 650) * Math.max(0.5, timeScale), t, 0.05);
      this.screechGain.gain.setTargetAtTime(0.11 * muffle, t, 0.05);
    } else {
      this.screechGain.gain.setTargetAtTime(0.0001, t, 0.08);
    }

    // Subtle bicycle freewheel ratchet ticks while coasting/pedaling
    if (mode === 'bicycle' && speedKmh > 4) {
      this.bikeTickAccum += dt * (speedKmh * 0.35);
      if (this.bikeTickAccum > 1) {
        this.bikeTickAccum = 0;
        this.playBicycleTick(0.015);
      }
    }
  }

  playBicycleTick(volume = 0.02) {
    if (!this.initialized || !this.ctx || this.muted) return;
    const t = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(2200, t);
    osc.frequency.exponentialRampToValueAtTime(900, t + 0.014);
    g.gain.setValueAtTime(volume, t);
    g.gain.exponentialRampToValueAtTime(0.0001, t + 0.016);
    osc.connect(g);
    g.connect(this.masterGain);
    osc.start(t);
    osc.stop(t + 0.018);
  }

  playBikeBell() {
    this.init();
    if (!this.ctx || this.muted) return;
    const t = this.ctx.currentTime;
    [0, 0.14].forEach((offset) => {
      const osc1 = this.ctx.createOscillator();
      const osc2 = this.ctx.createOscillator();
      const g = this.ctx.createGain();
      osc1.type = 'sine';
      osc2.type = 'sine';
      osc1.frequency.setValueAtTime(2640, t + offset);
      osc2.frequency.setValueAtTime(5295, t + offset);
      g.gain.setValueAtTime(0.16, t + offset);
      g.gain.exponentialRampToValueAtTime(0.0001, t + offset + 0.42);
      osc1.connect(g);
      osc2.connect(g);
      g.connect(this.masterGain);
      osc1.start(t + offset);
      osc2.start(t + offset);
      osc1.stop(t + offset + 0.45);
      osc2.stop(t + offset + 0.45);
    });
  }

  playPelicanSquawk() {
    this.init();
    if (!this.ctx || this.muted) return;
    const t = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const filter = this.ctx.createBiquadFilter();
    const g = this.ctx.createGain();

    osc.type = 'sawtooth';
    osc.frequency.setValueAtTime(340, t);
    osc.frequency.exponentialRampToValueAtTime(520, t + 0.09);
    osc.frequency.exponentialRampToValueAtTime(210, t + 0.28);

    filter.type = 'bandpass';
    filter.frequency.setValueAtTime(850, t);
    filter.Q.value = 3.5;

    g.gain.setValueAtTime(0.001, t);
    g.gain.linearRampToValueAtTime(0.22, t + 0.04);
    g.gain.exponentialRampToValueAtTime(0.0001, t + 0.34);

    osc.connect(filter);
    filter.connect(g);
    g.connect(this.masterGain);
    osc.start(t);
    osc.stop(t + 0.36);
  }

  playCarHorn() {
    this.init();
    if (!this.ctx || this.muted) return;
    const t = this.ctx.currentTime;
    [392, 493.88].forEach((freq) => {
      const osc = this.ctx.createOscillator();
      const filter = this.ctx.createBiquadFilter();
      const g = this.ctx.createGain();
      osc.type = 'sawtooth';
      osc.frequency.setValueAtTime(freq, t);
      filter.type = 'lowpass';
      filter.frequency.value = 1400;
      g.gain.setValueAtTime(0.001, t);
      g.gain.linearRampToValueAtTime(0.14, t + 0.02);
      g.gain.setValueAtTime(0.14, t + 0.26);
      g.gain.exponentialRampToValueAtTime(0.0001, t + 0.38);
      osc.connect(filter);
      filter.connect(g);
      g.connect(this.masterGain);
      osc.start(t);
      osc.stop(t + 0.4);
    });
  }

  playDoorHydraulic(opening = true) {
    this.init();
    if (!this.ctx || this.muted) return;
    const t = this.ctx.currentTime;
    // Pneumatic hiss + mechanical latch thump
    const noise = this.ctx.createBufferSource();
    noise.buffer = this.noiseBuffer;
    const filter = this.ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.setValueAtTime(opening ? 900 : 1400, t);
    filter.frequency.exponentialRampToValueAtTime(opening ? 1900 : 600, t + 0.45);
    filter.Q.value = 2.0;
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(0.001, t);
    g.gain.linearRampToValueAtTime(0.14, t + 0.06);
    g.gain.exponentialRampToValueAtTime(0.0001, t + 0.5);
    noise.connect(filter);
    filter.connect(g);
    g.connect(this.masterGain);
    noise.start(t);
    noise.stop(t + 0.52);

    // Heavy luxury thump when closing
    if (!opening) {
      const thump = this.ctx.createOscillator();
      const tg = this.ctx.createGain();
      thump.type = 'sine';
      thump.frequency.setValueAtTime(115, t + 0.34);
      thump.frequency.exponentialRampToValueAtTime(34, t + 0.55);
      tg.gain.setValueAtTime(0.001, t + 0.34);
      tg.gain.linearRampToValueAtTime(0.38, t + 0.36);
      tg.gain.exponentialRampToValueAtTime(0.0001, t + 0.58);
      thump.connect(tg);
      tg.connect(this.masterGain);
      thump.start(t + 0.34);
      thump.stop(t + 0.6);
    }
  }

  playEngineIgnition() {
    this.init();
    if (!this.ctx || this.muted) return;
    const t = this.ctx.currentTime;
    // Dramatic Hollywood V8 starter bark + rev
    const osc = this.ctx.createOscillator();
    const osc2 = this.ctx.createOscillator();
    const filter = this.ctx.createBiquadFilter();
    const g = this.ctx.createGain();

    osc.type = 'sawtooth';
    osc2.type = 'triangle';
    osc.frequency.setValueAtTime(38, t);
    osc.frequency.exponentialRampToValueAtTime(165, t + 0.25);
    osc.frequency.exponentialRampToValueAtTime(72, t + 0.95);

    osc2.frequency.setValueAtTime(57, t);
    osc2.frequency.exponentialRampToValueAtTime(248, t + 0.25);
    osc2.frequency.exponentialRampToValueAtTime(108, t + 0.95);

    filter.type = 'lowpass';
    filter.frequency.setValueAtTime(300, t);
    filter.frequency.exponentialRampToValueAtTime(1800, t + 0.25);
    filter.frequency.exponentialRampToValueAtTime(480, t + 0.95);

    g.gain.setValueAtTime(0.001, t);
    g.gain.linearRampToValueAtTime(0.36, t + 0.14);
    g.gain.exponentialRampToValueAtTime(0.0001, t + 1.05);

    osc.connect(filter);
    osc2.connect(filter);
    filter.connect(g);
    g.connect(this.masterGain);
    osc.start(t);
    osc2.start(t);
    osc.stop(t + 1.1);
    osc2.stop(t + 1.1);
  }

  playCinematicBoom() {
    this.init();
    if (!this.ctx || this.muted) return;
    const t = this.ctx.currentTime;
    // Inception-style deep sub impact for stunt / bullet-time / transition
    const osc = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(92, t);
    osc.frequency.exponentialRampToValueAtTime(26, t + 0.7);
    g.gain.setValueAtTime(0.32, t);
    g.gain.exponentialRampToValueAtTime(0.0001, t + 0.75);
    osc.connect(g);
    g.connect(this.masterGain);
    osc.start(t);
    osc.stop(t + 0.8);
  }

  playThunder() {
    if (!this.initialized || !this.ctx || this.muted) return;
    const t = this.ctx.currentTime;
    const noise = this.ctx.createBufferSource();
    noise.buffer = this.noiseBuffer;
    const filter = this.ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.setValueAtTime(220, t);
    filter.frequency.exponentialRampToValueAtTime(55, t + 1.8);
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(0.001, t);
    g.gain.linearRampToValueAtTime(0.38, t + 0.08);
    g.gain.exponentialRampToValueAtTime(0.0001, t + 1.9);
    noise.connect(filter);
    filter.connect(g);
    g.connect(this.masterGain);
    noise.start(t);
    noise.stop(t + 1.95);
  }
}
