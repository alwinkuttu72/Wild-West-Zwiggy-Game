// All game sound goes through game.audio (made in BootScene).
//   play(key, opts)          a sound effect (opts: volume, rate, detune)
//   playAt(key, x, scene)    a sound effect that fades with distance from the camera centre
//   say(group, chance)       a random voice line of the courier ('v_kill' -> v_kill_1..n); never two at once
//   music(key)               crossfade to a music loop
//   loop(key, on, volume)    a looping effect (hooves) on/off
// Settings (music / sfx volume, voices on/off) are kept in the browser.

export const AUDIO_FILES = {
  sfx: ['gunshot', 'reload', 'empty', 'ricochet', 'bone_hit', 'arrow_shot', 'arrow_hit', 'sword_swing', 'spear_thrust',
    'skel_rattle', 'skel_death', 'hurt', 'neigh', 'snort', 'gallop', 'trot', 'footstep', 'jump', 'land', 'whistle',
    'pickup', 'deliver', 'door', 'fanfare', 'ambush', 'ko', 'ui_move', 'ui_back', 'ui_select', 'ui_open', 'toast',
    'phone_ping', 'cylinder', 'buckle', 'jaw_harp', 'story_boom', 'pebbles', 'bone_creak', 'march_muffled', 'stomach',
    'slowmo_ding'],
  music: ['music_title', 'music_street', 'music_cave', 'music_story'],
  // the opening story's narration (StoryScene plays these itself)
  story: ['s_n1a', 's_n1b', 's_n1c', 's_n2a', 's_n2b', 's_c3', 's_n4'],
  // voice groups and how many lines each has (tools/make_audio.py)
  voices: { v_pickup: 3, v_deliver: 2, v_ambush: 3, v_kill: 4, v_reload: 2, v_mount: 3, v_hurt: 3, v_cave: 2,
    v_complete: 2, v_ko: 1, v_recall: 1, v_thanks: 5 },
};

// base loudness of each effect (the files are all normalised to the same peak)
const LEVEL = {
  gunshot: 0.55, reload: 0.5, empty: 0.5, ricochet: 0.35, bone_hit: 0.5, arrow_shot: 0.5, arrow_hit: 0.5,
  sword_swing: 0.4, spear_thrust: 0.4, skel_rattle: 0.45, skel_death: 0.55, hurt: 0.6, neigh: 0.45, snort: 0.4,
  gallop: 0.35, trot: 0.3, footstep: 0.18, jump: 0.25, land: 0.3, whistle: 0.4, pickup: 0.5, deliver: 0.45,
  door: 0.5, fanfare: 0.6, ambush: 0.55, ko: 0.6, ui_move: 0.35, ui_back: 0.4, ui_select: 0.45, ui_open: 0.45, toast: 0.35,
  phone_ping: 0.5, cylinder: 0.6, buckle: 0.5, jaw_harp: 0.55, story_boom: 0.8,
  pebbles: 0.6, bone_creak: 0.7, march_muffled: 0.8, stomach: 0.6, slowmo_ding: 0.6,
};
const MUSIC_LEVEL = { music_title: 0.55, music_street: 0.4, music_cave: 0.5, music_story: 0.6 };

const KEY = 'wwz.settings';
const STEPS = [0, 0.25, 0.5, 0.75, 1];

export class Audio {
  constructor(game) {
    this.game = game;
    this.sound = game.sound;
    this.settings = { music: 0.75, sfx: 1, voice: true };
    try { Object.assign(this.settings, JSON.parse(localStorage.getItem(KEY) ?? '{}')); } catch { /* ignore */ }
    this.current = null;      // { key, snd }
    this.loops = {};
    this.voice = null;
    this.ducked = false;
    this.lastPlay = {};
  }

  save() { try { localStorage.setItem(KEY, JSON.stringify(this.settings)); } catch { /* ignore */ } }

  cycle(kind) {
    const i = STEPS.findIndex((s) => Math.abs(s - this.settings[kind]) < 0.01);
    this.settings[kind] = STEPS[(i + 1) % STEPS.length];
    this.save();
    this.applyMusicVolume();
  }

  toggle(kind) {
    this.settings[kind] = !this.settings[kind];
    this.save();
  }

  has(key) { return this.game.cache.audio.exists(key); }

