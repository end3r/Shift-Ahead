import { W, H, CAR_Y, ROAD_W, hash, leafPts } from '../shared.js';

const SNOW = 0xf8fbfe;
const SNOW_SH = 0xd6e2ee;
const SNOW_DK = 0x9fb5cc;
const PINE = [0x235c32, 0x2d6b35, 0x3a8040];
const TRACK = 0xaabdd2;

// Warm lights (windows, lanterns, tree lights) collected during the scenery pass and lit up again above the dusk tint.
const glows = [];

const star = (x, y, n, ro, ri, rot) => {
  const pts = [];
  for (let i = 0; i < n * 2; i++) {
    const a = rot + (i * Math.PI) / n;
    const r = i % 2 ? ri : ro;
    pts.push({ x: x + Math.cos(a) * r, y: y + Math.sin(a) * r });
  }
  return pts;
};

// Local frame rotated by angle a around (cx, cy): +x is "forward".
const frame = (cx, cy, a) => {
  const c = Math.cos(a);
  const s = Math.sin(a);
  return (px, py) => ({ x: cx + px * c - py * s, y: cy + px * s + py * c });
};

const ell = (P, cx, cy, rx, ry, n = 14) => {
  const pts = [];
  for (let i = 0; i < n; i++) {
    const a = (i / n) * Math.PI * 2;
    pts.push(P(cx + Math.cos(a) * rx, cy + Math.sin(a) * ry));
  }
  return pts;
};

const glint = (g, x, y, sz, a) => {
  g.fillStyle(0x8fc8ff, 0.55 * a);
  g.fillPoints([{ x, y: y - sz - 1.5 }, { x: x + 2.2, y }, { x, y: y + sz + 1.5 }, { x: x - 2.2, y }], true);
  g.fillPoints([{ x: x - sz - 1.5, y }, { x, y: y + 2.2 }, { x: x + sz + 1.5, y }, { x, y: y - 2.2 }], true);
  g.fillStyle(0xffffff, a);
  g.fillPoints([{ x, y: y - sz }, { x: x + 1.1, y }, { x, y: y + sz }, { x: x - 1.1, y }], true);
  g.fillPoints([{ x: x - sz, y }, { x, y: y + 1.1 }, { x: x + sz, y }, { x, y: y - 1.1 }], true);
};

const mound = (g, x, y, w, h) => {
  g.fillStyle(SNOW_DK, 0.4);
  g.fillEllipse(x + w * 0.08, y + h * 0.25, w, h);
  g.fillStyle(SNOW_SH, 1);
  g.fillEllipse(x, y, w, h);
  g.fillStyle(SNOW, 1);
  g.fillEllipse(x - w * 0.06, y - h * 0.1, w * 0.86, h * 0.78);
  g.fillStyle(0xffffff, 1);
  g.fillEllipse(x - w * 0.18, y - h * 0.2, w * 0.4, h * 0.34);
};

// Snow-laden pine from above: stacked star crowns with snow resting on each branch.
const pine = (s, x, y, r, seed, t, lite) => {
  const g = s.g;
  const rot = hash(seed + 3) * 6.28;
  if (!lite) x += Math.sin(t * 1.2 + seed) * 0.8 + s.push(x, y, 5);
  g.fillStyle(0x000000, 0.18);
  g.fillPoints(star(x + r * 0.24, y + r * 0.32, 9, r * 0.98, r * 0.74, rot), true);
  const L = lite ? 2 : 3;
  for (let i = 0; i < L; i++) {
    const rr = r * (1 - i * (lite ? 0.4 : 0.28));
    const n = 9 - i;
    const cx = x - r * 0.06 * i;
    const cy = y - r * 0.08 * i;
    const lr = rot + i * 0.37;
    g.fillStyle(PINE[lite ? i + 1 : i], 1);
    g.fillPoints(star(cx, cy, n, rr, rr * 0.68, lr), true);
    for (let p = 0; p < n; p++) {
      if (hash(seed + p * 3 + i * 17) < (lite ? 0.45 : 0.25)) continue;
      const a = lr + (p * 2 * Math.PI) / n;
      g.fillStyle(Math.cos(a + 2.36) > -0.3 ? 0xffffff : 0xcddbe9, 1);
      g.fillPoints(leafPts(cx + Math.cos(a) * rr * 0.3, cy + Math.sin(a) * rr * 0.3, a, rr * 0.6, rr * 0.13, 4), true);
    }
  }
  g.fillStyle(0xdbe6f1, 1);
  g.fillCircle(x - r * (L - 1) * 0.06 + 1, y - r * (L - 1) * 0.08 + 1, r * 0.15);
  g.fillStyle(0xffffff, 1);
  g.fillCircle(x - r * (L - 1) * 0.06, y - r * (L - 1) * 0.08, r * 0.13);
};

const snowRock = (g, x, y, r) => {
  g.fillStyle(0x000000, 0.16);
  g.fillEllipse(x + 5, y + 6, r * 2.3, r * 1.8);
  g.fillStyle(0x666e7a, 1);
  g.fillEllipse(x, y, r * 2.2, r * 1.7);
  g.fillStyle(0x88919c, 1);
  g.fillEllipse(x - r * 0.2, y - r * 0.1, r * 1.6, r * 1.2);
  g.fillStyle(SNOW_SH, 1);
  g.fillEllipse(x - r * 0.12, y - r * 0.32, r * 1.75, r * 1.0);
  g.fillStyle(SNOW, 1);
  g.fillEllipse(x - r * 0.24, y - r * 0.42, r * 1.45, r * 0.78);
};

const present = (g, x, y, sz, c, rib) => {
  g.fillStyle(0x000000, 0.18);
  g.fillRect(x - sz / 2 + 3, y - sz / 2 + 4, sz, sz);
  g.fillStyle(c, 1);
  g.fillRect(x - sz / 2, y - sz / 2, sz, sz);
  g.fillStyle(0xffffff, 0.22);
  g.fillRect(x - sz / 2, y - sz / 2, sz, 2.5);
  g.fillStyle(rib, 1);
  g.fillRect(x - 1.5, y - sz / 2, 3, sz);
  g.fillRect(x - sz / 2, y - 1.5, sz, 3);
  g.fillCircle(x - 2.6, y - 2.2, 2.3);
  g.fillCircle(x + 2.6, y - 2.2, 2.3);
};

// Frozen pond with a figure-skater and a kid looping on the ice.
const skatingPond = (s, x, y, seed, t, side) => {
  const g = s.g;
  g.fillStyle(SNOW_DK, 0.5);
  g.fillEllipse(x + 4, y + 6, 132, 102);
  g.fillStyle(SNOW, 1);
  g.fillEllipse(x, y, 128, 98);
  g.fillStyle(0x86bede, 1);
  g.fillEllipse(x, y + 2, 112, 82);
  g.fillStyle(0xa6d4ee, 1);
  g.fillEllipse(x - 4, y - 1, 102, 72);
  g.fillStyle(0xc8e8f8, 1);
  g.fillEllipse(x - 16, y - 12, 50, 24);
  g.lineStyle(1.5, 0xffffff, 0.45);
  g.strokeEllipse(x - 8, y + 4, 60, 30);
  g.strokeEllipse(x + 14, y - 6, 40, 34);
  g.strokeEllipse(x - 18, y - 2, 30, 22);
  for (let i = 0; i < 6; i++) {
    const a = (i / 6) * 6.28 + hash(seed + i) * 0.5;
    mound(g, x + Math.cos(a) * 60, y + Math.sin(a) * 46, 18 + hash(seed + i * 3) * 10, 10 + hash(seed + i * 5) * 5);
  }
  const tw = Math.sin(t * 4 + seed);
  if (tw > 0.4) glint(g, x - 24, y - 14, 2 + 6 * (tw - 0.4), 1);
  // Lamp post on the far rim.
  const lx = x + side * 48;
  const ly = y - 40;
  g.fillStyle(0x000000, 0.18);
  g.fillCircle(lx + 6, ly + 8, 6);
  g.fillStyle(0x2b2f3a, 1);
  g.fillCircle(lx, ly, 5);
  g.fillStyle(0xffe6a0, 1);
  g.fillCircle(lx, ly, 3);
  glows.push({ x: lx, y: ly, r: 34, c: 0xffd98a, a: 1 });
  const skaters = [
    [(tt) => ({ x: x + Math.sin(tt * 0.9 + seed) * 36, y: y + Math.sin(tt * 1.8 + seed * 2) * 17 }), 0xd8303a, 0xffd23f, 0xf4f4f0],
    [(tt) => ({ x: x - 4 + Math.cos(-tt * 1.3 + seed) * 24, y: y + 2 + Math.sin(-tt * 1.3 + seed) * 15 }), 0x2f7fd0, 0xe8503a, 0x3fb87a],
  ];
  skaters.forEach(([path, coat, hat, scarf], n) => {
    const p = path(t);
    const q = path(t + 0.03);
    const a = Math.atan2(q.y - p.y, q.x - p.x);
    for (let j = 1; j <= 12; j++) {
      const p0 = path(t - j * 0.07);
      const p1 = path(t - (j - 1) * 0.07);
      g.lineStyle(1.6, 0xffffff, 0.7 * (1 - j / 12));
      g.lineBetween(p0.x, p0.y, p1.x, p1.y);
    }
    const sc = n ? 0.8 : 1;
    const P = frame(p.x, p.y, a);
    const st = Math.sin(t * 7 + n) * 3 * sc;
    g.fillStyle(0x000000, 0.16);
    g.fillEllipse(p.x + 4, p.y + 6, 18 * sc, 14 * sc);
    const sw = Math.sin(t * 9 + n * 2) * 3;
    g.lineStyle(3 * sc, scarf, 1);
    g.lineBetween(P(-3 * sc, 0).x, P(-3 * sc, 0).y, P(-13 * sc, sw).x, P(-13 * sc, sw).y);
    g.lineStyle(2.4 * sc, 0x2b2f3a, 1);
    for (const e of [-1, 1]) {
      const l0 = P((-2 + st * e) * sc, e * 3.5 * sc);
      const l1 = P((7 + st * e) * sc, e * 3.5 * sc);
      g.lineBetween(l0.x, l0.y, l1.x, l1.y);
    }
    g.lineStyle(3 * sc, coat, 1);
    for (const e of [-1, 1]) {
      const h0 = P(0, e * 5 * sc);
      const h1 = P(-4 * sc, e * 13 * sc);
      g.lineBetween(h0.x, h0.y, h1.x, h1.y);
      g.fillStyle(hat, 1);
      g.fillCircle(h1.x, h1.y, 2.2 * sc);
    }
    g.fillStyle(coat, 1);
    g.fillCircle(p.x, p.y, 7 * sc);
    g.fillStyle(0xffffff, 0.25);
    g.fillCircle(p.x - 2 * sc, p.y - 2 * sc, 3.5 * sc);
    const hd = P(1 * sc, 0);
    g.fillStyle(hat, 1);
    g.fillCircle(hd.x, hd.y, 4.4 * sc);
    const pom = P(-1.5 * sc, 0);
    g.fillStyle(0xffffff, 1);
    g.fillCircle(pom.x, pom.y, 2 * sc);
  });
};

