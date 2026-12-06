import { GAME, GROUND, HORSE, COURIER } from '../config/game.js';
import { PART1, PLANTS, PARALLAX, PROPS, MINE, DUSK, CHIMNEYS } from '../config/world.js';
import { Courier } from '../entities/Courier.js';
import { Horse } from '../entities/Horse.js';
import { Skeleton } from '../entities/Skeleton.js';
import { Prompt } from '../ui/Prompt.js';
import { Combat } from '../systems/Combat.js';
import { LevelState } from '../systems/LevelState.js';
import { GoalMarker } from '../ui/GoalMarker.js';

// Depth layers (higher = drawn on top)
const DEPTH = {
  sky: -1, mountains: 0, forest: 1, pinesBack: 2, buildings: 3, props: 3.5, gapPlants: 4,
  ground: 5, fireflies: 5.5, shadow: 6, player: 7, ui: 20,
};
const hex = (s) => parseInt(s.slice(1), 16);

export class WorldScene extends Phaser.Scene {
  constructor() { super('World'); }

  create() {
    // the level (config/levels.js): a new LevelState every time the street (re)starts
    // Phaser reuses this scene object when a level restarts: clear the flags of the previous run
    // (a leftover levelDone blocked the doors from level 2 on)
    this.levelDone = false;
    this.entering = false;
    const index = this.registry.get('levelIndex') ?? GAME.startLevel;
    this.registry.set('levelIndex', index);
    this.level = this.game.level = new LevelState(this.game, index);
    this.game.audio?.music('music_street');
    this.events.once('shutdown', () => this.game.audio?.stopLoops());

    this.rng = new Phaser.Math.RandomDataGenerator(['zwiggy-part1']);  // same layout every run
    this.layoutBuildings();

    this.physics.world.setBounds(0, 0, this.worldWidth, GAME.height);
    this.cameras.main.setBounds(0, 0, this.worldWidth, GAME.height);

    this.createBackground();
    this.createGround();
    this.placeBuildings();
    this.placeProps();
    this.decorateGaps();
    this.placeMineEntrance();
    // dusk: everything built so far is scenery and gets the evening light; characters (made below) don't,
    // so they keep their full colours and stand out
    if (DUSK.enabled) {
      this.applyDusk(this.children.list.filter((o) => o.scrollFactorX === 1));
      this.addFireflies();
    }
    this.addChimneySmoke();

    const warehouse = this.buildings[0];
    this.courier = new Courier(this, warehouse.x + warehouse.width * 0.55);
    this.courier.setDepth(DEPTH.player);
    this.courier.shadow.setDepth(DEPTH.shadow);
    this.physics.add.collider(this.courier, this.groundBody);

    // the horse waits beside the warehouse (First Delivery board), facing the road
    this.horse = new Horse(this, warehouse.x + HORSE.startOffsetX);
    this.horse.setDepth(DEPTH.player - 0.5);   // a parked horse stands behind the courier
    this.horse.shadow.setDepth(DEPTH.shadow);
    this.physics.add.collider(this.horse, this.groundBody);
    this.rideKeys = this.input.keyboard.addKeys({ mount: 'ENTER', recall: HORSE.recallKey });

    this.spawnEnemies();
    // bullets stop in the ground; arrows fly over it
    this.combat = new Combat(this, {
      depth: DEPTH.player,
      isSolid: (_x, y) => y >= GROUND.feetY + 4,
      bounds: () => ({ width: this.worldWidth, height: GAME.height }),
    });
    this.events.on('player-dead', () => this.onPlayerDead());
    this.input.setDefaultCursor('crosshair');
    this.input.mouse?.disableContextMenu();
    if (!this.scene.isActive('HUD')) this.scene.launch('HUD');

    const cam = this.cameras.main;
    cam.startFollow(this.courier, true, 0.12, 0.12);
    cam.setFollowOffset(0, 0);
    cam.setDeadzone(120, 80);
    cam.setRoundPixels(true);

    this.prompt = new Prompt(this, DEPTH.ui);
    this.doors = this.buildings.filter((b) => b.door).map((b) => ({
      from: b.x + b.door.from, to: b.x + b.door.to, scene: b.door.scene, name: b.name,
    }));
    this.doors.push(this.mineDoor);
    this.events.on('wake', (_sys, data) => this.onReturn(data));
    this.registry.set('koText', 'back to the warehouse...');

    this.setupLevel();
    // scene events outlive a restart in Phaser: drop this run's listeners when the scene shuts down
    this.events.once('shutdown', () => {
      for (const e of ['enemy-hit', 'enemy-dead', 'player-dead', 'wake']) this.events.off(e);
      this.game.events.off('level-complete', this.onLevelComplete, this);
    });

    // index.html?cave starts inside the test mine
    if (GAME.startInCave) {
      this.courier.setPosition((this.mineDoor.from + this.mineDoor.to) / 2, GROUND.feetY);
      this.time.delayedCall(50, () => this.enterDoor(this.mineDoor));
    }

    if (GAME.debug) {
      this.addDebugLabels();
      // K = hit the nearest skeleton (stand-in for the Stage 6 gun)
      this.input.keyboard.on('keydown-K', () => {
        const t = this.playerTarget() ?? this.courier;
        const near = this.enemies.filter((e) => e.alive && Math.abs(e.x - t.x) < 260)
          .sort((a, b) => Math.abs(a.x - t.x) - Math.abs(b.x - t.x))[0];
        near?.takeHit(1, t.x);
      });
    }
  }

