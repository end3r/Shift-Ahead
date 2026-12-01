import { W, H, CAR_Y, ROAD_W, hash, leafPts } from '../shared.js';

// Golden Desert: sand-drifted slabs, rolling dunes, saguaros, Bedouin camps, camel caravans and the odd palm oasis.
const SAND = 0xe2ac5c;
const DUNE = 0xf3cf8f;
const LEE = 0xd09a50;
const SHEEN = 0xf9e0aa;
const CREST = 0xfff2d2;
const RIP_D = 0xc48d47;
const RIP_L = 0xf8dca4;
const CACT = 0x4f8a3e;
const CACT_D = 0x37672b;
const CACT_L = 0x76b05a;
const ROCK = [0xc7844c, 0xb87444, 0xd4945a];
const BONE = 0xf2e8d0;
const CAMEL = 0xc8955a;
const TAU = Math.PI * 2;

// Maps local (u, v) to screen, rotated by a around (x, y) and scaled by k.
const tf = (x, y, a, k = 1) => {
  const c = Math.cos(a) * k;
  const sn = Math.sin(a) * k;
  return (u, v) => ({ x: x + u * c - v * sn, y: y + u * sn + v * c });
};
const ell = (P, cx, cy, rx, ry, n = 12) => {
  const pts = [];
  for (let i = 0; i < n; i++) {
    const a = (i / n) * TAU;
    pts.push(P(cx + Math.cos(a) * rx, cy + Math.sin(a) * ry));
  }
  return pts;
};
const poly = (P, arr) => arr.map(([u, v]) => P(u, v));
const quad = (P, u0, v0, u1, v1) => [P(u0, v0), P(u1, v0), P(u1, v1), P(u0, v1)];
// Flat at u0, rounded at u1 (convex, safe for a single fillPoints).
const stub = (P, u0, u1, v, r, n = 4) => {
  const pts = [P(u0, v - r)];
  for (let i = 0; i <= n; i++) {
    const a = -Math.PI / 2 + (i / n) * Math.PI;
    pts.push(P(u1 + Math.cos(a) * r, v + Math.sin(a) * r));
  }
  pts.push(P(u0, v + r));
  return pts;
};
const capsule = (P, u0, u1, v, r, n = 4) => {
  const pts = [];
  for (let i = 0; i <= n; i++) {
    const a = -Math.PI / 2 + (i / n) * Math.PI;
    pts.push(P(u1 + Math.cos(a) * r, v + Math.sin(a) * r));
  }
  for (let i = 0; i <= n; i++) {
    const a = Math.PI / 2 + (i / n) * Math.PI;
    pts.push(P(u0 + Math.cos(a) * r, v + Math.sin(a) * r));
  }
  return pts;
};
const shift = (pts, dx, dy) => pts.map((p) => ({ x: p.x + dx, y: p.y + dy }));
const edgeAt = (wy, side) => 78 + 30 * Math.sin(wy * 0.011 + (side > 0 ? 2 : 0));
const ID = (x, y) => (u, v) => ({ x: x + u, y: y + v });

// ---------------------------------------------------------------- road

// Sun-bleached concrete: pits, blown sand streaks, hairline cracks and sand-filled potholes.
const road = (s, k, left, sy0, sy1) => {
  const g = s.g;
  const h = sy0 - sy1;
  if (h < 6) return;
  const cy = (sy0 + sy1) / 2;
  g.fillStyle(0x3a2a20, 0.18);
  for (let j = 0; j < 3; j++) {
    g.fillCircle(left + 14 + hash(k * 3.3 + j) * (ROAD_W - 28), sy1 + 3 + hash(k * 4.7 + j) * (h - 6), 0.8 + hash(k * 5.1 + j) * 0.9);
  }
  if (hash(k * 2.71) > 0.45) {
    const sx = left + 20 + hash(k * 6.3) * (ROAD_W - 40);
    const sy = sy1 + 4 + hash(k * 7.9) * (h - 8);
    const sw = 16 + hash(k * 8.7) * 30;
    g.fillStyle(0xe8b868, 0.34);
    g.fillEllipse(sx, sy, sw, 4 + hash(k * 9.3) * 3, 10);
    g.fillStyle(0xf6d49a, 0.32);
    g.fillEllipse(sx - 2, sy - 1, sw * 0.55, 2, 8);
  }
  if (hash(k * 9.13) > 0.8 && h > 20) {
    g.lineStyle(1.5, 0x4a382c, 0.55);
    let cx0 = left + 16 + hash(k * 1.9) * (ROAD_W - 32);
    let cy0 = sy1 + 2;
    g.beginPath();
    g.moveTo(cx0, cy0);
    for (let j = 1; j <= 3; j++) {
      cx0 += (hash(k * 11 + j) - 0.5) * 18;
      cy0 += (h - 4) / 3;
      g.lineTo(cx0, cy0);
    }
    g.strokePath();
  }
  if (hash(k * 4.41) > 0.9 && h > 24) {
    const px = left + 24 + hash(k * 5.9) * (ROAD_W - 48);
    const pw = 12 + hash(k * 6.6) * 10;
    g.fillStyle(0x4a382c, 0.5);
    g.fillEllipse(px, cy + 1, pw + 3, 9, 10);
    g.fillStyle(0xdca458, 1);
    g.fillEllipse(px, cy + 1.5, pw, 6.5, 10);
    g.fillStyle(0xf2c87e, 1);
    g.fillEllipse(px - 1.5, cy + 0.5, pw * 0.55, 2.5, 8);
  }
};

// Sand piles creeping in over the slab edges; drawn after the road (from the critters hook) so they cover the bevel.
const drawDrifts = (s) => {
  const g = s.g;
  const HW = ROAD_W / 2;
  const B = 96;
  const top = s.carY + CAR_Y + 20;
  const bot = s.carY - (H - CAR_Y) - 20;
  for (const seg of s.pcs || []) {
    const lo = Math.max(seg.y0, bot);
    const hi = Math.min(seg.y1, top);
    if (lo >= hi) continue;
    const E = !s.dead && seg === s.ahead[0] ? HW - 3 : HW + 1;
    for (let k = Math.floor(lo / B) - 1; k <= Math.ceil(hi / B); k++) {
      for (const d of [-1, 1]) {
        const seed = k * 13 + (d > 0 ? 5 : 0);
        if (hash(seed + 0.5) < 0.5) continue;
        let a = k * B + hash(seed + 1.3) * 30;
        let b = a + 34 + hash(seed + 2.1) * 50;
        a = Math.max(a, seg.y0 + 6);
        b = Math.min(b, seg.y1 - 8);
        if (b - a < 24) continue;
        if (seg.block != null && a < seg.block + 40 && b > seg.block - 40) continue;
        if (s.sy(b) > H + 10 || s.sy(a) < -10) continue;
        const D = 9 + hash(seed + 3.7) * 12;
        const prof = (sc, dx, dy, n = 7) => {
          const pts = [];
          for (let i = 0; i <= n; i++) {
            const f = i / n;
            const wy = a + (b - a) * f;
            pts.push({ x: s.sx(s.mid(seg, wy)) + d * E - d * D * sc * Math.pow(Math.sin(Math.PI * f), 0.8) + dx, y: s.sy(wy) + dy });
          }
          return pts;
        };
        g.fillStyle(0x000000, 0.12);
        g.fillPoints(prof(1.12, 1.5, 2.5), true);
        g.fillStyle(0xe4b062, 1);
        g.fillPoints(prof(1, 0, 0), true);
        g.fillStyle(0xf4d08c, 1);
        g.fillPoints(prof(0.58, 0, -1.5), true);
        g.lineStyle(1.2, RIP_D, 0.5);
        g.strokePoints(prof(0.82, 0, 0.5, 6).slice(1, 6));
        g.fillStyle(0xe8b868, 0.85);
        for (let j = 0; j < 4; j++) {
          const f = 0.2 + hash(seed + j * 1.7) * 0.6;
          const wy = a + (b - a) * f;
          g.fillCircle(s.sx(s.mid(seg, wy)) + d * E - d * D * (1.15 + hash(seed + j * 2.3) * 0.6), s.sy(wy), 1 + hash(seed + j) * 0.8);
        }
      }
    }
  }
};

// ---------------------------------------------------------------- ground

const ripples = (g, x, y, seed) => {
  const w = 54 + hash(seed + 4) * 44;
  const tilt = (hash(seed + 5) - 0.5) * 0.3;
  for (let i = 0; i < 3; i++) {
    const ww = w * (1 - Math.abs(i - 1) * 0.3);
    const d = [];
    const l = [];
    for (let j = 0; j <= 6; j++) {
      const u = -ww / 2 + (ww * j) / 6;
      const v = (i - 1) * 8 + Math.sin(u * 0.06 + seed + i * 0.7) * 3 + u * tilt;
      d.push({ x: x + u, y: y + v });
      l.push({ x: x + u, y: y + v - 2 });
    }
    g.lineStyle(2, RIP_D, 0.34);
    g.strokePoints(d);
    g.lineStyle(1.5, RIP_L, 0.55);
    g.strokePoints(l);
  }
};

// Wind-rippled sand with footprints, snake tracks, bleached bones, pebbles and dry tufts.
const floor = (s) => {
  const g = s.g;
  const R = 60;
  for (let k = Math.floor((s.carY - (H - CAR_Y)) / R) - 1; k <= Math.ceil((s.carY + CAR_Y) / R) + 1; k++) {
    for (let n = 0; n < 4; n++) {
      const seed = k * 11 + n * 3 + 400;
      const wy = k * R + hash(seed + 1) * R;
      const y = s.sy(wy);
      if (y < -40 || y > H + 40) continue;
      const c = s.roadSx(wy);
      const x = 40 + hash(seed) * (W - 80) + c - W / 2;
      const dx = x - c;
      if (Math.abs(dx) < 56 || Math.abs(dx) > W / 2 - edgeAt(wy, dx < 0 ? -1 : 1) + 14) continue;
      const pick = hash(seed + 2);
      if (pick > 0.965) {
        const a = hash(seed + 4) * Math.PI;
        const P = tf(x, y, a);
        const d = [];
        const l = [];
        for (let j = 0; j <= 12; j++) {
          const u = -40 + j * 6.7;
          const v = Math.sin(u * 0.16 + seed) * 6;
          d.push(P(u, v));
          l.push(P(u - 1, v - 1.5));
        }
        g.lineStyle(3, RIP_D, 0.32);
        g.strokePoints(d);
        g.lineStyle(1.2, RIP_L, 0.6);
        g.strokePoints(l);
      } else if (pick > 0.93) {
        const a = hash(seed + 4) * TAU;
        const P = tf(x, y, a);
        for (let j = 0; j < 7; j++) {
          const p = P(-30 + j * 10, j % 2 ? 4 : -4);
          g.fillStyle(0x9a6a34, 0.3);
          g.fillEllipse(p.x, p.y, 5, 6, 8);
          g.fillStyle(RIP_L, 0.45);
          g.fillEllipse(p.x - 0.8, p.y - 1.8, 3.5, 1.6, 6);
        }
      } else if (pick > 0.895) {
        for (let j = 0; j < 2; j++) {
          const a = hash(seed + 5 + j) * Math.PI;
          const bx = x + j * 10 - 5;
          const by = y + j * 5;
          const ca = Math.cos(a) * 9;
          const sa = Math.sin(a) * 9;
          g.lineStyle(3, 0x000000, 0.14);
          g.lineBetween(bx - ca + 1.5, by - sa + 2.5, bx + ca + 1.5, by + sa + 2.5);
          g.lineStyle(2.6, BONE, 1);
          g.lineBetween(bx - ca, by - sa, bx + ca, by + sa);
          g.fillStyle(BONE, 1);
          for (const e of [-1, 1]) {
            g.fillCircle(bx + e * ca - sa * 0.18, by + e * sa + ca * 0.18, 2.2);
            g.fillCircle(bx + e * ca + sa * 0.18, by + e * sa - ca * 0.18, 2.2);
          }
        }
        g.fillStyle(0xd8c8a4, 1);
        g.fillCircle(x + 12, y - 6, 2.4);
        g.fillCircle(x + 16, y - 8, 2);
      } else if (pick > 0.82) {
        const cols = [0xb07a4a, 0x9a6a40, 0xc89060, 0x8a7a6a];
        for (let j = 0; j < 4; j++) {
          const px = x + (hash(seed + j * 2 + 3) - 0.5) * 26;
          const py = y + (hash(seed + j * 2 + 4) - 0.5) * 14;
          const r = 2.4 + hash(seed + j * 3) * 2.6;
          g.fillStyle(0x000000, 0.14);
          g.fillEllipse(px + 1.5, py + 2, r * 2.2, r * 1.6, 8);
          g.fillStyle(cols[Math.floor(hash(seed + j * 5) * 4)], 1);
          g.fillEllipse(px, py, r * 2.2, r * 1.7, 8);
          g.fillStyle(0xffffff, 0.25);
          g.fillCircle(px - r * 0.3, py - r * 0.35, r * 0.4);
        }
      } else if (pick > 0.74) {
        g.fillStyle(0x000000, 0.1);
        g.fillEllipse(x + 3, y + 4, 18, 7, 8);
        for (let j = 0; j < 7; j++) {
          const a = -Math.PI / 2 + (j - 3) * 0.42 + (hash(seed + j) - 0.5) * 0.3;
          const l = 7 + hash(seed + j * 2) * 6;
          g.lineStyle(1.5, j % 2 ? 0xa8843c : 0xc8a456, 0.95);
          g.lineBetween(x, y + 2, x + Math.cos(a) * l, y + 2 + Math.sin(a) * l * 0.8);
        }
      } else if (pick > 0.42) ripples(g, x, y, seed);
      else if (pick > 0.27) {
        const dark = hash(seed + 8) > 0.45;
        g.fillStyle(dark ? 0xd49a4e : 0xf0c47a, dark ? 0.42 : 0.38);
        g.fillEllipse(x, y, 40 + hash(seed + 4) * 34, 14 + hash(seed + 5) * 10, 14);
      } else {
        g.fillStyle(RIP_D, 0.6);
        g.fillCircle(x, y, 1.6);
        g.fillCircle(x + 7, y + 4, 1.2);
        g.fillStyle(RIP_L, 0.8);
        g.fillCircle(x - 6, y + 3, 1.4);
      }
    }
  }
};

