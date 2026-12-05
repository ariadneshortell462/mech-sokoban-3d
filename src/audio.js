// 音效：全部用 WebAudio 现场合成（无任何音频文件）
export class Sfx {
  constructor() {
    this.ctx = null;
    this.muted = false;
    this.master = null;
    this.noiseBuf = null;
    this.ambientOn = false;
  }

  ensure() {
    if (!this.ctx) {
      const AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return false;
      this.ctx = new AC();
      const comp = this.ctx.createDynamicsCompressor();
      comp.threshold.value = -14;
      comp.ratio.value = 6;
      this.master = this.ctx.createGain();
      this.master.gain.value = this.muted ? 0 : 0.55;
      this.master.connect(comp);
      comp.connect(this.ctx.destination);
      const len = this.ctx.sampleRate * 1.5;
      this.noiseBuf = this.ctx.createBuffer(1, len, this.ctx.sampleRate);
      const d = this.noiseBuf.getChannelData(0);
      for (let i = 0; i < len; i++) d[i] = Math.random() * 2 - 1;
    }
    if (this.ctx.state === 'suspended') this.ctx.resume();
    if (!this.ambientOn) this.startAmbient();
    return true;
  }

  setMuted(m) {
    this.muted = m;
    if (this.master) this.master.gain.setTargetAtTime(m ? 0 : 0.55, this.ctx.currentTime, 0.03);
  }

  tone(freq, dur, { type = 'sine', gain = 0.2, when = 0, to = null, attack = 0.004 } = {}) {
    if (!this.ctx) return;
    const t = this.ctx.currentTime + when;
    const o = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    o.type = type;
    o.frequency.setValueAtTime(freq, t);
    if (to) o.frequency.exponentialRampToValueAtTime(to, t + dur);
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(gain, t + attack);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    o.connect(g);
    g.connect(this.master);
    o.start(t);
    o.stop(t + dur + 0.02);
  }

  noise(dur, { type = 'bandpass', f0 = 1000, f1 = null, q = 1, gain = 0.2, when = 0, attack = 0.005 } = {}) {
    if (!this.ctx) return;
    const t = this.ctx.currentTime + when;
    const src = this.ctx.createBufferSource();
    src.buffer = this.noiseBuf;
    src.loop = true;
    const f = this.ctx.createBiquadFilter();
    f.type = type;
    f.Q.value = q;
    f.frequency.setValueAtTime(f0, t);
    if (f1) f.frequency.exponentialRampToValueAtTime(f1, t + dur);
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(gain, t + attack);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    src.connect(f);
    f.connect(g);
    g.connect(this.master);
    src.start(t, Math.random());
    src.stop(t + dur + 0.02);
  }

  startAmbient() {
    this.ambientOn = true;
    const c = this.ctx;
    const g = c.createGain();
    g.gain.value = 0.045;
    const lp = c.createBiquadFilter();
    lp.type = 'lowpass';
    lp.frequency.value = 170;
    for (const f of [55, 55.6, 82.4]) {
      const o = c.createOscillator();
      o.type = 'sawtooth';
      o.frequency.value = f;
      o.connect(lp);
      o.start();
    }
    lp.connect(g);
    g.connect(this.master);
    // 齿轮滴答
    const tick = () => {
      if (!this.ctx) return;
      if (!this.muted && this.ctx.state === 'running') {
        this.noise(0.03, { type: 'highpass', f0: 3200, gain: 0.018 });
      }
      this._tickTimer = setTimeout(tick, 520 + Math.random() * 60);
    };
    tick();
  }

  step() {
    this.tone(95, 0.09, { to: 48, gain: 0.2 });
    this.noise(0.04, { type: 'highpass', f0: 2400, gain: 0.05 });
    this.tone(1400, 0.03, { type: 'square', gain: 0.012, when: 0.02 });
  }

  push() {
    this.noise(0.3, { type: 'bandpass', f0: 900, f1: 260, q: 1.4, gain: 0.2 });
    this.tone(70, 0.22, { to: 42, gain: 0.26, when: 0.16 });
    this.noise(0.1, { type: 'lowpass', f0: 500, gain: 0.18, when: 0.17 });
    this.tone(180, 0.08, { type: 'sawtooth', gain: 0.05, when: 0.02, to: 120 });
  }

  bump() {
    for (const [f, g] of [[412, 0.13], [731, 0.1], [1187, 0.07], [1873, 0.05]]) {
      this.tone(f, 0.28, { type: 'triangle', gain: g });
    }
    this.noise(0.07, { type: 'lowpass', f0: 900, gain: 0.22 });
  }

  lock() {
    for (let i = 0; i < 3; i++) this.noise(0.025, { type: 'highpass', f0: 2600, gain: 0.14, when: i * 0.055 });
    this.tone(880, 0.5, { gain: 0.13, when: 0.16 });
    this.tone(1318.5, 0.6, { gain: 0.1, when: 0.22 });
    this.tone(1760, 0.7, { gain: 0.05, when: 0.28 });
    this.noise(0.5, { type: 'highpass', f0: 3000, gain: 0.05, when: 0.16 });
  }

  unlock() {
    this.tone(660, 0.1, { type: 'triangle', gain: 0.09 });
    this.tone(440, 0.14, { type: 'triangle', gain: 0.09, when: 0.08 });
  }

  undo() {
    this.noise(0.16, { type: 'bandpass', f0: 300, f1: 1500, q: 2, gain: 0.12 });
    this.tone(520, 0.1, { type: 'square', gain: 0.03, to: 780 });
  }

  reset() {
    this.noise(0.45, { type: 'bandpass', f0: 2200, f1: 200, q: 1.5, gain: 0.16 });
    this.tone(300, 0.4, { type: 'sawtooth', gain: 0.05, to: 70 });
  }

  land() {
    this.tone(64, 0.3, { to: 36, gain: 0.34 });
    this.noise(0.16, { type: 'lowpass', f0: 700, gain: 0.2 });
  }

  vent() {
    this.noise(0.7, { type: 'highpass', f0: 2200, gain: 0.035, attack: 0.08 });
  }

  ui() {
    this.tone(980, 0.04, { type: 'square', gain: 0.04 });
    this.noise(0.02, { type: 'highpass', f0: 3000, gain: 0.06 });
  }

  win() {
    const notes = [523.25, 659.25, 783.99, 1046.5, 1318.5];
    notes.forEach((f, i) => {
      this.tone(f, 0.9, { gain: 0.14, when: i * 0.11 });
      this.tone(f * 2, 0.6, { type: 'triangle', gain: 0.05, when: i * 0.11 });
    });
    this.noise(1.4, { type: 'highpass', f0: 1800, gain: 0.1, when: 0.1, attack: 0.1 });
    this.tone(130.8, 1.6, { type: 'sawtooth', gain: 0.06, when: 0.5 });
    this.tone(196, 1.6, { type: 'sawtooth', gain: 0.05, when: 0.5 });
  }

  intro() {
    this.noise(0.9, { type: 'bandpass', f0: 180, f1: 1400, q: 1.2, gain: 0.1, attack: 0.2 });
    this.tone(60, 0.9, { type: 'sawtooth', gain: 0.05, to: 120, attack: 0.2 });
  }
}
