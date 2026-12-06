// The studio intro: the TETRA GAMES logo, built pixel by pixel like an arcade machine booting up.
//
//   PRESS ANY KEY (blinking)  ->  coin drop, the CRT switches on  ->  TETRA's pixel blocks fall and stack,
//   letter by letter, a note each  ->  the frame traces itself  ->  G A M E S pop in, in colour  ->
//   power-up jingle: flash, bounce, shine, sparkles  ->  the CRT switches off  ->  title screen.
//
// The game always waits for that first key / click: it is also what lets the browser play sound.
// Timing: assets/ui/intro.json (the sound, assets/audio/intro_arcade.wav, is made from the same file
// by tools/make_audio.py, so they stay together). Any key during the intro skips it.
import { cellsOf, widthOf, drawPixelText } from '../ui/pixelfont.js';

const W = 1280, H = 720, CX = W / 2, CY = H / 2;
const CREAM = 0xfdf6ea;
const SHADOW = 0x2b3a8f;
const GAMES_COLORS = [0x1e88f0, 0xf03a3a, 0xfcc419, 0x22c55e, 0x1e88f0];

// ---- the logo, as pixel glyphs ('X' = a block) ----
const BIG = {
  T: ['.XXXXXXX.', 'XXXXXXXXX', '.XXXXXXX.', '...XXX...', '...XXX...', '...XXX...', '...XXX...', '...XXX...', '...XXX...'],
  E: ['.XXXXXXX', 'XXXXXXXX', 'XXX.....', 'XXXXXXX.', 'XXXXXXX.', 'XXX.....', 'XXX.....', 'XXXXXXXX', '.XXXXXXX'],
  R: ['XXXXXXX..', 'XXXXXXXX.', 'XXX..XXX.', 'XXX..XXX.', 'XXXXXXXX.', 'XXXXXXX..', 'XXX.XXX..', 'XXX..XXX.', 'XXX...XXX'],
  A: ['.XXXXXXX.', 'XXXXXXXXX', 'XXX...XXX', 'XXX...XXX', 'XXXXXXXXX', 'XXXXXXXXX', 'XXX...XXX', 'XXX...XXX', 'XXX...XXX'],
};
const SMALL = {
  G: ['.XXXXX', 'XX....', 'XX....', 'XX.XXX', 'XX..XX', 'XX..XX', '.XXXXX'],
  A: ['.XXXX.', 'XX..XX', 'XX..XX', 'XXXXXX', 'XX..XX', 'XX..XX', 'XX..XX'],
  M: ['XX...XX', 'XXX.XXX', 'XXXXXXX', 'XX.X.XX', 'XX...XX', 'XX...XX', 'XX...XX'],
  E: ['XXXXXX', 'XX....', 'XX....', 'XXXXX.', 'XX....', 'XX....', 'XXXXXX'],
  S: ['.XXXXX', 'XX....', 'XX....', '.XXXX.', '....XX', '....XX', 'XXXXX.'],
};

export class IntroScene extends Phaser.Scene {
  constructor() { super('Intro'); }

  create() {
    this.cameras.main.setBackgroundColor('#000000');
    this.tl = this.cache.json.get('intro_timeline');
    this.done = false;
    this.makeScanlines();
    this.waitForInput();
  }

  // ---------------------------------------------------------------- the gate
  waitForInput() {
    this.prompt = drawPixelText(this.add.graphics().setDepth(20), 'PRESS ANY KEY', CX, CY, 5, CREAM);
    // hard arcade blink
    this.blink = this.time.addEvent({ delay: 480, loop: true, callback: () => this.prompt.setVisible(!this.prompt.visible) });
    const go = () => {
      this.input.off('pointerdown', go);
      this.input.keyboard.off('keydown', go);
      this.blink.remove();
      this.prompt.destroy();
      // the browser unlocks sound on this same key / click
      if (this.sound.locked) {
        let started = false;
        const start = () => { if (!started) { started = true; this.begin(); } };
        this.sound.once('unlocked', start);
        this.time.delayedCall(400, start);
      } else this.begin();
    };
    this.input.on('pointerdown', go);
    this.input.keyboard.on('keydown', go);
  }

