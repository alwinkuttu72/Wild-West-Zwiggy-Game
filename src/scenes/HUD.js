import { COURIER, GUN } from '../config/game.js';
import { panel, button, text as label } from '../ui/theme.js';
import { startLevel, progress } from '../systems/Flow.js';

// Heads-up display, drawn above every other scene (street and interiors).
// Reads the game registry: hp, ammo, reloading (written by the Courier).
//   top-left: portrait, health bar, revolver cylinder (6 rounds)
//   top-right: the level's objectives (ticked off as you go)
//   centre:   level title card, "knocked out", level complete; toasts near the bottom
const WOOD = 0x2a1a10, BRASS = 0xe8b25a, PAPER = '#f3e3c3';
const FONT = { fontFamily: 'monospace', fontSize: '16px', color: PAPER, resolution: 2 };

export class HUD extends Phaser.Scene {
  constructor() { super('HUD'); }

  create() {
    const x = 16, y = 16, w = 316, h = 92;
    // panel
    panel(this, x, y, w, h, { alpha: 0.86, rivets: false });

    // portrait: the courier's head from the idle frame, in a brass frame
    this.add.rectangle(x + 12, y + 12, 68, 68, 0x14100c).setOrigin(0).setStrokeStyle(2, BRASS);
    const meta = this.cache.json.get('courier_meta');
    const head = this.add.image(x + 46, y + 46, 'courier', 0).setScale(2);
    head.setCrop(meta.anchorX - 17, 14, 34, 34);
    // position so the cropped square sits centred in the frame
    head.setOrigin((meta.anchorX) / meta.frameWidth, 31 / meta.frameHeight);

    // health
    this.add.text(x + 92, y + 12, 'HEALTH', { ...FONT, fontSize: '12px', color: '#e8b25a' });
    this.hpText = this.add.text(x + w - 14, y + 12, '', { ...FONT, fontSize: '12px' }).setOrigin(1, 0);
    this.hpBar = this.add.graphics();
    this.hpBox = { x: x + 92, y: y + 30, w: w - 106, h: 14 };

    // ammo: six rounds in a row
    this.add.text(x + 92, y + 52, 'AMMO', { ...FONT, fontSize: '12px', color: '#e8b25a' });
    this.rounds = [];
    for (let i = 0; i < GUN.magazine; i++) {
      this.rounds.push(this.add.graphics().setPosition(x + 140 + i * 16, y + 50));
    }
    this.ammoNote = this.add.text(x + 140 + GUN.magazine * 16 + 6, y + 53, '', { ...FONT, fontSize: '12px' });

    // knocked-out message
    this.koText = this.add.text(this.scale.width / 2, this.scale.height / 2 - 40, 'KNOCKED OUT', {
      ...FONT, fontSize: '40px', color: '#e8b25a', stroke: '#1a0f0a', strokeThickness: 6,
    }).setOrigin(0.5).setVisible(false);
    this.koSub = this.add.text(this.scale.width / 2, this.scale.height / 2 + 6, 'back to the warehouse...', {
      ...FONT, fontSize: '18px', stroke: '#1a0f0a', strokeThickness: 4,
    }).setOrigin(0.5).setVisible(false);

    // package indicator: a badge on the portrait while carrying
    this.parcelIcon = this.add.image(x + 74, y + 76, 'prop_parcel').setVisible(false);   // badge on the portrait

    this.objectiveBox = this.add.container(0, 0);
    this.toastBox = this.add.container(this.scale.width / 2, this.scale.height - 86).setAlpha(0);
    this.titleCard = this.add.container(this.scale.width / 2, 250).setAlpha(0);
    this.completePanel = null;

    this.shownHp = this.registry.get('hp') ?? COURIER.maxHp;
    this.registry.events.on('changedata', this.refresh, this);
    const ge = this.game.events;
    ge.on('toast', this.toast, this);
    ge.on('level-start', this.showTitle, this);
    ge.on('level-complete', this.showComplete, this);
    this.events.once('shutdown', () => {
      this.registry.events.off('changedata', this.refresh, this);
      ge.off('toast', this.toast, this);
      ge.off('level-start', this.showTitle, this);
      ge.off('level-complete', this.showComplete, this);
    });
    this.enterKey = this.input.keyboard.addKey('ENTER');
    // Escape: the pause menu (it handles Escape itself while open)
    this.input.keyboard.on('keydown-ESC', () => {
      if (!this.scene.isActive('Pause')) { this.scene.launch('Pause'); this.scene.bringToTop('Pause'); }
    });
    label(this, 16, this.scale.height - 10, 'ESC  menu', { fontSize: '12px', color: '#c8b48e', stroke: '#1a0f0a', strokeThickness: 3 })
      .setOrigin(0, 1).setAlpha(0.8);
    this.refresh();
  }