// Rolling dunes along the bank: lit windward face, crisp crest and a shadowed slip face, with sand blowing off the top.
const edge = (s, side, edgeF, t) => {
  const g = s.g;
  const lo = s.carY + CAR_Y - H - 80;
  const hi = s.carY + CAR_Y + 80;
  const B = 70;
  for (let k = Math.floor(lo / B); k <= Math.ceil(hi / B); k++) {
    const seed = k * 5 + (side > 0 ? 3 : 1) + 900;
    const wy = k * B + hash(seed) * 24;
    const y = s.sy(wy);
    if (y < -70 || y > H + 70) continue;
    const bx = s.roadSx(wy) + side * (W / 2 - edgeF(wy));
    const rw = 40 + hash(seed + 1) * 30;
    const rh = 26 + hash(seed + 2) * 14;
    const cx = bx + side * (rw - 6 - hash(seed + 3) * 10);
    g.fillStyle(0x000000, 0.07);
    g.fillEllipse(cx + 4, y + 9, rw * 2, rh * 2, 20);
    g.fillStyle(LEE, 1);
    g.fillEllipse(cx + 1, y + 4, rw * 2, rh * 2, 20);
    g.fillStyle(DUNE, 1);
    g.fillEllipse(cx - 1, y - 3, rw * 2 - 2, rh * 2 - 8, 20);
    g.fillStyle(SHEEN, 0.85);
    g.fillEllipse(cx - rw * 0.2, y - rh * 0.4, rw * 1.1, rh * 0.7, 16);
    const crest = (rx, ry, oy, a0, a1) => {
      const pts = [];
      for (let i = 0; i <= 10; i++) {
        const a = a0 + (i / 10) * (a1 - a0);
        pts.push({ x: cx - 1 + Math.cos(a) * rx, y: y + oy + Math.sin(a) * ry });
      }
      return pts;
    };
    g.lineStyle(2, CREST, 0.9);
    g.strokePoints(crest(rw - 1, rh - 4, -3, 0.12 * Math.PI, 0.88 * Math.PI));
    g.lineStyle(1.5, RIP_D, 0.3);
    g.strokePoints(crest(rw * 0.7, rh * 0.5, -6, 0.2 * Math.PI, 0.8 * Math.PI));
    if (hash(seed + 6) > 0.55) {
      // Sand streaming off the crest towards the road.
      for (let i = 0; i < 4; i++) {
        const f = (t * 0.5 + i / 4 + hash(seed + i)) % 1;
        const px = cx - side * (rw * 0.55 + f * 34);
        const py = y + rh - 6 + Math.sin(f * 6 + i) * 3 - f * 4;
        g.fillStyle(CREST, 0.55 * (1 - f));
        g.fillCircle(px, py, 1.4 + (1 - f));
      }
    }
  }
};

// ---------------------------------------------------------------- flora

// Saguaro from above: ribbed trunk top with a flower crown, upturned arm tips, and a long side-profile shadow.
const drawSaguaro = (s, x, y, seed) => {
  const g = s.g;
  const k = 0.9 + hash(seed + 5) * 0.35;
  const sa = 0.62 + (hash(seed + 4) - 0.5) * 0.2;
  const P = tf(x + 2, y + 3, sa, k);
  const L = 58 + hash(seed + 7) * 12;
  const n = 1 + Math.floor(hash(seed + 6) * 2.6);
  const arms = [];
  for (let i = 0; i < n; i++) {
    const sd = (i + (hash(seed + 8) > 0.5 ? 1 : 0)) % 2 ? 1 : -1;
    arms.push({ sd, au: 18 + hash(seed + 9 + i) * 14 + i * 3, len: 14 + hash(seed + 11 + i) * 10 });
  }
  g.fillStyle(0x000000, 0.17);
  g.fillPoints(stub(P, 0, L, 0, 6), true);
  for (const a of arms) {
    g.fillPoints(quad(P, a.au, a.sd * 6, a.au + 8, a.sd * 15), true);
    g.fillPoints(stub(P, a.au + 8, a.au + 8 + a.len, a.sd * 11, 4), true);
  }
  const tr = 10 * k;
  for (const a of arms) {
    const ang = sa + (a.sd * Math.PI) / 2;
    const Q = tf(x, y, ang, k);
    g.fillStyle(CACT_D, 1);
    g.fillPoints(capsule(Q, 0, 13, 0, 4.6), true);
    const tip = Q(14, 0);
    g.fillStyle(CACT_D, 1);
    g.fillCircle(tip.x + 0.8, tip.y + 0.8, 6.4 * k);
    g.fillStyle(CACT, 1);
    g.fillCircle(tip.x, tip.y, 5.8 * k);
    g.fillStyle(CACT_L, 1);
    g.fillCircle(tip.x - 1.6, tip.y - 1.6, 2.8 * k);
    g.fillStyle(0xf4ecc8, 0.9);
    g.fillCircle(tip.x, tip.y, 1.2);
  }
  g.fillStyle(CACT_D, 1);
  g.fillCircle(x + 1, y + 1, tr + 1.5);
  g.fillStyle(CACT, 1);
  g.fillCircle(x, y, tr);
  g.lineStyle(1.2, CACT_D, 0.75);
  for (let i = 0; i < 5; i++) {
    const a = (i / 5) * Math.PI + 0.2;
    g.lineBetween(x - Math.cos(a) * tr * 0.92, y - Math.sin(a) * tr * 0.92, x + Math.cos(a) * tr * 0.92, y + Math.sin(a) * tr * 0.92);
  }
  g.fillStyle(CACT_L, 0.9);
  g.fillCircle(x - tr * 0.3, y - tr * 0.3, tr * 0.42);
  if (hash(seed + 13) > 0.35) {
    for (let i = 0; i < 4; i++) {
      const a = (i / 4) * TAU + hash(seed + 14) * 2;
      const fx = x + Math.cos(a) * tr * 0.5;
      const fy = y + Math.sin(a) * tr * 0.5;
      g.fillStyle(0xfaf4e0, 1);
      g.fillCircle(fx, fy, 2.6);
      g.fillStyle(0xf2c84a, 1);
      g.fillCircle(fx, fy, 1);
    }
  }
};

// Clump of ribbed barrel cacti with golden spines and orange flower crowns.
const drawBarrel = (s, x, y, seed) => {
  const g = s.g;
  const spots = [[0, 0, 13], [-18, 10, 9], [16, 12, 8]];
  const n = 2 + Math.floor(hash(seed + 6) * 2);
  const flower = hash(seed + 7) > 0.5 ? 0xf28a2a : 0xe8483a;
  g.fillStyle(0x000000, 0.16);
  for (let i = 0; i < n; i++) g.fillCircle(x + spots[i][0] + 4, y + spots[i][1] + 5, spots[i][2] + 1);
  for (let i = 0; i < n; i++) {
    const [ox, oy, r0] = spots[i];
    const r = r0 * (0.9 + hash(seed + i) * 0.25);
    const bx = x + ox + (hash(seed + i * 3) - 0.5) * 4;
    const by = y + oy;
    g.fillStyle(0x3f6a2a, 1);
    g.fillCircle(bx + 0.8, by + 0.8, r + 1);
    g.fillStyle(0x5e8f3e, 1);
    g.fillCircle(bx, by, r);
    g.lineStyle(1.2, 0x3f6a2a, 0.85);
    for (let j = 0; j < 6; j++) {
      const a = (j / 6) * Math.PI;
      g.lineBetween(bx - Math.cos(a) * r * 0.95, by - Math.sin(a) * r * 0.95, bx + Math.cos(a) * r * 0.95, by + Math.sin(a) * r * 0.95);
    }
    g.fillStyle(0x86b860, 0.55);
    g.fillCircle(bx - r * 0.3, by - r * 0.3, r * 0.5);
    g.fillStyle(0xe8c060, 1);
    for (let j = 0; j < 10; j++) {
      const a = (j / 10) * TAU;
      g.fillCircle(bx + Math.cos(a) * r, by + Math.sin(a) * r, 1);
    }
    if (r0 > 8.5 || hash(seed + i * 5) > 0.5) {
      for (let j = 0; j < 5; j++) {
        const a = (j / 5) * TAU + seed;
        g.fillStyle(flower, 1);
        g.fillCircle(bx + Math.cos(a) * r * 0.28, by + Math.sin(a) * r * 0.28, r * 0.2);
      }
      g.fillStyle(0xf6dc5a, 1);
      g.fillCircle(bx, by, r * 0.16);
    }
  }
};

// Prickly pear: tiers of flat oval pads with areoles, magenta fruit and a yellow bloom.
const drawPrickly = (s, x, y, seed, t) => {
  const g = s.g;
  const sway = Math.sin(t * 1.2 + seed) * 0.03;
  g.fillStyle(0x000000, 0.16);
  g.fillEllipse(x + 6, y + 8, 58, 44, 16);
  const n = 4 + Math.floor(hash(seed + 6) * 2);
  const pads = [];
  for (let i = 0; i < n; i++) {
    const a = (i / n) * TAU + hash(seed + i) * 0.6 + sway;
    pads.push({ a, d: 12, l: 12 + hash(seed + i * 2) * 4, w: 8.5 + hash(seed + i * 3) * 2 });
  }
  for (let i = 0; i < 3; i++) {
    const p = pads[i];
    pads.push({ a: p.a + 0.35, d: 26, l: 9 + hash(seed + i * 4) * 3, w: 7, top: true });
  }
  pads.push({ a: hash(seed + 9) * TAU, d: 2, l: 11, w: 8, top: true });
  let fi = 0;
  for (const p of pads) {
    const cx = x + Math.cos(p.a) * p.d;
    const cy = y + Math.sin(p.a) * p.d;
    const Q = tf(cx, cy, p.a);
    g.fillStyle(0x4f7a34, 1);
    g.fillPoints(shift(ell(Q, 0, 0, p.l, p.w, 12), 1, 1.2), true);
    g.fillStyle(p.top ? 0x7aaa52 : 0x6a9a48, 1);
    g.fillPoints(ell(Q, 0, 0, p.l, p.w, 12), true);
    g.fillStyle(0xf4ecc0, 0.8);
    for (let j = 0; j < 3; j++) {
      const q = Q((j - 1) * p.l * 0.5, (j % 2 ? 1 : -1) * p.w * 0.35);
      g.fillCircle(q.x, q.y, 0.9);
    }
    if (p.d > 20 || (p.d > 10 && fi < 2 && hash(seed + p.a) > 0.4)) {
      fi++;
      for (let j = 0; j < 2; j++) {
        const q = Q(p.l * 0.95, (j - 0.5) * p.w * 0.9);
        g.fillStyle(0x8a1e48, 1);
        g.fillCircle(q.x + 0.6, q.y + 0.6, 2.8);
        g.fillStyle(0xc8326a, 1);
        g.fillCircle(q.x, q.y, 2.5);
        g.fillStyle(0xf07aa0, 1);
        g.fillCircle(q.x - 0.8, q.y - 0.8, 0.9);
      }
    }
  }
  if (hash(seed + 12) > 0.3) {
    const p = pads[n];
    const q = tf(x + Math.cos(p.a) * p.d, y + Math.sin(p.a) * p.d, p.a)(p.l * 0.9, 0);
    g.fillStyle(0xf6d040, 1);
    for (let j = 0; j < 5; j++) g.fillCircle(q.x + Math.cos(j * 1.257) * 2.6, q.y + Math.sin(j * 1.257) * 2.6, 2.4);
    g.fillStyle(0xd88a20, 1);
    g.fillCircle(q.x, q.y, 1.5);
  }
};

