import { HORSE, GROUND } from '../config/game.js';
import { fx } from '../systems/fx.js';

// The courier's horse. Three states:
//   parked  - stands still, idle animation, waits to be mounted
//   ridden  - the player controls it; the courier is hidden and a rider sprite sits on the saddle
//   coming  - recalled: gallops to the courier on its own, then parks
export class Horse extends Phaser.Physics.Arcade.Sprite {
  constructor(scene, x, floorY = GROUND.feetY) {
    super(scene, x, floorY, 'horse', 0);
    this.floorY = floorY;
    scene.add.existing(this);
    scene.physics.add.existing(this);

    this.setOrigin(0.5, 1);
    // hooves on the frame's bottom row; box covers body and legs, not head/tail
    const { width: bw, height: bh } = HORSE.body;
    this.body.setSize(bw, bh).setOffset((this.width - bw) / 2, this.height - bh);
    this.setCollideWorldBounds(true);

    this.meta = scene.cache.json.get('horse_meta');
    this.shadow = scene.add.ellipse(x, floorY, 80, 10, 0x2a160c, 0.35);
    this.rider = scene.add.image(x, floorY, 'courier_rider').setOrigin(0.5, 1).setVisible(false);

    this.keys = scene.input.keyboard.addKeys({ left: 'A', right: 'D', jump: 'SPACE' });
    this.mode = 'parked';
    this.frozen = false;
    this.holdMs = 0;
    this.landUntil = 0;
    this.wasOnGround = true;
    this.target = null;   // courier, while recalled
    this.play('horse_idle');
  }

  get ridden() { return this.mode === 'ridden'; }

  mount() {
    this.mode = 'ridden';
    this.holdMs = 0;
    this.rider.setVisible(true);
    this.scene.game.audio?.play('snort');
    this.scene.game.audio?.say('v_mount', 0.6);
  }

  dismount() {
    this.mode = 'parked';
    this.setVelocityX(0);
    this.rider.setVisible(false);
    this.scene.game.audio?.loop('gallop', false);
    this.scene.game.audio?.loop('trot', false);
  }

  // gallop to the courier. If the horse is far off-screen, bring it in from the nearest screen edge
  recall(courier) {
    if (this.ridden) return;
    const cam = this.scene.cameras.main;
    const view = cam.worldView;
    if (this.x < view.x - 80 || this.x > view.right + 80) {
      const fromLeft = this.x < courier.x;
      this.setPosition(fromLeft ? view.x - 64 : view.right + 64, this.floorY);
    }
    this.target = courier;
    this.mode = 'coming';
    const a = this.scene.game.audio;
    a?.play('whistle');
    this.scene.time.delayedCall(650, () => a?.play('neigh'));
  }

  preUpdate(time, delta) {
    super.preUpdate(time, delta);
    const onGround = this.body.blocked.down || this.body.touching.down;
    let vx = 0;
    let fast = false;

    if (this.ridden && !this.frozen) {
      const k = this.keys;
      const dir = (k.right.isDown ? 1 : 0) - (k.left.isDown ? 1 : 0);
      this.holdMs = dir !== 0 ? this.holdMs + delta : 0;
      fast = this.holdMs > HORSE.autoGallopAfterMs;
      vx = dir * (fast ? HORSE.gallopSpeed : HORSE.walkSpeed);
      if (onGround && Phaser.Input.Keyboard.JustDown(k.jump)) {
        this.setVelocityY(HORSE.jumpVelocity);
        if (Math.random() < 0.5) this.scene.game.audio?.play('neigh', { volume: 0.7 });
        this.setFrame(this.jumpFrame(0));
      }
    } else if (this.mode === 'coming') {
      const dx = this.target.x - this.x;
      if (Math.abs(dx) <= HORSE.recallStopDistance) {
        this.mode = 'parked';
        this.setFlipX(dx < 0);   // end up facing the courier
      } else {
        vx = Math.sign(dx) * HORSE.recallSpeed;
        fast = true;
      }
    }
    this.setVelocityX(vx);
    if (vx !== 0) this.setFlipX(vx < 0);

    // animation
    if (!onGround) {
      this.anims.stop();
      this.setFrame(this.jumpFrame(1));
    } else if (!this.wasOnGround) {
      this.landUntil = time + 110;
      this.anims.stop();
      this.setFrame(this.jumpFrame(2));
    } else if (time < this.landUntil) {
      // hold the landing frame briefly
    } else if (vx !== 0) {
      this.play(fast ? 'horse_gallop' : 'horse_walk', true);
    } else {
      this.play('horse_idle', true);
    }
    // hooves: gallop or trot loop while moving on the ground; landing dust
    if (onGround && !this.wasOnGround) {
      fx(this.scene, 'dust_land', this.x, this.y + 2, { scale: 2.6, tint: 0xc8b498, depth: this.depth - 0.1 });
      this.scene.game.audio?.play('land', { volume: 1.4, detune: -300 });
    }
    const a = this.scene.game.audio;
    if (a) {
      const moving = vx !== 0 && onGround && this.scene.sys.isActive();
      const near = this.ridden ? 1 : Phaser.Math.Clamp(1 - (Math.abs(this.x - (this.scene.cameras.main.midPoint.x)) - 400) / 600, 0, 1);
      a.loop('gallop', moving && fast && near > 0, near);
      a.loop('trot', moving && !fast && near > 0, near);
    }
    this.wasOnGround = onGround;

    this.updateRider();
    const lift = Phaser.Math.Clamp((this.floorY - this.y) / 120, 0, 1);
    this.shadow.setPosition(this.x, this.floorY).setScale(1 - lift * 0.5).setAlpha(0.35 * (1 - lift * 0.6));
  }

  // seat the rider on the saddle of the current frame (the saddle bobs with the gait)
  updateRider() {
    if (!this.rider.visible) return;
    const seat = this.meta.saddleTop[Number(this.frame.name)] ?? 20;
    const flip = this.flipX ? -1 : 1;
    this.rider
      .setFlipX(this.flipX)
      .setPosition(Math.round(this.x + HORSE.riderOffsetX * flip),
                   Math.round(this.y - this.height + seat + HORSE.riderSeatDepth))
      .setDepth(this.depth + 0.1);
  }

  jumpFrame(i) {
    return this.meta.animations.jump.frames[i];
  }
}
