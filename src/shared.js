export const W = 480;
export const H = 900;
export const CAR_Y = 740;
export const ROAD_W = 130;

// Deterministic pseudo-random value in [0, 1) for a numeric seed.
export const hash = (n) => { const x = Math.sin(n * 127.1) * 43758.5453; return x - Math.floor(x); };

// Pointed leaf polygon growing from (x, y) along angle a.
export const leafPts = (x, y, a, len, w, n = 6) => {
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
};