  // ---- enemies ----
  // x of a level position: { building, dx } or { afterSign }
  levelX(at) {
    if (at.afterSign !== undefined) {
      const sign = this.layout[this.layout.length - 1];
      return sign.x + sign.width + at.afterSign;
    }
    const b = this.layout.find((l) => l.key === at.building);
    if (!b) throw new Error(`levels.js: no building ${at.building}`);
    return b.x + (at.dx ?? 0);
  }

  spawnSkeleton({ type, tag, at, ...opts }) {
    const s = new Skeleton(this, this.levelX(at), type, opts);
    s.tag = tag;
    s.setDepth(DEPTH.player - 0.2);
    s.shadow.setDepth(DEPTH.shadow);
    this.physics.add.collider(s, this.groundBody);
    this.enemies.push(s);
    this.level.spawned(tag);
    return s;
  }

  spawnEnemies() {
    this.enemies = [];
    for (const e of this.level.cfg.enemies) this.spawnSkeleton(e);
    this.events.on('enemy-dead', (e) => this.level.killed(e.tag));
    // a sword / spear / arrow connects: the courier loses health (also when hit on horseback)
    this.events.on('enemy-hit', (enemy, target, damage) => {
      const amount = damage ?? enemy?.cfg.damage ?? 10;
      if (!this.courier.takeDamage(amount, enemy?.x ?? target.x)) return;
      if (target === this.horse) {
        this.horse.setTint(0xff5a4a); this.horse.rider.setTint(0xff5a4a);
        this.time.delayedCall(140, () => { this.horse.clearTint(); this.horse.rider.clearTint(); });
      }
      this.cameras.main.shake(140, 0.005);
    });
  }

  // ---- the level: package, delivery, return ----
  setupLevel() {
    const t = this.level.cfg.target;
    this.marker = new GoalMarker(this, DEPTH.ui - 1);
    this.warehouseDoor = this.doors.find((d) => d.scene === 'WarehouseInterior');
    this.target = null;   // a mine level has no house: never keep the previous level's
    if (t.building) this.target = { x: this.levelX({ building: t.building, dx: t.doorX }), name: t.name, key: t.building };
    this.game.events.on('level-complete', this.onLevelComplete, this);
    // the HUD shows the level title (a moment later, so a freshly launched HUD is ready)
    this.time.delayedCall(120, () => this.game.events.emit('level-start', this.level));
  }

  // the street half of the delivery: walking out of the warehouse with the package springs the ambush
  springAmbush() {
    this.level.ambushSpawned = true;
    if (this.level.cfg.ambush.length) {
      this.game.audio?.play('ambush');
      this.time.delayedCall(600, () => this.game.audio?.say('v_ambush'));
    }
    // ambushers come for you: they see you from far away and never give up the chase
    for (const a of this.level.cfg.ambush) this.spawnSkeleton({ aggroRange: 1600, leash: 100000, ...a });
    if (this.level.cfg.ambush.length) this.cameras.main.shake(200, 0.004);
  }