// Log cabin under a thick snow roof: smoking stone chimney, icicles and warm windows.
const cabin = (s, x, y, seed, t, side) => {
  const g = s.g;
  const dusk = s.duskF();
  const w = 88;
  const rh = 56;
  const top = y - 38;
  const eave = top + rh;
  const wall = 22;
  g.fillStyle(0xffc860, 0.1 + 0.25 * dusk);
  g.fillEllipse(x - 22, eave + wall + 12, 34, 16);
  g.fillEllipse(x + 22, eave + wall + 12, 34, 16);
  g.fillStyle(SNOW_SH, 0.9);
  g.fillRect(x - 6, eave + wall, 12, 26);
  g.fillStyle(0x000000, 0.2);
  g.fillRect(x - w / 2 + 9, top + 12, w, rh + wall);
  g.fillStyle(0x7a4a2a, 1);
  g.fillRect(x - w / 2 + 4, eave - 2, w - 8, wall + 2);
  g.fillStyle(0x5a3418, 1);
  for (let i = 0; i < 4; i++) g.fillRect(x - w / 2 + 4, eave + 3 + i * 5, w - 8, 1.5);
  g.fillStyle(0xb07a4a, 1);
  for (let i = 0; i < 4; i++) {
    g.fillCircle(x - w / 2 + 4, eave + 2 + i * 5, 2.6);
    g.fillCircle(x + w / 2 - 4, eave + 2 + i * 5, 2.6);
  }
  const lit = 0.55 + 0.45 * dusk;
  for (const wx of [-24, 24]) {
    g.fillStyle(0x4a2c16, 1);
    g.fillRect(x + wx - 8, eave + 4, 16, 13);
    g.fillStyle(0xffd27a, lit);
    g.fillRect(x + wx - 6, eave + 6, 12, 9);
    g.fillStyle(0x4a2c16, 1);
    g.fillRect(x + wx - 0.75, eave + 6, 1.5, 9);
    g.fillRect(x + wx - 6, eave + 10, 12, 1.5);
    g.fillStyle(0xffffff, 1);
    g.fillRect(x + wx - 8, eave + 3, 16, 2.5);
    glows.push({ x: x + wx, y: eave + 10, r: 22, c: 0xffc860, a: 0.9 });
  }
  g.fillStyle(0x4a2c16, 1);
  g.fillRect(x - 7, eave + 3, 14, wall - 3);
  g.fillStyle(0x6a3e1e, 1);
  g.fillRect(x - 5, eave + 5, 10, wall - 5);
  g.fillStyle(0xffd23f, 1);
  g.fillCircle(x + 3, eave + 14, 1.2);
  g.fillStyle(0xffe6a0, 0.6 + 0.4 * dusk);
  g.fillCircle(x + 11, eave + 7, 2.4);
  glows.push({ x: x + 11, y: eave + 7, r: 16, c: 0xffd98a, a: 1 });
  // Roof: sunlit back slope, shaded front slope, wood fascia peeking under the snow.
  g.fillStyle(0x5e3a1e, 1);
  g.fillRect(x - w / 2 - 3, top - 2, w + 6, rh + 4);
  g.fillStyle(SNOW, 1);
  g.fillRoundedRect(x - w / 2 - 4, top - 4, w + 8, rh / 2 + 4, 6);
  g.fillStyle(0xdbe6f1, 1);
  g.fillRoundedRect(x - w / 2 - 4, top + rh / 2, w + 8, rh / 2 - 2, 6);
  g.fillStyle(0xc4d4e4, 1);
  g.fillRect(x - w / 2 - 2, top + rh / 2, w + 4, 2);
  g.fillStyle(0xffffff, 1);
  g.fillRect(x - w / 2, top + rh / 2 - 4, w, 3);
  g.fillEllipse(x - 18, top + 8, 34, 6);
  g.fillStyle(0xeef4fa, 1);
  for (let i = 0; i < 7; i++) g.fillCircle(x - w / 2 + 4 + i * 13.3, eave - 2, 4.5 + hash(seed + i) * 2);
  g.fillStyle(0xcfe6f6, 1);
  for (let i = 0; i < 9; i++) {
    const ix = x - w / 2 + 6 + i * 9.5 + hash(seed + i * 2) * 3;
    const il = 4 + hash(seed + i * 5) * 7;
    g.fillTriangle(ix - 1.8, eave + 1, ix + 1.8, eave + 1, ix, eave + 1 + il);
  }
  // Stone chimney on the back slope with smoke drifting off.
  const cx = x + side * -22;
  const cy = top + 8;
  g.fillStyle(0x000000, 0.2);
  g.fillRect(cx - 6, cy - 4, 16, 16);
  g.fillStyle(0x7d776c, 1);
  g.fillRect(cx - 8, cy - 8, 16, 16);
  g.fillStyle(0x9a9488, 1);
  g.fillRect(cx - 8, cy - 8, 7, 7);
  g.fillRect(cx + 1, cy + 1, 7, 7);
  g.fillStyle(0x2a2420, 1);
  g.fillRect(cx - 4, cy - 4, 8, 8);
  g.fillStyle(0xffffff, 1);
  g.fillRect(cx - 9, cy - 10, 18, 3);
  for (let i = 0; i < 5; i++) {
    const ph = (t * 0.32 + i / 5) % 1;
    g.fillStyle(0xaab0ba, 0.6 * (1 - ph));
    g.fillCircle(cx + ph * 26 + Math.sin(t * 1.5 + i) * 3, cy - ph * 64, 4.5 + ph * 10);
  }
};

const xmasTree = (s, x, y, seed, t) => {
  const g = s.g;
  const r = 44;
  g.fillStyle(SNOW_SH, 1);
  g.fillEllipse(x + 6, y + 10, 104, 90);
  present(g, x + 30, y + 30, 15, 0xd8303a, 0xffd23f);
  present(g, x + 10, y + 40, 12, 0x2f7fd0, 0xffffff);
  present(g, x - 30, y + 28, 11, 0x3fa04a, 0xe8303a);
  pine(s, x, y, r, seed, t, false);
  g.fillStyle(0xf2c94c, 1);
  for (let i = 0; i < 18; i++) {
    const a = i * 0.35 + seed;
    const d = r * (0.72 - i * 0.025);
    g.fillCircle(x + Math.cos(a) * d - 3, y + Math.sin(a) * d - 4, 1.6);
  }
  const cols = [0xff4a4a, 0xffd23f, 0x4aa8ff, 0x6aff7a, 0xff7ad8];
  for (let i = 0; i < 18; i++) {
    const a = i * 2.4 + seed;
    const d = r * (0.2 + 0.66 * ((i * 0.618) % 1));
    const lx = x + Math.cos(a) * d - 3;
    const ly = y + Math.sin(a) * d - 4;
    const on = 0.5 + 0.5 * Math.sin(t * 3 + i * 1.9);
    const c = cols[i % cols.length];
    g.fillStyle(c, 0.3 * on);
    g.fillCircle(lx, ly, 5);
    g.fillStyle(c, 0.45 + 0.55 * on);
    g.fillCircle(lx, ly, 2.4);
    if (i % 3 === 0) glows.push({ x: lx, y: ly, r: 12, c, a: on * 0.8 });
  }
  const sx = x - r * 0.12;
  const sy = y - r * 0.16;
  const pulse = 1 + 0.08 * Math.sin(t * 4);
  g.fillStyle(0xffe08a, 0.35);
  g.fillCircle(sx, sy, 13 * pulse);
  g.fillStyle(0xc8901a, 1);
  g.fillPoints(star(sx + 1.2, sy + 1.2, 5, 10 * pulse, 4.2 * pulse, -Math.PI / 2), true);
  g.fillStyle(0xffd23f, 1);
  g.fillPoints(star(sx, sy, 5, 10 * pulse, 4.2 * pulse, -Math.PI / 2), true);
  g.fillStyle(0xfff6c0, 1);
  g.fillCircle(sx - 1, sy - 1, 2.2);
  glows.push({ x: sx, y: sy, r: 40, c: 0xffe08a, a: 1 });
};

