import Phaser from 'phaser';
import { sfx } from './sfx.js';
import {
  W, H, FONT, UI, store, getBest, fadeIn, go, iconButton, drawCarTop, drawTrophy, drawIcon,
  UNLOCK_AT, getTotal, unlockedFor, unlockProgress, fmt, drawBar,
} from './ui.js';

const hash = (n) => { const x = Math.sin(n * 127.1) * 43758.5453; return x - Math.floor(x); };
const lerpColor = (a, b, t) => {
  const r = ((a >> 16) & 255) + (((b >> 16) & 255) - ((a >> 16) & 255)) * t;
  const g = ((a >> 8) & 255) + (((b >> 8) & 255) - ((a >> 8) & 255)) * t;
  const bl = (a & 255) + ((b & 255) - (a & 255)) * t;
  return (Math.round(r) << 16) | (Math.round(g) << 8) | Math.round(bl);
};

export const WORLDS = [
  { name: 'Beach', theme: 'beach', ground: 0xe8cf94, deco: 'beach' },
  { name: 'Jungle', theme: 'jungle', ground: 0x3f9444, deco: 'jungle' },
  { name: 'Desert', theme: 'desert', ground: 0xe9bb6c, deco: 'desert' },
  { name: 'Winter', theme: 'winter', ground: 0xeef4fa, deco: 'winter' },
  { name: 'Lava Caldera', theme: 'lava', ground: 0x2e1c1c, deco: 'lava' },
];

// Unlocked count runs to WORLDS.length + 1, where the extra step means the final trophy is claimed.
const ALL_WORLDS = new URLSearchParams(location.search).get('worlds') === 'all';
const unlockedCount = () => {
  if (ALL_WORLDS) return WORLDS.length + 1;
  return Phaser.Math.Clamp(unlockedFor(getTotal()), 1, WORLDS.length + 1);
};
const shortName = (i) => (i >= WORLDS.length ? 'TROPHY' : WORLDS[i].name.split(' ')[0].toUpperCase());
if (UNLOCK_AT.length !== WORLDS.length) console.warn('UNLOCK_AT needs one entry per world after Beach, plus the trophy');

export class LoadingScene extends Phaser.Scene {
  constructor() {
    super('Loading');
  }

  preload() {
    this.load.image('logo', 'logo.png');
    this.load.image('logo-sm', 'logo-sm.png');
  }

  create() {
    this.cameras.main.setBackgroundColor(UI.dark);
    // Logo textures are exported at 2x their display size so linear filtering downsamples cleanly.
    const logo = this.add.image(W / 2, 285, 'logo').setScale(0.4).setAlpha(0);
    this.tweens.add({ targets: logo, scale: 0.5, alpha: 1, duration: 520, ease: 'Back.Out' });
    this.tweens.add({ targets: logo, y: 279, duration: 1100, ease: 'Sine.InOut', yoyo: true, repeat: -1, delay: 520 });
    this.add.text(W / 2, 425, 'Move the road, not the car.', { fontFamily: FONT, fontSize: '18px', color: '#9fe9f0' }).setOrigin(0.5);
    this.label = this.add.text(W / 2, 700, 'Loading…', { fontFamily: FONT, fontSize: '22px', color: '#ffd23f' }).setOrigin(0.5);
    this.add.text(W / 2, H - 40, 'Enclave Games', { fontFamily: FONT, fontSize: '14px', color: '#6b7180' }).setOrigin(0.5);
    this.g = this.add.graphics();
    this.t0 = this.time.now;
    this.done = false;
  }

  update(time) {
    const p = Phaser.Math.Clamp((time - this.t0) / 1400, 0, 1);
    const g = this.g;
    g.clear();
    const offs = [-90, 70, -50];
    const cx = W / 2;
    const pw = 120;
    const ph = 64;
    for (let i = 0; i < 3; i++) {
      const local = Phaser.Math.Easing.Back.Out(Phaser.Math.Clamp(p * 3 - i, 0, 1));
      const x = cx + offs[i] * (1 - local);
      const y = 620 - i * ph;
      g.fillStyle(0x000000, 0.35).fillRect(x - pw / 2 + 5, y - ph / 2 + 5, pw, ph);
      g.fillStyle(UI.asphalt, 1).fillRect(x - pw / 2, y - ph / 2, pw, ph);
      g.fillStyle(UI.cream, 0.9).fillRect(x - pw / 2, y - ph / 2, 5, ph).fillRect(x + pw / 2 - 5, y - ph / 2, 5, ph);
      g.fillStyle(UI.gold, 1).fillRect(x - 3, y - 16, 6, 30);
    }
    if (p >= 1) {
      g.fillStyle(0xa82431, 1).fillRoundedRect(cx - 15, 612, 30, 46, 9);
      g.fillStyle(0xe63946, 1).fillRoundedRect(cx - 14, 610, 28, 44, 9);
      g.fillStyle(0x9fe0ff, 1).fillRoundedRect(cx - 10, 620, 20, 10, 3);
    }
    this.label.setAlpha(0.6 + 0.4 * Math.sin(time / 180));
    if (p >= 1 && !this.done && time - this.t0 > 1700) {
      this.done = true;
      this.cameras.main.fadeOut(250, 28, 31, 38);
      this.cameras.main.once('camerafadeoutcomplete', () => this.scene.start('MainMenu'));
    }
  }
}

const WORLD_H = 560;
const MAP_PAD_BOTTOM = 260;
const MAP_PAD_TOP = 320;
const MAP_H = MAP_PAD_BOTTOM + WORLDS.length * WORLD_H + MAP_PAD_TOP;
const HEADER_H = 118;
const PANEL_TOP = 716;
const ROAD_HW = 34;