  begin() {
    const a = this.game.audio;
    if (this.cache.audio.exists('intro_arcade') && a?.settings.sfx > 0) {
      this.snd = this.sound.add('intro_arcade', { volume: a.settings.sfx });
      this.snd.play();
    }
    this.buildLogo();
    const tl = this.tl, at = (s, fn) => this.time.delayedCall(s * 1000, fn);
    this.powerOn();
    tl.letters.forEach((s, i) => at(s, () => this.dropLetter(i)));
    at(tl.frame[0], () => this.traceFrame());
    tl.games.forEach((s, i) => at(s, () => this.popGames(i)));
    at(tl.hit, () => this.hit());
    at(tl.power_off, () => this.powerOff());
    at(tl.end, () => this.finish());

    // any key a moment in skips the rest
    at(0.5, () => {
      this.skip = () => this.finish(true);
      this.input.on('pointerdown', this.skip);
      this.input.keyboard.on('keydown', this.skip);
    });
    this.events.once('shutdown', () => {
      this.input.off('pointerdown', this.skip);
      this.input.keyboard.off('keydown', this.skip);
      this.snd?.stop(); this.snd?.destroy();
    });
  }

  finish(skipped = false) {
    if (this.done) return;
    this.done = true;
    if (!skipped) { this.scene.start('Title'); return; }
    if (this.snd) this.tweens.add({ targets: this.snd, volume: 0, duration: 250 });
    this.cameras.main.fadeOut(250, 0, 0, 0);
    this.cameras.main.once('camerafadeoutcomplete', () => this.scene.start('Title'));
  }

  // ---------------------------------------------------------------- building the logo
  buildLogo() {
    // everything lives in one container at the centre, so the whole logo can bounce
    this.logo = this.add.container(CX, CY).setDepth(10);
    const B = 14;                                  // block size of TETRA
    const word = ['T', 'E', 'T', 'R', 'A'];
    const total = word.reduce((s, k) => s + widthOf(BIG[k]), 0) + (word.length - 1);
    const top = -136;
    let x = -Math.round((total * B) / 2);
    this.big = { letters: [] };
    this.shadowG = this.add.graphics().setAlpha(0);
    this.logo.add(this.shadowG);
    for (const k of word) {
      const blocks = cellsOf(BIG[k]).map(([cx, cy]) => {
        const r = this.add.rectangle(x + cx * B, top + cy * B, B, B, CREAM).setOrigin(0).setVisible(false);
        r.home = { x: r.x, y: r.y, row: cy };
        this.logo.add(r);
        this.shadowG.fillStyle(SHADOW, 1).fillRect(r.x + 5, r.y + 6, B, B);
        return r;
      });
      this.big.letters.push(blocks);
      x += (widthOf(BIG[k]) + 1) * B;
    }

    // the frame around GAMES: 47 x 13 blocks, corners stepped in
    const S = 9, FW = 47, FH = 13;
    const fx = -Math.round((FW * S) / 2), fy = 20;
    const cells = [];
    for (let i = 0; i < FW; i++) for (let j = 0; j < FH; j++) {
      const edge = i === 0 || j === 0 || i === FW - 1 || j === FH - 1;
      const corner = (i === 0 || i === FW - 1) && (j === 0 || j === FH - 1);
      const inner = (i === 1 || i === FW - 2) && (j === 1 || j === FH - 2);
      if ((edge && !corner) || inner) cells.push([i, j]);
    }
    // position along the loop, clockwise from the top middle; the trace runs both ways from there
    const L = 2 * (FW + FH);
    const along = ([i, j]) => (j <= 1 && i > 0 && i < FW - 1 ? i : i >= FW - 2 ? FW + j : j >= FH - 2 ? FW + FH + (FW - i) : 2 * FW + FH + (FH - j));
    const start = FW / 2;
    this.frameBlocks = cells.map((c) => {
      const d = Math.abs(along(c) - start);
      const r = this.add.rectangle(fx + c[0] * S, fy + c[1] * S, S, S, CREAM).setOrigin(0).setVisible(false);
      r.dist = Math.min(d, L - d) / (L / 2);
      this.logo.add(r);
      return r;
    });

    // G A M E S inside it
    const gw = ['G', 'A', 'M', 'E', 'S'];
    const gap = 2;
    const gt = gw.reduce((s, k) => s + widthOf(SMALL[k]), 0) + gap * (gw.length - 1);
    let gx = -Math.round((gt * S) / 2);
    const gy = fy + 3 * S;
    this.gamesLetters = gw.map((k, i) => {
      const lw = widthOf(SMALL[k]) * S;
      const c = this.add.container(gx + lw / 2, gy + 3.5 * S).setVisible(false);
      for (const [cx, cy] of cellsOf(SMALL[k])) {
        c.add(this.add.rectangle(-lw / 2 + cx * S, -3.5 * S + cy * S, S, S, GAMES_COLORS[i]).setOrigin(0));
      }
      c.color = GAMES_COLORS[i];
      this.logo.add(c);
      gx += (widthOf(SMALL[k]) + gap) * S;
      return c;
    });
  }