// Snowman with coal eyes, carrot nose, stick arms and a fluttering scarf.
const snowman = (s, x, y, seed, t, side) => {
  const g = s.g;
  x += s.push(x, y, 3);
  g.fillStyle(0x000000, 0.16);
  g.fillEllipse(x + 9, y + 20, 48, 20);
  const ball = (bx, by, r) => {
    g.fillStyle(0xb9cbde, 1);
    g.fillCircle(bx, by, r);
    g.fillStyle(0xf4f8fc, 1);
    g.fillCircle(bx - r * 0.12, by - r * 0.12, r * 0.86);
    g.fillStyle(0xffffff, 1);
    g.fillCircle(bx - r * 0.36, by - r * 0.38, r * 0.34);
  };
  ball(x, y + 12, 18);
  const wave = Math.sin(t * 2.2 + seed) * 3;
  g.lineStyle(2.5, 0x5e3e20, 1);
  for (const e of [-1, 1]) {
    const ex = x + e * 26;
    const ey = y - 14 + (e > 0 ? wave : 0);
    g.lineBetween(x + e * 10, y - 4, ex, ey);
    g.lineBetween(ex - e * 5, ey + 1.5, ex - e * 2, ey - 5);
    g.lineBetween(ex, ey, ex + e * 4, ey - 3);
  }
  ball(x, y - 5, 13.5);
  g.fillStyle(0x2a2a2e, 1);
  g.fillCircle(x, y - 3, 1.9);
  g.fillCircle(x, y + 3, 1.9);
  g.fillCircle(x, y + 12, 2.1);
  const sc = [0xd8303a, 0x2f7fd0, 0x3fa04a][Math.floor(hash(seed + 11) * 3)];
  const fl = Math.sin(t * 5 + seed) * 2.5;
  g.fillStyle(sc, 1);
  g.fillPoints([{ x: x + 3, y: y - 15 }, { x: x + 9, y: y - 14 }, { x: x + 12 + fl, y: y + 1 }, { x: x + 6 + fl, y: y + 2 }], true);
  g.fillEllipse(x, y - 15, 25, 8);
  g.fillStyle(0xffffff, 0.5);
  for (let i = 0; i < 3; i++) g.fillRect(x - 8 + i * 6, y - 18, 2, 6);
  ball(x, y - 24, 10);
  g.fillStyle(0x2a2a2e, 1);
  g.fillCircle(x - 4, y - 27, 1.6);
  g.fillCircle(x + 3, y - 27, 1.6);
  for (let i = 0; i < 4; i++) g.fillCircle(x - 4.5 + i * 3, y - 19.5 + (i === 0 || i === 3 ? -1 : 0), 1);
  g.fillStyle(0xff8a3d, 1);
  g.fillTriangle(x - 0.5, y - 25.5, x - 0.5, y - 21.5, x + side * -13, y - 22);
  if (hash(seed + 13) > 0.5) {
    g.fillStyle(0x1f2024, 1);
    g.fillEllipse(x, y - 32, 22, 6);
    g.fillRect(x - 7, y - 44, 14, 12);
    g.fillStyle(0xd8303a, 1);
    g.fillRect(x - 7, y - 36, 14, 3);
    g.fillStyle(0xffffff, 0.9);
    g.fillRect(x - 7, y - 45, 14, 2.5);
  } else {
    g.fillStyle(sc, 1);
    g.slice(x, y - 30, 9.5, Math.PI, 0, false);
    g.fillPath();
    g.fillStyle(0xffffff, 1);
    g.fillRect(x - 10, y - 31, 20, 3.5);
    g.fillCircle(x, y - 40, 3.8);
  }
};

// Ice-fishing shack on a frozen patch, with a tip-up flag over the hole.
const fishingHut = (s, x, y, seed, t, side) => {
  const g = s.g;
  g.fillStyle(SNOW_DK, 0.45);
  g.fillEllipse(x + 4, y + 6, 106, 80);
  g.fillStyle(SNOW, 1);
  g.fillEllipse(x, y, 102, 76);
  g.fillStyle(0x86bede, 1);
  g.fillEllipse(x, y + 2, 88, 62);
  g.fillStyle(0xa8d6ee, 1);
  g.fillEllipse(x - 5, y - 2, 74, 48);
  g.lineStyle(1.5, 0xffffff, 0.6);
  g.beginPath();
  g.moveTo(x - 30, y + 14);
  g.lineTo(x - 16, y + 8);
  g.lineTo(x - 10, y + 18);
  g.lineTo(x + 6, y + 22);
  g.strokePath();
  const tw = Math.sin(t * 3.4 + seed);
  if (tw > 0.5) glint(g, x + 4, y - 20, 2 + 7 * (tw - 0.5), 1);
  const hx = x - 12;
  const hy = y - 10;
  const c = [0xc0392b, 0x2f6fb0, 0x3f8a4a][Math.floor(hash(seed + 17) * 3)];
  g.fillStyle(0x000000, 0.2);
  g.fillRect(hx - 17 + 6, hy - 14 + 7, 34, 34);
  g.fillStyle(c, 1);
  g.fillRect(hx - 16, hy + 4, 32, 14);
  g.fillStyle(0x000000, 0.2);
  for (let i = 1; i < 5; i++) g.fillRect(hx - 16 + i * 6.4, hy + 4, 1.2, 14);
  g.fillStyle(0x3a2a20, 1);
  g.fillRect(hx - 4, hy + 7, 8, 11);
  g.fillStyle(0xffd27a, 0.6 + 0.4 * s.duskF());
  g.fillRect(hx + 7, hy + 7, 5, 5);
  glows.push({ x: hx + 9.5, y: hy + 9.5, r: 12, c: 0xffc860, a: 0.8 });
  g.fillStyle(0x5e3a1e, 1);
  g.fillRect(hx - 18, hy - 14, 36, 19);
  g.fillStyle(SNOW, 1);
  g.fillRoundedRect(hx - 19, hy - 16, 38, 12, 4);
  g.fillStyle(0xdbe6f1, 1);
  g.fillRoundedRect(hx - 19, hy - 5, 38, 8, 3);
  g.fillStyle(0x4a4e56, 1);
  g.fillCircle(hx + 9, hy - 10, 3);
  for (let i = 0; i < 3; i++) {
    const ph = (t * 0.45 + i / 3) % 1;
    g.fillStyle(0xaab0ba, 0.5 * (1 - ph));
    g.fillCircle(hx + 9 + ph * 14, hy - 12 - ph * 34, 2.5 + ph * 6);
  }
  const ix = x + 24;
  const iy = y + 12;
  g.fillStyle(0xe8f0f8, 1);
  g.fillCircle(ix, iy, 9);
  g.fillStyle(0x1f4a6e, 1);
  g.fillCircle(ix, iy, 6.2);
  g.fillStyle(0x2f6a92, 1);
  g.fillCircle(ix - 1.5, iy - 1.5, 3);
  g.lineStyle(2, 0x6b4a2e, 1);
  g.lineBetween(ix - 11, iy, ix + 11, iy);
  const up = Math.sin(t * 0.8 + seed) > 0.55;
  g.lineStyle(1.5, 0x2b2f3a, 1);
  if (up) {
    g.lineBetween(ix, iy, ix, iy - 20);
    g.fillStyle(0xff6a1f, 1);
    g.fillTriangle(ix, iy - 20, ix + side * -9, iy - 17, ix, iy - 14);
  } else {
    g.lineBetween(ix, iy, ix + 14, iy + 4);
    g.fillStyle(0xff6a1f, 1);
    g.fillTriangle(ix + 14, iy + 4, ix + 10, iy + 9, ix + 8, iy + 3);
  }
  g.fillStyle(0x000000, 0.15);
  g.fillCircle(ix - 16 + 3, iy - 12 + 4, 5.5);
  g.fillStyle(0x8a929e, 1);
  g.fillCircle(ix - 16, iy - 12, 5.5);
  g.fillStyle(0x5a626e, 1);
  g.fillCircle(ix - 16, iy - 12, 3.8);
};

