import Phaser from 'phaser';

const W = 480;
const H = 900;
const CAR_Y = 740;
const ROAD_W = 130;
const CAM_RATE = 7;
const SWIPE_PX = 24;

const PIECES_AHEAD = 4;
const STEP = 70;
const X_LIMIT = STEP * 2;

const FONT = 'Arial Black, Impact, sans-serif';
const hash = (n) => { const x = Math.sin(n * 127.1) * 43758.5453; return x - Math.floor(x); };
const THEMES = {
  beach: { bg: 0xc89f5e, lines: 0x8f6a30, lineA: 0.22, foam: 0xe4c88c, foamA: 1, bank: 0xf1deac, shadow: 0x4a3010, plank: [156, 154, 150], haze: 0xf0dcae, low: [0x1db4bb, 0x00d3d3] },
  ruins: { bg: 0x3a4634, lines: 0x9bc05a, lineA: 0.14, foam: 0xb9b5aa, foamA: 1, bank: 0x7d7b75, shadow: 0x000000, plank: [74, 76, 80], haze: 0xb6b09c, low: [0x4a5844, 0x5c6c50], dash: 0xd8c25a },
  desert: { bg: 0xb4562f, lines: 0x7a2e1a, lineA: 0.22, foam: 0xf6d9a0, foamA: 0.9, bank: 0xeab96c, shadow: 0x3d1408, plank: [150, 108, 70], haze: 0xffe2b0, low: [0xc9703a, 0xe08b4c] },
};
const params = new URLSearchParams(location.search);
const THEME_ORDER = ['desert', 'ruins', 'beach'];
let themeName = THEME_ORDER.includes(params.get('theme')) ? params.get('theme') : 'beach';
const PAUSE_POS = { x: 46, y: 46, r: 28 };

const JUMP_DIST = 150;
let jumpedEver = false;
const speedFor = (seconds) => Math.min(460, 170 + seconds * 2.5) + 35 * Math.max(0, 1 - seconds / 15);
const maxStepsFor = (score) => (score < 4 ? 1 : score < 12 ? 2 : 3);
const lengthFor = (score) => Math.max(220, 280 - score);

// Tiny WebAudio synth: no asset files needed. The context is created on the first user input.
const sfx = {
  ctx: null,
  eng: null,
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
    if (!this.ensure()) return;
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
    if (!this.ensure()) return;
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
  crash() { this.noise(0.5, 0.9, 1200, 120); this.tone('sawtooth', 160, 35, 0.45, 0.4); },
  // Soft looping Am-F-C-G groove: a mellow bass plus a gentle arpeggio, scheduled slightly ahead of time.
  musicStart() {
    if (this.musicOn || !this.ensure()) return;
    this.musicOn = true;
    this.music = this.ctx.createGain();
    this.music.gain.value = 0.16;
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
    if (this.music) this.music.gain.setTargetAtTime(level, this.ctx.currentTime, 0.2);
  },
  engineStart() {
    this.musicStart();
    if (!this.ensure() || this.eng) return;
    const o = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    o.type = 'sawtooth';
    o.frequency.value = 60;
    g.gain.value = 0.04;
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
    this.eng.g.gain.setTargetAtTime(on ? 0.04 : 0, t, 0.05);
  },
};

class GameScene extends Phaser.Scene {
  constructor() {
    super('Game');
  }

  create() {
    this.g = this.add.graphics();
    window.__scene = this;
    this.score = 0;
    this.dead = false;
    this.carY = 0;
    this.camX = 0;
    this.kick = 0;
    this.headA = 0;
    this.squash = 0;
    this.rings = [];
    this.crashAge = 0;
    this.freeze = 0;
    this.milestone = 0;
    this.combo = 0;
    this.swipes = 0;
    this.need = 0;
    this.lastSwipeAt = -1;
    this.nearMiss = false;
    this.gull = null;
    this.marks = [];
    this.landSkid = 0;
    this.tilt = 0;
    this.trail = 0;
    this.elapsed = 0;
    this.puffs = [];
    this.ptr = null;

    this.prev = null;
    this.blockSeen = false;
    this.cur = { x: 0, tx: 0, y0: -500, y1: 400 };
    this.ahead = [];
    this.extend();
    this.need = Math.abs(this.remaining());

    this.paused = false;
    const pill = this.add.graphics().setDepth(9);
    pill.fillStyle(0x2b2f3a, 0.85).fillRoundedRect(W / 2 - 85, 17, 170, 62, 31);
    pill.lineStyle(4, 0xffffff, 1).strokeRoundedRect(W / 2 - 85, 17, 170, 62, 31);
    this.scoreText = this.add.text(W / 2, 48, '0 m', {
      fontFamily: FONT, fontSize: '40px', color: '#ffffff', stroke: '#2b2f3a', strokeThickness: 9,
    }).setOrigin(0.5).setDepth(10);

    this.hint = this.add.text(W / 2, H - 26, 'Move the road, not the car - swipe left / right', {
      fontFamily: FONT, fontSize: '15px', color: '#ffffff', stroke: '#0a7f86', strokeThickness: 4,
    }).setOrigin(0.5).setDepth(10);

    this.airT = 0;
    this.jumpCool = 0;
    this.jumpMsg = this.add.text(W / 2, 330, 'JUMP!\ntap the middle or press ↑', {
      fontFamily: FONT, fontSize: '26px', color: '#ffd23f', stroke: '#2b2f3a', strokeThickness: 7, align: 'center',
    }).setOrigin(0.5).setDepth(10).setVisible(false);

    this.popup = this.add.text(W / 2, 200, '', {
      fontFamily: FONT, fontSize: '34px', color: '#ffd23f', stroke: '#2b2f3a', strokeThickness: 8,
    }).setOrigin(0.5).setDepth(10).setAlpha(0);
    this.comboText = this.add.text(W / 2, 104, '', {
      fontFamily: FONT, fontSize: '20px', color: '#ffd23f', stroke: '#2b2f3a', strokeThickness: 5,
    }).setOrigin(0.5).setDepth(10);

    this.msg = this.add.text(W / 2, H / 2 - 60, '', {
      fontFamily: FONT, fontSize: '28px', color: '#ffffff', stroke: '#2b2f3a', strokeThickness: 6,
      align: 'center', lineSpacing: 6,
    }).setOrigin(0.5).setDepth(10);

    this.input.on('pointerdown', (p) => {
      sfx.engineStart();
      if (this.dead) return this.swipe(0);
      if (Math.hypot(p.x - PAUSE_POS.x, p.y - PAUSE_POS.y) < PAUSE_POS.r + 6) {
        this.paused = !this.paused;
        this.msg.setText(this.paused ? 'PAUSED' : '');
        return;
      }
      this.ptr = { x: p.x, fired: false };
    });
    this.input.on('pointermove', (p) => {
      if (!this.ptr || !p.isDown) return;
      const dx = p.x - this.ptr.x;
      if (Math.abs(dx) >= SWIPE_PX) {
        this.ptr.fired = true;
        this.ptr.x = p.x;
        this.swipe(Math.sign(dx));
      }
    });
    const up = (p) => {
      if (this.ptr && !this.ptr.fired && Math.abs(p.x - this.ptr.x) < 12) {
        if (p.x > W / 3 && p.x < (2 * W) / 3) this.jump();
        else this.swipe(p.x < W / 2 ? -1 : 1);
      }
      this.ptr = null;
    };
    this.input.on('pointerup', up);
    this.input.on('pointerupoutside', () => { this.ptr = null; });

    const kb = this.input.keyboard;
    kb.on('keydown', () => sfx.engineStart());
    kb.on('keydown-T', () => { themeName = THEME_ORDER[(THEME_ORDER.indexOf(themeName) + 1) % THEME_ORDER.length]; });
    kb.on('keydown-LEFT', () => this.swipe(-1));
    kb.on('keydown-A', () => this.swipe(-1));
    kb.on('keydown-RIGHT', () => this.swipe(1));
    kb.on('keydown-D', () => this.swipe(1));
    kb.on('keydown-UP', () => this.jump());
    kb.on('keydown-W', () => this.jump());
    kb.on('keydown-SPACE', () => this.jump());
  }

  jump() {
    if (this.dead) return this.swipe(0);
    if (this.paused || this.airT > 0 || this.jumpCool > 0) return;
    this.airDur = JUMP_DIST / speedFor(this.elapsed);
    this.airT = this.airDur;
    this.jumped = true;
    sfx.jump();
    this.jumpGap = null;
    for (const p of [this.cur, ...this.ahead.slice(0, 1)]) {
      if (p.block != null && p.block > this.carY) {
        const gap = p.block - 11 - (this.carY + 22);
        if (gap < 160) this.jumpGap = gap;
      }
    }
    jumpedEver = true;
    this.hint.setVisible(false);
    this.jumpMsg.setVisible(false);
  }

  popText(text, color = '#ffd23f') {
    this.popup.setText(text).setColor(color).setAlpha(1).setScale(0.6).setY(210);
    this.tweens.killTweensOf(this.popup);
    this.tweens.add({ targets: this.popup, scale: 1.15, duration: 120, ease: 'Back.Out' });
    this.tweens.add({ targets: this.popup, alpha: 0, y: 170, delay: 450, duration: 300 });
  }

  makePiece(from) {
    const fx = from.tx + (from.slant || 0);
    const maxSteps = maxStepsFor(this.score);
    const slantChance = params.has('slant') ? 0.8 : 0.2;
    let piece = null;
    for (let tries = 0; tries < 30 && !piece; tries++) {
      const slant = Math.random() < slantChance ? (Math.random() < 0.5 ? -STEP : STEP) : 0;
      const dir = Math.random() < 0.5 ? -1 : 1;
      const steps = Phaser.Math.Between(slant ? 0 : 1, maxSteps);
      const x = fx + dir * steps * STEP;
      if (Math.abs(x) > X_LIMIT + 1e-6 || Math.abs(x + slant) > X_LIMIT + 1e-6) continue;
      piece = { x, tx: x, slant, y0: from.y1, y1: from.y1 + lengthFor(this.score), dir, steps };
    }
    const blockChance = params.has('block') ? 0.8 : this.score + this.ahead.length < 2 ? 0 : 0.18;
    if (piece && from.block == null && Math.random() < blockChance) {
      piece.block = piece.y0 + (piece.y1 - piece.y0) * 0.6;
      this.blockSeen = true;
    }
    if (!piece) {
      const dir = fx > 0 ? -1 : 1;
      const x = fx + dir * STEP;
      piece = { x, tx: x, slant: 0, y0: from.y1, y1: from.y1 + lengthFor(this.score), dir, steps: 1 };
    }
    // Magnet pickup on the previous piece, only when the new piece needs a shift.
    const magnetChance = params.has('magnet') ? 0.8 : this.score + this.ahead.length < 6 ? 0 : 0.12;
    if ((this.blockSeen || params.has('magnet')) && from.block == null && from.magnet == null && piece.x !== fx && Math.random() < magnetChance) {
      from.magnet = from.y0 + (from.y1 - from.y0) * 0.35;
    }
    return piece;
  }

