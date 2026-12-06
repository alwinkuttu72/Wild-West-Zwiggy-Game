import { COURIER } from '../config/game.js';
import { CAVE } from '../config/cave.js';
import { Courier } from '../entities/Courier.js';
import { Skeleton } from '../entities/Skeleton.js';
import { Prompt } from '../ui/Prompt.js';
import { Combat } from '../systems/Combat.js';
import { GoalMarker } from '../ui/GoalMarker.js';

// The Old Gold Mine (test cave). Built from the text map in config/cave.js:
//   rock tiles pick their edge/corner piece from their neighbours, and each solid tile's collision box
//   is the measured rock area of that piece (rock.json), so you stand on the rock, not on the tile's top.
// Entered from the mine entrance at the east end of the street; the street sleeps meanwhile.
const DEPTH = { bg: 0, wood: 1, ladder: 1.5, rock: 2, plank: 2.5, props: 3, glow: 3.5, shadow: 6, enemy: 6.8, player: 7, ui: 20 };

export class CaveScene extends Phaser.Scene {
  constructor() { super('Cave'); }

  create() {
    const T = CAVE.tile;
    this.T = T;
    this.map = CAVE.map;
    this.rows = this.map.length;
    this.cols = this.map[0].length;
    this.map.forEach((r, i) => { if (r.length !== this.cols) throw new Error(`cave map row ${i} is ${r.length} wide, not ${this.cols}`); });
    this.W = this.cols * T;
    this.H = this.rows * T;
    this.rockMeta = this.cache.json.get('cave_rock_meta');
    this.woodMeta = this.cache.json.get('cave_wood_meta');
    this.rng = new Phaser.Math.RandomDataGenerator(['zwiggy-cave']);

    this.physics.world.setBounds(0, 0, this.W, this.H);
    const cam = this.cameras.main;
    cam.setBounds(0, 0, this.W, this.H);
    cam.setBackgroundColor(CAVE.bgColor);

    this.bg = this.add.tileSprite(0, 0, this.scale.width, this.scale.height, 'cave_bg')
      .setOrigin(0).setScrollFactor(0).setDepth(DEPTH.bg);

    this.buildRock();
    this.buildPlanks();
    this.buildLadders();
    this.placeMarkers();

    // the courier
    const start = this.markers.P ?? this.markers.E;
    this.start = start;
    this.courier = new Courier(this, start.x, start.floor, { flatFloor: false, dustTint: 0x8a7468 }).setDepth(DEPTH.player);
    this.game.audio?.music('music_cave');
    this.time.delayedCall(900, () => this.game.audio?.say('v_cave', 0.8));
    this.courier.shadow.setDepth(DEPTH.shadow);
    this.physics.add.collider(this.courier, this.rock);
    this.physics.add.collider(this.courier, this.planks, null, (c) => c.canLandOnPlank());

    // skeletons
    // the level may add more skeletons to the mine (levels.js caveExtra: { type, col, row } on the map grid)
    const lvl = this.game.level;
    for (const e of lvl?.cfg.caveExtra ?? []) {
      this.enemySpawns.push({ x: e.col * CAVE.tile + CAVE.tile / 2, floor: this.floorAt(e.col, e.row), type: e.type });
    }
    this.enemySpawns.forEach((e, i) => { e.id = i; });
    // skeletons already killed this level stay dead
    const alive = this.enemySpawns.filter((e) => !lvl?.caveDead.has(e.id));
    this.enemies = alive.map((e) => {
      const s = new Skeleton(this, e.x, e.type, {
        y: e.floor, leash: CAVE.enemyLeash, patrolRadius: CAVE.enemyPatrol, vertRange: CAVE.enemyVertRange,
      });
      s.setDepth(DEPTH.enemy);
      s.shadow.setDepth(DEPTH.shadow);
      this.physics.add.collider(s, this.rock);
      this.physics.add.collider(s, this.planks);
      s.caveId = e.id;
      return s;
    });
    this.combat = new Combat(this, {
      sparks: true,
      depth: DEPTH.player,
      isSolid: (x, y) => this.isSolid(x, y),
      bounds: () => ({ width: this.W, height: this.H }),
    });
    this.events.on('enemy-hit', (enemy, target, damage) => {
      if (!this.courier.takeDamage(damage ?? enemy?.cfg.damage ?? 10, enemy?.x ?? target.x)) return;
      this.cameras.main.shake(140, 0.005);
    });
    this.events.on('player-dead', () => this.onPlayerDead());
    this.registry.set('koText', 'back to the mine entrance...');

    cam.startFollow(this.courier, true, 0.12, 0.12);
    cam.setDeadzone(120, 80);
    cam.setRoundPixels(true);
    cam.fadeIn(300, 0, 0, 0);

    this.prompt = new Prompt(this, DEPTH.ui);
    this.marker = new GoalMarker(this, DEPTH.ui - 1);
    this.leaving = false;

    // the level: entering counts for 'reach', mine skeletons are tagged 'mine'
    this.level = this.game.level;
    this.courier.setCarrying(!!this.level?.carrying);
    for (const e of this.enemies) e.tag = 'mine';
    // count the mine's skeletons once, on the first visit
    if (this.level && !this.level.caveSeeded) {
      this.level.caveSeeded = true;
      for (let i = 0; i < this.enemies.length; i++) this.level.spawned('mine');
    }
    this.events.on('enemy-dead', (e) => { this.level?.caveDead.add(e.caveId); this.level?.killed(e.tag); });
    this.time.delayedCall(350, () => this.level?.entered('Cave'));
    this.events.once('shutdown', () => {
      for (const e of ['enemy-hit', 'enemy-dead', 'player-dead']) this.events.off(e);
    });
  }