// Blue-green agave rosette with dark spine tips; older plants send up a tall flower stalk (seen by its shadow).
const drawAgave = (s, x, y, seed, t) => {
  const g = s.g;
  const sw = Math.sin(t * 1.3 + seed) * 0.02;
  g.fillStyle(0x000000, 0.15);
  g.fillCircle(x + 5, y + 7, 24);
  const stalk = hash(seed + 15) > 0.7;
  if (stalk) {
    g.lineStyle(3, 0x000000, 0.14);
    g.lineBetween(x + 2, y + 2, x + 52, y + 64);
    g.fillStyle(0x000000, 0.14);
    for (let i = 0; i < 3; i++) g.fillEllipse(x + 44 + i * 5, y + 56 + i * 5, 12 - i * 2, 6, 8);
  }
  const n = 11;
  for (let i = 0; i < n; i++) {
    const a = (i / n) * TAU + hash(seed) + sw;
    const len = 22 + hash(seed + i) * 5;
    g.fillStyle(0x5a8676, 1);
    g.fillPoints(leafPts(x, y, a, len, 5.2, 5), true);
    g.fillStyle(0x4a2e1a, 1);
    g.fillCircle(x + Math.cos(a) * len, y + Math.sin(a) * len, 1.3);
  }
  for (let i = 0; i < 7; i++) {
    const a = (i / 7) * TAU + hash(seed) + 0.4 - sw;
    g.fillStyle(0x86b0a0, 1);
    g.fillPoints(leafPts(x, y, a, 15, 4.6, 5), true);
  }
  g.fillStyle(0xa6c8b8, 1);
  g.fillCircle(x - 1, y - 1, 4.5);
  if (stalk) {
    g.fillStyle(0x6a5a30, 1);
    g.fillCircle(x, y, 2.5);
    g.fillStyle(0xf2c43a, 1);
    for (let i = 0; i < 4; i++) g.fillCircle(x + Math.cos(i * 1.57 + 0.4) * 3, y + Math.sin(i * 1.57 + 0.4) * 3, 2);
  }
};

// Brittlebush dome: grey-green leaf clusters dotted with yellow daisies (or a dry olive creosote).
const drawBrittlebush = (s, x, y, seed, t) => {
  const g = s.g;
  const bloom = hash(seed + 6) > 0.4;
  const [base, light] = bloom ? [0x8e9a6e, 0xb4bf92] : [0x6e7a40, 0x929e5a];
  const r = 15 + hash(seed + 5) * 6;
  g.fillStyle(0x000000, 0.16);
  g.fillCircle(x + 5, y + 7, r + 4);
  g.lineStyle(1.4, 0x6a5232, 0.8);
  for (let i = 0; i < 5; i++) {
    const a = (i / 5) * TAU + seed;
    g.lineBetween(x, y, x + Math.cos(a) * (r + 5), y + Math.sin(a) * (r + 5));
  }
  for (let i = 0; i < 6; i++) {
    const a = (i / 6) * TAU + hash(seed + 2) * 2;
    const d = r * 0.55;
    g.fillStyle(base, 1);
    g.fillCircle(x + Math.cos(a) * d, y + Math.sin(a) * d, r * 0.55);
  }
  g.fillStyle(base, 1);
  g.fillCircle(x, y, r * 0.6);
  for (let i = 0; i < 4; i++) {
    const a = (i / 4) * TAU + 0.7;
    g.fillStyle(light, 1);
    g.fillCircle(x + Math.cos(a) * r * 0.45 - 2, y + Math.sin(a) * r * 0.45 - 2, r * 0.3);
  }
  if (bloom) {
    const sw = Math.sin(t * 2 + seed) * 0.8;
    for (let i = 0; i < 9; i++) {
      const a = hash(seed + i * 3) * TAU;
      const d = hash(seed + i * 5) * r * 0.95;
      const fx = x + Math.cos(a) * d + sw;
      const fy = y + Math.sin(a) * d;
      g.fillStyle(0xf6cc2a, 1);
      g.fillCircle(fx, fy, 2.4);
      g.fillStyle(0xa86a1a, 1);
      g.fillCircle(fx, fy, 0.9);
    }
  }
};

// Ocotillo: spiny wands fanning out from the base, tipped with red flower spikes and swaying in the hot wind.
const drawOcotillo = (s, x, y, seed, t) => {
  const g = s.g;
  const n = 8 + Math.floor(hash(seed + 6) * 3);
  const wands = [];
  for (let i = 0; i < n; i++) {
    const a = (i / n) * TAU + hash(seed + i) * 0.4;
    const l = 26 + hash(seed + i * 2) * 14;
    const sw = Math.sin(t * 1.4 + i + seed) * 2;
    wands.push({ a, l, tx: x + Math.cos(a) * l + sw, ty: y + Math.sin(a) * l });
  }
  g.lineStyle(2.2, 0x000000, 0.13);
  for (const w of wands) g.lineBetween(x + 6, y + 8, w.tx + 10, w.ty + 13);
  for (const w of wands) {
    g.lineStyle(2.6, 0x6a5232, 1);
    g.lineBetween(x, y, w.tx, w.ty);
    g.fillStyle(0x7aa04a, 1);
    for (let j = 1; j <= 2; j++) {
      const f = j / 3;
      g.fillCircle(x + (w.tx - x) * f + Math.sin(w.a) * 1.8, y + (w.ty - y) * f - Math.cos(w.a) * 1.8, 1.8);
    }
    g.fillStyle(0xe0402a, 1);
    g.fillEllipse(w.tx, w.ty, 5.5, 5.5, 8);
    g.fillStyle(0xff8a4a, 1);
    g.fillCircle(w.tx - 0.8, w.ty - 0.8, 1.4);
  }
  g.fillStyle(0x5a4228, 1);
  g.fillCircle(x, y, 4.5);
};

// Dry desert grass tufts with pale seed heads.
const drawTufts = (s, x, y, seed, t) => {
  const g = s.g;
  const n = 2 + Math.floor(hash(seed + 6) * 2);
  for (let i = 0; i < n; i++) {
    const tx = x + (i - (n - 1) / 2) * 18 + (hash(seed + i) - 0.5) * 8;
    const ty = y + (hash(seed + i * 2) - 0.5) * 22;
    g.fillStyle(0x000000, 0.13);
    g.fillEllipse(tx + 4, ty + 5, 22, 10, 10);
    const sw = Math.sin(t * 2 + i + seed) * 1.5;
    for (let j = 0; j < 9; j++) {
      const a = (j / 9) * TAU + hash(seed + i * 7 + j) * 0.5;
      const l = 9 + hash(seed + j * 3 + i) * 6;
      const ex = tx + Math.cos(a) * l + sw;
      const ey = ty + Math.sin(a) * l * 0.85;
      g.lineStyle(1.6, j % 3 ? 0xc9a24e : 0xa88238, 1);
      g.lineBetween(tx, ty, ex, ey);
      if (j % 3 === 0) {
        g.fillStyle(0xf4e2b0, 1);
        g.fillCircle(ex, ey, 1.4);
      }
    }
  }
};

const sandstone = (g, x, y, r, seed) => {
  g.fillStyle(0x000000, 0.16);
  g.fillEllipse(x + 4, y + 6, r * 2.3, r * 1.9, 14);
  g.fillStyle(0x9a5e34, 1);
  g.fillEllipse(x + 1, y + 1.5, r * 2.2, r * 1.8, 14);
  g.fillStyle(ROCK[Math.floor(hash(seed) * 3)], 1);
  g.fillEllipse(x - 0.5, y - 0.5, r * 2.05, r * 1.65, 14);
  g.fillStyle(0xe8ae72, 1);
  g.fillEllipse(x - r * 0.25, y - r * 0.3, r * 1.1, r * 0.75, 12);
  g.lineStyle(1.3, 0x9a5e34, 0.55);
  for (let i = 0; i < 2; i++) {
    const oy = (i - 0.3) * r * 0.45;
    const hw = Math.sqrt(Math.max(0, 1 - (oy / (r * 0.82)) ** 2)) * r * 0.9;
    const pts = [];
    for (let j = 0; j <= 4; j++) {
      const u = -hw + (2 * hw * j) / 4;
      pts.push({ x: x + u, y: y + oy + Math.sin(u * 0.3 + seed + i) * 1.2 });
    }
    g.strokePoints(pts);
  }
};

// A few rounded sandstone rocks with strata lines.
const drawRocks = (s, x, y, seed) => {
  const g = s.g;
  sandstone(g, x, y, 11 + hash(seed + 5) * 5, seed);
  sandstone(g, x + 17, y + 11, 6 + hash(seed + 6) * 3, seed + 1);
  if (hash(seed + 7) > 0.4) sandstone(g, x - 15, y + 13, 5 + hash(seed + 8) * 2, seed + 2);
  g.fillStyle(0xb07a4a, 1);
  g.fillCircle(x + 26, y - 6, 2);
  g.fillCircle(x - 20, y - 4, 1.6);
};

// Date palm from above: dusty fronds with pale midribs, orange date clusters and a long trunk shadow.
const drawDatePalm = (s, x, y, seed, t, k = 1) => {
  const g = s.g;
  const n = 9;
  const sw = Math.sin(t * 1.1 + seed) * 0.05;
  const sx = x + 26 * k;
  const sy = y + 34 * k;
  g.lineStyle(5 * k, 0x000000, 0.13);
  g.lineBetween(x + 2, y + 3, sx, sy);
  g.fillStyle(0x000000, 0.12);
  for (let i = 0; i < n; i += 2) g.fillPoints(leafPts(sx, sy, (i / n) * TAU + seed, 30 * k, 7 * k, 4), true);
  for (let i = 0; i < n; i++) {
    const a = (i / n) * TAU + seed + sw * (i % 2 ? 1 : -1);
    const len = (30 + hash(seed + i) * 7) * k;
    g.fillStyle(0x3e6a28, 1);
    g.fillPoints(leafPts(x, y, a, len, 7.5 * k, 6), true);
    g.fillStyle(0x64963c, 1);
    g.fillPoints(leafPts(x, y, a - 0.06, len * 0.9, 4 * k, 6), true);
    g.lineStyle(1.1, 0xc8c88a, 0.6);
    g.lineBetween(x, y, x + Math.cos(a) * len * 0.85, y + Math.sin(a) * len * 0.85);
  }
  for (let i = 0; i < 3; i++) {
    const a = (i / 3) * TAU + seed * 2;
    const dx = x + Math.cos(a) * 6 * k;
    const dy = y + Math.sin(a) * 6 * k;
    g.fillStyle(0xb85a20, 1);
    g.fillCircle(dx + 1, dy + 1, 3.4 * k);
    g.fillStyle(0xe0862e, 1);
    g.fillCircle(dx, dy, 2.6 * k);
    g.fillCircle(dx + 2.5 * k, dy - 1, 1.8 * k);
  }
  g.fillStyle(0x7a5a34, 1);
  g.fillCircle(x, y, 4.5 * k);
  g.fillStyle(0x9a7448, 1);
  g.fillCircle(x - 1, y - 1, 2.2 * k);
};

