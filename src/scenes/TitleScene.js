import { GAME, GROUND, HORSE, COURIER } from '../config/game.js';
import { DUSK } from '../config/world.js';
import { Menu } from '../ui/Menu.js';
import { levelMenu, soundMenu, controlsCard } from './PauseScene.js';
import { startLevel, progress } from '../systems/Flow.js';
import { LEVELS } from '../config/levels.js';
import { STORY_SEEN } from './StoryScene.js';

const hex = (s) => parseInt(s.slice(1), 16);
const FONT = { fontFamily: 'monospace', color: '#f3e3c3', resolution: 2 };

// The opening screen: the Wild West Zwiggy emblem over the dusk road, the courier galloping along
// (the background scrolls past). Enter / Space / click starts the game.
export class TitleScene extends Phaser.Scene {
  constructor() { super('Title'); }

  create() {
    const { width, height } = GAME;

    // ---- sky, mountains, forest (same layers as the street) ----
    const g = this.add.graphics();
    const stops = DUSK.sky;
    for (let i = 0; i < stops.length - 1; i++) {
      const [p0, c0] = stops[i], [p1, c1] = stops[i + 1];
      g.fillGradientStyle(hex(c0), hex(c0), hex(c1), hex(c1), 1).fillRect(0, p0 * height, width, (p1 - p0) * height + 1);
    }
    const sun = DUSK.sun;
    this.add.image(width * sun.x, sun.y, 'glow').setScale(sun.radius / 128).setTint(sun.color).setAlpha(sun.alpha)
      .setBlendMode(Phaser.BlendModes.ADD);
    const m = this.textures.get('mountains_dusk').getSourceImage();
    this.mountains = this.add.tileSprite(0, 364, width, m.height, 'mountains_dusk').setOrigin(0, 1);
    const [ha, hb] = DUSK.horizon.map(hex);
    this.add.graphics().fillGradientStyle(ha, ha, hb, hb, 1).fillRect(0, 362, width, 120);
    const f = this.textures.get('forest_dusk').getSourceImage();
    this.forest = this.add.tileSprite(0, GROUND.buildingBaseY + 3, width, f.height, 'forest_dusk').setOrigin(0, 1);

    // ---- road ----
    const top = GROUND.feetY - GROUND.stripFeetRow;
    const strip = this.textures.get('ground_forest').getSourceImage();
    const tint = this.duskAt(GROUND.feetY);
    this.add.rectangle(0, top + 48, width, height, 0x163d2b).setOrigin(0).setFillStyle(this.multiply(0x163d2b, tint));
    this.under = this.add.tileSprite(0, top + 38, width, strip.height, 'ground_forest').setOrigin(0)
      .setTilePosition(strip.width / 2, 0).setTint(this.multiply(0xb8c4b8, tint));
    this.road = this.add.tileSprite(0, top, width, strip.height, 'ground_forest').setOrigin(0).setTint(tint);

    // ---- the courier galloping (characters are never tinted) ----
    this.meta = this.cache.json.get('horse_meta');
    this.horse = this.add.sprite(width * 0.17, GROUND.feetY, 'horse', 0).setOrigin(0.5, 1).play('horse_gallop');
    this.add.ellipse(this.horse.x, GROUND.feetY, 80, 10, 0x2a160c, 0.35);
    this.horse.setDepth(2);
    this.rider = this.add.image(0, 0, 'courier_rider').setOrigin(0.5, 1).setDepth(2.1);
    // the gun arm (the rider art has none: in the game it is a separate sprite that aims at the mouse)
    const am = this.cache.json.get('arm_meta');
    this.arm = this.add.sprite(0, 0, 'courier_arm', am.animations.aim[0])
      .setOrigin(am.pivot[0] / am.frameWidth, am.pivot[1] / am.frameHeight).setDepth(2.2).setRotation(0.12);
    this.seatRider();

    // fireflies
    for (let i = 0; i < 14; i++) {
      const x = Phaser.Math.Between(0, width), y = Phaser.Math.Between(480, 660);
      const fly = this.add.image(x, y, 'glow').setScale(0.06).setTint(0xd8ff7a).setAlpha(0).setBlendMode(Phaser.BlendModes.ADD);
      const d = Phaser.Math.Between(2200, 4200);
      this.tweens.add({ targets: fly, x: x + Phaser.Math.Between(-60, 60), y: y + Phaser.Math.Between(-40, 30),
        duration: d * 2, yoyo: true, repeat: -1, ease: 'Sine.easeInOut' });
      this.tweens.add({ targets: fly, alpha: { from: 0, to: 0.9 }, duration: d / 2, yoyo: true, repeat: -1,
        repeatDelay: Phaser.Math.Between(400, 2500), delay: Phaser.Math.Between(0, 3000) });
    }

    // ---- logo + prompt ----
    // a soft warm glow behind the emblem, so it reads against the sky
    // layout: logo (y 30-350), menu (400-600), road (628+)
    this.glow = this.add.image(width / 2, 190, 'glow').setScale(2.6, 1.7).setTint(0xffb070).setAlpha(0.26)
      .setBlendMode(Phaser.BlendModes.ADD).setDepth(3);
    this.logo = this.add.image(width / 2, 190, 'logo').setDepth(4).setAlpha(0).setScale(0.94);
    this.tweens.add({ targets: this.logo, alpha: 1, scale: 1, duration: 700, ease: 'Back.easeOut' });
    this.tweens.add({ targets: this.logo, y: 195, duration: 1800, yoyo: true, repeat: -1, ease: 'Sine.easeInOut', delay: 700 });

    const foot = { ...FONT, fontSize: '12px', color: '#c9b79a', stroke: '#1a0f0a', strokeThickness: 3 };
    this.hint = this.add.text(width / 2, height - 12, 'W / S  choose     ENTER  select     ESC  back', foot)
      .setOrigin(0.5, 1).setDepth(4).setAlpha(0.75);
    this.add.text(width - 14, height - 12, 'v0.6', foot).setOrigin(1, 1).setDepth(4).setAlpha(0.6);

    this.cameras.main.fadeIn(500, 10, 8, 20);
    this.starting = false;
    this.game.audio?.music('music_title');
    this.showMain();
  }