  // ---------- level ----------
  drawObjectives() {
    const list = this.registry.get('objectives') ?? [];
    const level = this.registry.get('level');
    const key = JSON.stringify([list, level?.number]);
    if (key === this.objectivesKey) return;
    this.objectivesKey = key;
    const box = this.objectiveBox.removeAll(true);
    if (!level) return;
    const lineH = 24, h = 46 + list.length * lineH;
    // as wide as the longest line needs
    const longest = Math.max(`LEVEL ${level.number} - ${level.title}`.length * 8, ...list.map((o) => o.text.length * 8.4 + 52));
    const w = Phaser.Math.Clamp(Math.ceil(longest + 30), 300, 420);
    const x = this.scale.width - 16 - w, y = 16;
    box.add(panel(this, x, y, w, h, { alpha: 0.86, rivets: false }));
    box.add(this.add.text(x + 14, y + 10, `LEVEL ${level.number} - ${level.title.toUpperCase()}`,
      { ...FONT, fontSize: '13px', color: '#e8b25a' }));
    list.forEach((o, i) => {
      const ly = y + 36 + i * lineH;
      const g = this.add.graphics();
      g.lineStyle(2, o.done ? 0x6fb04a : 0xe8b25a, 1).strokeRect(x + 14, ly + 2, 14, 14);
      if (o.done) g.lineStyle(3, 0x8fd06a, 1).lineBetween(x + 17, ly + 9, x + 21, ly + 13).lineBetween(x + 21, ly + 13, x + 27, ly + 3);
      box.add(g);
      box.add(this.add.text(x + 38, ly, o.text, { ...FONT, fontSize: '14px', color: o.done ? '#8fae7a' : PAPER }));
    });
  }

  toast(text) {
    if (!/collected|Delivered/.test(text)) this.game.audio?.play('toast');
    const b = this.toastBox.removeAll(true);
    const t = this.add.text(0, 0, text, { ...FONT, fontSize: '20px', color: '#f3e3c3' }).setOrigin(0.5);
    const bg = panel(this, -(t.width + 64) / 2, -22, t.width + 64, 44, { rivets: false });
    const tick = this.add.graphics().lineStyle(3, 0x8fd06a, 1)
      .lineBetween(-t.width / 2 - 22, 0, -t.width / 2 - 17, 5).lineBetween(-t.width / 2 - 17, 5, -t.width / 2 - 8, -6);
    b.add([bg, t, tick]);
    this.tweens.killTweensOf(b);
    b.setAlpha(0).setY(this.scale.height - 76);
    this.tweens.add({ targets: b, alpha: 1, y: this.scale.height - 86, duration: 200 });
    this.tweens.add({ targets: b, alpha: 0, delay: 2200, duration: 400 });
  }

  showTitle() {
    const level = this.registry.get('level');
    if (!level) return;
    this.completePanel?.destroy();
    this.completePanel = null;
    const c = this.titleCard.removeAll(true);
    c.add(this.add.text(0, -46, `LEVEL ${level.number}`, { ...FONT, fontSize: '22px', color: '#e8b25a', stroke: '#1a0f0a', strokeThickness: 5 }).setOrigin(0.5));
    c.add(this.add.text(0, 0, level.title.toUpperCase(), { ...FONT, fontSize: '42px', color: '#f3e3c3', stroke: '#1a0f0a', strokeThickness: 7 }).setOrigin(0.5));
    c.add(this.add.text(0, 50, level.intro, { ...FONT, fontSize: '17px', color: '#f3e3c3', stroke: '#1a0f0a', strokeThickness: 4, align: 'center', wordWrap: { width: 760 } }).setOrigin(0.5, 0));
    this.tweens.killTweensOf(c);
    c.setAlpha(0);
    this.tweens.add({ targets: c, alpha: 1, duration: 500 });
    this.tweens.add({ targets: c, alpha: 0, delay: 4200, duration: 700 });
  }

