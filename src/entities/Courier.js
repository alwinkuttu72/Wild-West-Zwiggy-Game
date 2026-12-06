import { COURIER, GROUND, GUN } from '../config/game.js';
import { fx } from '../systems/fx.js';

// The player on foot (courier v2: arm-free body + a gun arm that aims at the mouse, Mini Militia-style).
//   - the body faces the mouse; walking away from it plays the walk backwards
//   - left click shoots, R reloads (6-shot revolver)
//   - health is shared through the game registry ('hp'), so it carries between the street and interiors
// While riding, the Horse moves and a rider sprite sits on the saddle; the gun arm moves to the rider.
// In the cave (opts.flatFloor false): ladders (W/S, through scene.ladderAt) and plank platforms
// you can drop through (S, the scene's collider checks canLandOnPlank).
export class Courier extends Phaser.Physics.Arcade.Sprite {
  constructor(scene, x, floorY = GROUND.feetY, opts = {}) {
    super(scene, x, floorY, 'courier', 0);
    this.floorY = floorY;
    this.armed = opts.armed ?? true;     // no shooting indoors
    this.flatFloor = opts.flatFloor ?? true;
    this.dustTint = opts.dustTint ?? 0xc8b498;   // street dust; the mine passes a darker one   // false: floors at many heights (cave), the shadow follows the feet
    scene.add.existing(this);
    scene.physics.add.existing(this);

    const meta = scene.cache.json.get('courier_meta');
    this.meta = meta;
    this.setOrigin(meta.anchorX / meta.frameWidth, (meta.feetRow + 1) / meta.frameHeight);
    // collision box: body only (ignores hat brim and scarf), centred on the body, feet on the floor row
    const { width: bw, height: bh } = COURIER.body;
    this.body.setSize(bw, bh).setOffset(meta.anchorX - bw / 2, meta.feetRow + 1 - bh);
    this.setCollideWorldBounds(true);

    this.shadow = scene.add.ellipse(x, floorY, 32, 8, 0x2a160c, 0.35);

    // gun arm, pivoting at the shoulder
    this.armMeta = scene.cache.json.get('arm_meta');
    const am = this.armMeta;
    this.arm = scene.add.sprite(x, floorY, 'courier_arm', am.animations.aim[0])
      .setOrigin(am.pivot[0] / am.frameWidth, am.pivot[1] / am.frameHeight);
    this.arm.on('animationcomplete', (anim) => this.onArmDone(anim));

    this.keys = scene.input.keyboard.addKeys({ left: 'A', right: 'D', jump: 'SPACE', use: 'W', down: 'S', reload: 'R', interact: 'E' });
    this.frozen = false;  // true during scene transitions
    this.holdMs = 0;
    this.landUntil = 0;
    this.wasOnGround = true;
    this.aim = 0;         // radians, world space
    this.nextShotAt = 0;
    this.reloading = false;
    this.hurtUntil = 0;
    this.invulnUntil = 0;
    this.dead = false;
    this.climbing = false;
    this.ladder = null;
    this.dropUntil = 0;

    const reg = scene.registry;
    if (reg.get('hp') === undefined) reg.set('hp', COURIER.maxHp);
    if (reg.get('ammo') === undefined) reg.set('ammo', GUN.magazine);
    reg.set('reloading', false);

    this.play('courier_idle');
  }

  get hp() { return this.scene.registry.get('hp'); }

  // the package, held against the back while it's being delivered
  setCarrying(on) {
    if (on && !this.parcel) {
      this.parcel = this.scene.add.image(this.x, this.y, 'prop_parcel').setOrigin(0.5, 1);
    }
    this.parcel?.setVisible(on);
    this.carrying = on;
  }

  updateParcel() {
    if (!this.parcel) return;
    const back = this.flipX ? 1 : -1;
    this.parcel.setVisible(this.carrying && !this.mounted && this.visible)
      .setPosition(Math.round(this.x + back * 13), Math.round(this.y - 22))
      .setDepth(this.depth - 0.02).setAlpha(this.alpha);
  }

  setDepth(d) {
    super.setDepth(d);
    this.arm?.setDepth(d + 0.05);
    return this;
  }

  // on the horse: hide the walking courier and switch off its physics (the horse carries a rider sprite)
  setMounted(on) {
    this.mounted = on;
    this.setVisible(!on);
    this.shadow.setVisible(!on);
    this.body.enable = !on;
    this.setVelocity(0, 0);
    if (!on) this.arm.setDepth(this.depth + 0.05);
  }

