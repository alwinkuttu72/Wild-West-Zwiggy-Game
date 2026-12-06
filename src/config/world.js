// Part 1 — The Peaceful Settlement (west -> east), from the approved blueprint.
// Gaps are the blueprint gaps scaled to in-game pixels (blueprint warehouse 400 px -> 634 px here, HD).
// Buildings are fixed landmarks; decoration only fills the gaps between them.

export const PART1 = {
  startPadding: 180,  // open ground west of the warehouse
  endPadding: 1500,   // road east past the welcome sign: the skeleton patrol (future link to Main Street)
  buildings: [
    // sink: extra px pushed into the ground, for art with empty rows under its foundation
    { key: 'b_warehouse', file: '01_warehouse',           name: 'Zwiggy & Co. Warehouse', gapAfter: 160, sink: 1,
      door: { from: 320, to: 444, scene: 'WarehouseInterior' } },  // barn door, x relative to the building
    { key: 'b_miller',    file: '02_miller_residence',    name: 'The Miller Residence',   gapAfter: 290 },
    { key: 'b_willow',    file: '03_willow_house',        name: 'The Willow House',       gapAfter: 350 },
    { key: 'b_chapel',    file: '04_little_chapel',       name: 'The Little Chapel',      gapAfter: 260 },
    { key: 'b_stable',    file: '05_woodland_stable',     name: 'The Woodland Stable',    gapAfter: 400 },
    { key: 'b_rosewood',  file: '06_rosewood_residence',  name: 'The Rosewood Residence', gapAfter: 560, sink: 3 },
    { key: 'b_cabin',     file: '07_travellers_cabin',    name: "The Traveller's Cabin",  gapAfter: 400 },
    { key: 'b_sign',      file: '08_welcome_sign',        name: 'Settlement Welcome Sign', gapAfter: 0, inFrontOfPlayer: false },
  ],
};

export const PLANTS = {
  pines:  ['pine_00', 'pine_01', 'pine_02'],
  bushes: ['bush_03', 'bush_04', 'bush_05', 'bush_06', 'bush_07', 'bush_08', 'bush_09'],
  small:  ['small_10', 'small_11', 'small_12', 'small_13', 'small_14', 'small_15', 'small_16', 'small_17', 'small_18'],
};

// Supply props (assets/props, from tools/process_supplies.py).
// All 12 are loaded so later stages can use them (parcel = delivery package, medkit, ammo_box ...).
export const SUPPLIES = ['box', 'crate', 'parcel', 'sack', 'barrel', 'chest',
  'tool_chest', 'medkit', 'produce_crate', 'ammo_box', 'gem_case', 'gift'];

// Set dressing in Part 1. x is relative to the building's left edge; `on` stacks a prop on top of
// the prop with that index in this list. Remove or move entries freely.
export const PROPS = [
  // stack under the warehouse water tower
  { building: 'b_warehouse', key: 'crate',  x: 572 },
  { building: 'b_warehouse', key: 'box',    x: 574, on: 0 },
  { building: 'b_warehouse', key: 'barrel', x: 604 },
  // the miller's flour and produce, by the porch
  { building: 'b_miller', key: 'sack',          x: 4 },
  { building: 'b_miller', key: 'produce_crate', x: 30 },
];

// Skeletons are placed per level: see src/config/levels.js.

// chimney smoke (CraftPix effects pack): x / y measured on the building art, y from the image top
export const CHIMNEYS = [
  { building: 'b_warehouse', x: 483, y: 12 },
  { building: 'b_miller', x: 202, y: 0 },
  { building: 'b_miller', x: 81, y: 29, scale: 0.7 },
  { building: 'b_rosewood', x: 203, y: 0 },
  { building: 'b_cabin', x: 177, y: 0 },
];

// Test entrance to the Old Gold Mine (the cave scene), this far from the east end of the road
export const MINE = {
  fromEnd: 200,
};

// Evening light on the street (tools/process_dusk.py made the dusk mountains and forest).
// Set enabled: false for the original daytime look. Characters are never tinted, so they stand out.
export const DUSK = {
  enabled: true,
  // sky gradient, top (0) to bottom (1) of the screen
  // (the mountains cover the screen from y ~150 down, so the warm band sits just behind the peaks)
  sky: [[0, '#1a1836'], [0.12, '#2a2450'], [0.24, '#55386a'], [0.32, '#a0587a'], [0.4, '#e48a6c'], [0.5, '#f4a874'], [1, '#f4a874']],
  sun: { x: 0.62, y: 250, radius: 380, color: 0xffb070, alpha: 0.5 },
  horizon: ['#35355f', '#1d2436'],   // band behind the forest layer
  // tint for buildings, plants, ground and props, by height in the scene (multiplies their colours)
  light: { top: '#c0948e', bottom: '#5a5482', fromY: 380, toY: 700 },
  fireflySpacing: 240,               // one firefly per this many px of road
};

// Parallax: 0 = fixed to screen, 1 = moves with the world
export const PARALLAX = {
  mountains: 0.08,
  forest: 0.25,
};
