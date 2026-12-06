import { COURIER, GUN } from '../config/game.js';
import { LEVELS } from '../config/levels.js';

// Moving between the title screen and the levels (used by the title, the pause menu and the HUD).
const PLAY = ['Cave', 'WarehouseInterior', 'World'];

// (re)start a level: the street starts fresh with full health and ammo
export function startLevel(scene, index) {
  const sm = scene.scene;
  const reg = scene.registry;
  reg.set('levelIndex', Phaser.Math.Clamp(index, 0, LEVELS.length - 1));
  reg.set('hp', COURIER.maxHp);
  reg.set('ammo', GUN.magazine);
  reg.set('reloading', false);
  for (const k of PLAY) if (sm.isActive(k) || sm.isPaused(k) || sm.isSleeping(k)) sm.stop(k);
  if (sm.isActive('Pause')) sm.stop('Pause');
  if (sm.isActive('Title')) sm.stop('Title');
  sm.launch('World');
  if (sm.isActive('HUD')) sm.bringToTop('HUD');
}

export function toTitle(scene) {
  const sm = scene.scene;
  for (const k of [...PLAY, 'HUD', 'Pause']) if (sm.isActive(k) || sm.isPaused(k) || sm.isSleeping(k)) sm.stop(k);
  sm.start('Title');
}

// levels finished at least once (shown with a tick in level select); kept in the browser
const KEY = 'wwz.done';
export const progress = {
  done() {
    try { return new Set(JSON.parse(localStorage.getItem(KEY) ?? '[]')); } catch { return new Set(); }
  },
  finish(number) {
    const d = this.done();
    d.add(number);
    try { localStorage.setItem(KEY, JSON.stringify([...d])); } catch { /* private mode */ }
  },
};
