import { clamp, damp } from './util.js';

export class AudioEngine {
  constructor() {
    this.ctx = null;
    this.ready = false;
    this.muted = false;
    this.engine = null;
    this.engineGain = null;
    this.windGain = null;
  }

  init() {
    if (this.ctx) return;
    try {
      const AC = window.AudioContext || window.webkitAudioContext;
      this.ctx = new AC();
      const ctx = this.ctx;

      this.master = ctx.createGain();
      this.master.gain.value = 0.5;
      this.master.connect(ctx.destination);

      // engine: two detuned saws through a lowpass, plus a sub sine
      this.engineGain = ctx.createGain();
      this.engineGain.gain.value = 0;
      const lp = ctx.createBiquadFilter();
      lp.type = 'lowpass';
      lp.frequency.value = 480;
      lp.Q.value = 4;
      this.engineFilter = lp;
      lp.connect(this.engineGain);
      this.engineGain.connect(this.master);

      const o1 = ctx.createOscillator();
      o1.type = 'sawtooth';
      o1.frequency.value = 48;
      const o2 = ctx.createOscillator();
      o2.type = 'sawtooth';
      o2.frequency.value = 48 * 1.005;
      const o3 = ctx.createOscillator();
      o3.type = 'sine';
      o3.frequency.value = 24;
      const g3 = ctx.createGain(); g3.gain.value = 0.55;
      o1.connect(lp); o2.connect(lp); o3.connect(g3); g3.connect(lp);
      o1.start(); o2.start(); o3.start();
      this.oscs = [o1, o2, o3];

      // wind / tyre noise from a soft noise buffer
      const len = ctx.sampleRate * 2;
      const buf = ctx.createBuffer(1, len, ctx.sampleRate);
      const d = buf.getChannelData(0);
      let last = 0;
      for (let i = 0; i < len; i++) {
        const w = Math.random() * 2 - 1;
        last = (last + 0.02 * w) / 1.02;
        d[i] = last * 3.2;
      }
      this.noise = ctx.createBufferSource();
      this.noise.buffer = buf;
      this.noise.loop = true;
      const bp = ctx.createBiquadFilter();
      bp.type = 'bandpass';
      bp.frequency.value = 620;
      bp.Q.value = 0.7;
      this.windFilter = bp;
      this.windGain = ctx.createGain();
      this.windGain.gain.value = 0.0;
      this.noise.connect(bp);
      bp.connect(this.windGain);
      this.windGain.connect(this.master);
      this.noise.start();

      this.ready = true;
    } catch (e) {
      console.warn('audio unavailable', e);
    }
  }

  resume() {
    this.init();
    if (this.ctx && this.ctx.state === 'suspended') this.ctx.resume();
  }

  setMuted(m) {
    this.muted = m;
    if (this.master) this.master.gain.value = m ? 0 : 0.5;
  }

  setEngine(amount, throttle) {
    if (!this.ready) return;
    const t = this.ctx.currentTime;
    const g = clamp(amount, 0, 1);
    this.engineGain.gain.setTargetAtTime(this.muted ? 0 : 0.055 * (0.25 + g * 0.9), t, 0.12);
    this.engineFilter.frequency.setTargetAtTime(280 + g * 1400 + throttle * 300, t, 0.1);
    this.oscs[0].frequency.setTargetAtTime(42 + g * 88, t, 0.09);
    this.oscs[1].frequency.setTargetAtTime((42 + g * 88) * 1.006, t, 0.09);
    this.oscs[2].frequency.setTargetAtTime(21 + g * 44, t, 0.09);
    this.windGain.gain.setTargetAtTime(this.muted ? 0 : g * 0.035, t, 0.2);
    this.windFilter.frequency.setTargetAtTime(500 + g * 900, t, 0.2);
  }

  blip(freq = 440, dur = 0.1, type = 'sine', gain = 0.12) {
    if (!this.ready || this.muted) return;
    const ctx = this.ctx;
    const t = ctx.currentTime;
    const o = ctx.createOscillator();
    const g = ctx.createGain();
    o.type = type;
    o.frequency.setValueAtTime(freq, t);
    g.gain.setValueAtTime(0, t);
    g.gain.linearRampToValueAtTime(gain, t + 0.01);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    o.connect(g); g.connect(this.master);
    o.start(t); o.stop(t + dur + 0.02);
  }

  click() { this.blip(1200, 0.05, 'square', 0.045); }
  bell() { this.blip(1567, 0.5, 'sine', 0.1); setTimeout(() => this.blip(2349, 0.35, 'sine', 0.06), 90); }
  trumpet() {
    this.blip(392, 0.16, 'sawtooth', 0.07);
    setTimeout(() => this.blip(523, 0.16, 'sawtooth', 0.07), 130);
    setTimeout(() => this.blip(659, 0.3, 'sawtooth', 0.08), 260);
  }
  horn() {
    this.blip(310, 0.42, 'sawtooth', 0.07);
    this.blip(392, 0.42, 'square', 0.035);
    setTimeout(() => {
      this.blip(310, 0.28, 'sawtooth', 0.06);
      this.blip(392, 0.28, 'square', 0.03);
    }, 470);
  }

  whoosh() {
    if (!this.ready || this.muted) return;
    const ctx = this.ctx;
    const t = ctx.currentTime;
    const src = ctx.createBufferSource();
    const len = ctx.sampleRate * 0.9;
    const b = ctx.createBuffer(1, len, ctx.sampleRate);
    const d = b.getChannelData(0);
    for (let i = 0; i < len; i++) d[i] = (Math.random() * 2 - 1) * (1 - i / len);
    src.buffer = b;
    const f = ctx.createBiquadFilter();
    f.type = 'bandpass';
    f.frequency.setValueAtTime(200, t);
    f.frequency.exponentialRampToValueAtTime(2600, t + 0.5);
    f.Q.value = 1.4;
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.12, t);
    g.gain.exponentialRampToValueAtTime(0.001, t + 0.85);
    src.connect(f); f.connect(g); g.connect(this.master);
    src.start(t);
  }

  update() {
    if (this.ctx && this.ctx.state === 'suspended' && this.ready) {
      // no-op; resume is user-driven
    }
  }
}
