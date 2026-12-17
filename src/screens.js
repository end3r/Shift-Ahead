import Phaser from 'phaser';
import {
  W, H, UI, store, fadeIn, go, text, title, button, iconButton, soundToggle, shiftIn, Lanes, drawCarTop, drawPieces,
} from './ui.js';

export class SettingsScene extends Phaser.Scene {
  constructor() {
    super('Settings');
  }

  create() {
    this.cameras.main.setBackgroundColor(UI.dark);
    this.lanes = new Lanes(this);
    const back = () => go(this, 'MainMenu');
    iconButton(this, 46, 46, 'back', back);
    const items = [
      title(this, 150, 'SETTINGS'),
      soundToggle(this, W / 2, 275, 'sound', { r: 34, label: true }),
      soundToggle(this, W / 2, 375, 'music', { r: 34, label: true }),
      button(this, W / 2, 520, 'HOW TO PLAY', () => go(this, 'HowTo', { from: 'Settings' }), { style: 'outline', w: 300, h: 64, size: 22 }),
      button(this, W / 2, 606, 'CREDITS', () => go(this, 'Credits'), { style: 'outline', w: 300, h: 64, size: 22 }),
    ];
    text(this, W / 2, H - 40, 'Enclave Games', 14, '#6b7180');
    shiftIn(this, items);
    this.input.keyboard.on('keydown-ESC', back);
    fadeIn(this);
  }

  update(time) {
    this.lanes.draw(time);
  }
}

export class CreditsScene extends Phaser.Scene {
  constructor() {
    super('Credits');
  }

  create() {
    this.cameras.main.setBackgroundColor(UI.dark);
    this.lanes = new Lanes(this);
    const back = () => go(this, 'Settings');
    iconButton(this, 46, 46, 'back', back);
    const line = this.add.graphics();
    line.fillStyle(UI.cyan, 0.45).fillRect(W / 2 - 150, 0, 300, 3);
    line.y = 352;
    const link = text(this, W / 2, 312, 'enclavegames.com', 17, '#ffd23f').setInteractive({ useHandCursor: true });
    link.on('pointerup', () => window.open('https://enclavegames.com', '_blank'));
    const row = (y, label, value) => {
      const c = this.add.container(W / 2, y);
      c.add([text(this, 0, 0, label, 14, '#22c7d6'), text(this, 0, 28, value, 21, '#fff4e0')]);
      return c;
    };
    const items = [
      title(this, 150, 'CREDITS'),
      text(this, W / 2, 236, 'Made by', 17, '#9fe9f0'),
      text(this, W / 2, 272, 'ENCLAVE GAMES', 32, '#fff4e0'),
      link,
      line,
      row(398, 'GAME, ART & AUDIO', 'Enclave Games'),
      row(478, 'MADE FOR', 'GitHub Game Off 2026'),
      text(this, W / 2, 534, 'theme: SHIFT', 15, '#ffd23f'),
      row(586, 'TECHNOLOGY', 'Phaser 4.3.0'),
    ];
    shiftIn(this, items);
    this.g = this.add.graphics();
    this.t0 = this.time.now;
    this.input.keyboard.on('keydown-ESC', back);
    fadeIn(this);
  }

  update(time) {
    this.lanes.draw(time);
    // Pieces shift into line, hold with the car on top, then slide apart again.
    const q = (time - this.t0) % 3600;
    const p = q < 1400 ? q / 1400 : q < 3000 ? 1 : 1 - (q - 3000) / 600;
    this.g.clear();
    drawPieces(this.g, W / 2, 820, p, 0.7);
  }
}

const PIECE_W = 96;

function drawPlank(g, x, top, h) {
  const hw = PIECE_W / 2;
  g.fillStyle(0x000000, 0.3).fillRect(x - hw + 5, top + 5, PIECE_W, h);
  g.fillStyle(0x9c9a96, 1).fillRect(x - hw, top, PIECE_W, h);
  g.fillStyle(0x000000, 0.14);
  for (let y = top + 24; y < top + h; y += 24) g.fillRect(x - hw, y, PIECE_W, 2);
  g.fillStyle(0xeceeea, 1).fillRect(x - hw, top, 7, h).fillRect(x + hw - 5, top, 5, h);
  g.fillStyle(0x000000, 0.18).fillRect(x - hw, top, PIECE_W, 4);
  g.fillStyle(0xffffff, 1);
  for (let y = top + 12; y < top + h - 10; y += 44) g.fillRect(x - 3, y, 6, Math.min(24, top + h - 6 - y));
}

function drawArrow(g, x, y, dir, a) {
  g.fillStyle(UI.cyan, a);
  g.fillRect(x - (dir > 0 ? 14 : 0), y - 6, 14, 12);
  g.fillTriangle(x + dir * 14, y - 14, x + dir * 14, y + 14, x + dir * 30, y);
}

export class HowToScene extends Phaser.Scene {
  constructor() {
    super('HowTo');
  }

  init(data) {
    this.next = data && data.next;
    this.from = (data && data.from) || 'MainMenu';
  }