  // ---------- health ----------
  takeDamage(amount, fromX = this.x) {
    if (this.dead || this.scene.time.now < this.invulnUntil) return false;
    const hp = Math.max(0, this.hp - amount);
    this.scene.registry.set('hp', hp);
    this.invulnUntil = this.scene.time.now + COURIER.hurtInvulnMs;
    if (hp <= 0) { this.die(); return true; }
    this.scene.game.audio?.play('hurt', { detune: Phaser.Math.Between(-100, 100) });
    this.scene.game.audio?.say('v_hurt', 0.3);
    if (!this.mounted) {
      this.hurtUntil = this.scene.time.now + 260;
      this.play('courier_hurt');
      this.setVelocityX(Math.sign(this.x - fromX || 1) * 120);
    }
    return true;
  }

  heal(amount) {
    this.scene.registry.set('hp', Math.min(COURIER.maxHp, this.hp + amount));
  }

  die() {
    this.stopClimb();
    this.dead = true;
    this.arm.setVisible(false);
    this.cancelReload();
    this.setVelocityX(0);
    this.setAlpha(1);
    this.play('courier_death');
    this.scene.game.audio?.play('ko');
    this.scene.game.audio?.say('v_ko');
    this.scene.events.emit('player-dead', this);
  }

  respawn(x) {
    this.stopClimb();
    this.dead = false;
    this.hurtUntil = 0;
    this.invulnUntil = this.scene.time.now + 1500;
    this.scene.registry.set('hp', COURIER.maxHp);
    this.scene.registry.set('ammo', GUN.magazine);
    this.body.reset(x, this.floorY);
    this.arm.setVisible(true).setFrame(this.armMeta.animations.aim[0]);
    this.play('courier_idle');
  }

  // ---------- gun ----------
  pointerWorld() {
    const p = this.scene.input.activePointer;
    p.updateWorldPoint(this.scene.cameras.main);
    return { x: p.worldX, y: p.worldY, down: p.leftButtonDown() };
  }

  // place the arm at a shoulder point and turn it toward the mouse
  updateArm(sx, sy, time) {
    const p = this.pointerWorld();
    this.aim = Phaser.Math.Angle.Between(sx, sy, p.x, p.y);
    const left = Math.abs(this.aim) > Math.PI / 2;
    this.arm.setPosition(Math.round(sx), Math.round(sy)).setRotation(this.aim).setFlipY(left);
    this.aimLeft = left;

    if (!this.armed || this.frozen || this.dead) return;
    if (Phaser.Input.Keyboard.JustDown(this.keys.reload)) this.startReload();
    if (p.down && time >= this.nextShotAt && !this.reloading) {
      if (this.scene.registry.get('ammo') > 0) this.fire(time);
      else { this.scene.game.audio?.play('empty'); this.startReload(); }
    }
  }

  fire(time) {
    const am = this.armMeta;
    this.nextShotAt = time + GUN.fireCooldownMs;
    this.scene.registry.set('ammo', this.scene.registry.get('ammo') - 1);
    this.arm.play('arm_shoot', false);
    // muzzle: offset from the pivot in the arm's own space, rotated with the arm (mirrored when aiming left)
    const mx = am.muzzle[0] - am.pivot[0];
    const my = (am.muzzle[1] - am.pivot[1]) * (this.aimLeft ? -1 : 1);
    const c = Math.cos(this.aim), s = Math.sin(this.aim);
    const bx = this.arm.x + mx * c - my * s, by = this.arm.y + mx * s + my * c;
    this.scene.spawnBullet?.(bx, by, this.aim);
    this.scene.game.audio?.play('gunshot', { detune: Phaser.Math.Between(-90, 60) });
    // a little gun smoke at the muzzle
    fx(this.scene, 'puff', bx + Math.cos(this.aim) * 6, by + Math.sin(this.aim) * 6,
      { scale: 1, tint: 0xe8e0d4, alpha: 0.55, depth: this.depth + 0.2, originY: 0.5 });
  }

  startReload() {
    const reg = this.scene.registry;
    if (this.reloading || reg.get('ammo') >= GUN.magazine) return;
    this.reloading = true;
    reg.set('reloading', true);
    this.scene.game.audio?.play('reload');
    this.scene.game.audio?.say('v_reload', 0.2);
    this.arm.play('arm_reload', false);
  }

