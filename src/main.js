import { GAME } from './config/game.js';
import { BootScene } from './scenes/BootScene.js';
import { IntroScene } from './scenes/IntroScene.js';
import { StoryScene } from './scenes/StoryScene.js';
import { TitleScene } from './scenes/TitleScene.js';
import { WorldScene } from './scenes/WorldScene.js';
import { WarehouseInterior } from './scenes/WarehouseInterior.js';
import { CaveScene } from './scenes/CaveScene.js';
import { HUD } from './scenes/HUD.js';
import { PauseScene } from './scenes/PauseScene.js';

// Internal resolution 1280x720 (HD): 2x on 1440p, 3x on 4K, 1.5x on 1080p.
window.game = new Phaser.Game({
  type: Phaser.AUTO,
  parent: 'game',
  width: GAME.width,
  height: GAME.height,
  backgroundColor: GAME.skyColor,
  pixelArt: true,
  roundPixels: true,
  scale: {
    mode: Phaser.Scale.FIT,
    autoCenter: Phaser.Scale.CENTER_BOTH,
  },
  physics: {
    default: 'arcade',
    arcade: { gravity: { y: GAME.gravity }, debug: GAME.debug },
  },
  scene: [BootScene, IntroScene, TitleScene, StoryScene, WorldScene, WarehouseInterior, CaveScene, HUD, PauseScene],   // HUD last = drawn on top
});
