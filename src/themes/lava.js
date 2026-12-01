import { W, H, CAR_Y, hash, leafPts } from '../shared.js';

// Lava Caldera: black basalt floor, molten lava banks, pale stone road with heat cracks.
const TAU = Math.PI * 2;
const ROCK = [0x1e120e, 0x2c1b16, 0x3c2620, 0x4e342a];
const HOT = [0xc8300a, 0xff5a1f, 0xff9a2a, 0xffd060, 0xfff2b0];

// Irregular closed outline around (x, y).
const blob = (x, y, rx, ry, seed, n = 9, j = 0.2, rot = 0) => {
  const pts = [];
  for (let i = 0; i < n; i++) {
    const a = rot + (i / n) * TAU;
    const k = 1 - j + hash(seed + i * 1.37) * j * 2;
    pts.push({ x: x + Math.cos(a) * rx * k, y: y + Math.sin(a) * ry * k });
  }
  return pts;
};
const scaled = (pts, cx, cy, k, dx = 0, dy = 0) => pts.map((p) => ({ x: cx + (p.x - cx) * k + dx, y: cy + (p.y - cy) * k + dy }));
const shifted = (pts, dx, dy) => pts.map((p) => ({ x: p.x + dx, y: p.y + dy }));

const glow = (g, x, y, r, c, a) => {
  g.fillStyle(c, a * 0.3);
  g.fillCircle(x, y, r);
  g.fillStyle(c, a * 0.45);
  g.fillCircle(x, y, r * 0.64);
  g.fillStyle(c, a * 0.7);
  g.fillCircle(x, y, r * 0.34);
};

const flick = (t, seed, sp = 9) => 0.78 + 0.22 * Math.sin(t * sp + seed * 3.1) * Math.sin(t * sp * 0.37 + seed);

const crackPts = (x, y, len, a, seed, n = 4, wig = 1.1) => {
  const pts = [{ x, y }];
  let px = x;
  let py = y;
  for (let i = 1; i <= n; i++) {
    const aa = a + (hash(seed + i * 2.3) - 0.5) * wig;
    px += (Math.cos(aa) * len) / n;
    py += (Math.sin(aa) * len) / n;
    pts.push({ x: px, y: py });
  }
  return pts;
};

const stroke = (g, pts, w, c, a) => {
  g.lineStyle(w, c, a);
  g.beginPath();
  g.moveTo(pts[0].x, pts[0].y);
  for (let i = 1; i < pts.length; i++) g.lineTo(pts[i].x, pts[i].y);
  g.strokePath();
};

const arcLine = (g, x, y, rx, ry, a0, a1, n = 7) => {
  g.beginPath();
  for (let i = 0; i <= n; i++) {
    const a = a0 + ((a1 - a0) * i) / n;
    if (i) g.lineTo(x + Math.cos(a) * rx, y + Math.sin(a) * ry);
    else g.moveTo(x + Math.cos(a) * rx, y + Math.sin(a) * ry);
  }
  g.strokePath();
};

// Glowing fissure on dark rock: soft halo, red seam, hot core.
const hotCrack = (g, pts, p, w = 1) => {
  stroke(g, pts, 7 * w, 0xff4a10, 0.16 * p);
  stroke(g, pts, 2.6 * w, 0xe8400c, 0.55 + 0.45 * p);
  stroke(g, pts, 1.1 * w, 0xffd878, 0.35 + 0.6 * p);
};

// Lava bubble that swells for 75% of its cycle, then pops with a ring and spatter.
const bubble = (g, x, y, ph, r, seed) => {
  if (ph < 0.75) {
    const rr = 1.5 + (ph / 0.75) * r;
    g.fillStyle(0xa8200a, 0.55);
    g.fillCircle(x + 1, y + 1.5, rr + 2);
    g.fillStyle(0xffc048, 1);
    g.fillCircle(x, y, rr);
    g.fillStyle(0xfff4c0, 0.9);
    g.fillCircle(x - rr * 0.3, y - rr * 0.35, rr * 0.38);
    return;
  }
  const q = (ph - 0.75) / 0.25;
  g.lineStyle(2, 0xffe080, 0.9 * (1 - q));
  g.strokeCircle(x, y, r + q * r * 1.2);
  g.fillStyle(0xffb040, 1 - q);
  for (let j = 0; j < 4; j++) {
    const a = j * 1.57 + seed;
    const d = r * 0.8 + q * r * 1.8;
    g.fillCircle(x + Math.cos(a) * d, y + Math.sin(a) * d * 0.8 - Math.sin(q * Math.PI) * 7, 1.8);
  }
};

// Dark basalt islet with a white-hot contact rim where it meets the lava.
const island = (g, x, y, rx, ry, seed, hot = 1) => {
  const pts = blob(x, y, rx, ry, seed, 10, 0.14);
  g.fillStyle(0xff7a1f, 0.45 * hot);
  g.fillPoints(scaled(pts, x, y, 1.24), true);
  g.fillStyle(0xffd060, 0.75 * hot);
  g.fillPoints(scaled(pts, x, y, 1.09), true);
  g.fillStyle(ROCK[0], 1);
  g.fillPoints(pts, true);
  g.fillStyle(ROCK[1], 1);
  g.fillPoints(scaled(pts, x, y, 0.8, -rx * 0.07, -ry * 0.1), true);
  return pts;
};

// Layered flame with flickering tongues licking upward.
const fire = (g, x, y, r, t, seed) => {
  const f = flick(t, seed, 13);
  glow(g, x, y - r * 0.4, r * 3.2, 0xff6a1f, 0.32 * f);
  for (let i = 0; i < 3; i++) {
    const a = -Math.PI / 2 + (i - 1) * 0.55 + Math.sin(t * 11 + seed + i * 2) * 0.12;
    g.fillStyle(i === 1 ? 0xffa030 : 0xff5a1f, 0.95);
    g.fillPoints(leafPts(x, y, a, r * (i === 1 ? 2.4 : 1.7) * f, r * 0.55), true);
  }
  g.fillStyle(0xff5a1f, 1);
  g.fillCircle(x, y, r * f);
  g.fillStyle(0xffc040, 1);
  g.fillCircle(x, y - r * 0.2, r * 0.66 * f);
  g.fillStyle(0xfff2b0, 1);
  g.fillCircle(x, y - r * 0.3, r * 0.3 * f);
};

const smoke = (g, x, y, t, seed, n = 3, size = 1, c = 0x3a302e, a = 0.42) => {
  for (let i = 0; i < n; i++) {
    const ph = (t * 0.32 + i / n + hash(seed + 17)) % 1;
    g.fillStyle(c, a * (1 - ph) * Math.min(1, ph * 5));
    g.fillCircle(x + ph * 16 * size + Math.sin(t + i) * 3, y - ph * 46 * size, (5 + ph * 13) * size);
  }
};

/* ---------------- ground ---------------- */

function floor(s, t) {
  const g = s.g;
  const R = 60;
  for (let k = Math.floor((s.carY - (H - CAR_Y)) / R) - 1; k <= Math.ceil((s.carY + CAR_Y) / R) + 1; k++) {
    for (let n = 0; n < 5; n++) {
      const seed = k * 11 + n * 3 + 7000;
      const wy = k * R + hash(seed + 1) * R;
      const x = 40 + hash(seed) * (W - 80) + s.roadSx(wy) - W / 2;
      const y = s.sy(wy);
      if (y < -70 || y > H + 70) continue;
      const pick = hash(seed + 2);
      if (pick > 0.9) {
        // cooled lava stone with a glowing crack
        const r = 7 + hash(seed + 4) * 6;
        const pts = blob(x, y, r * 1.2, r, seed, 7, 0.2);
        g.fillStyle(0x000000, 0.2);
        g.fillPoints(shifted(pts, 3, 4), true);
        g.fillStyle(ROCK[1], 1);
        g.fillPoints(pts, true);
        g.fillStyle(ROCK[3], 1);
        g.fillPoints(scaled(pts, x, y, 0.5, -r * 0.25, -r * 0.3), true);
        g.lineStyle(1.5, 0xff7a20, 0.6 + 0.4 * Math.sin(t * 2.2 + seed));
        g.lineBetween(x - r * 0.7, y + r * 0.2, x + r * 0.1, y - r * 0.1);
        g.lineBetween(x + r * 0.1, y - r * 0.1, x + r * 0.6, y + r * 0.4);
      } else if (pick > 0.7) {
        // glowing lava seam in the basalt
        const p = 0.5 + 0.5 * Math.sin(t * 1.7 + seed * 1.3);
        const pts = crackPts(x, y, 46 + hash(seed + 4) * 44, hash(seed + 5) * TAU, seed, 5);
        hotCrack(g, pts, p);
        if (hash(seed + 6) > 0.4) hotCrack(g, crackPts(pts[2].x, pts[2].y, 18 + hash(seed + 7) * 14, hash(seed + 8) * TAU, seed + 40, 2), p, 0.7);
      } else if (pick > 0.56) {
        // ropy pahoehoe folds
        const a0 = hash(seed + 4) * TAU;
        const r0 = 9 + hash(seed + 5) * 8;
        for (let j = 0; j < 4; j++) {
          const r = r0 + j * 5;
          g.lineStyle(2.5, 0x150c0a, 0.75);
          arcLine(g, x + 1, y + 1.5, r, r * 0.7, a0, a0 + 2.3);
          g.lineStyle(1.6, 0x4a322c, 0.9);
          arcLine(g, x, y, r, r * 0.7, a0, a0 + 2.3);
        }
      } else if (pick > 0.42) {
        g.fillStyle(0x170c0a, 0.55);
        g.fillEllipse(x, y, 36 + hash(seed + 4) * 34, 13 + hash(seed + 5) * 9);
        g.fillStyle(0x4a2e28, 0.35);
        g.fillEllipse(x - 6, y - 3, 16 + hash(seed + 6) * 12, 5);
      } else if (pick > 0.3) {
        // obsidian chips
        for (let i = 0; i < 3; i++) {
          const cx = x + (hash(seed + i * 3) - 0.5) * 26;
          const cy = y + (hash(seed + i * 3 + 1) - 0.5) * 14;
          const sz = 3 + hash(seed + i * 3 + 2) * 3;
          const a = hash(seed + i * 5) * TAU;
          g.fillStyle(0x07060c, 1);
          g.fillTriangle(cx + Math.cos(a) * sz * 1.6, cy + Math.sin(a) * sz * 1.6, cx + Math.cos(a + 2.3) * sz, cy + Math.sin(a + 2.3) * sz,
            cx + Math.cos(a + 3.9) * sz, cy + Math.sin(a + 3.9) * sz);
          g.fillStyle(0xb8b0e8, 0.75);
          g.fillCircle(cx - 0.8, cy - 0.8, 0.9);
        }
      } else if (pick > 0.2) {
        // embers glowing in the cracks
        for (let i = 0; i < 3; i++) {
          const tw = 0.5 + 0.5 * Math.sin(t * 3 + seed + i * 2.1);
          const ex = x + (hash(seed + i * 4) - 0.5) * 30;
          const ey = y + (hash(seed + i * 4 + 1) - 0.5) * 16;
          g.fillStyle(0xff5a1f, 0.25 * tw);
          g.fillCircle(ex, ey, 4);
          g.fillStyle(0xffa040, 0.5 + 0.5 * tw);
          g.fillCircle(ex, ey, 1.4);
        }
      } else {
        g.fillStyle(0x4a332d, 0.9);
        g.fillCircle(x, y, 1.5 + hash(seed + 6) * 2);
        g.fillCircle(x + 9, y + 5, 1.2 + hash(seed + 7) * 1.6);
        g.fillCircle(x - 7, y + 6, 1.3);
      }
    }
  }
}