const drawFlora = (s, x, y, seed, t) => {
  const f = s.roll(seed, 91);
  if (f > 0.8) drawSaguaro(s, x, y, seed);
  else if (f > 0.67) drawBarrel(s, x, y, seed);
  else if (f > 0.54) drawPrickly(s, x, y, seed, t);
  else if (f > 0.43) drawAgave(s, x, y, seed, t);
  else if (f > 0.32) drawBrittlebush(s, x, y, seed, t);
  else if (f > 0.22) drawOcotillo(s, x, y, seed, t);
  else if (f > 0.1) drawTufts(s, x, y, seed, t);
  else drawRocks(s, x, y, seed);
};

// ---------------------------------------------------------------- props

// Tumbleweed bouncing back and forth in the wind, kicking up little dust puffs.
const drawTumbleweed = (s, x, y, seed, t) => {
  const g = s.g;
  const r = 12 + hash(seed + 5) * 5;
  const ph = t * 0.6 + seed;
  const o = Math.sin(ph) * 30;
  const dir = Math.cos(ph) >= 0 ? 1 : -1;
  const tx = x + o;
  const ty = y + Math.sin(ph * 0.7) * 8;
  const hop = Math.abs(Math.sin(t * 2.4 + seed)) * 4;
  const rot = o / r;
  g.fillStyle(0x000000, 0.16 - hop * 0.012);
  g.fillEllipse(tx + 4, ty + r * 0.55, r * 2.1, r * 1.1, 12);
  for (let i = 0; i < 3; i++) {
    const f = (t * 1.6 + i / 3) % 1;
    g.fillStyle(0xf0d29a, 0.32 * (1 - f));
    g.fillCircle(tx - dir * (r * 0.6 + f * 22), ty + r * 0.4 - f * 6, 2.5 + f * 5);
  }
  const by = ty - hop;
  g.fillStyle(0xb08850, 0.35);
  g.fillCircle(tx, by, r);
  for (let i = 0; i < 9; i++) {
    const a = rot + i * 0.7 + seed;
    const b = a + 2.1 + hash(seed + i) * 0.8;
    g.lineStyle(1.3, i % 3 ? 0x8a6a3a : 0xd8b878, 0.95);
    g.lineBetween(tx + Math.cos(a) * r, by + Math.sin(a) * r, tx + Math.cos(b) * r, by + Math.sin(b) * r);
  }
  g.lineStyle(1.6, 0x9a7444, 0.9);
  g.strokeCircle(tx, by, r);
  g.lineStyle(1.1, 0xe2c48a, 0.7);
  g.strokeCircle(tx - 1, by - 1, r * 0.55);
};

// Bleached longhorn skull with a scattered ribcage; a circling vulture's shadow drifts over it.
const drawSkull = (s, x, y, seed, t) => {
  const g = s.g;
  const a = hash(seed + 4) * TAU;
  const P = tf(x, y, a);
  const S = tf(x + 3, y + 4, a);
  g.fillStyle(0x000000, 0.16);
  g.fillPoints(ell(S, 0, 0, 10, 9), true);
  g.fillPoints(ell(S, 13, 0, 10, 6), true);
  const horn = (Q, sd, col, w0, al = 1) => {
    const pts = [[-3, sd * 7], [-7, sd * 13], [-9, sd * 20], [-6, sd * 27], [0, sd * 31]].map(([u, v]) => Q(u, v));
    for (let j = 0; j < pts.length - 1; j++) {
      const w = w0 * (1 - j / (pts.length - 1)) + 1;
      const c = al < 1 ? col : j === pts.length - 2 ? 0x6a5a48 : col;
      g.lineStyle(w, c, al);
      g.lineBetween(pts[j].x, pts[j].y, pts[j + 1].x, pts[j + 1].y);
      if (al < 1) continue;
      g.fillStyle(c, 1);
      g.fillCircle(pts[j + 1].x, pts[j + 1].y, w / 2);
    }
  };
  for (const sd of [-1, 1]) horn(S, sd, 0x000000, 4, 0.14);
  for (const sd of [-1, 1]) horn(P, sd, 0xe2d6b8, 5);
  g.fillStyle(0xd8ccb0, 1);
  g.fillPoints(ell(P, 0.5, 0.8, 10, 9.5), true);
  g.fillPoints(ell(P, 13.5, 0.8, 10, 6.2), true);
  g.fillStyle(BONE, 1);
  g.fillPoints(ell(P, 0, 0, 9.5, 9), true);
  g.fillPoints(ell(P, 13, 0, 9.5, 5.8), true);
  g.fillStyle(0x3a2a1e, 1);
  for (const sd of [-1, 1]) {
    g.fillPoints(ell(P, 4, sd * 5, 3.2, 2.6, 8), true);
    g.fillPoints(ell(P, 20, sd * 2, 1.8, 1, 6), true);
  }
  g.lineStyle(1, 0x9a8a6a, 0.7);
  const c0 = P(-6, -2);
  const c1 = P(-1, 1);
  const c2 = P(2, -1);
  g.lineBetween(c0.x, c0.y, c1.x, c1.y);
  g.lineBetween(c1.x, c1.y, c2.x, c2.y);
  // Spine and ribs a little way off.
  const R = tf(x, y, a + Math.PI * 0.85);
  for (let i = 0; i < 6; i++) {
    const p = R(22 + i * 6, 6);
    g.fillStyle(0x000000, 0.14);
    g.fillCircle(p.x + 2, p.y + 3, 2.6);
    g.fillStyle(BONE, 1);
    g.fillCircle(p.x, p.y, 2.4);
  }
  for (let i = 0; i < 4; i++) {
    for (const sd of [-1, 1]) {
      if (hash(seed + i * 3 + sd) < 0.25) continue;
      const pts = [];
      for (let j = 0; j <= 4; j++) {
        const f = j / 4;
        pts.push(R(26 + i * 7 + f * 5, 6 + sd * (2 + Math.sin(f * 2.4) * 13)));
      }
      g.lineStyle(3, 0x000000, 0.12);
      g.strokePoints(shift(pts, 2, 3));
      g.lineStyle(2.2, 0xece0c4, 1);
      g.strokePoints(pts);
    }
  }
  const va = t * 0.5 + seed;
  const vx = x + 10 + Math.cos(va) * 46;
  const vy = y + 10 + Math.sin(va) * 32;
  const V = tf(vx, vy, va + Math.PI / 2);
  g.fillStyle(0x000000, 0.08);
  g.fillPoints(poly(V, [[6, 0], [-2, -22], [-6, -21], [-4, 0]]), true);
  g.fillPoints(poly(V, [[6, 0], [-2, 22], [-6, 21], [-4, 0]]), true);
  g.fillPoints(poly(V, [[-4, -3], [-14, -5], [-14, 5], [-4, 3]]), true);
};

// Wind-carved sandstone boulders with desert varnish streaks; sometimes a chuckwalla does push-ups on top.
const drawBoulders = (s, x, y, seed, t) => {
  const g = s.g;
  const r = 19 + hash(seed + 5) * 8;
  const parts = [[0, 0, r], [r * 0.85, r * 0.55, r * 0.62], [-r * 0.75, r * 0.6, r * 0.5]];
  if (hash(seed + 6) > 0.5) parts.push([r * 0.2, -r * 0.85, r * 0.45]);
  g.fillStyle(0x000000, 0.17);
  for (const [px, py, pr] of parts) g.fillEllipse(x + px + 7, y + py + 9, pr * 2.2, pr * 1.9, 16);
  parts.sort((p, q) => p[1] - q[1]);
  parts.forEach(([px, py, pr], i) => {
    const bx = x + px;
    const by = y + py;
    g.fillStyle(0x8e5430, 1);
    g.fillEllipse(bx + 1.5, by + 2, pr * 2.1, pr * 1.85, 16);
    g.fillStyle(ROCK[(i + Math.floor(hash(seed) * 3)) % 3], 1);
    g.fillEllipse(bx, by, pr * 2, pr * 1.75, 16);
    g.fillStyle(0xe4a86c, 1);
    g.fillEllipse(bx - pr * 0.25, by - pr * 0.3, pr * 1.15, pr * 0.85, 14);
    g.fillStyle(0xf2c48e, 0.9);
    g.fillEllipse(bx - pr * 0.38, by - pr * 0.42, pr * 0.5, pr * 0.32, 10);
    g.lineStyle(1.3, 0x8e5430, 0.45);
    for (let j = 0; j < 3; j++) {
      const oy = (j - 0.6) * pr * 0.38;
      const hw = Math.sqrt(Math.max(0, 1 - (oy / (pr * 0.85)) ** 2)) * pr * 0.92;
      const pts = [];
      for (let m = 0; m <= 5; m++) {
        const u = -hw + (2 * hw * m) / 5;
        pts.push({ x: bx + u, y: by + oy + Math.sin(u * 0.25 + seed + j) * 1.5 });
      }
      g.strokePoints(pts);
    }
    g.lineStyle(1.6, 0x5a321e, 0.3);
    for (let j = 0; j < 3; j++) {
      const vx = bx + (hash(seed + i * 4 + j) - 0.3) * pr;
      g.lineBetween(vx, by + pr * 0.25, vx + 1, by + pr * 0.7);
    }
  });
  if (hash(seed + 8) > 0.5) {
    const up = Math.max(0, Math.sin(t * 4 + seed)) ** 2;
    const lx = x - r * 0.15;
    const ly = y - r * 0.2;
    g.fillStyle(0x000000, 0.18);
    g.fillEllipse(lx + 2 + up, ly + 3 + up, 16, 7, 10);
    g.lineStyle(2.2, 0xb0582a, 1);
    g.lineBetween(lx - 6, ly, lx - 15, ly + 3);
    g.lineStyle(1.8, 0x2e2420, 1);
    for (const e of [-1, 1]) {
      g.lineBetween(lx + 4, ly, lx + 6, ly + e * 5);
      g.lineBetween(lx - 4, ly, lx - 6, ly + e * 5);
    }
    g.fillStyle(0x3a2e28, 1);
    g.fillEllipse(lx, ly - up, 15, 7 + up, 10);
    g.fillStyle(0x4a3c34, 1);
    g.fillEllipse(lx + 8, ly - up * 1.5, 6, 5, 8);
    g.fillStyle(0xc8662e, 0.9);
    g.fillEllipse(lx - 3, ly - up, 6, 4, 8);
  }
};

// Wreck of an old pioneer wagon: broken boards, a spoked wheel and a second wheel half buried in sand.
const drawWagon = (s, x, y, seed) => {
  const g = s.g;
  const a = (hash(seed + 4) - 0.5) * 1.2;
  for (let i = 0; i < 4; i++) {
    const P = tf(x - 6 + i * 3, y - 14 + i * 9, a + (hash(seed + i) - 0.5) * 0.5);
    const l = 22 + hash(seed + i * 2) * 14;
    g.fillStyle(0x000000, 0.16);
    g.fillPoints(shift(quad(P, -l, -3.5, l, 3.5), 3, 4), true);
    g.fillStyle(i % 2 ? 0x8a6a46 : 0x9e7c52, 1);
    g.fillPoints(quad(P, -l, -3.5, l, 3.5), true);
    g.lineStyle(1, 0x5e4428, 0.6);
    const g0 = P(-l + 3, -1);
    const g1 = P(l - 6, 0);
    g.lineBetween(g0.x, g0.y, g1.x, g1.y);
    g.fillStyle(0x3a3634, 1);
    const n0 = P(-l + 3, 0);
    const n1 = P(l - 3, 0);
    g.fillCircle(n0.x, n0.y, 1);
    g.fillCircle(n1.x, n1.y, 1);
  }
  const wheel = (wx, wy, R, buried) => {
    g.fillStyle(0x000000, 0.17);
    g.fillEllipse(wx + 4, wy + 5, R * 2.1, R * 2, 18);
    g.lineStyle(3.5, 0x8a6440, 1);
    g.strokeCircle(wx, wy, R - 1.5);
    g.lineStyle(1.6, 0x4a3a32, 1);
    g.strokeCircle(wx, wy, R);
    g.lineStyle(2, 0x9a7448, 1);
    for (let i = 0; i < 10; i++) {
      const sa = (i / 10) * TAU + seed;
      g.lineBetween(wx + Math.cos(sa) * 4, wy + Math.sin(sa) * 4, wx + Math.cos(sa) * (R - 3), wy + Math.sin(sa) * (R - 3));
    }
    g.fillStyle(0x6a4a2e, 1);
    g.fillCircle(wx, wy, 4.5);
    g.fillStyle(0x4a4440, 1);
    g.fillCircle(wx, wy, 2.2);
    if (buried) {
      g.fillStyle(0xe2ac5c, 1);
      g.fillEllipse(wx + R * 0.6, wy + R * 0.55, R * 1.9, R * 1.2, 14);
      g.fillStyle(0xf2c880, 1);
      g.fillEllipse(wx + R * 0.45, wy + R * 0.35, R * 1.2, R * 0.6, 12);
    }
  };
  wheel(x + 14, y - 2, 17, true);
  if (hash(seed + 9) > 0.4) wheel(x - 22, y + 22, 13, false);
};

