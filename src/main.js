import Phaser from 'phaser';

const W = 480;
const H = 800;
const ROW_H = 64;
const ROAD_W = 150;
const CAR_Y = 600;
const CAR_X = W / 2;
const START_SPEED = 130;
const MAX_SPEED = 390;
const SPEED_SCALE = 1.15;
const ALIGN_TOL = 18;
const KEY_SPEED = 560;
const DRAG_GAIN = 1.2;

const WAVE_LEN = 16;
const TIER_LEN = 12;

const speedFor = (score) => {
  const tier = Math.floor(score / TIER_LEN) * TIER_LEN;
  return SPEED_SCALE * Math.min(MAX_SPEED / SPEED_SCALE, START_SPEED + 130 * (1 - Math.exp(-tier / 80)) + tier * 0.4 + 40 * Math.exp(-tier / 25));
};

const amplitudeFor = (score) =>
  30 + 140 * (1 - Math.exp(-score / 70)) + 35 * Math.exp(-score / 20);

// Offsets are in units of the current amplitude (-1..1); the sign is the side.
const PATTERNS = [
  { name: 'single', from: 0, weight: 3, make: () => [rand(0.5, 1) * side()] },
  { name: 'stairs', from: 0, weight: 2, make: () => { const s = side(); return [0.35 * s, 0.65 * s, 0.95 * s]; } },
  { name: 'lean', from: 0, weight: 2, make: () => { const s = side(); return [0.7 * s, 0.7 * s, 0.7 * s]; } },
  { name: 'zigzag', from: 10, weight: 3, make: () => { const s = side(); return [0.8 * s, -0.8 * s, 0.8 * s, -0.8 * s].slice(0, Phaser.Math.Between(3, 4)); } },
  { name: 'bigjump', from: 25, weight: 2, make: () => { const s = side(); return [s, -s]; } },
  { name: 'long zigzag', from: 40, weight: 2, make: () => { const s = side(); return [0.9 * s, -0.9 * s, 0.9 * s, -0.9 * s, 0.9 * s, -0.9 * s]; } },
];

function rand(a, b) { return a + Math.random() * (b - a); }
function side() { return Math.random() < 0.5 ? -1 : 1; }

function pickPattern(score) {
  const pool = PATTERNS.filter((p) => score >= p.from);
  let roll = Math.random() * pool.reduce((t, p) => t + p.weight, 0);
  for (const p of pool) { roll -= p.weight; if (roll <= 0) return p; }
  return pool[0];
}

class GameScene extends Phaser.Scene {
  constructor() {
    super('Game');
  }

  create() {
    this.g = this.add.graphics();
    this.rows = [];
    this.speed = speedFor(0);
    this.score = 0;
    this.dead = false;
    this.drag = null;
    this.focus = null;
    this.queue = [];
    this.keys = this.input.keyboard.addKeys('LEFT,RIGHT,A,D');

    // Start with a straight, aligned road so the first seconds are calm.
    for (let y = H; y > -ROW_H * 2; y -= ROW_H) {
      const x = y > CAR_Y - 180 ? CAR_X : CAR_X + Phaser.Math.Between(-65, 65);
      this.rows.push({ y, x, target: x, passed: y > CAR_Y });
    }

    this.spawned = this.rows.length;

    this.scoreText = this.add.text(W / 2, 24, '0', {
      fontFamily: 'monospace', fontSize: '48px', color: '#ffffff',
    }).setOrigin(0.5, 0).setDepth(10);

    this.add.text(W / 2, H - 40, 'drag a row (or use \u2190 \u2192 / A D) to line up the road', {
      fontFamily: 'monospace', fontSize: '16px', color: '#9aa4b8',
    }).setOrigin(0.5).setDepth(10);

    this.msg = this.add.text(W / 2, H / 2 - 60, '', {
      fontFamily: 'monospace', fontSize: '40px', color: '#ff5d5d', align: 'center',
    }).setOrigin(0.5).setDepth(10);

    this.input.on('pointerdown', (p) => {
      if (this.dead) {
        if (this.time.now - this.deadAt > 400) this.scene.restart();
        return;
      }
      const row = this.rows.find((r) => p.y >= r.y && p.y < r.y + ROW_H);
      if (row) this.drag = { row, startPointerX: p.x, startRowX: row.target };
    });
    this.input.on('pointermove', (p) => {
      if (!this.drag || !p.isDown) return;
      const d = this.drag;
      d.row.target = Phaser.Math.Clamp(d.startRowX + (p.x - d.startPointerX) * DRAG_GAIN, ROAD_W / 2, W - ROAD_W / 2);
    });
    const release = () => { this.drag = null; };
    this.input.on('pointerup', release);
    this.input.on('pointerupoutside', release);
  }