  extend() {
    while (this.ahead.length < PIECES_AHEAD) {
      const last = this.ahead.length ? this.ahead[this.ahead.length - 1] : this.cur;
      this.ahead.push(this.makePiece(last));
    }
  }

  remaining() {
    return Math.round((this.ahead[0].x - (this.cur.tx + (this.cur.slant || 0))) / STEP);
  }

  swipe(dir) {
    if (this.dead) {
      if (this.time.now - this.deadAt > 400) this.scene.restart();
      return;
    }
    if (this.paused) return;
    const tx = Phaser.Math.Clamp(this.cur.tx + dir * STEP, -X_LIMIT - STEP, X_LIMIT + STEP);
    if (tx === this.cur.tx) return;
    this.hint.setVisible(false);
    this.cur.tx = tx;
    if (this.prev) this.prev.tx = tx - (this.prev.slant || 0);
    this.swipes += 1;
    this.lastSwipeAt = this.time.now;
    sfx.slide();
    this.emitSpray(dir);
    this.emitDust();
  }

  // Pickup: snaps the road under the car into line with the next piece.
  magnetAlign() {
    const tx = this.ahead[0].x - (this.cur.slant || 0);
    this.cur.tx = tx;
    if (this.prev) this.prev.tx = tx - (this.prev.slant || 0);
    this.lastSwipeAt = this.time.now;
    this.rings.push({ x: this.carX(), y: this.carY, age: 0 });
    sfx.pop();
    sfx.slide();
    this.emitSpray(Math.sign(this.cur.tx - this.cur.x) || 1);
    if (!this.magnetHinted) {
      this.magnetHinted = true;
      this.popText('MAGNET! ROAD ALIGNED', '#7bff7b');
    } else this.popText('ALIGNED!', '#7bff7b');
  }

  // Sand thrown off the road edges as the pieces slide.
  emitSpray(dir) {
    for (const edge of [-1, 1]) {
      for (let n = 0; n < 7; n++) {
        this.puffs.push({
          x: this.carX() + edge * (ROAD_W / 2 + 2),
          y: this.carY + Phaser.Math.Between(-90, 60),
          vx: dir * Phaser.Math.Between(40, 140) + edge * Phaser.Math.Between(0, 40),
          vy: Phaser.Math.Between(-30, 30),
          r: Phaser.Math.Between(2, 4),
          age: 0,
          life: Phaser.Math.Between(250, 480),
          color: 0xe4c88c,
        });
      }
    }
  }

  emitDebris() {
    for (let n = 0; n < 22; n++) {
      const a = Math.random() * Math.PI * 2;
      const v = Phaser.Math.Between(80, 280);
      this.puffs.push({
        x: this.carX(),
        y: this.carY,
        vx: Math.cos(a) * v,
        vy: Math.sin(a) * v,
        r: Phaser.Math.Between(2, 5),
        age: 0,
        life: Phaser.Math.Between(500, 1000),
        color: [0xe63946, 0x1b1b1f, 0x9fe0ff, 0xff8a3d][n % 4],
        solid: true,
      });
    }
  }

  emitTrail() {
    for (const wheel of [-1, 1]) {
      this.puffs.push({
        x: this.carX() + wheel * 15,
        y: this.carY - 26,
        vx: wheel * Phaser.Math.Between(5, 20),
        vy: -Phaser.Math.Between(10, 40),
        r: Phaser.Math.Between(2, 4),
        age: 0,
        life: Phaser.Math.Between(350, 600),
      });
    }
  }

  // Leaves shaken loose by a heavy landing.
  emitLeaves() {
    for (let n = 0; n < 12; n++) {
      const side = n % 2 ? 1 : -1;
      this.puffs.push({
        x: this.camX + side * Phaser.Math.Between(120, 230),
        y: this.carY + Phaser.Math.Between(-60, 260),
        vx: -side * Phaser.Math.Between(10, 60),
        vy: Phaser.Math.Between(20, 90),
        r: Phaser.Math.Between(3, 5),
        age: 0,
        life: Phaser.Math.Between(600, 1100),
        color: n % 3 === 0 ? 0xff9ec0 : 0x7fcf55,
        solid: true,
        light: true,
      });
    }
  }

  // Scenery leans away from the car as it passes.
  push(x, y, k = 12) {
    const dy = Math.abs(y - CAR_Y);
    const dx = x - this.sx(this.carX());
    if (dy > 120 || Math.abs(dx) > 170) return 0;
    return Math.sign(dx) * (1 - dy / 120) * (1 - Math.abs(dx) / 170) * k;
  }

  drawCrabs() {
    const g = this.g;
    const now = this.time.now / 1000;
    const B = 420;
    for (let k = Math.floor((this.carY - (H - CAR_Y)) / B) - 1; k <= Math.ceil((this.carY + CAR_Y) / B); k++) {
      const seed = k * 7 + 1;
      const wy = k * B + hash(seed) * B;
      const side = hash(seed + 1) > 0.5 ? 1 : -1;
      const near = this.carY - (wy - 320);
      const run = Math.max(0, Math.min(near, 500)) * 0.6;
      const y = this.sy(wy);
      if (y < -30 || y > H + 30) continue;
      const x = W / 2 + side * (95 + hash(seed + 2) * 30 + run) + (run > 0 ? Math.sin(now * 40) * 1.5 : 0);
      const run2 = run > 0 && run < 300;
      g.fillStyle(0x000000, 0.15);
      g.fillEllipse(x + 2, y + 6, 22, 9);
      g.lineStyle(2, 0xc0392b, 1);
      for (const s of [-1, 1]) {
        for (let i = 0; i < 3; i++) {
          const w = run2 ? Math.sin(now * 40 + i) * 2 : 0;
          g.lineBetween(x + s * 6, y + i * 3 - 2, x + s * 13, y + i * 3 + w);
        }
      }
      g.fillStyle(0xe74c3c, 1);
      g.fillEllipse(x, y, 17, 12);
      g.fillCircle(x - 11, y - 8, 4);
      g.fillCircle(x + 11, y - 8, 4);
      g.fillStyle(0xffffff, 1);
      g.fillCircle(x - 3, y - 6, 2);
      g.fillCircle(x + 3, y - 6, 2);
      g.fillStyle(0x1a1a1a, 1);
      g.fillCircle(x - 3, y - 6, 1);
      g.fillCircle(x + 3, y - 6, 1);
    }
  }

  emitDust() {
    this.kick = 1;
    this.cameras.main.shake(120, 0.004);
    for (const wheel of [-1, 1]) {
      for (let n = 0; n < 10; n++) {
        this.puffs.push({
          x: this.carX() + wheel * 15 + Phaser.Math.Between(-3, 3),
          y: this.carY - 24,
          vx: wheel * Phaser.Math.Between(20, 80),
          vy: -Phaser.Math.Between(30, 110),
          r: Phaser.Math.Between(4, 7),
          age: -Phaser.Math.Between(0, 120),
          life: Phaser.Math.Between(600, 1000),
        });
      }
    }
  }

  update(_, delta) {
    sfx.musicSet(this.dead || this.paused ? 0.07 : 0.16);
    if (this.paused) { this.draw(); return; }
    const dt = delta / 1000;
    if (this.freeze > 0) { this.freeze -= dt; this.draw(); return; }
    this.kick = Math.max(0, this.kick - dt * 3);
    this.squash = Math.max(0, this.squash - dt * 6);
    for (const r of this.rings) r.age += delta;
    for (const m of this.marks) m.age += dt;
    this.marks = this.marks.filter((m) => m.age < (m.strong ? 2.2 : 1.4));
    this.rings = this.rings.filter((r) => r.age < 380);
    if (this.dead) this.crashAge += dt;
    sfx.engineSet(Math.min(1, (speedFor(this.elapsed) - 170) / 290), !this.dead);
    for (const p of this.puffs) {
      p.age += delta;
      if (p.age < 0) continue;
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.vx *= 1 - dt * 2;
      if (p.solid) p.vy -= 400 * dt;
    }
    this.puffs = this.puffs.filter((p) => p.age < p.life);

    if (!this.dead) {
      this.elapsed += dt;
      this.carY += speedFor(this.elapsed) * dt;
      if (this.airT > 0) {
        this.airT -= dt;
        if (this.airT <= 0) {
          this.airT = 0;
          this.jumpCool = 0.04;
          this.squash = 1;
          this.landSkid = 0.3;
          this.rings.push({ x: this.carX(), y: this.carY, age: 0 });
          this.cameras.main.shake(90, 0.006);
          sfx.land();
          this.emitDust();
          this.emitLeaves();
          this.checkNearMiss();
        }
      } else this.jumpCool = Math.max(0, this.jumpCool - dt);

      const mg = this.cur.magnet;
      if (mg != null && this.carY >= mg) {
        this.cur.magnet = null;
        if (this.airT <= 0 && this.remaining() !== 0) this.magnetAlign();
      }

      const blocks = [this.cur, ...this.ahead.slice(0, 1)].filter((p) => p.block != null);
      this.jumpMsg.setVisible(!jumpedEver && blocks.some((p) => p.block - this.carY < 420 && p.block > this.carY));
      for (const p of blocks) {
        if (this.airT <= 0 && this.carY + 22 > p.block - 11 && this.carY - 22 < p.block + 11) {
          this.carY = p.block - 11 - 22;
          this.crash('CRASHED INTO\nTHE ROADBLOCK!');
          break;
        }
      }
      this.trail += delta;
      if (this.trail > 55) { this.trail = 0; this.emitTrail(); }
      const spring = (p) => {
        const n = Math.ceil(dt / 0.008);
        const h = dt / n;
        for (let i = 0; i < n; i++) {
          p.vx = (p.vx || 0) + ((p.tx - p.x) * 900 - (p.vx || 0) * 40) * h;
          p.x += p.vx * h;
        }
      };
      spring(this.cur);
      if (this.prev) spring(this.prev);
      if (this.landSkid > 0) this.landSkid -= dt;
      if (this.airT <= 0 && (this.landSkid > 0 || Math.abs(this.cur.tx - this.cur.x) > 4)) {
        for (const wheel of [-1, 1]) {
          const strong = this.landSkid > 0;
          this.marks.push(strong
            ? { s: this.cur, off: wheel * 15, y: this.carY - 22, age: 0, strong }
            : { x: this.carX() + wheel * 15, y: this.carY - 22, age: 0, strong });
        }
      }

      if (this.carY >= this.cur.y1) {
        if (this.remaining() !== 0) {
          this.carY = this.cur.y1;
          this.crash('MISSED THE TURN!');
        } else {
          this.cur.x = this.cur.tx;
          this.cur.vx = 0;
          const late = this.swipes > 0 && this.time.now - this.lastSwipeAt < 110;
          if (this.swipes <= this.need) this.combo += 1; else this.combo = 0;
          this.prev = this.cur;
          this.cur = this.ahead.shift();
          this.score += 1;
          this.extend();
          this.swipes = 0;
          this.need = Math.abs(this.remaining());
          if (late) { this.popText('CLOSE!', '#9fe0ff'); sfx.close(); }
          else if (this.combo > 0 && this.combo % 5 === 0) { this.popText(`COMBO x${this.combo}!`); sfx.close(); }
        }
      }
      const m = this.meters();
      this.scoreText.setText(`${m} m`);
      if (Math.floor(m / 10) > this.milestone) {
        this.milestone = Math.floor(m / 10);
        this.tweens.killTweensOf(this.scoreText);
        this.scoreText.setScale(1.35).setColor('#ffd23f');
        this.tweens.add({ targets: this.scoreText, scale: 1, duration: 260, ease: 'Back.Out', onComplete: () => this.scoreText.setColor('#ffffff') });
        sfx.pop();
      }
      this.comboText.setText(this.combo >= 5 ? `COMBO x${this.combo}` : '');
    }
    this.camX += (this.carX() - this.camX) * Math.min(1, dt * CAM_RATE);
    this.draw();
  }

