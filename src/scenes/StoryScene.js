// The opening story, played before Level 1 the first time (and from "Story" on the title screen).
// Cut like a horror film: fragments first, the full picture last.
//
//    1  the mine shaft      a broken lantern, pebbles falling... up the shaft: a skeleton hand against the blood moon
//    2  the siege           a charm, eyes through the boards, a skull, a miner's lamp... the whole army
//    3  the window          inside, in the dark: a candle just blown out, them marching past, the charm on the door
//    4  the pantry          the family, the last can of beans, the cat
//    5  the doorway         the courier in the warehouse door... a phone notification
//    6  the phone           Zwiggy orders stack up, ping, ping, ping
//    7  his eyes            over the phone's glow: "This town ain't big enough for the two of us."
//    8  gearing up          the revolver loaded, the crate on the horse
//    9  the horse           a smug look, a jaw-harp boing
//   10  the backflip        frozen mid-air; the horse is not impressed. "Hyah!"
//   11  the rearing horse   black against the blood moon, a shot into the sky -> Level 1
//
// Pictures: assets/story/s01_shaft.jpg ... s10_rear.jpg and s05b_eyes.jpg (from "Story Panels", see docs/story_panel_prompts.md).
// Each shot: [start s, [x, y, zoom] at its start, [x, y, zoom] at its end], x / y in the picture's own pixels.
// sfx: [time, key] (keys starting with ! are actions). lines: [voice key, time, subtitle, speaker?].
// cut: true = a hard cut into this panel instead of a fade through black.
// ENTER / ESC skips the story, SPACE / click jumps to the next panel.
import { startLevel } from '../systems/Flow.js';

const W = 1280, H = 720;
// the picture plays in a smaller frame in the middle of a black screen (less enlargement, so it stays sharp)
const AREA = { x: 170, y: 78, w: 940, h: 460 };
export const STORY_SEEN = 'wwz.story';

// zoom stays at or below ~1.9: the pictures are 1536 px wide, and closer than that their pixels go soft
const PANELS = [
  { key: 's01_shaft', min: 9.2,
    shots: [[0, [420, 720, 1.6], [440, 690, 1.75]], [3.6, [790, 520, 1.15], [850, 300, 1.75]]],
    sfx: [[0.3, 'pebbles'], [4.0, 'bone_creak']],
    lines: [['s_n1a', 0.8, 'Dustwater, 1887.'], ['s_n1b', 4.4, 'The miners dug too deep...']] },
  { key: 's02_siege', min: 11, cut: true,
    shots: [[0, [190, 560, 1.75], [190, 570, 1.85]], [1.5, [200, 300, 1.75], [210, 295, 1.85]],
      [3.0, [780, 470, 1.8], [780, 468, 1.9]], [4.2, [1010, 470, 1.75], [1015, 465, 1.85]], [5.3, [768, 560, 1.3], [768, 540, 1.0]]],
    sfx: [[3.05, 'skel_rattle'], [5.3, 'story_boom']],
    lines: [['s_n1c', 5.6, '...and the dead dug their way out.']] },
  { key: 's03_window', min: 10.6,
    shots: [[0, [330, 560, 1.75], [335, 530, 1.85]], [2.6, [700, 470, 1.6], [830, 470, 1.6]], [5.6, [1330, 400, 1.75], [1335, 390, 1.9]]],
    sfx: [[0.2, 'march_muffled']],
    lines: [['s_n2a', 5.4, 'The charms on the doors kept the dead out.']] },
  { key: 's04_pantry', min: 8.6,
    shots: [[0, [600, 470, 1.55], [620, 470, 1.7]], [2.6, [810, 690, 1.8], [810, 690, 1.9]], [5.8, [1130, 630, 1.75], [1125, 625, 1.85]]],
    sfx: [[3.0, 'stomach']],
    lines: [['s_n2b', 2.8, 'But they could not keep out the hunger.']] },
  { key: 's05_doorway', min: 4.6,
    shots: [[0, [768, 620, 1.0], [760, 500, 1.2]]],
    sfx: [[0.0, 'door'], [0.4, 'story_boom'], [3.7, 'phone_ping']] },
  { key: 's06_phone', min: 5.2, cut: true, overlay: 'notifications',
    shots: [[0, [850, 540, 1.42], [850, 550, 1.52]]] },
  { key: 's05b_eyes', min: 5.6, cut: true,
    shots: [[0, [768, 600, 1.0], [768, 545, 1.3]]],
    lines: [['s_c3', 0.6, '"This town ain\'t big enough\nfor the two of us."', 'THE COURIER']] },
  { key: 's07_gear', min: 9.4,
    shots: [[0, [820, 740, 1.7], [820, 730, 1.85]], [3.2, [900, 500, 1.35], [880, 510, 1.05]]],
    sfx: [[0.4, 'cylinder'], [8.6, 'buckle']],
    lines: [['s_n4', 1.6, 'Every shop in Dustwater shut its doors.\nExcept one.']] },
  { key: 's08_horse', min: 4.4, cut: true,
    shots: [[0, [520, 600, 1.6], [540, 600, 1.7]], [1.4, [1130, 420, 1.75], [1130, 425, 1.9]]],
    sfx: [[1.5, 'snort'], [2.0, 'jaw_harp']] },
  { key: 's09_flip', min: 4.6, cut: true,
    shots: [[0, [768, 500, 1.0], [768, 480, 1.08]], [2.2, [1120, 560, 1.75], [1120, 560, 1.85]]],
    sfx: [[0, 'sword_swing'], [0.25, 'slowmo_ding'], [2.4, 'snort'], [3.3, '!hyah']] },
  { key: 's10_rear', min: 5.6,
    shots: [[0, [600, 520, 1.3], [620, 540, 1.0]]],
    sfx: [[0.2, 'neigh'], [2.3, 'gunshot'], [2.3, '!flash'], [2.3, '!street']] },
];