// Wooden sled with red runners and a little cargo, tracks trailing behind.
const sled = (s, x, y, seed, t) => {
  const g = s.g;
  g.lineStyle(2.5, TRACK, 0.8);
  for (const e of [-1, 1]) {
    g.beginPath();
    g.moveTo(x + e * 10, y + 24);
    g.lineTo(x + e * 10 - 3, y + 50);
    g.lineTo(x + e * 10 - 9, y + 76);
    g.lineTo(x + e * 10 - 18, y + 100);
    g.strokePath();
  }
  g.fillStyle(0x000000, 0.18);
  g.fillRect(x - 13 + 6, y - 24 + 8, 26, 50);
  g.fillStyle(0xa82a26, 1);
  for (const e of [-1, 1]) {
    g.fillRoundedRect(x + e * 10 - 2, y - 22, 4, 48, 2);
    g.lineStyle(3, 0xa82a26, 1);
    g.beginPath();
    g.arc(x + e * 10 + e * -3, y - 22, 3, 0, Math.PI, true);
    g.strokePath();
  }
  for (let i = 0; i < 5; i++) {
    g.fillStyle(0xb8844a, 1);
    g.fillRect(x - 13, y - 16 + i * 8, 26, 5.5);
    g.fillStyle(0x8a5e30, 1);
    g.fillRect(x - 13, y - 11 + i * 8, 26, 1.5);
  }
  g.fillStyle(0xd8303a, 1);
  g.fillCircle(x - 10, y - 16, 1.6);
  g.fillCircle(x + 10, y - 16, 1.6);
  g.lineStyle(1.6, 0xe8d8b0, 1);
  g.beginPath();
  g.moveTo(x - 10, y - 24);
  g.lineTo(x - 4, y - 34);
  g.lineTo(x + 8, y - 38);
  g.lineTo(x + 16, y - 30);
  g.lineTo(x + 10, y - 24);
  g.strokePath();
  if (hash(seed + 19) > 0.5) {
    present(g, x - 3, y + 2, 14, 0xd8303a, 0xffd23f);
    present(g, x + 4, y + 16, 10, 0x2f7fd0, 0xffffff);
  } else {
    for (let i = 0; i < 3; i++) {
      const ly = y - 2 + i * 7;
      g.fillStyle(0x7a5030, 1);
      g.fillRoundedRect(x - 11, ly - 3, 22, 6, 3);
      g.fillStyle(0xc8945a, 1);
      g.fillCircle(x + 10, ly, 3);
      g.fillStyle(0x9a6a3a, 1);
      g.fillCircle(x + 10, ly, 1.2);
    }
    g.lineStyle(1.5, 0x3a2a20, 1);
    g.lineBetween(x - 2, y - 6, x - 2, y + 18);
  }
};

// Reindeer from above (optionally with a calf), grazing with a bobbing head.
const deer = (g, x, y, a, sc, antlers, t, seed) => {
  const P = frame(x, y, a);
  const graze = Math.max(0, Math.sin(t * 0.8 + seed));
  const hx = (21 + graze * 5) * sc;
  const sh = (pts) => pts.map((p) => ({ x: p.x + 6 * sc, y: p.y + 9 * sc }));
  g.fillStyle(0x000000, 0.18);
  g.fillPoints(sh(ell(P, 0, 0, 22 * sc, 11 * sc)), true);
  g.fillPoints(sh(ell(P, hx, 0, 8 * sc, 5 * sc, 10)), true);
  g.fillStyle(0x8a6444, 1);
  g.fillPoints(ell(P, 0, 0, 21 * sc, 10.5 * sc), true);
  g.fillStyle(0x6e4e34, 1);
  g.fillPoints(ell(P, -1 * sc, 0, 17 * sc, 4.5 * sc), true);
  g.fillStyle(0xf2ebe0, 1);
  g.fillPoints(ell(P, -18 * sc, 0, 4.5 * sc, 6.5 * sc, 10), true);
  g.fillStyle(0xe4d8c0, 1);
  g.fillPoints(ell(P, 14 * sc + graze * 2 * sc, 0, 9 * sc, 7 * sc, 12), true);
  g.fillStyle(0x7a5a3c, 1);
  g.fillPoints(ell(P, hx, 0, 7.5 * sc, 4.8 * sc, 12), true);
  g.fillStyle(0x4e3624, 1);
  g.fillPoints(ell(P, hx + 6 * sc, 0, 3.2 * sc, 3 * sc, 8), true);
  const ear = Math.sin(t * 3 + seed) * 0.6 * sc;
  for (const e of [-1, 1]) {
    g.fillStyle(0x7a5a3c, 1);
    g.fillPoints(ell(P, hx - 4 * sc, e * (6 * sc + ear), 3 * sc, 1.8 * sc, 8), true);
    const eye = P(hx + 1.5 * sc, e * 3 * sc);
    g.fillStyle(0x1a1a1a, 1);
    g.fillCircle(eye.x, eye.y, 1.1 * sc);
  }
  if (antlers) {
    for (const e of [-1, 1]) {
      const pts = [P(hx - 3, e * 3), P(hx - 10, e * 12), P(hx - 18, e * 18), P(hx - 22, e * 24)];
      const tines = [[P(hx - 10, e * 12), P(hx - 3, e * 17)], [P(hx - 18, e * 18), P(hx - 12, e * 25)], [P(hx - 22, e * 24), P(hx - 28, e * 26)], [P(hx - 7, e * 8), P(hx + 2, e * 9)]];
      g.lineStyle(4, 0x8a7656, 1);
      g.beginPath();
      g.moveTo(pts[0].x + 1, pts[0].y + 1);
      for (const p of pts.slice(1)) g.lineTo(p.x + 1, p.y + 1);
      g.strokePath();
      g.lineStyle(3, 0xe0cfa8, 1);
      g.beginPath();
      g.moveTo(pts[0].x, pts[0].y);
      for (const p of pts.slice(1)) g.lineTo(p.x, p.y);
      g.strokePath();
      g.lineStyle(2.2, 0xe0cfa8, 1);
      for (const [p0, p1] of tines) g.lineBetween(p0.x, p0.y, p1.x, p1.y);
    }
  }
};

const reindeer = (s, x, y, seed, t, side) => {
  const g = s.g;
  const a = -Math.PI / 2 - side * 0.45 + (hash(seed + 5) - 0.5) * 0.5;
  g.fillStyle(TRACK, 0.75);
  for (let i = 1; i <= 5; i++) {
    const d = 22 + i * 13;
    const px = x - Math.cos(a) * d + (i % 2 ? 4 : -4) * Math.sin(a);
    const py = y - Math.sin(a) * d - (i % 2 ? 4 : -4) * Math.cos(a);
    g.fillEllipse(px - 1.6, py, 2.6, 4);
    g.fillEllipse(px + 1.6, py, 2.6, 4);
  }
  if (hash(seed + 23) > 0.45) deer(g, x + side * -24, y + 26, a + 0.5, 0.66, false, t + 1.7, seed + 3);
  deer(g, x, y, a, 1, true, t, seed);
};

const igloo = (s, x, y, seed, t) => {
  const g = s.g;
  const R = 30;
  const dusk = s.duskF();
  g.fillStyle(0x000000, 0.16);
  g.fillCircle(x + 7, y + 9, R + 1);
  g.fillRect(x - 12 + 6, y + R - 8, 24, 22);
  g.fillStyle(0xd3e0ec, 1);
  g.fillRoundedRect(x - 13, y + R - 12, 26, 24, 6);
  g.fillStyle(0xf2f7fb, 1);
  g.fillRoundedRect(x - 13, y + R - 12, 20, 22, 6);
  g.lineStyle(1.2, 0xa8bed4, 0.8);
  g.lineBetween(x - 13, y + R - 2, x + 13, y + R - 2);
  g.lineBetween(x - 2, y + R - 12, x - 2, y + R - 2);
  g.lineBetween(x + 5, y + R - 2, x + 5, y + R + 10);
  g.fillStyle(0x2a3446, 1);
  g.fillEllipse(x, y + R + 10, 16, 8);
  g.fillStyle(0xffb050, 0.25 + 0.6 * dusk);
  g.fillEllipse(x, y + R + 10, 11, 5);
  glows.push({ x, y: y + R + 12, r: 26, c: 0xffb050, a: 0.9 });
  g.fillStyle(0xc4d4e4, 1);
  g.fillCircle(x, y, R);
  g.fillStyle(0xeef4fa, 1);
  g.fillCircle(x - 3, y - 3, R - 3);
  g.fillStyle(0xffffff, 1);
  g.fillCircle(x - 10, y - 11, R * 0.36);
  g.lineStyle(1.4, 0xa8bed4, 0.85);
  for (const [rr, n, off] of [[R * 0.38, 4, 0.3], [R * 0.68, 7, 0], [R * 0.96, 10, 0.25]]) {
    g.strokeCircle(x - 2, y - 2, rr);
    const inner = rr === R * 0.38 ? 0 : rr === R * 0.68 ? R * 0.38 : R * 0.68;
    for (let i = 0; i < n; i++) {
      const a = off + (i / n) * 6.28 + hash(seed) * 0.4;
      g.lineBetween(x - 2 + Math.cos(a) * inner, y - 2 + Math.sin(a) * inner, x - 2 + Math.cos(a) * rr, y - 2 + Math.sin(a) * rr);
    }
  }
};