  deliverHere() {
    const { target } = this;
    this.level.deliver();
    this.game.audio?.play('deliver');
    // the resident answers through the door (tools/make_audio.py: one voice per level)
    this.time.delayedCall(500, () => this.game.audio?.say('v_thanks', 1, this.level.number));
    this.courier.setCarrying(false);
    // the resident stays indoors: the parcel is left on the step, a warm light shows in the doorway
    const parcel = this.add.image(target.x + 14, GROUND.buildingBaseY + 2, 'prop_parcel').setOrigin(0.5, 1).setDepth(DEPTH.props);
    if (DUSK.enabled) this.applyDusk([parcel]);
    const glow = this.add.image(target.x, GROUND.buildingBaseY - 30, 'glow').setTint(0xffb060).setScale(0.5).setAlpha(0)
      .setBlendMode(Phaser.BlendModes.ADD).setDepth(DEPTH.props + 0.1);
    this.tweens.add({ targets: glow, alpha: 0.9, duration: 300, yoyo: true, hold: 2200 });
    const say = this.add.text(target.x, GROUND.buildingBaseY - 110, `"${this.level.cfg.thanks}"`, {
      fontFamily: 'monospace', fontSize: '15px', color: '#f4e6cf', backgroundColor: '#1b120cd9',
      padding: { x: 8, y: 5 }, resolution: 2, wordWrap: { width: 280 }, align: 'center',
    }).setOrigin(0.5, 1).setDepth(DEPTH.ui);
    this.tweens.add({ targets: say, alpha: 0, delay: 3200, duration: 500, onComplete: () => say.destroy() });
    this.springReturnAmbush();
  }

  // the second wave: riders who wait for you to head home
  springReturnAmbush() {
    const wave = this.level.cfg.returnAmbush;
    if (!wave.length || this.level.returnSpawned) return;
    this.level.returnSpawned = true;
    this.time.delayedCall(1600, () => {
      for (const a of wave) this.spawnSkeleton({ aggroRange: 1600, leash: 100000, ...a });
      this.game.audio?.play('ambush');
      this.game.audio?.say('v_ambush');
      this.level.toast('Ambush on the road home!');
      this.cameras.main.shake(200, 0.004);
    });
  }

  onLevelComplete() {
    this.levelDone = true;
    this.game.audio?.stopLoops();
    this.game.audio?.play('fanfare');
    this.time.delayedCall(1600, () => this.game.audio?.say('v_complete'));
    this.courier.frozen = true;
    this.horse.frozen = true;
    this.courier.setVelocityX(0);
    if (this.horse.ridden) this.horse.setVelocityX(0);
    this.marker.hide();
  }

  // where the guide arrow points on the street
  goalPoint() {
    const goal = this.level.nextGoal();
    const door = this.warehouseDoor;
    if (goal === 'pickup' || goal === 'warehouse') return { x: (door.from + door.to) / 2, y: GROUND.buildingBaseY - 150 };
    if (goal === 'target') {
      if (this.target) return { x: this.target.x, y: GROUND.buildingBaseY - 130 };
      return { x: (this.mineDoor.from + this.mineDoor.to) / 2, y: GROUND.buildingBaseY - 150 };   // the mine
    }
    // only a fight left: point at the nearest skeleton the level still needs defeated
    const tags = this.level.objectives.filter((o) => o.type === 'kill' && !o.done).map((o) => o.tag);
    const me = this.horse.ridden ? this.horse : this.courier;
    const foe = this.enemies.filter((e) => e.alive && tags.includes(e.tag))
      .sort((a, b) => Math.abs(a.x - me.x) - Math.abs(b.x - me.x))[0];
    if (foe) return { x: foe.x, y: foe.y - 120 };
    return null;
  }

  updateLevel(mover) {
    if (this.levelDone) return null;
    const g = this.goalPoint();
    if (g) this.marker.show(g.x, g.y); else this.marker.hide();
    // back at the warehouse door with everything done
    const d = this.warehouseDoor;
    if (this.level.readyToReturn() && mover.x > d.from - 40 && mover.x < d.to + 40) this.level.atWarehouse();
    // at the delivery door
    if (this.target && this.level.canDeliver(this.target.key) && Math.abs(mover.x - this.target.x) < 44) {
      return this.horse.ridden ? 'dismount' : 'deliver';
    }
    return null;
  }

