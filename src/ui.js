import Phaser from 'phaser';
import { sfx } from './sfx.js';

export const W = 480;
export const H = 900;
export const FONT = 'Arial Black, Impact, sans-serif';
export const UI = {
  dark: 0x1c1f26, panel: 0x262a33, cream: 0xfff4e0, cyan: 0x22c7d6, cyanDark: 0x138c98,
  gold: 0xffd23f, goldDark: 0xc99a12, asphalt: 0x3a3d44, ink: 0x2a2420, muted: 0x5d6372, mutedDark: 0x4a4f5c,
};
const FADE_RGB = [28, 31, 38];

export const store = {
  get(k, d) { try { const v = localStorage.getItem(k); return v === null ? d : v; } catch { return d; } },
  set(k, v) { try { localStorage.setItem(k, String(v)); } catch { /* storage unavailable */ } },
};
// Beach keeps the original key so existing best scores survive.
export const bestKey = (world) => (world ? `shift-ahead-best-${world}` : 'shift-ahead-best');
export const getBest = (world) => Number(store.get(bestKey(world), 0)) || 0;

// Total metres driven (every run, every world) needed to open world i + 1; the last entry claims the trophy.
// Modelled on the real speed curve: ~2 runs of ~18 s for Jungle, growing to ~4 runs of ~60 s for the trophy (~12 min total).
export const UNLOCK_AT = [250, 800, 1800, 3400, 5800];
const TOTAL_KEY = 'shift-ahead-total';
if (typeof location !== 'undefined') {
  const qs = new URLSearchParams(location.search);
  if (qs.has('total')) store.set(TOTAL_KEY, Number(qs.get('total')) || 0);
}
export const getTotal = () => Number(store.get(TOTAL_KEY, 0)) || 0;
export const addTotal = (m) => { const t = getTotal() + m; store.set(TOTAL_KEY, t); return t; };
// Count of open worlds, 1..UNLOCK_AT.length + 1 (the extra step means the trophy is won).
export const unlockedFor = (total) => 1 + UNLOCK_AT.filter((m) => total >= m).length;
// Progress towards unlock step `i` (world index, or WORLDS.length for the trophy), measured from the latest unlock.
export const unlockProgress = (total, i) => {
  const base = UNLOCK_AT[unlockedFor(total) - 2] || 0;
  const need = UNLOCK_AT[i - 1];
  return { done: Math.max(0, total - base), span: need - base, left: Math.max(0, need - total) };
};
export const fmt = (n) => Math.round(n).toLocaleString('en-US');

export function drawBar(g, x, y, w, h, f, color = UI.gold, dark = UI.goldDark) {
  g.fillStyle(0x14161b, 1).fillRoundedRect(x, y, w, h, h / 2);
  const inner = h - 4;
  const fw = Math.min(1, Math.max(0, f)) * (w - 4);
  if (fw <= 0) return;
  const bw = Math.max(inner, fw);
  g.fillStyle(dark, 1).fillRoundedRect(x + 2, y + 2, bw, inner, inner / 2);
  g.fillStyle(color, 1).fillRoundedRect(x + 2, y + 2, bw, inner - 3, (inner - 3) / 2);
}

export function fadeIn(scene) {
  scene.leaving = false;
  scene.cameras.main.fadeIn(250, ...FADE_RGB);
}

export function go(scene, key, data) {
  if (scene.leaving) return;
  scene.leaving = true;
  scene.cameras.main.fadeOut(220, ...FADE_RGB);
  scene.cameras.main.once('camerafadeoutcomplete', () => scene.scene.start(key, data));
}

const text = (scene, x, y, str, size, color, extra = {}) =>
  scene.add.text(x, y, str, { fontFamily: FONT, fontSize: `${size}px`, color, ...extra }).setOrigin(0.5);
export { text };

export function title(scene, y, str, size = 40) {
  return text(scene, W / 2, y, str, size, '#fff4e0', { stroke: '#14161b', strokeThickness: 8 })
    .setShadow(0, 5, '#1aa3b0', 0, true, true);
}

function pressable(c, w, h, onClick) {
  c.setSize(w, h).setInteractive({ useHandCursor: true });
  let down = false;
  c.on('pointerdown', () => { down = true; c.setScale(0.94); });
  c.on('pointerout', () => { down = false; c.setScale(1); });
  c.on('pointerup', () => {
    c.setScale(1);
    if (!down) return;
    down = false;
    onClick();
    sfx.click();
  });
}

