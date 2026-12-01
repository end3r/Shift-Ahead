import Phaser from 'phaser';

const W = 480;
const H = 900;
const ROW_H = 64;
const ROAD_W = 150;
const CAR_X = W / 2;
const CAR_Y = 748;
const SIDE_X = 150;
const ROWS = Math.ceil(CAR_Y / ROW_H) + 2;
const SELECT_IDX = 4;

const TAP_COOLDOWN_MS = 60;
const TAP_REFILL = 0.07;
const START_DRAIN = 0.14;
const MAX_DRAIN = 0.4;
const SLIDE_MS = 90;

class GameScene extends Phaser.Scene {
  constructor() {
    super('Game');
  }

  create() {
    this.g = this.add.graphics();
    this.score = 0;
    this.energy = 1;
    this.dead = false;
    this.anim = 0;
    this.lastTap = 0;
    this.puffs = [];
    this.kick = 0;
    this.rows = [];
    for (let i = 0; i < ROWS; i++) this.rows.push(this.makeRow(i < SELECT_IDX + 2));

    this.scoreText = this.add.text(W / 2, 24, '0', {
      fontFamily: 'monospace', fontSize: '48px', color: '#ffffff',
    }).setOrigin(0.5, 0).setDepth(10);

    this.add.text(W / 2, H - 28, 'tap left / right to pull the next road piece to the middle', {
      fontFamily: 'monospace', fontSize: '14px', color: '#9aa4b8',
    }).setOrigin(0.5).setDepth(10);

    this.msg = this.add.text(W / 2, H / 2 - 60, '', {
      fontFamily: 'monospace', fontSize: '40px', color: '#ff5d5d', align: 'center',
    }).setOrigin(0.5).setDepth(10);

    this.input.on('pointerdown', (p) => this.tap(p.x < W / 2 ? -1 : 1));
    this.input.keyboard.on('keydown-LEFT', () => this.tap(1));
    this.input.keyboard.on('keydown-A', () => this.tap(1));
    this.input.keyboard.on('keydown-RIGHT', () => this.tap(-1));
    this.input.keyboard.on('keydown-D', () => this.tap(-1));
    this.input.keyboard.on('keydown-UP', () => this.tap(0));
    this.input.keyboard.on('keydown-W', () => this.tap(0));
  }

  makeRow(forceCenter = false) {
    const sideChance = Math.min(0.85, 0.55 + this.score * 0.005);
    const side = forceCenter || Math.random() > sideChance ? 0 : (Math.random() < 0.5 ? -1 : 1);
    return { side, x: CAR_X + side * SIDE_X };
  }

  tap(dir) {
    if (this.dead) {
      if (this.time.now - this.deadAt > 400) this.scene.restart();
      return;
    }
    if (this.time.now - this.lastTap < TAP_COOLDOWN_MS) return;
    this.lastTap = this.time.now;

    // Rows below SELECT_IDX are already in place; the selected piece sits a few rows ahead of the car.
    const next = this.rows[SELECT_IDX];
    const ok = dir === 0 ? next.side === 0 : next.side === 0 || next.side === dir;
    if (!ok) {
      this.crash(dir === 0 ? 'ROAD NOT READY!' : 'WRONG SIDE!');
      return;
    }
    next.side = 0;
    this.rows.shift();
    this.rows.push(this.makeRow());
    this.anim = ROW_H;
    this.emitDust();
    this.score += 1;
    this.energy = Math.min(1, this.energy + TAP_REFILL);
    this.scoreText.setText(String(this.score));
  }

  emitDust() {
    this.kick = 1;
    for (const wheel of [-1, 1]) {
      for (let n = 0; n < 6; n++) {
        this.puffs.push({
          x: CAR_X + wheel * 15 + Phaser.Math.Between(-3, 3),
          y: CAR_Y + 24,
          vx: wheel * Phaser.Math.Between(10, 50) + Phaser.Math.Between(-12, 12),
          vy: Phaser.Math.Between(60, 150),
          r: Phaser.Math.Between(4, 7),
          age: -Phaser.Math.Between(0, 150),
          life: Phaser.Math.Between(700, 1100),
        });
      }
    }
  }

