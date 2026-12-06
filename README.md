# Wild West Zwiggy

2D side-scrolling Western delivery adventure. Desktop browser game, Phaser 3.90.0.

## Run it locally

Browsers block game files opened directly (`file://`), so start a tiny local server in this folder:

```
cd "Wild West Zwiggy Game"
python3 -m http.server 8000
```

Then open **http://localhost:8000** in Chrome. Add `?debug` to the address to see building names, physics boxes and the courier's position: `http://localhost:8000/?debug`. Add `?cave` to start inside the test mine: `http://localhost:8000/?cave`. Add `?level=2` (or 3) to start at a later level.

## Controls (built so far)

| Key | Action |
|---|---|
| A / D | Walk left / right (hold to start running*) |
| Space | Jump |
| W | Enter / exit a building (the warehouse) or the mine; in the mine: climb a ladder up |
| S | In the mine: climb a ladder down, or drop through a plank platform |
| E | Pick up the package (warehouse); deliver it at the target's door |
| Enter | Mount / dismount the horse (stand next to it; dismount only on the ground) |
| A / D on horseback | Ride (hold to gallop*) |
| Space on horseback | Horse jump (~120 px, higher than on foot) |
| Esc | Pause menu (resume, restart, level select, sound, controls, main menu) |
| H | Recall the horse: it gallops to you, from the screen edge if it is far away** |
| Mouse | Aim (the courier faces the mouse; walking away from it walks backwards) |
| Left click | Shoot (also on horseback; not indoors) |
| R | Reload (6-shot revolver; clicking with an empty gun reloads too) |

\* The spec asks for walking and running but assigns no run key. For now, holding A/D for 0.7 s switches to running (0.6 s to gallop on the horse). Change `COURIER.autoRunAfterMs` / `HORSE.autoGallopAfterMs` in `src/config/game.js`, or replace it once a run key is decided.

\** The controls sheet lists recall but no key for it. `H` is a placeholder: change `HORSE.recallKey` in `src/config/game.js`.

Debug only (`?debug`): **K** hits the nearest skeleton.

## Combat, health and HUD (Mini Militia-style)

- The courier body has no gun arm; a separate arm sprite pivots at the shoulder and turns toward the mouse. Each body frame stores its shoulder point (`shoulder` in `courier2.json`), so the arm stays attached while walking, running and jumping. On horseback the arm sits on the rider (`COURIER.riderShoulder`).
- Bullets fly straight (1500 px/s, 900 px range) and hit the first skeleton in their path: warrior and spearman take 3 hits, the archer 2. Tuning: `GUN` in `src/config/game.js`.
- Health: 100. Sword 15, spear 20, arrow 10 (`damage` in `ENEMY_TYPES`, `src/config/sprites.js`). After a hit the courier flinches and blinks, with 0.7 s of no damage. Hits on horseback hurt the rider. At 0 the death animation plays ("KNOCKED OUT"), then he respawns at the warehouse with full health and ammo.
- Skeletons show a health bar over their heads while fighting or after being shot.
- HUD (`src/scenes/HUD.js`, drawn above every scene): portrait, health bar (turns yellow/red and pulses when low), six rounds in the cylinder, reload state.

The horse starts parked beside the warehouse. All horse tuning (speeds, jump, mount range, rider seat) is in `HORSE` in `src/config/game.js`.

## Loading screen and studio intro (TETRA GAMES)

The game opens on a calm, blocky arcade loading screen: LOADING, a bar of coloured blocks and a percentage. It takes at least 2.6 seconds even when the files arrive faster, for the feel (`BootScene.loadingScreen`). Then it waits on a blinking PRESS ANY KEY. That first key or click also lets the browser play sound.

Then the TETRA GAMES logo boots like an arcade machine (`src/scenes/IntroScene.js`), about five and a half seconds:
1. A coin drops in and the CRT switches on.
2. TETRA's pixel blocks fall and stack, letter by letter, each landing with a chip note.
3. The frame traces itself, and G A M E S pop in, in colour.
4. A power-up jingle plays, with a flash, a bounce, a shine, sparkles and the colours chasing round.
5. The CRT switches off.

