import { clamp } from './utils.js';

export class AudioEngine {
  constructor() {
    this.ctx = null;
    this.master = null;
    this.muted = false;
    this.ambient = null;
    this.depthFilter = null;
    this.lastHeartbeat = 0;
  }

  init() {
    if (this.ctx) {
      if (this.ctx.state === 'suspended') this.ctx.resume().catch(() => {});
      return;
    }
    try {
      const AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return;
      this.ctx = new AC();
      this.master = this.ctx.createGain();
      this.master.gain.value = this.muted ? 0 : 0.72;
      this.master.connect(this.ctx.destination);
      this.noiseBuf = this._makeNoise(3.0);
      this._startAmbient();
    } catch (e) {
      this.ctx = null;
    }
  }

  setMuted(muted) {
    this.muted = muted;
    if (this.master && this.ctx) {
      this.master.gain.setTargetAtTime(muted ? 0 : 0.72, this.ctx.currentTime, 0.05);
    }
  }

  _makeNoise(seconds) {
    const len = Math.floor(this.ctx.sampleRate * seconds);
    const buf = this.ctx.createBuffer(1, len, this.ctx.sampleRate);
    const d = buf.getChannelData(0);
    let last = 0;
    for (let i = 0; i < len; i++) {
      const white = Math.random() * 2 - 1;
      last = (last + 0.035 * white) / 1.035;
      d[i] = last * 4.2 + white * 0.12;
    }
    return buf;
  }

  _noiseSrc() {
    const s = this.ctx.createBufferSource();
    s.buffer = this.noiseBuf;
    s.loop = true;
    s.loopStart = 0;
    s.loopEnd = this.noiseBuf.duration;
    return s;
  }

  _startAmbient() {
    if (!this.ctx || this.ambient) return;
    const ctx = this.ctx;
    const t = ctx.currentTime;
    // deep underwater rumble
    const low = ctx.createBiquadFilter();
    low.type = 'lowpass';
    low.frequency.value = 360;
    low.Q.value = 0.4;
    const lowGain = ctx.createGain();
    lowGain.gain.value = 0.42;
    const src = this._noiseSrc();
    src.connect(low).connect(lowGain).connect(this.master);
    src.start();
    this.depthFilter = low;

    // slow swell LFO
    const lfo = ctx.createOscillator();
    lfo.frequency.value = 0.075;
    const lfoGain = ctx.createGain();
    lfoGain.gain.value = 0.12;
    lfo.connect(lfoGain).connect(lowGain.gain);
    lfo.start();

    // water hiss / bubbles
    const band = ctx.createBiquadFilter();
    band.type = 'bandpass';
    band.frequency.value = 780;
    band.Q.value = 0.55;
    const hissGain = ctx.createGain();
    hissGain.gain.value = 0.028;
    const src2 = this._noiseSrc();
    src2.playbackRate.value = 0.9;
    src2.connect(band).connect(hissGain).connect(this.master);
    src2.start();
    const lfo2 = ctx.createOscillator();
    lfo2.frequency.value = 0.11;
    const lfo2g = ctx.createGain();
    lfo2g.gain.value = 0.012;
    lfo2.connect(lfo2g).connect(hissGain.gain);
    lfo2.start();

    // distant whale-like moan, very subtle
    const drone = ctx.createOscillator();
    drone.type = 'sine';
    drone.frequency.value = 58;
    const droneGain = ctx.createGain();
    droneGain.gain.value = 0.035;
    const vib = ctx.createOscillator();
    vib.frequency.value = 0.09;
    const vibG = ctx.createGain();
    vibG.gain.value = 1.8;
    vib.connect(vibG).connect(drone.frequency);
    drone.connect(droneGain).connect(this.master);
    drone.start();
    vib.start();

    this.ambient = { src, src2, master: lowGain };
  }