// Offset keeps the road curve at every world stop unchanged after the top pad grew for the finish plaza.
const ROAD_SHIFT = 120;
const roadX = (y) => {
  const v = y - ROAD_SHIFT;
  return W / 2 + 105 * Math.sin(v * 0.0043) + 38 * Math.sin(v * 0.0117 + 1.3);
};
const stopY = (i) => MAP_H - MAP_PAD_BOTTOM - (i + 0.5) * WORLD_H;
const PLAZA_Y = 150;
const PLAZA_R = 88;
const FINISH_Y = 268;
const FINISH = WORLDS.length;

// The beach sea narrows to a point at its northern end instead of stopping in a flat line.
const SEA_TOP = stopY(0) - WORLD_H / 2 - 60;
const SEA_TAPER = 280;
const taper = (y, start) => {
  const t = Phaser.Math.Clamp((y - start) / SEA_TAPER, 0, 1);
  return 1 - (1 - t) * (1 - t);
};
const seaX = (y, time = 0, extra = 0, lead = 0) => -12 + (82 + extra + 18 * Math.sin(y * 0.02 + time / 900)) * taper(y, SEA_TOP - lead);
const worldAt = (y) => Phaser.Math.Clamp(Math.floor((MAP_H - MAP_PAD_BOTTOM - y) / WORLD_H), 0, WORLDS.length - 1);
const groundAt = (y) => {
  const f = (MAP_H - MAP_PAD_BOTTOM - y) / WORLD_H - 0.5;
  const i = Phaser.Math.Clamp(Math.floor(f), 0, WORLDS.length - 1);
  const j = Math.min(i + 1, WORLDS.length - 1);
  const t = Phaser.Math.Clamp((f - i - 0.3) / 0.4, 0, 1);
  return lerpColor(WORLDS[i].ground, WORLDS[j].ground, f < 0 ? 0 : t * t * (3 - 2 * t));
};

export class MenuScene extends Phaser.Scene {
  constructor() {
    super('MainMenu');
  }

  create() {
    this.cameras.main.setBackgroundColor(UI.dark);
    this.unlocked = unlockedCount();
    // A world (or the trophy) opened since the menu was last seen: focus it and drive the car there.
    const seen = Number(store.get('shift-ahead-seen', 1)) || 1;
    this.fresh = -1;
    if (!ALL_WORLDS && this.unlocked > seen) {
      this.fresh = Math.min(this.unlocked - 1, FINISH);
      store.set('shift-ahead-seen', this.unlocked);
    }
    this.selected = Phaser.Math.Clamp(Number(store.get('shift-ahead-world', 0)) || 0, 0, Math.min(this.unlocked, WORLDS.length) - 1);
    this.viewed = this.fresh >= 0 ? this.fresh : this.selected;
    this.buildDecor();

    this.map = this.add.container(0, 0);
    this.mapG = this.add.graphics();
    this.carG = this.add.graphics();
    this.map.add([this.mapG, this.carG]);
    this.signTexts = WORLDS.map((w, i) => {
      const t = this.add.text(0, 0, w.name.toUpperCase(), { fontFamily: FONT, fontSize: '13px', color: '#2a2420', align: 'center' }).setOrigin(0.5);
      this.map.add(t);
      return t;
    });
    this.finishText = this.add.text(0, 0, 'FINISH', { fontFamily: FONT, fontSize: '13px', color: '#2a2420' }).setOrigin(0.5);
    this.map.add(this.finishText);
    this.carY = stopY(this.selected);

    this.buildHeader();
    this.buildPanel();

    const viewMid = (HEADER_H + PANEL_TOP) / 2;
    this.scroll = this.clampScroll(viewMid - stopY(this.viewed));
    this.vel = 0;
    this.setupInput();
    this.updatePanel();
    if (this.fresh >= 0) {
      this.time.delayedCall(450, () => {
        sfx.unlock();
        if (this.fresh < WORLDS.length && this.fresh !== this.selected) this.selectWorld(this.fresh);
      });
    }
    sfx.musicSet(0.1);
    fadeIn(this);
  }

  clampScroll(s) {
    return Phaser.Math.Clamp(s, PANEL_TOP - MAP_H, HEADER_H);
  }

  buildDecor() {
    this.decor = [];
    for (let i = 0; i < WORLDS.length; i++) {
      const top = stopY(i) - WORLD_H / 2;
      for (let k = 0; k < 26; k++) {
        const seed = i * 100 + k;
        const y = top + hash(seed) * WORLD_H;
        const rx = roadX(y);
        const side = hash(seed + 3) > 0.5 ? 1 : -1;
        const dist = 70 + hash(seed + 7) * 150;
        const x = rx + side * dist;
        if (x < -20 || x > W + 20) continue;
        if (x < seaX(y, 0, 18, 24) + 30) continue;
        if (Math.abs(y - stopY(i)) < 60 && Math.abs(x - (rx + this.signSide(i) * 92)) < 80) continue;
        this.decor.push({ x, y, seed, kind: WORLDS[worldAt(y)].deco, s: 0.8 + hash(seed + 11) * 0.5 });
      }
    }
    this.decor.sort((a, b) => a.y - b.y);
  }

  signSide(i) {
    const y = stopY(i);
    return roadX(y) > W / 2 ? -1 : 1;
  }

  buildHeader() {
    const g = this.add.graphics();
    for (let i = 0; i < 6; i++) g.fillStyle(0x000000, 0.08).fillRect(0, HEADER_H, W, 3 + i * 3);
    g.fillStyle(UI.dark, 1).fillRect(0, 0, W, HEADER_H);
    g.fillStyle(UI.cream, 1).fillRect(0, HEADER_H - 4, W, 4);
    this.add.image(14, 7, 'logo-sm').setOrigin(0).setScale(0.5);
    this.add.text(W - 78, 57, 'Move the road,\nnot the car.', { fontFamily: FONT, fontSize: '15px', color: '#9fe9f0', align: 'right', lineSpacing: 4 }).setOrigin(1, 0.5);
    iconButton(this, W - 40, 57, 'gear', () => go(this, 'Settings'), 24);
  }