/* ---------------- molten banks ---------------- */

function edge(s, side, edgeF, t) {
  const g = s.g;
  const lo = s.carY + CAR_Y - H - 60;
  const hi = s.carY + CAR_Y + 60;
  const sd = side > 0 ? 1 : 0;
  const bx = (wy) => s.roadSx(wy) + side * (W / 2 - edgeF(wy));
  // The lava creeps toward the camera a little faster than the ground scrolls.
  const flow = t * 34;

  for (let k = Math.floor((lo + flow) / 34); k <= Math.ceil((hi + flow) / 34); k++) {
    const seed = k * 2 + sd + 3000;
    const wy = k * 34 - flow + hash(seed) * 18;
    const y = s.sy(wy);
    const e = edgeF(wy);
    const x = bx(wy) + side * (8 + hash(seed + 1) * (e + 4)) + Math.sin(t * 1.3 + seed) * 2;
    const len = 26 + hash(seed + 2) * 46;
    const hot = hash(seed + 3);
    if (hot > 0.6) {
      g.fillStyle(0xffc24a, 0.8);
      g.fillEllipse(x, y, 4 + hot * 4, len);
      g.fillStyle(0xfff0b0, 0.75 + 0.25 * Math.sin(t * 4 + seed));
      g.fillEllipse(x, y, 1.8, len * 0.6);
    } else if (hot > 0.28) {
      g.fillStyle(0xff9028, 0.85);
      g.fillEllipse(x, y, 6, len);
    } else {
      g.fillStyle(0xb02808, 0.45);
      g.fillEllipse(x, y, 11, len * 1.3);
    }
  }

  // Cooled crust plates riding the flow.
  for (let k = Math.floor((lo + flow) / 84); k <= Math.ceil((hi + flow) / 84); k++) {
    const seed = k * 2 + sd + 3400;
    const wy = k * 84 - flow + hash(seed) * 40;
    const y = s.sy(wy);
    if (y < -40 || y > H + 40) continue;
    const e = edgeF(wy);
    const r = 7 + hash(seed + 1) * 9;
    const x = bx(wy) + side * (16 + hash(seed + 2) * Math.max(4, e - 18));
    const pts = blob(x, y, r * 1.35, r, seed, 7, 0.3, t * 0.12 * (hash(seed + 3) - 0.5) + seed);
    g.fillStyle(0xffe58a, 0.9);
    g.fillPoints(scaled(pts, x, y, 1.2), true);
    g.fillStyle(0x2a1611, 1);
    g.fillPoints(pts, true);
    g.fillStyle(0x47291f, 1);
    g.fillPoints(scaled(pts, x, y, 0.58, -r * 0.18, -r * 0.2), true);
    if (r > 11) {
      g.lineStyle(1.5, 0xff8a2a, 0.9);
      g.lineBetween(x - r * 0.7, y + r * 0.15, x + r * 0.1, y - r * 0.05);
      g.lineBetween(x + r * 0.1, y - r * 0.05, x + r * 0.5, y - r * 0.45);
    }
  }

  // Bubbles popping on the surface; each cycle picks a new spot.
  for (let k = Math.floor(lo / 64); k <= Math.ceil(hi / 64); k++) {
    const seed = k * 2 + sd + 3800;
    const c = t * 0.5 + hash(seed);
    const cyc = Math.floor(c);
    const wy = k * 64 + hash(seed + cyc * 3.7) * 64;
    const y = s.sy(wy);
    if (y < -20 || y > H + 20) continue;
    const e = edgeF(wy);
    const x = bx(wy) + side * (12 + hash(seed + cyc * 5.3 + 1) * Math.max(4, e - 14));
    bubble(g, x, y, c - cyc, 5 + hash(seed + 2) * 4, seed);
  }

  // Heat glow spilling onto the rock, then the black crust lip with a white-hot seam.
  const pulse = 0.8 + 0.2 * Math.sin(t * 1.6 + sd * 2);
  const pts = [];
  for (let y = -30; y <= H + 30; y += 15) pts.push({ x: bx(s.carY + (CAR_Y - y)), y });
  for (const [w, a] of [[30, 0.09], [14, 0.14]]) {
    g.fillStyle(0xff4a10, a * pulse);
    for (let i = 0; i < pts.length - 1; i++) {
      const p0 = pts[i];
      const p1 = pts[i + 1];
      g.fillPoints([p0, p1, { x: p1.x - side * w, y: p1.y }, { x: p0.x - side * w, y: p0.y }], true);
    }
  }
  stroke(g, shifted(pts, side * 7, 0), 3, 0xffe68a, 0.85);
  stroke(g, shifted(pts, side * 1.5, 0), 6, 0x170c09, 1);
  for (let k = Math.floor(lo / 26); k <= Math.ceil(hi / 26); k++) {
    const seed = k * 2 + sd + 4200;
    const wy = k * 26 + hash(seed) * 10;
    const y = s.sy(wy);
    if (y < -20 || y > H + 20) continue;
    const big = hash(seed + 4) > 0.7;
    const x = bx(wy) + side * (big ? 3 : 1 + hash(seed + 1) * 3);
    const r = big ? 7 + hash(seed + 2) * 4 : 3.5 + hash(seed + 2) * 4;
    const pts = blob(x, y, r, r * 1.35, seed, 6, 0.3, hash(seed + 5));
    g.fillStyle(0x140a08, 1);
    g.fillPoints(pts, true);
    g.fillStyle(0x3c2620, 1);
    g.fillPoints(scaled(pts, x, y, 0.5, -r * 0.25, -r * 0.3), true);
    if (big || hash(seed + 3) > 0.6) {
      g.lineStyle(1.3, 0xff9a3a, 0.85);
      g.lineBetween(x + side * r * 0.75, y - r * 0.5, x + side * r * 0.1, y + r * 0.2);
    }
  }
}

/* ---------------- scenery ---------------- */

// Spatter cone spitting blobs of lava in short arcs.
function drawCone(s, x, y, seed, t) {
  const g = s.g;
  const R = 30 + hash(seed + 5) * 7;
  g.fillStyle(0x000000, 0.22);
  g.fillCircle(x + 8, y + 10, R);
  island(g, x, y, R * 1.08, R * 0.92, seed);
  for (const [k, c] of [[0.86, 0x2e1c16], [0.66, 0x3b241c], [0.47, 0x4a2e23]]) {
    g.fillStyle(c, 1);
    g.fillCircle(x - (1 - k) * 4, y - (1 - k) * 12, R * k);
  }
  const cx = x - 2;
  const cy = y - 8;
  const cr = R * 0.28;
  const p = flick(t, seed, 7);
  for (let j = 0; j < 3; j++) {
    const a = 0.6 + j * 0.9 + hash(seed + j * 3) * 0.6;
    const ex = x + Math.cos(a) * R * 0.86;
    const ey = y + Math.sin(a) * R * 0.8;
    const mx = (cx + ex) / 2 + Math.sin(a) * 3;
    const my = (cy + ey) / 2;
    stroke(g, [{ x: cx, y: cy }, { x: mx, y: my }, { x: ex, y: ey }], 4, 0xe8400c, 1);
    stroke(g, [{ x: cx, y: cy }, { x: mx, y: my }, { x: ex, y: ey }], 1.5, 0xffc048, 0.6 + 0.4 * p);
  }
  g.fillStyle(0x140a07, 1);
  g.fillCircle(cx, cy, cr + 4);
  g.fillStyle(0x5a3a2e, 1);
  g.fillCircle(cx - 2, cy - 2, cr + 1.5);
  g.fillStyle(0x140a07, 1);
  g.fillCircle(cx, cy, cr + 1);
  g.fillStyle(0xff5a1f, 1);
  g.fillCircle(cx, cy, cr);
  g.fillStyle(0xffc040, 1);
  g.fillCircle(cx, cy, cr * 0.68 * p);
  g.fillStyle(0xfff2b0, 1);
  g.fillCircle(cx - 1, cy - 1, cr * 0.3 * p);
  glow(g, cx, cy, cr * 3.4, 0xff6a1f, 0.3 * p);
  for (let i = 0; i < 4; i++) {
    const c = t * 0.75 + i / 4 + hash(seed + i);
    const ph = c % 1;
    const n = Math.floor(c);
    const a = hash(seed + i * 5 + n * 1.7) * TAU;
    const dist = (R * 0.7 + hash(seed + i * 7 + n) * R * 0.7) * ph;
    const hgt = Math.sin(ph * Math.PI) * (30 + hash(seed + i + n * 2.1) * 22);
    const px = cx + Math.cos(a) * dist;
    const py = cy + Math.sin(a) * dist * 0.75;
    g.fillStyle(0x000000, 0.2);
    g.fillEllipse(px + 3, py + 3, 6, 3);
    g.fillStyle(0xff6a1f, 0.35);
    g.fillCircle(px, py - hgt, 6);
    g.fillStyle(ph < 0.45 ? 0xfff0a0 : ph < 0.8 ? 0xffb040 : 0xff5a1f, 1);
    g.fillCircle(px, py - hgt, 3.3);
  }
  smoke(g, cx, cy - 10, t, seed, 2, 0.8);
}