  clear() {
    this.menu?.destroy(); this.menu = null;
    this.extra?.destroy(); this.extra = null;
  }

  // the menu sits under the logo; sub-pages (levels, sound, controls) open in the middle of the screen
  showMain(index = 0) {
    this.clear();
    this.logo.setVisible(true);
    this.glow.setVisible(true);
    const done = progress.done();
    // continue from the first level not finished yet
    const next = LEVELS.findIndex((_, i) => !done.has(i + 1));
    const label = done.size === 0 ? 'Ride out' : next === -1 ? 'Ride out (Level 1)' : `Continue (Level ${next + 1})`;
    this.menu = new Menu(this, {
      x: GAME.width / 2, y: 500, width: 340, rowH: 40, index,
      items: [
        { label, action: () => this.start(Math.max(0, next)) },
        { label: 'Select level', hint: '>', action: () => this.page(() => levelMenu(this, GAME.width / 2, GAME.height / 2, () => this.showMain(1))) },
        { label: 'Story', action: () => this.start(0, true) },
        { label: 'Sound', hint: '>', action: () => this.page(() => soundMenu(this, GAME.width / 2, GAME.height / 2, () => this.showMain(3))) },
        { label: 'Controls', hint: '>', action: () => this.showControls() },
      ],
    });
  }

  page(make) {
    this.clear();
    this.logo.setVisible(false);
    this.glow.setVisible(false);
    // level select starts the level itself (Flow.startLevel); intercept to fade out first
    this.menu = make();
  }

  showControls() {
    this.clear();
    this.logo.setVisible(false);
    this.glow.setVisible(false);
    this.extra = controlsCard(this, GAME.width / 2, GAME.height / 2 - 40);
    this.menu = new Menu(this, { x: GAME.width / 2, y: GAME.height / 2 + 250, width: 300, onBack: () => this.showMain(4),
      items: [{ label: 'Back', action: () => this.showMain(4) }] });
  }

  // Level 1 is preceded by the opening story the first time (or when "Story" is chosen)
  start(index, story = false) {
    if (this.starting) return;
    this.starting = true;
    this.clear();
    let seen = false;
    try { seen = !!localStorage.getItem(STORY_SEEN); } catch { /* private mode */ }
    const toStory = story || (index === 0 && !seen);
    this.cameras.main.fadeOut(toStory ? 900 : 450, 0, 0, 0);
    this.cameras.main.once('camerafadeoutcomplete', () => (toStory ? this.scene.start('Story') : startLevel(this, index)));
  }

  seatRider() {
    const seat = this.meta.saddleTop[Number(this.horse.frame.name)] ?? 20;
    this.rider.setPosition(Math.round(this.horse.x + HORSE.riderOffsetX),
      Math.round(this.horse.y - this.horse.height + seat + HORSE.riderSeatDepth));
    // same shoulder point as in the game (Courier.preUpdate, mounted)
    const r = this.rider;
    this.arm?.setPosition(Math.round(r.x + COURIER.riderShoulder.x - r.width / 2), Math.round(r.y - r.height + COURIER.riderShoulder.y));
  }

  update(_t, delta) {
    const s = delta / 1000;
    // gallop speed past the camera: road fastest, forest and mountains slower (parallax)
    this.road.tilePositionX += 300 * s;
    this.under.tilePositionX += 300 * s;
    this.forest.tilePositionX += 60 * s;
    this.mountains.tilePositionX += 18 * s;
    this.seatRider();
  }

  duskAt(y) {
    const L = DUSK.light;
    const t = Phaser.Math.Clamp((y - L.fromY) / (L.toY - L.fromY), 0, 1);
    const c = Phaser.Display.Color.Interpolate.ColorWithColor(
      Phaser.Display.Color.ValueToColor(hex(L.top)), Phaser.Display.Color.ValueToColor(hex(L.bottom)), 100, Math.round(t * 100));
    return Phaser.Display.Color.GetColor(c.r, c.g, c.b);
  }

  multiply(a, b) {
    const x = Phaser.Display.Color.IntegerToColor(a), y = Phaser.Display.Color.IntegerToColor(b);
    return Phaser.Display.Color.GetColor((x.red * y.red) / 255, (x.green * y.green) / 255, (x.blue * y.blue) / 255);
  }
}