  setDepth(depth) {
    if (!this.ctx || !this.depthFilter) return;
    const f = clamp(560 - depth * 28, 170, 560);
    this.depthFilter.frequency.setTargetAtTime(f, this.ctx.currentTime, 0.4);
  }

  _env(gainNode, t0, peak, attack, decay) {
    const g = gainNode.gain;
    g.cancelScheduledValues(t0);
    g.setValueAtTime(0.0001, t0);
    g.exponentialRampToValueAtTime(Math.max(0.0002, peak), t0 + attack);
    g.exponentialRampToValueAtTime(0.0001, t0 + attack + decay);
  }

  noiseBurst({ dur = 0.2, type = 'bandpass', f0 = 1200, f1 = 400, q = 0.8, gain = 0.3, when = 0, rate = 1 }) {
    if (!this.ctx) return;
    const ctx = this.ctx;
    const t0 = ctx.currentTime + when;
    const src = this._noiseSrc();
    src.playbackRate.value = rate;
    const filt = ctx.createBiquadFilter();
    filt.type = type;
    filt.Q.value = q;
    filt.frequency.setValueAtTime(f0, t0);
    filt.frequency.exponentialRampToValueAtTime(Math.max(20, f1), t0 + dur);
    const g = ctx.createGain();
    g.gain.value = 0.0001;
    this._env(g, t0, gain, 0.008, dur);
    src.connect(filt).connect(g).connect(this.master);
    src.start(t0, Math.random() * 2);
    src.stop(t0 + dur + 0.08);
  }

  tone({ type = 'sine', f0 = 440, f1 = f0, dur = 0.2, gain = 0.2, when = 0, attack = 0.006 }) {
    if (!this.ctx) return;
    const ctx = this.ctx;
    const t0 = ctx.currentTime + when;
    const osc = ctx.createOscillator();
    osc.type = type;
    osc.frequency.setValueAtTime(f0, t0);
    if (f1 !== f0) osc.frequency.exponentialRampToValueAtTime(Math.max(20, f1), t0 + dur);
    const g = ctx.createGain();
    g.gain.value = 0.0001;
    this._env(g, t0, gain, attack, dur);
    osc.connect(g).connect(this.master);
    osc.start(t0);
    osc.stop(t0 + dur + 0.08);
  }

  uiClick() {
    this.tone({ type: 'triangle', f0: 660, f1: 880, dur: 0.06, gain: 0.09 });
  }

  shot() {
    this.noiseBurst({ dur: 0.22, type: 'bandpass', f0: 2100, f1: 280, q: 1.1, gain: 0.55, rate: 1.4 });
    this.tone({ type: 'sine', f0: 160, f1: 52, dur: 0.16, gain: 0.4 });
  }

  reload() {
    this.noiseBurst({ dur: 0.05, type: 'bandpass', f0: 2400, f1: 1600, q: 2, gain: 0.16, when: 0.02 });
    this.noiseBurst({ dur: 0.06, type: 'bandpass', f0: 1800, f1: 900, q: 2.2, gain: 0.2, when: 0.34 });
    this.tone({ type: 'triangle', f0: 520, f1: 760, dur: 0.07, gain: 0.09, when: 0.36 });
    this.noiseBurst({ dur: 0.05, type: 'bandpass', f0: 3200, f1: 2200, q: 2.5, gain: 0.14, when: 0.7 });
  }

  hit(big = false) {
    this.noiseBurst({ dur: 0.16, type: 'lowpass', f0: 600, f1: 120, q: 0.7, gain: big ? 0.5 : 0.34 });
    this.tone({ type: 'sine', f0: big ? 120 : 150, f1: 42, dur: 0.2, gain: big ? 0.5 : 0.3 });
  }