// Cluster of glossy obsidian spires rising out of the lava.
function drawSpires(s, x, y, seed, t) {
  const g = s.g;
  island(g, x, y + 10, 36, 22, seed);
  const n = 4 + Math.floor(hash(seed + 3) * 2);
  const list = [];
  for (let i = 0; i < n; i++) {
    list.push({
      dx: (hash(seed + i * 3) - 0.5) * 46,
      dy: (hash(seed + i * 3 + 1) - 0.5) * 20,
      h: 26 + hash(seed + i * 3 + 2) * 42,
      w: 7 + hash(seed + i * 7) * 5,
      lean: (hash(seed + i * 11) - 0.5) * 0.5,
    });
  }
  list.sort((a, b) => a.dy - b.dy);
  for (const c of list) {
    const bx = x + c.dx;
    const by = y + 10 + c.dy;
    g.fillStyle(0x000000, 0.24);
    g.fillTriangle(bx - c.w, by, bx + c.w, by + 2, bx + c.h * 0.6, by + c.h * 0.25);
  }
  const p = 0.7 + 0.3 * Math.sin(t * 2 + seed);
  for (const c of list) {
    const bx = x + c.dx;
    const by = y + 10 + c.dy;
    const tx = bx + c.lean * c.h;
    const ty = by - c.h;
    const mid = { x: bx + c.w * 0.1, y: by + c.w * 0.4 };
    g.fillStyle(0x0b0812, 1);
    g.fillTriangle(bx - c.w, by, mid.x, mid.y, tx, ty);
    g.fillStyle(0x2c2642, 1);
    g.fillTriangle(mid.x, mid.y, bx + c.w, by, tx, ty);
    g.fillStyle(0xff6a2a, 0.5 * p);
    g.fillTriangle(bx - c.w, by, mid.x, mid.y, bx - c.w * 0.4 + (tx - bx) * 0.3, by - c.h * 0.3);
    g.fillStyle(0xff9a4a, 0.35 * p);
    g.fillTriangle(mid.x, mid.y, bx + c.w, by, bx + c.w * 0.4 + (tx - bx) * 0.2, by - c.h * 0.2);
    g.lineStyle(1.6, 0xc8c0f0, 0.75);
    g.lineBetween(bx + c.w * 0.45 + (tx - bx) * 0.2, by - c.h * 0.2, tx + (bx + c.w * 0.5 - tx) * 0.12, ty + c.h * 0.12);
    g.fillStyle(0xffffff, 0.85);
    g.fillCircle(tx, ty + 3, 1.3);
  }
}

// Lava river pouring off a basalt ledge into a seething pool.
function drawLavaFall(s, x, y, seed, t, side) {
  const g = s.g;
  const L = 150;
  const lx0 = Math.min(x + side * 20, x + side * (20 + L));
  g.fillStyle(0x000000, 0.22);
  g.fillRect(lx0 + 6, y - 20, L, 58);
  g.fillStyle(ROCK[0], 1);
  g.fillRect(lx0, y - 30, L, 60);
  for (let i = 0; i < 8; i++) {
    const px = x + side * (40 + i * 18);
    const r1 = 7 + hash(seed + i + 30) * 4;
    const r2 = 7 + hash(seed + i + 40) * 4;
    g.fillStyle(ROCK[1], 1);
    g.fillCircle(px, y - 27, r1);
    g.fillCircle(px + side * 7, y + 27, r2);
    g.fillStyle(ROCK[2], 1);
    g.fillCircle(px - r1 * 0.3, y - 27 - r1 * 0.3, r1 * 0.5);
    g.fillCircle(px + side * 7 - r2 * 0.3, y + 27 - r2 * 0.3, r2 * 0.5);
  }
  const rx = 50;
  const ry = 44;
  g.fillStyle(0x000000, 0.22);
  g.fillEllipse(x + 7, y + 10, rx * 2 + 14, ry * 2 + 14);
  g.fillStyle(ROCK[0], 1);
  g.fillEllipse(x, y, rx * 2 + 14, ry * 2 + 14);
  for (let i = 0; i < 12; i++) {
    const a = (i / 12) * TAU;
    const r = 7 + hash(seed + i) * 5;
    g.fillStyle(ROCK[1], 1);
    g.fillCircle(x + Math.cos(a) * (rx + 4), y + Math.sin(a) * (ry + 4), r);
    g.fillStyle(ROCK[2], 1);
    g.fillCircle(x + Math.cos(a) * (rx + 4) - r * 0.3, y + Math.sin(a) * (ry + 4) - r * 0.3, r * 0.45);
  }
  const p = 0.85 + 0.15 * Math.sin(t * 2 + seed);
  g.fillStyle(0xd0360c, 1);
  g.fillEllipse(x, y, rx * 2, ry * 2);
  g.fillStyle(0xff6a1f, 1);
  g.fillEllipse(x + side * 4, y + 2, rx * 1.6, ry * 1.5);
  g.fillStyle(0xffb040, 1);
  g.fillEllipse(x + side * 16, y, rx * 0.9 * p, ry * 0.85 * p);
  const ix = x + side * 24;
  for (let i = 0; i < 3; i++) {
    const ph = (t * 0.45 + i / 3) % 1;
    g.lineStyle(2.5, 0xffe08a, 0.7 * (1 - ph));
    g.strokeEllipse(ix - side * ph * 14, y, 16 + ph * 66, 14 + ph * 56);
  }
  for (let i = 0; i < 3; i++) {
    const c = t * 0.6 + i / 3 + hash(seed + i);
    const n = Math.floor(c);
    const a = hash(seed + i * 9 + n) * TAU;
    const d = 12 + hash(seed + i * 4 + n) * 26;
    bubble(g, x + Math.cos(a) * d * 1.1 - side * 8, y + Math.sin(a) * d * 0.8, c - n, 5, seed + i);
  }
  const x0 = Math.min(ix, ix + side * L);
  g.fillStyle(0xe8480e, 1);
  g.fillRect(x0, y - 18, L, 36);
  g.fillStyle(0xffa030, 1);
  g.fillRect(x0, y - 11, L, 22);
  g.fillStyle(0xffe08a, 1);
  g.fillRect(x0, y - 4, L, 8);
  g.lineStyle(2, 0xfff4c0, 0.9);
  for (let i = 0; i < 10; i++) {
    const ph = (t * 0.8 + i / 10) % 1;
    const lx = ix + side * (L - ph * (L - 10));
    const ly = y - 14 + hash(seed + i) * 28;
    g.lineBetween(lx, ly, lx + side * 14, ly);
  }
  for (let i = 0; i < 3; i++) {
    const ph = (t * 0.25 + i / 3 + hash(seed + 50)) % 1;
    const px = ix + side * (L - ph * (L - 10));
    const py = y + (hash(seed + i * 5) - 0.5) * 18;
    g.fillStyle(0x3a1c12, 1);
    g.fillEllipse(px, py, 9, 6);
  }
  for (let i = 0; i < 5; i++) {
    const a = i * 1.26 + t * 2;
    g.fillStyle(0xfff0a0, 0.95);
    g.fillCircle(ix + Math.cos(a) * 8, y + Math.sin(a) * 12, 5 + Math.sin(t * 6 + i) * 2);
  }
  glow(g, x + side * 10, y, rx * 1.6, 0xff6a1f, 0.22 * p);
  smoke(g, ix, y - 10, t, seed, 3, 1.1);
}

// Molten pool in a ring of rocks, bubbling away.
function drawLavaPool(s, x, y, seed, t) {
  const g = s.g;
  const rx = 32 + hash(seed + 5) * 8;
  const ry = rx * 0.74;
  const rim = blob(x, y, rx, ry, seed, 12, 0.08);
  g.fillStyle(0x000000, 0.22);
  g.fillPoints(shifted(rim, 7, 9), true);
  g.fillStyle(ROCK[0], 1);
  g.fillPoints(rim, true);
  for (let i = 0; i < 11; i++) {
    const a = (i / 11) * TAU + hash(seed) * 2;
    const r = 4.5 + hash(seed + i * 2) * 4;
    const px = x + Math.cos(a) * rx * 0.93;
    const py = y + Math.sin(a) * ry * 0.93;
    g.fillStyle(ROCK[2], 1);
    g.fillCircle(px, py, r);
    g.fillStyle(ROCK[3], 1);
    g.fillCircle(px - r * 0.3, py - r * 0.3, r * 0.45);
  }
  const p = 0.85 + 0.15 * Math.sin(t * 2.2 + seed);
  g.fillStyle(0xc8300a, 1);
  g.fillPoints(scaled(rim, x, y, 0.76), true);
  g.fillStyle(0xff6a1f, 1);
  g.fillPoints(scaled(rim, x, y, 0.6, -1, -1), true);
  g.fillStyle(0xffc040, 0.95);
  g.fillEllipse(x - 3, y - 2, rx * 0.62 * p, ry * 0.5 * p);
  g.lineStyle(1.5, 0xfff0b0, 0.7);
  for (let i = 0; i < 2; i++) arcLine(g, x, y, rx * (0.3 + i * 0.16), ry * (0.3 + i * 0.16), t * 0.6 + i * 2.5, t * 0.6 + i * 2.5 + 1.6, 5);
  for (let i = 0; i < 3; i++) {
    const c = t * 0.7 + i / 3 + hash(seed + i);
    const n = Math.floor(c);
    const a = hash(seed + i * 9 + n) * TAU;
    const d = hash(seed + i * 4 + n) * rx * 0.4;
    bubble(g, x + Math.cos(a) * d, y + Math.sin(a) * d * 0.7, c - n, 4 + hash(seed + i) * 2, seed + i);
  }
  glow(g, x, y - 4, rx * 1.35, 0xff6a1f, 0.2 * p);
  smoke(g, x + 4, y - 8, t, seed, 2, 0.7, 0x4a3a34, 0.3);
}