  // ---- player death ----
  onPlayerDead() {
    if (this.horse.ridden) {
      // thrown off the horse: the courier falls beside it
      this.dismountHorse();
      this.courier.play('courier_death');
    }
    this.time.delayedCall(COURIER.respawnDelayMs, () => {
      const cam = this.cameras.main;
      cam.fadeOut(400, 0, 0, 0);
      cam.once('camerafadeoutcomplete', () => {
        const w = this.buildings[0];
        this.courier.respawn(w.x + w.width * 0.55);
        if (this.horse.mode !== 'ridden') {
          this.horse.mode = 'parked';
          this.horse.setVelocityX(0);
          this.horse.body.reset(w.x + HORSE.startOffsetX, GROUND.feetY);
        }
        cam.fadeIn(400, 0, 0, 0);
      });
    });
  }

  // what enemies react to: the horse while ridden, else the courier (not while indoors)
  playerTarget() {
    if (this.courier?.dead) return null;
    if (this.horse?.ridden) return this.horse;
    if (!this.courier || this.entering || this.courier.mounted) return null;
    return this.courier;
  }

  // test entrance to the Old Gold Mine at the east end of the road (Part 3 underground, cave test)
  placeMineEntrance() {
    const x = this.worldWidth - MINE.fromEnd;
    const frame = this.add.image(x, GROUND.buildingBaseY + 4, 'cave_mine_frame_big').setOrigin(0.5, 1).setDepth(DEPTH.buildings);
    // the dark tunnel behind the timber frame, and a rocky hill around it
    this.add.rectangle(x, GROUND.buildingBaseY, frame.width * 0.62, frame.height * 0.82, 0x0d0810)
      .setOrigin(0.5, 1).setDepth(DEPTH.buildings - 0.1);
    for (const [dx, key] of [[-150, 'cave_stalagmite_tall'], [-118, 'cave_stalagmite_short'], [140, 'cave_stalagmite_tall'],
      [170, 'cave_stalagmite_short'], [-90, 'cave_crate'], [100, 'cave_minecart']]) {
      this.add.image(x + dx, GROUND.buildingBaseY + 3, key).setOrigin(0.5, 1).setDepth(DEPTH.props);
    }
    this.mineDoor = { from: x - 56, to: x + 56, scene: 'Cave', name: 'Old Gold Mine' };
  }

  // W at a door: fade out, sleep the street (keeps its state), open the room
  enterDoor(door) {
    this.entering = true;
    this.game.audio?.stopLoops();
    this.game.audio?.play(door.scene === 'Cave' ? 'land' : 'door');
    this.courier.frozen = true;
    this.prompt.hide();
    this.cameras.main.fadeOut(250, 0, 0, 0);
    this.cameras.main.once('camerafadeoutcomplete', () => {
      this.scene.sleep();
      this.scene.launch(door.scene);
    });
  }

  onReturn() {
    this.entering = false;
    this.game.audio?.music('music_street');
    this.game.audio?.play('door', { volume: 0.7 });
    this.courier.frozen = false;
    // the package may have been picked up (warehouse) or delivered (mine) meanwhile
    this.courier.setCarrying(this.level.carrying);
    if (this.level.carrying && !this.level.ambushSpawned) this.springAmbush();
    // ignore the W press that was used to exit (and any Enter/H pressed inside)
    this.courier.keys.use.reset();
    this.rideKeys.mount.reset();
    this.rideKeys.recall.reset();
    this.cameras.main.fadeIn(250, 0, 0, 0);
  }

  nearDoor() {
    const x = this.courier.x;
    return this.doors.find((d) => x > d.from && x < d.to);
  }

  // x positions from the blueprint order and gaps
  layoutBuildings() {
    let x = PART1.startPadding;
    this.layout = PART1.buildings.map((b) => {
      const w = this.textures.get(b.key).getSourceImage().width;
      const entry = { ...b, x, width: w };
      x += w + b.gapAfter;
      return entry;
    });
    this.worldWidth = x + PART1.endPadding;
  }

