// 声音：全部用 WebAudio 实时合成（引擎、风噪、轮胎、铃声、鹈鹕叫、电影配乐与音效）
const mtof = (n) => 440 * Math.pow(2, (n - 69) / 12);
const clamp = (x, a, b) => (x < a ? a : x > b ? b : x);

const CH = (root, notes) => ({ root, notes });
const Dm = CH(38, [50, 57, 62, 65]), Bb = CH(34, [46, 53, 58, 62]), F = CH(41, [53, 57, 60, 65]), C = CH(36, [48, 52, 55, 60]);
const Gm = CH(31, [50, 55, 58, 62]), A = CH(33, [49, 52, 57, 61]);
const PROG_CALM = [Dm, Bb, F, C];
const PROG_CAR = [Dm, Dm, Bb, C, Dm, F, Gm, A];

export class AudioEngine {
  constructor() {
    this.ctx = null;
    this.musicOn = true;
    this.sfxOn = true;
    this.mode = 'bike';
    this.tickAcc = 0;
    this.bar = 0;
    this.nitroOn = false;
  }

  init() {
    if (this.ctx) {
      this.ctx.resume();
      return;
    }
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return;
    const ctx = (this.ctx = new AC());
    this.master = ctx.createGain();
    this.master.gain.value = 0.85;
    const comp = ctx.createDynamicsCompressor();
    comp.threshold.value = -14;
    comp.ratio.value = 5;
    this.master.connect(comp);
    comp.connect(ctx.destination);
    this.sfx = ctx.createGain();
    this.sfx.gain.value = 0.9;
    this.sfx.connect(this.master);
    this.music = ctx.createGain();
    this.music.gain.value = 0;
    this.music.connect(this.master);
    this.hits = ctx.createGain();
    this.hits.gain.value = 0.9;
    this.hits.connect(this.master);
    this.reverb = ctx.createConvolver();
    this.reverb.buffer = this._impulse(3.0, 2.2);
    const rg = ctx.createGain();
    rg.gain.value = 0.45;
    this.reverb.connect(rg);
    rg.connect(this.master);
    this.noiseBuf = this._noise(2.0);
    const curve = new Float32Array(1024);
    for (let i = 0; i < 1024; i++) {
      const x = (i / 1023) * 2 - 1;
      curve[i] = Math.tanh(x * 2.6);
    }
    this.curve = curve;
    const loopNoise = (type, freq, q) => {
      const s = ctx.createBufferSource();
      s.buffer = this.noiseBuf;
      s.loop = true;
      const f = ctx.createBiquadFilter();
      f.type = type;
      f.frequency.value = freq;
      f.Q.value = q;
      const g = ctx.createGain();
      g.gain.value = 0;
      s.connect(f);
      f.connect(g);
      g.connect(this.sfx);
      s.start();
      return { f, g };
    };
    this.wind = loopNoise('bandpass', 500, 0.6);
    this.road = loopNoise('lowpass', 320, 0.7);
    this.skid = loopNoise('bandpass', 1900, 8);
    // 引擎：三个振荡器 → 失真 → 低通
    const osc = (type) => {
      const o = ctx.createOscillator();
      o.type = type;
      o.frequency.value = 40;
      o.start();
      return o;
    };
    this.eo1 = osc('sawtooth');
    this.eo2 = osc('square');
    this.eo3 = osc('sawtooth');
    const sh = ctx.createWaveShaper();
    sh.curve = curve;
    this.engLP = ctx.createBiquadFilter();
    this.engLP.type = 'lowpass';
    this.engLP.frequency.value = 400;
    this.engLP.Q.value = 1;
    this.engG = ctx.createGain();
    this.engG.gain.value = 0;
    [[this.eo1, 0.5], [this.eo2, 0.3], [this.eo3, 0.16]].forEach(([o, v]) => {
      const g = ctx.createGain();
      g.gain.value = v;
      o.connect(g);
      g.connect(sh);
    });
    sh.connect(this.engLP);
    this.engLP.connect(this.engG);
    this.engG.connect(this.sfx);
    this._startMusic();
  }

