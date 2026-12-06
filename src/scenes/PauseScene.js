import { LEVELS } from '../config/levels.js';
import { Menu } from '../ui/Menu.js';
import { text, DIM, PAPER, GOLD, panel } from '../ui/theme.js';
import { startLevel, toTitle, progress } from '../systems/Flow.js';

const PLAY = ['World', 'WarehouseInterior', 'Cave'];

export const CONTROLS = [
  ['A / D', 'walk (hold to run)'],
  ['SPACE', 'jump'],
  ['MOUSE', 'aim'],
  ['LEFT CLICK', 'shoot'],
  ['R', 'reload'],
  ['E', 'pick up / deliver the package'],
  ['W', 'enter a door, climb a ladder up'],
  ['S', 'climb down, drop through planks'],
  ['ENTER', 'mount / dismount the horse'],
  ['H', 'call the horse'],
  ['ESC', 'pause menu'],
];

// The pause menu (Escape during play). Freezes the street / room / mine underneath.
export class PauseScene extends Phaser.Scene {
  constructor() { super('Pause'); }

  create() {
    // pause whatever is being played
    this.paused = PLAY.filter((k) => this.scene.isActive(k));
    for (const k of this.paused) this.scene.pause(k);
    this.game.audio?.duck(true);
    this.game.audio?.play('ui_open');

    const { width: W, height: H } = this.scale;
    this.add.rectangle(0, 0, W, H, 0x07050c, 0.62).setOrigin(0);
    this.add.image(W / 2, H / 2, 'glow').setScale(5, 3.4).setTint(0xffa860).setAlpha(0.1).setBlendMode(Phaser.BlendModes.ADD);
    this.page = null;
    this.showMain();
  }

  clear() {
    this.menu?.destroy();
    this.menu = null;
    this.extra?.destroy();
    this.extra = null;
  }

  showMain(index = 0) {
    this.clear();
    const level = this.registry.get('level');
    const { width: W, height: H } = this.scale;
    this.menu = new Menu(this, {
      x: W / 2, y: H / 2, width: 440, title: 'PAUSED', index,
      subtitle: level ? `Level ${level.number} - ${level.title}` : undefined,
      onBack: () => this.resume(),
      items: [
        { label: 'Resume', action: () => this.resume() },
        { label: 'Restart level', action: () => startLevel(this, (level?.number ?? 1) - 1) },
        { label: 'Select level', hint: '>', action: () => this.showLevels() },
        { label: 'Sound', hint: '>', action: () => this.showSound() },
        { label: 'Controls', hint: '>', action: () => this.showControls() },
        { label: 'Main menu', action: () => toTitle(this) },
      ],
    });
  }

  showLevels() {
    this.clear();
    const { width: W, height: H } = this.scale;
    this.menu = levelMenu(this, W / 2, H / 2, () => this.showMain(2), (this.registry.get('level')?.number ?? 1) - 1);
  }

  showSound() {
    this.clear();
    const { width: W, height: H } = this.scale;
    this.menu = soundMenu(this, W / 2, H / 2, () => this.showMain(3));
  }

  showControls() {
    this.clear();
    const { width: W, height: H } = this.scale;
    this.extra = controlsCard(this, W / 2, H / 2 - 40);
    this.menu = new Menu(this, {
      x: W / 2, y: H / 2 + 250, width: 300, onBack: () => this.showMain(4),
      items: [{ label: 'Back', action: () => this.showMain(4) }],
    });
  }

  resume() {
    this.clear();
    for (const k of this.paused) if (this.scene.isPaused(k)) this.scene.resume(k);
    // the click / key that closed the menu must not shoot or jump in the game
    this.input.activePointer.buttons = 0;
    this.game.audio?.duck(false);
    this.scene.stop();
  }
}

// ---- shared with the title screen ----
export function levelMenu(scene, x, y, onBack, index = 0) {
  const done = progress.done();
  return new Menu(scene, {
    x, y, width: 520, title: 'SELECT LEVEL', onBack, rowH: 44, index,
    items: [
      ...LEVELS.map((l, i) => ({ label: `${i + 1}. ${l.title}`, done: done.has(i + 1), action: () => startLevel(scene, i) })),
      { label: 'Back', action: onBack },
    ],
  });
}

export function soundMenu(scene, x, y, onBack) {
  const a = scene.game.audio;
  const pct = (v) => (v <= 0 ? 'OFF' : `${Math.round(v * 100)}%`);
  return new Menu(scene, {
    x, y, width: 440, title: 'SOUND', onBack,
    items: [
      { label: 'Music', value: () => pct(a.settings.music), action: () => a.cycle('music') },
      { label: 'Effects', value: () => pct(a.settings.sfx), action: () => a.cycle('sfx') },
      { label: 'Voices', value: () => (a.settings.voice ? 'ON' : 'OFF'), action: () => a.toggle('voice') },
      { label: 'Back', action: onBack },
    ],
  });
}

export function controlsCard(scene, x, y) {
  const c = scene.add.container(0, 0).setDepth(1000);
  const w = 560, rowH = 30, h = 86 + CONTROLS.length * rowH;
  c.add(panel(scene, x - w / 2, y - h / 2, w, h, { alpha: 0.96 }));
  c.add(text(scene, x, y - h / 2 + 36, 'CONTROLS', { fontSize: '28px', color: GOLD, stroke: '#1a0f0a', strokeThickness: 5 }).setOrigin(0.5));
  CONTROLS.forEach(([k, what], i) => {
    const ry = y - h / 2 + 78 + i * rowH;
    c.add(text(scene, x - 40, ry, k, { fontSize: '17px', color: GOLD }).setOrigin(1, 0));
    c.add(text(scene, x - 20, ry, what, { fontSize: '17px', color: PAPER }));
  });
  c.add(text(scene, x, y + h / 2 - 2, '', { fontSize: '12px', color: DIM }).setOrigin(0.5, 1));
  return c;
}