// Abandoned army jeep, sun-faded and rusting, with sand piled against it and blown into the cabin.
const drawJeep = (s, x, y, seed) => {
  const g = s.g;
  const a = -Math.PI / 2 + (hash(seed + 4) - 0.5) * 0.9;
  const P = tf(x, y, a);
  const S = tf(x + 6, y + 7, a);
  g.fillStyle(0x000000, 0.2);
  g.fillPoints(quad(S, -34, -19, 34, 19), true);
  g.fillStyle(0x2a2624, 1);
  for (const u of [-21, 20]) {
    for (const sd of [-1, 1]) g.fillPoints(quad(P, u - 7, sd * 13, u + 7, sd * 19.5), true);
  }
  g.fillStyle(0x6e6840, 1);
  g.fillPoints(quad(P, -33, -16, 33, 16), true);
  g.fillStyle(0x8c8452, 1);
  g.fillPoints(quad(P, -32, -15, 32, 15), true);
  g.fillStyle(0x7e7648, 1);
  for (const sd of [-1, 1]) g.fillPoints(quad(P, 12, sd * 12, 28, sd * 17), true);
  g.fillStyle(0x9c945e, 1);
  g.fillPoints(quad(P, 10, -12, 31, 12), true);
  g.lineStyle(1, 0x5e5836, 0.7);
  for (let i = 0; i < 4; i++) {
    const p0 = P(14 + i * 3, -6);
    const p1 = P(14 + i * 3, 6);
    g.lineBetween(p0.x, p0.y, p1.x, p1.y);
  }
  g.fillStyle(0xe8e0c0, 0.35);
  g.fillPoints(ell(P, 24, 0, 4, 4, 8), true);
  g.fillStyle(0x3e3a2c, 1);
  g.fillPoints(quad(P, 31, -12, 34.5, 12), true);
  g.fillStyle(0xd8d0b0, 1);
  g.fillPoints(ell(P, 33, -9, 1.8, 2.6, 8), true);
  g.fillStyle(0x2a2624, 1);
  g.fillPoints(ell(P, 33, 9, 1.8, 2.6, 8), true);
  g.fillStyle(0xa0522d, 0.85);
  g.fillPoints(ell(P, 18, 7, 4, 3, 8), true);
  g.fillPoints(ell(P, -26, -11, 5, 3, 8), true);
  g.fillStyle(0x7a3a1e, 0.8);
  g.fillPoints(ell(P, 27, -5, 2.5, 2, 6), true);
  g.fillPoints(ell(P, -14, 13, 4, 2, 6), true);
  g.fillStyle(0x4a4434, 1);
  g.fillPoints(quad(P, -26, -12.5, 6, 12.5), true);
  g.fillStyle(0x6a4a34, 1);
  g.fillPoints(quad(P, -6, -11, 2, -2), true);
  g.fillPoints(quad(P, -6, 2, 2, 11), true);
  g.fillPoints(quad(P, -24, -11, -16, 11), true);
  g.fillStyle(0xc8b088, 0.9);
  g.fillPoints(ell(P, -2, -6, 2.5, 2, 6), true);
  g.lineStyle(1.8, 0x1e1c18, 1);
  const sw = P(5, -6.5);
  g.strokeCircle(sw.x, sw.y, 3.6);
  g.fillStyle(0xe4b064, 1);
  g.fillPoints(ell(P, -13, 5, 10, 7, 10), true);
  g.fillPoints(ell(P, -20, -6, 5, 4, 8), true);
  g.fillStyle(0x58543a, 1);
  g.fillPoints(quad(P, 6, -16, 10, 16), true);
  g.fillStyle(0x9cc0c8, 0.55);
  g.fillPoints(quad(P, 7, -14, 9, 14), true);
  g.lineStyle(0.8, 0xffffff, 0.8);
  const k0 = P(8, -3);
  const k1 = P(8, 6);
  g.lineBetween(k0.x, k0.y, k1.x, k1.y);
  const sp = P(-35, 0);
  g.fillStyle(0x2a2624, 1);
  g.fillCircle(sp.x, sp.y, 7.5);
  g.fillStyle(0x5a5650, 1);
  g.fillCircle(sp.x, sp.y, 3);
  g.fillStyle(0xdda456, 1);
  g.fillPoints(ell(P, 23, -21, 16, 9, 12), true);
  g.fillPoints(ell(P, -21, 22, 12, 7, 10), true);
  g.fillStyle(0xf2c880, 1);
  g.fillPoints(ell(P, 22, -23, 10, 4.5, 10), true);
  g.fillPoints(ell(P, -22, 23, 7, 3, 8), true);
};

// Stone well with a wooden windlass, swinging bucket, clay jars and a watering trough.
const drawWell = (s, x, y, seed, t) => {
  const g = s.g;
  g.fillStyle(0x000000, 0.18);
  g.fillCircle(x + 5, y + 7, 22);
  g.fillRect(x - 38, y + 18, 28, 12);
  g.fillStyle(0x8a7a64, 1);
  g.fillRect(x - 42, y + 12, 28, 12);
  g.fillStyle(0x4a8a90, 1);
  g.fillRect(x - 39, y + 15, 22, 6);
  g.fillStyle(0xbfe8e8, 0.7);
  g.fillRect(x - 36 + Math.sin(t * 1.4) * 3, y + 16, 7, 1.5);
  for (let i = 0; i < 10; i++) {
    const a = (i / 10) * TAU;
    const px = x + Math.cos(a) * 16;
    const py = y + Math.sin(a) * 16;
    g.fillStyle(0x8e6a48, 1);
    g.fillCircle(px + 1, py + 1.5, 6);
    g.fillStyle(i % 2 ? 0xc8a478 : 0xb08a62, 1);
    g.fillCircle(px, py, 5.6);
    g.fillStyle(0xe0c49a, 1);
    g.fillCircle(px - 1.5, py - 1.5, 2.2);
  }
  g.fillStyle(0x1e2a2a, 1);
  g.fillCircle(x, y, 11);
  g.fillStyle(0x2f5a5a, 1);
  g.fillCircle(x + 1, y + 1, 8);
  g.fillStyle(0xbfe8e8, 0.7);
  g.fillEllipse(x - 2 + Math.sin(t * 1.2 + seed) * 2, y - 2, 4, 1.6, 6);
  g.lineStyle(4, 0x000000, 0.15);
  g.lineBetween(x - 16, y + 8, x + 28, y + 8);
  for (const e of [-1, 1]) {
    g.fillStyle(0x000000, 0.18);
    g.fillCircle(x + e * 22 + 3, y + 4, 3.8);
    g.fillStyle(0x6a4a2e, 1);
    g.fillCircle(x + e * 22, y, 3.8);
  }
  g.lineStyle(4, 0x7a5634, 1);
  g.lineBetween(x - 22, y, x + 22, y);
  g.lineStyle(1.5, 0xa07a4a, 1);
  g.lineBetween(x - 21, y - 1.2, x + 21, y - 1.2);
  const bx = x + Math.sin(t * 1.5 + seed) * 3;
  g.lineStyle(1, 0xd8c8a0, 1);
  g.lineBetween(x, y, bx, y + 5);
  g.fillStyle(0x6a4a2e, 1);
  g.fillCircle(bx, y + 6, 4.5);
  g.fillStyle(0x3a6a6a, 1);
  g.fillCircle(bx, y + 6, 3);
  for (const [px, py, r] of [[28, 16, 6], [20, 27, 5]]) {
    g.fillStyle(0x000000, 0.16);
    g.fillCircle(x + px + 3, y + py + 4, r);
    g.fillStyle(0xb0603a, 1);
    g.fillCircle(x + px, y + py, r);
    g.fillStyle(0xd0845a, 1);
    g.fillCircle(x + px - r * 0.3, y + py - r * 0.3, r * 0.45);
    g.fillStyle(0x5a2a1a, 1);
    g.fillCircle(x + px, y + py, r * 0.42);
  }
};

// Small campfire in a stone ring: flickering flame, glow that grows at dusk, and curling smoke.
const campfire = (s, fx, fy, seed, t) => {
  const g = s.g;
  const dusk = s.duskF();
  g.fillStyle(0xffa040, 0.1 + 0.22 * dusk);
  g.fillCircle(fx, fy, 22 + Math.sin(t * 9 + seed) * 1.5);
  for (let i = 0; i < 7; i++) {
    const a = (i / 7) * TAU;
    g.fillStyle(0x6e625a, 1);
    g.fillCircle(fx + Math.cos(a) * 8 + 0.6, fy + Math.sin(a) * 8 + 0.8, 2.8);
    g.fillStyle(0x9a8e84, 1);
    g.fillCircle(fx + Math.cos(a) * 8, fy + Math.sin(a) * 8, 2.5);
  }
  g.fillStyle(0x2a2220, 1);
  g.fillCircle(fx, fy, 5.5);
  g.lineStyle(2.6, 0x5a3a22, 1);
  g.lineBetween(fx - 6, fy - 3, fx + 6, fy + 3);
  g.lineBetween(fx - 5, fy + 4, fx + 5, fy - 4);
  const fl = 1 + Math.sin(t * 13 + seed) * 0.15 + Math.sin(t * 7.3) * 0.1;
  g.fillStyle(0xe8501e, 0.95);
  g.fillEllipse(fx, fy - 1, 9 * fl, 10 * fl, 10);
  g.fillStyle(0xf8a02a, 1);
  g.fillEllipse(fx, fy - 1.5, 6 * fl, 7 * fl, 10);
  g.fillStyle(0xffe680, 1);
  g.fillEllipse(fx, fy - 1, 3, 3.6 * fl, 8);
  for (let i = 0; i < 3; i++) {
    const f = (t * 0.35 + i / 3 + seed) % 1;
    g.fillStyle(0xd8d0c4, 0.28 * (1 - f));
    g.fillCircle(fx + Math.sin(f * 5 + i) * 6 + f * 14, fy - 6 - f * 44, 4 + f * 9);
  }
};