const STYLES = {
  gold: { face: UI.gold, base: UI.goldDark, text: '#2a2420' },
  cyan: { face: UI.cyan, base: UI.cyanDark, text: '#0f2c33' },
  outline: { line: UI.cyan, text: '#fff4e0' },
};

export function button(scene, x, y, label, onClick, { w = 260, h = 62, style = 'gold', size = 24 } = {}) {
  const st = STYLES[style];
  const c = scene.add.container(x, y);
  const g = scene.add.graphics();
  const r = Math.min(20, h / 2);
  if (style === 'outline') {
    g.fillStyle(UI.dark, 0.92).fillRoundedRect(-w / 2, -h / 2, w, h, r);
    g.lineStyle(4, st.line, 1).strokeRoundedRect(-w / 2 + 2, -h / 2 + 2, w - 4, h - 4, r - 2);
  } else {
    g.fillStyle(0x000000, 0.3).fillRoundedRect(-w / 2 + 3, -h / 2 + 7, w, h, r);
    g.fillStyle(st.base, 1).fillRoundedRect(-w / 2, -h / 2, w, h, r);
    g.fillStyle(st.face, 1).fillRoundedRect(-w / 2, -h / 2, w, h - 7, r);
    g.fillStyle(0xffffff, 0.22).fillRoundedRect(-w / 2 + 14, -h / 2 + 6, w - 28, 7, 3.5);
  }
  const t = text(scene, 0, style === 'outline' ? 0 : -4, label, size, st.text);
  c.add([g, t]);
  c.label = t;
  pressable(c, w, h, onClick);
  return c;
}

export function drawIcon(g, name, x, y, s = 1, c = UI.ink, bg = UI.gold) {
  const P = (px, py) => ({ x: x + px * s, y: y + py * s });
  const poly = (...pts) => g.fillPoints(pts.map(([px, py]) => P(px, py)), true);
  const rect = (px, py, w, h, r = 0) => g.fillRoundedRect(x + px * s, y + py * s, w * s, h * s, r * s);
  const arc = (px, py, r, a0, a1, w) => {
    g.lineStyle(w * s, c, 1);
    g.beginPath();
    g.arc(x + px * s, y + py * s, r * s, a0, a1, false);
    g.strokePath();
  };
  g.fillStyle(c, 1);
  switch (name) {
    case 'back':
      poly([-13, 0], [-2, -11], [-2, 11]);
      rect(-4, -4, 16, 8, 2);
      break;
    case 'gear': {
      for (let k = 0; k < 8; k++) {
        const a = (k / 8) * Math.PI * 2;
        const pt = (r, da) => [Math.cos(a + da) * r, Math.sin(a + da) * r];
        poly(pt(8, -0.32), pt(14, -0.2), pt(14, 0.2), pt(8, 0.32));
      }
      g.fillCircle(x, y, 10 * s);
      g.fillStyle(bg, 1).fillCircle(x, y, 4.5 * s);
      break;
    }
    case 'sound':
    case 'sound-off':
      rect(-12, -5, 7, 10, 1.5);
      poly([-6, -5], [3, -12], [3, 12], [-6, 5]);
      if (name === 'sound') {
        arc(4, 0, 7, -0.75, 0.75, 3);
        arc(4, 0, 12.5, -0.75, 0.75, 3);
      } else {
        g.lineStyle(3.4 * s, c, 1);
        g.lineBetween(x + 8 * s, y - 6 * s, x + 16 * s, y + 6 * s);
        g.lineBetween(x + 16 * s, y - 6 * s, x + 8 * s, y + 6 * s);
      }
      break;
    case 'music':
    case 'music-off':
      g.fillCircle(x - 7 * s, y + 8 * s, 4.8 * s).fillCircle(x + 7 * s, y + 5 * s, 4.8 * s);
      rect(-3.5, -10, 3.2, 18);
      rect(10.3, -13, 3.2, 18);
      poly([-3.5, -11], [13.5, -14], [13.5, -8], [-3.5, -5]);
      if (name === 'music-off') {
        g.lineStyle(3.4 * s, c, 1);
        g.lineBetween(x - 14 * s, y - 14 * s, x + 14 * s, y + 14 * s);
      }
      break;
    case 'trophy':
      rect(-9, -12, 18, 11, 2);
      g.fillCircle(x, y - 3 * s, 9 * s);
      arc(-9, -7, 5, Math.PI / 2, Math.PI * 1.5, 3);
      arc(9, -7, 5, -Math.PI / 2, Math.PI / 2, 3);
      g.fillStyle(c, 1);
      rect(-2.5, 3, 5, 6);
      rect(-8, 8, 16, 5, 1.5);
      break;
    default:
  }
}