// Snow-capped firewood stack with a chopping block and axe.
const woodpile = (s, x, y, seed) => {
  const g = s.g;
  g.fillStyle(0x000000, 0.18);
  g.fillRect(x - 27 + 7, y - 16 + 8, 54, 36);
  g.fillStyle(0x6a4428, 1);
  g.fillRect(x - 27, y - 14, 54, 16);
  g.fillStyle(0x4a2e18, 1);
  for (let i = 0; i < 3; i++) g.fillRect(x - 27, y - 10 + i * 5, 54, 1.2);
  for (let r = 0; r < 2; r++) {
    for (let i = 0; i < 6; i++) {
      const lx = x - 22.5 + i * 9 + (r ? 4.5 : 0);
      if (lx > x + 24) continue;
      const ly = y + 6 + r * 8;
      g.fillStyle(0x7a5030, 1);
      g.fillCircle(lx, ly, 5);
      g.fillStyle(0xd4a06a, 1);
      g.fillCircle(lx - 0.5, ly - 0.5, 4);
      g.lineStyle(1, 0xa8784a, 1);
      g.strokeCircle(lx - 0.5, ly - 0.5, 2.2);
    }
  }
  g.fillStyle(SNOW_SH, 1);
  g.fillRoundedRect(x - 29, y - 18, 58, 18, 8);
  g.fillStyle(SNOW, 1);
  g.fillRoundedRect(x - 29, y - 19, 56, 14, 7);
  g.fillStyle(0xffffff, 1);
  g.fillEllipse(x - 12, y - 15, 22, 5);
  for (let i = 0; i < 5; i++) {
    g.fillStyle(SNOW, 1);
    g.fillCircle(x - 22 + i * 11, y + 1 + hash(seed + i) * 2, 3 + hash(seed + i * 3) * 2);
  }
  const bx = x + 8;
  const by = y + 32;
  g.fillStyle(0x000000, 0.16);
  g.fillCircle(bx + 4, by + 5, 11);
  g.fillStyle(0x6a4428, 1);
  g.fillCircle(bx, by, 10.5);
  g.fillStyle(0xc8945a, 1);
  g.fillCircle(bx - 0.5, by - 0.5, 8.5);
  g.lineStyle(1, 0x9a6a3a, 1);
  g.strokeCircle(bx - 0.5, by - 0.5, 5.5);
  g.strokeCircle(bx - 0.5, by - 0.5, 2.5);
  g.lineStyle(3, 0x8a5e30, 1);
  g.lineBetween(bx - 2, by - 1, bx - 20, by + 8);
  g.fillStyle(0x9aa4ae, 1);
  g.fillPoints([{ x: bx - 4, y: by - 6 }, { x: bx + 4, y: by - 3 }, { x: bx + 2, y: by + 3 }, { x: bx - 2, y: by + 2 }], true);
  g.fillStyle(0xdfe6ec, 1);
  g.fillRect(bx + 1, by - 4, 2, 6);
};

const berryBush = (s, x, y, seed, t) => {
  const g = s.g;
  x += s.push(x, y, 6);
  g.fillStyle(0x000000, 0.15);
  g.fillEllipse(x + 5, y + 9, 60, 40);
  g.fillStyle(0x2c5a44, 1);
  g.fillEllipse(x, y, 56, 38);
  g.fillStyle(0x3f7458, 1);
  for (let i = 0; i < 5; i++) {
    const a = (i / 5) * 6.28 + hash(seed) * 2;
    g.fillCircle(x + Math.cos(a) * 15, y + Math.sin(a) * 9, 11);
  }
  g.fillStyle(0xdbe6f1, 1);
  g.fillEllipse(x - 7, y - 7, 38, 18);
  g.fillStyle(0xffffff, 1);
  g.fillEllipse(x - 9, y - 9, 28, 11);
  g.fillCircle(x + 14, y - 6, 4.5);
  g.fillCircle(x - 20, y + 2, 4);
  for (let c = 0; c < 3; c++) {
    const cx = x + (hash(seed + c * 7) - 0.5) * 34;
    const cy = y + 2 + (hash(seed + c * 7 + 1) - 0.5) * 18;
    for (let i = 0; i < 4; i++) {
      const bx = cx + Math.cos(i * 1.7 + c) * 3.6;
      const by = cy + Math.sin(i * 1.7 + c) * 3;
      g.fillStyle(0x8a1018, 1);
      g.fillCircle(bx + 0.6, by + 0.8, 2.7);
      g.fillStyle(0xe0202c, 1);
      g.fillCircle(bx, by, 2.5);
      g.fillStyle(0xffffff, 0.85);
      g.fillCircle(bx - 0.8, by - 0.9, 0.8);
    }
  }
};

const pineCluster = (s, x, y, seed, t) => {
  const spots = [[-12, -14, 22], [14, 2, 19], [-6, 20, 16]];
  for (let i = 0; i < spots.length; i++) {
    const [dx, dy, r] = spots[i];
    pine(s, x + dx, y + dy, r + hash(seed + i * 5) * 6, seed + i * 31, t, false);
  }
};

const snowRocks = (s, x, y, seed) => {
  const g = s.g;
  snowRock(g, x - 6, y - 4, 14 + hash(seed + 5) * 6);
  snowRock(g, x + 16, y + 12, 8 + hash(seed + 6) * 4);
  if (hash(seed + 7) > 0.4) snowRock(g, x - 18, y + 16, 6 + hash(seed + 8) * 3);
};

// Bare birch from above: pale trunk, dark branches with snow along their sunny side.
const birch = (s, x, y, seed, t) => {
  const g = s.g;
  const sw = Math.sin(t * 1.3 + seed) * 1.2;
  const br = [];
  for (let i = 0; i < 6; i++) br.push([(i / 6) * 6.28 + hash(seed + i) * 0.7, 26 + hash(seed + i * 3) * 14]);
  g.lineStyle(4, 0x000000, 0.1);
  for (const [a, len] of br) g.lineBetween(x + 9, y + 12, x + 9 + Math.cos(a) * len, y + 12 + Math.sin(a) * len);
  for (const [a, len] of br) {
    const ca = Math.cos(a);
    const sa = Math.sin(a);
    const ex = x + ca * len + sw;
    const ey = y + sa * len;
    g.lineStyle(3.5, 0x5a4a40, 1);
    g.lineBetween(x, y, ex, ey);
    g.lineStyle(1.8, 0x6e5e52, 1);
    for (const [f, e] of [[0.5, 1], [0.72, -1]]) {
      const px = x + ca * len * f + sw * f;
      const py = y + sa * len * f;
      const ta = a + e * 0.65;
      const tl = len * 0.38;
      g.lineBetween(px, py, px + Math.cos(ta) * tl + sw, py + Math.sin(ta) * tl);
    }
    g.lineStyle(2, 0xffffff, 0.95);
    g.lineBetween(x + ca * len * 0.25 - 1, y + sa * len * 0.25 - 1.5, x + ca * len * 0.75 + sw * 0.75 - 1, y + sa * len * 0.75 - 1.5);
  }
  g.fillStyle(0xeceae2, 1);
  g.fillCircle(x, y, 6.5);
  g.fillStyle(0x2a2a2a, 1);
  g.fillRect(x - 4, y - 1, 4, 1.5);
  g.fillRect(x + 1, y + 2.5, 3, 1.3);
  g.fillStyle(0xffffff, 1);
  g.fillCircle(x - 1.5, y - 2, 2.5);
};

const snowLog = (s, x, y, seed) => {
  const g = s.g;
  if (hash(seed + 29) > 0.5) {
    g.fillStyle(0x000000, 0.16);
    g.fillRoundedRect(x - 32 + 6, y - 8 + 7, 64, 17, 8);
    g.fillStyle(0x5e3e24, 1);
    g.fillRoundedRect(x - 32, y - 8, 64, 17, 8);
    g.fillStyle(0x47301c, 1);
    for (let i = 0; i < 4; i++) g.fillRect(x - 24 + i * 13, y - 3 + (i % 2) * 4, 9, 1.5);
    g.fillStyle(0xc8945a, 1);
    g.fillEllipse(x + 30, y + 0.5, 9, 16);
    g.lineStyle(1, 0x9a6a3a, 1);
    g.strokeEllipse(x + 30, y + 0.5, 5, 9);
    g.fillStyle(SNOW_SH, 1);
    g.fillRoundedRect(x - 31, y - 10, 58, 9, 4);
    g.fillStyle(SNOW, 1);
    g.fillRoundedRect(x - 31, y - 11, 56, 7, 3.5);
    g.fillCircle(x - 18, y - 6, 4);
    g.fillCircle(x + 6, y - 5, 3.5);
  } else {
    g.fillStyle(0x000000, 0.16);
    g.fillCircle(x + 5, y + 7, 15);
    g.fillStyle(0x5e3e24, 1);
    g.fillCircle(x, y, 14);
    g.fillStyle(0xc8945a, 1);
    g.fillCircle(x, y, 11);
    g.lineStyle(1, 0x9a6a3a, 1);
    g.strokeCircle(x, y, 7);
    g.strokeCircle(x, y, 3.5);
    g.fillStyle(SNOW_SH, 1);
    g.fillCircle(x - 2, y - 3, 10);
    g.fillStyle(SNOW, 1);
    g.fillCircle(x - 3, y - 4, 8.5);
    g.lineStyle(2, 0x5a4a40, 1);
    g.lineBetween(x + 16, y + 10, x + 30, y + 4);
    g.lineBetween(x + 24, y + 7, x + 27, y + 13);
  }
};

const grassDrift = (s, x, y, seed, t) => {
  const g = s.g;
  mound(g, x, y + 4, 54, 26);
  for (let i = 0; i < 9; i++) {
    const a = -Math.PI / 2 + (i - 4) * 0.3;
    const bx = x - 16 + i * 4;
    const len = 12 + hash(seed + i) * 12;
    const sway = Math.sin(t * 1.6 + seed + i) * 2.5;
    g.lineStyle(2, i % 2 ? 0xc8a868 : 0xa8884a, 1);
    g.lineBetween(bx, y + 2, bx + Math.cos(a) * len + sway, y + 2 + Math.sin(a) * len);
  }
  g.fillStyle(SNOW, 1);
  g.fillEllipse(x - 2, y + 4, 40, 9);
};

const flora = (s, x, y, seed, t) => {
  const f = s.roll(seed, 91);
  if (f > 0.86) berryBush(s, x, y, seed, t);
  else if (f > 0.58) pine(s, x, y, 34 + hash(seed + 5) * 14, seed, t, false);
  else if (f > 0.44) pineCluster(s, x, y, seed, t);
  else if (f > 0.32) snowRocks(s, x, y, seed);
  else if (f > 0.2) birch(s, x, y, seed, t);
  else if (f > 0.1) snowLog(s, x, y, seed);
  else grassDrift(s, x, y, seed, t);
};

