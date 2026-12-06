// A bobbing brass arrow over the next goal (the package, the delivery door, the warehouse).
export class GoalMarker {
  constructor(scene, depth = 19, scale = 1) {
    this.scene = scene;
    this.scale = scale;   // 0.5 in the zoomed-in warehouse, so it looks the same size on screen
    this.glow = scene.add.image(0, 0, 'glow').setScale(0.22).setTint(0xffc060).setAlpha(0.7)
      .setBlendMode(Phaser.BlendModes.ADD).setDepth(depth).setVisible(false);
    this.arrow = scene.add.graphics().setDepth(depth + 0.01).setVisible(false);
    this.arrow.fillStyle(0x1a0f0a, 1).fillTriangle(-11, -2, 11, -2, 0, 14);
    this.arrow.fillStyle(0xe8b25a, 1).fillTriangle(-8, 0, 8, 0, 0, 11);
    this.arrow.fillStyle(0xfff0c0, 1).fillTriangle(-5, 1, 0, 1, 0, 7);
    this.arrow.setScale(scale);
    this.glow.setScale(0.22 * scale);
    this.t = 0;
  }

  show(x, y) {
    this.t += this.scene.game.loop.delta;
    const by = y + 5 * this.scale * Math.sin(this.t / 220);
    this.arrow.setPosition(x, by).setVisible(true);
    this.glow.setPosition(x, by + 5 * this.scale).setVisible(true);
  }

  hide() {
    this.arrow.setVisible(false);
    this.glow.setVisible(false);
  }
}