  update(_, delta) {
    const dt = delta / 1000;
    this.kick = Math.max(0, this.kick - dt * 3);
    for (const p of this.puffs) {
      p.age += delta;
      if (p.age < 0) continue;
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.vx *= 1 - dt * 1.5;
    }
    this.puffs = this.puffs.filter((p) => p.age < p.life);
    if (!this.dead) {
      const drain = Math.min(MAX_DRAIN, START_DRAIN + this.score * 0.003);
      this.energy -= drain * dt;
      if (this.energy <= 0) {
        this.energy = 0;
        this.crash('OUT OF FUEL!');
      }
    }
    this.anim = Math.max(0, this.anim - (ROW_H / SLIDE_MS) * delta);
    for (const r of this.rows) {
      const target = CAR_X + r.side * SIDE_X;
      r.x += (target - r.x) * Math.min(1, dt * 25);
    }
    this.draw();
  }

  crash(reason) {
    this.dead = true;
    this.deadAt = this.time.now;
    this.cameras.main.shake(250, 0.015);
    const best = Math.max(this.score, Number(localStorage.getItem('roadshift-tap-best') || 0));
    localStorage.setItem('roadshift-tap-best', String(best));
    this.msg.setText(`${reason}\nscore ${this.score}\nbest ${best}\n\ntap to retry`);
  }

  draw() {
    const g = this.g;
    g.clear();
    g.fillStyle(0x1d6b3a, 1);
    g.fillRect(0, 0, W, H);

    for (let i = this.rows.length - 1; i >= -3; i--) {
      const r = i >= 0 ? this.rows[i] : { x: CAR_X, side: 0 };
      const y = CAR_Y - ROW_H / 2 - i * ROW_H - this.anim;
      g.fillStyle(0x3a3f4b, 1);
      g.fillRect(r.x - ROAD_W / 2, y, ROAD_W, ROW_H + 1);
      g.fillStyle(0xe8e8e8, 1);
      g.fillRect(r.x - ROAD_W / 2, y, 6, ROW_H + 1);
      g.fillRect(r.x + ROAD_W / 2 - 6, y, 6, ROW_H + 1);
      g.fillStyle(0xffd23f, 1);
      g.fillRect(r.x - 3, y + 8, 6, ROW_H - 16);

      if (i === SELECT_IDX && !this.dead) {
        g.lineStyle(4, 0x00e5ff, 1);
        g.strokeRect(r.x - ROAD_W / 2 - 2, y + 2, ROAD_W + 4, ROW_H - 4);
        if (r.side !== 0) {
          g.fillStyle(0x00e5ff, 1);
          const cx = CAR_X + r.side * SIDE_X;
          const dir = -r.side;
          g.fillTriangle(cx + dir * 30, y + ROW_H / 2, cx + dir * 6, y + ROW_H / 2 - 14, cx + dir * 6, y + ROW_H / 2 + 14);
        }
      }
    }

    // Fuel bar
    const barW = W - 40;
    g.fillStyle(0x000000, 0.5);
    g.fillRect(20, 88, barW, 14);
    g.fillStyle(this.energy < 0.25 ? 0xff3b3b : 0x7bff7b, 1);
    g.fillRect(20, 88, barW * this.energy, 14);

    for (const p of this.puffs) {
      if (p.age < 0) continue;
      const t = p.age / p.life;
      g.fillStyle(0xd9c7a0, 0.55 * (1 - t));
      g.fillCircle(p.x, p.y, p.r * (1 + t * 2.2));
    }

    // Car (always on the center road piece); it shudders briefly when the road is moved.
    const cx = CAR_X + Math.sin(this.time.now / 25) * 1.5 * this.kick;
    const cy = CAR_Y + 3 * this.kick;
    g.fillStyle(0x111111, 1);
    for (const wx of [-19, 13]) {
      g.fillRect(cx + wx, cy - 20, 6, 14);
      g.fillRect(cx + wx, cy + 8, 6, 14);
    }
    g.fillStyle(this.dead ? 0xff3b3b : 0xe63946, 1);
    g.fillRoundedRect(cx - 16, cy - 28, 32, 56, 8);
    g.fillStyle(0x9ad7ff, 1);
    g.fillRect(cx - 11, cy - 16, 22, 14);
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