  cancelReload() {
    if (!this.reloading) return;
    this.reloading = false;
    this.scene.registry.set('reloading', false);
    this.arm.stop();
  }

  onArmDone(anim) {
    if (anim.key === 'arm_reload' && this.reloading) {
      this.reloading = false;
      this.scene.registry.set('ammo', GUN.magazine);
      this.scene.registry.set('reloading', false);
    }
    this.arm.setFrame(this.armMeta.animations.aim[0]);
  }

  // ---------- ladders + plank platforms (cave) ----------
  // one-way planks: land on them from above, unless climbing or dropping through (S)
  canLandOnPlank() {
    return !this.climbing && this.scene.time.now >= this.dropUntil;
  }

  startClimb(ladder) {
    this.climbing = true;
    this.ladder = ladder;
    this.cancelReload();
    this.holdMs = 0;
    this.body.setAllowGravity(false);
    this.setVelocity(0, 0);
    this.x = ladder.x;
    this.arm.setVisible(false);
  }

  stopClimb() {
    if (!this.climbing) return;
    this.climbing = false;
    this.ladder = null;
    this.body.setAllowGravity(true);
    this.anims.resume();
  }

  // returns true while on a ladder (the rest of preUpdate is skipped)
  updateClimb(time, onGround) {
    const k = this.keys;
    if (!this.climbing) {
      if (!this.scene.ladderAt || this.frozen || time < this.hurtUntil) return false;
      const lad = this.scene.ladderAt(this.x, this.y);
      if (!lad) return false;
      const up = k.use.isDown && this.y > lad.top + 2;
      const down = k.down.isDown && onGround && this.y < lad.bottom - 2;
      if (!up && !down) return false;
      this.startClimb(lad);
    }
    const lad = this.ladder;
    if (this.frozen) { this.setVelocity(0, 0); this.anims.pause(); return true; }
    // let go: jump off, or step sideways
    if (Phaser.Input.Keyboard.JustDown(k.jump)) {
      this.stopClimb();
      this.setVelocityY(COURIER.jumpVelocity * 0.75);
      return false;
    }
    if (k.left.isDown || k.right.isDown) { this.stopClimb(); return false; }

    const vy = k.use.isDown ? -COURIER.climbSpeed : k.down.isDown ? COURIER.climbSpeed : 0;
    this.x = lad.x;
    // top: step out onto the hatch planks; bottom: feet on the floor
    if (vy < 0 && this.y <= lad.top) { this.y = lad.top; this.stopClimb(); this.setVelocity(0, 0); return false; }
    if (vy > 0 && this.y >= lad.bottom) { this.y = lad.bottom; this.stopClimb(); this.setVelocity(0, 0); return false; }
    this.setVelocity(0, vy);
    // no climbing frames yet: the walk cycle plays while moving and holds while still
    if (vy !== 0) {
      if (this.anims.isPaused) this.anims.resume();
      else this.play('courier_walk', true);
    } else {
      this.anims.pause();
    }
    this.arm.setVisible(false);
    const blink = time < this.invulnUntil && Math.floor(time / 80) % 2 === 0;
    this.setAlpha(blink ? 0.45 : 1);
    this.updateShadow();
    return true;
  }