  createBackground() {
    const { width } = GAME;
    const mKey = DUSK.enabled ? 'mountains_dusk' : 'mountains_loop';
    const fKey = DUSK.enabled ? 'forest_dusk' : 'forest_loop';
    if (DUSK.enabled) this.createDuskSky();
    const m = this.textures.get(mKey).getSourceImage();
    this.mountains = this.add.tileSprite(0, 364, width, m.height, mKey)
      .setOrigin(0, 1).setScrollFactor(0).setDepth(DEPTH.mountains);
    // continue the mountains' bottom tree line down behind the forest layer (no sky gap)
    if (DUSK.enabled) {
      const [a, b] = DUSK.horizon.map(hex);
      this.add.graphics().setScrollFactor(0).setDepth(DEPTH.mountains)
        .fillGradientStyle(a, a, b, b, 1).fillRect(0, 362, width, 120);
    } else {
      this.add.rectangle(0, 362, width, 120, 0x21668b).setOrigin(0, 0).setScrollFactor(0).setDepth(DEPTH.mountains);
    }
    const f = this.textures.get(fKey).getSourceImage();
    this.forest = this.add.tileSprite(0, GROUND.buildingBaseY + 3, width, f.height, fKey)
      .setOrigin(0, 1).setScrollFactor(0).setDepth(DEPTH.forest);
  }

  // ---- dusk ----
  // sky: a vertical gradient in bands (DUSK.sky), with a low sun glowing behind the mountains
  createDuskSky() {
    const { width, height } = GAME;
    const g = this.add.graphics().setScrollFactor(0).setDepth(DEPTH.sky);
    const stops = DUSK.sky;
    for (let i = 0; i < stops.length - 1; i++) {
      const [p0, c0] = stops[i], [p1, c1] = stops[i + 1];
      g.fillGradientStyle(hex(c0), hex(c0), hex(c1), hex(c1), 1).fillRect(0, p0 * height, width, (p1 - p0) * height + 1);
    }
    const sun = DUSK.sun;
    this.add.image(width * sun.x, sun.y, 'glow').setScale(sun.radius / 128).setTint(sun.color).setAlpha(sun.alpha)
      .setBlendMode(Phaser.BlendModes.ADD).setScrollFactor(0).setDepth(DEPTH.sky);
  }

  // the evening light at height y: warm sunset at the top of the scene, cool and dim at the bottom
  duskAt(y) {
    const L = DUSK.light;
    const t = Phaser.Math.Clamp((y - L.fromY) / (L.toY - L.fromY), 0, 1);
    const a = Phaser.Display.Color.ValueToColor(hex(L.top)), b = Phaser.Display.Color.ValueToColor(hex(L.bottom));
    const c = Phaser.Display.Color.Interpolate.ColorWithColor(a, b, 100, Math.round(t * 100));
    return Phaser.Display.Color.GetColor(c.r, c.g, c.b);
  }

  applyDusk(objects) {
    for (const o of objects) {
      if (o.setTint && o.getTopLeft) {
        const top = this.duskAt(o.getTopLeft().y), bottom = this.duskAt(o.getBottomLeft().y);
        o.setTint(top, top, bottom, bottom);
      } else if (o.isFilled) {
        // shapes have no tint: multiply their fill colour instead
        const f = Phaser.Display.Color.IntegerToColor(o.fillColor);
        const d = Phaser.Display.Color.IntegerToColor(this.duskAt(o.getCenter().y));
        o.fillColor = Phaser.Display.Color.GetColor((f.red * d.red) / 255, (f.green * d.green) / 255, (f.blue * d.blue) / 255);
      }
    }
  }

  // slow smoke wisps from the chimneys (drawn behind the buildings' fronts, in the evening light)
  addChimneySmoke() {
    for (const c of CHIMNEYS) {
      const b = this.buildings.find((x) => x.key === c.building);
      if (!b) continue;
      const top = b.img.y - b.img.height;
      const s = this.add.sprite(b.x + c.x + 3, top + c.y + 5, 'fx_chimney').setOrigin(0.5, 1)
        .setScale(0.7 * (c.scale ?? 1)).setTint(0xc4b8bc).setAlpha(0.34).setDepth(DEPTH.buildings - 0.05);
      s.play({ key: 'fx_chimney', startFrame: Phaser.Math.Between(0, 5) });
    }
  }