  meters() {
    const f = Phaser.Math.Clamp((this.carY - Math.max(this.cur.y0, 0)) / (this.cur.y1 - Math.max(this.cur.y0, 0)), 0, 0.999);
    return this.score * 10 + Math.floor(f * 10);
  }

  checkNearMiss() {
    let gap = this.jumpGap;
    for (const p of [this.prev, this.cur].filter((q) => q && q.block != null)) {
      if (p.block < this.carY) {
        const g2 = this.carY - 22 - (p.block + 11);
        if (g2 >= 0 && g2 < JUMP_DIST + 40) gap = gap == null ? g2 : Math.min(gap, g2);
      }
    }
    this.jumpGap = null;
    if (gap != null && gap >= 0 && gap < 22) {
      this.popText('CLOSE!', '#9fe0ff');
      sfx.close();
    }
  }

  crash(reason) {
    this.dead = true;
    this.freeze = 0.09;
    this.crashDir = Math.random() < 0.5 ? -1 : 1;
    this.comboText.setText('');
    sfx.crash();
    this.emitDebris();
    this.jumpMsg.setVisible(false);
    this.deadAt = this.time.now;
    this.cameras.main.shake(250, 0.015);
    const m = this.meters();
    const best = Math.max(m, Number(localStorage.getItem('shift-ahead-best') || 0));
    localStorage.setItem('shift-ahead-best', String(best));
    this.msg.setText(`${reason}\n\n${m} meters\nbest ${best} meters\n\nswipe to retry`);
  }

  sx(wx) { return wx - this.camX + W / 2; }
  sy(wy) { return CAR_Y - (wy - this.carY); }

  mid(s, wy) {
    const f = Phaser.Math.Clamp((wy - s.y0) / (s.y1 - s.y0), 0, 1);
    return s.x + (s.slant || 0) * f;
  }

  // Ground channel centre: follows the road pieces, with a smooth blend across each joint so the edges never jump.
  roadSx(wy) {
    const pcs = this.pcs;
    if (!pcs || !pcs.length) return W / 2;
    const BL = 90;
    let x = null;
    for (let i = 0; i < pcs.length; i++) {
      if (wy <= pcs[i].y1 || i === pcs.length - 1) { x = this.mid(pcs[i], wy); break; }
    }
    for (let i = 0; i < pcs.length - 1; i++) {
      const jy = pcs[i].y1;
      if (Math.abs(wy - jy) < BL) {
        const u = (wy - (jy - BL)) / (2 * BL);
        const k = u * u * (3 - 2 * u);
        x = this.mid(pcs[i], wy) * (1 - k) + this.mid(pcs[i + 1], wy) * k;
        break;
      }
    }
    return this.sx(x);
  }

  carX() { return this.mid(this.cur, this.carY); }

  band(s, wy0, wy1, a, b) {
    const x0 = this.sx(this.mid(s, wy0));
    const x1 = this.sx(this.mid(s, wy1));
    return [
      { x: x0 + a, y: this.sy(wy0) }, { x: x0 + b, y: this.sy(wy0) },
      { x: x1 + b, y: this.sy(wy1) }, { x: x1 + a, y: this.sy(wy1) },
    ];
  }

  drawShadow(s) {
    const top = this.sy(s.y1);
    const bottom = this.sy(s.y0);
    if (bottom < 0 || top > H) return;
    this.g.fillStyle(THEMES[themeName].shadow, 0.35);
    this.g.fillPoints(this.band(s, s.y0, s.y1, -ROAD_W / 2 + 7, ROAD_W / 2 + 7).map((p) => ({ x: p.x, y: p.y + 9 })), true);
  }

  drawSegment(s, outline) {
    const g = this.g;
    const top = this.sy(s.y1);
    const bottom = this.sy(s.y0);
    if (bottom < 0 || top > H) return;
    const HW = ROAD_W / 2;

    // Wooden planks laid across the road, aligned to the world so they scroll smoothly.
    const PLANK = 32;
    const first = Math.floor(s.y0 / PLANK);
    const last = Math.ceil(s.y1 / PLANK);
    for (let k = first; k < last; k++) {
      const y0 = Math.max(s.y0, k * PLANK);
      const y1 = Math.min(s.y1, (k + 1) * PLANK);
      const sy1 = this.sy(y1);
      const sy0 = this.sy(y0);
      if (sy0 < 0 || sy1 > H) continue;
      const left = this.sx(this.mid(s, (y0 + y1) / 2)) - HW;
      const shade = 0.9 + hash(k) * 0.14;
      const pl = THEMES[themeName].plank;
      const c = Phaser.Display.Color.GetColor(Math.round(pl[0] * shade), Math.round(pl[1] * shade), Math.round(pl[2] * shade));
      g.fillStyle(c, 1);
      g.fillPoints(this.band(s, y0, y1, -HW, HW), true);
      g.fillStyle(0x000000, 0.14);
      g.fillPoints(this.band(s, y0, y0 + 2, -HW, HW), true);
      // Wear streaks run along the lane.
      const plen = y1 - y0;
      const sa = -HW + 10 + hash(k * 3.1) * (ROAD_W - 20);
      const ya = y0 + hash(k * 5.7) * plen * 0.4;
      g.fillStyle(0xffffff, 0.14);
      g.fillPoints(this.band(s, ya, ya + plen * (0.35 + hash(k * 2.2) * 0.4), sa, sa + 2), true);
      const sb = -HW + 10 + hash(k * 4.3) * (ROAD_W - 20);
      const yb = y0 + hash(k * 6.1) * plen * 0.4;
      g.fillStyle(0x000000, 0.09);
      g.fillPoints(this.band(s, yb, yb + plen * (0.35 + hash(k * 8.1) * 0.4), sb, sb + 2), true);
      if (themeName === 'ruins') {
        g.lineStyle(2, 0x15171a, 0.8);
        if (hash(k * 7.3) > 0.45) {
          let cx0 = left + 10 + hash(k * 1.9) * (ROAD_W - 20);
          let cy0 = sy1;
          g.beginPath();
          g.moveTo(cx0, cy0);
          for (let j = 1; j <= 4; j++) {
            cx0 += (hash(k * 11 + j) - 0.5) * 30;
            cy0 += (sy0 - sy1) / 4;
            g.lineTo(Math.min(left + ROAD_W - 4, Math.max(left + 4, cx0)), cy0);
          }
          g.strokePath();
        }
        if (hash(k * 13.7) > 0.8) {
          const px = left + 24 + hash(k * 2.3) * (ROAD_W - 48);
          const py = (sy0 + sy1) / 2;
          g.fillStyle(0x0e1012, 1);
          g.fillEllipse(px, py, 34 + hash(k) * 18, 20);
          g.fillStyle(0x5a5c60, 1);
          g.fillEllipse(px - 2, py - 3, 26, 11);
          g.fillStyle(0x0e1012, 1);
          g.fillEllipse(px, py - 1, 22, 8);
        }
      }
    }

    // Chunky slab bevel: light rim on the sides and near end, darker far end.
    g.fillStyle(0xeceeea, 1);
    g.fillPoints(this.band(s, s.y0, s.y1, -HW, -HW + 8), true);
    g.fillPoints(this.band(s, s.y0, s.y1, HW - 6, HW), true);
    g.fillStyle(0x000000, 0.18);
    g.fillPoints(this.band(s, s.y1 - 4, s.y1, -HW, HW), true);

    g.fillStyle(0xffffff, 1);
    const firstDash = Math.ceil(s.y0 / 60) * 60;
    for (let wy = firstDash; wy < s.y1; wy += 60) {
      const dy = this.sy(wy + 15);
      if (dy > H || dy + 30 < 0) continue;
      g.fillPoints(this.band(s, wy + 15, Math.min(s.y1, wy + 45), -3, 3), true);
    }
    if (s.magnet != null && !(s === this.cur && this.remaining() === 0)) {
      const my = this.sy(s.magnet);
      if (my > -30 && my < H + 30) {
        const mx = this.sx(this.mid(s, s.magnet));
        const pu = 1 + 0.12 * Math.sin(this.time.now / 160);
        g.fillStyle(0x7bff7b, 0.28);
        g.fillCircle(mx, my, 30 * pu);
        // Horseshoe magnet: red body, silver tips, small shadow underneath.
        g.fillStyle(0x000000, 0.25);
        g.fillEllipse(mx + 2, my + 12, 34, 12);
        const R = 12;
        const body = (w, color) => {
          g.lineStyle(w, color, 1);
          g.beginPath();
          g.moveTo(mx - R, my - 14);
          g.lineTo(mx - R, my);
          g.arc(mx, my, R, Math.PI, 0, true);
          g.lineTo(mx + R, my - 14);
          g.strokePath();
        };
        body(14, 0x6b0f12);
        body(10, 0xe23b3b);
        g.fillStyle(0xe8edf2, 1);
        g.fillRect(mx - R - 5, my - 19, 10, 8);
        g.fillRect(mx + R - 5, my - 19, 10, 8);
        g.fillStyle(0x9aa6b2, 1);
        g.fillRect(mx - R - 5, my - 13, 10, 2);
        g.fillRect(mx + R - 5, my - 13, 10, 2);
      }
    }
    if (s.block != null) {
      const b = s.block;
      g.fillStyle(0x000000, 0.25);
      g.fillPoints(this.band(s, b - 10, b + 10, -HW + 8, HW - 2).map((p) => ({ x: p.x, y: p.y + 6 })), true);
      g.fillStyle(0xf4f4f0, 1);
      g.fillPoints(this.band(s, b - 11, b + 11, -HW + 4, HW - 4), true);
      g.fillStyle(0xff6a1f, 1);
      const n = 6;
      for (let i = 0; i < n; i += 2) {
        const a = -HW + 4 + ((ROAD_W - 8) / n) * i;
        g.fillPoints(this.band(s, b - 11, b + 11, a, a + (ROAD_W - 8) / n), true);
      }
      g.fillStyle(0x2b2f3a, 1);
      g.fillPoints(this.band(s, b - 11, b - 8, -HW + 4, HW - 4), true);
    }
    if (outline) {
      const pts = [...this.band(s, s.y0, s.y1, -HW - 2, HW + 2)];
      g.lineStyle(10, outline, 0.3);
      g.strokePoints(pts, true);
      g.lineStyle(4, outline, 1);
      g.strokePoints(pts, true);
    }
  }