// Fire geyser: a rock vent that roars into a column of flame every few seconds.
function drawGeyser(s, x, y, seed, t) {
  const g = s.g;
  g.fillStyle(0x000000, 0.2);
  g.fillEllipse(x + 6, y + 8, 50, 38);
  island(g, x, y, 26, 20, seed, 0.85);
  for (let i = 0; i < 9; i++) {
    const a = (i / 9) * TAU;
    const r = 5 + hash(seed + i) * 2.5;
    g.fillStyle(i % 2 ? ROCK[2] : ROCK[1], 1);
    g.fillCircle(x + Math.cos(a) * 13, y + Math.sin(a) * 10, r);
    g.fillStyle(0xd8b050, 0.55);
    g.fillCircle(x + Math.cos(a) * 13 - 1, y + Math.sin(a) * 10 - 1.5, r * 0.4);
  }
  g.fillStyle(0x0e0806, 1);
  g.fillEllipse(x, y, 17, 13);
  const cyc = (t / 3.4 + hash(seed)) % 1;
  const on = cyc > 0.6 ? Math.sin(((cyc - 0.6) / 0.4) * Math.PI) : 0;
  g.fillStyle(0xff5a1f, 0.55 + on * 0.45);
  g.fillEllipse(x, y, 10, 7);
  g.fillStyle(0xffd060, 0.3 + on * 0.7);
  g.fillEllipse(x, y, 5, 3.5);
  if (on > 0.02) {
    glow(g, x, y - 26 * on, 34 + 40 * on, 0xff6a1f, 0.4 * on);
    const top = 78 * on;
    for (let j = 0; j < 8; j++) {
      const f = j / 7;
      const fx = x + Math.sin(t * 15 + j * 1.7) * 3 * f;
      const fy = y - f * top;
      const r = (12 - f * 7) * (0.6 + 0.4 * on) + Math.sin(t * 21 + j) * 1.2;
      g.fillStyle(f > 0.65 ? 0xc8300a : 0xff5a1f, 0.9);
      g.fillCircle(fx, fy, r + 3.5);
      g.fillStyle(f > 0.45 ? 0xffa030 : 0xffd060, 1);
      g.fillCircle(fx, fy, r);
    }
    g.fillStyle(0xfff4c0, 1);
    g.fillEllipse(x, y - 10 * on, 7, 22 * on);
    for (let j = 0; j < 6; j++) {
      const ph = (t * 1.5 + j / 6) % 1;
      const a = hash(seed + j * 3) * TAU;
      g.fillStyle(0xffe080, (1 - ph) * on);
      g.fillCircle(x + Math.cos(a) * ph * 26, y - top * 0.7 - ph * 34 + Math.sin(a) * ph * 8, 1.8);
    }
  } else {
    smoke(g, x, y - 4, t, seed, 2, 0.6, 0x5a4e48, 0.35);
  }
}

// Scorched ribcage and a horned skull on a cinder islet, embers glowing in the sockets.
function drawBones(s, x, y, seed, t) {
  const g = s.g;
  g.fillStyle(0x000000, 0.2);
  g.fillEllipse(x + 6, y + 12, 76, 46);
  island(g, x, y + 4, 36, 23, seed, 0.75);
  const bone = 0xe2d6bc;
  const shade = 0xa8987c;
  const ribs = (dx, dy, c, w) => {
    g.lineStyle(w, c, 1);
    g.lineBetween(x - 24 + dx, y + 3 + dy, x + 8 + dx, y - 1 + dy);
    for (let i = 0; i < 5; i++) {
      const bx = x - 20 + i * 6.5 + dx;
      const by = y + 2.5 - i * 0.5 + dy;
      const l = 1 - Math.abs(i - 2) * 0.12;
      stroke(g, [{ x: bx, y: by }, { x: bx + 4, y: by - 9 * l }, { x: bx + 9, y: by - 13 * l }], w * 0.75, c, 1);
      stroke(g, [{ x: bx, y: by }, { x: bx + 4, y: by + 9 * l }, { x: bx + 9, y: by + 12 * l }], w * 0.75, c, 1);
    }
  };
  ribs(2, 3, 0x000000, 3.8);
  ribs(0, 0, shade, 3.8);
  ribs(-0.6, -0.6, bone, 2.4);
  g.fillStyle(0x1a0e0a, 1);
  for (let i = 0; i < 5; i++) {
    g.fillCircle(x - 11 + i * 6.5, y - 11 + i * 0.1, 1.6);
    g.fillCircle(x - 11 + i * 6.5, y + 14, 1.6);
  }
  const kx = x + 18;
  const ky = y - 2;
  g.fillStyle(0x000000, 0.25);
  g.fillCircle(kx + 3, ky + 4, 9);
  g.lineStyle(3, shade, 1);
  g.lineBetween(kx - 4, ky - 5, kx - 9, ky - 13);
  g.lineBetween(kx - 4, ky + 5, kx - 9, ky + 13);
  g.fillStyle(bone, 1);
  g.fillCircle(kx, ky, 8);
  g.fillEllipse(kx + 8, ky, 12, 9);
  g.fillStyle(0xfff6e0, 0.6);
  g.fillCircle(kx - 2, ky - 3, 3);
  const p = flick(t, seed, 5);
  for (const v of [-1, 1]) {
    g.fillStyle(0x1a0e0a, 1);
    g.fillCircle(kx + 1, ky + v * 3.5, 2.6);
    g.fillStyle(0xff7a20, p);
    g.fillCircle(kx + 1, ky + v * 3.5, 1.2);
  }
  g.fillStyle(0x3a2a20, 1);
  g.fillCircle(kx + 12, ky - 1.5, 0.9);
  g.fillCircle(kx + 12, ky + 1.5, 0.9);
  g.lineStyle(3, 0x000000, 0.25);
  g.lineBetween(x - 22, y + 20, x - 4, y + 26);
  g.lineStyle(3, bone, 1);
  g.lineBetween(x - 24, y + 17, x - 6, y + 23);
  g.fillStyle(bone, 1);
  for (const [bxx, byy] of [[x - 24, y + 17], [x - 6, y + 23]]) {
    g.fillCircle(bxx, byy - 1.5, 2.2);
    g.fillCircle(bxx, byy + 1.5, 2.2);
  }
  g.fillStyle(0x2a1a14, 0.7);
  g.fillCircle(x - 6, y + 23, 2);
  for (let i = 0; i < 3; i++) {
    const tw = 0.5 + 0.5 * Math.sin(t * 3 + seed + i * 2);
    g.fillStyle(0xffa040, 0.4 + 0.6 * tw);
    g.fillCircle(x + (hash(seed + i * 3) - 0.5) * 50, y + 6 + (hash(seed + i * 3 + 1) - 0.5) * 26, 1.5);
  }
}

// Lava-proof stone pillars, or the stub of a collapsed iron chain bridge.
function drawPillars(s, x, y, seed, t, side) {
  const g = s.g;
  const rune = 0.55 + 0.45 * Math.sin(t * 2.4 + seed);
  if (hash(seed + 71) > 0.5) {
    const px = x - side * 22;
    const ends = [y - 24, y + 24];
    for (const py of ends) {
      g.fillStyle(0xffd060, 0.7);
      g.fillRoundedRect(px - 15, py - 15, 30, 30, 6);
    }
    const bx0 = Math.min(px, px + side * 90);
    g.fillStyle(0x000000, 0.2);
    g.fillRect(bx0 + 6, y - 16, 90, 40);
    for (let i = 0; i < 5; i++) {
      const lx = px + side * (16 + i * 11);
      if (i === 3 && hash(seed + 5) > 0.5) continue;
      const len = 46 - (i === 4 ? 14 : 0);
      g.fillStyle(i % 2 ? 0x3a2418 : 0x4a2e1e, 1);
      g.fillRect(lx - 4, y - len / 2 + (i === 4 ? 6 : 0), 8, len);
      g.fillStyle(0x1a0c08, 1);
      g.fillRect(lx - 4, y - len / 2 + (i === 4 ? 6 : 0), 8, 2);
      g.fillStyle(0xff6a1f, 0.8);
      g.fillRect(lx - 4 + (side > 0 ? 6 : 0), y - len / 2 + (i === 4 ? 6 : 0) + 4, 2, len - 8);
    }
    for (const py of ends) {
      for (let i = 0; i < 11; i++) {
        const f = i / 10;
        const cx = px + side * (12 + f * 92);
        const cy = py + (py < y ? 1 : -1) * Math.sin(f * Math.PI) * 6 + (f > 0.75 ? (f - 0.75) * 14 : 0);
        if (i % 2) {
          g.lineStyle(2.5, 0x2a2a30, 1);
          g.lineBetween(cx - 3, cy, cx + 3, cy);
        } else {
          g.lineStyle(2.2, 0x3e3e46, 1);
          g.strokeEllipse(cx, cy, 8, 5);
          g.lineStyle(1, 0xff8a3a, 0.6);
          g.lineBetween(cx - 2, cy + 2, cx + 2, cy + 2);
        }
      }
    }
    for (const py of ends) {
      g.fillStyle(0x000000, 0.25);
      g.fillRect(px - 11 + 6, py - 11 + 8, 22, 22);
      g.fillStyle(0x4a4448, 1);
      g.fillRect(px - 12, py - 12, 24, 24);
      g.fillStyle(0x6e666a, 1);
      g.fillRect(px - 9, py - 10, 18, 18);
      g.fillStyle(0x8a8286, 1);
      g.fillRect(px - 9, py - 10, 18, 3);
      g.fillStyle(0xff6a1f, rune);
      g.fillRect(px - 1, py - 6, 2, 10);
      g.fillRect(px - 5, py - 2, 10, 2);
    }
    return;
  }
  const cols = [];
  for (let i = 0; i < 3; i++) {
    cols.push({ dx: (i - 1) * 22 + (hash(seed + i) - 0.5) * 8, dy: (hash(seed + i * 3) - 0.5) * 26, h: 34 + hash(seed + i * 5) * 34, broken: i === 2 });
  }
  cols.sort((a, b) => a.dy - b.dy);
  island(g, x, y + 8, 40, 24, seed, 0.9);
  for (const c of cols) {
    const cx = x + c.dx;
    const cy = y + 10 + c.dy;
    g.fillStyle(0x000000, 0.24);
    g.fillPoints([{ x: cx - 9, y: cy }, { x: cx + 9, y: cy }, { x: cx + 9 + c.h * 0.5, y: cy + c.h * 0.2 }, { x: cx - 9 + c.h * 0.5, y: cy + c.h * 0.2 }], true);
  }
  for (const c of cols) {
    const cx = x + c.dx;
    const cy = y + 10 + c.dy;
    const h = c.broken ? c.h * 0.5 : c.h;
    g.fillStyle(0x4a4246, 1);
    g.fillRect(cx - 9, cy - h, 18, h);
    g.fillStyle(0x6a6064, 1);
    g.fillRect(cx - 9, cy - h, 6, h);
    g.fillStyle(0x2e282a, 1);
    g.fillRect(cx + 5, cy - h, 4, h);
    g.fillStyle(0xff6a1f, 0.55);
    g.fillRect(cx - 9, cy - 6, 18, 6);
    g.fillStyle(0x4a4246, 1);
    g.fillEllipse(cx, cy, 18, 7);
    g.fillStyle(0xff6a1f, rune);
    g.fillRect(cx - 1, cy - h * 0.6, 2, 9);
    g.fillRect(cx - 4, cy - h * 0.6 + 3, 8, 2);
    if (c.broken) {
      g.fillStyle(0x8a8084, 1);
      g.fillTriangle(cx - 9, cy - h, cx + 9, cy - h, cx - 2, cy - h - 7);
      g.fillStyle(0x6a6064, 1);
      g.fillTriangle(cx + 9, cy - h, cx + 3, cy - h - 4, cx - 2, cy - h - 7);
    } else {
      g.fillStyle(0x8a8084, 1);
      g.fillEllipse(cx, cy - h, 18, 7);
      g.fillStyle(0xa8a0a4, 1);
      g.fillEllipse(cx - 2, cy - h - 1, 9, 3);
    }
  }
}

