// Shared look for every panel, button and label: dark wood, brass trim, paper text.
export const WOOD = 0x2a1a10;
export const WOOD_LIGHT = 0x3a2516;
export const BRASS = 0xe8b25a;
export const BRASS_HI = 0xf6cf7e;
export const TRIM = 0x6b4426;
export const INK = 0x140c08;
export const PAPER = '#f3e3c3';
export const GOLD = '#e8b25a';
export const DIM = '#c8b48e';
export const GREEN = 0x8fd06a;
export const FONT = { fontFamily: 'monospace', fontSize: '16px', color: PAPER, resolution: 2 };

export const text = (scene, x, y, str, opts = {}) => scene.add.text(x, y, str, { ...FONT, ...opts });

// a wooden panel: shadow, wood fill, brass border, inner trim line, rivets in the corners.
// Returns a Graphics positioned at (0,0) drawing the rectangle (x, y, w, h).
export function panel(scene, x, y, w, h, { alpha = 0.9, rivets = true, shadow = true } = {}) {
  const g = scene.add.graphics();
  if (shadow) g.fillStyle(0x000000, 0.35).fillRect(x + 4, y + 5, w, h);
  g.fillStyle(WOOD, alpha).fillRect(x, y, w, h);
  // faint plank lines
  g.lineStyle(1, 0x000000, 0.12 * alpha);
  for (let ly = y + 18; ly < y + h - 6; ly += 18) g.lineBetween(x + 6, ly, x + w - 6, ly);
  g.lineStyle(2, BRASS, 0.95).strokeRect(x, y, w, h);
  g.lineStyle(1, TRIM, 1).strokeRect(x + 4, y + 4, w - 8, h - 8);
  if (rivets) {
    for (const [rx, ry] of [[x + 8, y + 8], [x + w - 8, y + 8], [x + 8, y + h - 8], [x + w - 8, y + h - 8]]) {
      g.fillStyle(INK, 1).fillCircle(rx, ry + 1, 3);
      g.fillStyle(BRASS, 1).fillCircle(rx, ry, 2.5);
    }
  }
  return g;
}

// a brass button centred at (x, y); onClick fires on click. Returns { bg, label, setHot(on), destroy() }
export function button(scene, x, y, w, h, str, onClick, { size = 19 } = {}) {
  const bg = scene.add.graphics();
  const label = text(scene, x, y, str, { fontSize: `${size}px`, color: '#2a1a10' }).setOrigin(0.5);
  const zone = scene.add.zone(x, y, w, h).setInteractive({ useHandCursor: true });
  const draw = (hot) => {
    bg.clear();
    bg.fillStyle(0x000000, 0.35).fillRect(x - w / 2 + 3, y - h / 2 + 4, w, h);
    bg.fillStyle(hot ? BRASS_HI : BRASS, 1).fillRect(x - w / 2, y - h / 2, w, h);
    bg.fillStyle(0xffffff, 0.22).fillRect(x - w / 2, y - h / 2, w, 4);
    bg.lineStyle(3, TRIM, 1).strokeRect(x - w / 2, y - h / 2, w, h);
  };
  draw(false);
  zone.on('pointerover', () => draw(true));
  zone.on('pointerout', () => draw(false));
  zone.on('pointerdown', () => onClick());
  return { bg, label, zone, setHot: draw, items: [bg, label, zone] };
}