  drawPalm(x, y, size, seed) {
    const g = this.g;
    x += Math.sin(this.time.now / 520 + seed * 5) * size * 0.07;
    x += this.push(x, y, size * 0.4);
    g.fillStyle(0x000000, 0.18);
    g.fillCircle(x + 10, y + 12, size * 0.6);
    const n = 9;
    for (let i = 0; i < n; i++) {
      const a = (i / n) * Math.PI * 2 + seed + Math.sin(this.time.now / 380 + seed * 3 + i * 0.7) * 0.16;
      const len = size * (0.85 + 0.2 * ((i * 7) % 3) / 2) * (1 + 0.07 * Math.sin(this.time.now / 300 + i * 1.3 + seed));
      const ca = Math.cos(a);
      const sa = Math.sin(a);
      const w = len * 0.2;
      const at = (f, o) => ({ x: x + ca * len * f - sa * o, y: y + sa * len * f + ca * o });
      g.fillStyle(i % 2 ? 0x2f8a34 : 0x3a9a38, 1);
      g.fillPoints([{ x, y }, at(0.45, w), at(1, 0), at(0.45, -w)], true);
      g.fillStyle(i % 2 ? 0x59b948 : 0x6ccb4c, 1);
      g.fillPoints([{ x, y }, at(0.45, w * 0.35), at(0.95, 0), at(0.45, -w)], true);
      g.lineStyle(2, 0x9be066, 0.9);
      g.lineBetween(x, y, at(0.95, 0).x, at(0.95, 0).y);
    }
    g.fillStyle(0x8a5a2b, 1);
    g.fillCircle(x, y, size * 0.16);
    g.fillStyle(0xb98146, 1);
    g.fillCircle(x - size * 0.04, y - size * 0.04, size * 0.08);
  }

  drawBush(x, y, r, seed) {
    const g = this.g;
    const now = this.time.now;
    x += this.push(x, y, r * 0.6);
    const wob = (k) => Math.sin(now / 340 + seed * 4 + k * 1.9);
    g.fillStyle(0x000000, 0.16);
    g.fillEllipse(x + 6, y + r * 0.7, r * 2.2, r * 1.3);
    const blobs = [[0, 0, 1], [-0.7, 0.3, 0.75], [0.7, 0.25, 0.8], [0.1, -0.6, 0.7]];
    for (const [c, col] of [[0x3f8f35, 0], [0x5fb040, -0.12], [0x86cf55, -0.28]]) {
      g.fillStyle(c, 1);
      blobs.forEach(([bx, by, br], k) => {
        const pulse = 1 + 0.09 * wob(k);
        g.fillCircle(x + bx * r + col * r * 0.5 + wob(k + 7) * r * 0.1, y + by * r + col * r * 0.5 + wob(k + 3) * r * 0.06, br * r * (1 + col * 1.4) * pulse);
      });
    }
  }

  drawCactus(x, y, size, seed) {
    const g = this.g;
    const w = size * 0.3;
    g.fillStyle(0x000000, 0.2);
    g.fillCircle(x + 7, y + 9, size * 0.5);
    g.fillStyle(0x2f8a4a, 1);
    g.fillRoundedRect(x - w / 2, y - size * 0.55, w, size * 1.1, w / 2);
    g.fillStyle(0x45b060, 1);
    g.fillRoundedRect(x - w / 2, y - size * 0.55, w * 0.4, size * 1.1, w / 3);
    const dir = hash(seed) > 0.5 ? 1 : -1;
    g.fillStyle(0x2f8a4a, 1);
    g.fillRoundedRect(x + dir * w * 0.2 - (dir < 0 ? size * 0.4 : 0), y - size * 0.12, size * 0.4, w * 0.7, w * 0.35);
    g.fillRoundedRect(x + dir * (size * 0.4) - w * 0.35 + (dir < 0 ? -w * 0.2 : 0), y - size * 0.4, w * 0.7, size * 0.38, w * 0.35);
    g.fillStyle(0xff7aa8, 1);
    g.fillCircle(x, y - size * 0.55, w * 0.22);
  }

  // Little beach hut seen from above: two-tone pitched roof and a small porch.
  drawHut(x, y, seed) {
    const g = this.g;
    const roofs = [[0xd9603b, 0xb84a2a], [0x3f8fc4, 0x2f6f9c], [0xf2f0e6, 0xd2cfc2], [0xe0b040, 0xbf9025]];
    const [a, b] = roofs[Math.floor(hash(seed + 41) * roofs.length)];
    const w = 96;
    const h = 82;
    g.fillStyle(0x000000, 0.16);
    g.fillRect(x - w / 2 + 7, y - h / 2 + 10, w, h);
    g.fillStyle(0x7a5a38, 1);
    g.fillRect(x - 22, y + h / 2 - 2, 44, 16);
    g.fillStyle(a, 1);
    g.fillRect(x - w / 2, y - h / 2, w / 2, h);
    g.fillStyle(b, 1);
    g.fillRect(x, y - h / 2, w / 2, h);
    g.fillStyle(0xffffff, 0.35);
    g.fillRect(x - 1.5, y - h / 2, 3, h);
    g.fillStyle(0x000000, 0.12);
    for (let i = 1; i < 5; i++) g.fillRect(x - w / 2, y - h / 2 + i * (h / 5), w, 1.5);
    g.fillStyle(0x6b6258, 1);
    g.fillRect(x + 18, y - h / 2 + 10, 14, 14);
  }

  drawParasol(x, y, seed) {
    const g = this.g;
    const cols = [0xe8503a, 0x3f8fc4, 0xf2c230, 0x57b26a];
    const c = cols[Math.floor(hash(seed + 61) * cols.length)];
    g.fillStyle(0x000000, 0.16);
    g.fillCircle(x + 5, y + 8, 28);
    const n = 8;
    for (let i = 0; i < n; i++) {
      g.fillStyle(i % 2 ? 0xffffff : c, 1);
      g.slice(x, y, 27, (i / n) * Math.PI * 2, ((i + 1) / n) * Math.PI * 2);
      g.fillPath();
    }
    g.fillStyle(0x4a3a28, 1);
    g.fillCircle(x, y, 2.5);
  }

  drawSunbather(x, y, seed) {
    const g = this.g;
    const c = [0xe8503a, 0x3f8fc4, 0xf2c230][Math.floor(hash(seed + 63) * 3)];
    g.fillStyle(0x000000, 0.14);
    g.fillRoundedRect(x - 17, y - 29, 38, 64, 5);
    g.fillStyle(c, 1);
    g.fillRoundedRect(x - 20, y - 32, 38, 64, 5);
    const suits = [0xe8503a, 0x3f8fc4, 0xf2c230, 0xffffff, 0x2f2f3a, 0x57b26a].filter((k) => k !== c);
    const suit = suits[Math.floor(hash(seed + 64) * suits.length)];
    g.fillStyle(0xf0b890, 1);
    g.fillRoundedRect(x - 9, y - 23, 16, 40, 7);
    g.fillStyle(suit, 1);
    g.fillRect(x - 9, y - 3, 16, 9);
    g.fillStyle(0x3a2a22, 1);
    g.fillCircle(x - 1, y - 20, 6);
  }

  drawSurfboards(x, y, seed) {
    const g = this.g;
    const cols = [0xe8503a, 0x3f8fc4, 0xf2c230, 0x57b26a];
    for (let i = 0; i < 2; i++) {
      const c = cols[Math.floor(hash(seed + 65 + i) * cols.length)];
      const bx = x + (i - 0.5) * 22;
      const rot = (i - 0.5) * 0.18;
      g.fillStyle(0x000000, 0.15);
      g.fillEllipse(bx + 4, y + 5, 16, 74);
      g.fillStyle(c, 1);
      g.fillEllipse(bx, y, 16, 74);
      g.fillStyle(0xffffff, 0.85);
      g.fillRect(bx - 1.5, y - 34, 3, 68);
      g.fillStyle(0xffffff, 0.35);
      g.fillEllipse(bx - 3, y - 6, 4, 40);
    }
  }

