// Small contextual key prompt ("[W] Enter") that floats above a door, horse or object.
export class Prompt {
  constructor(scene, depth = 20) {
    this.scene = scene;
    this.text = scene.add.text(0, 0, '', {
      fontFamily: 'monospace', fontSize: '16px', color: '#f4e6cf',
      backgroundColor: '#1b120cd9', padding: { x: 6, y: 4 }, resolution: 2,
    }).setOrigin(0.5, 1).setDepth(depth).setVisible(false);
    this.t = 0;
  }

  show(x, y, keyName, label) {
    const s = `[${keyName}] ${label}`;
    if (this.text.text !== s) this.text.setText(s);
    this.t += this.scene.game.loop.delta;
    this.text.setPosition(Math.round(x), Math.round(y + 2 * Math.sin(this.t / 250))).setVisible(true);
  }

  hide() { this.text.setVisible(false); }
}
