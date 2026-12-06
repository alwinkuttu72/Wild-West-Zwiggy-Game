// CraftPix sprite packs (assets/enemies, assets/npcs). Free license, see LICENSE.txt in each folder.
// Every sheet is one row of 128x128 frames, character facing right, feet on the bottom row.
// They are drawn at the HD pixel size, so they are used 1:1 (no scaling).
// Frame counts are read from each image's width. Animation keys become `${pack}_${anim}`.

export const FRAME = 128;

const loop = (fps) => ({ fps, repeat: -1 });
const once = (fps) => ({ fps, repeat: 0 });

export const PACKS = {
  skeleton_warrior: {
    folder: 'assets/enemies/skeleton_warrior',
    anims: { idle: loop(8), walk: loop(9), run: loop(12), attack_1: once(12), attack_2: once(12), attack_3: once(12),
             run_attack: once(12), protect: once(6), hurt: once(10), dead: once(8) },
  },
  skeleton_spearman: {
    folder: 'assets/enemies/skeleton_spearman',
    anims: { idle: loop(8), walk: loop(9), run: loop(12), attack_1: once(10), attack_2: once(10),
             run_attack: once(12), protect: once(6), fall: once(10), hurt: once(10), dead: once(8) },
  },
  skeleton_archer: {
    folder: 'assets/enemies/skeleton_archer',
    anims: { idle: loop(8), walk: loop(9), attack_1: once(12), attack_2: once(12), attack_3: once(12),
             shot_1: once(18), shot_2: once(18), evasion: once(12), hurt: once(10), dead: once(8) },
  },
  cowboy_3: {   // dark coat + red bandana: kept for a bandit enemy in Stage 6
    folder: 'assets/npcs/cowboy_3',
    anims: { idle: loop(7), walk: loop(12), run: loop(14), jump: once(12), shot: once(10), reload: once(10),
             special: once(10), stance: loop(8), hurt: once(10), dead: once(8) },
  },
};

// Enemy behaviour. Ranges/speeds in px (HD).
export const ENEMY_TYPES = {
  warrior: {
    pack: 'skeleton_warrior', hp: 3, walkSpeed: 60, runSpeed: 150,
    aggroRange: 380, attackRange: 70,
    attacks: { attack_1: 3, attack_2: 3, attack_3: 2 },   // attack -> frame where the blade connects
    cooldownMs: 900, damage: 15,
  },
  spearman: {
    pack: 'skeleton_spearman', hp: 3, walkSpeed: 55, runSpeed: 160,
    aggroRange: 400, attackRange: 105,
    attacks: { attack_1: 2, attack_2: 2 },
    cooldownMs: 1100, damage: 20,
  },
  archer: {
    pack: 'skeleton_archer', hp: 2, walkSpeed: 50, runSpeed: 0,
    aggroRange: 560, attackRange: 520,  // shoots from range
    keepAway: 200,                      // backs off if you get closer than this
    attacks: { shot_1: 12 },            // frame where the arrow leaves the bow
    meleeRange: 60, melee: { attack_1: 2 },
    cooldownMs: 1600, arrowSpeed: 620, arrowRange: 640, damage: 10,
    arrowOffset: { x: 34, y: -51 },     // release point from the feet, facing right
  },
};