Scanlines sit over everything. The logo is drawn from pixel glyphs in the scene; the small font is in `src/ui/pixelfont.js`. Any key during the intro skips it. Timing is in `assets/ui/intro.json`, and the sound (`assets/audio/intro_arcade.wav`) is made from the same file. After changing the timing, re-run `python3 tools/make_audio.py assets/audio intro`. `?nointro` goes straight to the title.

## The opening story

Before Level 1 (the first time, or via **Story** on the title screen) an 11-shot cinematic plays (`src/scenes/StoryScene.js`). It's cut like a horror film, showing fragments first and the full picture last:
1. The mine shaft and the skeleton hand.
2. The siege.
3. The view through the boarded window.
4. The pantry.
5. The courier in the warehouse doorway.
6. His phone, with Zwiggy notifications popping in.
7. His line.
8. Gearing up.
9. The smug horse.
10. The backflip.
11. The rearing horse against the blood moon, which leads into Level 1.

Letterbox bars, film grain, hard cuts, typed subtitles, a narrator, and sound for every shot run throughout. SPACE moves to the next panel and ENTER skips the story.

The pictures are `assets/story/s01_shaft.jpg` … `s10_rear.jpg` plus `s05b_eyes.jpg` (his eyes over the phone, for his line), converted from the `Story Panels` folder; the prompts are in `docs/story_panel_prompts.md`. Each panel's shots, sounds and lines are listed at the top of `StoryScene.js` in picture pixels. Narration lives in `STORY_LINES` in `tools/make_audio.py`; after editing it, run `python3 tools/make_audio.py assets/audio story`. A real recording dropped in `tools/voice/<key>.mp3` (for example `s_c3.mp3`, the courier's line) is used instead of the computer voice: the script trims the silence and adds a little room.

## Title screen and menus

The game opens on the title screen: the Wild West Zwiggy emblem over the dusk road, the courier galloping
past. Menu: Ride out / Continue (first unfinished level), Select level, Sound, Controls.

**Escape** during play opens the pause menu (the game freezes underneath): Resume, Restart level,
Select level, Sound (music / effects volume, voices on/off), Controls, Main menu.
Finished levels get a tick in level select; progress and sound settings are kept in the browser.
Test addresses skip the title: `?level=3`, `?cave`, `?notitle`.

## Levels

Five levels, all data in `src/config/levels.js` (edit freely: targets, skeletons, ambushes, objectives, texts).
Each one is a delivery: collect the package in the warehouse (**E** at the table), take it to the target,
deal with the skeletons, then return to the warehouse door. The objectives are listed top-right and tick off
as you go; a brass arrow points at the next goal. The skeleton count grows: 2, 4, 8, 10, 13.

1. **The First Delivery** - the Miller Residence; two warriors ambush you once you carry the package.
2. **Across the Settlement** - the Rosewood Residence; an archer by the stable, three ambushers by the chapel.
3. **Into the Old Mine** - four skeletons on the road east, one more in the mine, then the trapped miners' hideout.
4. **Siege at the Stable** - the Woodland Stable; archers at the far end, an ambush of four, and a second
   ambush of four on the road home (`returnAmbush`).
5. **The Deep Shaft** - five on the road, then clear the whole mine (8 skeletons, `caveExtra`) and deliver.
   Skeletons killed in the mine stay dead if you leave and come back.

Residents stay indoors (no NPC art yet) and answer through the door: a thank-you line, spoken.
The level state is `src/systems/LevelState.js`; the guide arrow is `src/ui/GoalMarker.js`.

## Sound

Everything is made from scratch by `tools/make_audio.py` (no downloaded audio), into `assets/audio/`:
- **music**: a whistled western tune with picked guitar for the title and the street, a dark drone with
  water drips for the mine (seamless loops)
