import { PART1, PLANTS, SUPPLIES } from '../config/world.js';
import { PACKS, FRAME } from '../config/sprites.js';
import { GAME } from '../config/game.js';
import { Audio, AUDIO_FILES } from '../systems/Audio.js';
import { drawPixelText } from '../ui/pixelfont.js';

const CAVE_PROPS = ['barrel', 'crate', 'crate_stack', 'dynamite', 'gold_big', 'gold_small', 'hanging_lantern', 'mine_frame', 'mine_frame_big', 'minecart', 'minecart_gold', 'pickaxe', 'sign', 'stalactite', 'stalagmite_short', 'stalagmite_tall', 'wall_lantern'];

// Loads every asset once, then starts the world.
export class BootScene extends Phaser.Scene {
  constructor() { super('Boot'); }

  preload() {
    this.cameras.main.setBackgroundColor('#000000');   // black, like the studio intro that follows
    this.loadingScreen();

    // mirrored copies joined side by side, so the parallax loop has no seam
    this.load.image('mountains_loop', 'assets/env/mountains_loop.png');
    this.load.image('forest_loop', 'assets/env/forest_loop.png');
    this.load.image('mountains_dusk', 'assets/env/mountains_dusk.png');   // tools/process_dusk.py
    this.load.image('forest_dusk', 'assets/env/forest_dusk.png');
    this.load.image('logo', 'assets/ui/logo.png');   // tools/process_logo.py
    // the TETRA GAMES studio intro (IntroScene): its timeline, and the arcade soundtrack made from it
    this.load.json('intro_timeline', 'assets/ui/intro.json');
    this.load.audio('intro_arcade', 'assets/audio/intro_arcade.wav');
    // sound (tools/make_audio.py)
    for (const k of [...AUDIO_FILES.sfx, ...AUDIO_FILES.music, ...AUDIO_FILES.story]) this.load.audio(k, `assets/audio/${k}.wav`);
    for (const [g, n] of Object.entries(AUDIO_FILES.voices)) {
      for (let i = 1; i <= n; i++) this.load.audio(`${g}_${i}`, `assets/audio/${g}_${i}.wav`);
    }
    // effects (CraftPix free effects pack): 48 px frames, the chimney smoke 96 px
    for (const k of ['dust_land', 'dust_jump', 'puff', 'sparks']) this.load.spritesheet(`fx_${k}`, `assets/fx/${k}.png`, { frameWidth: 48, frameHeight: 48 });
    this.load.spritesheet('fx_chimney', 'assets/fx/chimney.png', { frameWidth: 96, frameHeight: 96 });
    this.load.image('ground_forest', 'assets/env/ground_forest_v2.png');
    this.load.image('courier_rider', 'assets/characters/courier_rider2.png');   // no gun arm: the arm sprite aims
    this.load.image('warehouse_interior', 'assets/env/warehouse_interior.png');

    // the Old Gold Mine (tools/process_cave.py): 64 px rock + wood tiles, props, background
    this.load.spritesheet('cave_rock', 'assets/cave/rock.png', { frameWidth: 64, frameHeight: 64 });
    this.load.spritesheet('cave_wood', 'assets/cave/wood.png', { frameWidth: 64, frameHeight: 64 });
    this.load.json('cave_rock_meta', 'assets/cave/rock.json');
    this.load.json('cave_wood_meta', 'assets/cave/wood.json');
    this.load.image('cave_bg', 'assets/cave/cave_bg.png');
    for (const p of CAVE_PROPS) this.load.image(`cave_${p}`, `assets/cave/props/${p}.png`);

    for (const b of PART1.buildings) this.load.image(b.key, `assets/buildings/${b.file}.png`);
    for (const p of [...PLANTS.pines, ...PLANTS.bushes, ...PLANTS.small]) this.load.image(p, `assets/plants/${p}.png`);
    for (const s of SUPPLIES) this.load.image(`prop_${s}`, `assets/props/${s}.png`);

    // courier v2 (tools/process_courier_v2.py): arm-free body + a separate gun arm that aims at the mouse
    this.load.json('courier_meta', 'assets/characters/courier2.json');
    this.load.json('arm_meta', 'assets/characters/courier_arm.json');
    this.load.json('horse_meta', 'assets/characters/horse.json');
    // loaded as plain images; cut into frames in create() using the frame size in each json,
    // so re-running tools/process_characters.py never needs a code change
    this.load.image('courier_sheet', 'assets/characters/courier2.png');
    this.load.image('courier_arm_sheet', 'assets/characters/courier_arm.png');
    this.load.image('bullet', 'assets/characters/bullet.png');
    this.load.image('horse_sheet', 'assets/characters/horse.png');

    // CraftPix skeletons (+ cowboy_3, kept for a bandit): one 128x128 strip per animation
    for (const [pack, p] of Object.entries(PACKS)) {
      for (const anim of Object.keys(p.anims)) {
        this.load.spritesheet(`${pack}_${anim}`, `${p.folder}/${anim}.png`, { frameWidth: FRAME, frameHeight: FRAME });
      }
    }
    this.load.image('arrow', 'assets/enemies/skeleton_archer/arrow.png');
  }