// the Zwiggy notifications on the phone (s06): the centre of each card's orange icon, measured in the picture;
// the phone (and every card on it) is tilted by CARD_TILT
const CARDS = [[775, 410], [756, 479], [738, 547], [721, 615], [703, 684]];
const CARD_TILT = 0.14;
// the boxes themselves slope a little more than the icon column: the text gets this extra turn
const TEXT_TILT = 0.045;
// the orange icon squares in the picture: 38 px, tilted 0.23 (fitted to each one)
const ICON = { size: 40, tilt: 0.23 };
const NOTES = [
  'New order: 1 can of beans',
  "Miller: where's my order??",
  'Delivery zone: HIGH RISK',
  'Your rating: ★ 4.9',
  '+37 new orders waiting',
];

export class StoryScene extends Phaser.Scene {
  constructor() { super('Story'); }

  preload() {
    this.cameras.main.setBackgroundColor('#000000');
    this.load.on('loaderror', () => {});
    for (const key of new Set(PANELS.map((p) => p.key))) {
      if (!this.textures.exists(key)) this.load.image(key, `assets/story/${key}.jpg`);
    }
    if (!this.textures.exists('zwiggy_icon')) this.load.image('zwiggy_icon', 'assets/story/zwiggy_icon.png');
  }

  create() {
    this.ended = false;
    this.index = -1;
    this.timers = [];
    this.layer = this.add.container(0, 0).setDepth(1);
    this.layer.setMask(this.make.graphics({}, false).fillRect(AREA.x, AREA.y, AREA.w, AREA.h).createGeometryMask());
    this.makeOverlays();
    this.game.audio?.music('music_story');
    this.cameras.main.fadeIn(800, 0, 0, 0);

    this.onKey = (e) => {
      if (e.code === 'Enter' || e.code === 'Escape') this.finish();
      else if (e.code === 'Space') this.next();
    };
    this.input.keyboard.on('keydown', this.onKey);
    this.input.on('pointerdown', () => this.next());
    this.events.once('shutdown', () => {
      this.input.keyboard.off('keydown', this.onKey);
      this.voice?.stop();
    });
    this.time.delayedCall(500, () => this.next());
  }

  // ---------------------------------------------------------------- panels
  next() {
    if (this.ended) return;
    this.clearPanel();
    this.index++;
    if (this.index >= PANELS.length) { this.finish(); return; }
    const p = PANELS[this.index];
    if (!this.textures.exists(p.key)) { this.later(0.1, () => this.next()); return; }
    const dur = Math.max(p.min, ...(p.lines ?? []).map(([k, at]) => at + this.duration(k) + 0.6));

    // smooth scaling for the paintings (the game's pixel-art setting would make slow zooms shimmer)
    this.textures.get(p.key).setFilter(Phaser.Textures.FilterMode.LINEAR);
    const panel = this.panel = this.shotPicture(p);
    this.layer.add(panel.obj);
    const prog = { t: 0 };
    this.panTween = this.tweens.add({ targets: prog, t: dur, duration: dur * 1000, onUpdate: () => panel.set(prog.t, dur) });
    panel.set(0, dur);
    if (!p.cut) {
      panel.obj.setAlpha(0);
      this.tweens.add({ targets: panel.obj, alpha: 1, duration: 600 });
    }

    for (const [at, k] of p.sfx ?? []) this.later(at, () => this.action(k));
    for (const [k, at, txt, who] of p.lines ?? []) {
      this.later(at, () => { this.say(k); this.subtitle(txt, who, this.duration(k)); });
    }
    if (p.overlay === 'notifications') this.notifications(panel);
    // fade out through black, unless the next panel cuts in hard
    const nextCut = PANELS[this.index + 1]?.cut;
    if (!nextCut && this.index < PANELS.length - 1) {
      this.later(dur - 0.5, () => this.tweens.add({ targets: panel.obj, alpha: 0, duration: 450 }));
    }
    this.later(dur, () => this.next());
  }

