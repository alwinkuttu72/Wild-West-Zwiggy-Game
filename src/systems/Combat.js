import { GUN } from '../config/game.js';
import { fx } from './fx.js';

// Bullets and arrows, shared by every scene with a gun (the street, the cave).
// The scene provides:
//   enemies        array of Skeletons (read every frame, so it can change)
//   playerTarget() what arrows can hit (or null)
// and the options say what stops a bullet:
//   isSolid(x, y)  true inside ground / rock
//   bounds()       { width, height } of the level
// Installs scene.spawnBullet (called by the Courier) and scene.trackArrow (called by archers).
export class Combat {
  constructor(scene, { depth, isSolid, bounds, sparks = false }) {
    this.sparks = sparks;
    this.scene = scene;
    this.depth = depth;
    this.isSolid = isSolid;
    this.bounds = bounds;
    this.bullets = [];
    this.arrows = [];
    scene.spawnBullet = (x, y, angle) => this.spawnBullet(x, y, angle);
    scene.trackArrow = (arrow, range) => this.trackArrow(arrow, range);
    scene.events.once('shutdown', () => { this.bullets = []; this.arrows = []; });
  }

  update(dt) {
    this.updateBullets(dt);
    this.updateArrows();
  }

  spawnBullet(x, y, angle) {
    const b = this.scene.add.image(x, y, 'bullet').setRotation(angle).setDepth(this.depth + 0.2).setOrigin(1, 0.5);
    b.vx = Math.cos(angle) * GUN.bulletSpeed;
    b.vy = Math.sin(angle) * GUN.bulletSpeed;
    b.travelled = 0;
    this.bullets.push(b);
    this.scene.cameras.main.shake(50, 0.0015);
  }

  updateBullets(dt) {
    const line = new Phaser.Geom.Line();
    const rect = new Phaser.Geom.Rectangle();
    const { width, height } = this.bounds();
    this.bullets = this.bullets.filter((b) => {
      const nx = b.x + b.vx * dt, ny = b.y + b.vy * dt;
      line.setTo(b.x, b.y, nx, ny);
      // first skeleton the bullet's path crosses this frame
      for (const e of this.scene.enemies ?? []) {
        if (!e.alive) continue;
        const bd = e.body;
        rect.setTo(bd.x, bd.y, bd.width, bd.height);
        if (Phaser.Geom.Intersects.LineToRectangle(line, rect)) {
          e.takeHit(GUN.damage, b.x);
          this.puff(Phaser.Math.Clamp(nx, bd.x, bd.right), Phaser.Math.Clamp(ny, bd.y, bd.bottom), 0xe8e0c8);
          b.destroy();
          return false;
        }
      }
      // ground / rock: find where along this frame's path it hits (a few samples are enough)
      for (let i = 1; i <= 4; i++) {
        const px = b.x + (nx - b.x) * i / 4, py = b.y + (ny - b.y) * i / 4;
        if (this.isSolid(px, py)) {
          this.puff(px, py, 0xb08a5a);
          // in the mine bullets spark off the rock; on the street they kick up dirt
          if (this.sparks) {
            fx(this.scene, 'sparks', px, py, { scale: 1.2, tint: 0xffd890, alpha: 1, depth: this.depth + 0.3, originY: 0.5,
              flipX: b.vx < 0 });
            this.scene.game.audio?.playAt('ricochet', px, this.scene, { detune: Phaser.Math.Between(-300, 300) });
          }
          b.destroy();
          return false;
        }
      }
      b.setPosition(nx, ny);
      b.travelled += GUN.bulletSpeed * dt;
      if (b.travelled > GUN.bulletRange || nx < 0 || nx > width || ny < 0 || ny > height) { b.destroy(); return false; }
      return true;
    });
  }

  // small dust / bone-chip puff where a bullet lands
  puff(x, y, color) {
    for (let i = 0; i < 5; i++) {
      const p = this.scene.add.rectangle(x, y, 3, 3, color).setDepth(this.depth + 0.3);
      this.scene.tweens.add({
        targets: p, x: x + Phaser.Math.Between(-14, 14), y: y - Phaser.Math.Between(4, 18), alpha: 0,
        duration: Phaser.Math.Between(180, 320), onComplete: () => p.destroy(),
      });
    }
  }

  trackArrow(arrow, range) {
    arrow.range = range;
    this.arrows.push(arrow);
  }

  updateArrows() {
    const t = this.scene.playerTarget?.();
    this.arrows = this.arrows.filter((a) => {
      const b = t?.body;
      if (b && a.x > b.left && a.x < b.right && a.y > b.top && a.y < b.bottom) {
        this.scene.events.emit('enemy-hit', null, t, a.damage);
        this.scene.game.audio?.play('arrow_hit');
        a.destroy();
        return false;
      }
      if (Math.abs(a.x - a.startX) > a.range || this.isSolid(a.x, a.y)) { a.destroy(); return false; }
      return true;
    });
  }
}