  drawLifeguard(x, y) {
    const g = this.g;
    g.fillStyle(0x000000, 0.18);
    g.fillRect(x - 24, y - 20, 52, 52);
    g.fillStyle(0xf2f0e6, 1);
    g.fillRect(x - 28, y - 26, 52, 52);
    g.fillStyle(0xe8503a, 1);
    g.fillRect(x - 28, y - 26, 52, 26);
    g.fillStyle(0xffffff, 0.5);
    g.fillRect(x - 28, y - 1, 52, 3);
    g.fillStyle(0x3f8fc4, 1);
    g.fillRect(x - 12, y + 26, 20, 10);
    g.fillStyle(0xffffff, 1);
    g.fillRect(x + 20, y - 22, 4, 4);
  }

  bankX(wy, side) {
    return this.roadSx(wy) + side * (W / 2 - (78 + 30 * Math.sin(wy * 0.011 + (side > 0 ? 2 : 0))));
  }

  // Outermost bank position along the inlet's height so the water never touches the dark sand.
  bankShore(wy, side) {
    let m = this.bankX(wy, side);
    for (let o = -100; o <= 100; o += 20) {
      const b = this.bankX(wy + o, side);
      m = side > 0 ? Math.max(m, b) : Math.min(m, b);
    }
    return m;
  }

  // Small inlet carved into the light sand with a wooden pier and a moored boat.
  drawPier(bx, shore, y, side, seed, t) {
    const g = this.g;
    const w = 100;
    const h = 190;
    const cx = shore + side * (16 + w / 2);
    g.fillStyle(0xf4efe2, 1);
    g.fillRoundedRect(cx - w / 2 - 8, y - h / 2 - 8, w + 16, h + 16, 50);
    g.fillStyle(0x4fb8d6, 1);
    g.fillRoundedRect(cx - w / 2, y - h / 2, w, h, 44);
    g.fillStyle(0x3aa0c4, 1);
    g.fillRoundedRect(cx - w / 2 + 12, y - h / 2 + 12, w - 24, h - 24, 34);
    g.lineStyle(2, 0xffffff, 0.5);
    for (let i = 0; i < 4; i++) {
      const wy = y - 66 + i * 44 + Math.sin(t * 1.5 + i * 2 + seed) * 4;
      g.lineBetween(cx - 20 + i * 6, wy, cx + 14 + i * 6, wy);
    }
    const len = Math.abs(shore + side * (16 + 56) - bx);
    const x0 = Math.min(bx, shore + side * (16 + 56));
    g.fillStyle(0x000000, 0.2);
    g.fillRect(x0 + 4, y - 20, len, 20);
    g.fillStyle(0x8a5e34, 1);
    g.fillRect(x0, y - 22, len, 20);
    g.fillStyle(0x5e3e20, 1);
    for (let i = 1; i * 10 < len; i++) g.fillRect(x0 + i * 10, y - 22, 2, 20);
    g.fillStyle(0x4a3018, 1);
    g.fillRect(x0, y - 22, len, 2);
    g.fillRect(x0, y - 4, len, 2);
    this.drawBoat(shore + side * (16 + 62), y + 30 + Math.sin(t * 1.3 + seed) * 3, seed);
  }

  // Windmill from above: base, slowly turning sails and a roof cap.
  drawWindmill(x, y, t) {
    const g = this.g;
    g.fillStyle(0x000000, 0.18);
    g.fillCircle(x + 8, y + 10, 30);
    g.fillStyle(0xe9dcc0, 1);
    g.fillCircle(x, y, 28);
    g.fillStyle(0xcdbd9a, 1);
    g.fillCircle(x, y, 20);
    for (let i = 0; i < 4; i++) {
      const a = t * 0.8 + (i * Math.PI) / 2;
      const c = Math.cos(a);
      const s = Math.sin(a);
      g.lineStyle(4, 0x7a5a38, 1);
      g.lineBetween(x, y, x + c * 62, y + s * 62);
      g.fillStyle(0xf8f4ea, 1);
      g.fillPoints([
        { x: x + c * 22 - s * 2, y: y + s * 22 + c * 2 },
        { x: x + c * 62 - s * 2, y: y + s * 62 + c * 2 },
        { x: x + c * 62 - s * 16, y: y + s * 62 + c * 16 },
        { x: x + c * 22 - s * 16, y: y + s * 22 + c * 16 },
      ], true);
    }
    g.fillStyle(0xb84a2a, 1);
    g.fillCircle(x, y, 11);
    g.fillStyle(0xd9603b, 1);
    g.fillCircle(x - 2, y - 2, 7);
  }

  // Little wooden rowboat, pointed at the bow, with seats and an oar.
  drawBoat(x, y, seed) {
    const g = this.g;
    const c = [0xe8503a, 0x3f8fc4, 0xf2c230][Math.floor(hash(seed + 67) * 3)];
    const hull = (k) => [
      { x: x, y: y - 38 * k }, { x: x + 15 * k, y: y - 10 * k }, { x: x + 14 * k, y: y + 26 * k },
      { x: x + 8 * k, y: y + 36 * k }, { x: x - 8 * k, y: y + 36 * k }, { x: x - 14 * k, y: y + 26 * k }, { x: x - 15 * k, y: y - 10 * k },
    ];
    g.fillStyle(0x000000, 0.18);
    g.fillPoints(hull(1).map((p) => ({ x: p.x + 4, y: p.y + 5 })), true);
    g.fillStyle(c, 1);
    g.fillPoints(hull(1), true);
    g.fillStyle(0xb88650, 1);
    g.fillPoints(hull(0.78), true);
    g.fillStyle(0x7a5a38, 1);
    g.fillRect(x - 11, y - 6, 22, 4);
    g.fillRect(x - 10, y + 12, 20, 4);
    g.lineStyle(3, 0x4a3018, 1);
    g.lineBetween(x - 20, y + 4, x + 12, y + 10);
  }

  // Drifting kite with a wobbling tail.
  drawKite(x, y, seed, t) {
    const g = this.g;
    const c = [0xe8503a, 0xf2c230, 0x3f8fc4][Math.floor(hash(seed + 69) * 3)];
    const kx = x + Math.sin(t * 0.9 + seed) * 26;
    const ky = y + Math.cos(t * 0.7 + seed) * 12;
    g.fillStyle(0x000000, 0.12);
    g.fillTriangle(kx + 22, ky + 36, kx + 6, ky + 52, kx + 38, ky + 52);
    g.lineStyle(2, 0xffffff, 0.7);
    for (let i = 0; i < 5; i++) g.lineBetween(kx + Math.sin(t * 5 + i) * 4, ky + 14 + i * 9, kx + Math.sin(t * 5 + i + 1) * 4, ky + 23 + i * 9);
    g.fillStyle(c, 1);
    g.fillTriangle(kx, ky - 18, kx - 14, ky + 4, kx, ky + 16);
    g.fillStyle(0xffffff, 1);
    g.fillTriangle(kx, ky - 18, kx + 14, ky + 4, kx, ky + 16);
    g.lineStyle(1.5, 0x000000, 0.25);
    g.lineBetween(kx, ky - 18, kx, ky + 16);
  }

  // Beach ball bouncing and rolling back and forth.
  drawBall(x, y, seed, t) {
    const g = this.g;
    const ph = t * 2 + seed;
    const bx = x + Math.sin(ph * 0.5) * 30;
    const hop = Math.abs(Math.sin(ph * 1.5)) * 18;
    g.fillStyle(0x000000, 0.18);
    g.fillEllipse(bx, y + 10, 18 - hop * 0.3, 7);
    const by = y - hop;
    const r = 9;
    for (let i = 0; i < 6; i++) {
      g.fillStyle([0xe8503a, 0xffffff, 0x3f8fc4, 0xffffff, 0xf2c230, 0xffffff][i], 1);
      g.slice(bx, by, r, ph * 3 + (i / 3) * Math.PI, ph * 3 + ((i + 1) / 3) * Math.PI);
      g.fillPath();
    }
  }

  // Warning sign placed on the sand before a roadblock.
  drawWarnSign(x, y) {
    const g = this.g;
    g.fillStyle(0x000000, 0.2);
    g.fillTriangle(x + 4, y - 20, x - 22, y + 26, x + 30, y + 26);
    g.fillStyle(0x4a3a28, 1);
    g.fillRect(x - 2, y + 18, 4, 14);
    g.fillStyle(0xffffff, 1);
    g.fillTriangle(x, y - 26, x - 26, y + 20, x + 26, y + 20);
    g.fillStyle(0xf2a516, 1);
    g.fillTriangle(x, y - 17, x - 19, y + 15, x + 19, y + 15);
    g.fillStyle(0x2b2b2b, 1);
    g.fillRect(x - 2, y - 7, 4, 14);
    g.fillCircle(x, y + 11, 2.2);
  }

  drawRock(x, y, r, color, light) {
    const g = this.g;
    g.fillStyle(0x000000, 0.15);
    g.fillCircle(x + 5, y + 6, r + 2);
    g.fillStyle(color, 1);
    g.fillCircle(x, y, r);
    g.fillStyle(light, 1);
    g.fillCircle(x - r * 0.25, y - r * 0.3, r * 0.5);
  }

  drawTumbleweed(x, y, r, rot) {
    const g = this.g;
    g.fillStyle(0x000000, 0.15);
    g.fillCircle(x + 5, y + 6, r);
    g.lineStyle(3, 0x9a6b2f, 1);
    g.strokeCircle(x, y, r);
    for (let i = 0; i < 4; i++) {
      const a = rot + (i * Math.PI) / 4;
      g.lineBetween(x + Math.cos(a) * r, y + Math.sin(a) * r, x - Math.cos(a) * r, y - Math.sin(a) * r);
    }
  }

  drawSkull(x, y, s) {
    const g = this.g;
    g.fillStyle(0xf4efe0, 1);
    g.fillCircle(x, y, s);
    g.fillRect(x - s * 0.5, y, s, s * 1.1);
    g.fillStyle(0x3a2515, 1);
    g.fillCircle(x - s * 0.4, y, s * 0.28);
    g.fillCircle(x + s * 0.4, y, s * 0.28);
  }