  buildPanel() {
    const g = this.add.graphics();
    for (let i = 0; i < 6; i++) g.fillStyle(0x000000, 0.08).fillRect(0, PANEL_TOP - 3 - i * 3, W, 3 + i * 3);
    g.fillStyle(UI.dark, 1).fillRect(0, PANEL_TOP, W, H - PANEL_TOP);
    g.fillStyle(UI.cream, 1).fillRect(0, PANEL_TOP, W, 4);
    g.fillStyle(UI.cream, 1).fillRoundedRect(16, PANEL_TOP + 20, W - 32, 150, 22);
    g.fillStyle(UI.panel, 1).fillRoundedRect(21, PANEL_TOP + 25, W - 42, 140, 18);
    this.worldLabel = this.add.text(42, PANEL_TOP + 38, '', { fontFamily: FONT, fontSize: '13px', color: '#22c7d6' });
    this.nameText = this.add.text(42, PANEL_TOP + 56, '', { fontFamily: FONT, fontSize: '26px', color: '#fff4e0' });
    this.infoText = this.add.text(42, PANEL_TOP + 99, '', { fontFamily: FONT, fontSize: '16px', color: '#ffd23f' });
    this.barG = this.add.graphics();
    this.barText = this.add.text(157, PANEL_TOP + 143, '', { fontFamily: FONT, fontSize: '11px', color: '#fff4e0', stroke: '#14161b', strokeThickness: 3 }).setOrigin(0.5);

    const bx = W - 112;
    const by = PANEL_TOP + 95;
    this.playBtn = this.add.container(bx, by);
    this.playG = this.add.graphics();
    this.playText = this.add.text(0, -2, 'PLAY', { fontFamily: FONT, fontSize: '30px', color: '#2a2420' }).setOrigin(0.5);
    this.playBtn.add([this.playG, this.playText]);
    this.playBtn.setSize(150, 92).setInteractive({ useHandCursor: true });
    this.playBtn.on('pointerdown', () => { if (this.canPlay()) this.playBtn.setScale(0.94); });
    this.playBtn.on('pointerout', () => this.playBtn.setScale(1));
    this.playBtn.on('pointerup', () => { this.playBtn.setScale(1); this.play(); });
    this.playBtn.setScale(0);
    this.tweens.add({ targets: this.playBtn, scale: 1, duration: 450, delay: 150, ease: 'Back.Out' });
  }

  canPlay() {
    return this.viewed < Math.min(this.unlocked, WORLDS.length);
  }

  updatePanel() {
    if (this.viewed === FINISH) {
      this.updateFinishPanel();
      return;
    }
    const w = WORLDS[this.viewed];
    const open = this.canPlay();
    const isNew = open && this.viewed === this.fresh;
    this.worldLabel.setText(isNew ? 'NEW WORLD UNLOCKED!' : open ? (this.viewed === this.selected ? 'YOU ARE HERE' : 'TAP PLAY TO DRIVE') : 'LOCKED WORLD');
    this.worldLabel.setColor(isNew ? '#ffd23f' : open ? '#22c7d6' : '#ff8a7a');
    this.nameText.setText(w.name.toUpperCase());
    this.nameText.setFontSize(w.name.length > 12 ? 21 : 26);
    if (open) {
      const best = getBest(this.viewed);
      this.infoText.setText(best > 0 ? `BEST  ${best} m` : 'NO RUNS YET').setColor('#ffd23f').setFontSize(16);
      this.drawProgress(this.unlocked, true);
    } else {
      this.infoText.setText(`Drive ${fmt(unlockProgress(getTotal(), this.viewed).left)} m more`).setColor('#8a90a0').setFontSize(15);
      this.drawProgress(this.viewed, false);
    }
    const g = this.playG;
    g.clear();
    g.fillStyle(0x000000, 0.35).fillRoundedRect(-70, -38, 146, 84, 22);
    g.fillStyle(open ? UI.goldDark : 0x4a4f5c, 1).fillRoundedRect(-73, -42, 146, 84, 22);
    g.fillStyle(open ? UI.gold : 0x5d6372, 1).fillRoundedRect(-73, -42, 146, 76, 22);
    this.playText.setText(open ? 'PLAY' : '').setColor('#2a2420');
    if (!open) this.drawPadlock(g, 0, -6, 1.4, 0x9aa0ae);
  }

  // Bar towards unlock step i (a world index, or FINISH for the trophy), counted from the latest unlock.
  drawProgress(i, named) {
    this.barG.clear();
    this.barText.setText('');
    if (i > FINISH || this.unlocked > i) return;
    const p = unlockProgress(getTotal(), i);
    drawBar(this.barG, 42, PANEL_TOP + 134, 230, 18, p.done / p.span);
    this.barText.setText(`${named ? `${shortName(i)}  ` : ''}${fmt(p.done)} / ${fmt(p.span)} m`);
  }

  updateFinishPanel() {
    const won = this.unlocked > WORLDS.length;
    this.worldLabel.setText(won && this.fresh === FINISH ? 'TROPHY WON!' : 'FINAL GOAL').setColor('#ffd23f');
    this.nameText.setText('GOLDEN TROPHY').setFontSize(24);
    if (won) this.infoText.setText('ALL WORLDS CONQUERED!').setColor('#ffd23f').setFontSize(14);
    else this.infoText.setText(`Drive ${fmt(unlockProgress(getTotal(), FINISH).left)} m more`).setColor('#8a90a0').setFontSize(15);
    this.drawProgress(FINISH, false);
    const g = this.playG;
    g.clear();
    g.fillStyle(0x000000, 0.35).fillRoundedRect(-70, -38, 146, 84, 22);
    g.fillStyle(0x4a4f5c, 1).fillRoundedRect(-73, -42, 146, 84, 22);
    g.fillStyle(0x5d6372, 1).fillRoundedRect(-73, -42, 146, 76, 22);
    this.playText.setText('');
    drawIcon(g, 'trophy', 0, -4, 1.6, won ? UI.gold : 0x9aa0ae);
  }

