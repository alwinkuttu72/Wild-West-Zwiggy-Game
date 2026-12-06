import { GROUND } from '../config/game.js';
import { ENEMY_TYPES, FRAME } from '../config/sprites.js';

// A skeleton enemy (CraftPix sprites, used 1:1 at HD).
// States:
//   patrol - walks back and forth around its home spot, pausing at each end
//   chase  - runs (or walks) toward the courier / horse once they come within aggroRange
//   attack - plays an attack; on the attack's hit frame it emits 'enemy-hit' if the target is in reach
//            (archer: releases an arrow instead)
//   hurt   - short stagger after takeHit()
//   dead   - death animation, then stays on the ground
// Health, damage and shooting skeletons come with Stage 6: call takeHit() from the courier's gun.
export class Skeleton extends Phaser.Physics.Arcade.Sprite {
  constructor(scene, x, type, opts = {}) {
    const cfg = ENEMY_TYPES[type];
    const floorY = opts.y ?? GROUND.feetY;   // the cave passes the floor each skeleton stands on
    super(scene, x, floorY, cfg.pack, 0);
    this.cfg = cfg;
    this.type = type;
    scene.add.existing(this);
    scene.physics.add.existing(this);

    this.setOrigin(0.5, 1);
    // body only (not sword, spear or bow); frames are 128x128 with feet on the bottom row
    this.body.setSize(30, 62).setOffset((FRAME - 30) / 2, FRAME - 62);
    this.setCollideWorldBounds(true);

    this.shadow = scene.add.ellipse(x, floorY, 34, 8, 0x2a160c, 0.35);
    this.home = x;
    this.patrolRadius = opts.patrolRadius ?? 110;
    this.leash = opts.leash ?? 650;   // gives up the chase once the target is this far from home
    this.vertRange = opts.vertRange ?? Infinity;   // ignores a target this far above/below (cave floors)
    this.aggroRange = opts.aggroRange ?? cfg.aggroRange;   // ambushers hunt from much further away
    this.patrolDir = 1;
    this.pauseUntil = 0;
    this.nextAttackAt = 0;
    this.hp = cfg.hp;
    this.mode = 'patrol';
    this.hitDone = false;
    this.play(`${cfg.pack}_idle`);

    // health bar over the head: shows once the skeleton is hurt or fighting
    this.hpBar = scene.add.graphics();
    this.barShowUntil = 0;

    this.on('animationupdate', (anim, frame) => this.onFrame(anim, frame));
    this.on('animationcomplete', (anim) => this.onAnimDone(anim));
  }

  anim(name, ignoreIfPlaying = true) {
    this.play(`${this.cfg.pack}_${name}`, ignoreIfPlaying);
  }

  get alive() { return this.mode !== 'dead'; }

  // ---- called by the scene / Stage 6 weapons ----
  takeHit(damage = 1, fromX = this.x) {
    if (!this.alive) return;
    this.hp -= damage;
    this.barShowUntil = this.scene.time.now + 3000;
    this.setTintFill(0xffffff);
    this.scene.time.delayedCall(70, () => this.clearTint());
    this.setFlipX(fromX < this.x);   // turn toward the hit
    this.setVelocityX(0);
    const audio = this.scene.game.audio;
    audio?.playAt('bone_hit', this.x, this.scene, { detune: Phaser.Math.Between(-150, 150) });
    if (this.hp <= 0) {
      audio?.playAt('skel_death', this.x, this.scene);
      audio?.say('v_kill', 0.3);
      this.mode = 'dead';
      this.body.enable = false;
      this.anim('dead', false);
      this.hpBar.clear();
      this.scene.events.emit('enemy-dead', this);
      return;
    }
    this.mode = 'hurt';
    this.anim('hurt', false);
  }