const hare = (g, x, y, d, now, moving, seed) => {
  const hop = moving ? Math.abs(Math.sin(now * 14 + seed)) : 0;
  const str = 1 + hop * 0.25;
  const ear = moving ? 0 : Math.sin(now * 3 + seed) * 0.2;
  g.fillStyle(0x000000, 0.16);
  g.fillEllipse(x + 3, y + 7, 28 * str, 11);
  const by = y - hop * 5;
  g.fillStyle(0xc4d1df, 1);
  g.fillEllipse(x - d * 7 * str, by - 5.5, 11, 5);
  g.fillEllipse(x - d * 7 * str, by + 5.5, 11, 5);
  g.fillStyle(0xc4d1df, 1);
  g.fillEllipse(x, by + 1, 23 * str, 16);
  g.fillStyle(0xffffff, 1);
  g.fillEllipse(x - 1, by - 1, 20 * str, 12);
  g.fillCircle(x - d * 11 * str, by, 3.6);
  const hx = x + d * 10 * str;
  g.fillStyle(0xc4d1df, 1);
  g.fillCircle(hx + 0.6, by + 1, 6.6);
  g.fillStyle(0xffffff, 1);
  g.fillCircle(hx, by, 6);
  for (const e of [-1, 1]) {
    const a = (d > 0 ? Math.PI : 0) - e * d * (0.32 + ear * e);
    const ox = hx - d * 2;
    const oy = by + e * 2.5;
    g.fillStyle(0xd8e2ec, 1);
    g.fillPoints(leafPts(ox, oy, a, 14, 3.4, 4), true);
    g.fillStyle(0x2a2a2e, 1);
    g.fillPoints(leafPts(ox + Math.cos(a) * 9, oy + Math.sin(a) * 9, a, 5, 2.2, 3), true);
    g.fillStyle(0x1a1a1a, 1);
    g.fillCircle(hx + d * 2.5, by + e * 3.2, 1.3);
  }
  g.fillStyle(0xf28aa0, 1);
  g.fillCircle(hx + d * 5.8, by, 1.4);
};

const fox = (g, x, y, d, now, moving, seed, blue) => {
  const body = blue ? 0x7f8a9a : 0xfafcfe;
  const shade = blue ? 0x5c6676 : 0xbccad9;
  const step = moving ? Math.sin(now * 26) : 0;
  g.fillStyle(0x000000, 0.16);
  g.fillEllipse(x + 1, y + 7, 46, 12);
  g.lineStyle(3, shade, 1);
  for (const fl of [-1, 1]) {
    for (const e of [-1, 1]) {
      const sw = step * e * fl * 4;
      g.lineBetween(x + d * fl * 7, y + e * 3, x + d * (fl * 7 + sw), y + e * 8);
    }
  }
  const ta = (d > 0 ? Math.PI : 0) + Math.sin(now * (moving ? 9 : 1.8) + seed) * 0.25;
  g.fillStyle(shade, 1);
  g.fillPoints(leafPts(x - d * 9, y + 1, ta, 24, 7, 5), true);
  g.fillStyle(body, 1);
  g.fillPoints(leafPts(x - d * 9, y - 0.5, ta, 21, 5.5, 5), true);
  g.fillStyle(shade, 1);
  g.fillEllipse(x, y + 1, 27, 14);
  g.fillStyle(body, 1);
  g.fillEllipse(x - 1, y - 0.5, 24, 10.5);
  const hx = x + d * 14;
  for (const e of [-1, 1]) {
    g.fillStyle(shade, 1);
    g.fillTriangle(hx - d * 4, y + e * 2, hx - d * 2, y + e * 9, hx + d * 2, y + e * 3);
    g.fillStyle(0x3a3a40, 1);
    g.fillTriangle(hx - d * 3, y + e * 3, hx - d * 2, y + e * 7, hx, y + e * 3.5);
  }
  g.fillStyle(shade, 1);
  g.fillCircle(hx + 0.5, y + 1, 6.6);
  g.fillStyle(body, 1);
  g.fillCircle(hx, y, 6);
  g.fillTriangle(hx + d * 3, y - 3.8, hx + d * 3, y + 3.8, hx + d * 11, y);
  g.fillStyle(0x1a1a1a, 1);
  g.fillCircle(hx + d * 10.6, y, 1.7);
  g.fillCircle(hx + d * 2.2, y - 2.6, 1.2);
  g.fillCircle(hx + d * 2.2, y + 2.6, 1.2);
};

const cardinal = (g, x, y, d, t, female) => {
  const [main, wing, tip] = female ? [0xb89070, 0xc0603a, 0x8a5a3a] : [0xe02a32, 0xb81e28, 0x7a1018];
  const span = 10 + Math.sin(t * 13) * 7;
  g.fillStyle(0x000000, 0.08);
  g.fillEllipse(x + 18, y + 36, 24, 8);
  g.fillStyle(tip, 1);
  g.fillPoints([{ x: x - d * 5, y: y - 2 }, { x: x - d * 17, y: y - 4.5 }, { x: x - d * 18, y: y + 4.5 }, { x: x - d * 5, y: y + 2 }], true);
  for (const s of [-1, 1]) {
    g.fillStyle(wing, 1);
    g.fillPoints([{ x: x + d * 4, y }, { x: x + d * 1, y: y + s * span }, { x: x - d * 6, y: y + s * span * 0.85 }, { x: x - d * 5, y }], true);
    g.fillStyle(tip, 1);
    g.fillPoints([{ x: x + d * 1, y: y + s * span }, { x: x - d * 6, y: y + s * span * 0.85 }, { x: x - d * 2, y: y + s * span * 0.55 }], true);
  }
  g.fillStyle(main, 1);
  g.fillEllipse(x, y, 15, 7.5);
  g.fillCircle(x + d * 6.5, y, 4.2);
  g.fillTriangle(x + d * 5, y - 2, x + d * 5, y + 2, x - d * 1, y);
  g.fillStyle(0x1a1a1a, 1);
  g.fillCircle(x + d * 9, y, 2.4);
  g.fillStyle(0xff9a3a, 1);
  g.fillTriangle(x + d * 9.5, y - 2.2, x + d * 9.5, y + 2.2, x + d * 13.5, y);
};

// Snowy owl gliding on broad, barred wings.
const owl = (g, x, y, d, t) => {
  const f = Math.sin(t * 4.5);
  const span = 26 + f * 7;
  g.fillStyle(0x000000, 0.08);
  g.fillEllipse(x + 22, y + 44, span * 1.6, 14);
  for (const s of [-1, 1]) {
    const wp = [
      { x: x + d * 6, y: y + s * 3 }, { x: x + d * 5, y: y + s * span * 0.6 }, { x: x + d * 1, y: y + s * span },
      { x: x - d * 6, y: y + s * (span + 1) }, { x: x - d * 11, y: y + s * span * 0.7 }, { x: x - d * 9, y: y + s * 4 },
    ];
    g.fillStyle(0xcfd6de, 1);
    g.fillPoints(wp.map((p) => ({ x: p.x - d, y: p.y + s })), true);
    g.fillStyle(0xfbfbf6, 1);
    g.fillPoints(wp, true);
    g.fillStyle(0x3a3a40, 1);
    for (let i = 0; i < 5; i++) {
      const fy = y + s * (8 + i * (span - 8) / 5);
      g.fillEllipse(x - d * (2 + (i % 2) * 4), fy, 3.4, 1.6);
    }
  }
  g.fillStyle(0xf4f4ee, 1);
  g.fillPoints([{ x: x - d * 8, y: y - 4 }, { x: x - d * 17, y: y - 6 }, { x: x - d * 18, y: y + 6 }, { x: x - d * 8, y: y + 4 }], true);
  g.fillStyle(0xffffff, 1);
  g.fillEllipse(x, y, 24, 15);
  g.fillStyle(0x3a3a40, 1);
  g.fillCircle(x - d * 3, y - 3, 1.2);
  g.fillCircle(x - d * 6, y + 2, 1.2);
  g.fillCircle(x + d * 1, y + 3, 1.1);
  g.fillStyle(0xffffff, 1);
  g.fillCircle(x + d * 11, y, 8);
  g.fillStyle(0xffd23f, 1);
  g.fillCircle(x + d * 15, y - 3.4, 2.6);
  g.fillCircle(x + d * 15, y + 3.4, 2.6);
  g.fillStyle(0x1a1a1a, 1);
  g.fillCircle(x + d * 15.6, y - 3.4, 1.3);
  g.fillCircle(x + d * 15.6, y + 3.4, 1.3);
  g.fillTriangle(x + d * 17, y - 1.5, x + d * 17, y + 1.5, x + d * 20, y);
};

// Frozen inlet: the boat is locked in the ice, so cancel the engine's bobbing and dust it with snow.
const frozenBoat = (s, x, y, seed, t, side) => {
  const g = s.g;
  const by = y - Math.sin(t * 1.3 + seed) * 3;
  g.fillStyle(0xd8eef8, 1);
  g.fillEllipse(x + 2, by + 1, 40, 84);
  s.drawBoat(x, by - 2, seed);
  g.fillStyle(SNOW, 1);
  g.fillEllipse(x - 2, by - 10, 18, 7);
  g.fillEllipse(x + 1, by + 11, 16, 6);
  g.fillEllipse(x - 3, by + 26, 12, 6);
  g.fillCircle(x, by - 30, 4);
  const y0 = by - 32;
  const bx = s.bankX(s.carY + CAR_Y - y0, side);
  const ex = x - side * 6;
  const x0 = Math.min(bx, ex);
  const len = Math.abs(ex - bx);
  g.fillStyle(SNOW, 1);
  for (let i = 0; i * 12 < len; i++) g.fillEllipse(x0 + 6 + i * 12, y0 - 20 + hash(seed + i) * 2, 12 + hash(seed + i * 3) * 6, 5);
};