  setupInput() {
    this.drag = null;
    this.input.on('pointerdown', (p) => {
      if (p.y < HEADER_H || p.y > PANEL_TOP) return;
      this.drag = { y0: p.y, s0: this.scroll, last: p.y, t: this.time.now, moved: false };
      this.vel = 0;
    });
    this.input.on('pointermove', (p) => {
      const d = this.drag;
      if (!d || !p.isDown) return;
      if (Math.abs(p.y - d.y0) > 8) d.moved = true;
      if (d.moved) {
        const now = this.time.now;
        const dt = Math.max(1, now - d.t);
        this.vel = Phaser.Math.Linear(this.vel, ((p.y - d.last) / dt) * 16.7, 0.5);
        d.last = p.y;
        d.t = now;
        this.scroll = this.clampScroll(d.s0 + (p.y - d.y0));
      }
    });
    this.input.on('pointerup', (p) => {
      const d = this.drag;
      this.drag = null;
      if (!d) return;
      if (!d.moved) { this.vel = 0; this.tapMap(p.x, p.y - this.scroll); }
      else if (this.time.now - d.t > 90) this.vel = 0;
    });
    this.input.on('wheel', (p, objs, dx, dy) => { this.vel = 0; this.scroll = this.clampScroll(this.scroll - dy); });
    this.keys = this.input.keyboard.addKeys('UP,DOWN,W,S,ENTER,SPACE');
    this.keys.ENTER.on('down', () => this.play());
    this.keys.SPACE.on('down', () => this.play());
  }

  tapMap(x, y) {
    const i = y < MAP_PAD_TOP ? FINISH : worldAt(y);
    this.viewed = i;
    sfx.click();
    if (i === FINISH) {
      if (this.unlocked <= WORLDS.length) this.lockShake = { i, t: this.time.now };
    } else if (i < this.unlocked && i !== this.selected) {
      this.selectWorld(i);
    } else if (i >= this.unlocked) {
      this.lockShake = { i, t: this.time.now };
    }
    this.updatePanel();
  }

  selectWorld(i) {
    this.selected = i;
    store.set('shift-ahead-world', i);
    this.tweens.killTweensOf(this);
    this.tweens.add({ targets: this, carY: stopY(i), duration: 300 + 120 * Math.abs(stopY(i) - this.carY) / WORLD_H, ease: 'Sine.InOut' });
    this.updatePanel();
  }

  play() {
    if (!this.canPlay() || this.leaving) return;
    store.set('shift-ahead-world', this.selected);
    const run = { world: this.selected, theme: WORLDS[this.selected].theme || 'beach' };
    if (store.get('shift-ahead-howto', '0') !== '1') go(this, 'HowTo', { next: run });
    else go(this, 'Game', run);
  }

  update(time, delta) {
    if (!this.drag) {
      if (Math.abs(this.vel) > 0.05) {
        this.scroll = this.clampScroll(this.scroll + this.vel);
        this.vel *= 0.93;
      }
      const k = this.keys;
      const dir = (k.UP.isDown || k.W.isDown ? 1 : 0) - (k.DOWN.isDown || k.S.isDown ? 1 : 0);
      if (dir) this.scroll = this.clampScroll(this.scroll + dir * delta * 0.9);
    }
    this.map.y = Math.round(this.scroll);
    this.drawMap(time);
    this.drawCar(time);
  }

  drawMap(time) {
    const g = this.mapG;
    g.clear();
    const y0 = Math.max(0, HEADER_H - this.scroll - 40);
    const y1 = Math.min(MAP_H, PANEL_TOP - this.scroll + 40);
    const step = 3;
    for (let y = Math.floor(y0 / step) * step; y < y1; y += step) g.fillStyle(groundAt(y + step / 2), 1).fillRect(0, y, W, step + 1);

    this.drawTerrain(g, y0, y1, time);

    const edge = [];
    const left = [];
    const right = [];
    for (let y = Math.max(y0 - 10, PLAZA_Y); y <= y1 + 10; y += 10) {
      const x = roadX(y);
      const slope = (roadX(y + 1) - roadX(y - 1)) / 2;
      const k = Math.sqrt(1 + slope * slope);
      left.push({ x: x - (ROAD_HW + 6) * k, y });
      right.push({ x: x + (ROAD_HW + 6) * k, y });
      edge.push([x, y, k]);
    }
    g.fillStyle(0x000000, 0.2).fillPoints([...left.map((p) => ({ x: p.x + 6, y: p.y + 6 })), ...right.reverse().map((p) => ({ x: p.x + 6, y: p.y + 6 }))], true);
    right.reverse();
    g.fillStyle(UI.cream, 1).fillPoints([...left, ...[...right].reverse()], true);
    g.fillStyle(UI.asphalt, 1).fillPoints([
      ...edge.map(([x, y, k]) => ({ x: x - ROAD_HW * k, y })),
      ...edge.slice().reverse().map(([x, y, k]) => ({ x: x + ROAD_HW * k, y })),
    ], true);
    g.lineStyle(4, UI.gold, 0.9);
    for (let y = Math.max(Math.floor(y0 / 40) * 40, 200); y < y1; y += 40) g.lineBetween(roadX(y), y, roadX(y + 20), y + 20);

    const finishVisible = y0 < FINISH_Y + 120;
    this.finishText.setVisible(finishVisible);
    if (finishVisible) this.drawFinish(g, time);

    for (let i = 0; i < WORLDS.length; i++) {
      const sy = stopY(i);
      const t = this.signTexts[i];
      const visible = sy > y0 - 120 && sy < y1 + 120;
      t.setVisible(visible);
      if (!visible) continue;
      this.drawStop(g, i, sy, time);
    }
  }

