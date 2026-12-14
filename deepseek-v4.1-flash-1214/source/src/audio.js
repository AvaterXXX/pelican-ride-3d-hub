import { clamp, lerp } from './utils.js';

/**
 * Tiny fully procedural soundscape: ocean wash, wind, engine drone and a soft
 * cinematic pad. No external audio assets. Off by default; enabled by a click.
 */
export class SoundScape {
  constructor() {
    this.ctx = null;
    this.enabled = false;
    this.ready = false;
    this._buildPromise = null;
  }

  async toggle() {
    if (!this.ctx) await this._build();
    if (!this.ctx) return false;
    if (this.enabled) {
      this.enabled = false;
      this.ctx.suspend?.();
      return false;
    }
    this.enabled = true;
    try { await this.ctx.resume(); } catch { /* ignore */ }
    if (this.master) this.master.gain.setTargetAtTime(0.55, this.ctx.currentTime, 0.25);
    return true;
  }

  async _build() {
    if (this._buildPromise) return this._buildPromise;
    this._buildPromise = (async () => {
      const AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return;
      const ctx = new AC();
      this.ctx = ctx;
      const master = ctx.createGain();
      master.gain.value = 0.0;
      master.connect(ctx.destination);
      this.master = master;

      // shared noise buffer
      const seconds = 2;
      const buffer = ctx.createBuffer(1, ctx.sampleRate * seconds, ctx.sampleRate);
      const data = buffer.getChannelData(0);
      let last = 0;
      for (let i = 0; i < data.length; i++) {
        const white = Math.random() * 2 - 1;
        last = last * 0.985 + white * 0.015;
        data[i] = white * 0.55 + last * 2.4;
      }
      const makeNoise = () => {
        const src = ctx.createBufferSource();
        src.buffer = buffer;
        src.loop = true;
        src.start();
        return src;
      };

      // ---- ocean wash ----
      const oceanSrc = makeNoise();
      const oceanFilter = ctx.createBiquadFilter();
      oceanFilter.type = 'lowpass';
      oceanFilter.frequency.value = 420;
      oceanFilter.Q.value = 0.3;
      const oceanGain = ctx.createGain();
      oceanGain.gain.value = 0.055;
      oceanSrc.connect(oceanFilter).connect(oceanGain).connect(master);
      // slow amplitude swell for waves
      const swell = ctx.createOscillator();
      swell.frequency.value = 0.11;
      const swellGain = ctx.createGain();
      swellGain.gain.value = 0.022;
      swell.connect(swellGain).connect(oceanGain.gain);
      swell.start();
      this.oceanGain = oceanGain;

      // ---- wind ----
      const windSrc = makeNoise();
      const windFilter = ctx.createBiquadFilter();
      windFilter.type = 'bandpass';
      windFilter.frequency.value = 850;
      windFilter.Q.value = 0.45;
      const windGain = ctx.createGain();
      windGain.gain.value = 0.0001;
      windSrc.connect(windFilter).connect(windGain).connect(master);
      this.windGain = windGain;
      this.windFilter = windFilter;

      // ---- engine ----
      const engineGain = ctx.createGain();
      engineGain.gain.value = 0.0001;
      const engineFilter = ctx.createBiquadFilter();
      engineFilter.type = 'lowpass';
      engineFilter.frequency.value = 380;
      engineFilter.Q.value = 0.8;
      const engineOscs = [];
      const engineSpecs = [
        { type: 'sawtooth', mul: 1.0, gain: 0.38 },
        { type: 'square', mul: 2.01, gain: 0.13 },
        { type: 'sawtooth', mul: 0.5, gain: 0.30 },
        { type: 'triangle', mul: 3.02, gain: 0.07 },
      ];
      for (const spec of engineSpecs) {
        const o = ctx.createOscillator();
        o.type = spec.type;
        o.frequency.value = 42 * spec.mul;
        const g = ctx.createGain();
        g.gain.value = spec.gain;
        o.connect(g).connect(engineFilter);
        o.start();
        engineOscs.push({ osc: o, spec });
      }
      engineFilter.connect(engineGain).connect(master);
      this.engineGain = engineGain;
      this.engineFilter = engineFilter;
      this.engineOscs = engineOscs;

      // ---- soft cinematic pad ----
      const padGain = ctx.createGain();
      padGain.gain.value = 0.018;
      const padFilter = ctx.createBiquadFilter();
      padFilter.type = 'lowpass';
      padFilter.frequency.value = 520;
      padGain.connect(master);
      for (const [freq, gain, type] of [[55, 0.32, 'sine'], [82.41, 0.20, 'triangle'], [110.0, 0.18, 'sine'], [164.81, 0.08, 'sine']]) {
        const o = ctx.createOscillator();
        o.type = type;
        o.frequency.value = freq;
        const g = ctx.createGain();
        g.gain.value = gain;
        o.connect(g).connect(padFilter);
        o.start();
      }
      padFilter.connect(padGain);
      const lfo = ctx.createOscillator();
      lfo.frequency.value = 0.07;
      const lfoGain = ctx.createGain();
      lfoGain.gain.value = 140;
      lfo.connect(lfoGain).connect(padFilter.frequency);
      lfo.start();
      this.padGain = padGain;

      this.ready = true;
    })();
    return this._buildPromise;
  }

  /** Call every frame. speed in m/s, engine fraction 0..1, phase 'bike'|'car'|'transition'. */
  update(dt, { phase, speed, style, boost = 0, engine = 0 }) {
    if (!this.ready || !this.enabled || !this.ctx) return;
    const t = this.ctx.currentTime;
    const sn = clamp(Math.abs(speed) / 42, 0, 1);
    // wind follows speed
    this.windGain.gain.setTargetAtTime(lerp(0.012, 0.11, Math.pow(sn, 0.8)) + (phase === 'bike' ? 0.02 * clamp(Math.abs(speed) / 9, 0, 1) : 0), t, 0.35);
    this.windFilter.frequency.setTargetAtTime(lerp(520, 1900, sn), t, 0.4);
    this.oceanGain.gain.setTargetAtTime(phase === 'car' ? 0.035 : 0.065, t, 0.8);
    // engine only in car phase
    const eng = (phase === 'car' || engine > 0) ? clamp(engine, 0, 1) : 0;
    const rpm = eng > 0 ? 0.16 + sn * 0.84 : 0;
    this.engineGain.gain.setTargetAtTime(eng * (0.055 + 0.06 * sn + 0.04 * boost), t, 0.18);
    this.engineFilter.frequency.setTargetAtTime(260 + rpm * 900 + boost * 300, t, 0.25);
    const base = 36 + rpm * 92 + boost * 14;
    for (const { osc, spec } of this.engineOscs) {
      osc.frequency.setTargetAtTime(base * spec.mul, t, 0.16);
    }
    this.padGain.gain.setTargetAtTime(phase === 'car' ? 0.026 : 0.018, t, 1.2);
  }
}
