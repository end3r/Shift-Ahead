// Tiny WebAudio synth: no asset files needed. The context is created on the first user input.
const read = (k) => { try { return localStorage.getItem(k); } catch { return null; } };
const write = (k, v) => { try { localStorage.setItem(k, v); } catch { /* storage unavailable */ } };

export const sfx = {
  ctx: null,
  eng: null,
  soundOn: read('shift-ahead-sound') !== '0',
  musicEnabled: read('shift-ahead-music') !== '0',
  musicLevel: 0.16,
  setSound(on) {
    this.soundOn = on;
    write('shift-ahead-sound', on ? '1' : '0');
    if (this.eng && !on) this.eng.g.gain.setTargetAtTime(0, this.ctx.currentTime, 0.05);
  },
  setMusic(on) {
    this.musicEnabled = on;
    write('shift-ahead-music', on ? '1' : '0');
    if (on) this.musicStart();
    this.musicSet(this.musicLevel);
  },
  ensure() {
    if (!this.ctx) {
      const AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return false;
      this.ctx = new AC();
      this.master = this.ctx.createGain();
      this.master.gain.value = 0.5;
      this.master.connect(this.ctx.destination);
    }
    if (this.ctx.state === 'suspended') this.ctx.resume();
    return true;
  },
  tone(type, f0, f1, dur, vol, delay = 0) {
    if (!this.soundOn || !this.ensure()) return;
    const t = this.ctx.currentTime + delay;
    const o = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    o.type = type;
    o.frequency.setValueAtTime(f0, t);
    o.frequency.exponentialRampToValueAtTime(Math.max(1, f1), t + dur);
    g.gain.setValueAtTime(vol, t);
    g.gain.exponentialRampToValueAtTime(0.001, t + dur);
    o.connect(g).connect(this.master);
    o.start(t);
    o.stop(t + dur + 0.02);
  },
  noise(dur, vol, f0, f1) {
    if (!this.soundOn || !this.ensure()) return;
    const t = this.ctx.currentTime;
    const buf = this.ctx.createBuffer(1, Math.ceil(this.ctx.sampleRate * dur), this.ctx.sampleRate);
    const d = buf.getChannelData(0);
    for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
    const src = this.ctx.createBufferSource();
    src.buffer = buf;
    const filt = this.ctx.createBiquadFilter();
    filt.type = 'bandpass';
    filt.frequency.setValueAtTime(f0, t);
    filt.frequency.exponentialRampToValueAtTime(f1, t + dur);
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(vol, t);
    g.gain.exponentialRampToValueAtTime(0.001, t + dur);
    src.connect(filt).connect(g).connect(this.master);
    src.start(t);
  },
  slide() { this.noise(0.16, 0.5, 600, 2600); },
  jump() { this.tone('sine', 280, 640, 0.18, 0.25); },
  land() { this.tone('sine', 150, 50, 0.16, 0.5); this.noise(0.1, 0.3, 900, 300); },
  pop() { this.tone('square', 660, 990, 0.09, 0.1); this.tone('square', 990, 1320, 0.1, 0.1, 0.07); },
  close() { this.tone('triangle', 520, 1040, 0.14, 0.2); },
  unlock() { [523, 659, 784, 1047].forEach((f, i) => this.tone('square', f, f * 1.01, 0.14, 0.12, i * 0.09)); },
  click() { this.tone('triangle', 620, 880, 0.07, 0.14); this.musicStart(); },
  crash() { this.noise(0.5, 0.9, 1200, 120); this.tone('sawtooth', 160, 35, 0.45, 0.4); },
  // Soft looping Am-F-C-G groove: a mellow bass plus a gentle arpeggio, scheduled slightly ahead of time.
  musicStart() {
    if (this.musicStarted || !this.musicEnabled || !this.ensure()) return;
    this.musicStarted = true;
    this.music = this.ctx.createGain();
    this.music.gain.value = this.musicLevel;
    this.music.connect(this.master);
    const chords = [[57, 60, 64], [53, 57, 60], [60, 64, 67], [55, 59, 62]];
    const hz = (m) => 440 * Math.pow(2, (m - 69) / 12);
    const stepDur = 60 / 96 / 2;
    const arp = [0, 1, 2, 1, 3, 2, 1, 2];
    let step = 0;
    let next = this.ctx.currentTime + 0.1;
    const note = (f, type, t, dur, vol) => {
      const o = this.ctx.createOscillator();
      const g = this.ctx.createGain();
      o.type = type;
      o.frequency.value = f;
      g.gain.setValueAtTime(0.0001, t);
      g.gain.linearRampToValueAtTime(vol, t + 0.02);
      g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
      o.connect(g).connect(this.music);
      o.start(t);
      o.stop(t + dur + 0.05);
    };
    setInterval(() => {
      while (next < this.ctx.currentTime + 0.4) {
        const chord = chords[Math.floor(step / 8) % chords.length];
        const s = step % 8;
        if (s === 0 || s === 4) note(hz(chord[0] - 12), 'triangle', next, stepDur * 3.5, 0.9);
        const idx = arp[s];
        const m = idx === 3 ? chord[0] + 24 : chord[idx] + 12;
        note(hz(m), 'sine', next, stepDur * 1.8, 0.45);
        if (s === 0) note(hz(chord[2]), 'sine', next, stepDur * 7, 0.25);
        next += stepDur;
        step += 1;
      }
    }, 100);
  },
  musicSet(level) {
    this.musicLevel = level;
    if (this.music) this.music.gain.setTargetAtTime(this.musicEnabled ? level : 0, this.ctx.currentTime, 0.2);
  },
  engineStart() {
    this.musicStart();
    if (!this.ensure() || this.eng) return;
    const o = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    o.type = 'sawtooth';
    o.frequency.value = 60;
    g.gain.value = this.soundOn ? 0.04 : 0;
    const lp = this.ctx.createBiquadFilter();
    lp.type = 'lowpass';
    lp.frequency.value = 420;
    o.connect(lp).connect(g).connect(this.master);
    o.start();
    this.eng = { o, g };
  },
  engineSet(f, on) {
    if (!this.eng) return;
    const t = this.ctx.currentTime;
    this.eng.o.frequency.setTargetAtTime(55 + f * 90, t, 0.05);
    this.eng.g.gain.setTargetAtTime(on && this.soundOn ? 0.04 : 0, t, 0.05);
  },
};
