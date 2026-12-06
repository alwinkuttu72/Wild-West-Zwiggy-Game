// Test cave: the Old Gold Mine (Part 3 underground), built from 64 px tiles (tools/process_cave.py).
// Edit the map freely: every row must be the same length.
//
// Terrain
//   #  rock (the right edge/corner tile is picked automatically from the neighbours)
//   .  empty
//   =  wooden plank platform: stand on it, jump up through it, S drops down through it
//   H  ladder (W climbs up, S climbs down; A/D or SPACE lets go). Put a = above the top H as a hatch.
// Markers (each stands on the floor under it; lanterns and stalactites hang from the ceiling above)
//   P  player start        E  exit to the street (mine entrance frame)
//   D  the trapped miners' hideout (delivery point for level 3)
//   w  skeleton warrior    s  skeleton spearman   a  skeleton archer
//   L  hanging lantern     k  stalactite
//   c  crate   C  crate stack   b  barrel   m  minecart   G  minecart of gold
//   g  big gold crystals   o  small gold   t  tall stalagmite   u  short stalagmite
//   d  dynamite crate      x  pickaxe      n  sign
export const CAVE = {
  tile: 64,
  map: [
    '##################################################',
    '##################################################',
    '####.....L......k....L.....k....L....k..L.....####',
    '####..........................................####',
    '####..........................................####',
    '####..Cb....a.......u.........t...s....G..D.go####',
    '########################=#################=#######',
    '########################H#################H#######',
    '#.....L....k........L...H....k......L.....H...L..#',
    '#.......................H.................H......#',
    '#.......................H.........u.d.....H......#',
    '#.E.P..cb...n...........H....w.m.######.C.H...ut.#',
    '##############=====###############################',
    '##############....H###############################',
    '##############.ox.H###############################',
    '##################################################',
  ],
  props: {
    c: 'crate', C: 'crate_stack', b: 'barrel', m: 'minecart', G: 'minecart_gold',
    g: 'gold_big', o: 'gold_small', t: 'stalagmite_tall', u: 'stalagmite_short',
    d: 'dynamite', x: 'pickaxe', n: 'sign',
  },
  enemies: { w: 'warrior', s: 'spearman', a: 'archer' },
  // minecart rails along a floor: map row (the empty row above the floor) and first/last column
  rails: [{ row: 11, from: 26, to: 32 }],
  // skeletons stay on their own floor: they ignore a courier more than this far above/below them
  enemyVertRange: 90,
  enemyLeash: 600,   // must be more than the aggro range (archer 560), or they never notice you
  enemyPatrol: 90,
  bgParallax: 0.3,
  bgColor: '#120c18',
  // which fill tiles to scatter through solid rock (the rest are plain fill)
  fillVariants: { fill_crack: 0.1, fill_gold: 0.06 },
};