  // ---------- movement + animation ----------
  preUpdate(time, delta) {
    super.preUpdate(time, delta);
    this.updateParcel();
    if (this.mounted) {
      // the gun arm rides along on the rider sprite
      const rider = this.scene.horse?.rider;
      if (rider?.visible) {
        const flip = rider.flipX ? -1 : 1;
        const sx = rider.x + (COURIER.riderShoulder.x - rider.width / 2) * flip;
        const sy = rider.y - rider.height + COURIER.riderShoulder.y;
        this.arm.setDepth(rider.depth + 0.05).setVisible(!this.dead);
        this.updateArm(sx, sy, time);
      }
      return;
    }
    const k = this.keys;
    const onGround = this.body.blocked.down || this.body.touching.down;

    if (this.dead) {
      if (onGround) this.setVelocityX(0);
      this.updateShadow();
      return;
    }

    if (this.updateClimb(time, onGround)) { this.wasOnGround = true; return; }

    const dir = this.frozen ? 0 : (k.right.isDown ? 1 : 0) - (k.left.isDown ? 1 : 0);
    const hurt = time < this.hurtUntil;

    // S on a plank platform: drop through it (the scene's collider asks canLandOnPlank)
    if (!this.flatFloor && !this.frozen && onGround && Phaser.Input.Keyboard.JustDown(k.down)) {
      this.dropUntil = time + COURIER.dropThroughMs;
    }

    // face the mouse (Mini Militia): the body turns to whichever side you aim
    const p = this.pointerWorld();
    const faceLeft = this.frozen ? this.flipX : p.x < this.x;
    this.setFlipX(faceLeft);
    const backwards = dir !== 0 && (dir < 0) !== faceLeft;

    // horizontal movement: no running backwards
    this.holdMs = dir !== 0 && !backwards ? this.holdMs + delta : 0;
    const running = this.holdMs > COURIER.autoRunAfterMs;
    if (!hurt) this.setVelocityX(dir * (running ? COURIER.runSpeed : COURIER.walkSpeed));

    // jump
    if (!this.frozen && !hurt && onGround && Phaser.Input.Keyboard.JustDown(k.jump)) {
      this.setVelocityY(COURIER.jumpVelocity);
      this.scene.game.audio?.play('jump');
      fx(this.scene, 'dust_jump', this.x, this.y, { tint: this.dustTint, depth: this.depth - 0.1 });
    }
    // footsteps while walking / running on the ground
    if (onGround && dir !== 0 && !hurt) {
      this.stepMs = (this.stepMs ?? 0) + delta;
      if (this.stepMs > (running ? 250 : 360)) {
        this.stepMs = 0;
        this.scene.game.audio?.play('footstep', { detune: Phaser.Math.Between(-200, 200), volume: running ? 1 : 0.7 });
      }
    }

    // animation state
    if (hurt) {
      // hurt animation plays out
    } else if (!onGround) {
      const vy = this.body.velocity.y;
      this.anims.stop();
      this.setFrame(this.jumpFrame(vy < -380 ? 1 : vy < -120 ? 2 : vy < 160 ? 3 : 4));
    } else if (!this.wasOnGround) {
      this.landUntil = time + COURIER.landFrameMs;
      this.scene.game.audio?.play('land');
      fx(this.scene, 'dust_land', this.x, this.y + 2, { tint: this.dustTint, depth: this.depth - 0.1 });
      this.anims.stop();
      this.setFrame(this.jumpFrame(5));
    } else if (time < this.landUntil) {
      // hold the landing crouch briefly
    } else if (dir !== 0) {
      const key = running ? 'courier_run' : 'courier_walk';
      if (this.anims.currentAnim?.key !== key || this.anims.inReverse !== backwards || !this.anims.isPlaying) {
        if (backwards) this.playReverse(key); else this.play(key);
      }
    } else {
      this.play('courier_idle', true);
    }
    this.wasOnGround = onGround;

    // gun arm on this frame's shoulder (hidden while flinching)
    const sh = this.meta.shoulder[Number(this.frame.name)];
    this.arm.setVisible(!!sh && !hurt);
    if (sh) {
      const sx = this.x + (sh[0] - this.meta.anchorX) * (this.flipX ? -1 : 1);
      const sy = this.y - (this.meta.feetRow + 1) + sh[1];
      this.updateArm(sx, sy, time);
    }

    // blink while invulnerable after a hit
    const blink = time < this.invulnUntil && Math.floor(time / 80) % 2 === 0;
    this.setAlpha(blink ? 0.45 : 1);
    this.arm.setAlpha(blink ? 0.45 : 1);
    this.updateShadow();
  }

  updateShadow() {
    if (!this.flatFloor) {
      // floors at many heights: a shadow under the feet while standing, none in the air or on a ladder
      const grounded = !this.climbing && (this.body.blocked.down || this.body.touching.down);
      this.shadow.setVisible(grounded && !this.mounted).setPosition(this.x, this.y).setScale(1).setAlpha(0.35);
      return;
    }
    const lift = Phaser.Math.Clamp((this.floorY - this.y) / 100, 0, 1);
    this.shadow.setPosition(this.x, this.floorY).setScale(1 - lift * 0.5).setAlpha(0.35 * (1 - lift * 0.6));
  }

  jumpFrame(i) {
    return this.anims.animationManager.get('courier_jump').frames[i].frame.name;
  }

  destroy(fromScene) {
    this.arm?.destroy();
    this.parcel?.destroy();
    super.destroy(fromScene);
  }
}