  create() {
    this.createAnims('courier', this.cache.json.get('courier_meta'));
    this.createAnims('horse', this.cache.json.get('horse_meta'));
    const arm = this.cache.json.get('arm_meta');
    this.textures.addSpriteSheet('courier_arm', this.textures.get('courier_arm_sheet').getSourceImage(),
      { frameWidth: arm.frameWidth, frameHeight: arm.frameHeight });
    this.anims.create({ key: 'arm_shoot', frames: arm.animations.shoot.map((f) => ({ key: 'courier_arm', frame: f })), frameRate: 24 });
    this.anims.create({ key: 'arm_reload', frames: arm.animations.reload.map((f) => ({ key: 'courier_arm', frame: f })), frameRate: 9 });
    for (const [pack, p] of Object.entries(PACKS)) {
      for (const [anim, a] of Object.entries(p.anims)) {
        const key = `${pack}_${anim}`;
        this.anims.create({ key, frames: this.anims.generateFrameNumbers(key), frameRate: a.fps, repeat: a.repeat });
      }
      // the texture named after the pack (used as the sprite's starting frame) = its idle sheet
      this.textures.addSpriteSheet(pack, this.textures.get(`${pack}_idle`).getSourceImage(), { frameWidth: FRAME, frameHeight: FRAME });
    }
    this.makeGlowTexture();
    for (const k of ['dust_land', 'dust_jump', 'puff', 'sparks']) {
      this.anims.create({ key: `fx_${k}`, frames: this.anims.generateFrameNumbers(`fx_${k}`), frameRate: 14, hideOnComplete: true });
    }
    this.anims.create({ key: 'fx_chimney', frames: this.anims.generateFrameNumbers('fx_chimney'), frameRate: 5, repeat: -1 });
    if (!this.game.audio) this.game.audio = new Audio(this.game);
    const next = GAME.skipTitle ? 'World' : GAME.skipIntro ? 'Title' : 'Intro';
    // test addresses skip the slow loading screen; otherwise let it finish filling first
    if (next !== 'Intro') { this.loadingDone(); this.scene.start(next); return; }
    this.loaded = true;
    this.onLoadingFull = () => this.time.delayedCall(450, () => { this.loadingDone(); this.scene.start(next); });
  }

  // A calm, blocky arcade loading screen. It fills slowly - never faster than LOADING_MS, however quickly the
  // files actually arrive - for the feel of an old machine starting up.
  loadingScreen() {
    const { width: W, height: H } = this.scale;
    const LOADING_MS = 2600, SEG = 24, SW = 16, SG = 4, SH = 20;
    const bw = SEG * (SW + SG) - SG, bx = Math.round(W / 2 - bw / 2), by = H / 2 + 6;
    const frame = this.add.graphics();
    frame.lineStyle(4, 0xfdf6ea, 1).strokeRect(bx - 10, by - 10, bw + 20, SH + 20);
    const label = this.add.graphics(), bar = this.add.graphics(), pct = this.add.graphics();
    // scanlines over it, like the intro
    if (!this.textures.exists('scanlines')) {
      const t = this.textures.createCanvas('scanlines', 4, 4);
      t.getContext().fillStyle = 'rgba(0,0,0,0.38)';
      t.getContext().fillRect(0, 3, 4, 1);
      t.refresh();
    }
    this.add.tileSprite(0, 0, W, H, 'scanlines').setOrigin(0);

    let real = 0, shown = -1, dots = -1;
    this.load.on('progress', (p) => { real = p; });
    const t0 = performance.now();
    const colors = [0x1e88f0, 0xf03a3a, 0xfcc419, 0x22c55e];
    const tick = () => {
      const el = performance.now() - t0;
      // eased: quick start, a slow calm crawl at the end
      const k = Math.min(real, 1 - Math.pow(1 - Math.min(el / LOADING_MS, 1), 1.6));
      const n = Math.floor(k * SEG + 1e-6);
      if (n !== shown) {
        shown = n;
        bar.clear();
        for (let i = 0; i < n; i++) bar.fillStyle(colors[Math.floor(i / 6) % 4], 1).fillRect(bx + i * (SW + SG), by, SW, SH);
        pct.clear();
        drawPixelText(pct, `${Math.round((n / SEG) * 100)}%`, W / 2, by + SH + 44, 4, 0x8a8378);
      }
      const d = Math.floor(el / 400) % 4;
      if (d !== dots) {
        dots = d;
        label.clear();
        drawPixelText(label, 'LOADING' + '.'.repeat(d), W / 2 - 66, by - 46, 5, 0xfdf6ea, 'left');
      }
      if (n >= SEG && this.loaded && !this.fullFired) { this.fullFired = true; this.onLoadingFull?.(); }
    };
    this.loadingTimer = setInterval(tick, 50);
    tick();
  }

  loadingDone() {
    clearInterval(this.loadingTimer);
  }

  // soft round light (white, tinted where it's used): lanterns, the low sun, fireflies
  makeGlowTexture() {
    const size = 256;
    const tex = this.textures.createCanvas('glow', size, size);
    const ctx = tex.getContext();
    const g = ctx.createRadialGradient(size / 2, size / 2, 0, size / 2, size / 2, size / 2);
    g.addColorStop(0, 'rgba(255,255,255,0.7)');
    g.addColorStop(0.4, 'rgba(255,255,255,0.22)');
    g.addColorStop(1, 'rgba(255,255,255,0)');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, size, size);
    tex.refresh();
  }

  createAnims(texture, meta) {
    this.textures.addSpriteSheet(texture, this.textures.get(`${texture}_sheet`).getSourceImage(),
      { frameWidth: meta.frameWidth, frameHeight: meta.frameHeight });
    for (const [name, a] of Object.entries(meta.animations)) {
      this.anims.create({
        key: `${texture}_${name}`,
        frames: a.frames.map((f) => ({ key: texture, frame: f })),
        frameRate: a.frameRate,
        repeat: a.repeat,
      });
    }
  }
}