  action(k) {
    const a = this.game.audio;
    if (k === '!flash') this.cameras.main.flash(140, 255, 236, 210);
    else if (k === '!street') a?.music('music_street');
    else if (k === '!hyah') a?.say('v_mount', 1, 2);
    else a?.play(k);
  }

  later(s, fn) { this.timers.push(this.time.delayedCall(s * 1000, fn)); }

  clearPanel() {
    for (const t of this.timers) t.remove();
    this.timers = [];
    this.voice?.stop();
    this.subText.setText('');
    this.speaker.setText('');
    this.typer?.remove();
    this.panTween?.remove(); this.panTween = null;
    if (this.panel) {
      this.tweens.killTweensOf([this.panel.obj, ...this.panel.obj.list]);
      this.panel.obj.destroy();
      this.panel = null;
    }
  }

  duration(key) { return this.cache.audio.get(key)?.duration ?? 4; }

  say(key) {
    const a = this.game.audio;
    if (!a || !a.settings.voice || a.settings.sfx <= 0 || !this.cache.audio.exists(key)) return;
    this.voice?.stop();
    this.voice = this.sound.add(key, { volume: a.settings.sfx });
    this.voice.play();
    a.duckFor(this.voice.duration * 1000);
  }

  // the line types itself out a little ahead of being said
  subtitle(txt, who, seconds) {
    this.typer?.remove();
    this.speaker.setText(who ?? '');
    let i = 0;
    const per = Phaser.Math.Clamp((seconds * 1000 * 0.55) / txt.length, 18, 70);
    this.subText.setText('');
    this.typer = this.time.addEvent({ delay: per, repeat: txt.length - 1, callback: () => this.subText.setText(txt.slice(0, ++i)) });
  }

  // a picture shown as a series of close shots with hard cuts. The picture sits in a container (so the phone
  // notifications drawn on it move with it), placed so the shot's point is in the middle of the frame.
  shotPicture(p) {
    const c = this.add.container(0, 0);
    const img = this.add.image(0, 0, p.key).setOrigin(0);
    c.add(img);
    const iw = img.width, ih = img.height;
    const cover = Math.max(AREA.w / iw, AREA.h / ih);
    const shots = p.shots;
    let cur = -1;
    const set = (sec, dur) => {
      let i = shots.length - 1;
      while (i > 0 && sec < shots[i][0]) i--;
      if (i !== cur) { cur = i; if (sec > 0.05) this.cut(); }
      const [start, a, b] = shots[i];
      const end = shots[i + 1]?.[0] ?? dur;
      const k = Phaser.Math.Clamp((sec - start) / (end - start), 0, 1);
      // the last shot eases to a stop; the fragments before it creep at a steady pace
      const e = i === shots.length - 1 ? 1 - Math.pow(1 - k, 2.2) : k;
      const s = cover * (a[2] + (b[2] - a[2]) * e);
      const x = Phaser.Math.Clamp(a[0] + (b[0] - a[0]) * e, AREA.w / 2 / s, iw - AREA.w / 2 / s);
      const y = Phaser.Math.Clamp(a[1] + (b[1] - a[1]) * e, AREA.h / 2 / s, ih - AREA.h / 2 / s);
      c.setScale(s).setPosition(AREA.x + AREA.w / 2 - x * s, AREA.y + AREA.h / 2 - y * s);
    };
    return { obj: c, set };
  }

