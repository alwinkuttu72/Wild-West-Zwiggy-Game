import { LEVELS } from '../config/levels.js';

// Progress through the current level. One instance lives on the game (game.level) and is shared by the
// street, the warehouse and the mine. The HUD reads it through the registry:
//   level       { number, title, intro, last }
//   objectives  [{ text, done }]
//   carrying    true while the courier holds the package
// and through game events: 'toast' (short message), 'level-start', 'level-complete'.
export class LevelState {
  constructor(game, index) {
    this.game = game;
    this.index = Phaser.Math.Clamp(index, 0, LEVELS.length - 1);
    this.cfg = { enemies: [], ambush: [], returnAmbush: [], caveExtra: [], ...LEVELS[this.index] };
    this.objectives = this.cfg.objectives.map((o) => ({ ...o, progress: 0, done: false }));
    this.carrying = false;
    this.pickedUp = false;
    this.delivered = false;
    this.ambushSpawned = false;
    this.returnSpawned = false;
    // mine skeletons stay dead when you leave and come back (index into the mine's spawn list)
    this.caveDead = new Set();
    this.caveSeeded = false;
    this.complete = false;
    // how many skeletons carry each tag: everything the level will spawn, ambush included,
    // so "Defeat the attackers (0/3)" is right before the ambush appears
    this.tagTotals = {};
    for (const e of this.plan()) {
      if (e.tag) this.tagTotals[e.tag] = (this.tagTotals[e.tag] ?? 0) + 1;
    }
    this.publish();
  }

  get number() { return this.index + 1; }
  get isLast() { return this.index === LEVELS.length - 1; }

  publish() {
    const reg = this.game.registry;
    reg.set('level', { number: this.number, title: this.cfg.title, intro: this.cfg.intro, last: this.isLast });
    reg.set('objectives', this.objectives.map((o) => ({ text: this.label(o), done: o.done })));
    reg.set('carrying', this.carrying);
  }

  label(o) {
    if (o.type !== 'kill') return o.text;
    const total = this.tagTotals[o.tag] ?? 0;
    return total ? `${o.text} (${Math.min(o.progress, total)}/${total})` : o.text;
  }

  toast(text) { this.game.events.emit('toast', text); }

  finish(type, test = () => true) {
    let changed = false;
    for (const o of this.objectives) {
      if (o.type === type && !o.done && test(o)) { o.done = true; changed = true; }
    }
    return changed;
  }

  // ---------- events from the scenes ----------
  // skeletons spawned outside the level plan (the mine's own) are counted as they appear
  spawned(tag) {
    if (!tag || this.planned(tag)) return;
    this.tagTotals[tag] = (this.tagTotals[tag] ?? 0) + 1;
    this.publish();
  }

  // every street skeleton the level will spawn (start, ambush, ambush on the way back)
  plan() { return [...this.cfg.enemies, ...this.cfg.ambush, ...this.cfg.returnAmbush]; }
  planned(tag) { return this.plan().some((e) => e.tag === tag); }

  killed(tag) {
    if (!tag || this.complete) return;
    for (const o of this.objectives) {
      if (o.type !== 'kill' || o.tag !== tag || o.done) continue;
      o.progress += 1;
      // done once every skeleton with the tag is down (the ambush included)
      if (o.progress >= (this.tagTotals[tag] ?? Infinity)) {
        o.done = true;
        this.toast(tag === 'mine' ? 'Mine cleared' : 'Attackers defeated');
      }
    }
    this.publish();
  }

  pickup() {
    if (this.pickedUp) return;
    this.pickedUp = true;
    this.carrying = true;
    this.finish('pickup');
    this.toast('Package collected');
    this.publish();
  }

  entered(scene) {
    if (this.finish('reach', (o) => o.scene === scene)) {
      this.toast('The Old Gold Mine');
      this.publish();
    }
  }

  canDeliver(where) {
    const t = this.cfg.target;
    return this.carrying && !this.delivered && (t.scene ? t.scene === where : where === t.building);
  }

  deliver() {
    this.carrying = false;
    this.delivered = true;
    this.finish('deliver');
    this.toast('Package Delivered');
    this.publish();
  }

  // everything except 'return' done?
  readyToReturn() {
    return !this.complete && this.objectives.every((o) => o.done || o.type === 'return');
  }

  atWarehouse() {
    if (!this.readyToReturn()) return;
    this.finish('return');
    this.complete = true;
    this.publish();
    this.game.events.emit('level-complete', this);
  }

  // what the guide marker should point at: 'warehouse-inside' / 'target' / 'warehouse' / null
  nextGoal() {
    if (this.complete) return null;
    if (!this.pickedUp) return 'pickup';
    if (this.carrying) return 'target';
    if (this.readyToReturn()) return 'warehouse';
    return null;   // fighting: the skeletons are the goal
  }
}