// Ancient fire temple: stepped black-stone altar with four braziers and a glowing rune ring.
function drawFireTemple(s, x, y, seed, t) {
  const g = s.g;
  g.fillStyle(0x000000, 0.24);
  g.fillRect(x - 38, y - 36, 92, 92);
  g.fillStyle(0xffd060, 0.6);
  g.fillRect(x - 50, y - 50, 100, 100);
  const tiers = [[96, 0x2a1c1a], [76, 0x3a2622], [56, 0x4c302a], [36, 0x5e3c32]];
  for (const [sz, c] of tiers) {
    g.fillStyle(c, 1);
    g.fillRect(x - sz / 2, y - sz / 2, sz, sz);
    g.fillStyle(0x000000, 0.22);
    g.fillRect(x - sz / 2, y + sz / 2 - 4, sz, 4);
    g.fillRect(x + sz / 2 - 4, y - sz / 2, 4, sz);
    g.fillStyle(0xffffff, 0.06);
    g.fillRect(x - sz / 2, y - sz / 2, sz, 3);
  }
  const p = 0.55 + 0.45 * Math.sin(t * 2 + seed);
  g.lineStyle(2, 0xff6a1f, 0.5 + 0.5 * p);
  g.strokeRect(x - 33, y - 33, 66, 66);
  g.lineStyle(1, 0xffd060, 0.4 + 0.5 * p);
  g.strokeRect(x - 33, y - 33, 66, 66);
  g.fillStyle(0x6e4a3e, 1);
  g.fillRect(x - 8, y + 16, 16, 32);
  g.fillStyle(0x000000, 0.22);
  for (let i = 0; i < 6; i++) g.fillRect(x - 8, y + 18 + i * 5, 16, 1.5);
  g.fillStyle(0x1a0e0a, 1);
  g.fillCircle(x, y, 12);
  g.lineStyle(2, 0xff7a20, 0.5 + 0.5 * p);
  g.strokeCircle(x, y, 15);
  for (let i = 0; i < 6; i++) {
    const a = (i / 6) * TAU + t * 0.3;
    g.fillStyle(0xffb040, 0.4 + 0.5 * p);
    g.fillRect(x + Math.cos(a) * 15 - 1.5, y + Math.sin(a) * 15 - 1.5, 3, 3);
  }
  for (const [bx, by] of [[-38, -38], [38, -38], [-38, 38], [38, 38]]) {
    const cx = x + bx;
    const cy = y + by;
    g.fillStyle(0x000000, 0.25);
    g.fillCircle(cx + 3, cy + 4, 9);
    g.fillStyle(0x3a3a40, 1);
    g.fillCircle(cx, cy, 9);
    g.fillStyle(0x5e5e66, 1);
    g.fillCircle(cx - 1, cy - 1, 7);
    g.fillStyle(0x1a0e0a, 1);
    g.fillCircle(cx, cy, 5.5);
    fire(g, cx, cy - 1, 5, t, seed + bx + by * 0.5);
  }
  fire(g, x, y - 1, 8, t, seed);
}

// Giant dragon skull half-sunk in the caldera, snout toward the road, embers smouldering in the eyes.
function drawDragonSkull(s, x, y, seed, t, side) {
  const g = s.g;
  const d = -side;
  const k = 0.82;
  const P = (u, v) => ({ x: x + d * u * k, y: y + v * k });
  const poly = (list) => list.map(([u, v]) => P(u, v));
  const bone = 0xe2d4b6;
  const mid = 0xc4b494;
  const dark = 0x8a7a60;
  const outline = [[-36, -16], [-28, -27], [-8, -30], [8, -22], [26, -15], [46, -12], [58, -7], [61, 0], [58, 7], [46, 12], [26, 15], [8, 22], [-8, 30], [-28, 27], [-36, 16], [-40, 0]];
  g.fillStyle(0xffd060, 0.55);
  g.fillPoints(scaled(poly(outline), x, y, 1.14), true);
  g.fillStyle(0x000000, 0.24);
  g.fillPoints(shifted(poly(outline), 8, 10), true);
  // Swept-back horns.
  for (const v of [-1, 1]) {
    const pts = [];
    const back = [];
    for (let i = 0; i <= 6; i++) {
      const f = i / 6;
      const u = -26 - f * 50;
      const vv = v * (22 + f * 18 + Math.sin(f * 2.6) * 10);
      const w = 7 * (1 - f) + 1;
      pts.push(P(u, vv - w));
      back.push(P(u, vv + w));
    }
    const horn = [...pts, ...back.reverse()];
    g.fillStyle(0x000000, 0.22);
    g.fillPoints(shifted(horn, 7, 9), true);
    g.fillStyle(mid, 1);
    g.fillPoints(horn, true);
    g.lineStyle(1.5, dark, 1);
    for (let i = 1; i < 5; i++) {
      const a = pts[i];
      const b = back[back.length - 1 - i];
      g.lineBetween(a.x, a.y, b.x, b.y);
    }
  }
  g.fillStyle(mid, 1);
  g.fillPoints(poly(outline), true);
  g.fillStyle(bone, 1);
  g.fillPoints(poly([[-32, -12], [-26, -22], [-8, -25], [8, -16], [44, -8], [54, -3], [54, 2], [8, 8], [-10, 10], [-30, 6]]), true);
  g.fillStyle(0xfff6e0, 0.55);
  g.fillPoints(poly([[-24, -16], [-8, -20], [6, -12], [-12, -8]]), true);
  // Teeth along the jaw line.
  for (const v of [-1, 1]) {
    for (let i = 0; i < 5; i++) {
      const u = 18 + i * 8;
      const vv = v * (14 - i * 1.3);
      const a = P(u - 2.5, vv);
      const b = P(u + 2.5, vv);
      const c = P(u, vv + v * 6);
      g.fillStyle(0xf6ecd4, 1);
      g.fillTriangle(a.x, a.y, b.x, b.y, c.x, c.y);
    }
  }
  const p = flick(t, seed, 4);
  for (const v of [-1, 1]) {
    const e = P(-2, v * 15);
    g.fillStyle(dark, 1);
    g.fillPoints(poly([[-12, v * 9], [-4, v * 8], [8, v * 13], [4, v * 21], [-8, v * 22], [-14, v * 16]]), true);
    g.fillStyle(0x140a06, 1);
    g.fillPoints(poly([[-10, v * 11], [-4, v * 10], [5, v * 14], [2, v * 19], [-7, v * 20], [-11, v * 16]]), true);
    glow(g, e.x, e.y, 14, 0xff5a1f, 0.5 * p);
    g.fillStyle(0xff7a20, 1);
    g.fillCircle(e.x, e.y, 3.2 * p);
    g.fillStyle(0xfff0a0, 1);
    g.fillCircle(e.x, e.y, 1.4);
    const n = P(52, v * 4);
    g.fillStyle(0x2a1a12, 1);
    g.fillEllipse(n.x, n.y, 5, 3);
  }
  g.lineStyle(1.5, dark, 0.9);
  const c0 = P(-30, -4);
  const c1 = P(-18, 2);
  const c2 = P(-22, 9);
  g.lineBetween(c0.x, c0.y, c1.x, c1.y);
  g.lineBetween(c1.x, c1.y, c2.x, c2.y);
  g.fillStyle(0x2a1a14, 0.35);
  g.fillCircle(P(30, 8).x, P(30, 8).y, 6);
  smoke(g, P(-2, -15).x, P(-2, -15).y, t, seed, 2, 0.5, 0x4a3a34, 0.35);
}

