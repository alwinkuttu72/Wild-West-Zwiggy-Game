import { panel, text, BRASS, GOLD, PAPER, DIM, WOOD_LIGHT } from './theme.js';

// A wooden menu panel with a list of choices.
//   W/S or arrow keys move, Enter/Space choose, Escape goes back (onBack); the mouse works too.
// items: [{ label, action(), value?: () => string, hint?: string, disabled?: boolean, done?: boolean }]
export class Menu {
  constructor(scene, { x, y, width = 420, title, subtitle, items, onBack, rowH = 46, index = 0 }) {
    this.scene = scene;
    this.items = items;
    this.onBack = onBack;
    this.index = items[index] && !items[index].disabled ? index : Math.max(0, items.findIndex((i) => !i.disabled));
    const top = title ? 78 : 26;
    const h = top + items.length * rowH + (subtitle ? 26 : 0) + 22;
    this.c = scene.add.container(0, 0).setDepth(1000);
    const px = x - width / 2, py = y - h / 2;
    this.c.add(panel(scene, px, py, width, h, { alpha: 0.96 }));
    if (title) {
      this.c.add(text(scene, x, py + 36, title, { fontSize: '28px', color: GOLD, stroke: '#1a0f0a', strokeThickness: 5 }).setOrigin(0.5));
      // brass rule under the title
      const g = scene.add.graphics().lineStyle(2, BRASS, 0.7).lineBetween(px + 40, py + 62, px + width - 40, py + 62);
      g.fillStyle(BRASS, 1).fillCircle(x, py + 62, 3);
      this.c.add(g);
    }
    let ry = py + top;
    if (subtitle) {
      this.c.add(text(scene, x, ry, subtitle, { fontSize: '14px', color: DIM, align: 'center', wordWrap: { width: width - 60 } }).setOrigin(0.5, 0));
      ry += 26;
    }
    this.rows = items.map((it, i) => {
      const cy = ry + i * rowH + rowH / 2;
      const hl = scene.add.graphics();
      const label = text(scene, px + 54, cy, it.label, { fontSize: '19px', color: it.disabled ? '#7a6a55' : PAPER }).setOrigin(0, 0.5);
      const value = text(scene, px + width - 34, cy, '', { fontSize: '17px', color: GOLD }).setOrigin(1, 0.5);
      const arrow = scene.add.graphics();
      arrow.fillStyle(BRASS, 1).fillTriangle(px + 26, cy - 8, px + 26, cy + 8, px + 38, cy);
      const zone = scene.add.zone(x, cy, width - 20, rowH - 4).setInteractive({ useHandCursor: !it.disabled });
      zone.on('pointerover', () => { if (!it.disabled) this.select(i); });
      zone.on('pointerdown', () => { if (!it.disabled) { this.select(i); this.choose(); } });
      this.c.add([hl, label, value, arrow, zone]);
      return { it, hl, label, value, arrow, cy, px, width, rowH };
    });
    this.onKey = (e) => this.key(e);
    scene.input.keyboard.on('keydown', this.onKey);
    this.refresh();
  }

  key(e) {
    const k = e.code;
    if (k === 'ArrowUp' || k === 'KeyW') this.move(-1);
    else if (k === 'ArrowDown' || k === 'KeyS') this.move(1);
    else if (k === 'Enter' || k === 'Space') this.choose();
    else if (k === 'Escape' && this.onBack) { this.sfx('ui_back'); this.onBack(); }
    else if ((k === 'ArrowLeft' || k === 'ArrowRight' || k === 'KeyA' || k === 'KeyD') && this.items[this.index].value) this.choose();
  }

  move(d) {
    const n = this.items.length;
    let i = this.index;
    for (let s = 0; s < n; s++) {
      i = (i + d + n) % n;
      if (!this.items[i].disabled) break;
    }
    if (i !== this.index) { this.index = i; this.sfx('ui_move'); this.refresh(); }
  }

  select(i) {
    if (i === this.index) return;
    this.index = i;
    this.sfx('ui_move');
    this.refresh();
  }

  choose() {
    const it = this.items[this.index];
    if (!it || it.disabled) return;
    this.sfx('ui_select');
    it.action?.();
    if (this.c.active) this.refresh();   // values (ON/OFF) may have changed
  }

  sfx(key) { this.scene.game.audio?.play(key); }

  refresh() {
    this.rows.forEach((r, i) => {
      const on = i === this.index;
      r.hl.clear();
      if (on) {
        r.hl.fillStyle(WOOD_LIGHT, 1).fillRect(r.px + 14, r.cy - r.rowH / 2 + 4, r.width - 28, r.rowH - 8);
        r.hl.lineStyle(1, BRASS, 0.6).strokeRect(r.px + 14, r.cy - r.rowH / 2 + 4, r.width - 28, r.rowH - 8);
      }
      r.arrow.setVisible(on);
      r.label.setColor(r.it.disabled ? '#7a6a55' : on ? '#ffe6a8' : PAPER);
      r.value.setText(r.it.value ? r.it.value() : r.it.done ? '✓' : r.it.hint ?? '');
      r.value.setColor(r.it.done && !r.it.value ? '#8fd06a' : GOLD);
    });
  }

  destroy() {
    this.scene.input.keyboard.off('keydown', this.onKey);
    this.c.destroy();
  }
}