  // ---------- map helpers ----------
  cell(c, r) {
    if (r < 0 || r >= this.rows || c < 0 || c >= this.cols) return '#';   // outside the map is rock
    return this.map[r][c];
  }

  isRock(c, r) { return this.cell(c, r) === '#'; }

  // ---------- rock ----------
  buildRock() {
    const T = this.T;
    const frames = this.rockMeta.frames;
    this.solidRect = [];   // per cell: collision rectangle (or null), for bullets
    const variants = Object.entries(CAVE.fillVariants);
    const runs = [];       // [row] -> horizontal runs of cells with the same top/bottom
    for (let r = 0; r < this.rows; r++) {
      this.solidRect[r] = [];
      let run = null;
      for (let c = 0; c < this.cols; c++) {
        if (!this.isRock(c, r)) { run = null; this.solidRect[r][c] = null; continue; }
        // planks continue a floor sideways: the rock next to them keeps a flat edge
        const sideSolid = (cc) => this.isRock(cc, r) || this.cell(cc, r) === '=';
        const top = !this.isRock(c, r - 1), bottom = !this.isRock(c, r + 1);
        const left = !sideSolid(c - 1), right = !sideSolid(c + 1);
        let name = top ? (left ? 'tl' : right ? 'tr' : 't')
          : bottom ? (left ? 'bl' : right ? 'br' : 'b')
            : left ? 'l' : right ? 'r' : 'fill';
        if (top && bottom) name = left ? 'tl' : right ? 'tr' : 't';   // 1-tile ledges: no tile for that, use the top
        if (name === 'fill') {
          const roll = this.rng.frac();
          let acc = 0;
          for (const [v, p] of variants) { acc += p; if (roll < acc) { name = v; break; } }
        }
        this.add.image(c * T, r * T, 'cave_rock', frames[name].index).setOrigin(0).setDepth(DEPTH.rock);

        const s = frames[name].solid ?? { top: 0, bottom: 0, left: 0, right: 0 };
        const rect = { x0: c * T + (left ? s.left : 0), x1: (c + 1) * T - (right ? s.right : 0),
          y0: r * T + (top ? s.top : 0), y1: (r + 1) * T - (bottom ? s.bottom : 0) };
        this.solidRect[r][c] = rect;
        if (run && run.y0 === rect.y0 && run.y1 === rect.y1 && !left) { run.x1 = rect.x1; }
        else { run = { ...rect }; runs.push(run); }
      }
    }
    // merge runs that stack exactly on top of each other (fewer inner edges to snag on)
    runs.sort((a, b) => a.x0 - b.x0 || a.y0 - b.y0);
    const merged = [];
    for (const r of runs) {
      const last = merged[merged.length - 1];
      if (last && last.x0 === r.x0 && last.x1 === r.x1 && last.y1 === r.y0) last.y1 = r.y1;
      else merged.push({ ...r });
    }
    this.rock = this.physics.add.staticGroup();
    for (const m of merged) {
      const z = this.add.zone((m.x0 + m.x1) / 2, (m.y0 + m.y1) / 2, m.x1 - m.x0, m.y1 - m.y0);
      this.rock.add(z);
    }
  }

