// A tiny blocky font (3x5 blocks, N and M 4-5 wide) for the arcade screens: loading, PRESS ANY KEY.
export const TINY = {
  A: ['.X.', 'X.X', 'XXX', 'X.X', 'X.X'], D: ['XX.', 'X.X', 'X.X', 'X.X', 'XX.'], E: ['XXX', 'X..', 'XX.', 'X..', 'XXX'],
  G: ['.XX', 'X..', 'X.X', 'X.X', '.XX'], I: ['XXX', '.X.', '.X.', '.X.', 'XXX'], K: ['X.X', 'X.X', 'XX.', 'X.X', 'X.X'],
  L: ['X..', 'X..', 'X..', 'X..', 'XXX'], N: ['X..X', 'XX.X', 'X.XX', 'X..X', 'X..X'], O: ['XXX', 'X.X', 'X.X', 'X.X', 'XXX'],
  P: ['XX.', 'X.X', 'XX.', 'X..', 'X..'], R: ['XX.', 'X.X', 'XX.', 'X.X', 'X.X'], S: ['.XX', 'X..', '.X.', '..X', 'XX.'],
  Y: ['X.X', 'X.X', '.X.', '.X.', '.X.'], '.': ['.', '.', '.', '.', 'X'], ' ': ['..', '..', '..', '..', '..'],
  0: ['XXX', 'X.X', 'X.X', 'X.X', 'XXX'], 1: ['.X.', 'XX.', '.X.', '.X.', 'XXX'], 2: ['XX.', '..X', '.X.', 'X..', 'XXX'],
  3: ['XX.', '..X', '.X.', '..X', 'XX.'], 4: ['X.X', 'X.X', 'XXX', '..X', '..X'], 5: ['XXX', 'X..', 'XX.', '..X', 'XX.'],
  6: ['.XX', 'X..', 'XXX', 'X.X', 'XXX'], 7: ['XXX', '..X', '.X.', '.X.', '.X.'], 8: ['XXX', 'X.X', 'XXX', 'X.X', 'XXX'],
  9: ['XXX', 'X.X', 'XXX', '..X', 'XX.'], '%': ['X.X', '..X', '.X.', 'X..', 'X.X'],
};

export const cellsOf = (rows) => rows.flatMap((r, y) => [...r].map((c, x) => (c === 'X' ? [x, y] : null)).filter(Boolean));
export const widthOf = (rows) => rows[0].length;

export function pixelTextWidth(str, cell) {
  return [...str].reduce((s, ch) => s + (widthOf(TINY[ch] ?? TINY[' ']) + 1) * cell, -cell);
}

// draws str into graphics g, centred on x (or left-aligned at x if align = 'left'), vertically centred on y
export function drawPixelText(g, str, x, y, cell, color, align = 'center') {
  g.fillStyle(color, 1);
  let px = Math.round(align === 'left' ? x : x - pixelTextWidth(str, cell) / 2);
  const py = Math.round(y - (5 * cell) / 2);
  for (const ch of str) {
    const glyph = TINY[ch] ?? TINY[' '];
    for (const [cx, cy] of cellsOf(glyph)) g.fillRect(px + cx * cell, py + cy * cell, cell, cell);
    px += (widthOf(glyph) + 1) * cell;
  }
  return g;
}