// Bedouin tent: striped goat-hair roof on three poles, guy ropes, a carpet laid out in front with tea, and a campfire.
const drawTent = (s, x, y, seed, t, side) => {
  const g = s.g;
  const dusk = s.duskF();
  const w = 88;
  const h = 58;
  const x0 = x - w / 2;
  const y0 = y - h / 2 - 8;
  const ry = y0 + h * 0.42;
  g.fillStyle(0x000000, 0.2);
  g.fillRect(x0 + 9, y0 + 11, w, h);
  g.lineStyle(1, 0xe0d0a8, 0.85);
  const ropes = [[x0 - 12, y0 - 8, x0 + 3, y0 + 3], [x0 + w + 12, y0 - 8, x0 + w - 3, y0 + 3], [x0 + w * 0.2, y0 - 17, x0 + w * 0.2, y0 + 1], [x0 + w * 0.8, y0 - 17, x0 + w * 0.8, y0 + 1], [x0 - 15, y0 + h + 3, x0 + 2, y0 + h - 4], [x0 + w + 15, y0 + h + 3, x0 + w - 2, y0 + h - 4]];
  for (const [sx, sy, ax, ay] of ropes) g.lineBetween(ax, ay, sx, sy);
  g.fillStyle(0x6a4a2e, 1);
  for (const [sx, sy] of ropes) g.fillCircle(sx, sy, 1.8);
  g.fillStyle(0x433830, 1);
  g.fillRect(x0, y0, w, ry - y0);
  g.fillStyle(0x2c2420, 1);
  g.fillRect(x0, ry, w, y0 + h - ry);
  for (const [f, c, al] of [[0.1, 0xe8dcc0, 0.85], [0.22, 0xa8302a, 0.9], [0.3, 0xe8dcc0, 0.5], [0.6, 0xe8dcc0, 0.45], [0.74, 0xa8302a, 0.75], [0.86, 0xe8dcc0, 0.4]]) {
    g.fillStyle(c, al);
    g.fillRect(x0, y0 + h * f, w, 2.4);
  }
  g.lineStyle(1, 0x15110e, 0.35);
  for (let i = 1; i < 6; i++) g.lineBetween(x0 + (i * w) / 6, y0, x0 + (i * w) / 6, y0 + h);
  g.fillStyle(0xffffff, 0.06);
  g.fillRect(x0, y0, w, (ry - y0) * 0.5);
  g.lineStyle(2.5, 0x5a4c40, 1);
  g.lineBetween(x0 + 2, ry, x0 + w - 2, ry);
  for (let i = 0; i < 3; i++) {
    const px = x0 + w * (0.2 + 0.3 * i);
    g.fillStyle(0x5e5046, 1);
    g.fillCircle(px, ry, 4.5);
    g.fillStyle(0x86766a, 1);
    g.fillCircle(px - 1, ry - 1.2, 2);
  }
  for (let i = 0; i * 6 < w; i++) {
    g.fillStyle(i % 2 ? 0xa8302a : 0xe8dcc0, 1);
    g.fillTriangle(x0 + i * 6, y0 + h, x0 + i * 6 + 6, y0 + h, x0 + i * 6 + 3, y0 + h + 4.5);
  }
  // Lantern hanging at the entrance.
  const lx = x0 + w * 0.5;
  const ly = y0 + h + 2;
  g.fillStyle(0xffc870, 0.08 + 0.3 * dusk);
  g.fillCircle(lx, ly, 16);
  g.fillStyle(0xc89a3a, 1);
  g.fillCircle(lx, ly, 2.6);
  g.fillStyle(0xfff0b0, 0.6 + 0.4 * dusk);
  g.fillCircle(lx, ly, 1.3);
  // Carpet with tea.
  const cx = x + side * 6;
  const cy = y0 + h + 19;
  g.fillStyle(0x000000, 0.14);
  g.fillRect(cx - 21 + 3, cy - 11 + 3, 42, 23);
  g.fillStyle(0xd8a03a, 1);
  g.fillRect(cx - 21, cy - 11, 42, 23);
  g.fillStyle(0xa02828, 1);
  g.fillRect(cx - 18, cy - 8, 36, 17);
  g.fillStyle(0x24447e, 1);
  g.fillTriangle(cx - 12, cy + 0.5, cx, cy - 6, cx + 12, cy + 0.5);
  g.fillTriangle(cx - 12, cy + 0.5, cx, cy + 7, cx + 12, cy + 0.5);
  g.fillStyle(0xe8c050, 1);
  g.fillTriangle(cx - 5, cy + 0.5, cx, cy - 2.5, cx + 5, cy + 0.5);
  g.fillTriangle(cx - 5, cy + 0.5, cx, cy + 3.5, cx + 5, cy + 0.5);
  g.lineStyle(1, 0xf2e2c0, 0.9);
  for (let i = 0; i < 7; i++) {
    g.lineBetween(cx - 21 + i * 7 + 1, cy - 11, cx - 21 + i * 7 + 1, cy - 14);
    g.lineBetween(cx - 21 + i * 7 + 1, cy + 12, cx - 21 + i * 7 + 1, cy + 15);
  }
  for (const [ox, oy, c] of [[-24, -4, 0x6a2a6a], [24, -4, 0x2a7a6a]]) {
    g.fillStyle(0x000000, 0.15);
    g.fillEllipse(cx + ox + 2, cy + oy + 2, 12, 9, 10);
    g.fillStyle(c, 1);
    g.fillEllipse(cx + ox, cy + oy, 12, 9, 10);
    g.fillStyle(0xffffff, 0.2);
    g.fillEllipse(cx + ox - 2, cy + oy - 2, 5, 3, 8);
  }
  g.fillStyle(0xc8a040, 1);
  g.fillCircle(cx - 4, cy + 4, 3.6);
  g.lineStyle(1.4, 0xc8a040, 1);
  g.lineBetween(cx - 1, cy + 3, cx + 3, cy + 1);
  g.fillStyle(0xf2d070, 1);
  g.fillCircle(cx - 5, cy + 3, 1.2);
  for (let i = 0; i < 2; i++) {
    g.fillStyle(0xc8e8e0, 0.85);
    g.fillCircle(cx + 6 + i * 5, cy + 5, 1.9);
    g.fillStyle(0xc0601e, 1);
    g.fillCircle(cx + 6 + i * 5, cy + 5, 1.1);
  }
  campfire(s, x - side * (w / 2 + 6), y0 + h + 22, seed, t);
};

// Camel seen from above, heading along local +u; `load` picks the lead rider, saddle bags or a rolled carpet.
const drawCamel = (s, cx, cy, hd, t, load, rest = false) => {
  const g = s.g;
  const P = tf(cx, cy, hd);
  const S = tf(cx + 5, cy + 6, hd);
  g.fillStyle(0x000000, 0.16);
  g.fillPoints(ell(S, 0, 0, 17, 9.5), true);
  g.fillPoints(capsule(S, 12, 24, 0, 3.5), true);
  g.fillPoints(ell(S, 27, 0, 5, 3.6, 8), true);
  if (!rest) {
    for (const [u, v, ph] of [[10, -6, 0], [10, 6, Math.PI], [-10, -6, Math.PI], [-10, 6, 0]]) {
      const sw = Math.sin(t * 5 + ph) * 4;
      const a = P(u, v * 0.9);
      const b = P(u + sw, v * 1.7);
      g.lineStyle(2.6, 0xa8784a, 1);
      g.lineBetween(a.x, a.y, b.x, b.y);
      g.fillStyle(0x6a4a2e, 1);
      g.fillCircle(b.x, b.y, 1.8);
    }
  } else {
    g.fillStyle(0xa8784a, 1);
    for (const [u, v] of [[11, -9], [11, 9], [-9, -9], [-9, 9]]) g.fillPoints(ell(P, u, v, 5, 2.6, 8), true);
  }
  const bob = rest ? 0 : Math.sin(t * 5) * 1.2;
  const tl = P(-21, Math.sin(t * 3) * 2.5);
  const tb = P(-16, 0);
  g.lineStyle(1.6, 0x8a6038, 1);
  g.lineBetween(tb.x, tb.y, tl.x, tl.y);
  g.fillStyle(0xa8784a, 1);
  g.fillPoints(shift(ell(P, 0, 0, 16.5, 9), 1, 1.5), true);
  g.fillStyle(CAMEL, 1);
  g.fillPoints(ell(P, 0, 0, 16, 8.5), true);
  g.fillPoints(capsule(P, 12, 22 + bob, rest ? 2 : 0, 3.6), true);
  g.fillStyle(0xc08a52, 1);
  g.fillPoints(ell(P, 26 + bob, rest ? 3 : 0, 5.5, 3.8, 10), true);
  g.fillStyle(0xa87848, 1);
  g.fillPoints(ell(P, 30 + bob, rest ? 3 : 0, 2.6, 3, 8), true);
  g.fillStyle(0x6a4a2e, 1);
  for (const sd of [-1, 1]) {
    const e = P(23 + bob, (rest ? 3 : 0) + sd * 3.2);
    g.fillCircle(e.x, e.y, 1.2);
  }
  if (load === 'rider') {
    g.fillStyle(0x8a2420, 1);
    g.fillPoints(quad(P, -9, -10.5, 9, 10.5), true);
    g.fillStyle(0xe8dcc0, 1);
    g.fillPoints(quad(P, -9, -10.5, -6, 10.5), true);
    g.fillPoints(quad(P, 6, -10.5, 9, 10.5), true);
    g.fillStyle(0xd8a03a, 1);
    for (const sd of [-1, 1]) {
      for (let i = 0; i < 4; i++) {
        const q = P(-7 + i * 4.6, sd * 12);
        g.fillCircle(q.x, q.y, 1.1);
      }
    }
    const r = P(-1, 0);
    g.fillStyle(0x000000, 0.2);
    g.fillCircle(r.x + 3, r.y + 3, 6.5);
    g.fillStyle(0x2a4a8a, 1);
    g.fillPoints(ell(P, -1, 0, 5, 7.5, 10), true);
    g.fillStyle(0x3a64a8, 1);
    g.fillPoints(ell(P, -2, -1, 2.5, 4, 8), true);
    g.fillStyle(0xf2eee2, 1);
    g.fillCircle(r.x, r.y, 3.8);
    g.lineStyle(1.2, 0x2a2a2a, 1);
    g.strokeCircle(r.x, r.y, 2.6);
  } else if (load === 'bags') {
    for (const sd of [-1, 1]) {
      g.fillStyle(0x7a4a2a, 1);
      g.fillPoints(ell(P, -2, sd * 9.5, 6.5, 4, 10), true);
      g.fillStyle(0xa8302a, 1);
      g.fillPoints(quad(P, -3.5, sd * 7, -0.5, sd * 13), true);
    }
    g.fillStyle(0xdcae74, 1);
    g.fillPoints(ell(P, -1, 0, 7, 5.5, 10), true);
    g.lineStyle(1.6, 0x5a3a22, 1);
    const a = P(-1, -10);
    const b = P(-1, 10);
    g.lineBetween(a.x, a.y, b.x, b.y);
  } else if (load === 'roll') {
    g.fillStyle(0xdcae74, 1);
    g.fillPoints(ell(P, -1, 0, 7, 5.5, 10), true);
    g.fillStyle(0x000000, 0.18);
    g.fillPoints(quad(P, -5, -12, 1, 14), true);
    g.fillStyle(0x9a2a2a, 1);
    g.fillPoints(quad(P, -4, -13, 2, 13), true);
    g.fillStyle(0x2a4a8a, 1);
    for (const v of [-8, 0, 8]) g.fillPoints(quad(P, -4, v - 1.2, 2, v + 1.2), true);
    g.fillStyle(0xe8c050, 1);
    for (const v of [-13, 13]) g.fillPoints(ell(P, -1, v, 3, 1.4, 8), true);
  } else {
    g.fillStyle(0xdcae74, 1);
    g.fillPoints(ell(P, -1, 0, 8, 6, 10), true);
    g.fillStyle(0xecc890, 1);
    g.fillPoints(ell(P, -2.5, -1.5, 4, 3, 8), true);
  }
};

// Camel caravan plodding round a long loop on the bank: a robed rider leads, pack camels follow on ropes.
const drawCaravan = (s, x, y, seed, t, side) => {
  const L = 140;
  const R = 22;
  const per = 2 * L + 2 * Math.PI * R;
  const at = (p) => {
    p = ((p % per) + per) % per;
    if (p < L) return [x + R, y + L / 2 - p, -Math.PI / 2];
    p -= L;
    if (p < Math.PI * R) {
      const th = p / R;
      return [x + R * Math.cos(th), y - L / 2 - R * Math.sin(th), Math.atan2(-Math.cos(th), -Math.sin(th))];
    }
    p -= Math.PI * R;
    if (p < L) return [x - R, y - L / 2 + p, Math.PI / 2];
    p -= L;
    const th = p / R;
    return [x - R * Math.cos(th), y + L / 2 + R * Math.sin(th), Math.atan2(Math.cos(th), Math.sin(th))];
  };
  const n = 2 + (hash(seed + 6) > 0.4 ? 1 : 0) + (hash(seed + 7) > 0.7 ? 1 : 0);
  const p0 = t * 9 + hash(seed + 5) * per;
  const cam = [];
  for (let i = 0; i < n; i++) cam.push(at(p0 - i * 36));
  for (let i = n - 1; i >= 0; i--) {
    const [cx, cy, hd] = cam[i];
    drawCamel(s, cx, cy, hd, t + i * 0.7, i === 0 ? 'rider' : i % 2 ? 'bags' : 'roll');
  }
  const g = s.g;
  g.lineStyle(1, 0x5a3a22, 0.9);
  for (let i = 1; i < n; i++) {
    const [ax, ay, ah] = cam[i];
    const [bx, by, bh] = cam[i - 1];
    const h0 = tf(ax, ay, ah)(28, 0);
    const b0 = tf(bx, by, bh)(-15, 0);
    g.lineBetween(h0.x, h0.y, b0.x, b0.y);
  }
};

const reeds = (g, x, y, seed, t) => {
  for (let i = 0; i < 6; i++) {
    const a = -Math.PI / 2 + (i - 2.5) * 0.35 + (hash(seed + i) - 0.5) * 0.3;
    const l = 12 + hash(seed + i * 2) * 8;
    const sw = Math.sin(t * 1.8 + i + seed) * 1.5;
    const ex = x + Math.cos(a) * l + sw;
    const ey = y + Math.sin(a) * l * 0.8;
    g.lineStyle(1.6, i % 2 ? 0x5a7a30 : 0x7a9a40, 1);
    g.lineBetween(x, y, ex, ey);
    if (i % 2 === 0) {
      g.fillStyle(0x6a4228, 1);
      g.fillEllipse(ex, ey, 3, 5.5, 8);
    }
  }
};