  update(_, delta) {
    const dt = delta / 1000;
    if (!this.dead) {
      // Speed climbs in steps (plateaus) and glides between them.
      this.speed += (speedFor(this.score) - this.speed) * Math.min(1, dt * 0.8);
      for (const r of this.rows) {
        r.y += this.speed * dt;
        r.x += (r.target - r.x) * Math.min(1, dt * 20);
      }

      // Recycle rows that left the screen; new ones appear at the top, offset randomly.
      while (this.rows.length && this.rows[0].y > H + ROW_H) this.rows.shift();
      const top = this.rows[this.rows.length - 1];
      if (top.y > -ROW_H) {
        const x = CAR_X + this.nextOffset();
        this.rows.push({ y: top.y - ROW_H, x, target: x, passed: false });
        this.spawned += 1;
      }

      // Snap drivable rows exactly onto the car's lane so they line up with the pieces below.
      for (const r of this.rows) {
        if (Math.abs(r.target - CAR_X) <= ALIGN_TOL) r.target = CAR_X;
      }

      // Focus = closest row still ahead of the car that isn't lined up yet.
      this.focus = null;
      for (let i = 0; i < this.rows.length; i++) {
        const r = this.rows[i];
        if (r.y + ROW_H > CAR_Y - 10) continue;
        if (Math.abs(r.target - CAR_X) > ALIGN_TOL && (!this.focus || r.y > this.focus.y)) this.focus = r;
      }
      const k = this.keys;
      const dir = (k.RIGHT.isDown || k.D.isDown ? 1 : 0) - (k.LEFT.isDown || k.A.isDown ? 1 : 0);
      if (dir && this.focus) {
        this.focus.target = Phaser.Math.Clamp(this.focus.target + dir * KEY_SPEED * dt, ROAD_W / 2, W - ROAD_W / 2);
      }

      const under = this.rows.find((r) => r.y <= CAR_Y && CAR_Y < r.y + ROW_H);
      if (under) {
        if (Math.abs(under.x - CAR_X) > ROAD_W / 2 - 14) this.crash();
        else if (!under.passed) {
          under.passed = true;
          this.score += 1;
          this.scoreText.setText(String(this.score));
        }
      }
      for (const r of this.rows) if (r.y > CAR_Y) r.passed = true;
    }
    this.draw();
  }

  // Refills the queue with a rest stretch or a tagged pattern, then hands out one row offset at a time.
  nextOffset() {
    if (!this.queue.length) {
      const wavePos = this.spawned % WAVE_LEN;
      if (this.spawned > 14 && wavePos < 3) {
        this.queue = [0, 0, 0].slice(0, 3 - wavePos);
      } else {
        const progress = Math.max(0, this.spawned - 10);
        const waveMul = 0.75 + 0.25 * (wavePos / WAVE_LEN);
        // Fairness: the player must be able to slide a row this far in the time one row takes to arrive.
        const reach = 1.8 * KEY_SPEED * (ROW_H / this.speed);
        const amp = Math.min(amplitudeFor(progress) * waveMul, reach, W / 2 - ROAD_W / 2);
        this.queue = pickPattern(progress).make().map((v) => v * amp);
      }
    }
    return this.queue.shift();
  }

  crash() {
    this.dead = true;
    this.deadAt = this.time.now;
    this.cameras.main.shake(250, 0.015);
    const best = Math.max(this.score, Number(localStorage.getItem('roadshift-best') || 0));
    localStorage.setItem('roadshift-best', String(best));
    this.msg.setText(`CRASH!\nscore ${this.score}\nbest ${best}\n\ntap to retry`);
  }

  draw() {
    const g = this.g;
    g.clear();
    g.fillStyle(0x1d6b3a, 1);
    g.fillRect(0, 0, W, H);

    for (const r of this.rows) {
      const active = this.drag && this.drag.row === r;
      g.fillStyle(active ? 0x5a6275 : 0x3a3f4b, 1);
      g.fillRect(r.x - ROAD_W / 2, r.y, ROAD_W, ROW_H + 1);
      g.fillStyle(0xe8e8e8, 1);
      g.fillRect(r.x - ROAD_W / 2, r.y, 6, ROW_H + 1);
      g.fillRect(r.x + ROAD_W / 2 - 6, r.y, 6, ROW_H + 1);
      g.fillStyle(0xffd23f, 1);
      g.fillRect(r.x - 3, r.y + 8, 6, ROW_H - 16);
      if (r === this.focus && !this.dead) {
        g.lineStyle(4, 0x00e5ff, 1);
        g.strokeRect(r.x - ROAD_W / 2 - 2, r.y + 2, ROAD_W + 4, ROW_H - 4);
        g.fillStyle(0x00e5ff, 0.25);
        g.fillRect(r.x - ROAD_W / 2, r.y, ROAD_W, ROW_H);
      }
    }

    // Car (always drives straight up).
    g.fillStyle(this.dead ? 0xff3b3b : 0xe63946, 1);
    g.fillRoundedRect(CAR_X - 16, CAR_Y - 28, 32, 56, 8);
    g.fillStyle(0x9ad7ff, 1);
    g.fillRect(CAR_X - 11, CAR_Y - 16, 22, 14);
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