  showComplete() {
    const level = this.registry.get('level');
    const list = this.registry.get('objectives') ?? [];
    const W = this.scale.width, H = this.scale.height;
    const p = this.add.container(W / 2, H / 2);
    const w = 460, h = 150 + list.length * 30;
    p.add(this.add.rectangle(0, 0, W, H, 0x000000, 0.45).setOrigin(0.5));
    p.add(panel(this, -w / 2, -h / 2, w, h, { alpha: 0.97 }));
    p.add(this.add.text(0, -h / 2 + 34, `LEVEL ${level.number} COMPLETE`, { ...FONT, fontSize: '30px', color: '#e8b25a' }).setOrigin(0.5));
    list.forEach((o, i) => {
      const ly = -h / 2 + 76 + i * 30;
      const g = this.add.graphics().lineStyle(3, 0x8fd06a, 1)
        .lineBetween(-w / 2 + 40, ly + 2, -w / 2 + 45, ly + 7).lineBetween(-w / 2 + 45, ly + 7, -w / 2 + 54, ly - 4);
      p.add(g);
      p.add(this.add.text(-w / 2 + 66, ly - 9, o.text, { ...FONT, fontSize: '17px' }));
    });
    const label = level.last ? 'PLAY AGAIN FROM LEVEL 1' : `PROCEED TO LEVEL ${level.number + 1}`;
    const by = h / 2 - 40;
    p.add(button(this, 0, by, 340, 46, label, () => this.nextLevel()).items);
    progress.finish(level.number);
    if (level.last) {
      p.add(this.add.text(0, by - 34, 'More levels coming soon.', { ...FONT, fontSize: '14px', color: '#c8b48e' }).setOrigin(0.5));
    }
    p.setAlpha(0);
    this.tweens.add({ targets: p, alpha: 1, duration: 400 });
    this.completePanel = p;
    this.enterKey.reset();
  }

  // start the next level (or level 1 again after the last): the street restarts with the new level
  nextLevel() {
    if (!this.completePanel) return;
    this.completePanel.destroy();
    this.completePanel = null;
    const level = this.registry.get('level');
    startLevel(this, level.last ? 0 : level.number);   // number is 1-based: it is the next index
  }

  refresh() {
    const hp = this.registry.get('hp') ?? COURIER.maxHp;
    const ammo = this.registry.get('ammo') ?? GUN.magazine;
    const reloading = this.registry.get('reloading');
    this.hpText.setText(`${Math.ceil(hp)} / ${COURIER.maxHp}`);
    this.koText.setVisible(hp <= 0);
    this.koSub.setVisible(hp <= 0);
    this.koSub.setText(this.registry.get('koText') ?? 'back to the warehouse...');

    for (let i = 0; i < this.rounds.length; i++) {
      const g = this.rounds[i].clear();
      const full = i < ammo;
      g.fillStyle(full ? 0xc98a2e : 0x3a281a, 1).fillRect(0, 6, 10, 12);        // casing
      g.fillStyle(full ? 0xd9d2c4 : 0x2a1d14, 1).fillRect(1, 0, 8, 6);          // bullet tip
      g.fillStyle(full ? 0xffe6a0 : 0x2a1d14, 1).fillRect(2, 7, 2, 10);         // shine
      g.lineStyle(1, 0x140c08, 1).strokeRect(0, 0, 10, 18);
    }
    this.ammoNote.setText(reloading ? 'RELOADING' : ammo === 0 ? 'R: RELOAD' : '');
    this.ammoNote.setColor(ammo === 0 && !reloading ? '#ff7a5a' : PAPER);
    this.parcelIcon?.setVisible(!!this.registry.get('carrying'));
    if (this.objectiveBox) this.drawObjectives();
  }

  update(_t, delta) {
    if (this.completePanel && Phaser.Input.Keyboard.JustDown(this.enterKey) && !this.scene.isActive('Pause')) this.nextLevel();
    // the bar eases toward the real value, with a pale "damage taken" strip behind it
    const hp = this.registry.get('hp') ?? COURIER.maxHp;
    this.shownHp += (hp - this.shownHp) * Math.min(1, delta / 250);
    if (Math.abs(this.shownHp - hp) < 0.2) this.shownHp = hp;
    const { x, y, w, h } = this.hpBox;
    const f = Phaser.Math.Clamp(hp / COURIER.maxHp, 0, 1);
    const lag = Phaser.Math.Clamp(this.shownHp / COURIER.maxHp, 0, 1);
    const colour = f > 0.5 ? 0x6fb04a : f > 0.25 ? 0xd8a23a : 0xd8573a;
    const g = this.hpBar.clear();
    g.fillStyle(0x140c08, 1).fillRect(x - 2, y - 2, w + 4, h + 4);
    g.fillStyle(0x3d1f17, 1).fillRect(x, y, w, h);
    g.fillStyle(0xf3e3c3, 0.75).fillRect(x, y, Math.round(w * Math.max(f, lag)), h);
    g.fillStyle(colour, 1).fillRect(x, y, Math.round(w * f), h);
    g.fillStyle(0xffffff, 0.18).fillRect(x, y, Math.round(w * f), 4);
    // low health: the bar pulses
    if (f > 0 && f <= 0.25) this.hpBar.setAlpha(0.6 + 0.4 * Math.abs(Math.sin(this.time.now / 180)));
    else this.hpBar.setAlpha(1);
  }
}