  isSolid(x, y) {
    const r = Math.floor(y / this.T), c = Math.floor(x / this.T);
    const rect = this.solidRect[r]?.[c];
    if (rect === undefined) return y >= this.H || x < 0 || x >= this.W;
    return !!rect && x >= rect.x0 && x < rect.x1 && y >= rect.y0 && y < rect.y1;
  }

  // feet line on the floor under cell (c, r): the rock's measured top, or a plank deck
  floorAt(c, r) {
    for (let rr = r + 1; rr <= this.rows; rr++) {
      if (this.cell(c, rr) === '=') return this.deckY(rr);
      const rect = this.solidRect[rr]?.[c];
      if (rect) return rect.y0;
      if (rr >= this.rows) return this.H;
    }
    return this.H;
  }

  // planks sit with their deck level with the rock surface of the same row
  deckY(r) { return r * this.T + this.rockMeta.frames.t.solid.top; }

  // ---------- planks (one-way platforms) ----------
  buildPlanks() {
    const T = this.T;
    const frames = this.woodMeta.frames;
    const lift = this.woodMeta.plankDeck - this.rockMeta.frames.t.solid.top;   // draw planks this much higher
    this.planks = this.physics.add.staticGroup();
    for (let r = 0; r < this.rows; r++) {
      for (let c = 0; c < this.cols; c++) {
        if (this.cell(c, r) !== '=' || this.cell(c - 1, r) === '=') continue;
        let end = c;
        while (this.cell(end + 1, r) === '=') end++;
        for (let i = c; i <= end; i++) {
          const piece = c === end ? 'plank_m' : i === c ? 'plank_l' : i === end ? 'plank_r' : 'plank_m';
          this.add.image(i * T, r * T - lift, 'cave_wood', frames[piece].index).setOrigin(0).setDepth(DEPTH.plank);
        }
        const y = this.deckY(r);
        const z = this.add.zone(((c + end + 1) * T) / 2, y + 6, (end - c + 1) * T, 12);
        this.planks.add(z);
        // one-way: only the top surface collides
        z.body.checkCollision.down = false;
        z.body.checkCollision.left = false;
        z.body.checkCollision.right = false;
      }
    }
  }

  // ---------- ladders ----------
  buildLadders() {
    const T = this.T;
    const frames = this.woodMeta.frames;
    this.ladders = [];
    for (let c = 0; c < this.cols; c++) {
      for (let r = 0; r < this.rows; r++) {
        if (this.cell(c, r) !== 'H' || this.cell(c, r - 1) === 'H') continue;
        let end = r;
        while (this.cell(c, end + 1) === 'H') end++;
        const hatch = this.cell(c, r - 1) === '=';
        const top = hatch ? this.deckY(r - 1) : r * T;
        const bottom = this.floorAt(c, end);
        // the ladder's top piece pokes up through the hatch planks
        if (hatch) this.add.image(c * T, (r - 1) * T, 'cave_wood', frames.ladder_top.index).setOrigin(0).setDepth(DEPTH.ladder);
        for (let i = r; i <= end; i++) {
          this.add.image(c * T, i * T, 'cave_wood', frames.ladder_mid.index).setOrigin(0).setDepth(DEPTH.ladder);
        }
        // the foot piece stands on the floor (which is a little below the last ladder cell)
        this.add.image(c * T, bottom, 'cave_wood', frames.ladder_bot.index).setOrigin(0, 1).setDepth(DEPTH.ladder + 0.01);
        this.ladders.push({ x: c * T + T / 2, top, bottom });
      }
    }
  }