- **effects**: revolver shot, reload, empty click, ricochet, bone hits, skeleton rattle and death, sword /
  spear swings, bow and arrow, footsteps, jump and landing, horse neigh, snort, gallop and trot loops,
  whistle (calling the horse), doors, pickup, delivery bell, ambush sting, level-complete fanfare, menu clicks
- **voices**: macOS text-to-speech (`say`), pitched down: the courier's lines (pickup, ambush, kills,
  reload, riding, hurt, mine, level done) and a different voice for each resident's thank-you
All sound goes through `src/systems/Audio.js` (`game.audio`): far-away skeletons are quieter, the music
dips under voices and in the pause menu. Re-run the script after changing a `thanks` line in levels.js.

## Effects

Dust when jumping and landing, gun smoke at the muzzle, sparks when bullets hit rock in the mine, and slow
smoke from the chimneys (CraftPix free effects pack, `assets/fx/`, licence in that folder).

## Dusk

The street is set at evening. `tools/process_dusk.py` re-colours the mountain and forest layers with a
gradient map (a plain tint can only darken) and cuts the blue sky out; the game draws a dusk sky gradient and
a low sun glow behind them. Buildings, ground and plants get a warm-to-cool tint by height; characters are never
tinted, so they stand out. Fireflies drift over the grass. Settings: `DUSK` in `src/config/world.js`
(`enabled: false` brings back daytime).

## The Old Gold Mine (test cave)

A first playable piece of the Part 3 underground, to try the cave art. Walk to the east end of the road
(past the skeletons) and press **W** at the mine entrance, or open `?cave`.

- Built from the text map in `src/config/cave.js` (64 px tiles; the legend is at the top of the file).
  Change the map and reload: rock edges, corners and collision are worked out from the neighbours.
- Two levels joined by ladders, a chasm with a plank bridge (drop in with S, climb out), lanterns
  with flickering light, rails and mine props. A warrior below, an archer and a spearman above.
- Skeletons stay on their own floor (`enemyVertRange`). Bullets stop in rock; so do arrows.
- Dying in the mine respawns you at the mine exit. **W** at the timber frame leaves the mine.
- Climbing uses the walk animation for now; a proper climb animation would need new art.

## Skeletons

