import Phaser from 'phaser';
import { LoadingScene, MenuScene, WORLDS } from './menu.js';
import { SettingsScene, CreditsScene, HowToScene } from './screens.js';
import { sfx } from './sfx.js';
import {
  store, bestKey, fadeIn, go, button, soundToggle, drawPanel, text as uiText,
  UNLOCK_AT, addTotal, unlockedFor, fmt, drawBar, UI,
} from './ui.js';
import { W, H, CAR_Y, ROAD_W, hash, leafPts } from './shared.js';
import { THEME_MODS, loadTheme, loadAllThemes } from './themes/index.js';

const CAM_RATE = 7;
const SWIPE_PX = 24;

const PIECES_AHEAD = 4;
const STEP = 70;
const X_LIMIT = STEP * 2;

const FONT = 'Arial Black, Impact, sans-serif';
// Beach and Jungle are drawn by GameScene itself; every other level is a module in src/themes/.
const BUILTIN = {
  beach: { bg: 0xc89f5e, foam: 0xe4c88c, foamA: 1, bank: 0xf1deac, shadow: 0x4a3010, plank: [156, 154, 150], haze: 0xf0dcae },
  jungle: { bg: 0x4a8f3c, foam: 0x2a6230, foamA: 1, bank: 0x2a6230, edgeShade: 0.13, shadow: 0x0f2a10, plank: [160, 152, 130], haze: 0xd4e8c8, spray: [0x6b4f2a, 0x8a6a3a, 0x6fbf4a] },
};
const PIERS = {
  beach: { rim: 0xf4efe2, water: 0x4fb8d6, deep: 0x3aa0c4, ripple: 0.5, deck: 0x8a5e34, boat: (s, x, y, seed) => s.drawBoat(x, y - 2, seed) },
  jungle: {
    rim: 0x6b5434, water: 0x3f8f7a, deep: 0x2f7a68, ripple: 0.3, deck: 0x9a7a44,
    extra: (s, cx, y, seed, t) => s.drawLilyPads(cx, y, seed, t),
    boat: (s, x, y, seed) => s.drawCanoe(x, y + 2, seed),
  },
};
BUILTIN.beach.pier = PIERS.beach;
BUILTIN.jungle.pier = PIERS.jungle;
const params = new URLSearchParams(location.search);
const THEME_ORDER = WORLDS.map((w) => w.theme);
const PLAY = params.get('play');
let themeName = PLAY || params.get('theme') || 'beach';
const PAUSE_POS = { x: 46, y: 46, r: 28 };
// Dev helpers: ?auto drives the car, ?force / ?force2 pin the scenery rolls, ?pier forces water inlets, ?dusk pins the light, ?t pauses after N ms.
const AUTO = params.has('auto');
const FORCE = params.has('force') ? Number(params.get('force')) : null;
const FORCE2 = params.has('force2') ? Number(params.get('force2')) : null;
const DUSK = params.has('dusk') ? Number(params.get('dusk')) : null;
if (!PLAY) loadAllThemes();

const JUMP_DIST = 150;
let jumpedEver = false;
const speedFor = (seconds) => Math.min(460, 170 + seconds * 2.5) + 35 * Math.max(0, 1 - seconds / 15);
const maxStepsFor = (score) => (score < 4 ? 1 : score < 12 ? 2 : 3);
const lengthFor = (score) => Math.max(220, 280 - score);


class GameScene extends Phaser.Scene {
  constructor() {
    super('Game');
  }

  init(data) {
    this.initData = data || {};
    this.ready = false;
    if (data && Number.isInteger(data.world)) this.world = data.world;
    else if (PLAY && !(data && data.theme)) this.world = Math.max(0, WORLDS.findIndex((w) => w.theme === PLAY));
    else this.world = Number(store.get('shift-ahead-world', 0)) || 0;
    if (data && data.theme) themeName = data.theme;
  }

  get th() { return BUILTIN[themeName] || THEME_MODS[themeName] || BUILTIN.beach; }

  // Main scenery roll for a slot (salt 33) or the flora roll (salt 91); ?force / ?force2 pin them for previews.
  roll(seed, salt = 33) {
    if (salt === 33 && FORCE != null) return FORCE;
    if (salt === 91 && FORCE2 != null) return FORCE2;
    if (salt === 81 && params.has('pier')) return 1;
    return hash(seed + salt);
  }

  // 0 at midday, 1 at sunset; one full cycle every two minutes.
  duskF() { return DUSK != null ? DUSK : 0.5 - 0.5 * Math.cos((this.elapsed / 120) * Math.PI * 2); }