export function drawRoundIcon(g, x, y, r, icon, on = true) {
  g.fillStyle(0x000000, 0.25).fillCircle(x + 2, y + 4, r);
  g.fillStyle(UI.cream, 1).fillCircle(x, y, r);
  g.fillStyle(on ? 0xf5b800 : UI.mutedDark, 1).fillCircle(x, y, r - 4);
  g.fillStyle(on ? 0xffd93a : UI.muted, 1).fillCircle(x, y - 2, r - 7);
  drawIcon(g, icon, x, y - 1, r / 28, on ? UI.ink : 0x2a2e38, on ? 0xffd93a : UI.muted);
}

export function iconButton(scene, x, y, icon, onClick, r = 26) {
  const c = scene.add.container(x, y);
  const g = scene.add.graphics();
  c.add(g);
  drawRoundIcon(g, 0, 0, r, icon);
  pressable(c, r * 2 + 10, r * 2 + 10, onClick);
  return c;
}

// Round sound/music switch; with a label it becomes a full-width settings row.
export function soundToggle(scene, x, y, kind, { r = 26, label = false } = {}) {
  const isOn = () => (kind === 'sound' ? sfx.soundOn : sfx.musicEnabled);
  const c = scene.add.container(x, y);
  const g = scene.add.graphics();
  c.add(g);
  const w = label ? 290 : r * 2 + 10;
  const ix = label ? -w / 2 + r + 4 : 0;
  let t = null;
  if (label) {
    t = scene.add.text(ix + r + 22, 0, '', { fontFamily: FONT, fontSize: '24px', color: '#fff4e0' }).setOrigin(0, 0.5);
    c.add(t);
  }
  const refresh = () => {
    const on = isOn();
    g.clear();
    drawRoundIcon(g, ix, 0, r, on ? kind : `${kind}-off`, on);
    if (t) t.setText(`${kind === 'sound' ? 'Sound' : 'Music'}: ${on ? 'ON' : 'OFF'}`).setColor(on ? '#fff4e0' : '#8a90a0');
  };
  pressable(c, w, r * 2 + 10, () => {
    if (kind === 'sound') sfx.setSound(!isOn());
    else sfx.setMusic(!isOn());
    refresh();
  });
  refresh();
  return c;
}

export function drawPanel(g, cx, cy, w, h) {
  const x = cx - w / 2;
  const y = cy - h / 2;
  g.fillStyle(0x000000, 0.3).fillRoundedRect(x + 6, y + 10, w, h, 28);
  g.fillStyle(UI.cream, 1).fillRoundedRect(x, y, w, h, 28);
  g.fillStyle(UI.panel, 1).fillRoundedRect(x + 6, y + 6, w - 12, h - 12, 23);
}

// Elements arrive from alternating sides, like road pieces snapping into line.
export function shiftIn(scene, objs, delay = 0) {
  objs.forEach((o, i) => {
    const x = o.x;
    o.x = x + (i % 2 ? 1 : -1) * 90;
    o.alpha = 0;
    scene.tweens.add({ targets: o, x, alpha: 1, duration: 420, delay: delay + i * 60, ease: 'Back.Out' });
  });
}

// Faint lane dashes drifting down behind the menu screens.
export class Lanes {
  constructor(scene) {
    this.g = scene.add.graphics();
  }

  draw(time) {
    const g = this.g;
    g.clear();
    const off = (time * 0.06) % 80;
    for (const x of [34, W / 2, W - 34]) {
      g.fillStyle(0xffffff, x === W / 2 ? 0.035 : 0.06);
      for (let y = -80 + off; y < H; y += 80) g.fillRoundedRect(x - 3, y, 6, 40, 3);
    }
  }
}