const iceExtra = (s, cx, y, seed, t) => {
  const g = s.g;
  g.fillStyle(0xc8e8f8, 1);
  g.fillEllipse(cx - 12, y - 50, 40, 60);
  g.lineStyle(1.5, 0xffffff, 0.65);
  for (let c = 0; c < 2; c++) {
    let px = cx - 30 + c * 40;
    let py = y + 40 - c * 110;
    g.beginPath();
    g.moveTo(px, py);
    for (let j = 0; j < 4; j++) {
      px += (hash(seed + c * 9 + j) - 0.3) * 18;
      py += 12 + hash(seed + c * 5 + j) * 10;
      g.lineTo(px, py);
    }
    g.strokePath();
  }
  g.fillStyle(0xffffff, 0.85);
  g.fillEllipse(cx + 18, y - 64, 26, 10);
  g.fillEllipse(cx - 24, y + 70, 30, 12);
  const tw = Math.sin(t * 3.2 + seed);
  if (tw > 0.45) glint(g, cx - 14, y - 40, 2 + 7 * (tw - 0.45), 1);
};

export default {
  bg: 0xe1eaf3,
  foam: 0xc6d6e6,
  foamA: 1,
  bank: 0xf4f8fc,
  shadow: 0x24345a,
  plank: [72, 78, 88],
  haze: 0xeef4fa,
  rim: 0xe6edf5,
  dash: 0xf2c94c,
  spray: [0xffffff, 0xe2ebf4, 0xb8c9db],
  leaves: [0xffffff, 0xe8f0f8, 0x2d6b35],
  puff: 0xffffff,
  dusk: [0xff8a60, 0.16, 0x4a3a8a, 0.18],
  pier: {
    rim: SNOW, water: 0x92c8e4, deep: 0xaad6ee, ripple: 0, deck: 0x8a6a4a, deckLine: 0x6a4c32, deckEdge: 0x4a3420,
    extra: iceExtra,
    boat: frozenBoat,
  },

  // Wind-sculpted drifts, animal tracks, footprints, twigs, rocks poking through and twinkling sparkles.
  floor(s) {
    glows.length = 0;
    const g = s.g;
    const now = s.time.now;
    const R = 60;
    for (let k = Math.floor((s.carY - (H - CAR_Y)) / R) - 1; k <= Math.ceil((s.carY + CAR_Y) / R) + 1; k++) {
      for (let n = 0; n < 4; n++) {
        const seed = k * 11 + n * 3;
        const wyP = k * R + hash(seed + 1) * R;
        const x = 40 + hash(seed) * (W - 80) + s.roadSx(wyP) - W / 2;
        const y = s.sy(wyP);
        if (y < -60 || y > H + 60) continue;
        const pick = hash(seed + 2);
        if (pick > 0.93) {
          const r = 7 + hash(seed + 4) * 4;
          g.fillStyle(0x000000, 0.12);
          g.fillEllipse(x + 3, y + 4, r * 2.2, r * 1.4);
          g.fillStyle(0x6c7480, 1);
          g.fillEllipse(x, y, r * 2, r * 1.3);
          g.fillStyle(SNOW, 1);
          g.fillEllipse(x - r * 0.3, y - r * 0.3, r * 1.3, r * 0.7);
        } else if (pick > 0.87) {
          const a = hash(seed + 4) * 6.28;
          const ca = Math.cos(a);
          const sa = Math.sin(a);
          const hop = hash(seed + 5) > 0.5;
          g.fillStyle(TRACK, 0.85);
          for (let i = 0; i < (hop ? 4 : 7); i++) {
            const d = i * (hop ? 18 : 9) - 30;
            const px = x + ca * d + Math.sin(i * 0.9 + seed) * 3 * -sa;
            const py = y + sa * d + Math.sin(i * 0.9 + seed) * 3 * ca;
            if (hop) {
              g.fillEllipse(px + ca * 5 - sa * 3, py + sa * 5 + ca * 3, 4.5, 4.5);
              g.fillEllipse(px + ca * 5 + sa * 3, py + sa * 5 - ca * 3, 4.5, 4.5);
              g.fillCircle(px, py, 1.8);
              g.fillCircle(px - ca * 4, py - sa * 4, 1.8);
            } else {
              const o = i % 2 ? 2.5 : -2.5;
              g.fillCircle(px - sa * o, py + ca * o, 2);
            }
          }
        } else if (pick > 0.81) {
          const a = hash(seed + 4) * 6.28;
          const len = 16 + hash(seed + 5) * 12;
          const ex = x + Math.cos(a) * len;
          const ey = y + Math.sin(a) * len;
          g.lineStyle(2.2, 0x6b4a2e, 1);
          g.lineBetween(x, y, ex, ey);
          g.lineStyle(1.4, 0x6b4a2e, 1);
          g.lineBetween((x + ex) / 2, (y + ey) / 2, (x + ex) / 2 + Math.cos(a + 0.7) * 7, (y + ey) / 2 + Math.sin(a + 0.7) * 7);
          g.lineBetween(x + (ex - x) * 0.75, y + (ey - y) * 0.75, x + (ex - x) * 0.75 + Math.cos(a - 0.6) * 5, y + (ey - y) * 0.75 + Math.sin(a - 0.6) * 5);
          g.fillStyle(0xa8703a, 0.9);
          g.fillEllipse(x + 8, y + 6, 6, 3.5);
        } else if (pick > 0.5) {
          const w = 40 + hash(seed + 4) * 34;
          const h = 10 + hash(seed + 5) * 8;
          g.fillStyle(0xc8d7e6, 0.75);
          g.fillEllipse(x, y + 2, w, h);
          g.fillStyle(0xf1f6fb, 1);
          g.fillEllipse(x - w * 0.06, y - 1, w * 0.82, h * 0.6);
        } else if (pick > 0.4) {
          mound(g, x, y, 22 + hash(seed + 4) * 16, 11 + hash(seed + 5) * 6);
        } else if (pick > 0.34) {
          g.fillStyle(TRACK, 0.75);
          const dx = (hash(seed + 4) - 0.5) * 1.2;
          for (let i = 0; i < 6; i++) g.fillEllipse(x + (i % 2 ? 4 : -4) + dx * i * 10, y + i * 12 - 30, 5, 8);
        } else {
          const tw = Math.sin(now / 260 + seed * 7);
          if (tw > 0.72) glint(g, x, y, 1.5 + (tw - 0.72) * 18, 1);
          else {
            g.fillStyle(0xffffff, 0.9);
            g.fillCircle(x, y, 1.2);
          }
        }
      }
    }
  },

  // Puffy snowbank lip with a cold blue shadow, snow-laden pines along the screen edge and sparkles.
  edge(s, side, edge, t) {
    const g = s.g;
    const now = s.time.now;
    const lo = s.carY + CAR_Y - H - 60;
    const hi = s.carY + CAR_Y + 60;
    const lip = [];
    for (let k = Math.floor(lo / 22); k <= Math.ceil(hi / 22); k++) {
      const seed = k * 2 + (side > 0 ? 1 : 0) + 900;
      const wy = k * 22;
      lip.push([s.roadSx(wy) + side * (W / 2 - edge(wy)) + side * 2, s.sy(wy), 10 + hash(seed) * 7, seed]);
    }
    g.fillStyle(0x8fa8c4, 0.32);
    for (const [x, y, r] of lip) g.fillCircle(x + 4 - side * 3, y + 6, r);
    for (const [x, y, r] of lip) {
      g.fillStyle(0xd5e1ed, 1);
      g.fillCircle(x, y, r);
      g.fillStyle(0xf8fbfe, 1);
      g.fillCircle(x - r * 0.15, y - r * 0.2, r * 0.8);
    }
    for (let k = Math.floor(lo / 40); k <= Math.ceil(hi / 40); k++) {
      const seed = k * 2 + (side > 0 ? 1 : 0) + 1300;
      const tw = Math.sin(now / 240 + seed * 7);
      if (tw < 0.75) continue;
      const wy = k * 40 + hash(seed) * 20;
      const bx = s.roadSx(wy) + side * (W / 2 - edge(wy)) + side * (8 + hash(seed + 1) * 30);
      glint(g, bx, s.sy(wy), 1.5 + (tw - 0.75) * 20, 1);
    }
    for (let k = Math.floor(lo / 74); k <= Math.ceil(hi / 74); k++) {
      const seed = k * 2 + (side > 0 ? 1 : 0) + 500;
      const wy = k * 74 + hash(seed) * 30;
      const y = s.sy(wy);
      if (y < -70 || y > H + 70) continue;
      const x = s.roadSx(wy) + side * (W / 2 + 6 - hash(seed + 2) * 22);
      if (hash(seed + 4) > 0.22) pine(s, x, y, 28 + hash(seed + 1) * 14, seed, t, true);
      else mound(g, x - side * 6, y, 46, 30);
    }
  },

  life(s, x, y, seed, t, side, wy) {
    if (y < -150 || y > H + 150) return;
    if (s.roll(seed, 81) > 0.985) return s.drawPier(s.bankX(wy, side), s.bankShore(wy, side), y, side, seed, t);
    const r = s.roll(seed);
    if (r > 0.98) skatingPond(s, x - side * 42, y, seed, t, side);
    else if (r > 0.945) cabin(s, x - side * 34, y, seed, t, side);
    else if (r > 0.93) xmasTree(s, x - side * 10, y, seed, t);
    else if (r > 0.885) snowman(s, x - side * 6, y, seed, t, side);
    else if (r > 0.855) fishingHut(s, x - side * 30, y, seed, t, side);
    else if (r > 0.825) sled(s, x - side * 8, y, seed, t);
    else if (r > 0.795) reindeer(s, x - side * 8, y, seed, t, side);
    else if (r > 0.78) igloo(s, x - side * 24, y, seed, t);
    else if (r > 0.75) woodpile(s, x - side * 8, y, seed);
    else flora(s, x, y, seed, t);
  },

  // Plowed asphalt: wet tyre tracks, grey slush ridges, snow pushed onto the edges, grit and glinting ice.
  road(s, k, left, sy0, sy1, HW, seg) {
    const g = s.g;
    const wy0 = Math.max(seg.y0, k * 32);
    const wy1 = Math.min(seg.y1, (k + 1) * 32);
    const band = (a, b, c, al) => {
      g.fillStyle(c, al);
      g.fillPoints(s.band(seg, wy0, wy1, a, b), true);
    };
    band(-25, -12, 0x000000, 0.16);
    band(12, 25, 0x000000, 0.16);
    band(-40, -27, 0xc8d4e2, 0.14);
    band(27, 40, 0xc8d4e2, 0.14);
    band(-9, 9, 0xc8d4e2, 0.09);
    const h = sy0 - sy1;
    const cx = left + HW;
    for (let j = 0; j < 3; j++) {
      if (hash(k * 2.7 + j * 5) > 0.6) continue;
      const lane = [-33, 0, 33][Math.floor(hash(k * 3.3 + j) * 3)];
      const ew = 6 + hash(k * 6.6 + j) * 9;
      g.fillStyle(0xdbe4ee, 0.5);
      g.fillEllipse(cx + lane + (hash(k * 4.4 + j) - 0.5) * 10, sy1 + 4 + hash(k * 5.5 + j) * (h - 8), ew, 3 + hash(k * 7.7 + j) * 2.5);
    }
    if (hash(k * 9.9) > 0.55) {
      g.fillStyle(0xb8a888, 0.55);
      for (let j = 0; j < 6; j++) g.fillCircle(left + 14 + hash(k * 3.1 + j) * (ROAD_W - 28), sy1 + hash(k * 5.9 + j) * h, 0.9 + hash(k + j) * 0.7);
    }
    for (const e of [-1, 1]) {
      for (let j = 0; j < 2; j++) {
        const sd = k * 13.1 + j * 7 + (e > 0 ? 3 : 0);
        if (hash(sd + 9) > 0.8) continue;
        const dw = 9 + hash(sd) * 13;
        const dh = 9 + hash(sd + 1) * 7;
        const dy = sy1 + dh / 2 + 1 + hash(sd + 2) * Math.max(0, h - dh - 2);
        const ex = cx + e * (HW - 6);
        g.fillStyle(0x8ea3bb, 0.5);
        g.fillEllipse(ex - e * dw * 0.3 + 2, dy + 2.5, dw * 1.4, dh);
        g.fillStyle(0xe8eef5, 1);
        g.fillEllipse(ex - e * dw * 0.25, dy, dw * 1.3, dh * 0.85);
        g.fillStyle(0xffffff, 1);
        g.fillEllipse(ex - e * dw * 0.32 - 1, dy - 1.5, dw * 0.6, dh * 0.35);
      }
    }
    if (hash(k * 7.3) > 0.8) {
      const ix = left + 30 + hash(k * 1.7) * (ROAD_W - 60);
      const iy = (sy0 + sy1) / 2 + (hash(k * 2.3) - 0.5) * 6;
      const iw = 26 + hash(k * 3.9) * 24;
      g.fillStyle(0x9cc6e4, 0.42);
      g.fillEllipse(ix, iy, iw, 14);
      g.fillStyle(0xd4ecfa, 0.5);
      g.fillEllipse(ix - iw * 0.12, iy - 2, iw * 0.6, 5);
      g.lineStyle(1.4, 0xffffff, 0.75);
      g.lineBetween(ix - iw * 0.3, iy + 3, ix - iw * 0.05, iy - 3);
      g.lineBetween(ix + iw * 0.05, iy + 3, ix + iw * 0.18, iy);
      const tw = Math.sin(s.time.now / 230 + k * 5.7);
      if (tw > 0.5) glint(g, ix + iw * 0.2, iy - 2, 2 + 8 * (tw - 0.5), 1);
    }
  },

  // Snow hares bounding and arctic foxes trotting off the road, leaving tracks in the snow.
  critters(s) {
    const g = s.g;
    const now = s.time.now / 1000;
    const B = 420;
    for (let k = Math.floor((s.carY - (H - CAR_Y)) / B) - 1; k <= Math.ceil((s.carY + CAR_Y) / B); k++) {
      const seed = k * 7 + 5;
      const wy = k * B + hash(seed) * B;
      const y = s.sy(wy);
      if (y < -40 || y > H + 40) continue;
      const d = hash(seed + 1) > 0.5 ? 1 : -1;
      const isFox = hash(seed + 4) > 0.6;
      const near = s.carY - (wy - 340);
      const run = Math.max(0, Math.min(near, 500)) * (isFox ? 0.7 : 0.85);
      const x0 = s.roadSx(wy) + d * (92 + hash(seed + 2) * 26);
      const x = x0 + d * run;
      const moving = run > 0 && run < 420;
      g.fillStyle(TRACK, 0.85);
      for (let j = 14; j < run - 10; j += isFox ? 10 : 22) {
        const px = x0 + d * j;
        if (px < -10 || px > W + 10) break;
        if (isFox) g.fillCircle(px, y + ((j / 10) % 2 ? 2.5 : -2.5), 2);
        else {
          g.fillEllipse(px + d * 6, y - 4, 6, 3.5);
          g.fillEllipse(px + d * 6, y + 4, 6, 3.5);
          g.fillCircle(px - d * 2, y - 1, 1.7);
          g.fillCircle(px - d * 5, y + 1, 1.7);
        }
      }
      if (x < -40 || x > W + 40) continue;
      if (isFox) fox(g, x, y, d, now, moving, seed, hash(seed + 6) > 0.7);
      else hare(g, x, y, d, now, moving, seed);
    }
  },

  // Fat, soft snowflakes swaying down, plus smaller, slower ones behind them for depth.
  drift(s, x, y, rot, i, now) {
    const g = s.g;
    const r = 1.8 + hash(i * 3.7) * 3.2;
    const fx = x + Math.sin(now * 1.1 + i * 2.3) * 8;
    g.fillStyle(0x6f8aa8, 0.12);
    g.fillCircle(fx + 2, y + 3, r);
    g.fillStyle(0xffffff, 0.35);
    g.fillCircle(fx, y, r * 1.8);
    g.fillStyle(0xffffff, 0.95);
    g.fillCircle(fx, y, r);
    for (let j = 1; j <= 2; j++) {
      const sp = 34 + hash(i * 5.3 + j) * 30;
      const yy = (now * sp + hash(i * 7.1 + j) * H) % (H + 20) - 10;
      const xx = (hash(i * 2.9 + j * 4.1) * W + Math.sin(now * 0.8 + i + j * 3) * 14 - yy * 0.08 + W * 2) % W;
      g.fillStyle(0xffffff, 0.8);
      g.fillCircle(xx, yy, 1 + hash(i * 1.3 + j) * 1.3);
    }
  },

  birds(s, x, y, dir, t, second) {
    const owlFlight = s.gull && hash(Math.floor(s.gull.y)) > 0.55;
    if (owlFlight) {
      if (!second) owl(s.g, x, y, dir, t);
    } else cardinal(s.g, x, y, dir, t, second);
  },

  // Warm lights bloom above the dusk tint.
  overlay(s, t, dusk) {
    if (!glows.length) return;
    const g = s.g;
    for (const o of glows) {
      const a = o.a * (0.08 + 0.55 * dusk);
      if (a < 0.02) continue;
      g.fillStyle(o.c, a * 0.3);
      g.fillCircle(o.x, o.y, o.r);
      g.fillStyle(o.c, a * 0.45);
      g.fillCircle(o.x, o.y, o.r * 0.5);
    }
  },

  // Warning sign with a snow cap and a little drift around the post.
  sign(s, x, y) {
    const g = s.g;
    s.drawWarnSign(x, y);
    g.fillStyle(SNOW_SH, 1);
    g.fillEllipse(x + 2, y + 34, 30, 9);
    g.fillStyle(SNOW, 1);
    g.fillEllipse(x, y + 32, 26, 7);
    g.fillStyle(0xffffff, 1);
    g.fillPoints([{ x, y: y - 29 }, { x: x + 9, y: y - 11 }, { x: x + 4, y: y - 13 }, { x: x - 1, y: y - 9 }, { x: x - 6, y: y - 12 }, { x: x - 13, y: y - 5 }, { x: x - 6, y: y - 22 }], true);
    g.fillStyle(SNOW_SH, 1);
    g.fillCircle(x - 20, y + 15, 3);
    g.fillStyle(0xffffff, 1);
    g.fillCircle(x - 21, y + 14, 2.5);
  },
};