  drawStop(g, i, y, time) {
    const x = roadX(y);
    const locked = i >= this.unlocked;
    const side = this.signSide(i);
    if (locked) {
      const gy = y + 62;
      this.drawGate(g, roadX(gy), gy);
    }
    g.fillStyle(0x000000, 0.25).fillCircle(x + 3, y + 4, 22);
    g.fillStyle(UI.cream, 1).fillCircle(x, y, 22);
    g.fillStyle(locked ? 0x8a90a0 : i === this.selected ? UI.gold : UI.cyan, 1).fillCircle(x, y, 15);
    g.fillStyle(UI.asphalt, 1).fillCircle(x, y, 7);

    let shake = 0;
    if (this.lockShake && this.lockShake.i === i) {
      const e = time - this.lockShake.t;
      if (e < 400) shake = Math.sin(e / 25) * 6 * (1 - e / 400);
    }
    const t = this.signTexts[i];
    if (t.text !== WORLDS[i].name.toUpperCase()) t.setText(WORLDS[i].name.toUpperCase());
    t.setFontSize(13);
    const bw = Math.max(110, t.width + (locked ? 46 : 28));
    const bh = 40;
    const sx = Phaser.Math.Clamp(x + side * (40 + bw / 2), bw / 2 + 8, W - bw / 2 - 8) + shake;
    const sy = y - 18;
    g.fillStyle(0x5a3b22, 1).fillRect(sx - 4, sy, 8, 44);
    g.fillStyle(0x000000, 0.25).fillRoundedRect(sx - bw / 2 + 4, sy - bh / 2 + 5, bw, bh, 9);
    g.fillStyle(0x2a2420, 1).fillRoundedRect(sx - bw / 2 - 3, sy - bh / 2 - 3, bw + 6, bh + 6, 11);
    g.fillStyle(0xfff4dc, 1).fillRoundedRect(sx - bw / 2, sy - bh / 2, bw, bh, 9);
    t.setPosition(sx + (locked ? 9 : 0), sy);
    if (locked) this.drawPadlock(g, sx - bw / 2 + 17, sy + 1, 0.8, 0x2a2420);
  }

  drawGate(g, x, y) {
    const hw = ROAD_HW + 14;
    g.fillStyle(0x2a2420, 1).fillRect(x - hw - 6, y - 12, 8, 24).fillRect(x + hw - 2, y - 12, 8, 24);
    g.fillStyle(0x000000, 0.25).fillRect(x - hw + 3, y - 2, hw * 2, 12);
    g.fillStyle(0xffffff, 1).fillRect(x - hw, y - 6, hw * 2, 12);
    g.fillStyle(0xe63946, 1);
    for (let k = 0; k < 6; k++) g.fillRect(x - hw + k * 16, y - 6, 8, 12);
  }

  drawPadlock(g, x, y, s, c) {
    g.lineStyle(3.5 * s, c, 1);
    g.beginPath();
    g.arc(x, y - 4 * s, 6 * s, Math.PI, 0, false);
    g.strokePath();
    g.fillStyle(c, 1).fillRoundedRect(x - 9 * s, y - 4 * s, 18 * s, 15 * s, 3 * s);
  }

  drawCar(time) {
    const g = this.carG;
    g.clear();
    const y = this.carY;
    const x = roadX(y);
    const slope = (roadX(y - 1) - roadX(y + 1)) / 2;
    g.setPosition(x, y);
    const pulse = 0.5 + 0.5 * Math.sin(time / 260);
    g.setRotation(0);
    g.fillStyle(UI.gold, 0.18 + 0.12 * pulse).fillCircle(0, 0, 40 + 6 * pulse);
    g.fillStyle(UI.gold, 0.25).fillCircle(0, 0, 30);
    g.setRotation(Math.atan(slope));
    drawCarTop(g, 0, 0);
  }