  // fireflies drifting low over the road and the gardens
  addFireflies() {
    const n = Math.round(this.worldWidth / DUSK.fireflySpacing);
    for (let i = 0; i < n; i++) {
      const x = this.rng.between(0, this.worldWidth), y = this.rng.between(470, 640);
      const fly = this.add.image(x, y, 'glow').setScale(0.06).setTint(0xd8ff7a).setAlpha(0)
        .setBlendMode(Phaser.BlendModes.ADD).setDepth(DEPTH.fireflies);
      const dot = this.add.rectangle(x, y, 2, 2, 0xf4ffb0).setAlpha(0).setDepth(DEPTH.fireflies);
      const dur = this.rng.between(2200, 4200);
      this.tweens.add({ targets: [fly, dot], x: x + this.rng.between(-60, 60), y: y + this.rng.between(-40, 30),
        duration: dur * 2, yoyo: true, repeat: -1, ease: 'Sine.easeInOut' });
      this.tweens.add({ targets: [fly, dot], alpha: { from: 0, to: 0.9 }, duration: dur / 2, yoyo: true, repeat: -1,
        hold: this.rng.between(200, 900), repeatDelay: this.rng.between(400, 2500), delay: this.rng.between(0, 3000),
        ease: 'Sine.easeInOut' });
    }
  }

  createGround() {
    // the seamless ground from the approved mockup: grass edge, dirt path, thick undergrowth.
    // ground_forest_v2 is drawn at the buildings' pixel scale (tools/process_ground.py).
    // Its dirt path is rows 16-26; feet stand on row GROUND.stripFeetRow.
    const top = GROUND.feetY - GROUND.stripFeetRow;
    const strip = this.textures.get('ground_forest').getSourceImage();
    this.add.rectangle(0, top + 48, this.worldWidth, GAME.height, 0x163d2b).setOrigin(0, 0).setDepth(DEPTH.ground);
    // a second, offset band of the same undergrowth fills the space below the path
    this.add.tileSprite(0, top + 38, this.worldWidth, strip.height, 'ground_forest')
      .setOrigin(0, 0).setDepth(DEPTH.ground).setTilePosition(strip.width / 2, 0).setTint(0xb8c4b8);
    this.add.tileSprite(0, top, this.worldWidth, strip.height, 'ground_forest').setOrigin(0, 0).setDepth(DEPTH.ground);

    // one invisible static collision surface for the whole street
    this.groundBody = this.add.rectangle(this.worldWidth / 2, GROUND.feetY + 20, this.worldWidth, 40);
    this.physics.add.existing(this.groundBody, true);
  }

  placeBuildings() {
    this.buildings = this.layout.map((b) => {
      // bottom-centre anchor: every building sits exactly on the same base line
      const img = this.add.image(b.x + b.width / 2, GROUND.buildingBaseY + (b.sink ?? 0), b.key).setOrigin(0.5, 1).setDepth(DEPTH.buildings);
      return { ...b, img };
    });
  }

  // supply crates, sacks and barrels standing in front of buildings (config: PROPS in world.js)
  placeProps() {
    const placed = [];
    for (const p of PROPS) {
      const b = this.layout.find((l) => l.key === p.building);
      const base = p.on !== undefined ? placed[p.on].getTopLeft().y : GROUND.buildingBaseY + 2;
      const img = this.add.image(b.x + p.x, base, `prop_${p.key}`).setOrigin(0, 1).setDepth(DEPTH.props);
      placed.push(img);
    }
  }

  // fill the empty space between buildings with approved nature assets
  decorateGaps() {
    const gaps = [{ from: 0, to: this.layout[0].x }];
    for (let i = 0; i < this.layout.length; i++) {
      const b = this.layout[i];
      const next = this.layout[i + 1];
      gaps.push({ from: b.x + b.width, to: next ? next.x : this.worldWidth });
    }
    for (const g of gaps) {
      const w = g.to - g.from;
      if (w < 60) continue;
      // tall pines stand behind, roughly one per 180 px of gap
      const pines = Math.max(1, Math.floor(w / 180));
      for (let i = 0; i < pines; i++) {
        const x = g.from + (w * (i + 0.5)) / pines + this.rng.between(-24, 24);
        this.add.image(x, GROUND.buildingBaseY + 2, this.rng.pick(PLANTS.pines)).setOrigin(0.5, 1).setDepth(DEPTH.pinesBack);
      }
      // bushes and small plants along the base, kept inside the gap so doors stay clear
      let x = g.from + 12;
      while (x < g.to - 36) {
        const key = this.rng.frac() < 0.45 ? this.rng.pick(PLANTS.bushes) : this.rng.pick(PLANTS.small);
        const img = this.add.image(x, GROUND.buildingBaseY + 4, key).setOrigin(0, 1).setDepth(DEPTH.gapPlants);
        if (x + img.width > g.to - 8) { img.destroy(); break; }
        x += img.width + this.rng.between(4, 32);
      }
    }
  }