// Lava fountain: a crater hurling a glowing plume and a shower of molten droplets.
function drawLavaFountain(s, x, y, seed, t) {
  const g = s.g;
  const R = 42;
  const rim = blob(x, y, R * 1.1, R * 0.88, seed, 12, 0.08);
  g.fillStyle(0x000000, 0.24);
  g.fillPoints(shifted(rim, 8, 10), true);
  g.fillStyle(ROCK[0], 1);
  g.fillPoints(rim, true);
  for (let i = 0; i < 13; i++) {
    const a = (i / 13) * TAU;
    const r = 6 + hash(seed + i) * 5;
    const px = x + Math.cos(a) * R * 0.98;
    const py = y + Math.sin(a) * R * 0.8;
    g.fillStyle(ROCK[2], 1);
    g.fillCircle(px, py, r);
    g.fillStyle(ROCK[3], 1);
    g.fillCircle(px - r * 0.3, py - r * 0.3, r * 0.45);
  }
  const p = flick(t, seed, 5);
  g.fillStyle(0xc8300a, 1);
  g.fillEllipse(x, y, R * 1.66, R * 1.32);
  g.fillStyle(0xff6a1f, 1);
  g.fillEllipse(x, y, R * 1.3, R * 1.02);
  g.fillStyle(0xffc040, 1);
  g.fillEllipse(x, y, R * 0.72 * p, R * 0.56 * p);
  for (let i = 0; i < 3; i++) {
    const ph = (t * 0.7 + i / 3) % 1;
    g.lineStyle(2, 0xfff0a0, 0.7 * (1 - ph));
    g.strokeEllipse(x, y, 16 + ph * R * 1.3, 12 + ph * R * 1.0);
  }
  glow(g, x, y - 34, R * 2.3, 0xff6a1f, 0.3 * p);
  const top = 84 + Math.sin(t * 3 + seed) * 8;
  for (let j = 0; j < 9; j++) {
    const f = j / 8;
    const fx = x + Math.sin(t * 9 + j * 1.3) * 3 * f;
    const fy = y - f * top;
    const r = 14 - f * 6 + Math.sin(t * 17 + j) * 1.3;
    g.fillStyle(0xff5a1f, 0.85);
    g.fillCircle(fx, fy, r + 3.5);
    g.fillStyle(f > 0.6 ? 0xffb040 : 0xffd868, 1);
    g.fillCircle(fx, fy, r);
  }
  g.fillStyle(0xfff4c0, 1);
  g.fillEllipse(x, y - top * 0.35, 8, top * 0.6);
  for (let i = 0; i < 11; i++) {
    const c = t * 0.65 + i / 11;
    const ph = c % 1;
    const n = Math.floor(c);
    const a = (i / 11) * TAU + hash(seed + n * 3 + i) * 0.5;
    const dist = (R * 0.55 + hash(seed + i * 7 + n) * R * 0.5) * ph;
    const hgt = top * (1 - ph) * (1 - ph) + Math.sin(ph * Math.PI) * 24;
    const px = x + Math.cos(a) * dist;
    const py = y + Math.sin(a) * dist * 0.8;
    g.fillStyle(0x000000, 0.18);
    g.fillEllipse(px + 3, py + 3, 6, 3);
    g.fillStyle(0xff6a1f, 0.35);
    g.fillCircle(px, py - hgt, 6.5);
    g.fillStyle(ph < 0.5 ? 0xfff0a0 : ph < 0.8 ? 0xffb040 : 0xff5a1f, 1);
    g.fillCircle(px, py - hgt, 3.5);
  }
  smoke(g, x + 6, y - top - 6, t, seed, 3, 1.2, 0x3a302e, 0.45);
}

/* ---------------- flora / fillers ---------------- */

// Hexagonal basalt columns at different heights.
function drawBasaltColumns(s, x, y, seed) {
  const g = s.g;
  const r = 11;
  const grid = [[0, 0], [1, 0], [-1, 0], [0.5, 0.87], [-0.5, 0.87], [0.5, -0.87], [-0.5, -0.87]];
  const n = 5 + Math.floor(hash(seed + 3) * 3);
  g.fillStyle(0x000000, 0.22);
  g.fillCircle(x + 8, y + 10, 32);
  g.fillStyle(0xff7a1f, 0.45);
  g.fillCircle(x, y + 2, 38);
  g.fillStyle(0xffd060, 0.7);
  g.fillCircle(x, y + 2, 33);
  g.fillStyle(ROCK[0], 1);
  g.fillCircle(x, y + 2, 30);
  const cols = grid.slice(0, n).map(([gx, gy], i) => ({ cx: x + gx * r * 1.78, cy: y + gy * r * 1.78, h: 4 + hash(seed + i * 4) * 16 }));
  cols.sort((a, b) => a.cy - b.cy);
  const hex = (cx, cy, rr) => {
    const pts = [];
    for (let i = 0; i < 6; i++) {
      const a = -Math.PI / 2 + (i * Math.PI) / 3;
      pts.push({ x: cx + Math.cos(a) * rr, y: cy + Math.sin(a) * rr * 0.8 });
    }
    return pts;
  };
  for (const c of cols) {
    const top = hex(c.cx, c.cy - c.h, r);
    const base = hex(c.cx, c.cy, r);
    g.fillStyle(0x140b08, 1);
    g.fillPoints([top[3], top[2], base[2], base[3], base[4], top[4]], true);
    g.fillStyle(0x24150f, 1);
    g.fillPoints([top[1], top[2], base[2], base[1]], true);
    const shadeK = c.h / 20;
    g.fillStyle(shadeK > 0.6 ? 0x5a3e34 : shadeK > 0.3 ? 0x4a322a : 0x3a2620, 1);
    g.fillPoints(top, true);
    g.lineStyle(1.2, 0x6e4e42, 0.8);
    g.lineBetween(top[4].x, top[4].y, top[5].x, top[5].y);
    g.lineBetween(top[5].x, top[5].y, top[0].x, top[0].y);
  }
}

// Small cluster of obsidian shards fanning out, glinting.
function drawObsidian(s, x, y, seed, t) {
  const g = s.g;
  island(g, x, y, 22, 17, seed, 0.8);
  const n = 6;
  for (let i = 0; i < n; i++) {
    const a = (i / n) * TAU + hash(seed) * 2;
    const len = 18 + hash(seed + i * 3) * 12;
    const w = 5 + hash(seed + i * 5) * 2;
    const ca = Math.cos(a);
    const sa = Math.sin(a);
    const tip = { x: x + ca * len, y: y + sa * len };
    const l = { x: x + ca * len * 0.35 - sa * w, y: y + sa * len * 0.35 + ca * w };
    const r = { x: x + ca * len * 0.35 + sa * w, y: y + sa * len * 0.35 - ca * w };
    g.fillStyle(0x000000, 0.25);
    g.fillTriangle(x + 4, y + 5, l.x + 4, l.y + 5, tip.x + 4, tip.y + 5);
    g.fillStyle(0x0a0812, 1);
    g.fillTriangle(x, y, l.x, l.y, tip.x, tip.y);
    g.fillStyle(0x2e2846, 1);
    g.fillTriangle(x, y, r.x, r.y, tip.x, tip.y);
    g.fillStyle(0xff6a2a, 0.35);
    g.fillTriangle(x, y, r.x, r.y, (x + tip.x) / 2, (y + tip.y) / 2);
  }
  const tw = Math.max(0, Math.sin(t * 2.2 + seed * 5));
  g.fillStyle(0x1a1626, 1);
  g.fillCircle(x, y, 5);
  g.fillStyle(0xffffff, 0.5 + 0.5 * tw);
  g.fillRect(x - 3 - 3 * tw, y - 6, 6 + 6 * tw, 1.4);
  g.fillRect(x - 0.7, y - 9 - 3 * tw, 1.4, 6 + 6 * tw);
}

// Charred dead tree with ember-tipped branches.
function drawCharredTree(s, x, y, seed, t) {
  const g = s.g;
  x += s.push(x, y, 5);
  g.fillStyle(0x000000, 0.22);
  g.fillCircle(x + 8, y + 10, 26);
  g.fillStyle(0x1a100c, 1);
  g.fillCircle(x, y, 14);
  const tips = [];
  const n = 5 + Math.floor(hash(seed + 2) * 2);
  for (let i = 0; i < n; i++) {
    const a = (i / n) * TAU + hash(seed + i) * 0.7 + Math.sin(t * 0.9 + seed + i) * 0.03;
    const len = 26 + hash(seed + i * 3) * 16;
    const mx = x + Math.cos(a) * len * 0.55;
    const my = y + Math.sin(a) * len * 0.55;
    const ex = x + Math.cos(a + 0.25) * len;
    const ey = y + Math.sin(a + 0.25) * len;
    const fx = mx + Math.cos(a - 0.6) * len * 0.4;
    const fy = my + Math.sin(a - 0.6) * len * 0.4;
    g.lineStyle(3, 0x000000, 0.22);
    g.lineBetween(x + 6, y + 8, ex + 6, ey + 8);
    g.lineStyle(5, 0x1e130f, 1);
    g.lineBetween(x, y, mx, my);
    g.lineStyle(3.5, 0x241712, 1);
    g.lineBetween(mx, my, ex, ey);
    g.lineStyle(2.2, 0x241712, 1);
    g.lineBetween(mx, my, fx, fy);
    g.lineStyle(1.4, 0x4a3028, 0.9);
    g.lineBetween(x - 1, y - 1, mx - 1, my - 1);
    tips.push([ex, ey], [fx, fy]);
  }
  g.fillStyle(0x2e1e18, 1);
  g.fillCircle(x - 2, y - 2, 9);
  g.lineStyle(1.2, 0x140c0a, 1);
  g.strokeCircle(x - 1, y - 1, 5);
  g.strokeCircle(x - 1, y - 1, 2.5);
  tips.forEach(([ex, ey], i) => {
    if (hash(seed + i * 7) < 0.45) return;
    const tw = 0.55 + 0.45 * Math.sin(t * 4 + seed + i * 1.9);
    g.fillStyle(0xff5a1f, 0.3 * tw);
    g.fillCircle(ex, ey, 5);
    g.fillStyle(0xffa040, tw);
    g.fillCircle(ex, ey, 2);
  });
  smoke(g, x + 6, y - 6, t, seed, 2, 0.55, 0x4a3e3a, 0.3);
}