const lotus = (g, x, y, seed, t, bloom) => {
  const r = 5 + hash(seed) * 3;
  const lx = x + Math.sin(t * 0.7 + seed) * 1.5;
  g.fillStyle(0x3f8a3a, 1);
  g.slice(lx, y, r, 0.4 + seed, 0.4 + seed + Math.PI * 1.8);
  g.fillPath();
  g.fillStyle(0x62b04a, 1);
  g.fillCircle(lx - 1.5, y - 1.5, r * 0.4);
  if (bloom) {
    g.fillStyle(0xf4a6c8, 1);
    for (let i = 0; i < 5; i++) g.fillCircle(lx + Math.cos(i * 1.257) * 2.2, y + Math.sin(i * 1.257) * 2.2, 1.8);
    g.fillStyle(0xffe066, 1);
    g.fillCircle(lx, y, 1.3);
  }
};

// Palm oasis: grassy ring around a turquoise spring with reeds, lotus pads, a resting camel and date palms.
const drawOasis = (s, x, y, seed, t, side) => {
  const g = s.g;
  g.fillStyle(0x000000, 0.06);
  g.fillEllipse(x + 4, y + 6, 104, 124, 24);
  g.fillStyle(0x6e9040, 1);
  g.fillEllipse(x, y, 100, 120, 24);
  g.fillStyle(0x8aa84a, 1);
  g.fillEllipse(x - 2, y - 2, 92, 112, 24);
  g.fillStyle(0xa2bc5a, 0.8);
  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * TAU + seed;
    g.fillCircle(x + Math.cos(a) * 40, y + Math.sin(a) * 50, 5 + hash(seed + i) * 3);
  }
  g.fillStyle(0xb88c50, 1);
  g.fillEllipse(x + 2, y + 2, 72, 92, 22);
  g.fillStyle(0x45b8c4, 1);
  g.fillEllipse(x + 2, y + 2, 62, 82, 22);
  g.fillStyle(0x2f9cb0, 1);
  g.fillEllipse(x + 4, y + 5, 38, 54, 20);
  for (let i = 0; i < 2; i++) {
    const f = (t * 0.3 + i / 2 + seed) % 1;
    g.lineStyle(1.5, 0xffffff, 0.4 * (1 - f));
    g.strokeEllipse(x + 4, y + 5, 10 + f * 44, 14 + f * 60);
  }
  g.fillStyle(0xe6fbff, 0.7);
  g.fillEllipse(x - 10 + Math.sin(t * 1.1) * 2, y - 18, 10, 2.5, 8);
  g.fillEllipse(x + 12 + Math.sin(t * 1.4 + 1) * 2, y + 14, 7, 2, 8);
  lotus(g, x - 12, y + 18, seed + 1, t, true);
  lotus(g, x - 6, y + 26, seed + 2, t, false);
  lotus(g, x + 14, y - 22, seed + 3, t, hash(seed + 4) > 0.5);
  reeds(g, x - side * 26, y - 30, seed + 5, t);
  reeds(g, x - side * 28, y + 24, seed + 6, t);
  reeds(g, x + side * 22, y + 38, seed + 7, t);
  if (hash(seed + 8) > 0.45) drawCamel(s, x - side * 30, y + 50, side > 0 ? 0.3 : Math.PI - 0.3, t, 'none', true);
  drawDatePalm(s, x + side * 34, y - 14, seed + 1, t, 1.05);
  drawDatePalm(s, x - side * 6, y - 56, seed + 2, t, 0.95);
  if (hash(seed + 9) > 0.35) drawDatePalm(s, x + side * 24, y + 46, seed + 3, t, 0.85);
};

// Felucca moored at the oasis pier: white hull with blue and red bands and its cream lateen sail furled on the yard.
const felucca = (s, x, y, seed, t, side) => {
  const g = s.g;
  const hull = (k, dx = 0, dy = 0) => [
    { x: x + dx, y: y - 34 * k + dy }, { x: x + 9 * k + dx, y: y - 18 * k + dy }, { x: x + 11 * k + dx, y: y + 8 * k + dy },
    { x: x + 8 * k + dx, y: y + 26 * k + dy }, { x: x + dx, y: y + 32 * k + dy }, { x: x - 8 * k + dx, y: y + 26 * k + dy },
    { x: x - 11 * k + dx, y: y + 8 * k + dy }, { x: x - 9 * k + dx, y: y - 18 * k + dy },
  ];
  g.fillStyle(0x000000, 0.2);
  g.fillPoints(hull(1, 4, 5), true);
  g.fillStyle(0x2a6ab0, 1);
  g.fillPoints(hull(1), true);
  g.fillStyle(0xf2eee2, 1);
  g.fillPoints(hull(0.9), true);
  g.fillStyle(0xc8402a, 1);
  g.fillPoints(hull(0.8), true);
  g.fillStyle(0x9a6e40, 1);
  g.fillPoints(hull(0.72), true);
  g.lineStyle(1, 0x6e4a26, 0.8);
  for (let i = -2; i <= 2; i++) g.lineBetween(x - 6, y + i * 9, x + 6, y + i * 9);
  const sw = Math.sin(t * 1.3 + seed) * 0.04;
  const a = 1.95 + sw;
  const yx = Math.cos(a) * 40;
  const yy = Math.sin(a) * 40;
  g.lineStyle(5, 0x000000, 0.15);
  g.lineBetween(x - yx + 6, y - yy + 7, x + yx + 6, y + yy + 7);
  g.lineStyle(6, 0xe2d6b4, 1);
  g.lineBetween(x - yx * 0.9, y - yy * 0.9, x + yx * 0.8, y + yy * 0.8);
  g.lineStyle(3.5, 0xf6eedc, 1);
  g.lineBetween(x - yx * 0.88, y - yy * 0.88 - 1, x + yx * 0.78, y + yy * 0.78 - 1);
  g.lineStyle(2, 0x7a5634, 1);
  g.lineBetween(x - yx, y - yy, x + yx, y + yy);
  g.lineStyle(1, 0xa88a5a, 0.9);
  for (let i = -3; i <= 3; i++) {
    const px = x + yx * i * 0.22;
    const py = y + yy * i * 0.22;
    g.lineBetween(px - 3, py - 1.5, px + 3, py + 1.5);
  }
  g.fillStyle(0x5a3a22, 1);
  g.fillCircle(x, y - 6, 2.6);
};

const pierExtra = (s, cx, y, seed, t, side) => {
  const g = s.g;
  lotus(g, cx - side * 18, y - 60, seed + 1, t, true);
  lotus(g, cx + side * 10, y + 70, seed + 2, t, false);
  reeds(g, cx - side * 40, y - 88, seed + 3, t);
  reeds(g, cx - side * 42, y + 92, seed + 4, t);
  drawDatePalm(s, cx + side * 52, y - 96, seed + 5, t, 1);
};

// ---------------------------------------------------------------- critters

// Scorpion scuttling off the road: eight legs, raised pincers and a tail curled over to one side.
const drawScorpion = (g, x, y, d, now, moving, seed) => {
  const amber = hash(seed + 6) > 0.5;
  const [col, dark, light] = amber ? [0xc8862e, 0x8a5418, 0xe8b058] : [0x4a3020, 0x2a1a10, 0x6e4a32];
  const hd = d > 0 ? 0 : Math.PI;
  const curl = hash(seed + 7) > 0.5 ? 1 : -1;
  const P = tf(x, y, hd);
  const S = tf(x + 3, y + 4, hd);
  g.fillStyle(0x000000, 0.16);
  g.fillPoints(ell(S, -2, 0, 13, 6.5), true);
  g.fillPoints(ell(S, -15, curl * 5, 6, 5, 8), true);
  g.lineStyle(1.3, dark, 1);
  for (let i = 0; i < 4; i++) {
    for (const sd of [-1, 1]) {
      const sw = moving ? Math.sin(now * 30 + i * 1.6 + (sd > 0 ? Math.PI : 0)) * 2.6 : Math.sin(now * 2 + i) * 0.4;
      const u = 4 - i * 3;
      const a = P(u, sd * 3);
      const b = P(u + 1.5 + sw * 0.4, sd * 8);
      const c = P(u - 2.5 + sw, sd * 12.5);
      g.lineBetween(a.x, a.y, b.x, b.y);
      g.lineBetween(b.x, b.y, c.x, c.y);
    }
  }
  for (const sd of [-1, 1]) {
    const pts = [P(6, sd * 2.5), P(10, sd * 7), P(15, sd * 7.5)].map((p) => p);
    g.lineStyle(2, col, 1);
    g.lineBetween(pts[0].x, pts[0].y, pts[1].x, pts[1].y);
    g.lineBetween(pts[1].x, pts[1].y, pts[2].x, pts[2].y);
    const nip = moving ? 0 : Math.max(0, Math.sin(now * 3 + sd)) * 0.8;
    g.fillStyle(col, 1);
    g.fillPoints(ell(P, 18, sd * 7.5, 4, 2.6, 8), true);
    g.lineStyle(1.2, dark, 1);
    const f0 = P(20.5, sd * (6.6 - nip));
    const f1 = P(24, sd * (6.4 - nip));
    const f2 = P(20.5, sd * (8.4 + nip));
    const f3 = P(23.5, sd * (8.6 + nip));
    g.lineBetween(f0.x, f0.y, f1.x, f1.y);
    g.lineBetween(f2.x, f2.y, f3.x, f3.y);
  }
  g.fillStyle(dark, 1);
  g.fillPoints(shift(ell(P, 0, 0, 11, 4.8, 12), 0.6, 0.8), true);
  for (let i = 0; i < 4; i++) {
    g.fillStyle(i % 2 ? col : light, 1);
    g.fillPoints(ell(P, -3 - i * 2.6, 0, 3.2, 4.4 - i * 0.3, 10), true);
  }
  g.fillStyle(col, 1);
  g.fillPoints(ell(P, 4, 0, 5, 4, 10), true);
  g.fillStyle(light, 1);
  g.fillPoints(ell(P, 4.5, -1, 2.2, 1.6, 8), true);
  const tail = [[-12, 0], [-16, curl * 1], [-19, curl * 3.5], [-19, curl * 7], [-16, curl * 9], [-12.5, curl * 8.5]];
  tail.forEach(([u, v], i) => {
    const p = P(u, v);
    g.fillStyle(dark, 1);
    g.fillCircle(p.x + 0.5, p.y + 0.6, 2.6 - i * 0.15);
    g.fillStyle(i % 2 ? col : light, 1);
    g.fillCircle(p.x, p.y, 2.3 - i * 0.15);
  });
  const st = P(-11, curl * 6.5);
  g.fillStyle(amber ? 0xd89a3a : 0x5a3a28, 1);
  g.fillCircle(st.x, st.y, 2.4);
  const tip = P(-9, curl * 5);
  g.lineStyle(1.3, 0x1a100a, 1);
  g.lineBetween(st.x, st.y, tip.x, tip.y);
};