  // ---- AI ----
  preUpdate(time, delta) {
    super.preUpdate(time, delta);
    this.shadow.setPosition(this.x, this.y);   // origin is at the feet
    this.drawBar(time);
    if (!this.alive || this.mode === 'hurt' || this.mode === 'attack') {
      if (this.alive) this.setVelocityX(0);
      return;
    }

    let target = this.scene.playerTarget?.();
    if (target && Math.abs(target.y - this.y) > this.vertRange) target = null;
    const dx = target ? target.x - this.x : Infinity;
    const dist = Math.abs(dx);
    const c = this.cfg;

    if (target && dist < this.aggroRange && Math.abs(target.x - this.home) < this.leash) {
      // first sight of the courier: a bony rattle and hiss
      if (this.mode !== 'chase' && this.scene.time.now > (this.nextRattleAt ?? 0)) {
        this.nextRattleAt = this.scene.time.now + 6000;
        this.scene.game.audio?.playAt('skel_rattle', this.x, this.scene, { detune: Phaser.Math.Between(-200, 100) });
      }
      this.mode = 'chase';
      this.setFlipX(dx < 0);
      // archer: back away if crowded, melee if very close, otherwise shoot
      if (c.keepAway && dist < c.meleeRange) return this.startAttack(time, c.melee);
      if (c.keepAway && dist < c.keepAway) {
        this.setVelocityX(-Math.sign(dx) * c.walkSpeed * 1.4);
        this.setFlipX(dx > 0);
        this.anim('walk');
        return;
      }
      if (dist <= c.attackRange) {
        this.setVelocityX(0);
        if (time >= this.nextAttackAt) return this.startAttack(time, c.attacks);
        this.setFlipX(dx < 0);
        this.anim('idle');
        return;
      }
      const speed = c.runSpeed || c.walkSpeed;
      this.setVelocityX(Math.sign(dx) * speed);
      this.anim(c.runSpeed ? 'run' : 'walk');
      return;
    }

    // patrol around home
    this.mode = 'patrol';
    if (time < this.pauseUntil) {
      this.setVelocityX(0);
      this.anim('idle');
      return;
    }
    const edge = this.home + this.patrolDir * this.patrolRadius;
    if ((this.patrolDir > 0 && this.x >= edge) || (this.patrolDir < 0 && this.x <= edge)) {
      this.patrolDir *= -1;
      this.pauseUntil = time + Phaser.Math.Between(900, 1800);
      return;
    }
    this.setVelocityX(this.patrolDir * c.walkSpeed);
    this.setFlipX(this.patrolDir < 0);
    this.anim('walk');
  }

  drawBar(time) {
    const g = this.hpBar.clear();
    if (!this.alive || (this.mode !== 'chase' && this.mode !== 'attack' && time > this.barShowUntil)) return;
    const w = 40, h = 6, x = Math.round(this.x - w / 2), y = Math.round(this.y - 84);
    const f = Phaser.Math.Clamp(this.hp / this.cfg.hp, 0, 1);
    g.setDepth(this.depth + 0.3);
    g.fillStyle(0x1a0f0a, 0.85).fillRect(x - 2, y - 2, w + 4, h + 4);
    g.fillStyle(0x4a1d16, 1).fillRect(x, y, w, h);
    g.fillStyle(f > 0.5 ? 0xd8c24a : 0xd8573a, 1).fillRect(x, y, Math.round(w * f), h);
    // one notch per hit point
    g.fillStyle(0x1a0f0a, 1);
    for (let i = 1; i < this.cfg.hp; i++) g.fillRect(x + Math.round((w * i) / this.cfg.hp), y, 1, h);
  }

  startAttack(time, attacks) {
    const names = Object.keys(attacks);
    this.attackName = Phaser.Utils.Array.GetRandom(names);
    this.hitFrame = attacks[this.attackName];
    this.hitDone = false;
    this.mode = 'attack';
    this.setVelocityX(0);
    this.nextAttackAt = time + this.cfg.cooldownMs;
    this.anim(this.attackName, false);
    if (!this.attackName.startsWith('shot')) {
      this.scene.game.audio?.playAt(this.cfg.pack.includes('spear') ? 'spear_thrust' : 'sword_swing', this.x, this.scene,
        { detune: Phaser.Math.Between(-100, 100) });
    }
  }

  onFrame(anim, frame) {
    if (this.mode !== 'attack' || this.hitDone) return;
    if (anim.key !== `${this.cfg.pack}_${this.attackName}` || anim.frames.indexOf(frame) < this.hitFrame) return;
    this.hitDone = true;
    if (this.attackName.startsWith('shot')) return this.releaseArrow();
    const target = this.scene.playerTarget?.();
    const reach = this.cfg.keepAway ? this.cfg.meleeRange + 20 : this.cfg.attackRange + 20;
    const facing = this.flipX ? -1 : 1;
    if (target && Math.abs(target.x - this.x) <= reach && Math.sign(target.x - this.x) === facing
      && Math.abs(target.y - this.y) <= this.vertRange) {
      this.scene.events.emit('enemy-hit', this, target);
    }
  }

  onAnimDone(anim) {
    const k = anim.key.slice(this.cfg.pack.length + 1);
    if (k === 'dead') return;
    if (this.mode === 'attack' || this.mode === 'hurt') this.mode = 'chase';
  }

  releaseArrow() {
    const c = this.cfg;
    const facing = this.flipX ? -1 : 1;
    const arrow = this.scene.physics.add.image(this.x + c.arrowOffset.x * facing, this.y + c.arrowOffset.y, 'arrow')
      .setFlipX(facing < 0).setDepth(this.depth + 0.1);
    arrow.body.setAllowGravity(false);
    arrow.body.setSize(40, 4);
    arrow.setVelocityX(c.arrowSpeed * facing);
    arrow.startX = arrow.x;
    arrow.damage = c.damage;
    this.scene.game.audio?.playAt('arrow_shot', this.x, this.scene);
    this.scene.trackArrow?.(arrow, c.arrowRange, this);
  }

  destroy(fromScene) {
    this.shadow?.destroy();
    this.hpBar?.destroy();
    super.destroy(fromScene);
  }
}