// Cooled lava boulder webbed with glowing cracks.
function drawCrustRock(s, x, y, seed, t) {
  const g = s.g;
  const r = 17 + hash(seed + 5) * 8;
  const pts = blob(x, y, r * 1.25, r, seed, 9, 0.18);
  g.fillStyle(0x000000, 0.22);
  g.fillPoints(shifted(pts, 7, 9), true);
  g.fillStyle(0xff7a1f, 0.45);
  g.fillPoints(scaled(pts, x, y, 1.25), true);
  g.fillStyle(0xffd060, 0.7);
  g.fillPoints(scaled(pts, x, y, 1.1), true);
  g.fillStyle(ROCK[1], 1);
  g.fillPoints(pts, true);
  g.fillStyle(ROCK[2], 1);
  g.fillPoints(scaled(pts, x, y, 0.7, -r * 0.12, -r * 0.15), true);
  g.fillStyle(ROCK[3], 1);
  g.fillPoints(scaled(pts, x, y, 0.32, -r * 0.3, -r * 0.35), true);
  const p = 0.5 + 0.5 * Math.sin(t * 1.9 + seed);
  const c = crackPts(x - r * 0.9, y + r * 0.1, r * 1.7, -0.15, seed, 4, 0.9);
  hotCrack(g, c, p, 0.8);
  hotCrack(g, crackPts(c[2].x, c[2].y, r * 0.7, 1.2 + hash(seed + 3), seed + 20, 2), p, 0.6);
  hotCrack(g, crackPts(c[1].x, c[1].y, r * 0.6, -1.6, seed + 30, 2), p, 0.6);
  g.fillStyle(0x6a4a40, 1);
  g.fillCircle(x + r * 1.5, y + r * 0.6, 3);
  g.fillCircle(x - r * 1.3, y + r * 0.9, 2.5);
}

// Fumarole: sulphur-stained vent breathing smoke.
function drawFumarole(s, x, y, seed, t) {
  const g = s.g;
  island(g, x, y, 24, 18, seed, 0.85);
  g.fillStyle(0xd8c040, 0.55);
  g.fillEllipse(x + 2, y + 1, 30, 22);
  for (let i = 0; i < 7; i++) {
    const a = (i / 7) * TAU + hash(seed) * 2;
    const r = 4.5 + hash(seed + i) * 3;
    const px = x + Math.cos(a) * 11;
    const py = y + Math.sin(a) * 8;
    g.fillStyle(i % 2 ? ROCK[2] : ROCK[1], 1);
    g.fillCircle(px, py, r);
    g.fillStyle(0xf2e060, 0.8);
    g.fillCircle(px - r * 0.3, py - r * 0.35, r * 0.4);
  }
  const p = flick(t, seed, 3);
  g.fillStyle(0x0e0806, 1);
  g.fillEllipse(x, y, 10, 8);
  g.fillStyle(0xff6a1f, 0.6 * p);
  g.fillEllipse(x, y, 6, 4);
  smoke(g, x, y - 2, t * 1.3, seed, 3, 0.8, 0xc8c0b0, 0.35);
}

// Dark rock studded with bright sulphur crystals.
function drawSulfurRocks(s, x, y, seed) {
  const g = s.g;
  for (let i = 0; i < 3; i++) {
    const rx = x + (hash(seed + i * 3) - 0.5) * 34;
    const ry = y + (hash(seed + i * 3 + 1) - 0.5) * 22;
    const r = 13 - i * 3 + hash(seed + i) * 4;
    const pts = blob(rx, ry, r * 1.15, r, seed + i * 9, 8, 0.18);
    g.fillStyle(0x000000, 0.2);
    g.fillPoints(shifted(pts, 5, 7), true);
    g.fillStyle(0xffd060, 0.7);
    g.fillPoints(scaled(pts, rx, ry, 1.15), true);
    g.fillStyle(ROCK[1], 1);
    g.fillPoints(pts, true);
    g.fillStyle(ROCK[2], 1);
    g.fillPoints(scaled(pts, rx, ry, 0.55, -r * 0.2, -r * 0.25), true);
    for (let j = 0; j < 4; j++) {
      const a = hash(seed + i * 5 + j) * TAU;
      const cx = rx + Math.cos(a) * r * 0.5;
      const cy = ry + Math.sin(a) * r * 0.45;
      const cs = 2.2 + hash(seed + j * 3 + i) * 2;
      g.fillStyle(0xd8b818, 1);
      g.fillTriangle(cx - cs, cy + cs * 0.6, cx + cs, cy + cs * 0.6, cx, cy - cs * 1.4);
      g.fillStyle(0xfff070, 1);
      g.fillTriangle(cx - cs * 0.9, cy + cs * 0.5, cx, cy + cs * 0.5, cx, cy - cs * 1.3);
    }
  }
}

// Little group of spatter rocks with hot cores, bubbles rising around them.
function drawSpatter(s, x, y, seed, t) {
  const g = s.g;
  for (let i = 0; i < 4; i++) {
    const rx = x + (hash(seed + i * 3) - 0.5) * 40;
    const ry = y + (hash(seed + i * 3 + 1) - 0.5) * 30;
    const r = 6 + hash(seed + i) * 6;
    const pts = blob(rx, ry, r * 1.2, r, seed + i * 4, 7, 0.25);
    g.fillStyle(0xffd060, 0.75);
    g.fillPoints(scaled(pts, rx, ry, 1.2), true);
    g.fillStyle(0x000000, 0.2);
    g.fillPoints(shifted(pts, 4, 5), true);
    g.fillStyle(ROCK[1], 1);
    g.fillPoints(pts, true);
    g.fillStyle(ROCK[3], 1);
    g.fillPoints(scaled(pts, rx, ry, 0.45, -r * 0.25, -r * 0.3), true);
  }
  const c = t * 0.6 + hash(seed);
  const n = Math.floor(c);
  bubble(g, x + (hash(seed + n) - 0.5) * 30, y + (hash(seed + n + 0.5) - 0.5) * 24, c - n, 6, seed);
}

function flora(s, x, y, seed, t) {
  const f = s.roll(seed, 91);
  if (f > 0.84) drawBasaltColumns(s, x, y, seed);
  else if (f > 0.7) drawObsidian(s, x, y, seed, t);
  else if (f > 0.56) drawCharredTree(s, x, y, seed, t);
  else if (f > 0.4) drawCrustRock(s, x, y, seed, t);
  else if (f > 0.27) drawFumarole(s, x, y, seed, t);
  else if (f > 0.14) drawSulfurRocks(s, x, y, seed);
  else drawSpatter(s, x, y, seed, t);
}

function life(s, x, y, seed, t, side) {
  if (y < -150 || y > H + 150) return;
  const r = s.roll(seed);
  if (r > 0.985) drawDragonSkull(s, x - side * 34, y, seed, t, side);
  else if (r > 0.97) drawFireTemple(s, x - side * 40, y, seed, t);
  else if (r > 0.955) drawLavaFountain(s, x - side * 30, y, seed, t);
  else if (r > 0.91) drawCone(s, x - side * 8, y, seed, t);
  else if (r > 0.87) drawSpires(s, x, y, seed, t);
  else if (r > 0.85) drawLavaFall(s, x - side * 40, y, seed, t, side);
  else if (r > 0.82) drawLavaPool(s, x - side * 28, y, seed, t);
  else if (r > 0.79) drawGeyser(s, x - side * 18, y, seed, t);
  else if (r > 0.76) drawBones(s, x - side * 6, y, seed, t);
  else if (r > 0.73) drawPillars(s, x, y, seed, t, side);
  else flora(s, x, y, seed, t);
}

/* ---------------- road, critters, air ---------------- */

// Heat cracks glowing through the pale stone slabs, and the odd joint leaking heat.
function road(s, k, left, sy0, sy1, HW) {
  const g = s.g;
  const h = sy0 - sy1;
  if (h < 22) return;
  const t = s.time.now / 1000;
  const p = 0.5 + 0.5 * Math.sin(t * 2.6 + k * 1.7);
  if (hash(k * 3.3) > 0.74) {
    g.fillStyle(0x2a1a14, 0.12);
    g.fillEllipse(left + 22 + hash(k * 1.7) * (HW * 2 - 44), (sy0 + sy1) / 2, 30 + hash(k * 2.9) * 20, 12);
  }
  if (hash(k * 4.9) > 0.84) {
    const jx = left + 10 + hash(k * 6.3) * (HW - 60);
    const jw = 20 + hash(k * 8.3) * 25;
    const side = hash(k * 9.7) > 0.5 ? 0 : HW + 2;
    g.fillStyle(0xff5a1f, 0.14 + 0.14 * p);
    g.fillRect(jx + side, sy0 - 3, jw, 5);
    g.fillStyle(0xffa040, 0.55 + 0.45 * p);
    g.fillRect(jx + side + 3, sy0 - 1.5, jw - 6, 1.6);
  }
  if (hash(k * 7.7) < 0.58) return;
  let cx = left + 16 + hash(k * 1.9) * (HW * 2 - 32);
  if (Math.abs(cx - (left + HW)) < 12) cx += cx < left + HW ? -14 : 14;
  const pts = [{ x: cx, y: sy1 + 2 }];
  for (let j = 1; j <= 3; j++) pts.push({ x: cx + (hash(k * 11 + j) - 0.5) * 20 + (j % 2 ? 5 : -5), y: sy1 + 2 + ((h - 4) * j) / 3 });
  stroke(g, pts, 11, 0xff4a10, 0.08 + 0.1 * p);
  stroke(g, pts, 5, 0xff6a1f, 0.22 + 0.22 * p);
  stroke(g, pts, 2.8, 0x6a2a14, 0.95);
  stroke(g, pts, 1.6, 0xff8a2a, 0.8 + 0.2 * p);
  stroke(g, pts, 0.8, 0xfff0a0, 0.3 + 0.7 * p);
  if (hash(k * 5.9) > 0.45) {
    const b = pts[1];
    const dir = hash(k * 2.1) > 0.5 ? 1 : -1;
    const br = [b, { x: b.x + dir * 8, y: b.y + 3 }, { x: b.x + dir * 15, y: b.y + 1 }];
    stroke(g, br, 4, 0xff6a1f, 0.18 + 0.2 * p);
    stroke(g, br, 2, 0x6a2a14, 0.95);
    stroke(g, br, 1, 0xffa040, 0.6 + 0.4 * p);
  }
}