  // the ladder the courier is standing at (called by the Courier)
  ladderAt(x, y) {
    return this.ladders.find((l) => Math.abs(x - l.x) < 30 && y >= l.top - 6 && y <= l.bottom + 6) ?? null;
  }

  // ---------- markers: props, lanterns, skeletons, start, exit ----------
  placeMarkers() {
    const T = this.T;
    this.markers = {};
    this.enemySpawns = [];
    for (let r = 0; r < this.rows; r++) {
      for (let c = 0; c < this.cols; c++) {
        const ch = this.cell(c, r);
        const x = c * T + T / 2;
        const floor = this.floorAt(c, r);
        if (ch === 'P' || ch === 'E' || ch === 'D') this.markers[ch] = { x, floor };
        else if (CAVE.enemies[ch]) this.enemySpawns.push({ x, floor, type: CAVE.enemies[ch] });
        else if (CAVE.props[ch]) {
          this.add.image(x, floor + 2, `cave_${CAVE.props[ch]}`).setOrigin(0.5, 1).setDepth(DEPTH.props);
        } else if (ch === 'L' || ch === 'k') {
          const ceil = this.ceilingAt(c, r);
          if (ch === 'k') {
            this.add.image(x, ceil - 6, 'cave_stalactite').setOrigin(0.5, 0).setDepth(DEPTH.props);
          } else {
            const lamp = this.add.image(x, ceil - 2, 'cave_hanging_lantern').setOrigin(0.5, 0).setDepth(DEPTH.props);
            this.addGlow(x, lamp.y + lamp.height - 12);
          }
        }
      }
    }
    for (const run of CAVE.rails ?? []) {
      for (let c = run.from; c <= run.to; c++) {
        const piece = c === run.to ? 'rail_end' : 'rail';
        this.add.image(c * T, this.floorAt(c, run.row) + 6, 'cave_wood', this.woodMeta.frames[piece].index)
          .setOrigin(0, 1).setDepth(DEPTH.props - 0.1);
      }
    }
    // exit: the mine entrance frame, with daylight beyond it
    const e = this.markers.E;
    if (e) {
      const frame = this.add.image(e.x, e.floor + 4, 'cave_mine_frame_big').setOrigin(0.5, 1).setDepth(DEPTH.props);
      this.add.rectangle(e.x, e.floor, frame.width * 0.6, frame.height * 0.8, 0xf3d9a0, 0.55)
        .setOrigin(0.5, 1).setDepth(DEPTH.props - 0.2);
      this.addGlow(e.x, e.floor - 50, 2.2, 0.45);
      this.exitX = e.x;
    }
    // the miners' hideout: a barricade of crates with lantern light behind it
    const d = this.markers.D;
    if (d) {
      this.add.image(d.x - 22, d.floor + 2, 'cave_crate_stack').setOrigin(0.5, 1).setDepth(DEPTH.props);
      this.add.image(d.x + 14, d.floor + 2, 'cave_crate').setOrigin(0.5, 1).setDepth(DEPTH.props);
      this.add.image(d.x + 2, d.floor - 6, 'cave_wall_lantern').setOrigin(0.5, 1).setDepth(DEPTH.props - 0.05);
      this.addGlow(d.x, d.floor - 40, 1.1, 0.7);
    }
  }

  ceilingAt(c, r) {
    for (let rr = r - 1; rr >= -1; rr--) {
      const rect = this.solidRect[rr]?.[c];
      if (rect || rr < 0) return rect ? rect.y1 : 0;
    }
    return 0;
  }