  // the Zwiggy notifications pop onto the phone's blank cards, one by one, a ping each
  notifications(panel) {
    CARDS.forEach(([x, y], i) => {
      const card = this.add.container(x, y).setRotation(CARD_TILT).setAlpha(0);
      // the text, turned a little more than the icon column to follow the boxes (the picture's grey
      // placeholder lines were painted out of s06_phone.jpg)
      const body = this.add.container(0, 0).setRotation(TEXT_TILT);
      const font = { fontFamily: 'monospace', resolution: 3 };
      body.add(this.add.text(27, -16, 'ZWIGGY', { ...font, fontSize: '10px', fontStyle: 'bold', color: '#ffa25a' }));
      body.add(this.add.text(76, -16, '\u00b7 now', { ...font, fontSize: '9px', color: '#c4bcdc' }));
      body.add(this.add.text(27, -1, NOTES[i], { ...font, fontSize: '11px', color: '#f6f2ff' }));
      card.add(body);
      // the Zwiggy app icon (the cowboy hat) over the picture's plain orange square
      this.textures.get('zwiggy_icon').setFilter(Phaser.Textures.FilterMode.LINEAR);
      card.add(this.add.image(0, 0, 'zwiggy_icon').setDisplaySize(ICON.size, ICON.size).setRotation(ICON.tilt - CARD_TILT));
      panel.obj.add(card);
      this.later(0.5 + i * 0.6, () => {
        this.game.audio?.play('phone_ping', { volume: 0.7, detune: i * 60 });
        card.setScale(0.85);
        this.tweens.add({ targets: card, alpha: 1, scale: 1, duration: 180, ease: 'Back.easeOut' });
      });
    });
  }

  // a hard cut: a couple of frames of black
  cut() {
    this.cutter.setAlpha(1);
    this.tweens.add({ targets: this.cutter, alpha: 0, duration: 140, delay: 60 });
  }

  // ---------------------------------------------------------------- letterbox, grain, subtitles
  makeOverlays() {
    if (!this.textures.exists('grain')) {
      const t = this.textures.createCanvas('grain', 256, 256);
      const ctx = t.getContext();
      const img = ctx.createImageData(256, 256);
      for (let i = 0; i < img.data.length; i += 4) {
        const v = Math.random() * 255;
        img.data[i] = img.data[i + 1] = img.data[i + 2] = v;
        img.data[i + 3] = 255;
      }
      ctx.putImageData(img, 0, 0);
      t.refresh();
      const v = this.textures.createCanvas('vignette', 640, 270);
      const vc = v.getContext();
      const g = vc.createRadialGradient(320, 135, 60, 320, 135, 360);
      g.addColorStop(0, 'rgba(0,0,0,0)');
      g.addColorStop(1, 'rgba(0,0,0,0.75)');
      vc.fillStyle = g;
      vc.fillRect(0, 0, 640, 270);
      v.refresh();
    }
    this.grain = this.add.tileSprite(AREA.x, AREA.y, AREA.w, AREA.h, 'grain').setOrigin(0).setAlpha(0.06)
      .setBlendMode(Phaser.BlendModes.OVERLAY).setDepth(5);
    this.vig = this.add.image(AREA.x + AREA.w / 2, AREA.y + AREA.h / 2, 'vignette').setDisplaySize(AREA.w, AREA.h).setDepth(5);
    this.cutter = this.add.rectangle(AREA.x, AREA.y, AREA.w, AREA.h, 0x000000).setOrigin(0).setDepth(6).setAlpha(0);
    // a faint edge around the frame
    this.frame = this.add.rectangle(AREA.x - 1, AREA.y - 1, AREA.w + 2, AREA.h + 2).setOrigin(0).setStrokeStyle(1, 0x2b2620).setDepth(7);
    const below = AREA.y + AREA.h;
    this.subText = this.add.text(W / 2, below + 78, '', {
      fontFamily: 'Georgia, "Times New Roman", serif', fontStyle: 'italic', fontSize: '22px', color: '#efe3cc',
      align: 'center', lineSpacing: 4, resolution: 2,
    }).setOrigin(0.5).setDepth(11);
    this.speaker = this.add.text(W / 2, below + 26, '', { fontFamily: 'monospace', fontSize: '12px', color: '#e8b25a', resolution: 2 })
      .setOrigin(0.5, 0).setDepth(11);
    this.hint = this.add.text(W / 2, H - 26, 'SPACE  next     ENTER  skip', { fontFamily: 'monospace', fontSize: '12px', color: '#6d6458', resolution: 2 })
      .setOrigin(0.5).setDepth(11);
  }

  update() {
    this.grain.setTilePosition(Math.random() * 256, Math.random() * 256);
  }

  // ---------------------------------------------------------------- into the game
  finish() {
    if (this.ended) return;
    this.ended = true;
    try { localStorage.setItem(STORY_SEEN, '1'); } catch { /* private mode */ }
    for (const t of this.timers) t.remove();
    this.voice?.stop();
    this.game.audio?.music('music_street');
    this.tweens.add({ targets: [this.subText, this.speaker, this.hint, this.frame], alpha: 0, duration: 300 });
    this.cameras.main.fadeOut(700, 0, 0, 0);
    this.cameras.main.once('camerafadeoutcomplete', () => {
      startLevel(this, 0);
      this.scene.stop();
    });
  }
}