  catchFish(points = 30, combo = 1) {
    const base = 460 + Math.min(combo, 6) * 55;
    this.tone({ type: 'triangle', f0: base, f1: base, dur: 0.16, gain: 0.16, when: 0.05 });
    this.tone({ type: 'triangle', f0: base * 1.5, f1: base * 1.5, dur: 0.22, gain: 0.14, when: 0.13 });
    if (points >= 100) {
      this.tone({ type: 'sine', f0: base * 2, f1: base * 2, dur: 0.34, gain: 0.13, when: 0.22 });
      this.noiseBurst({ dur: 0.4, type: 'bandpass', f0: 900, f1: 2200, q: 0.6, gain: 0.1, when: 0.06 });
    }
  }

  wound() {
    this.tone({ type: 'triangle', f0: 220, f1: 150, dur: 0.16, gain: 0.16 });
    this.noiseBurst({ dur: 0.12, type: 'bandpass', f0: 500, f1: 260, q: 1, gain: 0.2 });
  }

  miss() {
    this.noiseBurst({ dur: 0.14, type: 'bandpass', f0: 700, f1: 300, q: 0.8, gain: 0.12 });
  }

  deter() {
    this.tone({ type: 'triangle', f0: 300, f1: 180, dur: 0.2, gain: 0.2 });
    this.noiseBurst({ dur: 0.18, type: 'bandpass', f0: 420, f1: 220, q: 1.4, gain: 0.25 });
  }

  sharkAlert() {
    this.tone({ type: 'sawtooth', f0: 74, f1: 56, dur: 0.6, gain: 0.1, attack: 0.12 });
    this.tone({ type: 'sine', f0: 110, f1: 82, dur: 0.5, gain: 0.1, attack: 0.1, when: 0.05 });
  }

  bite() {
    this.noiseBurst({ dur: 0.42, type: 'lowpass', f0: 900, f1: 90, q: 0.6, gain: 0.75 });
    this.tone({ type: 'sawtooth', f0: 130, f1: 38, dur: 0.5, gain: 0.4 });
    this.tone({ type: 'sine', f0: 62, f1: 34, dur: 0.7, gain: 0.45, when: 0.04 });
  }

  surface() {
    this.noiseBurst({ dur: 0.7, type: 'bandpass', f0: 420, f1: 1300, q: 0.7, gain: 0.32, attack: 0.15 });
    this.noiseBurst({ dur: 0.5, type: 'highpass', f0: 1600, f1: 900, q: 0.5, gain: 0.1, when: 0.22 });
  }

  gasp() {
    this.noiseBurst({ dur: 0.34, type: 'bandpass', f0: 900, f1: 520, q: 1.2, gain: 0.15, attack: 0.04 });
  }

  bubble() {
    for (let i = 0; i < 3; i++) {
      const f = 500 + Math.random() * 500;
      this.tone({ type: 'sine', f0: f, f1: f * 1.8, dur: 0.07, gain: 0.035, when: i * 0.05 + Math.random() * 0.03 });
    }
  }

  heartbeat(intensity = 1) {
    if (!this.ctx) return;
    const now = this.ctx.currentTime;
    if (now - this.lastHeartbeat < 0.55) return;
    this.lastHeartbeat = now;
    this.tone({ type: 'sine', f0: 62, f1: 44, dur: 0.13, gain: 0.24 * intensity, attack: 0.015 });
    this.tone({ type: 'sine', f0: 54, f1: 40, dur: 0.16, gain: 0.18 * intensity, when: 0.17, attack: 0.015 });
  }

  victory() {
    const notes = [392, 523, 659, 784];
    notes.forEach((f, i) => {
      this.tone({ type: 'triangle', f0: f, f1: f, dur: 0.5, gain: 0.12, when: 0.08 + i * 0.13 });
      this.tone({ type: 'sine', f0: f * 2, f1: f * 2, dur: 0.4, gain: 0.05, when: 0.08 + i * 0.13 });
    });
  }

  defeat() {
    this.tone({ type: 'sine', f0: 220, f1: 110, dur: 0.9, gain: 0.2, attack: 0.05 });
    this.tone({ type: 'triangle', f0: 165, f1: 82, dur: 1.1, gain: 0.12, attack: 0.08, when: 0.12 });
  }
}