  play(key, opts = {}) {
    if (!this.has(key) || this.settings.sfx <= 0) return null;
    // the same sound twice within 40 ms (several skeletons at once) only plays once
    const now = performance.now();
    if (now - (this.lastPlay[key] ?? 0) < 40) return null;
    this.lastPlay[key] = now;
    const volume = (opts.volume ?? 1) * (LEVEL[key] ?? 0.5) * this.settings.sfx;
    const detune = opts.detune ?? 0;
    this.sound.play(key, { volume, rate: opts.rate ?? 1, detune });
    return true;
  }

  // quieter the further it is from the middle of the screen; silent past ~1100 px
  playAt(key, x, scene, opts = {}) {
    const cam = scene.cameras.main;
    const d = Math.abs(x - (cam.scrollX + cam.width / 2));
    const v = Phaser.Math.Clamp(1 - (d - 500) / 700, 0, 1);
    if (v <= 0.02) return null;
    return this.play(key, { ...opts, volume: (opts.volume ?? 1) * v });
  }

  // a random line from a voice group; chance < 1 makes common barks (kills) occasional
  say(group, chance = 1, index) {
    if (!this.settings.voice || this.settings.sfx <= 0) return;
    if (Math.random() > chance) return;
    if (this.voice?.isPlaying) return;
    const n = AUDIO_FILES.voices[group] ?? 0;
    if (!n) return;
    const key = `${group}_${index ?? Phaser.Math.Between(1, n)}`;
    if (!this.has(key)) return;
    this.voice = this.sound.add(key, { volume: 0.95 * this.settings.sfx });
    this.voice.once('complete', () => { this.voice?.destroy(); this.voice = null; });
    this.voice.play();
    this.duckFor(this.voice.duration * 1000);
  }

  // music dips under voice lines
  duckFor(ms) {
    const m = this.current?.snd;
    if (!m) return;
    m.setVolume(this.musicVolume() * 0.45);
    clearTimeout(this.duckTimer);
    this.duckTimer = setTimeout(() => this.applyMusicVolume(), ms + 150);
  }

  duck(on) {
    this.ducked = on;
    this.applyMusicVolume();
    for (const l of Object.values(this.loops)) if (on) l.pause(); else if (l.isPaused) l.resume();
  }

  musicVolume(key = this.current?.key) {
    return (MUSIC_LEVEL[key] ?? 0.5) * this.settings.music * (this.ducked ? 0.35 : 1);
  }

  applyMusicVolume() {
    this.current?.snd.setVolume(this.musicVolume());
  }

  music(key) {
    if (this.current?.key === key) return;
    if (!this.has(key)) return;
    const old = this.current?.snd;
    if (old) this.fade(old, 0, 700, () => old.destroy());
    const snd = this.sound.add(key, { loop: true, volume: 0 });
    this.current = { key, snd };
    const start = () => { snd.play(); this.fade(snd, this.musicVolume(key), 900); };
    // browsers only allow sound after the first click / key press
    if (this.sound.locked) this.sound.once('unlocked', start); else start();
  }

  // volume fades on wall-clock time (sounds outlive scenes, so no scene tweens)
  fade(snd, to, ms, done) {
    const from = snd.volume;
    const t0 = performance.now();
    let finished = false;
    const finish = () => {
      if (finished) return;
      finished = true;
      if (snd.manager) snd.setVolume(to);
      done?.();
    };
    const step = () => {
      if (finished || !snd.manager) return;   // done or destroyed
      const k = Math.min(1, (performance.now() - t0) / ms);
      snd.setVolume(from + (to - from) * k);
      if (k < 1) requestAnimationFrame(step); else finish();
    };
    // rAF pauses in hidden tabs: also finish by timeout
    requestAnimationFrame(step);
    setTimeout(finish, ms + 50);
  }

  // looping effect (hooves): on/off, re-using one instance per key
  loop(key, on, volume = 1) {
    let l = this.loops[key];
    if (!on) { if (l?.isPlaying) l.stop(); return; }
    if (!this.has(key)) return;
    if (!l) l = this.loops[key] = this.sound.add(key, { loop: true });
    l.setVolume((LEVEL[key] ?? 0.4) * volume * this.settings.sfx);
    if (!l.isPlaying && !this.ducked) l.play();
  }

  stopLoops() {
    for (const l of Object.values(this.loops)) l.stop();
  }
}