  drawFinish(g, time) {
    const won = this.unlocked > WORLDS.length;
    const px = roadX(PLAZA_Y);
    const py = PLAZA_Y;
    const pulse = 0.5 + 0.5 * Math.sin(time / 500);
    g.fillStyle(UI.gold, 0.1 + (won ? 0.12 : 0.05) * pulse).fillCircle(px, py, PLAZA_R + 34 + 6 * pulse);
    g.fillStyle(0x000000, 0.28).fillCircle(px + 6, py + 8, PLAZA_R + 6);
    g.fillStyle(UI.cream, 1).fillCircle(px, py, PLAZA_R + 6);
    g.fillStyle(UI.asphalt, 1).fillCircle(px, py, PLAZA_R);
    g.lineStyle(3, UI.cream, 0.35).strokeCircle(px, py, PLAZA_R - 26);
    for (let k = 0; k < 18; k++) {
      const a = (k / 18) * Math.PI * 2;
      const on = (k + Math.floor(time / 280)) % 2 === 0;
      g.fillStyle(on ? UI.gold : 0x8a6a10, 1).fillCircle(px + Math.cos(a) * (PLAZA_R - 12), py + Math.sin(a) * (PLAZA_R - 12), 4);
    }

    // Pennant poles ring the plaza, leaving a gap where the road comes in from below.
    const entry = Math.atan2(PLAZA_R, roadX(py + PLAZA_R) - px);
    const cols = [0xe63946, 0x22c7d6, 0xffd23f, 0xff8a3d, 0x5fc25a];
    let n = 0;
    for (let deg = 0; deg < 360; deg += 30) {
      const a = Phaser.Math.DegToRad(deg + 8);
      if (Math.abs(Phaser.Math.Angle.Wrap(a - entry)) < 0.7) continue;
      const fx = px + Math.cos(a) * (PLAZA_R + 20);
      const fy = py + Math.sin(a) * (PLAZA_R + 20);
      const wave = Math.sin(time / 180 + n) * 3;
      g.fillStyle(0x000000, 0.25).fillEllipse(fx + 3, fy + 3, 10, 5);
      g.fillStyle(0x2a2420, 1).fillRect(fx - 1.5, fy - 30, 3, 30);
      g.fillStyle(cols[n % cols.length], 1).fillTriangle(fx + 1, fy - 30, fx + 20 + wave, fy - 25 + wave * 0.3, fx + 1, fy - 19);
      n++;
    }

    drawTrophy(g, px, py + 36, 0.82, time);
    if (won) {
      for (let k = 0; k < 6; k++) {
        const a = time / 1400 + (k / 6) * Math.PI * 2;
        const tw = 0.5 + 0.5 * Math.sin(time / 160 + k * 1.7);
        const sx = px + Math.cos(a) * 52;
        const sy = py - 8 + Math.sin(a) * 40;
        const r = 2 + 3 * tw;
        g.fillStyle(0xfff6c0, 0.4 + 0.6 * tw).fillTriangle(sx - r, sy, sx + r, sy, sx, sy - r * 2.4).fillTriangle(sx - r, sy, sx + r, sy, sx, sy + r * 2.4);
      }
    }

    // Chequered finish line across the road with a post on either side.
    const fx = roadX(FINISH_Y);
    const sq = (ROAD_HW * 2) / 8;
    for (let row = 0; row < 2; row++) {
      for (let c = 0; c < 8; c++) {
        g.fillStyle((row + c) % 2 ? 0x1b1b1f : 0xffffff, 1).fillRect(fx - ROAD_HW + c * sq, FINISH_Y - sq + row * sq, sq, sq);
      }
    }
    for (const side of [-1, 1]) {
      const x = fx + side * (ROAD_HW + 13);
      g.fillStyle(0x000000, 0.25).fillCircle(x + 3, FINISH_Y + 4, 7);
      g.fillStyle(0x2a2420, 1).fillCircle(x, FINISH_Y, 7);
      g.fillStyle(UI.gold, 1).fillCircle(x, FINISH_Y, 4);
    }
    if (!won) this.drawGate(g, roadX(FINISH_Y + 36), FINISH_Y + 36);

    let shake = 0;
    if (this.lockShake && this.lockShake.i === FINISH) {
      const e = time - this.lockShake.t;
      if (e < 400) shake = Math.sin(e / 25) * 6 * (1 - e / 400);
    }
    const t = this.finishText;
    const bw = t.width + (won ? 30 : 48);
    const bh = 40;
    const side = fx > W / 2 ? -1 : 1;
    const sx = Phaser.Math.Clamp(fx + side * (62 + bw / 2), bw / 2 + 8, W - bw / 2 - 8) + shake;
    const sy = FINISH_Y + 16;
    g.fillStyle(0x5a3b22, 1).fillRect(sx - 4, sy, 8, 44);
    g.fillStyle(0x000000, 0.25).fillRoundedRect(sx - bw / 2 + 4, sy - bh / 2 + 5, bw, bh, 9);
    g.fillStyle(0x2a2420, 1).fillRoundedRect(sx - bw / 2 - 3, sy - bh / 2 - 3, bw + 6, bh + 6, 11);
    g.fillStyle(won ? UI.gold : 0xfff4dc, 1).fillRoundedRect(sx - bw / 2, sy - bh / 2, bw, bh, 9);
    t.setPosition(sx + (won ? 0 : 9), sy);
    if (!won) this.drawPadlock(g, sx - bw / 2 + 17, sy + 1, 0.8, 0x2a2420);
  }

  drawTerrain(g, y0, y1, time) {
    for (let i = 0; i < WORLDS.length; i++) {
      const sy = stopY(i);
      if (sy + WORLD_H < y0 || sy - WORLD_H > y1) continue;
      const kind = WORLDS[i].deco;
      if (kind === 'beach') {
        const top = Math.max(y0, SEA_TOP - 24);
        const bot = Math.min(y1, MAP_H);
        if (top >= bot) continue;
        const edge = (fn) => {
          const pts = [{ x: -20, y: top }];
          for (let y = top; y < bot; y += 8) pts.push({ x: fn(y), y });
          pts.push({ x: fn(bot), y: bot }, { x: -20, y: bot });
          return pts;
        };
        g.fillStyle(0xf6e7bc, 1).fillPoints(edge((y) => seaX(y, time, 12, 24)), true);
        g.fillStyle(0x5fd8d4, 1).fillPoints(edge((y) => seaX(y, time)), true);
        g.fillStyle(0x1db4bb, 1).fillPoints(edge((y) => seaX(y, time) - 9 * taper(y, SEA_TOP)), true);
        g.fillStyle(0xffffff, 0.35);
        for (let y = Math.ceil(top / 60) * 60; y < bot; y += 60) {
          if (seaX(y) > 56) g.fillRoundedRect(14 + 10 * Math.sin(y + time / 700), y, 26, 4, 2);
        }
      } else if (kind === 'swamp') {
        for (let k = 0; k < 5; k++) this.pool(g, i * 31 + k, sy, 0x4f6b4a, 0x7fa05a);
      } else if (kind === 'glacier') {
        for (let k = 0; k < 4; k++) this.pool(g, i * 31 + k, sy, 0x8fd3ea, 0xe8f8ff);
      } else if (kind === 'lava') {
        for (let k = 0; k < 6; k++) this.pool(g, i * 31 + k, sy, 0xff5a1f, 0xffc04a, time);
      } else if (kind === 'volcanic') {
        g.lineStyle(3, 0xff6a2a, 0.7 + 0.3 * Math.sin(time / 300));
        for (let k = 0; k < 6; k++) {
          const s = i * 53 + k;
          let x = hash(s) * W;
          let y = sy - WORLD_H / 2 + hash(s + 1) * WORLD_H;
          if (Math.abs(x - roadX(y)) < 60) continue;
          for (let n = 0; n < 4; n++) { const nx = x + (hash(s + n * 3) - 0.5) * 40; const ny = y + 14; g.lineBetween(x, y, nx, ny); x = nx; y = ny; }
        }
      } else if (kind === 'canyon') {
        for (let k = 0; k < 3; k++) {
          const s = i * 71 + k;
          const y = sy - WORLD_H / 2 + 60 + hash(s) * (WORLD_H - 120);
          const side = hash(s + 2) > 0.5 ? 1 : -1;
          const x = side > 0 ? W - 40 : 40;
          if (Math.abs(x - roadX(y)) < 120) continue;
          g.fillStyle(0x8a3a20, 1).fillEllipse(x + 6, y + 8, 120, 70);
          g.fillStyle(0xa54a28, 1).fillEllipse(x, y, 120, 70);
          g.fillStyle(0xd27a4a, 1).fillEllipse(x, y - 6, 92, 46);
          g.fillStyle(0xe8a070, 1).fillEllipse(x - 8, y - 10, 50, 22);
        }
      }
    }
    for (const d of this.decor) {
      if (d.y < y0 - 60) continue;
      if (d.y > y1 + 60) break;
      this.drawDecor(g, d, time);
    }
  }