  // warm lantern light that flickers a little
  addGlow(x, y, scale = 1.2, alpha = 0.8) {
    const glow = this.add.image(x, y, 'glow').setScale(scale).setAlpha(alpha).setTint(0xffa850)
      .setBlendMode(Phaser.BlendModes.ADD).setDepth(DEPTH.glow);
    this.tweens.add({
      targets: glow, alpha: alpha * 0.7, scale: scale * 0.95, duration: Phaser.Math.Between(260, 420),
      yoyo: true, repeat: -1, ease: 'Sine.easeInOut', delay: Phaser.Math.Between(0, 300),
    });
  }

  // ---------- player ----------
  playerTarget() {
    if (!this.courier || this.courier.dead || this.leaving) return null;
    return this.courier;
  }

  onPlayerDead() {
    this.time.delayedCall(COURIER.respawnDelayMs, () => {
      const cam = this.cameras.main;
      cam.fadeOut(400, 0, 0, 0);
      cam.once('camerafadeoutcomplete', () => {
        this.courier.floorY = this.start.floor;
        this.courier.respawn(this.start.x);
        cam.fadeIn(400, 0, 0, 0);
      });
    });
  }

  update(_t, delta) {
    this.combat.update(delta / 1000);
    const cam = this.cameras.main;
    this.bg.tilePositionX = cam.scrollX * CAVE.bgParallax;

    const c = this.courier;
    // level 3: the hideout takes the delivery
    const d = this.markers.D;
    const lvl = this.level;
    if (d && lvl?.canDeliver('Cave')) {
      this.marker.show(d.x, d.floor - 120);
      if (Math.abs(c.x - d.x) < 50 && Math.abs(c.y - d.floor) < 20 && !c.climbing && !c.dead) {
        this.prompt.show(d.x, d.floor - 96, 'E', 'Deliver supplies');
        if (Phaser.Input.Keyboard.JustDown(c.keys.interact)) this.deliverHere(d);
        return;
      }
    } else if (lvl?.delivered && lvl.cfg.target.scene === 'Cave' && this.exitX !== undefined) {
      this.marker.show(this.exitX, this.markers.E.floor - 150);   // done: back out of the mine
    } else {
      this.marker.hide();
    }
    const atExit = this.exitX !== undefined && Math.abs(c.x - this.exitX) < 60 && !c.climbing && !c.dead;
    if (atExit && !this.leaving) {
      this.prompt.show(this.exitX, this.markers.E.floor - 130, 'W', 'Leave the mine');
      if (Phaser.Input.Keyboard.JustDown(c.keys.use)) this.exit();
    } else {
      this.prompt.hide();
    }
  }

  deliverHere(d) {
    this.level.deliver();
    this.courier.setCarrying(false);
    this.marker.hide();
    this.add.image(d.x + 40, d.floor + 2, 'prop_parcel').setOrigin(0.5, 1).setDepth(DEPTH.props);
    this.game.audio?.play('deliver');
    this.time.delayedCall(500, () => this.game.audio?.say('v_thanks', 1, this.level.number));
    const say = this.add.text(d.x, d.floor - 100, `"${this.level.cfg.thanks}"`, {
      fontFamily: 'monospace', fontSize: '15px', color: '#f4e6cf', backgroundColor: '#1b120cd9',
      padding: { x: 8, y: 5 }, resolution: 2, wordWrap: { width: 280 }, align: 'center',
    }).setOrigin(0.5, 1).setDepth(DEPTH.ui);
    this.tweens.add({ targets: say, alpha: 0, delay: 3200, duration: 500, onComplete: () => say.destroy() });
  }

  exit() {
    this.leaving = true;
    this.courier.frozen = true;
    this.prompt.hide();
    this.registry.set('koText', 'back to the warehouse...');
    this.cameras.main.fadeOut(250, 0, 0, 0);
    this.cameras.main.once('camerafadeoutcomplete', () => {
      this.scene.stop();
      this.scene.wake('World', { from: 'Cave' });
    });
  }
}