  _noise(sec) {
    const ctx = this.ctx;
    const b = ctx.createBuffer(1, Math.floor(ctx.sampleRate * sec), ctx.sampleRate);
    const d = b.getChannelData(0);
    for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
    return b;
  }

  _impulse(sec, decay) {
    const ctx = this.ctx;
    const n = Math.floor(ctx.sampleRate * sec);
    const b = ctx.createBuffer(2, n, ctx.sampleRate);
    for (let c = 0; c < 2; c++) {
      const d = b.getChannelData(c);
      for (let i = 0; i < n; i++) d[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / n, decay);
    }
    return b;
  }

  _env(g, t, a, peak, d) {
    g.gain.setValueAtTime(0.0001, t);
    g.gain.linearRampToValueAtTime(peak, t + a);
    g.gain.exponentialRampToValueAtTime(0.0001, t + a + d);
  }

  _tone(freq, t0, dur, type, vol, ratios = [1]) {
    const ctx = this.ctx;
    if (!ctx) return;
    const t = ctx.currentTime + t0;
    ratios.forEach((r, i) => {
      const o = ctx.createOscillator();
      o.type = type;
      o.frequency.value = freq * r;
      const g = ctx.createGain();
      this._env(g, t, 0.004, vol / (i + 1), dur / (1 + i * 0.6));
      o.connect(g);
      g.connect(this.sfx);
      o.start(t);
      o.stop(t + dur + 0.1);
    });
  }

  _burst(t0, dur, type, f0, f1, vol, q = 1, dest) {
    const ctx = this.ctx;
    if (!ctx) return;
    const t = ctx.currentTime + t0;
    const s = ctx.createBufferSource();
    s.buffer = this.noiseBuf;
    s.loop = true;
    const f = ctx.createBiquadFilter();
    f.type = type;
    f.Q.value = q;
    f.frequency.setValueAtTime(f0, t);
    f.frequency.exponentialRampToValueAtTime(Math.max(20, f1), t + dur);
    const g = ctx.createGain();
    this._env(g, t, Math.min(0.02, dur * 0.2), vol, dur);
    s.connect(f);
    f.connect(g);
    g.connect(dest || this.sfx);
    s.start(t, Math.random());
    s.stop(t + dur + 0.1);
  }

