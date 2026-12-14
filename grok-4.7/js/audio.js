(function () {
  window.PelicanCinema = window.PelicanCinema || {};

  class CinemaAudio {
    constructor() {
      this.ctx = null;
      this.enabled = false;
      this.initialized = false;
      this.masterGain = null;
      this.windGain = null;
      this.windFilter = null;
      this.engineGain = null;
      this.engineOsc1 = null;
      this.engineOsc2 = null;
      this.engineFilter = null;
      this.screechGain = null;
      this.lastClickTime = 0;
    }

    init() {
      if (this.initialized) return;
      const AudioCtx = window.AudioContext || window.webkitAudioContext;
      if (!AudioCtx) return;
      try {
        this.ctx = new AudioCtx();
        this.masterGain = this.ctx.createGain();
        this.masterGain.gain.value = 0.0;
        this.masterGain.connect(this.ctx.destination);

        // White noise buffer for wind / nitro / tire screech
        const bufSize = this.ctx.sampleRate * 2;
        const noiseBuf = this.ctx.createBuffer(1, bufSize, this.ctx.sampleRate);
        const data = noiseBuf.getChannelData(0);
        for (let i = 0; i < bufSize; i++) {
          data[i] = Math.random() * 2 - 1;
        }

        // Wind rush loop
        const windSrc = this.ctx.createBufferSource();
        windSrc.buffer = noiseBuf;
        windSrc.loop = true;
        this.windFilter = this.ctx.createBiquadFilter();
        this.windFilter.type = 'bandpass';
        this.windFilter.frequency.value = 320;
        this.windFilter.Q.value = 0.8;
        this.windGain = this.ctx.createGain();
        this.windGain.gain.value = 0.0;
        windSrc.connect(this.windFilter);
        this.windFilter.connect(this.windGain);
        this.windGain.connect(this.masterGain);
        windSrc.start();

        // Tire screech loop
        const screechSrc = this.ctx.createBufferSource();
        screechSrc.buffer = noiseBuf;
        screechSrc.loop = true;
        const screechFilter = this.ctx.createBiquadFilter();
        screechFilter.type = 'bandpass';
        screechFilter.frequency.value = 1850;
        screechFilter.Q.value = 9.0;
        this.screechGain = this.ctx.createGain();
        this.screechGain.gain.value = 0.0;
        screechSrc.connect(screechFilter);
        screechFilter.connect(this.screechGain);
        this.screechGain.connect(this.masterGain);
        screechSrc.start();

        // Supercar V10 twin-oscillator engine synth
        this.engineOsc1 = this.ctx.createOscillator();
        this.engineOsc2 = this.ctx.createOscillator();
        this.engineOsc1.type = 'sawtooth';
        this.engineOsc2.type = 'triangle';
        this.engineOsc1.frequency.value = 55;
        this.engineOsc2.frequency.value = 110.5;

        this.engineFilter = this.ctx.createBiquadFilter();
        this.engineFilter.type = 'lowpass';
        this.engineFilter.frequency.value = 260;
        this.engineFilter.Q.value = 3.2;

        this.engineGain = this.ctx.createGain();
        this.engineGain.gain.value = 0.0;

        this.engineOsc1.connect(this.engineFilter);
        this.engineOsc2.connect(this.engineFilter);
        this.engineFilter.connect(this.engineGain);
        this.engineGain.connect(this.masterGain);
        this.engineOsc1.start();
        this.engineOsc2.start();

        this.initialized = true;
      } catch (err) {
        console.warn('WebAudio init skipped:', err);
      }
    }

    setEnabled(flag) {
      if (flag && !this.initialized) {
        this.init();
      }
      this.enabled = flag;
      if (this.ctx && this.masterGain) {
        if (flag && this.ctx.state === 'suspended') {
          this.ctx.resume().catch(() => {});
        }
        const now = this.ctx.currentTime;
        this.masterGain.gain.cancelScheduledValues(now);
        this.masterGain.gain.setTargetAtTime(flag ? 0.32 : 0.0, now, 0.08);
      }
    }

    updateContinuous(params) {
      if (!this.initialized || !this.enabled || !this.ctx) return;
      const now = this.ctx.currentTime;
      const speedNorm = Math.min(1, (params.speedKmh || 0) / 260);
      const isCar = params.mode === 'car';
      const boosting = !!params.boosting;
      const drifting = !!params.drifting;

      // Wind sound
      const windLevel = Math.min(0.28, 0.02 + speedNorm * 0.16 + (boosting ? 0.09 : 0));
      this.windGain.gain.setTargetAtTime(windLevel, now, 0.08);
      this.windFilter.frequency.setTargetAtTime(220 + speedNorm * 900 + (boosting ? 450 : 0), now, 0.08);

      // Car engine sound
      if (isCar) {
        const rpm = params.rpm || 0.2;
        const baseFreq = 46 + rpm * 125 + (boosting ? 28 : 0);
        this.engineOsc1.frequency.setTargetAtTime(baseFreq, now, 0.05);
        this.engineOsc2.frequency.setTargetAtTime(baseFreq * 1.98, now, 0.05);
        this.engineFilter.frequency.setTargetAtTime(240 + rpm * 1100 + (boosting ? 500 : 0), now, 0.06);
        this.engineGain.gain.setTargetAtTime(0.16 + rpm * 0.14, now, 0.08);
      } else {
        this.engineGain.gain.setTargetAtTime(0.0, now, 0.12);
      }

      // Tire screech
      this.screechGain.gain.setTargetAtTime(drifting ? 0.095 : 0.0, now, 0.06);

      // Subtle bike freehub ticking when cruising
      if (!isCar && params.speedKmh > 6 && now - this.lastClickTime > Math.max(0.05, 0.22 - speedNorm * 0.3)) {
        this.lastClickTime = now;
        this.playBikeTick();
      }
    }

    playBikeTick() {
      if (!this.initialized || !this.enabled || !this.ctx) return;
      const now = this.ctx.currentTime;
      const osc = this.ctx.createOscillator();
      const g = this.ctx.createGain();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(1600, now);
      osc.frequency.exponentialRampToValueAtTime(520, now + 0.018);
      g.gain.setValueAtTime(0.018, now);
      g.gain.exponentialRampToValueAtTime(0.0001, now + 0.02);
      osc.connect(g);
      g.connect(this.masterGain);
      osc.start(now);
      osc.stop(now + 0.025);
    }

    playPelicanSquawk() {
      if (!this.initialized || !this.enabled || !this.ctx) return;
      const now = this.ctx.currentTime;
      const osc = this.ctx.createOscillator();
      const filter = this.ctx.createBiquadFilter();
      const g = this.ctx.createGain();
      osc.type = 'sawtooth';
      osc.frequency.setValueAtTime(340, now);
      osc.frequency.exponentialRampToValueAtTime(560, now + 0.09);
      osc.frequency.exponentialRampToValueAtTime(240, now + 0.32);

      filter.type = 'bandpass';
      filter.frequency.setValueAtTime(920, now);
      filter.Q.value = 3.5;

      g.gain.setValueAtTime(0.001, now);
      g.gain.linearRampToValueAtTime(0.24, now + 0.04);
      g.gain.exponentialRampToValueAtTime(0.001, now + 0.35);

      osc.connect(filter);
      filter.connect(g);
      g.connect(this.masterGain);
      osc.start(now);
      osc.stop(now + 0.36);
    }

    playCarHorn() {
      if (!this.initialized || !this.enabled || !this.ctx) return;
      const now = this.ctx.currentTime;
      [392, 493.88].forEach((freq) => {
        const osc = this.ctx.createOscillator();
        const g = this.ctx.createGain();
        osc.type = 'sawtooth';
        osc.frequency.value = freq;
        const filt = this.ctx.createBiquadFilter();
        filt.type = 'lowpass';
        filt.frequency.value = 1400;
        g.gain.setValueAtTime(0.001, now);
        g.gain.linearRampToValueAtTime(0.14, now + 0.03);
        g.gain.setValueAtTime(0.14, now + 0.28);
        g.gain.exponentialRampToValueAtTime(0.001, now + 0.38);
        osc.connect(filt);
        filt.connect(g);
        g.connect(this.masterGain);
        osc.start(now);
        osc.stop(now + 0.4);
      });
    }

    playIgnitionRoar() {
      if (!this.initialized || !this.enabled || !this.ctx) return;
      const now = this.ctx.currentTime;
      const osc = this.ctx.createOscillator();
      const g = this.ctx.createGain();
      const f = this.ctx.createBiquadFilter();
      osc.type = 'sawtooth';
      osc.frequency.setValueAtTime(42, now);
      osc.frequency.exponentialRampToValueAtTime(165, now + 0.35);
      osc.frequency.exponentialRampToValueAtTime(68, now + 0.95);
      f.type = 'lowpass';
      f.frequency.setValueAtTime(220, now);
      f.frequency.exponentialRampToValueAtTime(1600, now + 0.35);
      f.frequency.exponentialRampToValueAtTime(340, now + 0.95);
      g.gain.setValueAtTime(0.01, now);
      g.gain.linearRampToValueAtTime(0.32, now + 0.12);
      g.gain.exponentialRampToValueAtTime(0.001, now + 1.0);
      osc.connect(f);
      f.connect(g);
      g.connect(this.masterGain);
      osc.start(now);
      osc.stop(now + 1.02);
    }

    playDoorServo(closing) {
      if (!this.initialized || !this.enabled || !this.ctx) return;
      const now = this.ctx.currentTime;
      const osc = this.ctx.createOscillator();
      const g = this.ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(closing ? 520 : 280, now);
      osc.frequency.exponentialRampToValueAtTime(closing ? 140 : 620, now + 0.45);
      g.gain.setValueAtTime(0.001, now);
      g.gain.linearRampToValueAtTime(0.09, now + 0.08);
      g.gain.exponentialRampToValueAtTime(0.001, now + 0.5);
      osc.connect(g);
      g.connect(this.masterGain);
      osc.start(now);
      osc.stop(now + 0.52);
    }
  }

  window.PelicanCinema.CinemaAudio = CinemaAudio;
})();