export function drawCarTop(g, x, y, s = 1) {
  const R = (px, py, w, h, r) => g.fillRoundedRect(x + px * s, y + py * s, w * s, h * s, r * s);
  g.fillStyle(0x000000, 0.3);
  R(-13, -18, 30, 44, 8);
  g.fillStyle(0x1b1b1f, 1);
  R(-17, -16, 6, 11, 2); R(11, -16, 6, 11, 2); R(-17, 8, 6, 11, 2); R(11, 8, 6, 11, 2);
  g.fillStyle(0xa82431, 1);
  R(-14, -21, 28, 44, 9);
  g.fillStyle(0xe63946, 1);
  R(-13, -22, 26, 42, 9);
  g.fillStyle(0x9fe0ff, 1);
  R(-9, -12, 18, 9, 3);
  g.fillStyle(0x6fb8e0, 1);
  R(-8, 10, 16, 6, 2);
  g.fillStyle(0xfff1a8, 1);
  R(-11, -21, 5, 4, 2); R(6, -21, 5, 4, 2);
}

// Three asphalt pieces that slide into one straight road as p goes 0 -> 1.
export function drawPieces(g, cx, baseY, p, s = 1) {
  const offs = [-90, 70, -50];
  const pw = 120 * s;
  const ph = 64 * s;
  for (let i = 0; i < 3; i++) {
    const local = Phaser.Math.Easing.Back.Out(Phaser.Math.Clamp(p * 3 - i, 0, 1));
    const x = cx + offs[i] * s * (1 - local);
    const y = baseY - i * ph;
    g.fillStyle(0x000000, 0.35).fillRect(x - pw / 2 + 5, y - ph / 2 + 5, pw, ph);
    g.fillStyle(UI.asphalt, 1).fillRect(x - pw / 2, y - ph / 2, pw, ph);
    g.fillStyle(UI.cream, 0.9).fillRect(x - pw / 2, y - ph / 2, 5 * s, ph).fillRect(x + pw / 2 - 5 * s, y - ph / 2, 5 * s, ph);
    g.fillStyle(UI.gold, 1).fillRect(x - 3 * s, y - 16 * s, 6 * s, 30 * s);
  }
  if (p >= 1) drawCarTop(g, cx, baseY + 4 * s, s);
}

// Standing golden cup on a stone plinth; (x, y) is the foot of the plinth.
export function drawTrophy(g, x, y, s = 1, time = 0) {
  const R = (px, py, w, h, r = 0) => g.fillRoundedRect(x + px * s, y + py * s, w * s, h * s, r * s);
  g.fillStyle(0x000000, 0.3).fillEllipse(x + 6 * s, y + 2 * s, 82 * s, 20 * s);
  g.fillStyle(0x2c2630, 1);
  R(-32, -30, 64, 30, 6);
  g.fillStyle(0x4a4152, 1);
  R(-32, -30, 64, 9, 5);
  g.fillStyle(UI.gold, 1);
  R(-12, -17, 24, 8, 2);
  g.fillStyle(UI.goldDark, 1);
  R(-20, -42, 40, 13, 3);
  g.fillStyle(UI.gold, 1);
  R(-20, -42, 40, 7, 3);
  g.fillStyle(UI.goldDark, 1);
  R(-5, -58, 10, 18, 2);
  g.fillEllipse(x, y - 56 * s, 20 * s, 8 * s);
  g.lineStyle(6 * s, UI.goldDark, 1);
  g.beginPath();
  g.arc(x - 24 * s, y - 84 * s, 10 * s, Math.PI / 2, Math.PI * 1.5, false);
  g.strokePath();
  g.beginPath();
  g.arc(x + 24 * s, y - 84 * s, 10 * s, -Math.PI / 2, Math.PI / 2, false);
  g.strokePath();
  g.fillStyle(UI.goldDark, 1).fillEllipse(x + 2 * s, y - 76 * s, 50 * s, 44 * s);
  g.fillStyle(UI.gold, 1).fillEllipse(x, y - 78 * s, 48 * s, 42 * s);
  R(-24, -100, 48, 22, 4);
  g.fillStyle(0xffe680, 1).fillEllipse(x, y - 100 * s, 48 * s, 12 * s);
  g.fillStyle(UI.goldDark, 1).fillEllipse(x, y - 99 * s, 38 * s, 6 * s);
  g.fillStyle(0xffffff, 0.55);
  R(-16, -94, 6, 26, 3);
  const tw = 0.5 + 0.5 * Math.sin(time / 220);
  g.fillStyle(0xffffff, 0.5 + 0.5 * tw);
  const sx = x + 9 * s;
  const sy = y - 86 * s;
  const k = (3 + 3 * tw) * s;
  g.fillTriangle(sx - k, sy, sx + k, sy, sx, sy - k * 2.2).fillTriangle(sx - k, sy, sx + k, sy, sx, sy + k * 2.2);
}