  create() {
    if (!BUILTIN[themeName] && !THEME_MODS[themeName]) {
      loadTheme(themeName).then((m) => {
        if (!m) { themeName = 'beach'; this.initData = { ...this.initData, theme: 'beach' }; }
        this.scene.restart(this.initData);
      });
      return;
    }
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
    this.banked = false;
    this.progress = null;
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

    this.hint = this.add.text(W / 2, H - 26, 'Swipe the NEXT piece into place - left / right', {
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

    this.resultsShown = false;
    this.pausePanel = null;

    this.input.on('pointerdown', (p) => {
      if (this.dead || this.paused) return;
      sfx.engineStart();
      if (Math.hypot(p.x - PAUSE_POS.x, p.y - PAUSE_POS.y) < PAUSE_POS.r + 6) {
        this.setPaused(true);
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
    kb.on('keydown-T', () => {
      const next = THEME_ORDER[(THEME_ORDER.indexOf(themeName) + 1) % THEME_ORDER.length];
      if (BUILTIN[next] || THEME_MODS[next]) themeName = next;
      else loadTheme(next).then((m) => { if (m) themeName = next; });
    });
    kb.on('keydown-LEFT', () => this.swipe(-1));
    kb.on('keydown-A', () => this.swipe(-1));
    kb.on('keydown-RIGHT', () => this.swipe(1));
    kb.on('keydown-D', () => this.swipe(1));
    kb.on('keydown-UP', () => this.jump());
    kb.on('keydown-W', () => this.jump());
    kb.on('keydown-SPACE', () => this.jump());
    kb.on('keydown-P', () => this.setPaused(!this.paused));
    kb.on('keydown-ESC', () => {
      if (this.resultsShown) this.toMenu();
      else this.setPaused(!this.paused);
    });
    kb.on('keydown-ENTER', () => {
      if (this.paused) this.setPaused(false);
      else if (this.resultsShown) this.restartRun();
    });

    this.onHidden = () => this.setPaused(true);
    this.game.events.on('hidden', this.onHidden);
    this.events.once('shutdown', () => {
      this.game.events.off('hidden', this.onHidden);
      sfx.engineSet(0, false);
    });
    if (params.has('t')) this.time.delayedCall(Number(params.get('t')), () => this.scene.pause());
    this.ready = true;
    fadeIn(this);
  }

  setPaused(on) {
    if (this.dead || this.leaving || on === this.paused) return;
    this.paused = on;
    this.ptr = null;
    if (on) this.showPause();
    else this.hidePause();
  }

  // Panels arrive from one side and leave to the other, like a road piece shifting through.
  slidePanel(box, dim) {
    box.x = -W / 2;
    this.tweens.add({ targets: box, x: W / 2, duration: 380, ease: 'Back.Out' });
    dim.setAlpha(0);
    this.tweens.add({ targets: dim, alpha: 1, duration: 200 });
  }

  panelBase(h) {
    const c = this.add.container(0, 0).setDepth(30);
    const dim = this.add.rectangle(W / 2, H / 2, W, H, 0x10131a, 0.6).setInteractive();
    const box = this.add.container(W / 2, 455);
    const g = this.add.graphics();
    drawPanel(g, 0, 0, 350, h);
    box.add(g);
    c.add([dim, box]);
    return { c, dim, box };
  }

  worldName() {
    return (WORLDS[this.world] || WORLDS[0]).name.toUpperCase();
  }

  showPause() {
    const { c, dim, box } = this.panelBase(440);
    box.add([
      uiText(this, 0, -166, 'PAUSED', 38, '#fff4e0', { stroke: '#14161b', strokeThickness: 7 }).setShadow(0, 4, '#1aa3b0', 0, true, true),
      uiText(this, 0, -124, this.worldName(), 15, '#22c7d6'),
      button(this, 0, -52, 'RESUME', () => this.setPaused(false), { w: 250, h: 64, size: 26 }),
      button(this, 0, 24, 'RESTART', () => this.restartRun(), { w: 250, h: 58, style: 'cyan', size: 22 }),
      button(this, 0, 94, 'MAIN MENU', () => this.toMenu(), { w: 250, h: 58, style: 'cyan', size: 22 }),
      soundToggle(this, -45, 166, 'sound'),
      soundToggle(this, 45, 166, 'music'),
    ]);
    this.slidePanel(box, dim);
    this.pausePanel = { c, dim, box };
  }

  hidePause() {
    const p = this.pausePanel;
    this.pausePanel = null;
    if (!p) return;
    p.dim.disableInteractive();
    p.box.each((o) => o.input && o.disableInteractive());
    this.tweens.add({ targets: p.box, x: W * 1.5, duration: 240, ease: 'Back.In' });
    this.tweens.add({ targets: p.dim, alpha: 0, duration: 240, onComplete: () => p.c.destroy() });
  }

  showResults() {
    if (this.resultsShown || this.leaving) return;
    this.resultsShown = true;
    const m = this.meters();
    const pr = this.progress || { before: 0, after: 0 };
    const k0 = unlockedFor(pr.before);
    const u = unlockedFor(pr.after) > k0 ? 20 : 0;
    const { dim, box } = this.panelBase(560 + u * 2);
    const head = m < 20 ? 'OUCH!' : m < 100 ? 'NICE RUN!' : m < 250 ? 'GREAT RUN!' : 'AMAZING RUN!';
    const dist = uiText(this, 0, -92 - u, '0 m', 64, '#ffd23f', { stroke: '#14161b', strokeThickness: 8 });
    const label = uiText(this, 0, 42 - u, '', 14, '#9aa0ae');
    const barG = this.add.graphics();
    const barT = uiText(this, 0, 66 - u, '', 13, '#fff4e0', { stroke: '#14161b', strokeThickness: 4 });
    box.add([
      uiText(this, 0, -244 - u, this.worldName(), 15, '#22c7d6'),
      uiText(this, 0, -204 - u, head, 36, '#fff4e0', { stroke: '#14161b', strokeThickness: 7 }).setShadow(0, 4, '#1aa3b0', 0, true, true),
      uiText(this, 0, -162 - u, this.crashReason || '', 16, '#9aa0ae'),
      dist,
      uiText(this, 0, (this.newBest ? 12 : -14) - u, `Best  ${this.best} m`, 18, '#fff4e0'),
      label, barG, barT,
      button(this, 0, 150 + u, 'TRY AGAIN', () => this.restartRun(), { w: 260, h: 64, size: 26 }),
      button(this, 0, 226 + u, 'MAIN MENU', () => this.toMenu(), { w: 260, h: 58, style: 'cyan', size: 22 }),
    ]);
    const countMs = Math.min(1000, 300 + m * 5);
    this.tweens.addCounter({
      from: 0, to: m, duration: countMs, delay: 250, ease: 'Cubic.Out',
      onUpdate: (tw) => dist.setText(`${Math.round(tw.getValue())} m`),
      onComplete: () => dist.setText(`${m} m`),
    });

    // Progress towards the next world fills alongside the distance counter, popping a ribbon on each unlock.
    const showProg = (v) => {
      const k = unlockedFor(v);
      barG.clear();
      if (k > WORLDS.length) {
        label.setText('ALL WORLDS CONQUERED!').setColor('#ffd23f');
        drawBar(barG, -130, 56 - u, 260, 20, 1);
        barT.setText(`${fmt(v)} m DRIVEN`);
        return k;
      }
      const base = UNLOCK_AT[k - 2] || 0;
      const need = UNLOCK_AT[k - 1];
      label.setText(`NEXT: ${k === WORLDS.length ? 'GOLDEN TROPHY' : WORLDS[k].name.toUpperCase()}`);
      drawBar(barG, -130, 56 - u, 260, 20, (v - base) / (need - base));
      barT.setText(`${fmt(v - base)} / ${fmt(need - base)} m`);
      return k;
    };
    let lastK = showProg(pr.before);
    let ribbon = null;
    const unlocked = (k) => {
      if (!ribbon) {
        ribbon = { bg: this.add.graphics(), t: uiText(this, 0, -1, '', 17, '#2a2420') };
        ribbon.c = this.add.container(0, 96, [ribbon.bg, ribbon.t]);
        box.add(ribbon.c);
      }
      ribbon.t.setText(k > WORLDS.length ? 'GOLDEN TROPHY WON!' : `${WORLDS[k - 1].name.toUpperCase()} UNLOCKED!`).setFontSize(17);
      if (ribbon.t.width > 290) ribbon.t.setFontSize(14);
      const rw = ribbon.t.width + 40;
      ribbon.bg.clear();
      ribbon.bg.fillStyle(0x000000, 0.3).fillRoundedRect(-rw / 2 + 2, -14, rw, 34, 17);
      ribbon.bg.fillStyle(UI.cyan, 1).fillRoundedRect(-rw / 2, -18, rw, 34, 17);
      this.tweens.killTweensOf(ribbon.c);
      ribbon.c.setScale(0.3);
      this.tweens.add({ targets: ribbon.c, scale: 1, duration: 380, ease: 'Back.Out' });
      sfx.unlock();
    };
    const step = (v) => {
      const k = showProg(v);
      if (k > lastK) { lastK = k; unlocked(k); }
    };
    this.tweens.addCounter({
      from: pr.before, to: pr.after, duration: countMs, delay: 250, ease: 'Cubic.Out',
      onUpdate: (tw) => step(tw.getValue()),
      onComplete: () => step(pr.after),
    });

    if (this.newBest) {
      const badge = this.add.container(0, -36 - u);
      const bg = this.add.graphics();
      bg.fillStyle(0x000000, 0.3).fillRoundedRect(-74, -14, 152, 34, 17);
      bg.fillStyle(0xffd23f, 1).fillRoundedRect(-76, -18, 152, 34, 17);
      badge.add([bg, uiText(this, 0, -1, 'NEW BEST!', 18, '#2a2420')]);
      badge.setScale(0);
      box.add(badge);
      this.tweens.add({ targets: badge, scale: 1, duration: 360, delay: 250 + countMs, ease: 'Back.Out' });
      this.tweens.add({ targets: badge, scale: 1.08, duration: 520, delay: 610 + countMs, yoyo: true, repeat: -1, ease: 'Sine.InOut' });
    }
    this.slidePanel(box, dim);
  }

  restartRun() {
    if (this.leaving) return;
    this.bankRun();
    this.scene.restart({ world: this.world, theme: themeName });
  }

  toMenu() {
    this.bankRun();
    sfx.engineSet(0, false);
    go(this, 'MainMenu');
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
    const center = this.cur.tx + (this.cur.slant || 0);
    const maxSteps = maxStepsFor(this.score);
    const slantChance = params.has('slant') ? 0.8 : 0.2;
    let piece = null;
    for (let tries = 0; tries < 30 && !piece; tries++) {
      const slant = Math.random() < slantChance ? (Math.random() < 0.5 ? -STEP : STEP) : 0;
      const dir = Math.random() < 0.5 ? -1 : 1;
      const steps = Phaser.Math.Between(slant ? 0 : 1, maxSteps);
      const x = fx + dir * steps * STEP;
      if (Math.abs(x - center) > X_LIMIT + 1e-6 || Math.abs(x + slant - center) > X_LIMIT + 1e-6) continue;
      piece = { x, tx: x, slant, y0: from.y1, y1: from.y1 + lengthFor(this.score), dir, steps };
    }
    const blockChance = params.has('block') ? 0.8 : this.score + this.ahead.length < 2 ? 0 : 0.18;
    if (piece && from.block == null && Math.random() < blockChance) {
      piece.block = piece.y0 + (piece.y1 - piece.y0) * 0.6;
      this.blockSeen = true;
    }
    if (!piece) {
      const dir = fx > center ? -1 : 1;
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
    return Math.round(((this.cur.tx + (this.cur.slant || 0)) - this.ahead[0].tx) / STEP);
  }

  swipe(dir) {
    if (this.dead) {
      if (this.resultsShown) this.restartRun();
      return;
    }
    if (this.paused) return;
    const next = this.ahead[0];
    const center = this.cur.tx + (this.cur.slant || 0);
    const tx = Phaser.Math.Clamp(next.tx + dir * STEP,
      Math.min(center - X_LIMIT - STEP, next.tx),
      Math.max(center + X_LIMIT + STEP, next.tx));
    if (tx === next.tx) return;
    this.hint.setVisible(false);
    next.tx = tx;
    this.swipes += 1;
    this.lastSwipeAt = this.time.now;
    sfx.slide();
    this.emitSpray(dir);
  }

  // Pickup: slides the next piece into line with the current road's exit.
  magnetAlign() {
    const next = this.ahead[0];
    next.tx = this.cur.tx + (this.cur.slant || 0);
    this.lastSwipeAt = this.time.now;
    this.rings.push({ x: this.carX(), y: this.carY, age: 0 });
    sfx.pop();
    sfx.slide();
    this.emitSpray(Math.sign(next.tx - next.x) || 1);
    if (!this.magnetHinted) {
      this.magnetHinted = true;
      this.popText('MAGNET! ROAD ALIGNED', '#7bff7b');
    } else this.popText('ALIGNED!', '#7bff7b');
  }

  // Sand (or mud and leaves) thrown off the road edges as the pieces slide.
  emitSpray(dir) {
    const sp = this.th.spray || [0xe4c88c];
    const next = this.ahead[0];
    const y = Phaser.Math.Clamp(this.carY + 250, next.y0 + 20, next.y1 - 20);
    for (const edge of [-1, 1]) {
      for (let n = 0; n < 7; n++) {
        this.puffs.push({
          x: this.mid(next, y) + edge * (ROAD_W / 2 + 2),
          y: y + Phaser.Math.Between(-20, 20),
          vx: dir * Phaser.Math.Between(40, 140) + edge * Phaser.Math.Between(0, 40),
          vy: Phaser.Math.Between(-30, 30),
          r: Phaser.Math.Between(2, 4),
          age: 0,
          life: Phaser.Math.Between(250, 480),
          color: sp[n % sp.length],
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

  // Leaves (or the theme's own debris) shaken loose by a heavy landing.
  emitLeaves() {
    const cols = this.th.leaves || [0xff9ec0, 0x7fcf55, 0x7fcf55];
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
        color: cols[n % cols.length],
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

  // Geckos that dart sideways off the road as the car gets close.
  drawLizards() {
    const g = this.g;
    const now = this.time.now / 1000;
    const B = 420;
    for (let k = Math.floor((this.carY - (H - CAR_Y)) / B) - 1; k <= Math.ceil((this.carY + CAR_Y) / B); k++) {
      const seed = k * 7 + 1;
      const wy = k * B + hash(seed) * B;
      const d = hash(seed + 1) > 0.5 ? 1 : -1;
      const near = this.carY - (wy - 320);
      const run = Math.max(0, Math.min(near, 500)) * 0.75;
      const y = this.sy(wy);
      if (y < -30 || y > H + 30) continue;
      const x = W / 2 + d * (95 + hash(seed + 2) * 30 + run);
      const moving = run > 0 && run < 375;
      const step = moving ? Math.sin(now * 32) : 0;
      const col = [0x5fbf3a, 0x2fb0a0, 0xe8a030][Math.floor(hash(seed + 3) * 3)];
      g.fillStyle(0x000000, 0.15);
      g.fillEllipse(x + 2, y + 6, 34, 10);
      let px = x - d * 8;
      let py = y;
      for (let i = 1; i <= 5; i++) {
        const nx = x - d * (8 + i * 5);
        const ny = y + Math.sin(now * (moving ? 26 : 3) + i * 0.9) * i * 0.8;
        g.lineStyle(5 - i * 0.8, col, 1);
        g.lineBetween(px, py, nx, ny);
        px = nx;
        py = ny;
      }
      g.lineStyle(2.5, col, 1);
      for (const lx of [-5, 5]) {
        for (const s of [-1, 1]) {
          const swing = step * s * (lx > 0 ? 1 : -1) * 3;
          g.lineBetween(x + d * lx, y, x + d * (lx + 3) + swing, y + s * 8);
        }
      }
      g.fillStyle(col, 1);
      g.fillEllipse(x, y, 20, 9);
      g.fillCircle(x + d * 10, y, 4.5);
      g.fillStyle(0xffffff, 0.35);
      g.fillEllipse(x - d * 1, y - 1, 12, 3);
      g.fillStyle(0x1a1a1a, 1);
      g.fillCircle(x + d * 11, y - 3, 1.3);
      g.fillCircle(x + d * 11, y + 3, 1.3);
    }
  }

  // Macaw seen from above, flying along the x axis in direction d.
  drawParrot(x, y, d, t, blue) {
    const g = this.g;
    const [main, wingC, cover] = blue ? [0x2f7fe0, 0x1f5fb8, 0xffd23f] : [0xe23b2b, 0x2f6fd0, 0xffd23f];
    const span = 15 + Math.sin(t * 10) * 7;
    g.fillStyle(main, 1);
    g.fillTriangle(x - d * 6, y - 3, x - d * 6, y + 3, x - d * 28, y + Math.sin(t * 4) * 2);
    for (const s of [-1, 1]) {
      g.fillStyle(wingC, 1);
      g.fillPoints([{ x: x + d * 5, y }, { x: x + d * 1, y: y + s * span }, { x: x - d * 9, y: y + s * span * 0.8 }, { x: x - d * 6, y }], true);
      g.fillStyle(cover, 1);
      g.fillPoints([{ x: x + d * 4, y }, { x: x + d * 1, y: y + s * span * 0.45 }, { x: x - d * 5, y: y + s * span * 0.4 }, { x: x - d * 4, y }], true);
    }
    g.fillStyle(main, 1);
    g.fillEllipse(x, y, 20, 8);
    g.fillCircle(x + d * 9, y, 4.5);
    g.fillStyle(0xffffff, 1);
    g.fillCircle(x + d * 10, y, 2.2);
    g.fillStyle(0x2a2a2a, 1);
    g.fillTriangle(x + d * 12, y - 2.5, x + d * 12, y + 2.5, x + d * 16, y + 1);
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
    if (!this.ready) return;
    sfx.musicSet(this.dead || this.paused ? 0.07 : 0.16);
    if (this.paused) { sfx.engineSet(0, false); this.draw(); return; }
    const dt = delta / 1000;
    if (this.freeze > 0) { this.freeze -= dt; this.draw(); return; }
    if (AUTO && !this.dead) this.autopilot();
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
          this.crash('Crashed into a roadblock');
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
      spring(this.ahead[0]);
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
          this.crash('Missed the turn');
        } else {
          this.cur.x = this.cur.tx;
          this.cur.vx = 0;
          const late = this.swipes > 0 && this.time.now - this.lastSwipeAt < 110;
          if (this.swipes <= this.need) this.combo += 1; else this.combo = 0;
          this.prev = this.cur;
          this.cur = this.ahead.shift();
          // Finish a last-moment slide at the joint so the car never shifts sideways.
          this.cur.x = this.cur.tx;
          this.cur.vx = 0;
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

  // Dev-only: lines the road up and hops roadblocks so previews can run long distances.
  autopilot() {
    const r = this.remaining();
    if (r !== 0 && this.time.now - this.lastSwipeAt > 90) this.swipe(Math.sign(r));
    for (const p of [this.cur, ...this.ahead.slice(0, 1)]) {
      if (p.block != null && p.block > this.carY && p.block - this.carY < 90 && this.airT <= 0) this.jump();
    }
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
    const prev = Number(store.get(bestKey(this.world), 0)) || 0;
    this.newBest = m > prev;
    this.best = Math.max(m, prev);
    store.set(bestKey(this.world), this.best);
    this.bankRun();
    this.crashReason = reason;
    this.time.delayedCall(850, () => this.showResults());
  }

  // Every metre driven counts towards unlocking worlds, including runs quit from the pause menu.
  bankRun() {
    if (this.banked || !this.cur) return;
    this.banked = true;
    const m = this.meters();
    const after = addTotal(m);
    this.progress = { before: after - m, after };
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
    this.g.fillStyle(this.th.shadow, 0.35);
    this.g.fillPoints(this.band(s, s.y0, s.y1, -ROAD_W / 2 + 7, ROAD_W / 2 + 7).map((p) => ({ x: p.x, y: p.y + 9 })), true);
  }

  drawSegment(s, outline) {
    const g = this.g;
    const top = this.sy(s.y1);
    const bottom = this.sy(s.y0);
    if (bottom < 0 || top > H) return;
    const HW = ROAD_W / 2;
    const th = this.th;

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
      const pl = th.plank;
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
      if (th.road) th.road(this, k, left, sy0, sy1, HW, s);
      if (themeName === 'jungle') {
        // Moss creeping over the old stone slabs, plus the odd hairline crack.
        if (hash(k * 7.3) > 0.7) {
          const ms = hash(k * 3.7) > 0.5 ? 1 : -1;
          const mx = left + HW + ms * (HW - 18 - hash(k * 2.9) * 8);
          const my = (sy0 + sy1) / 2 + (hash(k * 4.1) - 0.5) * 8;
          for (let j = 0; j < 3; j++) {
            const bx = mx - ms * j * 7 + (hash(k * 5.3 + j) - 0.5) * 6;
            const by = my + (hash(k * 6.7 + j) - 0.5) * 12;
            const bw = 8 + hash(k * 8.9 + j) * 9 - j * 2;
            g.fillStyle(0x4f8a34, 0.85);
            g.fillEllipse(bx, by, bw, bw * 0.6);
            g.fillStyle(0x7cbf4a, 0.85);
            g.fillEllipse(bx - 1.5, by - 1, bw * 0.5, bw * 0.25);
          }
        }
        if (hash(k * 9.1) > 0.85) {
          g.lineStyle(2, 0x5a5444, 0.7);
          let cx0 = left + 20 + hash(k * 1.9) * (ROAD_W - 40);
          let cy0 = sy1 + 4;
          g.beginPath();
          g.moveTo(cx0, cy0);
          for (let j = 1; j <= 3; j++) {
            cx0 += (hash(k * 11 + j) - 0.5) * 22;
            cy0 += (sy0 - sy1 - 8) / 3;
            g.lineTo(cx0, cy0);
          }
          g.strokePath();
        }
      }
    }

    // Chunky slab bevel: light rim on the sides and near end, darker far end.
    g.fillStyle(th.rim || 0xeceeea, 1);
    g.fillPoints(this.band(s, s.y0, s.y1, -HW, -HW + 8), true);
    g.fillPoints(this.band(s, s.y0, s.y1, HW - 6, HW), true);
    g.fillStyle(0x000000, 0.18);
    g.fillPoints(this.band(s, s.y1 - 4, s.y1, -HW, HW), true);

    g.fillStyle(th.dash || 0xffffff, 1);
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

  // Small inlet carved into the bank with a wooden pier and a moored boat; colours and boat come from the theme's pier config.
  drawPier(bx, shore, y, side, seed, t, cfg = this.th.pier || PIERS.beach) {
    const g = this.g;
    const w = 100;
    const h = 190;
    const cx = shore + side * (16 + w / 2);
    g.fillStyle(cfg.rim, 1);
    g.fillRoundedRect(cx - w / 2 - 8, y - h / 2 - 8, w + 16, h + 16, 50);
    g.fillStyle(cfg.water, 1);
    g.fillRoundedRect(cx - w / 2, y - h / 2, w, h, 44);
    g.fillStyle(cfg.deep, 1);
    g.fillRoundedRect(cx - w / 2 + 12, y - h / 2 + 12, w - 24, h - 24, 34);
    g.lineStyle(2, cfg.rippleC || 0xffffff, cfg.ripple ?? 0.5);
    for (let i = 0; i < 4; i++) {
      const wy = y - 66 + i * 44 + Math.sin(t * 1.5 + i * 2 + seed) * 4;
      g.lineBetween(cx - 20 + i * 6, wy, cx + 14 + i * 6, wy);
    }
    if (cfg.extra) cfg.extra(this, cx, y, seed, t, side);
    const len = Math.abs(shore + side * (16 + 56) - bx);
    const x0 = Math.min(bx, shore + side * (16 + 56));
    g.fillStyle(0x000000, 0.2);
    g.fillRect(x0 + 4, y - 20, len, 20);
    g.fillStyle(cfg.deck || 0x8a5e34, 1);
    g.fillRect(x0, y - 22, len, 20);
    g.fillStyle(cfg.deckLine || 0x5e3e20, 1);
    for (let i = 1; i * 10 < len; i++) g.fillRect(x0 + i * 10, y - 22, 2, 20);
    g.fillStyle(cfg.deckEdge || 0x4a3018, 1);
    g.fillRect(x0, y - 22, len, 2);
    g.fillRect(x0, y - 4, len, 2);
    if (cfg.boat) cfg.boat(this, shore + side * (16 + 62), y + 32 + Math.sin(t * 1.3 + seed) * 3, seed, t, side);
  }

  // Lily pads drifting on murky water, one with a pink bloom.
  drawLilyPads(cx, y, seed, t) {
    const g = this.g;
    for (let i = 0; i < 4; i++) {
      const lx = cx + (hash(seed + i * 5) - 0.5) * 50 + Math.sin(t * 0.8 + i) * 2;
      const ly = y - 70 + i * 40 + (hash(seed + i * 3) - 0.5) * 20;
      const r = 8 + hash(seed + i * 7) * 5;
      g.fillStyle(0x3f9a3a, 1);
      g.slice(lx, ly, r, 0.5 + i, 0.5 + i + Math.PI * 1.8);
      g.fillPath();
      g.fillStyle(0x6cc04a, 1);
      g.fillCircle(lx - 2, ly - 2, r * 0.4);
      if (i === 1) {
        g.fillStyle(0xff8ab8, 1);
        g.fillCircle(lx + 2, ly + 1, 4);
        g.fillStyle(0xffe066, 1);
        g.fillCircle(lx + 2, ly + 1, 1.6);
      }
    }
  }

  // Dugout canoe carved from one log, with a paddle laid across it.
  drawCanoe(x, y, seed) {
    const g = this.g;
    const hull = (k) => [
      { x, y: y - 44 * k }, { x: x + 10 * k, y: y - 24 * k }, { x: x + 12 * k, y: y + 10 * k },
      { x: x + 9 * k, y: y + 34 * k }, { x, y: y + 44 * k }, { x: x - 9 * k, y: y + 34 * k },
      { x: x - 12 * k, y: y + 10 * k }, { x: x - 10 * k, y: y - 24 * k },
    ];
    g.fillStyle(0x000000, 0.2);
    g.fillPoints(hull(1).map((p) => ({ x: p.x + 4, y: p.y + 5 })), true);
    g.fillStyle(0x6b4424, 1);
    g.fillPoints(hull(1), true);
    g.fillStyle(0x9a6a3a, 1);
    g.fillPoints(hull(0.72), true);
    g.fillStyle(0xe8503a, 1);
    g.fillRect(x - 10, y - 26, 20, 3);
    g.lineStyle(3, 0x4a3018, 1);
    g.lineBetween(x - 18, y - 2 + hash(seed) * 6, x + 16, y + 8);
    g.fillStyle(0x4a3018, 1);
    g.fillEllipse(x + 17, y + 8, 7, 12);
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

  drawScenery() {
    const g = this.g;
    const t = this.time.now / 1000;
    const th = this.th;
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
    if (themeName === 'jungle') this.drawJungleFloor();
    if (th.floor) th.floor(this, t);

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
      strip(side * 9, th.foam, th.foamA);
      if (th.edgeShade) strip(-side * 12, 0x000000, th.edgeShade);
      strip(0, th.bank, 1);
      if (themeName === 'jungle') this.drawJungleEdge(side, edge);
      if (th.edge) th.edge(this, side, edge, t);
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
        if (th.life) th.life(this, x, y, seed, t, side, wy);
        else if (themeName === 'jungle') {
          if (this.roll(seed, 81) > 0.985) this.drawPier(this.bankX(wy, side), this.bankShore(wy, side), y, side, seed, t);
          else this.drawJungleLife(x, y, seed, t, side);
        } else if (themeName === 'beach' && this.roll(seed, 81) > 0.985) this.drawPier(this.bankX(wy, side), this.bankShore(wy, side), y, side, seed, t);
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

    // Warning signs on the ground a bit before each roadblock.
    for (const p of this.pcs) {
      if (p.block == null) continue;
      const wy = p.block - 300;
      const side = hash(p.y0) > 0.5 ? 1 : -1;
      if (th.sign) th.sign(this, this.roadSx(wy) + side * 100, this.sy(wy), side);
      else this.drawWarnSign(this.roadSx(wy) + side * 100, this.sy(wy));
    }
  }

  // Returns true when this scenery slot got a beach-life item instead of the default.
  drawBeachLife(x, y, seed, t, side) {
    const r = this.roll(seed);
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
    const f = this.roll(seed, 91);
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

  // Pointed leaf polygon growing from (x, y) along angle a.
  leafPts(x, y, a, len, w, n = 6) {
    const ca = Math.cos(a);
    const sa = Math.sin(a);
    const l = [];
    const r = [];
    for (let i = 0; i <= n; i++) {
      const f = i / n;
      const hw = w * Math.sin(Math.PI * Math.pow(f, 0.75));
      const px = x + ca * len * f;
      const py = y + sa * len * f;
      l.push({ x: px - sa * hw, y: py + ca * hw });
      r.push({ x: px + sa * hw, y: py - ca * hw });
    }
    return [...l, ...r.reverse()];
  }

  // Static moss, fallen leaves, mossy stones, puddles and mushrooms on the clearing floor.
  drawJungleFloor() {
    const g = this.g;
    const R = 60;
    for (let k = Math.floor((this.carY - (H - CAR_Y)) / R) - 1; k <= Math.ceil((this.carY + CAR_Y) / R) + 1; k++) {
      for (let n = 0; n < 4; n++) {
        const seed = k * 11 + n * 3;
        const wyP = k * R + hash(seed + 1) * R;
        const x = 40 + hash(seed) * (W - 80) + this.roadSx(wyP) - W / 2;
        const y = this.sy(wyP);
        const pick = hash(seed + 2);
        if (pick > 0.9) {
          g.fillStyle(0x000000, 0.14);
          g.fillEllipse(x + 2, y + 4, 22, 12);
          g.fillStyle(0x7d8478, 1);
          g.fillEllipse(x, y, 20, 13);
          g.fillStyle(0x5f9a3e, 1);
          g.fillEllipse(x - 3, y - 3, 13, 7);
        } else if (pick > 0.86) {
          const pw = 28 + hash(seed + 4) * 22;
          g.fillStyle(0x5a4628, 0.5);
          g.fillEllipse(x, y, pw, pw * 0.42);
          g.fillStyle(0x8a7a50, 0.9);
          g.fillEllipse(x + 1, y, pw * 0.72, pw * 0.26);
          g.fillStyle(0xd8f0e8, 0.45);
          g.fillEllipse(x - pw * 0.12, y - 1, pw * 0.3, 2.5);
        } else if (pick > 0.5) {
          g.fillStyle(0x3c7a32, 0.6);
          g.fillEllipse(x, y, 34 + hash(seed + 4) * 30, 12 + hash(seed + 5) * 8);
        } else if (pick > 0.3) {
          const cols = [0xc9a24a, 0xa8702e, 0x8fbf4a, 0xd98a3a];
          for (let i = 0; i < 3; i++) {
            g.fillStyle(cols[Math.floor(hash(seed + i * 4 + 9) * 4)], 0.9);
            g.fillEllipse(x + (hash(seed + i * 2 + 3) - 0.5) * 24, y + (hash(seed + i * 2 + 4) - 0.5) * 12, 8, 4);
          }
        } else if (pick > 0.26) {
          for (let i = 0; i < 2; i++) {
            const mx = x + i * 9;
            const my = y + i * 5;
            g.fillStyle(0x000000, 0.15);
            g.fillCircle(mx + 2, my + 3, 5);
            g.fillStyle(0xd8342c, 1);
            g.fillCircle(mx, my, 5 - i);
            g.fillStyle(0xffffff, 1);
            g.fillCircle(mx - 1.5, my - 1.5, 1.2);
            g.fillCircle(mx + 1.8, my + 0.5, 1);
          }
        } else {
          g.fillStyle(0x76c050, 0.9);
          g.fillCircle(x, y, 2 + hash(seed + 6) * 2.5);
          g.fillCircle(x + 9, y + 5, 1.5 + hash(seed + 7) * 2);
          g.fillCircle(x - 6, y + 7, 1.5);
        }
      }
    }
  }

  // Dense jungle wall: canopy clumps at the screen edge, a leafy fringe and fireflies.
  drawJungleEdge(side, edge) {
    const g = this.g;
    const now = this.time.now;
    const lo = this.carY + CAR_Y - H - 60;
    const hi = this.carY + CAR_Y + 60;
    for (let k = Math.floor(lo / 64); k <= Math.ceil(hi / 64); k++) {
      const seed = k * 2 + (side > 0 ? 1 : 0) + 500;
      const wy = k * 64 + hash(seed) * 30;
      const r = 30 + hash(seed + 1) * 16;
      const x = this.roadSx(wy) + side * (W / 2 + 4 - hash(seed + 2) * 22);
      const y = this.sy(wy);
      g.fillStyle(0x1d4a22, 1);
      g.fillCircle(x, y, r);
      g.fillStyle(0x27602c, 1);
      g.fillCircle(x - side * r * 0.2, y - r * 0.2, r * 0.75);
      g.fillStyle(0x337a38, 1);
      g.fillCircle(x - side * r * 0.35, y - r * 0.35, r * 0.38);
    }
    for (let k = Math.floor(lo / 22); k <= Math.ceil(hi / 22); k++) {
      const seed = k * 2 + (side > 0 ? 1 : 0) + 900;
      const wy = k * 22;
      const ex = this.roadSx(wy) + side * (W / 2 - edge(wy));
      const y = this.sy(wy);
      const r = 8 + hash(seed) * 6;
      g.fillStyle(0x2f7234, 1);
      g.fillCircle(ex + side * 2, y, r);
      g.fillStyle(0x3f8a3c, 1);
      g.fillCircle(ex - side * r * 0.25, y - r * 0.3, r * 0.55);
      if (hash(seed + 1) > 0.55) {
        const a = (side < 0 ? 0 : Math.PI) + (hash(seed + 2) - 0.5) * 1.4 + Math.sin(now / 600 + seed) * 0.08;
        g.fillStyle(0x4f9a3e, 1);
        g.fillPoints(this.leafPts(ex, y, a, 16 + hash(seed + 3) * 10, 5), true);
      }
    }
    // Fireflies hovering by the undergrowth, brighter towards sunset.
    const dusk = this.duskF();
    for (let k = Math.floor(lo / 70); k <= Math.ceil(hi / 70); k++) {
      const seed = k * 2 + (side > 0 ? 1 : 0) + 1300;
      const wy = k * 70 + hash(seed) * 40;
      const tw = Math.sin(now / 420 + seed * 7);
      if (tw < 0.1) continue;
      const bx = this.roadSx(wy) + side * (W / 2 - edge(wy)) - side * (6 + hash(seed + 1) * 26) + Math.sin(now / 900 + seed) * 10;
      const by = this.sy(wy) + Math.cos(now / 1100 + seed * 3) * 8;
      const a = tw * (0.45 + 0.55 * dusk);
      g.fillStyle(0xd8ff6a, 0.22 * a);
      g.fillCircle(bx, by, 7);
      g.fillStyle(0xf8ffc0, a);
      g.fillCircle(bx, by, 2);
    }
  }

  // Jungle counterpart of drawBeachLife: always places something.
  drawJungleLife(x, y, seed, t, side) {
    const r = this.roll(seed);
    if (r > 0.95) this.drawStiltHut(x - side * 38, y, seed);
    else if (r > 0.89) this.drawRafflesia(x, y, seed);
    else if (r > 0.84) this.drawCamp(x, y, seed, t);
    else if (r > 0.8) this.drawCrates(x, y);
    else if (r > 0.77) this.drawFrog(x, y, seed, t);
    else if (r > 0.755) this.drawTemple(x - side * 34, y, seed);
    else if (r > 0.745) this.drawLagoon(x - side * 40, y, seed, t, side);
    else if (r > 0.71) this.drawButterflies(x, y, seed, t);
    else this.drawJungleFlora(x, y, seed, t);
  }

  drawJungleFlora(x, y, seed, t) {
    const f = this.roll(seed, 91);
    if (f > 0.84) this.drawHibiscus(x, y, seed);
    else if (f > 0.68) this.drawFern(x, y, seed, t);
    else if (f > 0.54) this.drawCanopyTree(x, y, seed, t);
    else if (f > 0.42) this.drawMonstera(x, y, seed, t);
    else if (f > 0.28) this.drawBanana(x, y, seed, t);
    else if (f > 0.14) this.drawPalm(x, y, 46 + hash(seed + 5) * 24, hash(seed + 9) * 6);
    else this.drawMossRock(x, y, seed);
  }

  // Thatched stilt hut from above: straw roof with layered thatch and a bamboo walkway.
  drawStiltHut(x, y, seed) {
    const g = this.g;
    const w = 92;
    const h = 84;
    g.fillStyle(0x000000, 0.2);
    g.fillRect(x - w / 2 + 9, y - h / 2 + 12, w, h);
    g.fillStyle(0xb89a50, 1);
    g.fillRect(x - 12, y + h / 2 - 4, 24, 26);
    g.fillStyle(0x8a7034, 1);
    for (let i = 0; i < 4; i++) g.fillRect(x - 12, y + h / 2 + i * 6, 24, 1.5);
    g.fillStyle(0xd8b060, 1);
    g.fillRect(x - w / 2, y - h / 2, w / 2, h);
    g.fillStyle(0xb8903e, 1);
    g.fillRect(x, y - h / 2, w / 2, h);
    for (const s of [-1, 1]) {
      g.fillStyle(s < 0 ? 0xc0963f : 0x9a742c, 1);
      for (let c = 1; c <= 5; c++) {
        const lx = x + s * c * (w / 10);
        for (let ty = y - h / 2; ty < y + h / 2 - 4; ty += 8) g.fillTriangle(lx - s * 3, ty, lx - s * 3, ty + 8, lx + s * 3, ty + 4);
      }
    }
    g.fillStyle(0x6e5020, 1);
    g.fillRect(x - 3, y - h / 2 - 3, 6, h + 6);
    g.fillStyle(0x3f8a3c, 1);
    g.fillPoints(this.leafPts(x - w / 2 + 4, y - h / 2 + 4, 0.7 + hash(seed) * 0.4, 28, 7), true);
    g.fillStyle(0x4f9a3e, 1);
    g.fillPoints(this.leafPts(x - w / 2 + 4, y - h / 2 + 4, 0.1, 22, 6), true);
  }

  // Giant rafflesia bloom: five fleshy spotted petals around a dark well.
  drawRafflesia(x, y, seed) {
    const g = this.g;
    const rot = hash(seed + 61) * 6.28;
    g.fillStyle(0x000000, 0.16);
    g.fillCircle(x + 5, y + 8, 31);
    for (let i = 0; i < 5; i++) {
      const a = rot + (i / 5) * Math.PI * 2;
      const px = x + Math.cos(a) * 15;
      const py = y + Math.sin(a) * 15;
      g.fillStyle(0xa82a2a, 1);
      g.fillCircle(px, py, 15);
      g.fillStyle(0xc8403a, 1);
      g.fillCircle(px - 1.5, py - 1.5, 12);
      g.fillStyle(0xf3d0b8, 0.9);
      for (let j = 0; j < 4; j++) g.fillCircle(px + (hash(seed + i * 4 + j) - 0.5) * 16, py + (hash(seed + i * 4 + j + 2) - 0.5) * 16, 1.4 + hash(seed + j) * 1.2);
    }
    g.fillStyle(0xd0583a, 1);
    g.fillCircle(x, y, 12);
    g.fillStyle(0x4a1414, 1);
    g.fillCircle(x, y, 8);
    g.fillStyle(0xf3d0b8, 0.8);
    for (let i = 0; i < 6; i++) g.fillCircle(x + Math.cos(i * 1.047) * 4.5, y + Math.sin(i * 1.047) * 4.5, 1.2);
  }

  // Explorer's camp: canvas tent with an open flap and a crackling fire.
  drawCamp(x, y, seed, t) {
    const g = this.g;
    const tw = 40;
    const th = 54;
    g.fillStyle(0x000000, 0.18);
    g.fillRect(x - tw / 2 + 6, y - th / 2 + 8, tw, th);
    g.lineStyle(1.5, 0xe8dcc0, 0.8);
    for (const sx of [-1, 1]) {
      for (const sy of [-1, 1]) g.lineBetween(x + sx * tw / 2, y + sy * (th / 2 - 4), x + sx * (tw / 2 + 10), y + sy * (th / 2 + 6));
    }
    g.fillStyle(0xc8b27a, 1);
    g.fillRect(x - tw / 2, y - th / 2, tw / 2, th);
    g.fillStyle(0xa8925a, 1);
    g.fillRect(x, y - th / 2, tw / 2, th);
    g.fillStyle(0x6e5e34, 1);
    g.fillRect(x - 1.5, y - th / 2, 3, th);
    g.fillStyle(0x3a2f1a, 1);
    g.fillTriangle(x - 9, y + th / 2, x + 9, y + th / 2, x, y + th / 2 - 14);
    const fx = x + (hash(seed + 3) - 0.5) * 16;
    const fy = y + th / 2 + 24;
    g.fillStyle(0x000000, 0.15);
    g.fillCircle(fx + 2, fy + 3, 13);
    g.fillStyle(0x8a8478, 1);
    for (let i = 0; i < 7; i++) g.fillCircle(fx + Math.cos(i * 0.9) * 11, fy + Math.sin(i * 0.9) * 9, 3.2);
    g.lineStyle(3.5, 0x5e3e20, 1);
    g.lineBetween(fx - 8, fy - 4, fx + 8, fy + 4);
    g.lineBetween(fx - 8, fy + 4, fx + 8, fy - 4);
    const fl = 1 + 0.18 * Math.sin(t * 14 + seed);
    g.fillStyle(0xff6a1f, 0.95);
    g.fillCircle(fx, fy, 7 * fl);
    g.fillStyle(0xffc04a, 1);
    g.fillCircle(fx, fy - 1, 4.2 * fl);
    g.fillStyle(0xfff2a0, 1);
    g.fillCircle(fx, fy - 1.5, 2);
    for (let i = 0; i < 3; i++) {
      const ph = (t * 0.6 + i / 3) % 1;
      g.fillStyle(0xdddddd, 0.35 * (1 - ph));
      g.fillCircle(fx + ph * 18, fy - ph * 34, 4 + ph * 8);
    }
  }

  // Expedition supply crates and a barrel.
  drawCrates(x, y) {
    const g = this.g;
    const crate = (cx, cy, s) => {
      g.fillStyle(0x000000, 0.18);
      g.fillRect(cx - s / 2 + 4, cy - s / 2 + 5, s, s);
      g.fillStyle(0xb8864a, 1);
      g.fillRect(cx - s / 2, cy - s / 2, s, s);
      g.fillStyle(0x8a5e30, 1);
      g.fillRect(cx - s / 2, cy - s / 2, s, 3);
      g.fillRect(cx - s / 2, cy + s / 2 - 3, s, 3);
      g.fillRect(cx - s / 2, cy - s / 2, 3, s);
      g.fillRect(cx + s / 2 - 3, cy - s / 2, 3, s);
      g.lineStyle(3, 0x8a5e30, 1);
      g.lineBetween(cx - s / 2 + 2, cy - s / 2 + 2, cx + s / 2 - 2, cy + s / 2 - 2);
      g.fillStyle(0xffffff, 0.18);
      g.fillRect(cx - s / 2 + 3, cy - s / 2 + 3, s - 6, 3);
    };
    crate(x - 10, y - 6, 26);
    crate(x + 14, y + 12, 20);
    const bx = x - 12;
    const by = y + 24;
    g.fillStyle(0x000000, 0.18);
    g.fillCircle(bx + 4, by + 5, 11);
    g.fillStyle(0x7a4a2a, 1);
    g.fillCircle(bx, by, 11);
    g.lineStyle(2, 0x3a3a3a, 1);
    g.strokeCircle(bx, by, 8);
    g.fillStyle(0x9a6a3a, 1);
    g.fillCircle(bx - 2, by - 2, 4);
  }

  // Poison dart frog hopping back and forth.
  drawFrog(x, y, seed, t) {
    const g = this.g;
    const ph = t * 2 + seed;
    const bx = x + Math.sin(ph * 0.5) * 30;
    const d = Math.cos(ph * 0.5) >= 0 ? 1 : -1;
    const air = Math.abs(Math.sin(ph * 1.5));
    const hop = air * 14;
    const col = [0x2f8fe0, 0xff6a1f, 0xffd23f][Math.floor(hash(seed + 63) * 3)];
    g.fillStyle(0x000000, 0.18);
    g.fillEllipse(bx, y + 8, 20 - hop * 0.4, 7);
    const by = y - hop;
    const s = 1 + air * 0.15;
    g.lineStyle(3.5, col, 1);
    for (const k of [-1, 1]) {
      g.lineBetween(bx - d * 4 * s, by + k * 4 * s, bx - d * (9 + air * 6) * s, by + k * (8 - air * 3) * s);
      g.lineBetween(bx + d * 4 * s, by + k * 4 * s, bx + d * 9 * s, by + k * 7 * s);
    }
    g.fillStyle(col, 1);
    g.fillEllipse(bx, by, 17 * s, 13 * s);
    g.fillStyle(0x1a1a1a, 1);
    g.fillCircle(bx - d * 3 * s, by - 2 * s, 2);
    g.fillCircle(bx + d * 1 * s, by + 3 * s, 1.6);
    g.fillCircle(bx - d * 5 * s, by + 2.5 * s, 1.4);
    g.fillCircle(bx + d * 6 * s, by - 4 * s, 2.4);
    g.fillCircle(bx + d * 6 * s, by + 4 * s, 2.4);
    g.fillStyle(0xffffff, 0.8);
    g.fillCircle(bx + d * 6.5 * s, by - 4.6 * s, 0.9);
    g.fillCircle(bx + d * 6.5 * s, by + 3.4 * s, 0.9);
  }

  // Overgrown stepped temple seen from above, with stairs and a dark shrine door.
  drawTemple(x, y, seed) {
    const g = this.g;
    g.fillStyle(0x000000, 0.22);
    g.fillRect(x - 32, y - 30, 84, 84);
    for (const [s, c] of [[84, 0x7e7a62], [64, 0x949078], [44, 0xaaa68c], [26, 0xc0bca0]]) {
      g.fillStyle(c, 1);
      g.fillRect(x - s / 2, y - s / 2, s, s);
      g.fillStyle(0x000000, 0.18);
      g.fillRect(x - s / 2, y + s / 2 - 4, s, 4);
      g.fillRect(x + s / 2 - 4, y - s / 2, 4, s);
    }
    g.fillStyle(0xd4d0b4, 1);
    g.fillRect(x - 7, y + 13, 14, 29);
    g.fillStyle(0x000000, 0.15);
    for (let i = 0; i < 6; i++) g.fillRect(x - 7, y + 15 + i * 5, 14, 1.5);
    g.fillStyle(0x2a2418, 1);
    g.fillRect(x - 5, y + 2, 10, 9);
    for (let i = 0; i < 6; i++) {
      const a = hash(seed + i) * 6.28;
      const dd = 20 + hash(seed + i + 9) * 20;
      const mr = 4 + hash(seed + i * 2) * 5;
      g.fillStyle(0x4f9a3e, 0.95);
      g.fillCircle(x + Math.cos(a) * dd, y + Math.sin(a) * dd, mr);
      g.fillStyle(0x7cbf4a, 0.9);
      g.fillCircle(x + Math.cos(a) * dd - 1.5, y + Math.sin(a) * dd - 1.5, mr * 0.45);
    }
  }

  // Waterfall pouring in from the jungle edge into a small rocky lagoon.
  drawLagoon(x, y, seed, t, side) {
    const g = this.g;
    const L = 170;
    const sx0 = Math.min(x + side * 30, x + side * (30 + L));
    g.fillStyle(0x000000, 0.18);
    g.fillEllipse(x + 6, y + 10, 150, 130);
    g.fillRect(sx0 + 6, y - 20, L, 52);
    g.fillStyle(0x6b6a5e, 1);
    g.fillRect(sx0, y - 28, L, 56);
    g.fillStyle(0x8a887a, 1);
    for (let i = 0; i < 9; i++) {
      const px = x + side * (50 + i * 18);
      g.fillCircle(px, y - 25, 6 + hash(seed + i + 30) * 4);
      g.fillCircle(px + side * 8, y + 25, 6 + hash(seed + i + 40) * 4);
    }
    g.fillStyle(0x6b6a5e, 1);
    g.fillEllipse(x, y, 146, 126);
    g.fillStyle(0x8a887a, 1);
    for (let i = 0; i < 12; i++) {
      const a = (i / 12) * 6.28;
      g.fillCircle(x + Math.cos(a) * 66, y + Math.sin(a) * 56, 8 + hash(seed + i) * 6);
    }
    g.fillStyle(0x2f9a9a, 1);
    g.fillEllipse(x, y, 126, 106);
    g.fillStyle(0x45b8b0, 1);
    g.fillEllipse(x - side * 10, y + 4, 90, 72);
    const ix = x + side * 22;
    for (let i = 0; i < 3; i++) {
      const ph = (t * 0.5 + i / 3) % 1;
      g.lineStyle(2, 0xffffff, 0.55 * (1 - ph));
      g.strokeEllipse(ix, y, 16 + ph * 80, 12 + ph * 62);
    }
    const x0 = Math.min(ix, ix + side * L);
    g.fillStyle(0x9fe6e2, 1);
    g.fillRect(x0, y - 18, L, 36);
    g.lineStyle(2, 0xffffff, 0.85);
    for (let i = 0; i < 10; i++) {
      const ph = (t * 1.6 + i / 10) % 1;
      const lx = ix + side * (L - ph * (L - 10));
      const ly = y - 14 + hash(seed + i) * 28;
      g.lineBetween(lx, ly, lx + side * 12, ly);
    }
    for (let i = 0; i < 5; i++) {
      const a = i * 1.26 + t * 2;
      g.fillStyle(0xffffff, 0.85);
      g.fillCircle(ix + Math.cos(a) * 9, y + Math.sin(a) * 13, 6 + Math.sin(t * 6 + i) * 2);
    }
  }

  // Pair of butterflies fluttering in loops.
  drawButterflies(x, y, seed, t) {
    const g = this.g;
    for (let i = 0; i < 2; i++) {
      const ph = t * 0.9 + seed + i * 2.1;
      const bx = x + Math.sin(ph) * 24 + i * 16;
      const by = y + Math.sin(ph * 2) * 12 + i * 12;
      const ww = 9 * Math.abs(Math.cos(t * 16 + i * 1.3)) + 1.5;
      const col = i ? 0xff9a2a : 0x2fb8ff;
      g.fillStyle(0x000000, 0.12);
      g.fillEllipse(bx + 14, by + 24, ww * 2 + 2, 9);
      g.fillStyle(col, 1);
      g.fillEllipse(bx - ww * 0.6, by - 3, ww * 1.2, 11);
      g.fillEllipse(bx + ww * 0.6, by - 3, ww * 1.2, 11);
      g.fillEllipse(bx - ww * 0.5, by + 4, ww, 7);
      g.fillEllipse(bx + ww * 0.5, by + 4, ww, 7);
      g.fillStyle(0x1a1a1a, 1);
      g.fillEllipse(bx, by, 2.5, 12);
    }
  }

  // Hibiscus shrub with big five-petal blooms.
  drawHibiscus(x, y, seed) {
    const g = this.g;
    x += this.push(x, y, 8);
    g.fillStyle(0x000000, 0.14);
    g.fillEllipse(x + 4, y + 9, 62, 40);
    g.fillStyle(0x2f7a34, 1);
    g.fillEllipse(x, y, 58, 38);
    g.fillStyle(0x3f9a3e, 1);
    g.fillEllipse(x - 4, y - 4, 42, 26);
    const cols = [0xe8304a, 0xff7a2a, 0xff5aa0, 0xffd23f];
    for (let i = 0; i < 4; i++) {
      const a = hash(seed + i * 3) * 6.28;
      const d = 6 + hash(seed + i * 5 + 1) * 14;
      const fx = x + Math.cos(a) * d * 1.2;
      const fy = y + Math.sin(a) * d * 0.6;
      const rot = hash(seed + i) * 6.28;
      g.fillStyle(cols[Math.floor(hash(seed + i * 7 + 2) * cols.length)], 1);
      for (let p = 0; p < 5; p++) g.fillCircle(fx + Math.cos(rot + p * 1.2566) * 4, fy + Math.sin(rot + p * 1.2566) * 4, 3.6);
      g.fillStyle(0xfff0a0, 1);
      g.fillCircle(fx, fy, 1.6);
    }
  }

  // Fern fronds with small leaflets, swaying.
  drawFern(x, y, seed, t) {
    const g = this.g;
    x += this.push(x, y, 10);
    g.fillStyle(0x000000, 0.12);
    g.fillCircle(x + 4, y + 6, 26);
    for (let i = 0; i < 7; i++) {
      const a = (i / 7) * 6.28 + hash(seed) * 3 + Math.sin(t * 1.4 + seed + i) * 0.08;
      const len = 26 + hash(seed + i) * 10;
      const ca = Math.cos(a);
      const sa = Math.sin(a);
      g.lineStyle(2, 0x3f8a34, 1);
      g.lineBetween(x, y, x + ca * len, y + sa * len);
      g.lineStyle(3, i % 2 ? 0x5fae42 : 0x6fbf4a, 1);
      for (let j = 1; j < 6; j++) {
        const f = j / 6;
        const px = x + ca * len * f;
        const py = y + sa * len * f;
        const l = 7 * (1 - f * 0.7);
        g.lineBetween(px, py, px + (ca * 0.4 - sa) * l, py + (sa * 0.4 + ca) * l);
        g.lineBetween(px, py, px + (ca * 0.4 + sa) * l, py + (sa * 0.4 - ca) * l);
      }
    }
  }

  // Tall rainforest tree: layered canopy dotted with fruit.
  drawCanopyTree(x, y, seed, t) {
    const g = this.g;
    const r = 38 + hash(seed + 5) * 12;
    x += Math.sin(t * 0.8 + seed) * 1.5 + this.push(x, y, 6);
    g.fillStyle(0x000000, 0.2);
    g.fillCircle(x + 10, y + 14, r);
    g.fillStyle(0x1f5a26, 1);
    g.fillCircle(x, y, r);
    g.fillStyle(0x2f7a34, 1);
    for (let i = 0; i < 7; i++) {
      const a = (i / 7) * 6.28 + hash(seed + i) * 0.5;
      g.fillCircle(x + Math.cos(a) * r * 0.55, y + Math.sin(a) * r * 0.55, r * 0.48);
    }
    g.fillStyle(0x45a040, 1);
    for (let i = 0; i < 4; i++) {
      const a = (i / 4) * 6.28 + seed;
      g.fillCircle(x - r * 0.2 + Math.cos(a) * r * 0.3, y - r * 0.2 + Math.sin(a) * r * 0.3, r * 0.3);
    }
    g.fillStyle(0x6cc04a, 1);
    g.fillCircle(x - r * 0.3, y - r * 0.3, r * 0.22);
    g.fillStyle(0xff8a2a, 1);
    for (let i = 0; i < 4; i++) g.fillCircle(x + (hash(seed + i * 2) - 0.5) * r * 1.2, y + (hash(seed + i * 2 + 1) - 0.5) * r * 1.2, 3);
  }

  // Monstera plant: big split leaves fanning out.
  drawMonstera(x, y, seed, t) {
    const g = this.g;
    g.fillStyle(0x000000, 0.15);
    g.fillCircle(x + 5, y + 7, 30);
    for (let i = 0; i < 6; i++) {
      const a = (i / 6) * 6.28 + hash(seed) * 2 + Math.sin(t * 1.1 + seed + i) * 0.05;
      const len = 30 + hash(seed + i) * 6;
      const ca = Math.cos(a);
      const sa = Math.sin(a);
      g.fillStyle(i % 2 ? 0x2a7a3a : 0x2f8a40, 1);
      g.fillPoints(this.leafPts(x, y, a, len, 13), true);
      g.lineStyle(2, 0x1f5a28, 1);
      for (let j = 1; j <= 3; j++) {
        const f = 0.3 + j * 0.16;
        const px = x + ca * len * f;
        const py = y + sa * len * f;
        const hw = 13 * Math.sin(Math.PI * Math.pow(f, 0.75));
        for (const s of [-1, 1]) g.lineBetween(px - sa * s * hw * 0.35, py + ca * s * hw * 0.35, px - sa * s * hw * 1.05 + ca * 3, py + ca * s * hw * 1.05 + sa * 3);
      }
      g.lineStyle(1.5, 0x7cc86a, 0.9);
      g.lineBetween(x, y, x + ca * len * 0.9, y + sa * len * 0.9);
    }
  }

  // Banana plant: long broad leaves with pale midribs and a bunch of fruit.
  drawBanana(x, y, seed, t) {
    const g = this.g;
    x += this.push(x, y, 10);
    g.fillStyle(0x000000, 0.15);
    g.fillCircle(x + 8, y + 10, 30);
    for (let i = 0; i < 6; i++) {
      const a = (i / 6) * 6.28 + seed + Math.sin(t * 1.2 + seed + i) * 0.1;
      const len = 44 + hash(seed + i * 3) * 12;
      g.fillStyle(i % 2 ? 0x5fae3a : 0x6fc046, 1);
      g.fillPoints(this.leafPts(x, y, a, len, 10), true);
      g.lineStyle(1.5, 0xb8e07a, 0.9);
      g.lineBetween(x, y, x + Math.cos(a) * len * 0.95, y + Math.sin(a) * len * 0.95);
    }
    if (hash(seed + 13) > 0.4) {
      g.fillStyle(0xf2d23a, 1);
      for (let i = 0; i < 5; i++) g.fillEllipse(x + 6 + (i % 3) * 4, y + 4 + Math.floor(i / 3) * 5, 4, 8);
    }
    g.fillStyle(0x4a7a2a, 1);
    g.fillCircle(x, y, 5);
  }

  drawMossRock(x, y, seed) {
    const g = this.g;
    const r = 16 + hash(seed + 5) * 8;
    this.drawRock(x, y, r, 0x6f746a, 0x8e9488);
    g.fillStyle(0x4f9a3e, 1);
    g.fillEllipse(x - r * 0.2, y - r * 0.45, r * 1.3, r * 0.6);
    g.fillStyle(0x7cbf4a, 1);
    g.fillEllipse(x - r * 0.3, y - r * 0.55, r * 0.6, r * 0.25);
    g.fillStyle(0x6c7278, 1);
    g.fillCircle(x + r + 10, y + r * 0.6, 3);
    g.fillCircle(x - r - 6, y + r, 2.5);
  }

  drawMist() {
    const g = this.g;
    for (let i = 0; i < 18; i++) {
      g.fillStyle(this.th.haze, 0.82 * (1 - i / 18));
      g.fillRect(0, i * 18, W, 18);
    }
  }

  drawHud() {
    if (this.dead) return;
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
    const th = this.th;
    if (themeName === 'beach') this.drawCrabs();
    else if (themeName === 'jungle') this.drawLizards();
    if (th.critters) th.critters(this);

    for (const p of this.puffs) {
      if (p.age < 0) continue;
      const t = p.age / p.life;
      g.fillStyle(p.color || th.puff || 0xd9c7a0, p.solid ? 1 - t * t : 0.55 * (1 - t));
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

    // Slow day-to-sunset colour shift; themes can retint it or switch it off.
    const dusk = th.dusk === false ? 0 : this.duskF();
    if (dusk > 0.01) {
      const [warm, wa, cool, ca] = th.dusk || [0xff7a30, 0.22, 0x3a1a5a, 0.16];
      g.fillStyle(warm, wa * dusk);
      g.fillRect(0, 0, W, H);
      g.fillStyle(cool, ca * dusk);
      g.fillRect(0, 0, W, H);
    }
    // Lens flare from the low sun.
    if (dusk > 0.35 && th.flare !== false) {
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
    if (th.drift !== false) {
      const now2 = this.time.now / 1000;
      for (let i = 0; i < 12; i++) {
        const sp = 70 + hash(i * 2.3) * 70 + 160 * spd;
        const y = (now2 * sp + hash(i * 5.1) * H) % (H + 40) - 20;
        const x = (hash(i * 9.7) * W + Math.sin(now2 * 1.6 + i) * 24 - y * 0.15 * (0.4 + spd) + W * 2) % W;
        const rot = now2 * 3 + i;
        if (th.drift) { th.drift(this, x, y, rot, i, now2); continue; }
        const petal = i % 3 === 0;
        g.fillStyle(petal ? 0xff9ec0 : 0x7fcf55, 0.85);
        g.fillEllipse(x, y, 9 + Math.abs(Math.cos(rot)) * 3, 4 + Math.abs(Math.sin(rot)) * 2.5);
      }
    }

    // Gulls (or the theme's birds) drifting across the sky every so often.
    if (!this.gull && th.birds !== null && Math.random() < 0.01) {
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
        if (themeName === 'jungle') {
          this.drawParrot(b.x - b.dir * o * 2, b.y + o * 0.9, b.dir, b.t + o * 0.05, o > 0);
          continue;
        }
        if (th.birds) {
          th.birds(this, b.x - b.dir * o * 2, b.y + o * 0.9, b.dir, b.t + o * 0.05, o > 0);
          continue;
        }
        g.lineStyle(3, 0xffffff, 0.9);
        g.beginPath();
        g.moveTo(gx - 9, gy - flap);
        g.lineTo(gx, gy + 2);
        g.lineTo(gx + 9, gy - flap);
        g.strokePath();
      }
      if (b.x < -120 || b.x > W + 120) this.gull = null;
    }

    if (th.overlay) th.overlay(this, this.time.now / 1000, dusk);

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

    if (th.top) th.top(this, this.time.now / 1000, dusk);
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
  scale: { mode: Phaser.Scale.FIT },
  // ?play=<theme> boots straight into a level for previews.
  scene: PLAY
    ? [GameScene, LoadingScene, MenuScene, SettingsScene, CreditsScene, HowToScene]
    : [LoadingScene, MenuScene, SettingsScene, CreditsScene, HowToScene, GameScene],
});