  drawBuilding(x, y, w, h, seed, side) {
    const g = this.g;
    const l = x - w / 2;
    const t = y - h / 2;
    g.fillStyle(0x000000, 0.25);
    g.fillRect(l + 8, t + 10, w, h);
    const walls = [0x6b6a66, 0x8a7a68, 0x5e6468];
    g.fillStyle(walls[Math.floor(hash(seed + 1) * 3)], 1);
    g.fillRect(l, t, w, h);
    g.fillStyle(0x000000, 0.28);
    g.fillRect(l + 6, t + 6, w - 12, h - 12);
    g.fillStyle(0x4a4844, 1);
    g.fillRect(l + 6, t + 6, w - 12, (h - 12) * 0.5);
    // collapsed corner and rubble
    const cw = w * (0.3 + hash(seed + 2) * 0.2);
    const ch = h * (0.25 + hash(seed + 4) * 0.2);
    const cx = side < 0 ? l + w - cw : l;
    g.fillStyle(0x23261f, 1);
    g.fillRect(cx, t, cw, ch);
    g.fillStyle(0x6b6a66, 1);
    for (let i = 0; i < 4; i++) {
      g.fillCircle(cx + hash(seed + i) * cw, t + ch + 3 + hash(seed + i * 2) * 8, 3 + hash(seed + i * 3) * 4);
    }
    g.lineStyle(2, 0x1a1a1a, 0.7);
    g.lineBetween(l + w * 0.3, t + 6, l + w * 0.45, t + h * 0.6);
    g.lineBetween(l + w * 0.45, t + h * 0.6, l + w * 0.4, t + h - 6);
  }

  drawWreck(x, y, seed) {
    const g = this.g;
    g.fillStyle(0x000000, 0.2);
    g.fillRoundedRect(x - 12, y - 22, 28, 52, 6);
    g.fillStyle(0x8a4a2a, 1);
    g.fillRoundedRect(x - 14, y - 26, 28, 52, 6);
    g.fillStyle(0x3a3d40, 1);
    g.fillRect(x - 10, y - 12, 20, 16);
    g.fillStyle(0x5a2f1b, 1);
    g.fillRect(x - 14, y + 6, 28, 8);
    g.fillStyle(0x111111, 1);
    g.fillCircle(x - 15, y - 16, 4);
    g.fillCircle(x + 15, y + 16, 4);
  }

  drawScenery() {
    const g = this.g;
    const t = this.time.now / 1000;
    const th = THEMES[themeName];
    const desert = themeName === 'desert';
    this.pcs = [this.prev, this.cur, ...this.ahead].filter(Boolean);

    g.fillStyle(th.bg, 1);
    g.fillRect(0, 0, W, H);
    if (themeName === 'beach') {
      // Static dirt patches, pebbles and small rocks fixed to the world.
      const R = 60;
      for (let k = Math.floor((this.carY - (H - CAR_Y)) / R) - 1; k <= Math.ceil((this.carY + CAR_Y) / R) + 1; k++) {
        for (let n = 0; n < 4; n++) {
          const seed = k * 11 + n * 3;
          const wyP = k * R + hash(seed + 1) * R;
          const x = 40 + hash(seed) * (W - 80) + this.roadSx(wyP) - W / 2;
          const y = this.sy(wyP);
          const pick = hash(seed + 2);
          if (pick > 0.85) {
            g.fillStyle(0x000000, 0.12);
            g.fillEllipse(x + 2, y + 4, 22, 12);
            g.fillStyle(0x8a8478, 1);
            g.fillEllipse(x, y, 20, 13);
            g.fillStyle(0xb1ab9d, 1);
            g.fillEllipse(x - 3, y - 2, 10, 6);
          } else if (pick > 0.5) {
            g.fillStyle(0x9a6f35, 0.55);
            g.fillEllipse(x, y, 34 + hash(seed + 4) * 30, 12 + hash(seed + 5) * 8);
          } else {
            g.fillStyle(0xdcbc7e, 0.9);
            g.fillCircle(x, y, 2 + hash(seed + 6) * 2.5);
            g.fillCircle(x + 9, y + 5, 1.5 + hash(seed + 7) * 2);
          }
        }
      }
    }
    if (themeName !== 'beach') g.lineStyle(3, th.lines, th.lineA);
    if (themeName !== 'beach') for (let k = Math.floor((this.carY - (H - CAR_Y)) / 130); k <= Math.ceil((this.carY + CAR_Y) / 130); k++) {
      const by = this.sy(k * 130);
      g.beginPath();
      for (let x = 0; x <= W; x += 16) {
        const y = by + Math.sin((x + k * 53 - this.camX * 0.5) * 0.04 + t) * 6;
        if (x === 0) g.moveTo(x, y); else g.lineTo(x, y);
      }
      g.strokePath();
    }

    if (th.shallow) {
      const range = (base, color, alpha, par, amp, seed) => {
        const pts = [];
        for (let i = -1; i <= 10; i++) pts.push({ x: i * 56 - this.camX * par, y: base - amp * (0.35 + hash(seed + i) * 0.65) });
        pts.push({ x: W + 60, y: base }, { x: -60, y: base });
        g.fillStyle(color, alpha);
        g.fillPoints(pts, true);
        // Fade the foot of the range back into the water.
        for (let i = 0; i < 10; i++) {
          g.fillStyle(th.bg, (i + 1) / 10);
          g.fillRect(0, base - 70 + i * 7, W, 7);
        }
      };
      range(300, 0x8fb4bb, 0.75, 0.03, 190, 40);
      range(370, 0x78a3ab, 0.8, 0.06, 150, 70);
    }

    // Sand banks with foam, anchored to the road centre line.
    for (const side of [-1, 1]) {
      const edge = (wy) => 78 + 30 * Math.sin(wy * 0.011 + (side > 0 ? 2 : 0));
      const pts = [];
      for (let y = -20; y <= H + 20; y += 10) {
        const wy = this.carY + (CAR_Y - y);
        const e = edge(wy);
        const c = this.roadSx(wy);
        pts.push({ x: c + side * (W / 2 - e), y });
      }
      const outer = side < 0 ? -10 : W + 10;
      // Filled as convex quad strips: one concave polygon triangulates badly and flickers.
      const strip = (dx, color, alpha) => {
        g.fillStyle(color, alpha);
        const ov = alpha >= 1 ? 1 : 0;
        for (let i = 0; i < pts.length - 1; i++) {
          const p0 = pts[i];
          const p1 = pts[i + 1];
          g.fillPoints([
            { x: p0.x + dx, y: p0.y - ov }, { x: p1.x + dx, y: p1.y + ov },
            { x: outer, y: p1.y + ov }, { x: outer, y: p0.y - ov },
          ], true);
        }
      };
      if (th.shallow) {
        strip(side * 40, th.shallow, 0.45);
        strip(side * 22, th.shallow, 0.6);
      }
      strip(side * 9, th.foam, th.foamA);
      strip(0, th.bank, 1);
      // Twinkling glints along the bank edge.
      if (themeName === 'beach') {
        const lo2 = this.carY + CAR_Y - H - 20;
        for (let k = Math.floor(lo2 / 52); k <= Math.ceil((this.carY + CAR_Y + 20) / 52); k++) {
          const seed = k * 2 + (side > 0 ? 1 : 0);
          const wy = k * 52;
          const tw = Math.sin(this.time.now / 230 + seed * 7);
          if (tw < 0.8) continue;
          const bx = this.roadSx(wy) + side * (W / 2 - edge(wy)) + side * (5 + hash(seed + 21) * 22);
          const by = this.sy(wy) + hash(seed + 25) * 20;
          const sz = 1.5 + 3 * tw;
          g.fillStyle(0xffffff, 0.9);
          g.fillRect(bx - sz, by - 0.8, sz * 2, 1.6);
          g.fillRect(bx - 0.8, by - sz, 1.6, sz * 2);
        }
      }
      if (th.shallow) {
        // Foam bubbles scattered along the shore, fixed to the world.
        const lo = this.carY + CAR_Y - H - 20;
        for (let k = Math.floor(lo / 26); k <= Math.ceil((this.carY + CAR_Y + 20) / 26); k++) {
          const seed = k * 2 + (side > 0 ? 1 : 0);
          const wy = k * 26;
          const bx = this.roadSx(wy) + side * (W / 2 - edge(wy)) + side * (12 + hash(seed + 11) * 34);
          g.fillStyle(0xffffff, 0.5 + hash(seed + 3) * 0.4);
          g.fillCircle(bx, this.sy(wy) + hash(seed + 5) * 10, 1.5 + hash(seed + 13) * 2.6);
        }
        // Wet-sand strip along the waterline.
        g.fillStyle(0xe6cf9a, 0.7);
        g.fillPoints([...pts, ...pts.map((p) => ({ x: p.x + side * 14, y: p.y })).reverse()], true);
      }
    }

    // Palms and rocks placed per world "bucket" so they scroll with the road.
    const B = 210;
    for (let k = Math.floor((this.carY - (H - CAR_Y)) / B) - 1; k <= Math.ceil((this.carY + CAR_Y) / B) + 1; k++) {
      for (const side of [-1, 1]) {
        const seed = k * 2 + (side > 0 ? 1 : 0);
        const wy = k * B + hash(seed) * B;
        const y = this.sy(wy);
        const inset = 18 + hash(seed + 7) * 32;
        const rc = this.roadSx(wy);
        const x = rc + side * (W / 2 - inset);
        const pick = hash(seed + 3);
        if (themeName === 'ruins') {
          if (pick > 0.3) {
            const w = 44 + hash(seed + 5) * 22;
            const h = 70 + hash(seed + 6) * 60;
            const bx = side < 0 ? w / 2 - 14 + hash(seed + 7) * 10 : W - w / 2 + 14 - hash(seed + 7) * 10;
            this.drawBuilding(rc + (bx - W / 2), y, w, h, seed, side);
          } else if (pick > 0.15) this.drawWreck(x, y, seed);
          else this.drawRock(x, y, 14, 0x6b6a66, 0x8d8b85);
        } else if (desert) {
          if (pick > 0.55) this.drawCactus(x, y, 46 + hash(seed + 5) * 30, seed);
          else if (pick > 0.35) this.drawRock(x, y, 18, 0xb8643a, 0xd98a58);
          else if (pick > 0.2) this.drawTumbleweed(x, y, 15, t * 2 + seed);
          else this.drawSkull(x, y, 11);
        } else if (themeName === 'beach' && hash(seed + 81) > 0.985) this.drawPier(this.bankX(wy, side), this.bankShore(wy, side), y, side, seed, t);
        else if (themeName === 'beach' && this.drawBeachLife(x, y, seed, t, side)) {
          // placed by drawBeachLife
        }
        else if (pick > 0.5) this.drawPalm(x, y, 46 + hash(seed + 5) * 24, hash(seed + 9) * 6);
        else if (pick > 0.28) this.drawBush(x, y, 20 + hash(seed + 5) * 12, seed);
        else {
          this.drawRock(x, y, 14 + hash(seed + 5) * 8, 0x777d83, 0xa9afb4);
          g.fillStyle(0x6c7278, 1);
          g.fillCircle(x + 26, y + 14, 3);
          g.fillCircle(x - 20, y + 20, 2.5);
        }
      }
    }

    // Warning signs on the sand a bit before each roadblock.
    for (const p of this.pcs) {
      if (p.block == null) continue;
      const wy = p.block - 300;
      const side = hash(p.y0) > 0.5 ? 1 : -1;
      this.drawWarnSign(this.roadSx(wy) + side * 100, this.sy(wy));
    }
  }