- No townsfolk outside: with skeletons around, residents stay indoors. `cowboy_3` (CraftPix, dark coat, red bandana) is loaded but unused, kept for a bandit enemy.
- **Skeletons** (CraftPix, `src/entities/Skeleton.js`): a warrior, a spearman and an archer on the road east of the welcome sign. They patrol, chase you within range (on foot or on horseback), attack, and give up if you lead them more than 650 px from home. The archer keeps its distance and shoots arrows. Placement: `ENEMIES` in `src/config/world.js`; behaviour (hp, speeds, ranges, hit frames): `ENEMY_TYPES` in `src/config/sprites.js`.
- The CraftPix sprites are used 1:1 (128x128 frames, already at the HD pixel size). Licence: CraftPix free licence, see `LICENSE.txt` in `assets/enemies` and `assets/npcs` (use in the game is fine; don't redistribute the sprite files on their own).

## Project structure

```
index.html              entry page
lib/phaser.min.js       Phaser 3.90.0 (vendored, no install needed)
src/main.js             game config (1280x720 HD, pixel art, arcade physics)
src/config/game.js      tuning: speeds, jump, ground line, debug flag
src/config/world.js     Part 1 building order + gaps, plant lists, parallax
src/scenes/BootScene.js loads all assets, builds animations from the json files
src/scenes/WorldScene.js the Peaceful Settlement: parallax, ground, buildings, decoration, camera, doors
src/scenes/WarehouseInterior.js inside the warehouse (separate room, camera zoom 2)
src/scenes/CaveScene.js the Old Gold Mine (test cave): tiles, ladders, planks, lanterns, skeletons
src/config/cave.js      the mine's text map + settings
src/systems/Combat.js   bullets and arrows, shared by the street and the mine
src/systems/LevelState.js level progress: objectives, package, delivery, completion
src/config/levels.js    the five levels (data)
src/scenes/TitleScene.js title screen + main menu
src/scenes/PauseScene.js Escape menu (also level select, sound, controls pages)
src/systems/Flow.js     start a level / back to the title, saved progress
src/systems/Audio.js    music, effects, voice lines (game.audio)
src/systems/fx.js       one-shot sprite effects (dust, smoke, sparks)
src/ui/theme.js         shared wooden panel / brass button look
src/ui/Menu.js          keyboard + mouse menu
src/ui/GoalMarker.js    the bobbing arrow over the next goal
src/ui/Prompt.js        floating [key] prompts near doors / objects
src/entities/Courier.js the player on foot: movement, aiming gun arm, shooting, reload, health
src/scenes/HUD.js       health / ammo HUD (separate scene on top)
src/entities/Horse.js   the horse: parked / ridden / recalled, rider sprite on the saddle
src/entities/Skeleton.js skeleton enemies: patrol, chase, attack, arrows, hurt, death
src/config/sprites.js   CraftPix sprite packs (animations) + enemy behaviour
assets/                 game-ready HD art (see "HD build" below)
backup/assets_640x360/  the previous 640x360 art, kept for reference (not loaded by the game)
backup/assets_hd_v1/    first HD buildings, backgrounds, doubled plants and old interior (not loaded)
ART_PROMPTS.md          ChatGPT prompts for the art still needed (shooting, jump, hurt)
tools/                  python scripts that produced the game-ready art
```

## HD build (1280x720)

The game runs at 1280x720 internally. Every position, speed and size is exactly 2x the old
640x360 build, so the framing is unchanged but every asset has twice the pixel detail
(courier 76 px tall instead of 38). All art shares one pixel density.

How each asset was made (scripts need Pillow, numpy, scipy):

| Asset | Source | How |
|---|---|---|
| 8 buildings | high-res originals in `Assets 01` | `process_hd.py` (background removed, downscaled to 2x the old size, <=32 colours; cabin smoke cut, sign posts made taller; white backdrop cut out of the Miller/Willow porch ends (`POCKETS`), Rosewood window glass restored (`GLASS`), pale specks removed from roof edges (`defringe`)) |
| mountains / forest parallax | **pixel-snapped** versions in `Assets 02` (chunkier pixels suit the background) | `process_new_art.py` (clean 2x pixels, mirrored loop) |
| ground strip | high-res original in `Assets 01` | `process_ground.py ... 2` |
| 12 supply props | `Assets 01` supply sheets | `process_supplies.py ... 2` |
| courier (v2) | `Assets 01`: Arm-Free Cowboy (walk/run), Jump, Hurt and Fall, Courier in Profile (rider), Revolver (gun arm) | `process_courier_v2.py` (magenta keyed, each sheet scaled to the same 76 px courier, shared palette; idle built from walk frame 3 with a 1 px breathing loop, because the generated idle sheets were drawn taller) |
| horse sheet | `Courier and Horse Pixel Animation Sheet.png` (Downloads) | `process_characters.py ... 2` |
| 19 plants | `Assets 01/Page 5/Pixel Art Nature Asset Sprite Sheet 1.png` | `process_new_art.py` (cut, 0.4x, <=24 colours) |
| warehouse interior | `Assets 01/Wild West Delivery Depot Interior.png` | `process_new_art.py` (0.5x = 1086x362, fills the zoom-2 view) |
| rider pose | **no high-res original** | clean 2x pixel doubling |
| title logo | `Wild West Zwiggy Pixel Emblem.png` | `process_logo.py` (magenta keyed out, also inside the rope loops; 720 px wide) |
| dusk mountains / forest | the parallax layers above | `process_dusk.py` (gradient-mapped to dusk colours, sky cut out) |
| mine tiles, props, background | 4 ChatGPT sheets in the `Wild West Zwiggy` folder (Retro Cave Mining Tileset, Mine Structures, Mine Pixel Props, Amber Lanterns tunnel) | `process_cave.py` (grid lines cut out, 313 px cells -> 64 px tiles, shared 40-colour palette, measured solid area per tile in `rock.json`; background darkened) |

Run, from this folder:
```
python3 tools/process_hd.py "../Assets 01" "../Assets 02  pixel (16 colour)" assets
python3 tools/process_new_art.py "../Assets 01" "../Assets 02  pixel (16 colour)" assets
python3 tools/process_courier_v2.py "../Assets 01" assets/characters "[59,45]"   # [59,45] = shoulder pad on walk frame 3
python3 tools/process_ground.py "../Assets 01" "../Assets 02  pixel (16 colour)" assets/env 2
python3 tools/process_supplies.py "../Assets 01" assets/props 2
python3 tools/process_cave.py ".." assets/cave
python3 tools/process_dusk.py assets/env
python3 tools/process_logo.py "../Wild West Zwiggy Pixel Emblem.png" assets/ui
python3 tools/make_audio.py assets/audio      # macOS (voices use say)
python3 tools/process_characters.py "<Courier and Horse Pixel Animation Sheet.png>" "../Assets 02  pixel (16 colour)" assets/characters 2
```
After `process_characters.py`, re-add `saddleTop` to `horse.json` (the rider's seat height per frame; see `tools/preview_gif.py` `saddle_top`).

## Art pipeline (tools/)

- `process_buildings.py` - scales buildings to one shared pixel scale, snaps to each asset's own 16-colour palette, strips baked backgrounds. Run: `python3 tools/process_buildings.py <assets folder> <out folder>`
- `process_characters.py` - slices the courier/horse animation sheet, normalizes every frame to the master pixel sprites (scale, palette, outline, feet alignment) and writes `courier.png/json`, `horse.png/json`.
- `preview_gif.py` - renders the animation preview.
- `process_supplies.py` - cuts the 12 items out of the two "Western Supply" sheets in `Assets 01`, shrinks them to world scale (crate 16 px, courier 38 px) with <=16 colours each, writes `assets/props/*.png`. Placement is `PROPS` in `src/config/world.js`. Run: `python3 tools/process_supplies.py "../Assets 01" assets/props`
- `process_buildings.py` also cuts the baked chimney smoke off the Traveller's Cabin (`SMOKE`), because a still picture of smoke looks frozen. Animated smoke can be added later as its own sprite.
- `process_ground.py` - rebuilds the ground strip (`assets/env/ground_forest_v2.png`) from the high-res original at the buildings' pixel scale (0.6x of the pixel-snapped strip). The old 1:1 strip (`ground_forest.png`) was ~1.7x chunkier than the buildings, which made the path and undergrowth look low-res. Run: `python3 tools/process_ground.py "../Assets 01" "../Assets 02  pixel (16 colour)" assets/env`

To change a building's position, edit `gapAfter` in `src/config/world.js`. Building art is swapped by replacing the PNG in `assets/buildings/` with the same file name.

## Deploying to GitHub Pages

Push this folder to a GitHub repository, then Settings -> Pages -> deploy from the main branch, root folder. No build step needed.

## Status

- [x] Stage 1 - project setup (Phaser 3.90.0; now 1280x720 HD)
- [x] Stage 2 - Part 1 environment (parallax, ground, 8 buildings, decoration)
- [x] Stage 3 - courier walk / run / jump, camera follow
- [x] Warehouse interior: W to enter at the barn door, W to exit at the side doorway
- [x] Stage 4 - horse (mount/dismount with Enter, recall, riding, jump)
- [x] Stage 5 - deliveries (warehouse, package, destinations, levels) - Levels 1-5
- [x] Arcade loading screen + TETRA GAMES studio intro
- [x] Title screen, pause menu, level select, sound (music, effects, voices)
- [x] Stage 6 - combat: mouse aim, shoot, reload, skeletons, health, death/respawn, HUD
- [ ] Stage 7 - exploration (interiors, prompts, underground) - test mine done: ladders, plank platforms, two levels
- [ ] Stage 8 - polish