  pool(g, s, sy, c1, c2, time = 0) {
    const y = sy - WORLD_H / 2 + 40 + hash(s) * (WORLD_H - 80);
    const x = hash(s + 1) * W;
    const rw = 50 + hash(s + 2) * 50;
    if (Math.abs(x - roadX(y)) < rw / 2 + 60) return;
    const glow = time ? 0.85 + 0.15 * Math.sin(time / 250 + s) : 1;
    g.fillStyle(0x000000, 0.18).fillEllipse(x, y + 4, rw + 10, rw * 0.55 + 8);
    g.fillStyle(c1, glow).fillEllipse(x, y, rw, rw * 0.55);
    g.fillStyle(c2, 0.7 * glow).fillEllipse(x - rw * 0.12, y - rw * 0.06, rw * 0.5, rw * 0.22);
  }

  drawDecor(g, d, time) {
    const { x, y, seed, s } = d;
    const r = hash(seed + 21);
    const shadow = (w, h) => g.fillStyle(0x000000, 0.18).fillEllipse(x + 5, y + 6, w, h);
    switch (d.kind) {
      case 'beach': {
        if (r < 0.55) {
          shadow(46 * s, 20 * s);
          const sway = Math.sin(time / 700 + seed) * 2;
          g.fillStyle(0x8a5a2b, 1).fillRect(x - 2, y - 26 * s, 5, 26 * s);
          g.fillStyle(0x2f9a4a, 1);
          for (let a = 0; a < 5; a++) {
            const ang = a * 1.257 + seed;
            g.fillEllipse(x + Math.cos(ang) * 13 * s + sway, y - 28 * s + Math.sin(ang) * 9 * s, 26 * s, 11 * s);
          }
          g.fillStyle(0x6c4a1c, 1).fillCircle(x, y - 27 * s, 4 * s);
        } else {
          const cols = [0xe63946, 0x22c7d6, 0xffd23f, 0xff8a3d];
          shadow(36 * s, 16 * s);
          g.fillStyle(cols[seed % 4], 1).fillCircle(x, y - 6, 16 * s);
          g.fillStyle(0xffffff, 0.85).fillCircle(x, y - 6, 6 * s);
        }
        break;
      }
      case 'jungle': {
        shadow(54 * s, 24 * s);
        g.fillStyle(0x1f6b2c, 1).fillCircle(x - 10 * s, y - 8 * s, 18 * s).fillCircle(x + 10 * s, y - 10 * s, 20 * s);
        g.fillStyle(0x2f8a3c, 1).fillCircle(x, y - 18 * s, 18 * s);
        g.fillStyle(0x5fc25a, 0.7).fillCircle(x - 4 * s, y - 24 * s, 8 * s);
        if (r > 0.75) g.fillStyle(0xff5aa0, 1).fillCircle(x + 12 * s, y - 4 * s, 4 * s);
        break;
      }
      case 'forest':
      case 'winter': {
        const snow = d.kind === 'winter';
        if (snow && r > 0.85) {
          shadow(26 * s, 10 * s);
          g.fillStyle(0xffffff, 1).fillCircle(x, y - 6 * s, 10 * s).fillCircle(x, y - 20 * s, 7 * s);
          g.fillStyle(0xff8a3d, 1).fillTriangle(x, y - 21 * s, x + 7 * s, y - 19 * s, x, y - 18 * s);
          break;
        }
        shadow(34 * s, 14 * s);
        const c = [0x2d6b35, 0x3a8040, 0x4c9a4a];
        for (let n = 0; n < 3; n++) {
          const w = (22 - n * 5) * s;
          const ty = y - (10 + n * 12) * s;
          g.fillStyle(c[n], 1).fillTriangle(x - w, ty + 8 * s, x + w, ty + 8 * s, x, ty - 14 * s);
          if (snow) g.fillStyle(0xffffff, 0.95).fillTriangle(x - w * 0.45, ty - 4 * s, x + w * 0.45, ty - 4 * s, x, ty - 14 * s);
        }
        break;
      }
      case 'swamp': {
        if (r < 0.5) {
          g.fillStyle(0x4a5a2a, 1);
          for (let n = 0; n < 4; n++) g.fillRect(x + n * 4 * s, y - (14 + n * 3) * s, 2.5, (14 + n * 3) * s);
          g.fillStyle(0x6b4a2a, 1).fillRoundedRect(x + 2 * s, y - 18 * s, 4, 9 * s, 2);
        } else {
          shadow(44 * s, 18 * s);
          g.fillStyle(0x3e4a2a, 1).fillCircle(x, y - 10 * s, 17 * s);
          g.fillStyle(0x56683a, 1).fillCircle(x - 4 * s, y - 14 * s, 11 * s);
          g.fillStyle(0x7a8a5a, 0.6).fillRect(x - 10 * s, y - 2 * s, 3, 14 * s).fillRect(x + 6 * s, y - 2 * s, 3, 18 * s);
        }
        break;
      }
      case 'ruins': {
        shadow(40 * s, 16 * s);
        if (r < 0.5) {
          const h = (20 + hash(seed + 31) * 26) * s;
          g.fillStyle(0x9a9482, 1).fillRect(x - 8 * s, y - h, 16 * s, h);
          g.fillStyle(0xc8c2ae, 1).fillRect(x - 11 * s, y - h - 5 * s, 22 * s, 6 * s).fillRect(x - 8 * s, y - h, 5 * s, h);
          g.fillStyle(0x6fa04a, 0.8).fillCircle(x + 6 * s, y - h * 0.4, 5 * s);
        } else {
          g.fillStyle(0xa8a28e, 1).fillRoundedRect(x - 16 * s, y - 10 * s, 20 * s, 12 * s, 2).fillRoundedRect(x + 2 * s, y - 6 * s, 14 * s, 9 * s, 2);
          g.fillStyle(0xd0cab6, 1).fillRect(x - 16 * s, y - 10 * s, 20 * s, 3);
        }
        break;
      }
      case 'desert': {
        if (r < 0.6) {
          shadow(28 * s, 10 * s);
          g.fillStyle(0x4f8a3e, 1).fillRoundedRect(x - 5 * s, y - 34 * s, 10 * s, 34 * s, 5 * s);
          g.fillRoundedRect(x - 15 * s, y - 24 * s, 6 * s, 14 * s, 3 * s).fillRect(x - 15 * s, y - 13 * s, 12 * s, 5 * s);
          g.fillRoundedRect(x + 9 * s, y - 28 * s, 6 * s, 12 * s, 3 * s).fillRect(x + 3 * s, y - 19 * s, 12 * s, 5 * s);
          g.fillStyle(0x7ab85a, 0.7).fillRect(x - 2 * s, y - 32 * s, 2, 28 * s);
        } else {
          g.fillStyle(0xd09a50, 1).fillEllipse(x, y, 60 * s, 18 * s);
          g.fillStyle(0xf6d49a, 1).fillEllipse(x - 4, y - 3, 44 * s, 8 * s);
        }
        break;
      }
      case 'canyon': {
        shadow(30 * s, 12 * s);
        g.fillStyle(0x8a3a20, 1).fillRoundedRect(x - 12 * s, y - 14 * s, 24 * s, 16 * s, 5 * s);
        g.fillStyle(0xd27a4a, 1).fillRoundedRect(x - 10 * s, y - 15 * s, 18 * s, 6 * s, 3 * s);
        break;
      }
      case 'autumn': {
        shadow(40 * s, 16 * s);
        const cols = [0xe0702a, 0xc23b2a, 0xf0b030, 0xd9542a];
        g.fillStyle(0x6a4428, 1).fillRect(x - 2, y - 12 * s, 4, 12 * s);
        g.fillStyle(cols[seed % 4], 1).fillCircle(x, y - 20 * s, 15 * s);
        g.fillStyle(cols[(seed + 2) % 4], 0.8).fillCircle(x - 5 * s, y - 25 * s, 8 * s);
        break;
      }
      case 'glacier': {
        shadow(40 * s, 14 * s);
        g.fillStyle(0x7cc4e0, 1).fillTriangle(x - 18 * s, y, x + 16 * s, y, x - 2 * s, y - 28 * s);
        g.fillStyle(0xeefaff, 1).fillTriangle(x - 12 * s, y - 2, x + 2 * s, y - 2, x - 2 * s, y - 26 * s);
        break;
      }
      case 'crystal': {
        const cols = [0xb07cff, 0x5ee0ff, 0xff7ce0];
        const c = cols[seed % 3];
        const glow = 0.25 + 0.15 * Math.sin(time / 400 + seed);
        g.fillStyle(c, glow).fillCircle(x, y - 12 * s, 22 * s);
        for (let n = -1; n <= 1; n++) {
          const h = (26 - Math.abs(n) * 9) * s;
          g.fillStyle(c, 1).fillTriangle(x + n * 9 * s - 5 * s, y, x + n * 9 * s + 5 * s, y, x + n * 11 * s, y - h);
          g.fillStyle(0xffffff, 0.5).fillTriangle(x + n * 9 * s - 2 * s, y - 2, x + n * 9 * s, y - 2, x + n * 11 * s, y - h + 2);
        }
        break;
      }
      case 'volcanic': {
        shadow(36 * s, 14 * s);
        g.fillStyle(0x2a2220, 1).fillRoundedRect(x - 14 * s, y - 14 * s, 28 * s, 16 * s, 6 * s);
        g.fillStyle(0x4a3e3a, 1).fillRoundedRect(x - 10 * s, y - 15 * s, 16 * s, 6 * s, 3 * s);
        if (r > 0.7) {
          const k = ((time / 1800 + r) % 1);
          g.fillStyle(0x9a9090, 0.4 * (1 - k)).fillCircle(x + 4 * s, y - 20 * s - k * 30, (5 + k * 8) * s);
        }
        break;
      }
      case 'lava': {
        shadow(34 * s, 14 * s);
        g.fillStyle(0x1a1010, 1).fillTriangle(x - 16 * s, y, x + 16 * s, y, x, y - 26 * s);
        g.fillStyle(0xff5a1f, 0.6 + 0.3 * Math.sin(time / 300 + seed)).fillTriangle(x - 3 * s, y - 20 * s, x + 3 * s, y - 20 * s, x, y - 26 * s);
        break;
      }
      default:
    }
  }
}
