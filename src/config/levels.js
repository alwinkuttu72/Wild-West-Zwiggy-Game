// The levels. Each one is data only: edit freely.
//
// Positions (`at`) are given against the street layout, so they stay right if building gaps change:
//   { building: 'b_miller', dx: 420 }   px from that building's left edge
//   { afterSign: 380 }                   px east of the welcome sign's right edge
//
// objectives (shown top-right, ticked off as you go):
//   pickup   collect the package (warehouse interior, E)
//   kill     defeat every skeleton spawned with this tag
//   reach    walk into a scene (e.g. 'Cave', the Old Gold Mine)
//   deliver  hand the package over at the target (E at the door; residents stay indoors)
//   return   back to the warehouse door once everything else is done
//
// enemies:      spawned at the start of the level
// ambush:       spawned the moment you walk out of the warehouse with the package
// returnAmbush: spawned just after the delivery (the road home)
// caveExtra:    more skeletons in the Old Gold Mine, { type, col, row } on the map grid in cave.js
//               (the mine's own w/s/a skeletons are always there)
//
// Skeleton count grows level by level: 2, 4, 8, 10, 13.
export const LEVELS = [
  {
    title: 'The First Delivery',
    intro: 'Old Mr. Miller is waiting on his supplies. Pick up the package at the warehouse.',
    target: { building: 'b_miller', doorX: 139, name: 'The Miller Residence' },
    thanks: 'Thank you, courier! Stay safe out there.',
    ambush: [
      { type: 'warrior', tag: 'attackers', at: { building: 'b_miller', dx: 430 } },
      { type: 'warrior', tag: 'attackers', at: { building: 'b_miller', dx: 620 } },
    ],
    objectives: [
      { type: 'pickup', text: 'Collect the package' },
      { type: 'kill', tag: 'attackers', text: 'Defeat the attackers' },
      { type: 'deliver', text: 'Deliver to The Miller Residence' },
      { type: 'return', text: 'Return to the warehouse' },
    ],
  },
  {
    title: 'Across the Settlement',
    intro: 'The Rosewoods ordered from the far end of town. The road is not safe: take the horse.',
    target: { building: 'b_rosewood', doorX: 134, name: 'The Rosewood Residence' },
    thanks: 'Oh, bless you! We have not dared open this door in days.',
    enemies: [
      { type: 'archer', tag: 'attackers', at: { building: 'b_stable', dx: 330 } },
    ],
    ambush: [
      { type: 'warrior', tag: 'attackers', at: { building: 'b_willow', dx: 200 } },
      { type: 'warrior', tag: 'attackers', at: { building: 'b_chapel', dx: 40 } },
      { type: 'spearman', tag: 'attackers', at: { building: 'b_chapel', dx: 260 } },
    ],
    objectives: [
      { type: 'pickup', text: 'Collect the package' },
      { type: 'deliver', text: 'Deliver to The Rosewood Residence' },
      { type: 'kill', tag: 'attackers', text: 'Defeat the attackers' },
      { type: 'return', text: 'Return to the warehouse' },
    ],
  },
  {
    title: 'Into the Old Mine',
    intro: 'Miners are trapped deep in the Old Gold Mine, east of town. Bring them supplies.',
    target: { scene: 'Cave', name: 'the trapped miners' },
    thanks: 'Bless you, courier! We will hold out down here.',
    enemies: [
      { type: 'warrior', tag: 'road', at: { afterSign: 300 } },
      { type: 'spearman', tag: 'road', at: { afterSign: 620 } },
      { type: 'warrior', tag: 'road', at: { afterSign: 900 } },
      { type: 'archer', tag: 'road', at: { afterSign: 1180 } },
    ],
    caveExtra: [
      { type: 'warrior', col: 16, row: 11 },
    ],
    objectives: [
      { type: 'pickup', text: 'Collect the supplies' },
      { type: 'reach', scene: 'Cave', text: 'Reach the Old Gold Mine' },
      { type: 'deliver', text: 'Bring them to the trapped miners' },
      { type: 'return', text: 'Return to the warehouse' },
    ],
  },
  {
    title: 'Siege at the Stable',
    intro: 'The stable hands are holed up with the horses. Get them their feed, and watch the road home.',
    target: { building: 'b_stable', doorX: 270, name: 'The Woodland Stable' },
    thanks: 'The horses thank you too, courier. Ride careful!',
    enemies: [
      { type: 'archer', tag: 'attackers', at: { building: 'b_rosewood', dx: 120 } },
      { type: 'archer', tag: 'attackers', at: { building: 'b_cabin', dx: 260 } },
    ],
    ambush: [
      { type: 'warrior', tag: 'attackers', at: { building: 'b_willow', dx: 120 } },
      { type: 'spearman', tag: 'attackers', at: { building: 'b_willow', dx: 380 } },
      { type: 'warrior', tag: 'attackers', at: { building: 'b_chapel', dx: 220 } },
      { type: 'spearman', tag: 'attackers', at: { building: 'b_stable', dx: 520 } },
    ],
    returnAmbush: [
      { type: 'warrior', tag: 'attackers', at: { building: 'b_miller', dx: 60 } },
      { type: 'warrior', tag: 'attackers', at: { building: 'b_willow', dx: 40 } },
      { type: 'spearman', tag: 'attackers', at: { building: 'b_rosewood', dx: 360 } },
      { type: 'archer', tag: 'attackers', at: { building: 'b_chapel', dx: 520 } },
    ],
    objectives: [
      { type: 'pickup', text: 'Collect the feed' },
      { type: 'deliver', text: 'Deliver to The Woodland Stable' },
      { type: 'kill', tag: 'attackers', text: 'Defeat the attackers' },
      { type: 'return', text: 'Return to the warehouse' },
    ],
  },
  {
    title: 'The Deep Shaft',
    intro: 'The miners want out. Bring them dynamite to blast a way up, and clear the mine of the dead.',
    target: { scene: 'Cave', name: 'the trapped miners' },
    thanks: 'With this we can blast our way out. You are a legend, courier!',
    enemies: [
      { type: 'warrior', tag: 'road', at: { afterSign: 220 } },
      { type: 'archer', tag: 'road', at: { afterSign: 480 } },
      { type: 'spearman', tag: 'road', at: { afterSign: 700 } },
      { type: 'warrior', tag: 'road', at: { afterSign: 940 } },
      { type: 'archer', tag: 'road', at: { afterSign: 1180 } },
    ],
    caveExtra: [
      { type: 'warrior', col: 16, row: 11 },
      { type: 'spearman', col: 21, row: 11 },
      { type: 'archer', col: 45, row: 11 },
      { type: 'spearman', col: 10, row: 5 },
      { type: 'archer', col: 25, row: 5 },
    ],
    objectives: [
      { type: 'pickup', text: 'Collect the dynamite' },
      { type: 'reach', scene: 'Cave', text: 'Reach the Old Gold Mine' },
      { type: 'kill', tag: 'mine', text: 'Clear the mine' },
      { type: 'deliver', text: 'Bring it to the trapped miners' },
      { type: 'return', text: 'Return to the warehouse' },
    ],
  },
];