  // Returns true when this scenery slot got a beach-life item instead of the default.
  drawBeachLife(x, y, seed, t, side) {
    const r = hash(seed + 33);
    if (r > 0.95) this.drawHut(x, y, seed);
    else if (r > 0.88) return this.drawFlora(x, y, seed, t);
    else if (r > 0.81) this.drawParasol(x, y, seed);
    else if (r > 0.76) this.drawSunbather(x, y, seed);
    else if (r > 0.72) this.drawSurfboards(x, y, seed);
    else if (r > 0.69) this.drawBall(x, y, seed, t);
    else if (r > 0.66) return this.drawFlora(x, y, seed, t);
    else if (r > 0.645) this.drawLifeguard(x, y);
    else if (r > 0.635) this.drawWindmill(this.sx(side * (265 + hash(seed + 71) * 25)), y, t);
    else if (r > 0.6) this.drawKite(x, y, seed, t);
    else return this.drawFlora(x, y, seed, t);
    return true;
  }

  // Extra plant variety; returns false to fall back to the default palm, bush or rock.
  drawFlora(x, y, seed, t) {
    const f = hash(seed + 91);
    if (f > 0.8) this.drawFlowers(x, y, seed);
    else if (f > 0.62) this.drawGrass(x, y, seed, t);
    else if (f > 0.5) this.drawBroadTree(x, y, seed);
    else if (f > 0.38) this.drawAgave(x, y, seed);
    else return false;
    return true;
  }

  drawFlowers(x, y, seed) {
    const g = this.g;
    const cols = [0xf27aa8, 0xffd23a, 0xf4f4f0, 0xe8503a, 0xb07be0];
    g.fillStyle(0x000000, 0.12);
    g.fillEllipse(x + 3, y + 8, 56, 34);
    g.fillStyle(0x3f9a4a, 1);
    g.fillEllipse(x, y, 52, 32);
    g.fillStyle(0x58b85a, 1);
    g.fillEllipse(x - 3, y - 3, 38, 22);
    for (let i = 0; i < 8; i++) {
      const a = hash(seed + i * 3) * 6.28;
      const d = hash(seed + i * 5 + 1) * 17;
      const fx = x + Math.cos(a) * d;
      const fy = y + Math.sin(a) * d * 0.6;
      g.fillStyle(cols[Math.floor(hash(seed + i * 7 + 2) * cols.length)], 1);
      g.fillCircle(fx, fy, 4.2);
      g.fillStyle(0xfff3a0, 1);
      g.fillCircle(fx, fy, 1.5);
    }
  }

  // Swaying dune-grass tuft.
  drawGrass(x, y, seed, t) {
    const g = this.g;
    g.fillStyle(0x000000, 0.1);
    g.fillEllipse(x + 2, y + 6, 40, 16);
    for (let i = 0; i < 11; i++) {
      const a = -Math.PI / 2 + (i - 5) * 0.28;
      const len = 24 + hash(seed + i) * 14;
      const sway = Math.sin(t * 1.6 + seed + i) * 3;
      g.lineStyle(3, i % 2 ? 0x7fb84a : 0x5f9a3a, 1);
      g.lineBetween(x, y + 6, x + Math.cos(a) * len + sway, y + 6 + Math.sin(a) * len);
    }
  }

  // Wide leafy sea-grape tree seen from above.
  drawBroadTree(x, y, seed) {
    const g = this.g;
    const r = 34 + hash(seed + 5) * 10;
    g.fillStyle(0x000000, 0.16);
    g.fillCircle(x + 8, y + 12, r);
    g.fillStyle(0x3a8a4a, 1);
    g.fillCircle(x, y, r);
    g.fillStyle(0x4aa65a, 1);
    for (let i = 0; i < 6; i++) {
      const a = (i / 6) * 6.28 + hash(seed + i) * 0.5;
      g.fillCircle(x + Math.cos(a) * r * 0.55, y + Math.sin(a) * r * 0.55, r * 0.5);
    }
    g.fillStyle(0x6cc46a, 1);
    g.fillCircle(x - r * 0.25, y - r * 0.25, r * 0.42);
    g.fillStyle(0x8e4a8a, 1);
    for (let i = 0; i < 5; i++) g.fillCircle(x + (hash(seed + i * 2) - 0.5) * r, y + (hash(seed + i * 2 + 1) - 0.5) * r, 2.6);
  }

  drawAgave(x, y, seed) {
    const g = this.g;
    g.fillStyle(0x000000, 0.14);
    g.fillCircle(x + 4, y + 6, 24);
    for (let i = 0; i < 9; i++) {
      const a = (i / 9) * 6.28 + hash(seed) * 2;
      const ex = x + Math.cos(a) * 26;
      const ey = y + Math.sin(a) * 26;
      const px = -Math.sin(a) * 6;
      const py = Math.cos(a) * 6;
      g.fillStyle(0x4f9a8a, 1);
      g.fillTriangle(x + px, y + py, x - px, y - py, ex, ey);
      g.fillStyle(0x76bfaa, 1);
      g.fillTriangle(x + px * 0.4, y + py * 0.4, x - px * 0.4, y - py * 0.4, ex * 0.9 + x * 0.1, ey * 0.9 + y * 0.1);
    }
    g.fillStyle(0x3d7e70, 1);
    g.fillCircle(x, y, 4);
  }

  drawMist() {
    const g = this.g;
    for (let i = 0; i < 18; i++) {
      g.fillStyle(THEMES[themeName].haze, 0.82 * (1 - i / 18));
      g.fillRect(0, i * 18, W, 18);
    }
  }

  drawWaves() {
    const g = this.g;
    const t = this.time.now / 700;
    const layer = (base, color, amp, phase) => {
      const pts = [];
      for (let x = 0; x <= W; x += 8) pts.push({ x, y: base + Math.sin(x * 0.035 + t * phase) * amp });
      pts.push({ x: W, y: H }, { x: 0, y: H });
      g.fillStyle(color, 1);
      g.fillPoints(pts, true);
    };
    const low = THEMES[themeName].low;
    layer(H - 74, low[0], 9, 1);
    layer(H - 56, low[1], 8, -1.3);
  }

  drawHud() {
    const g = this.g;
    g.fillStyle(0x000000, 0.18);
    g.fillCircle(PAUSE_POS.x + 2, PAUSE_POS.y + 4, PAUSE_POS.r);
    g.fillStyle(0xffffff, 1);
    g.fillCircle(PAUSE_POS.x, PAUSE_POS.y, PAUSE_POS.r);
    g.fillStyle(0xf5b800, 1);
    g.fillCircle(PAUSE_POS.x, PAUSE_POS.y, PAUSE_POS.r - 4);
    g.fillStyle(0xffd93a, 1);
    g.fillCircle(PAUSE_POS.x, PAUSE_POS.y - 2, PAUSE_POS.r - 8);
    g.fillStyle(0xffffff, 1);
    if (this.paused) {
      g.fillTriangle(PAUSE_POS.x - 7, PAUSE_POS.y - 11, PAUSE_POS.x - 7, PAUSE_POS.y + 11, PAUSE_POS.x + 11, PAUSE_POS.y);
    } else {
      g.fillRoundedRect(PAUSE_POS.x - 9, PAUSE_POS.y - 11, 6, 22, 2);
      g.fillRoundedRect(PAUSE_POS.x + 3, PAUSE_POS.y - 11, 6, 22, 2);
    }

    if (this.dead || this.paused) {
      g.fillStyle(0x000000, 0.2);
      g.fillRoundedRect(W / 2 - 170, H / 2 - 190, 346, 316, 28);
      g.fillStyle(0x1f4f5a, 0.92);
      g.fillRoundedRect(W / 2 - 175, H / 2 - 198, 346, 316, 28);
      g.lineStyle(6, 0xffffff, 0.95);
      g.strokeRoundedRect(W / 2 - 175, H / 2 - 198, 346, 316, 28);
    }
  }