  addDebugLabels() {
    for (const b of this.buildings) {
      this.add.text(b.img.x, 60, b.name, { fontFamily: 'monospace', fontSize: '16px', color: '#fff', backgroundColor: '#0008' })
        .setOrigin(0.5, 0).setDepth(DEPTH.ui);
    }
    this.debugText = this.add.text(8, 120, '', { fontFamily: 'monospace', fontSize: '16px', color: '#fff', backgroundColor: '#0008' })
      .setScrollFactor(0).setDepth(DEPTH.ui);
  }

  mountHorse() {
    const { courier, horse } = this;
    courier.setMounted(true);
    horse.setFlipX(courier.flipX);
    horse.mount();
    horse.setDepth(DEPTH.player);
    this.cameras.main.startFollow(horse, true, 0.12, 0.12);
  }

  dismountHorse() {
    const { courier, horse } = this;
    horse.dismount();
    horse.setDepth(DEPTH.player - 0.5);
    // step off on the near side of the horse, facing the same way
    const side = horse.flipX ? 1 : -1;
    const x = Phaser.Math.Clamp(horse.x + side * 20, 24, this.worldWidth - 24);
    courier.setPosition(x, GROUND.feetY).setFlipX(horse.flipX);
    courier.setMounted(false);
    this.cameras.main.startFollow(courier, true, 0.12, 0.12);
  }

  nearHorse() {
    const { courier, horse } = this;
    return horse.mode === 'parked' && Math.abs(courier.x - horse.x) < HORSE.mountRange && !courier.mounted
      && courier.body.blocked.down;
  }

  update(_time, delta) {
    const { courier, horse } = this;
    const JustDown = Phaser.Input.Keyboard.JustDown;
    const mountPressed = JustDown(this.rideKeys.mount);
    const recallPressed = JustDown(this.rideKeys.recall);
    this.combat.update(delta / 1000);

    const atDoor = this.entering || courier.dead ? null : this.updateLevel(horse.ridden ? horse : courier);
    if (this.levelDone) {
      this.prompt.hide();
    } else if (atDoor === 'deliver') {
      this.prompt.show(this.target.x, GROUND.feetY - 96, 'E', 'Deliver package');
      if (JustDown(courier.keys.interact)) this.deliverHere();
      if (mountPressed && this.nearHorse()) this.mountHorse();
    } else if (atDoor === 'dismount') {
      this.prompt.show(this.target.x, GROUND.feetY - 130, 'Enter', 'Dismount to deliver');
      const onGround = horse.body.blocked.down || horse.body.touching.down;
      if (mountPressed && onGround) this.dismountHorse();
    } else if (this.entering || courier.dead) {
      this.prompt.hide();
    } else if (horse.ridden) {
      // dismount only on the ground, so the courier never pops out mid-air
      const onGround = horse.body.blocked.down || horse.body.touching.down;
      if (mountPressed && onGround) this.dismountHorse();
      this.prompt.hide();
    } else {
      // door (W) and horse (Enter) use different keys, so both work even when the horse is parked at a door;
      // the prompt shows whichever is closer
      const door = this.nearDoor();
      const horseNear = this.nearHorse();
      const doorX = door ? (door.from + door.to) / 2 : 0;
      if (horseNear && (!door || Math.abs(horse.x - courier.x) < Math.abs(doorX - courier.x))) {
        this.prompt.show(horse.x, GROUND.feetY - 96, 'Enter', 'Mount');
      } else if (door) {
        this.prompt.show(doorX, GROUND.feetY - 92, 'W', 'Enter');
      } else {
        this.prompt.hide();
      }
      if (horseNear && mountPressed) this.mountHorse();
      else if (door && JustDown(courier.keys.use)) this.enterDoor(door);
      if (recallPressed && Math.abs(horse.x - courier.x) > HORSE.recallStopDistance + 8) horse.recall(courier);
    }


    const sx = this.cameras.main.scrollX;
    this.mountains.tilePositionX = sx * PARALLAX.mountains;
    this.forest.tilePositionX = sx * PARALLAX.forest;
    if (this.debugText) {
      const c = horse.ridden ? horse : courier;
      this.debugText.setText(`x ${c.x.toFixed(0)}  y ${c.y.toFixed(0)}  anim ${c.anims.currentAnim?.key ?? c.frame.name}  horse ${horse.mode}  world ${this.worldWidth}`);
    }
  }
}