// Magma beetles: black shells split by a glowing seam; they scuttle off as the car nears.
function critters(s) {
  const g = s.g;
  const now = s.time.now / 1000;
  const B = 380;
  for (let k = Math.floor((s.carY - (H - CAR_Y)) / B) - 1; k <= Math.ceil((s.carY + CAR_Y) / B); k++) {
    const seed = k * 7 + 3;
    const wy = k * B + hash(seed) * B;
    const d = hash(seed + 1) > 0.5 ? 1 : -1;
    const near = s.carY - (wy - 320);
    const run = Math.max(0, Math.min(near, 500)) * 0.7;
    const y = s.sy(wy);
    if (y < -40 || y > H + 40) continue;
    const moving = run > 0 && run < 340;
    const n = hash(seed + 5) > 0.45 ? 2 : 1;
    for (let b = 0; b < n; b++) {
      const sc = b ? 0.72 : 1;
      const x = s.roadSx(wy) + d * (94 + hash(seed + 2) * 26 + run + b * 6) - (b ? d * 16 : 0);
      const by = y + (b ? 16 : 0);
      const step = moving ? Math.sin(now * 34 + b) : Math.sin(now * 2 + seed) * 0.2;
      const pulse = 0.6 + 0.4 * Math.sin(now * 3 + seed + b);
      g.fillStyle(0xff5a1f, 0.16 * pulse);
      g.fillEllipse(x, by, 34 * sc, 24 * sc);
      g.fillStyle(0x000000, 0.25);
      g.fillEllipse(x + 3, by + 5, 24 * sc, 14 * sc);
      g.lineStyle(2 * sc, 0x140a08, 1);
      for (const v of [-1, 1]) {
        for (let i = 0; i < 3; i++) {
          const lx = x + d * (i - 1) * 6 * sc;
          const sw = step * (i % 2 ? 1 : -1) * v * 3;
          g.lineBetween(lx, by + v * 4 * sc, lx + d * (i - 1) * 4 * sc + d * sw, by + v * 11 * sc);
        }
      }
      g.fillStyle(0x1a1210, 1);
      g.fillEllipse(x - d * 1.5 * sc, by, 20 * sc, 14 * sc);
      g.fillStyle(0x241a16, 1);
      g.fillEllipse(x + d * 9 * sc, by, 8 * sc, 9 * sc);
      g.lineStyle(1.5 * sc, 0x140a08, 1);
      g.lineBetween(x + d * 12 * sc, by - 2 * sc, x + d * 16 * sc, by - 4 * sc);
      g.lineBetween(x + d * 12 * sc, by + 2 * sc, x + d * 16 * sc, by + 4 * sc);
      g.lineStyle(1.6 * sc, 0xff7a20, 0.5 + 0.5 * pulse);
      g.lineBetween(x - d * 10 * sc, by, x + d * 5 * sc, by);
      g.fillStyle(0xff8a2a, 0.55 + 0.45 * pulse);
      for (const v of [-1, 1]) {
        g.fillCircle(x - d * 4 * sc, by + v * 3.5 * sc, 1.8 * sc);
        g.fillCircle(x + d * 1.5 * sc, by + v * 3.2 * sc, 1.3 * sc);
      }
      g.fillStyle(0xffffff, 0.22);
      g.fillEllipse(x - d * 3 * sc, by - 3.5 * sc, 9 * sc, 2.5 * sc);
      g.fillStyle(0xffc040, 1);
      g.fillCircle(x + d * 11 * sc, by - 2 * sc, 1 * sc);
      g.fillCircle(x + d * 11 * sc, by + 2 * sc, 1 * sc);
    }
  }
}

// Embers rising from the lava (the engine's falling y is mirrored), with a few grey ash flakes.
function drift(s, x, y, rot, i, now) {
  const g = s.g;
  const yy = H - y;
  const xx = x + Math.sin(now * 2.1 + i * 1.7) * 9;
  if (i % 4 === 3) {
    g.fillStyle(0x6a605c, 0.7);
    g.fillEllipse(xx, yy, 6 + Math.abs(Math.cos(rot)) * 2, 3 + Math.abs(Math.sin(rot)) * 1.5);
    return;
  }
  const fl = 0.6 + 0.4 * Math.sin(now * 9 + i * 2.3);
  g.fillStyle(0xff5a1f, 0.22 * fl);
  g.fillCircle(xx, yy, 6);
  g.fillStyle(0xff9a3a, 0.7 * fl);
  g.fillCircle(xx, yy, 2.8);
  g.fillStyle(0xfff0b0, fl);
  g.fillCircle(xx, yy, 1.3);
}

// Phoenix-like ember bird: flame wings, streaming fire tail and a spark trail.
function birds(s, x, y, dir, t, second) {
  const g = s.g;
  const d = dir;
  const fa = d > 0 ? 0 : Math.PI;
  const sc = second ? 0.8 : 1;
  const flap = Math.sin(t * 7);
  const span = (24 + flap * 9) * sc;
  glow(g, x, y, 40 * sc, 0xff6a1f, 0.4);
  for (let j = 0; j < 7; j++) {
    const ph = (t * 2.2 + j / 7) % 1;
    const px = x - d * (22 + ph * 50) * sc;
    const py = y + Math.sin(t * 5 + j * 1.9) * 6 * ph;
    g.fillStyle(ph < 0.5 ? 0xffd060 : 0xff6a1f, 1 - ph);
    g.fillCircle(px, py, (2.4 - ph * 1.4) * sc);
  }
  for (let i = -1; i <= 1; i++) {
    const a = fa + Math.PI + i * 0.22 + Math.sin(t * 6 + i) * 0.08;
    const len = (i === 0 ? 40 : 32) * sc;
    g.fillStyle(0xd8300c, 0.95);
    g.fillPoints(leafPts(x - d * 5 * sc, y, a, len, 5 * sc), true);
    g.fillStyle(0xffa030, 1);
    g.fillPoints(leafPts(x - d * 5 * sc, y, a, len * 0.7, 3 * sc), true);
  }
  for (const v of [-1, 1]) {
    const a = fa + v * (Math.PI / 2 + 0.35);
    g.fillStyle(0xd8300c, 1);
    g.fillPoints(leafPts(x + d * 2, y, a, span * 1.1, 9 * sc), true);
    g.fillStyle(0xff7a1f, 1);
    g.fillPoints(leafPts(x + d * 2, y, a - v * 0.12, span * 0.9, 6.5 * sc), true);
    g.fillStyle(0xffd060, 1);
    g.fillPoints(leafPts(x + d * 3, y, a - v * 0.2, span * 0.55, 4 * sc), true);
  }
  g.fillStyle(0xff8a2a, 1);
  g.fillEllipse(x, y, 20 * sc, 9 * sc);
  g.fillStyle(0xffd060, 1);
  g.fillEllipse(x + d * 2 * sc, y - 1, 12 * sc, 4 * sc);
  g.fillStyle(0xffc040, 1);
  g.fillCircle(x + d * 10 * sc, y, 4.8 * sc);
  g.fillStyle(0xff5a1f, 1);
  g.fillTriangle(x + d * 8 * sc, y - 2 * sc, x + d * 8 * sc, y + 2 * sc, x - d * 1 * sc, y + Math.sin(t * 9) * 2);
  g.fillStyle(0xfff4c0, 1);
  g.fillTriangle(x + d * 14 * sc, y - 2 * sc, x + d * 14 * sc, y + 2 * sc, x + d * 19 * sc, y + 0.5);
  g.fillStyle(0x2a0e06, 1);
  g.fillCircle(x + d * 11.5 * sc, y - 2.2 * sc, 1.1 * sc);
  g.fillCircle(x + d * 11.5 * sc, y + 2.2 * sc, 1.1 * sc);
}

// Heat shimmering in from the screen edges, breathing slowly.
function overlay(s, t) {
  const g = s.g;
  const p = 0.8 + 0.14 * Math.sin(t * 1.3) + 0.06 * Math.sin(t * 3.7);
  for (let i = 1; i <= 7; i++) {
    const w = i * 13;
    g.fillStyle(0xff3a0a, 0.028 * p);
    g.fillRect(0, 0, w, H);
    g.fillRect(W - w, 0, w, H);
  }
  for (let i = 1; i <= 4; i++) {
    g.fillStyle(0xff4a10, 0.022 * p);
    g.fillRect(0, H - i * 22, W, i * 22);
  }
  g.fillStyle(0xff2a00, 0.035 * p);
  g.fillRect(0, 0, W, H);
}

// Roadblock warning: a red-hot triangular plate on an iron post.
function sign(s, x, y) {
  const g = s.g;
  const p = 0.6 + 0.4 * Math.sin(s.time.now / 220);
  glow(g, x, y, 40, 0xff6a1f, 0.35 * p);
  g.fillStyle(0x000000, 0.25);
  g.fillTriangle(x + 5, y - 20, x - 21, y + 27, x + 31, y + 27);
  g.fillStyle(0x2a2a30, 1);
  g.fillRect(x - 2.5, y + 18, 5, 14);
  g.fillStyle(0x1a1214, 1);
  g.fillTriangle(x, y - 28, x - 28, y + 21, x + 28, y + 21);
  g.fillStyle(0xffd060, 1);
  g.fillTriangle(x, y - 22, x - 23, y + 18, x + 23, y + 18);
  g.fillStyle(0xff7a1f, 1);
  g.fillTriangle(x, y - 15, x - 17, y + 14, x + 17, y + 14);
  g.fillStyle(0x1a1214, 1);
  g.fillRect(x - 2, y - 6, 4, 13);
  g.fillCircle(x, y + 10.5, 2.2);
}

export default {
  bg: 0x2e1c1c,
  foam: 0xffd060,
  foamA: 1,
  bank: 0xf2561a,
  shadow: 0x050202,
  plank: [182, 177, 171],
  rim: 0xe8e2dc,
  haze: 0x3a140c,
  spray: [0x1a1210, 0xff7a2a, 0xffc04a],
  leaves: [0xff8a2a, 0x4a4442, 0x6a6262],
  puff: 0x4a4442,
  dusk: false,
  flare: false,
  floor,
  edge,
  life,
  road,
  critters,
  drift,
  birds,
  overlay,
  sign,
};