  draw() {
    const g = this.g;
    g.clear();
    this.drawScenery();

    if (this.prev) this.drawSegment(this.prev);
    this.drawSegment(this.cur);
    this.ahead.forEach((piece, i) => {
      this.drawSegment(piece, i === 0 && !this.dead ? (this.remaining() === 0 ? 0x7bff7b : 0x00e5ff) : 0);
    });

    if (this.remaining() !== 0 && !this.dead) {
      const n = this.ahead[0];
      const left = this.remaining();
      const d = Math.sign(left);
      const ay = Math.min(CAR_Y - 200, Math.max(140, this.sy(n.y0) - 110));
      const ax = this.sx(n.x);
      g.fillStyle(0x00e5ff, 0.9);
      for (let i = 0; i < Math.abs(left); i++) {
        const o = ax + d * (i * 30 - (Math.abs(left) - 1) * 15);
        g.fillTriangle(o + d * 16, ay, o - d * 8, ay - 20, o - d * 8, ay + 20);
      }
    }

    for (const m of this.marks) {
      const life = m.strong ? 2.2 : 1.4;
      g.fillStyle(0x0c0d0f, (m.strong ? 0.7 : 0.3) * Math.max(0, 1 - m.age / life));
      const w = m.strong ? 4.5 : 3;
      const mx = m.s ? this.mid(m.s, m.y) + m.off : m.x;
      g.fillRect(this.sx(mx) - w / 2, this.sy(m.y) - 4, w, 8);
    }
    if (themeName === 'beach') this.drawCrabs();

    for (const p of this.puffs) {
      if (p.age < 0) continue;
      const t = p.age / p.life;
      g.fillStyle(p.color || 0xd9c7a0, p.solid ? 1 - t * t : 0.55 * (1 - t));
      g.fillCircle(this.sx(p.x), this.sy(p.y), p.solid ? p.r : p.r * (1 + t * 2.2));
    }
    for (const r of this.rings) {
      const t = r.age / 380;
      g.lineStyle(4 * (1 - t) + 1, 0xffffff, 0.6 * (1 - t));
      g.strokeEllipse(this.sx(r.x), this.sy(r.y), 40 + 110 * t, 16 + 44 * t);
    }

    // Faint speed lines at the screen edges, stronger the faster the car goes.
    const spd = Math.min(1, Math.max(0, (speedFor(this.elapsed) - 200) / 260));
    if (spd > 0 && !this.dead) {
      const now = this.time.now / 1000;
      g.fillStyle(0xffffff, 0.06 + 0.1 * spd);
      for (let i = 0; i < 8; i++) {
        const side = i % 2 ? 1 : -1;
        const x = W / 2 + side * (150 + hash(i * 3.3) * 85);
        const len = 50 + hash(i * 7.1) * 60 * (0.5 + spd);
        const y = ((now * (260 + 160 * spd) * (0.6 + hash(i * 1.7) * 0.8) + hash(i) * H) % (H + len)) - len;
        g.fillRect(x - 1, y, 2, len);
      }
    }

    // Vignette closes in at high speed.
    if (spd > 0.05 && !this.dead) {
      for (let i = 0; i < 8; i++) {
        g.lineStyle(16, 0x000000, 0.045 * spd * (8 - i) / 8 * 2);
        g.strokeRect(i * 14 + 8, i * 14 + 8, W - i * 28 - 16, H - i * 28 - 16);
      }
    }

    // Slow day-to-sunset colour shift.
    const dusk = 0.5 - 0.5 * Math.cos((this.elapsed / 120) * Math.PI * 2);
    if (dusk > 0.01) {
      g.fillStyle(0xff7a30, 0.22 * dusk);
      g.fillRect(0, 0, W, H);
      g.fillStyle(0x3a1a5a, 0.16 * dusk);
      g.fillRect(0, 0, W, H);
    }
    // Lens flare from the low sun.
    if (dusk > 0.35) {
      const fa = (dusk - 0.35) / 0.65;
      const fx = W - 70 + Math.sin(this.time.now / 1500) * 6;
      for (const [r, a] of [[90, 0.07], [60, 0.1], [34, 0.16], [16, 0.3]]) {
        g.fillStyle(0xffd9a0, a * fa);
        g.fillCircle(fx, 90, r);
      }
      for (const [k, r, a] of [[0.35, 14, 0.1], [0.6, 22, 0.07], [0.9, 9, 0.12]]) {
        g.fillStyle(0xffb070, a * fa);
        g.fillCircle(fx + (W / 2 - fx) * k * 1.6, 90 + (H / 2 - 90) * k * 0.9, r);
      }
    }

    // Leaves and petals drifting down the screen, blown sideways by speed.
    {
      const now2 = this.time.now / 1000;
      for (let i = 0; i < 12; i++) {
        const sp = 70 + hash(i * 2.3) * 70 + 160 * spd;
        const y = (now2 * sp + hash(i * 5.1) * H) % (H + 40) - 20;
        const x = (hash(i * 9.7) * W + Math.sin(now2 * 1.6 + i) * 24 - y * 0.15 * (0.4 + spd) + W * 2) % W;
        const rot = now2 * 3 + i;
        const petal = i % 3 === 0;
        g.fillStyle(petal ? 0xff9ec0 : 0x7fcf55, 0.85);
        g.fillEllipse(x, y, 9 + Math.abs(Math.cos(rot)) * 3, 4 + Math.abs(Math.sin(rot)) * 2.5);
      }
    }

    // Gulls drifting across the sky every so often.
    if (!this.gull && Math.random() < 0.01) {
      const dir = Math.random() < 0.5 ? 1 : -1;
      this.gull = { x: dir > 0 ? -30 : W + 30, y: 120 + Math.random() * 380, dir, t: 0 };
    }
    if (this.gull) {
      const b = this.gull;
      b.x += b.dir * 90 * (this.game.loop.delta / 1000);
      b.t += this.game.loop.delta / 1000;
      const flap = Math.sin(b.t * 9) * 6;
      for (const o of [0, 26]) {
        const gx = b.x - b.dir * o;
        const gy = b.y + o * 0.3;
        g.lineStyle(3, 0xffffff, 0.9);
        g.beginPath();
        g.moveTo(gx - 9, gy - flap);
        g.lineTo(gx, gy + 2);
        g.lineTo(gx + 9, gy - flap);
        g.strokePath();
      }
      if (b.x < -80 || b.x > W + 80) this.gull = null;
    }

    const slide = this.cur.tx - this.cur.x;
    const heading = Math.atan2(this.cur.slant || 0, this.cur.y1 - this.cur.y0);
    const dtS = Math.min(0.05, (this.game.loop.delta || 16) / 1000);
    this.headA += (heading - this.headA) * Math.min(1, dtS * 18);
    const spin = this.dead ? this.crashDir * (1 - Math.pow(1 - Math.min(this.crashAge / 0.6, 1), 2)) * 7.5 : 0;
    const lean = Phaser.Math.Clamp(slide * 0.006, -0.5, 0.5) + this.headA + spin;
    const drift = this.dead ? this.crashDir * 40 * (1 - Math.exp(-this.crashAge * 6)) : 0;
    const cx = this.sx(this.carX()) + drift + Math.sin(this.time.now / 25) * 1.5 * this.kick;
    const cy = CAR_Y + 3 * this.kick + Math.sin(this.time.now / 70) * 0.8 - (this.dead ? 20 * (1 - Math.exp(-this.crashAge * 6)) : 0);
    const air = this.airT > 0 ? Math.sin(Math.PI * Math.pow(1 - this.airT / this.airDur, 0.6)) : 0;
    // Stretch in the air, squash on landing.
    const sw = 1 + 0.18 * this.squash - 0.06 * air;
    const sh = 1 - 0.18 * this.squash + 0.1 * air;
    const make = (sc, lift) => (x, y) => {
      const px = x * sw;
      const py = y * sh;
      return {
        x: cx + sc * (px * Math.cos(lean) - py * Math.sin(lean)),
        y: cy - lift + sc * (px * Math.sin(lean) + py * Math.cos(lean)),
      };
    };
    const flat = make(1, 0);
    let rot = make(1 + 0.3 * air, 46 * air);
    const box = (x0, y0, x1, y1) => [rot(x0, y0), rot(x1, y0), rot(x1, y1), rot(x0, y1)];

    if (this.combo >= 5 && !this.dead) {
      const gl = 0.18 + 0.1 * Math.sin(this.time.now / 120);
      g.fillStyle(0xffd23f, gl);
      g.fillCircle(cx, cy - 46 * air, 58);
      g.fillStyle(0xffd23f, gl);
      g.fillCircle(cx, cy - 46 * air, 42);
    }

    // Soft shadow stays on the road while the car is in the air
    g.fillStyle(0x000000, 0.25 - 0.1 * air);
    g.fillPoints([flat(-17, -26), flat(19, -26), flat(19, 32), flat(-17, 32)], true);

    const rr = (x0, y0, x1, y1, r) => {
      const pts = [];
      for (const [cx2, cy2, a0] of [[x1 - r, y0 + r, -90], [x1 - r, y1 - r, 0], [x0 + r, y1 - r, 90], [x0 + r, y0 + r, 180]]) {
        for (let k = 0; k <= 4; k++) {
          const a = ((a0 + k * 22.5) * Math.PI) / 180;
          pts.push(rot(cx2 + r * Math.cos(a), cy2 + r * Math.sin(a)));
        }
      }
      return pts;
    };
    const fill = (c, pts, a = 1) => { g.fillStyle(c, a); g.fillPoints(pts, true); };

    fill(0x000000, [flat(-18, -26), flat(20, -26), flat(20, 32), flat(-18, 32)], 0.25 - 0.1 * air);
    for (const [wx, wy] of [[-21, -22], [13, -22], [-21, 8], [13, 8]]) {
      fill(0x1b1b1f, rr(wx, wy, wx + 8, wy + 15, 3));
      fill(0x5b5f66, rr(wx + (wx < 0 ? 0 : 5), wy + 4, wx + (wx < 0 ? 3 : 8), wy + 11, 1));
    }
    const red = this.dead ? 0xff4b4b : 0xe63946;
    fill(0xa82431, rr(-17, -28, 17, 30, 10));
    fill(red, rr(-16, -29, 15, 28, 10));
    fill(0xff6b73, rr(-12, -27, 11, -12, 7), 0.8);
    fill(0xb82a36, rr(9, -12, 14, 24, 3), 0.55);
    fill(0xf04a56, rr(-11, -4, 10, 9, 5));
    fill(0x9fe0ff, rr(-11, -15, 11, -4, 4));
    fill(0xffffff, rr(-8, -14, -3, -7, 2), 0.65);
    fill(0x6fb8e0, rr(-9, 9, 9, 15, 3));
    fill(0xfff1a8, rr(-13, -28, -7, -23, 2.5));
    fill(0xfff1a8, rr(6, -28, 12, -23, 2.5));
    fill(0xff8a3d, rr(-13, 26, -8, 29, 1.5));
    fill(0xff8a3d, rr(7, 26, 12, 29, 1.5));

    this.drawMist();
    this.drawHud();
  }
}

new Phaser.Game({
  type: Phaser.AUTO,
  parent: 'game',
  width: W,
  height: H,
  backgroundColor: '#10131a',
  scale: { mode: Phaser.Scale.FIT, autoCenter: Phaser.Scale.CENTER_BOTH },
  scene: GameScene,
});