  // TETRA's blocks rain down and stack, bottom rows first (a falling-blocks nod)
  dropLetter(i) {
    const dur = this.tl.letter_dur * 1000;
    for (const r of this.big.letters[i]) {
      const fromBottom = 8 - r.home.row;
      const delay = (fromBottom / 8) * dur * 0.45 + Math.random() * dur * 0.12;
      r.setPosition(r.home.x, r.home.y - Phaser.Math.Between(260, 420)).setVisible(true).setAlpha(0.2);
      this.tweens.add({ targets: r, y: r.home.y, alpha: 1, duration: dur * 0.42, delay, ease: 'Quad.easeIn' });
    }
    // the finished letter flashes white as it locks in
    this.time.delayedCall(dur, () => {
      for (const r of this.big.letters[i]) r.setFillStyle(0xffffff);
      this.time.delayedCall(60, () => { for (const r of this.big.letters[i]) r.setFillStyle(CREAM); });
    });
  }

  traceFrame() {
    const dur = (this.tl.frame[1] - this.tl.frame[0]) * 1000;
    for (const r of this.frameBlocks) {
      this.time.delayedCall(r.dist * dur, () => {
        r.setVisible(true).setFillStyle(0xffffff).setScale(1.8);
        this.tweens.add({ targets: r, scale: 1, duration: 120 });
        this.time.delayedCall(90, () => r.setFillStyle(CREAM));
      });
    }
  }

  popGames(i) {
    const c = this.gamesLetters[i].setVisible(true).setScale(0.2);
    this.tweens.add({ targets: c, scale: 1, duration: 220, ease: 'Back.easeOut' });
  }

  // ---------------------------------------------------------------- the power-up moment
  hit() {
    const cam = this.cameras.main;
    cam.flash(180, 255, 255, 255);
    cam.shake(180, 0.004);
    this.tweens.add({ targets: this.logo, scale: { from: 1.08, to: 1 }, duration: 380, ease: 'Back.easeOut' });
    this.tweens.add({ targets: this.shadowG, alpha: 1, duration: 200 });

    // GAMES colours chase round, arcade-marquee style, then settle
    let n = 0;
    this.time.addEvent({ delay: 70, repeat: 11, callback: () => {
      n++;
      this.gamesLetters.forEach((c, i) => {
        const col = n === 12 ? c.color : GAMES_COLORS[(i + n) % 4];
        c.each((r) => r.setFillStyle(col));
      });
    } });

    this.time.delayedCall(260, () => this.shine());
    this.sparkles();
  }