  create() {
    this.cameras.main.setBackgroundColor(UI.dark);
    this.lanes = new Lanes(this);
    const back = () => go(this, this.from);
    iconButton(this, 46, 46, 'back', back);
    this.g = this.add.graphics();
    this.carA = this.add.graphics();
    this.carB = this.add.graphics();
    const done = () => {
      store.set('shift-ahead-howto', 1);
      if (this.next) go(this, 'Game', this.next);
      else back();
    };
    const sep = this.add.graphics();
    sep.fillStyle(UI.cyan, 0.35).fillRect(W / 2 - 160, 0, 320, 3);
    sep.y = 452;
    const tip = this.add.container(W / 2, 768);
    const tipG = this.add.graphics();
    this.drawMagnet(tipG, -150, 0);
    tip.add([tipG, this.add.text(-122, 0, 'Magnets line the road\nup for you', {
      fontFamily: 'Arial Black, Impact, sans-serif', fontSize: '16px', color: '#9fe9f0', lineSpacing: 2,
    }).setOrigin(0, 0.5)]);
    const items = [
      title(this, 100, 'HOW TO PLAY', 36),
      text(this, W / 2, 390, 'Slide the road into place', 21, '#fff4e0'),
      text(this, W / 2, 418, 'swipe, tap left / right  or  ← →', 14, '#8a90a0'),
      sep,
      text(this, W / 2, 680, 'Jump over roadblocks', 21, '#fff4e0'),
      text(this, W / 2, 708, 'tap the middle  or  ↑ / Space', 14, '#8a90a0'),
      tip,
      button(this, W / 2, 846, this.next ? "LET'S GO" : 'GOT IT', done, { w: 260, h: 64, size: 26 }),
    ];
    shiftIn(this, items);
    this.t0 = this.time.now;
    this.input.keyboard.on('keydown-ESC', back);
    this.input.keyboard.on('keydown-ENTER', done);
    fadeIn(this);
  }

  drawMagnet(g, x, y) {
    const R = 11;
    const body = (w, c) => {
      g.lineStyle(w, c, 1);
      g.beginPath();
      g.moveTo(x - R, y - 10);
      g.lineTo(x - R, y + 2);
      g.arc(x, y + 2, R, Math.PI, 0, true);
      g.lineTo(x + R, y - 10);
      g.strokePath();
    };
    g.fillStyle(0x7bff7b, 0.25).fillCircle(x, y, 26);
    body(13, 0x6b0f12);
    body(9, 0xe23b3b);
    g.fillStyle(0xe8edf2, 1).fillRect(x - R - 5, y - 16, 10, 8).fillRect(x + R - 5, y - 16, 10, 8);
  }

  update(time) {
    this.lanes.draw(time);
    const g = this.g;
    g.clear();
    const t = time - this.t0;
    const cx = W / 2;

    // Card 1: the next piece is offset; the piece under the car slides over, then the car drives on.
    const q = (t % 2600) / 2600;
    const slide = Phaser.Math.Easing.Back.Out(Phaser.Math.Clamp((q - 0.28) / 0.18, 0, 1));
    const curX = cx - 36 + 72 * slide;
    drawPlank(g, cx + 36, 148, 104);
    drawPlank(g, curX, 252, 104);
    const drive = Phaser.Math.Clamp((q - 0.55) / 0.4, 0, 1);
    const carY = 318 - 150 * Phaser.Math.Easing.Sine.InOut(drive);
    const fade = q > 0.9 ? 1 - (q - 0.9) / 0.1 : q < 0.05 ? q / 0.05 : 1;
    if (q < 0.3) {
      const a = 0.55 + 0.45 * Math.sin(t / 120);
      drawArrow(g, curX + PIECE_W / 2 + 22, 304, 1, a);
      drawArrow(g, curX - PIECE_W / 2 - 22, 304, -1, a * 0.35);
    }
    if (slide >= 1 && q < 0.62) {
      g.lineStyle(4, 0x7bff7b, 0.9).strokeRect(cx + 36 - PIECE_W / 2 - 2, 148 - 2, PIECE_W + 4, 104 + 4);
    }
    this.carA.clear().setAlpha(fade);
    drawCarTop(this.carA, curX, carY);

    // Card 2: straight road with a roadblock; the car hops over it.
    drawPlank(g, cx, 486, 160);
    const by = 560;
    g.fillStyle(0x000000, 0.25).fillRect(cx - PIECE_W / 2 + 8, by - 4, PIECE_W - 10, 20);
    g.fillStyle(0xf4f4f0, 1).fillRect(cx - PIECE_W / 2 + 4, by - 11, PIECE_W - 8, 22);
    g.fillStyle(0xff6a1f, 1);
    for (let i = 0; i < 6; i += 2) g.fillRect(cx - PIECE_W / 2 + 4 + ((PIECE_W - 8) / 6) * i, by - 11, (PIECE_W - 8) / 6, 22);
    g.fillStyle(0x2b2f3a, 1).fillRect(cx - PIECE_W / 2 + 4, by - 11, PIECE_W - 8, 3);
    const r = (t % 2200) / 2200;
    const y = 640 - 156 * r;
    const air = Phaser.Math.Clamp(1 - Math.abs(y - by) / 52, 0, 1);
    const h = Math.sin((air * Math.PI) / 2);
    const f2 = r > 0.88 ? 1 - (r - 0.88) / 0.12 : r < 0.06 ? r / 0.06 : 1;
    if (air > 0 && y > by) {
      g.lineStyle(4, UI.gold, 0.8 * (1 - air)).strokeCircle(cx, by + 40, 14 + 30 * air);
    }
    g.fillStyle(0x000000, 0.25 * f2).fillEllipse(cx + 4 + 12 * h, y + 8 + 12 * h, 34, 46);
    this.carB.clear().setAlpha(f2);
    drawCarTop(this.carB, cx, y - 14 * h, 1 + 0.3 * h);
  }
}

