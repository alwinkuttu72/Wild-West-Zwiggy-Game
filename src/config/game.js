// Global tuning values. Change numbers here, not inside the scenes.
// HD build: internal resolution 1280x720 (every size, speed and position is 2x the old 640x360 build).

const params = new URLSearchParams(window.location.search);

export const GAME = {
  width: 1280,
  height: 720,
  skyColor: '#5ab7fe',          // matches the top of the mountain panorama
  gravity: 1800,
  debug: params.has('debug'),   // open index.html?debug to see physics bodies
  startInCave: params.has('cave'),   // open index.html?cave to start inside the test mine
  // the title screen is skipped when a test start is asked for (?cave, ?level=N, ?notitle)
  skipTitle: ['cave', 'level', 'notitle'].some((p) => params.has(p)),
  skipIntro: params.has('nointro'),   // ?nointro: straight to the title screen
  startLevel: Math.max(0, (Number(params.get('level')) || 1) - 1),   // index.html?level=2 starts at level 2
};

// y coordinates (screen space, the world is 720 px tall)
export const GROUND = {
  feetY: 628,        // where characters stand (middle of the dirt path)
  buildingBaseY: 621,// where building bottoms sit: inside the solid grass edge of the ground strip (rows 11+),
                     // so foundations look rooted, not resting on the thin grass tips
  stripFeetRow: 22,  // row of ground_forest_v2.png that lines up with feetY
};

export const HORSE = {
  walkSpeed: 180,
  gallopSpeed: 380,
  autoGallopAfterMs: 600,   // same hold-to-speed-up rule as the courier
  jumpVelocity: -660,       // ~120 px, clears more than the courier on foot
  mountRange: 52,           // courier must be this close (px) to press Enter
  // Recall: the controls sheet lists no recall key. Placeholder until one is decided.
  recallKey: 'H',
  recallSpeed: 420,
  recallStopDistance: 36,   // horse stops this far from the courier (inside mountRange, so Enter works at once)
  startOffsetX: -80,        // parked this far from the warehouse's left edge at the start
  // rider sprite placement on the saddle (horse faces right in the art)
  riderOffsetX: -6,
  riderSeatDepth: 28,       // how far the rider sinks below the saddle's top row
  body: { width: 72, height: 60 },   // collision box (body and legs, not head/tail)
};

export const COURIER = {
  walkSpeed: 140,
  runSpeed: 250,
  // Running: the spec asks for walk AND run but assigns no run key.
  // Placeholder until approved: holding A/D for this long switches walk -> run.
  autoRunAfterMs: 700,
  jumpVelocity: -600,       // ~100 px jump height with gravity 1800
  landFrameMs: 90,
  body: { width: 24, height: 68 },   // collision box (body only, ignores hat brim and scarf)
  maxHp: 100,
  hurtInvulnMs: 700,        // after a hit, no more damage for this long (the courier blinks)
  respawnDelayMs: 2600,     // death animation, then respawn at the warehouse
  riderShoulder: { x: 20, y: 26 },   // gun-arm pivot on courier_rider2.png
  climbSpeed: 150,          // ladders (cave)
  dropThroughMs: 250,       // S on a plank platform: fall through it for this long
};

// Revolver (Mini Militia-style: aim with the mouse, left click to shoot, R to reload)
export const GUN = {
  magazine: 6,
  fireCooldownMs: 260,
  reloadFps: 9,             // reload animation speed (6 frames, ~0.7 s)
  bulletSpeed: 1500,
  bulletRange: 900,
  damage: 1,                // skeleton hp: warrior 3, spearman 3, archer 2
};

// Warehouse interior (separate room). Coordinates are in the room image's pixels.
export const INTERIOR = {
  // "Wild West Delivery Depot Interior" at 1086x362 (tools/process_new_art.py)
  floorY: 300,                      // feet line on the plank floor
  walkMinX: 22,
  walkMaxX: 1068,
  door: { x: 54, halfWidth: 30 },   // the open doorway on the left
  package: { x: 300, y: 244 },      // the delivery package waits on the work table by the door
  zoom: 2,                          // 640x360 view: the room fills the screen height exactly
  bgColor: '#140d09',
};