  // ---------------- 一次性音效 ----------------
  bell() {
    for (const t0 of [0, 0.17]) this._tone(2093, t0, 0.6, 'sine', 0.13, [1, 2.76, 5.4]);
  }
  tick() {
    this._tone(3400, 0, 0.02, 'square', 0.018);
  }
  squawk() {
    const ctx = this.ctx;
    if (!ctx) return;
    for (const [t0, d] of [[0, 0.2], [0.24, 0.28]]) {
      const t = ctx.currentTime + t0;
      const o = ctx.createOscillator();
      o.type = 'sawtooth';
      o.frequency.setValueAtTime(620, t);
      o.frequency.exponentialRampToValueAtTime(330, t + d);
      const f = ctx.createBiquadFilter();
      f.type = 'bandpass';
      f.frequency.value = 1250;
      f.Q.value = 2.5;
      const g = ctx.createGain();
      this._env(g, t, 0.015, 0.24, d);
      o.connect(f);
      f.connect(g);
      g.connect(this.sfx);
      o.start(t);
      o.stop(t + d + 0.1);
    }
  }
  flap() {
    this._burst(0, 0.22, 'lowpass', 900, 200, 0.25);
  }
  thud() {
    this._tone(70, 0, 0.2, 'sine', 0.4);
    this._burst(0, 0.12, 'lowpass', 500, 120, 0.2);
  }
  door() {
    this._tone(95, 0, 0.16, 'sine', 0.5);
    this._burst(0, 0.1, 'lowpass', 1400, 300, 0.3);
  }
  skidBurst() {
    this._burst(0, 0.9, 'bandpass', 2300, 1500, 0.2, 9);
  }
  whoosh(dur = 0.8, vol = 0.4) {
    this._burst(0, dur, 'bandpass', 300, 2400, vol, 1.2);
  }
  impact(v = 1) {
    this._tone(60, 0, 0.5, 'sine', 0.8 * v);
    this._burst(0, 0.5, 'lowpass', 3000, 200, 0.7 * v);
    this._tone(820, 0, 0.25, 'square', 0.07 * v, [1, 1.47, 2.09]);
  }
  ignition() {
    this._tone(110, 0, 0.55, 'sawtooth', 0.07, [1, 2.02]);
    this._burst(0, 0.55, 'bandpass', 500, 900, 0.12, 3);
    this._burst(0.62, 0.9, 'lowpass', 200, 900, 0.28);
  }
  horn() {
    const ctx = this.ctx;
    if (!ctx) return;
    const t = ctx.currentTime;
    const lp = ctx.createBiquadFilter();
    lp.type = 'lowpass';
    lp.frequency.value = 1600;
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.0001, t);
    g.gain.linearRampToValueAtTime(0.16, t + 0.02);
    g.gain.setValueAtTime(0.16, t + 0.4);
    g.gain.exponentialRampToValueAtTime(0.0001, t + 0.55);
    for (const f of [370, 466]) {
      const o = ctx.createOscillator();
      o.type = 'sawtooth';
      o.frequency.value = f;
      o.connect(lp);
      o.start(t);
      o.stop(t + 0.6);
    }
    lp.connect(g);
    g.connect(this.sfx);
  }
  braam(t0 = 0, root = 36.71, vol = 0.55) {
    const ctx = this.ctx;
    if (!ctx) return;
    const t = ctx.currentTime + t0;
    const lp = ctx.createBiquadFilter();
    lp.type = 'lowpass';
    lp.Q.value = 2;
    lp.frequency.setValueAtTime(2200, t);
    lp.frequency.exponentialRampToValueAtTime(180, t + 1.8);
    const sh = ctx.createWaveShaper();
    sh.curve = this.curve;
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.0001, t);
    g.gain.linearRampToValueAtTime(vol, t + 0.05);
    g.gain.setValueAtTime(vol, t + 0.9);
    g.gain.exponentialRampToValueAtTime(0.0001, t + 2.6);
    for (const [r, v] of [[1, 0.5], [2, 0.4], [3, 0.22], [4.02, 0.12]]) {
      const o = ctx.createOscillator();
      o.type = 'sawtooth';
      o.frequency.value = root * r;
      o.detune.value = (Math.random() - 0.5) * 14;
      const og = ctx.createGain();
      og.gain.value = v;
      o.connect(og);
      og.connect(sh);
      o.start(t);
      o.stop(t + 2.8);
    }
    sh.connect(lp);
    lp.connect(g);
    g.connect(this.hits);
    g.connect(this.reverb);
  }
  riser(dur = 2) {
    const ctx = this.ctx;
    if (!ctx) return;
    const t = ctx.currentTime;
    const s = ctx.createBufferSource();
    s.buffer = this.noiseBuf;
    s.loop = true;
    const f = ctx.createBiquadFilter();
    f.type = 'bandpass';
    f.Q.value = 2.5;
    f.frequency.setValueAtTime(250, t);
    f.frequency.exponentialRampToValueAtTime(5200, t + dur);
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.0001, t);
    g.gain.linearRampToValueAtTime(0.3, t + dur);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur + 0.15);
    s.connect(f);
    f.connect(g);
    g.connect(this.hits);
    s.start(t, Math.random());
    s.stop(t + dur + 0.3);
  }
  hit() {
    this._tone(52, 0, 1.6, 'sine', 0.9);
    this._burst(0, 0.9, 'lowpass', 900, 80, 0.5, 1, this.hits);
  }

  // ---------------- 持续音 ----------------
  update(dt, st) {
    const ctx = this.ctx;
    if (!ctx) return;
    const now = ctx.currentTime;
    const sp = st.speed || 0;
    const w = Math.pow(clamp(sp / 70, 0, 1), 1.3);
    this.wind.g.gain.setTargetAtTime(w * 0.5 + (st.fly ? 0.12 : 0), now, 0.1);
    this.wind.f.frequency.setTargetAtTime(350 + sp * 22, now, 0.1);
    this.road.g.gain.setTargetAtTime(clamp(sp / 45, 0, 1) * (st.car ? 0.22 : 0.07) + (st.rough || 0) * 0.3, now, 0.1);
    this.skid.g.gain.setTargetAtTime((st.skid || 0) * 0.3, now, 0.04);
    if (st.car) {
      const f = 26 + (st.rpm || 900) * 0.0115;
      this.eo1.frequency.setTargetAtTime(f, now, 0.04);
      this.eo2.frequency.setTargetAtTime(f * 0.5, now, 0.04);
      this.eo3.frequency.setTargetAtTime(f * 1.503, now, 0.04);
      this.engLP.frequency.setTargetAtTime(260 + (st.rpm || 900) * 0.22 + (st.throttle || 0) * 500, now, 0.06);
      this.engG.gain.setTargetAtTime(0.09 + (st.throttle || 0) * 0.13 + clamp(sp / 80, 0, 1) * 0.05, now, 0.06);
    } else {
      this.engG.gain.setTargetAtTime(0, now, 0.15);
    }
    if (!st.car && st.coast && sp > 1) {
      this.tickAcc += sp * dt * 1.3;
      if (this.tickAcc >= 1) {
        this.tickAcc = 0;
        this.tick();
      }
    }
    if (st.nitro && !this.nitroOn) {
      this.nitroOn = true;
      this.whoosh(0.9, 0.5);
    }
    if (!st.nitro) this.nitroOn = false;
  }

  // ---------------- 配乐 ----------------
  setMode(m) {
    this.mode = m;
  }
  setMusic(on) {
    this.musicOn = on;
    if (this.ctx) this.music.gain.setTargetAtTime(on ? 0.5 : 0, this.ctx.currentTime, 0.3);
  }
  setSfx(on) {
    this.sfxOn = on;
    if (this.ctx) this.sfx.gain.setTargetAtTime(on ? 0.9 : 0, this.ctx.currentTime, 0.1);
  }
  _startMusic() {
    this.nextBar = this.ctx.currentTime + 0.4;
    this.musicTimer = setInterval(() => this._schedule(), 140);
    this.music.gain.setTargetAtTime(this.musicOn ? 0.5 : 0, this.ctx.currentTime, 1.5);
  }
  _schedule() {
    const ctx = this.ctx;
    if (!ctx || ctx.state !== 'running') return;
    const spb = 60 / (this.mode === 'car' ? 100 : 76) / 4;
    if (this.nextBar < ctx.currentTime - 1) this.nextBar = ctx.currentTime + 0.1;
    while (this.nextBar < ctx.currentTime + 0.5) {
      this._bar(this.bar++, this.nextBar, spb);
      this.nextBar += spb * 16;
    }
  }
  _bar(bar, t, spb) {
    const ctx = this.ctx;
    const prog = this.mode === 'car' ? PROG_CAR : PROG_CALM;
    const ch = prog[bar % prog.length];
    const dur = spb * 16;
    for (const n of ch.notes) this._pad(mtof(n), t, dur * 1.08);
    this._bass(mtof(ch.root), t, dur);
    if (this.mode === 'car') {
      for (let i = 0; i < 16; i++) {
        if (i % 4 === 0) this._tom(t + i * spb, 1);
        else if (i % 4 === 2) this._tom(t + i * spb, 0.55);
        else if (i === 15) this._tom(t + i * spb, 0.4);
        if (i % 2 === 0) this._pluck(mtof(ch.notes[(i / 2) % ch.notes.length] + (i % 8 >= 4 ? 12 : 0)), t + i * spb, 0.06, false);
      }
    } else {
      const pat = [0, -1, -1, 2, -1, -1, 1, -1, -1, 3, -1, -1, 2, -1, -1, -1];
      pat.forEach((p, i) => {
        if (p >= 0) this._pluck(mtof(ch.notes[p] + 12), t + i * spb, 0.07, true);
      });
      if (bar % 4 === 0) this._tom(t, 0.5);
    }
    void ctx;
  }
  _pad(f, t, dur) {
    const ctx = this.ctx;
    const g = ctx.createGain();
    const lp = ctx.createBiquadFilter();
    lp.type = 'lowpass';
    lp.frequency.value = this.mode === 'car' ? 1500 : 950;
    lp.Q.value = 0.5;
    g.gain.setValueAtTime(0.0001, t);
    g.gain.linearRampToValueAtTime(0.05, t + 0.9);
    g.gain.setValueAtTime(0.05, t + dur - 0.3);
    g.gain.linearRampToValueAtTime(0.0001, t + dur + 1.2);
    for (const [mul, det, type, v] of [[1, -7, 'sawtooth', 0.5], [1, 7, 'sawtooth', 0.5], [2, 0, 'triangle', 0.25]]) {
      const o = ctx.createOscillator();
      o.type = type;
      o.frequency.value = f * mul;
      o.detune.value = det;
      const og = ctx.createGain();
      og.gain.value = v;
      o.connect(og);
      og.connect(lp);
      o.start(t);
      o.stop(t + dur + 1.4);
    }
    lp.connect(g);
    g.connect(this.music);
    g.connect(this.reverb);
  }
  _bass(f, t, dur) {
    const ctx = this.ctx;
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.0001, t);
    g.gain.linearRampToValueAtTime(0.2, t + 0.25);
    g.gain.setValueAtTime(0.2, t + dur - 0.4);
    g.gain.linearRampToValueAtTime(0.0001, t + dur + 0.6);
    const lp = ctx.createBiquadFilter();
    lp.type = 'lowpass';
    lp.frequency.value = 190;
    for (const [type, v] of [['sine', 0.8], ['sawtooth', 0.35]]) {
      const o = ctx.createOscillator();
      o.type = type;
      o.frequency.value = f;
      const og = ctx.createGain();
      og.gain.value = v;
      o.connect(og);
      og.connect(lp);
      o.start(t);
      o.stop(t + dur + 0.8);
    }
    lp.connect(g);
    g.connect(this.music);
  }
  _tom(t, vel) {
    const ctx = this.ctx;
    const o = ctx.createOscillator();
    o.type = 'sine';
    o.frequency.setValueAtTime(105, t);
    o.frequency.exponentialRampToValueAtTime(42, t + 0.2);
    const g = ctx.createGain();
    this._env(g, t, 0.004, 0.32 * vel, 0.32);
    o.connect(g);
    g.connect(this.music);
    o.start(t);
    o.stop(t + 0.5);
  }
  _pluck(f, t, vol, soft) {
    const ctx = this.ctx;
    const o = ctx.createOscillator();
    o.type = soft ? 'triangle' : 'square';
    o.frequency.value = f;
    const lp = ctx.createBiquadFilter();
    lp.type = 'lowpass';
    lp.frequency.value = soft ? 2600 : 1700;
    const g = ctx.createGain();
    this._env(g, t, 0.005, vol, 0.4);
    o.connect(lp);
    lp.connect(g);
    g.connect(this.music);
    g.connect(this.reverb);
    o.start(t);
    o.stop(t + 0.6);
  }
}