// Sidewinding rattlesnake with diamond blotches, flicking its tongue.
const drawSnake = (g, x, y, d, now, moving, seed) => {
  const hd = d > 0 ? 0 : Math.PI;
  const P = tf(x, y, hd);
  const sp = moving ? 9 : 1.2;
  const pts = [];
  for (let i = 0; i < 15; i++) {
    const u = -i * 3.4;
    const v = Math.sin(now * sp - i * 0.55 + seed) * (2 + i * 0.32);
    const r = i < 9 ? 3.3 - Math.max(0, 2 - i) * 0.15 : 3.3 - (i - 8) * 0.32;
    pts.push({ p: P(u, v), r });
  }
  const S = tf(x + 3, y + 4, hd);
  g.fillStyle(0x000000, 0.14);
  g.fillPoints(ell(S, -22, 0, 27, 6, 14), true);
  for (let i = 14; i >= 0; i--) {
    const { p, r } = pts[i];
    if (i === 14) {
      g.fillStyle(0xd8c8a0, 1);
      g.fillCircle(p.x, p.y, 2);
      const q = pts[13].p;
      g.fillCircle((p.x + q.x) / 2, (p.y + q.y) / 2, 2.2);
      continue;
    }
    g.fillStyle(0x7a5232, 1);
    g.fillCircle(p.x + 0.5, p.y + 0.7, r + 0.5);
    g.fillStyle(0xb88a58, 1);
    g.fillCircle(p.x, p.y, r);
    if (i % 3 === 1 && i < 13) {
      g.fillStyle(0x5a3a1e, 1);
      g.fillCircle(p.x, p.y, r * 0.62);
      g.fillStyle(0xe0c08a, 1);
      g.fillCircle(p.x - 0.6, p.y - 0.6, r * 0.22);
    }
  }
  const hv = Math.sin(now * sp + seed + 0.55) * 1.6;
  g.fillStyle(0x7a5232, 1);
  g.fillPoints(shift(ell(P, 3, hv, 5, 3.6, 10), 0.5, 0.7), true);
  g.fillStyle(0xa87a4e, 1);
  g.fillPoints(ell(P, 3, hv, 5, 3.6, 10), true);
  g.fillStyle(0x1a1410, 1);
  for (const sd of [-1, 1]) {
    const e = P(5, hv + sd * 2.2);
    g.fillCircle(e.x, e.y, 0.9);
  }
  if (Math.sin(now * 5 + seed) > 0.2) {
    const a = P(8, hv);
    const b = P(12, hv);
    g.lineStyle(1, 0xd0302a, 1);
    g.lineBetween(a.x, a.y, b.x, b.y);
    for (const sd of [-1, 1]) {
      const c = P(14, hv + sd * 1.5);
      g.lineBetween(b.x, b.y, c.x, c.y);
    }
  }
};

const critters = (s) => {
  drawDrifts(s);
  const g = s.g;
  const now = s.time.now / 1000;
  const B = 420;
  for (let k = Math.floor((s.carY - (H - CAR_Y)) / B) - 1; k <= Math.ceil((s.carY + CAR_Y) / B); k++) {
    const seed = k * 7 + 3;
    const wy = k * B + hash(seed) * B;
    const y = s.sy(wy);
    if (y < -40 || y > H + 40) continue;
    const d = hash(seed + 1) > 0.5 ? 1 : -1;
    const snake = hash(seed + 5) > 0.5;
    const near = s.carY - (wy - 330);
    const max = snake ? 275 : 350;
    const run = Math.max(0, Math.min(near, 500)) * (snake ? 0.55 : 0.7);
    const x0 = s.roadSx(wy) + d * (92 + hash(seed + 2) * 30);
    const x = x0 + d * run;
    const moving = run > 0 && run < max;
    if (run > 12) {
      if (snake) {
        const tr = [];
        for (let j = 0; j <= run - 30; j += 6) tr.push({ x: x0 + d * j, y: y + 4 + Math.sin(j * 0.18 + seed) * 4 });
        if (tr.length > 1) {
          g.lineStyle(2.5, RIP_D, 0.4);
          g.strokePoints(tr);
        }
      } else {
        g.fillStyle(RIP_D, 0.55);
        for (let j = 6; j < run - 14; j += 7) {
          g.fillCircle(x0 + d * j, y - 5 + (j % 14 ? 1 : 0), 1);
          g.fillCircle(x0 + d * (j + 3), y + 5 - (j % 14 ? 1 : 0), 1);
        }
      }
    }
    if (x < -40 || x > W + 40) continue;
    if (snake) drawSnake(g, x, y, d, now, moving, seed);
    else drawScorpion(g, x, y, d, now, moving, seed);
  }
};

// ---------------------------------------------------------------- sky

// Turkey vultures riding thermals: slow circles drifting across, with a faint shadow on the sand far below.
const birds = (s, x, y, dir, t, second) => {
  const g = s.g;
  const R = 30;
  const w = 0.9;
  const ph = t * w + (second ? 2.4 : 0);
  const cx = x + Math.cos(ph) * R;
  const cy = y + Math.sin(ph) * R * 0.8;
  const hd = Math.atan2(0.8 * R * w * Math.cos(ph), dir * 90 - R * w * Math.sin(ph));
  const flex = Math.sin(t * 1.7 + (second ? 1 : 0)) * 2;
  const wing = (sd, f, base = 2) => [[4, base], [2, 16], [-1, 28 + f], [-8, 27 + f], [-11, 14], [-9, base]].map(([u, v]) => [u, v * sd]);
  const S = tf(cx + 50, cy + 70, hd, 0.9);
  g.fillStyle(0x3a2008, 0.08);
  for (const sd of [-1, 1]) g.fillPoints(poly(S, wing(sd, flex, 0)), true);
  g.fillPoints(poly(S, [[-9, -3], [-19, -5], [-19, 5], [-9, 3]]), true);
  g.fillPoints(poly(S, [[4, -2.5], [13, -1.5], [13, 1.5], [4, 2.5]]), true);
  const P = tf(cx, cy, hd);
  g.fillStyle(0x2a221c, 1);
  g.fillPoints(poly(P, [[-9, -3.5], [-19, -5.5], [-20, 0], [-19, 5.5], [-9, 3.5]]), true);
  for (const sd of [-1, 1]) {
    g.fillStyle(0x2e2620, 1);
    g.fillPoints(poly(P, wing(sd, flex)), true);
    g.fillStyle(0x6a5c52, 1);
    g.fillPoints(poly(P, [[-5, 3], [-7, 15], [-6, 26 + flex], [-8, 27 + flex], [-11, 14], [-9, 3]].map(([u, v]) => [u, v * sd])), true);
    g.lineStyle(1.3, 0x1e1814, 1);
    for (let j = 0; j < 4; j++) {
      const a = P(-1.5 - j * 2, sd * (27 + flex));
      const b = P(-0.5 - j * 2.6, sd * (32 + flex));
      g.lineBetween(a.x, a.y, b.x, b.y);
    }
  }
  g.fillStyle(0x241c18, 1);
  g.fillPoints(ell(P, -1, 0, 10, 4.6, 12), true);
  g.fillStyle(0x4a3e36, 1);
  g.fillPoints(ell(P, 1, -1, 5, 2, 8), true);
  g.fillStyle(0xc8443a, 1);
  g.fillPoints(ell(P, 11, 0, 3.4, 2.5, 8), true);
  g.fillStyle(0xf0e0c0, 1);
  g.fillPoints(ell(P, 14, 0, 1.4, 1, 6), true);
};

// Hot wind carrying sand grains, with the odd faint dust wisp.
const drift = (s, x, y, rot, i, now) => {
  const g = s.g;
  if (i % 4 === 0) {
    g.fillStyle(0xf6dcaa, 0.1);
    g.fillEllipse(x, y, 46 + Math.sin(now + i) * 8, 10, 12);
  }
  const cols = [0xfbe6b8, 0xd8a55a, 0xf0c880];
  for (let j = 0; j < 3; j++) {
    g.fillStyle(cols[j], 0.85);
    g.fillCircle(x + Math.sin(rot * 0.7 + j * 2.1) * 6 + j * 6, y + Math.cos(rot * 0.5 + j) * 4 + j * 3, 0.9 + hash(i * 3.1 + j) * 0.9);
  }
};

// Heat shimmer: faint wavy bands of light rising up the screen, gone by dusk.
const overlay = (s, t, dusk) => {
  const g = s.g;
  const fade = 1 - 0.8 * dusk;
  for (let i = 0; i < 5; i++) {
    const ph = (t * 0.045 + i / 5) % 1;
    const yb = H + 40 - ph * (H + 80);
    const a = 0.05 * Math.sin(Math.PI * ph) * (0.5 + 0.5 * (1 - yb / H)) * fade;
    if (a < 0.004) continue;
    const hgt = 14 + (i % 2) * 8;
    g.fillStyle(0xfff8ea, a);
    for (let x = 0; x < W; x += 40) {
      const w0 = Math.sin(x * 0.03 + t * 2 + i) * 4;
      const w1 = Math.sin((x + 40) * 0.03 + t * 2 + i) * 4;
      const v0 = Math.sin(x * 0.025 - t * 1.6 + i * 2) * 3;
      const v1 = Math.sin((x + 40) * 0.025 - t * 1.6 + i * 2) * 3;
      g.fillPoints([{ x, y: yb + w0 }, { x: x + 40, y: yb + w1 }, { x: x + 40, y: yb + hgt + v1 }, { x, y: yb + hgt + v0 }], true);
    }
  }
};

// Sun-bleached diamond warning sign on a wooden post, peppered with bullet holes and half buried in a drift.
const sign = (s, x, y) => {
  const g = s.g;
  const cy = y - 4;
  const r = 23;
  const dia = (ox, oy, rr) => [{ x: x + ox, y: cy + oy - rr }, { x: x + ox + rr, y: cy + oy }, { x: x + ox, y: cy + oy + rr }, { x: x + ox - rr, y: cy + oy }];
  g.fillStyle(0x000000, 0.18);
  g.fillPoints(dia(7, 9, r), true);
  g.fillRect(x + 4, y + 22, 4, 14);
  g.fillStyle(0x6a4a2e, 1);
  g.fillRect(x - 2.5, y + 16, 5, 17);
  g.fillStyle(0x8a6440, 1);
  g.fillRect(x - 2.5, y + 16, 2, 17);
  g.fillStyle(0x1e1a16, 1);
  g.fillPoints(dia(0, 0, r), true);
  g.fillStyle(0xf2b316, 1);
  g.fillPoints(dia(0, 0, r - 3), true);
  g.fillStyle(0xfff0c0, 0.22);
  g.fillPoints([{ x: x - 12, y: cy - 6 }, { x: x - 3, y: cy - 15 }, { x: x - 1, y: cy - 9 }, { x: x - 8, y: cy - 2 }], true);
  g.fillStyle(0x1e1a16, 1);
  g.fillRect(x - 2.2, cy - 11, 4.4, 13);
  g.fillCircle(x, cy + 7, 2.4);
  for (const [bx, by] of [[9, 3], [-8, 6], [4, -10], [-3, 13]]) {
    g.fillStyle(0xe8dcc0, 1);
    g.fillCircle(x + bx, cy + by, 1.8);
    g.fillStyle(0x2a2420, 1);
    g.fillCircle(x + bx, cy + by, 1);
  }
  g.fillStyle(0xd09a50, 1);
  g.fillEllipse(x + 2, y + 32, 32, 10, 12);
  g.fillStyle(0xf2c880, 1);
  g.fillEllipse(x, y + 30.5, 20, 5, 10);
};

const life = (s, x, y, seed, t, side, wy) => {
  if (y < -150 || y > H + 150) return;
  if (s.roll(seed, 81) > 0.985) return s.drawPier(s.bankX(wy, side), s.bankShore(wy, side), y, side, seed, t);
  const r = s.roll(seed);
  if (r > 0.975) drawOasis(s, x - side * 40, y, seed, t, side);
  else if (r > 0.95) drawCaravan(s, x - side * 36, y, seed, t, side);
  else if (r > 0.905) drawTent(s, x - side * 36, y, seed, t, side);
  else if (r > 0.88) drawJeep(s, x - side * 30, y, seed);
  else if (r > 0.855) drawWagon(s, x - side * 26, y, seed);
  else if (r > 0.82) drawSkull(s, x - side * 20, y, seed, t);
  else if (r > 0.78) drawBoulders(s, x - side * 12, y, seed, t);
  else if (r > 0.745) drawTumbleweed(s, x - side * 20, y, seed, t);
  else if (r > 0.73) drawWell(s, x - side * 30, y, seed, t);
  else drawFlora(s, x, y, seed, t);
};

export default {
  bg: SAND,
  foam: LEE,
  foamA: 1,
  bank: DUNE,
  edgeShade: 0.1,
  shadow: 0x5a3410,
  plank: [148, 120, 102],
  haze: 0xfbe8c0,
  rim: 0xf0e0c0,
  dash: 0xfff4dc,
  spray: [0xe8b868, 0xf6d49a, 0xc48d47],
  leaves: [0xc8a24e, 0x9a7a3a, 0xe0c070],
  puff: 0xecd29a,
  dusk: [0xff6a1f, 0.26, 0x4a1640, 0.15],
  pier: {
    rim: 0x8aa84a, water: 0x45b8c4, deep: 0x2f9cb0, ripple: 0.45, deck: 0x9a6e40, deckLine: 0x6e4a26, deckEdge: 0x5a3a1e,
    extra: pierExtra,
    boat: felucca,
  },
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