  // a white band sweeps across TETRA (masked to its blocks)
  shine() {
    const m = this.make.graphics({ add: false });
    m.fillStyle(0xffffff);
    for (const l of this.big.letters) for (const r of l) m.fillRect(CX + r.x, CY + r.y, r.width, r.height);
    const band = this.add.rectangle(CX - 520, CY - 72, 46, 360, 0xffffff, 0.75).setRotation(0.45).setDepth(11)
      .setBlendMode(Phaser.BlendModes.ADD);
    band.setMask(m.createGeometryMask());
    this.tweens.add({ targets: band, x: CX + 520, duration: 520, ease: 'Sine.easeInOut', onComplete: () => band.destroy() });
  }

  sparkles() {
    const spots = [[-372, -150], [360, -158], [-300, 40], [318, 62], [-60, -170], [140, 150], [-200, 160], [410, -40]];
    spots.forEach(([x, y], i) => {
      const g = this.add.graphics().setPosition(CX + x, CY + y).setDepth(12).setScale(0);
      g.fillStyle(i % 2 ? 0xfcc419 : 0xffffff, 1);
      for (const [a, b] of [[0, -2], [0, -1], [0, 0], [0, 1], [0, 2], [-2, 0], [-1, 0], [1, 0], [2, 0]]) g.fillRect(a * 4 - 2, b * 4 - 2, 4, 4);
      this.tweens.add({ targets: g, scale: { from: 0, to: 1 }, duration: 160, yoyo: true, hold: 120,
        delay: 100 + i * 140, repeat: 2, repeatDelay: 500 + i * 30 });
    });
  }

  // ---------------------------------------------------------------- the CRT
  powerOn() {
    const line = this.add.rectangle(CX, CY, W, 4, 0xffffff).setDepth(50).setScale(0, 1);
    this.tweens.chain({ targets: line, tweens: [
      { scaleX: 1, duration: 110, ease: 'Cubic.easeOut' },
      { scaleY: 180, alpha: 0, duration: 220, ease: 'Cubic.easeIn' },
    ], onComplete: () => line.destroy() });
  }

  powerOff() {
    // two black shutters slide in from the top and bottom, leaving a white line that shrinks to a dot
    const top = this.add.rectangle(0, -CY, W, CY, 0x000000).setOrigin(0).setDepth(60);
    const bot = this.add.rectangle(0, H, W, CY, 0x000000).setOrigin(0).setDepth(60);
    const line = this.add.rectangle(CX, CY, W, 4, 0xffffff).setDepth(61).setAlpha(0);
    this.tweens.add({ targets: top, y: -2, duration: 170, ease: 'Cubic.easeIn' });
    this.tweens.add({ targets: bot, y: CY + 2, duration: 170, ease: 'Cubic.easeIn' });
    this.tweens.chain({ targets: line, tweens: [
      { alpha: 1, duration: 170, ease: 'Cubic.easeIn' },
      { scaleX: 0.004, duration: 160, ease: 'Cubic.easeIn' },
      { scaleY: 0, duration: 120, delay: 40 },
    ] });
  }

  // fine dark lines over everything, like an old arcade screen
  makeScanlines() {
    if (!this.textures.exists('scanlines')) {
      const t = this.textures.createCanvas('scanlines', 4, 4);
      const ctx = t.getContext();
      ctx.fillStyle = 'rgba(0,0,0,0.38)';
      ctx.fillRect(0, 3, 4, 1);
      t.refresh();
    }
    const s = this.add.tileSprite(0, 0, W, H, 'scanlines').setOrigin(0).setDepth(100);
    this.tweens.add({ targets: s, alpha: { from: 1, to: 0.8 }, duration: 90, yoyo: true, repeat: -1 });
  }
}
