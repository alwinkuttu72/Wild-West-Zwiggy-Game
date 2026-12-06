"""All the game's sound, made from scratch (no downloaded audio):

  sound effects  synthesised here with numpy (noise, filters, plucked strings)
  music          three loops (title, street, mine) played by a little synth: Karplus-Strong guitar, bass,
                 a whistled melody, shaker; the mine is a drone with water drips
  voices         macOS text-to-speech (`say`), pitched down a little and warmed up for a dustier sound

Writes 16-bit mono WAV files to assets/audio/ (sfx and voices 22.05 kHz, music 32 kHz).
Run from the game folder (macOS, for the voices):  python3 tools/make_audio.py assets/audio
"""
import sys, os, re, subprocess, tempfile, wave
import numpy as np
from scipy import signal

OUT = sys.argv[1]
os.makedirs(OUT, exist_ok=True)
SR = 22050
MSR = 32000
rng = np.random.default_rng(7)


# ---------------------------------------------------------------- helpers
def t(dur, sr=SR):
    return np.arange(int(dur * sr)) / sr


def env(n, attack, decay, sr=SR):
    """attack (s) linear, then exponential decay with time constant `decay` (s)"""
    x = np.arange(n) / sr
    a = np.clip(x / max(attack, 1e-4), 0, 1)
    return a * np.exp(-np.maximum(x - attack, 0) / decay)


def noise(dur, sr=SR):
    return rng.uniform(-1, 1, int(dur * sr))


def bp(x, lo, hi, sr=SR, order=2):
    b, a = signal.butter(order, [lo / (sr / 2), min(hi / (sr / 2), 0.99)], 'band')
    return signal.lfilter(b, a, x)


def lp(x, f, sr=SR, order=2):
    b, a = signal.butter(order, min(f / (sr / 2), 0.99), 'low')
    return signal.lfilter(b, a, x)


def hp(x, f, sr=SR, order=2):
    b, a = signal.butter(order, f / (sr / 2), 'high')
    return signal.lfilter(b, a, x)


def mix(parts, sr=SR):
    """parts: [(start_s, array)] -> one array"""
    parts = [(max(0.0, s), a) for s, a in parts]
    n = max(int(s * sr) + len(a) for s, a in parts)
    out = np.zeros(n)
    for s, a in parts:
        i = int(s * sr)
        out[i:i + len(a)] += a
    return out


def reverb(x, sr=SR, decay=0.35, wet=0.25):
    """cheap room: a few feedback combs"""
    out = x.copy()
    for d, g in ((0.029, 0.5), (0.037, 0.45), (0.043, 0.4), (0.053, 0.35)):
        k = int(d * sr)
        y = np.zeros(len(x) + int(decay * sr * 3))
        y[:len(x)] = x
        gg = g * (decay / 0.35) ** 0.3
        a = np.zeros(k + 1); a[0] = 1; a[k] = -gg      # feedback comb y[n] = x[n] + g*y[n-k]
        y = signal.lfilter([1], a, y)
        out = np.pad(out, (0, len(y) - len(out)))
        out += wet * y / 4
    return out


def fast_reverb(x, sr=SR, decay=0.5, wet=0.25):
    """convolution with a noise tail (fast for long signals)"""
    n = int(decay * 3 * sr)
    ir = rng.normal(0, 1, n) * np.exp(-np.arange(n) / (decay * sr))
    ir = lp(ir, 5000, sr)
    ir /= np.sqrt((ir ** 2).sum())
    wetsig = signal.fftconvolve(x, ir)
    out = np.pad(x, (0, len(wetsig) - len(x))) + wet * wetsig
    return out


def pluck(freq, dur, sr=SR, bright=0.5, decay=0.996):
    """Karplus-Strong plucked string"""
    n = int(dur * sr)
    p = max(2, int(sr / freq))
    burst = lp(rng.uniform(-1, 1, p), 1500 + 6000 * bright, sr, 1)
    x = np.zeros(n); x[:p] = burst
    # y[n] = x[n] + decay/2 * (y[n-p] + y[n-p-1])  (the Karplus-Strong loop as one recursive filter)
    a = np.zeros(p + 2); a[0] = 1; a[p] = -decay / 2; a[p + 1] = -decay / 2
    return signal.lfilter([1], a, x)


def norm(x, peak=0.9):
    m = np.abs(x).max()
    return x * (peak / m) if m > 0 else x


def fade(x, sr=SR, inn=0.002, out=0.01):
    x = x.copy()
    a, b = int(inn * sr), int(out * sr)
    if a: x[:a] *= np.linspace(0, 1, a)
    if b: x[-b:] *= np.linspace(1, 0, b)
    return x


def save(name, x, sr=SR, peak=0.9):
    x = fade(norm(np.asarray(x, float), peak), sr)
    pcm = (np.clip(x, -1, 1) * 32767).astype('<i2')
    with wave.open(os.path.join(OUT, name + '.wav'), 'wb') as w:
        w.setnchannels(1); w.setsampwidth(2); w.setframerate(sr); w.writeframes(pcm.tobytes())


def click(freq=3500, dur=0.03, q=0.3):
    n = noise(dur)
    return bp(n, freq * (1 - q), freq * (1 + q)) * env(len(n), 0.0005, dur / 4)


def knock(freq=300, dur=0.12):
    x = t(dur)
    tone = np.sin(2 * np.pi * freq * x) + 0.5 * np.sin(2 * np.pi * freq * 2.3 * x)
    return tone * env(len(x), 0.001, dur / 5)


# ---------------------------------------------------------------- weapons
def gunshot():
    d = 0.9
    n = noise(d)
    e = env(len(n), 0.0005, 0.06)
    crack = bp(n, 800, 7000) * e
    body = lp(n, 900) * env(len(n), 0.001, 0.12) * 1.4
    x = t(d)
    thump = np.sin(2 * np.pi * (55 + 60 * np.exp(-x / 0.03)) * x) * env(len(x), 0.001, 0.09) * 1.2
    s = np.tanh(2.2 * (crack + body + thump))
    s = fast_reverb(s, decay=0.45, wet=0.5)
    return s


def reload():
    parts = [(0.0, click(2600, 0.04)), (0.12, click(3400, 0.03))]
    for i in range(6):                                   # cylinder ratchet
        parts.append((0.3 + i * 0.045, click(4200 + rng.uniform(-300, 300), 0.02) * 0.6))
    parts.append((0.62, click(2200, 0.05) * 1.2))         # snap shut
    parts.append((0.64, knock(500, 0.08) * 0.6))
    return reverb(mix(parts), wet=0.15)


def empty():
    return mix([(0, click(3000, 0.03)), (0.005, knock(900, 0.04) * 0.4)])


def ricochet():
    x = t(0.45)
    f = 2600 * np.exp(-x / 0.4) + 900
    ping = np.sin(2 * np.pi * np.cumsum(f) / SR) * env(len(x), 0.001, 0.12)
    return mix([(0, click(5000, 0.02)), (0.01, ping * 0.5)])


def bone_hit():
    return np.tanh(2 * mix([(0, click(2200, 0.05, 0.5) * 1.5), (0, knock(420, 0.12)), (0.01, knock(1100, 0.06) * 0.6)]))


def arrow_shot():
    x = t(0.5)
    f = 160 + 120 * np.exp(-x / 0.05)
    twang = signal.sawtooth(2 * np.pi * np.cumsum(f) / SR) * env(len(x), 0.002, 0.08)
    twang = lp(twang, 1800)
    swish = bp(noise(0.35), 1500, 5000) * env(int(0.35 * SR), 0.05, 0.08)
    return mix([(0, twang), (0.02, swish * 0.6)])


def arrow_hit():
    return mix([(0, knock(250, 0.15)), (0, click(1600, 0.04) * 0.6)])


def whoosh(dur=0.32, lo=300, hi=2400):
    n = noise(dur)
    x = t(dur)
    out = np.zeros_like(n)
    # sweep a band-pass by filtering in short blocks
    blk = 256
    for i in range(0, len(n), blk):
        c = lo + (hi - lo) * np.sin(np.pi * i / len(n))
        out[i:i + blk] = bp(n[max(0, i - 512):i + blk], c * 0.7, c * 1.3)[-len(n[i:i + blk]):]
    return out * np.sin(np.pi * x / dur) ** 2


# ---------------------------------------------------------------- skeletons
def rattle(dur=0.7, n=16):
    parts = []
    for i in range(n):
        s = rng.uniform(0, dur - 0.05)
        parts.append((s, click(rng.uniform(1200, 3600), 0.03, 0.4) * rng.uniform(0.4, 1)))
        if rng.random() < 0.4:
            parts.append((s, knock(rng.uniform(500, 1200), 0.05) * 0.4))
    return mix(parts)


def skel_hiss():
    d = 0.8
    n = noise(d)
    x = t(d)
    hiss = bp(n, 1800, 6000) * np.sin(np.pi * x / d) ** 1.5
    growl = signal.sawtooth(2 * np.pi * (70 + 10 * np.sin(2 * np.pi * 7 * x)) * x)
    growl = lp(growl, 500) * np.sin(np.pi * x / d) * 0.5
    return mix([(0, hiss * 0.6 + growl), (0.1, rattle(0.6, 10) * 0.8)])


def skel_death():
    parts = [(0, rattle(0.5, 14))]
    s = 0.35
    gap = 0.16
    for i in range(7):                                    # bones clattering to the ground
        parts.append((s, knock(rng.uniform(300, 900), 0.1) * (1 - i * 0.1)))
        parts.append((s, click(rng.uniform(1500, 3000), 0.04) * 0.7))
        s += gap
        gap *= 0.78
    parts.append((s + 0.05, knock(120, 0.25) * 0.8))
    return reverb(mix(parts), wet=0.2)


def hurt():
    x = t(0.3)
    thud = np.sin(2 * np.pi * (90 + 80 * np.exp(-x / 0.02)) * x) * env(len(x), 0.001, 0.07)
    return np.tanh(2 * mix([(0, thud), (0, lp(noise(0.08), 2000) * env(int(0.08 * SR), 0.001, 0.02) * 0.6)]))


# ---------------------------------------------------------------- horse
def neigh():
    d = 1.5
    x = t(d)
    # whinny: a high, shaky call that falls away, then a lower rumble
    f0 = np.interp(x, [0, 0.15, 0.5, 1.0, 1.5], [520, 880, 760, 430, 300])
    shake = 1 + 0.06 * np.sin(2 * np.pi * (18 + 10 * x) * x)
    ph = 2 * np.pi * np.cumsum(f0 * shake) / SR
    voice = signal.sawtooth(ph, 0.3)
    voice = bp(voice, 500, 3000) + 0.4 * bp(voice, 2200, 4000)
    am = 0.7 + 0.3 * np.sin(2 * np.pi * 22 * x)
    e = np.interp(x, [0, 0.05, 0.9, 1.2, 1.5], [0, 1, 0.8, 0.3, 0])
    breath = bp(noise(d), 1000, 5000) * e * 0.25
    return reverb(voice * am * e + breath, wet=0.2)


def snort():
    d = 0.5
    x = t(d)
    n = lp(noise(d), 1200) * (0.6 + 0.4 * np.sign(np.sin(2 * np.pi * 30 * x)))
    return n * np.interp(x, [0, 0.03, 0.25, 0.5], [0, 1, 0.5, 0])


def hoof(pitch=1.0):
    return mix([(0, knock(180 * pitch, 0.09)), (0, click(900 * pitch, 0.03, 0.6) * 0.8),
                (0.004, lp(noise(0.05), 600) * env(int(0.05 * SR), 0.001, 0.015) * 0.8)])


def gallop_loop():
    # three-beat gallop, about 2.4 strides per second
    stride = 0.42
    parts = []
    for k in range(8):
        b = k * stride
        for off, v, p in ((0, 0.8, 0.95), (0.075, 0.9, 1.05), (0.16, 1.0, 0.9)):
            parts.append((b + off + rng.uniform(-0.004, 0.004), hoof(p) * v))
    x = mix(parts)
    return x[:int(8 * stride * SR)]


def walk_loop():
    step = 0.32
    parts = [(k * step, hoof(1.1 if k % 2 else 0.95) * 0.7) for k in range(8)]
    return mix(parts)[:int(8 * step * SR)]


def footstep():
    return mix([(0, lp(noise(0.08), 900) * env(int(0.08 * SR), 0.002, 0.02)), (0, knock(140, 0.06) * 0.5)])


def jump():
    return whoosh(0.18, 400, 1400) * 0.6


def land():
    return mix([(0, lp(noise(0.12), 600) * env(int(0.12 * SR), 0.002, 0.03)), (0, knock(110, 0.1))])


def whistle():
    """the courier whistles for the horse: two rising notes"""
    parts = []
    for s, f0, f1, d in ((0, 1400, 1900, 0.18), (0.24, 1500, 2300, 0.32)):
        x = t(d)
        f = np.linspace(f0, f1, len(x)) * (1 + 0.01 * np.sin(2 * np.pi * 6 * x))
        tone = np.sin(2 * np.pi * np.cumsum(f) / SR) * np.sin(np.pi * x / d) ** 0.6
        parts.append((s, tone + 0.05 * bp(noise(d), 1500, 4000)))
    return reverb(mix(parts), wet=0.25)


# ---------------------------------------------------------------- world + ui
def chime(freqs, dur=1.2, gap=0.08):
    return reverb(mix([(i * gap, pluck(f, dur, bright=0.9, decay=0.998) * 0.8) for i, f in enumerate(freqs)]), wet=0.3)


def bell():
    x = t(2.0)
    s = sum(a * np.sin(2 * np.pi * f * x) * np.exp(-x / d) for f, a, d in
            ((880, 1, 0.8), (2.0 * 880, 0.5, 0.5), (2.76 * 880, 0.35, 0.35), (5.4 * 880, 0.2, 0.2)))
    return reverb(s * env(len(x), 0.002, 10), wet=0.3)


def door():
    d = 0.7
    x = t(d)
    # creak: a slow train of tiny clicks through a woody resonance, the rate gliding
    rate = np.interp(x, [0, 0.5, 0.7], [40, 70, 55])
    ph = np.cumsum(rate) / SR
    pulses = (np.diff(np.floor(ph), prepend=0) > 0).astype(float)
    creak = bp(pulses, 600, 1800) * 6 * np.sin(np.pi * x / d)
    return mix([(0, creak), (0.6, knock(90, 0.3) * 1.2)])


def fanfare():
    # a bright little western flourish: strummed A major, then a rising bugle call
    strum = mix([(i * 0.025, pluck(f, 2.0, bright=0.8, decay=0.998)) for i, f in enumerate((110, 164.8, 220, 277.2, 329.6, 440))])
    notes = [(0.0, 440, 0.18), (0.2, 554.4, 0.18), (0.4, 659.3, 0.18), (0.62, 880, 0.7)]
    horn = []
    for s, f, d in notes:
        x = t(d)
        v = signal.sawtooth(2 * np.pi * f * x * (1 + 0.004 * np.sin(2 * np.pi * 5.5 * x)))
        horn.append((s + 0.35, lp(v, 2500) * env(len(x), 0.02, d * 0.9) * 0.45))
    return reverb(mix([(0, strum)] + horn), wet=0.3)


def sting(low=True):
    x = t(1.8)
    base = 55 if low else 73.4
    s = sum(signal.sawtooth(2 * np.pi * base * m * (1 + dt) * x) for m in (1, 1.5, 2) for dt in (-0.004, 0.004))
    s = lp(s, 1400) * env(len(x), 0.005, 0.5)
    drum = np.sin(2 * np.pi * (60 + 50 * np.exp(-x / 0.05)) * x) * env(len(x), 0.002, 0.25)
    return reverb(np.tanh(s * 0.4 + drum * 1.2), wet=0.3)


def ko():
    x = t(1.4)
    f = 330 * np.exp(-x / 1.2)
    s = signal.sawtooth(2 * np.pi * np.cumsum(f) / SR) * env(len(x), 0.01, 0.5)
    return reverb(lp(s, 1500) + 0.6 * pluck(82.4, 1.4, bright=0.3), wet=0.3)


def ui_tick(f=2400, v=0.6):
    return mix([(0, click(f, 0.025, 0.4) * v), (0, knock(f / 4, 0.04) * 0.4 * v)])


def ui_select():
    return mix([(0, ui_tick(2000, 0.8)), (0.03, pluck(880, 0.5, bright=0.9) * 0.6), (0.08, pluck(1318.5, 0.5, bright=0.9) * 0.5)])


def ui_open():
    return mix([(0, knock(160, 0.2)), (0.07, knock(220, 0.15) * 0.7)])


def coin():
    return chime([1318.5, 1760], dur=0.6, gap=0.07)


# ---------------------------------------------------------------- music
NOTE = {n: i for i, n in enumerate(['C', 'C#', 'D', 'D#', 'E', 'F', 'F#', 'G', 'G#', 'A', 'A#', 'B'])}


def hz(name):
    m = re.match(r'([A-G]#?)(\d)', name)
    return 440 * 2 ** ((NOTE[m[1]] + 12 * (int(m[2]) + 1) - 69) / 12)


CHORDS = {   # guitar voicings, low to high
    'Am': ['A2', 'E3', 'A3', 'C4', 'E4'], 'G': ['G2', 'D3', 'G3', 'B3', 'D4'],
    'F': ['F2', 'C3', 'F3', 'A3', 'C4'], 'E': ['E2', 'B2', 'E3', 'G#3', 'B3'],
    'Dm': ['D3', 'A3', 'D4', 'F4', 'A3'], 'C': ['C3', 'G3', 'C4', 'E4', 'G3'],
}


def whistle_note(f, d, sr=MSR):
    x = t(d, sr)
    vib = 1 + 0.012 * np.sin(2 * np.pi * 5.2 * x) * np.clip(x / 0.25, 0, 1)
    tone = np.sin(2 * np.pi * np.cumsum(f * vib) / sr)
    tone += 0.08 * np.sin(2 * 2 * np.pi * np.cumsum(f * vib) / sr)
    e = np.clip(x / 0.04, 0, 1) * np.clip((d - x) / 0.08, 0, 1)
    breath = bp(rng.uniform(-1, 1, len(x)), f * 0.8, min(f * 2.5, sr / 2.2), sr) * 0.05
    return (tone + breath) * e


def song(bpm, prog, melody, layers, bars_rep=1, sr=MSR, tail=3.0):
    beat = 60 / bpm
    bar = 4 * beat
    total = len(prog) * bar * bars_rep
    out = np.zeros(int((total + tail) * sr))

    def put(s, a, v=1.0):
        i = int(s * sr)
        out[i:i + len(a)] += v * a[:len(out) - i]

    for r in range(bars_rep):
        for bi, ch in enumerate(prog):
            b0 = (r * len(prog) + bi) * bar
            v = CHORDS[ch]
            if 'guitar' in layers:
                # travis-style picking: bass on 1 and 3, strings on the off-beats
                pat = [(0, 0), (0.5, 3), (1, 1), (1.5, 4), (2, 0), (2.5, 3), (3, 2), (3.5, 4)]
                for pos, idx in pat:
                    f = hz(v[idx])
                    put(b0 + pos * beat + rng.uniform(0, 0.01), pluck(f, 2.2 * beat, sr, bright=0.45, decay=0.997),
                        0.32 if idx else 0.42)
            if 'bass' in layers:
                for pos in (0, 2):
                    put(b0 + pos * beat, pluck(hz(v[0]) / 2, 1.8 * beat, sr, bright=0.2, decay=0.998), 0.5)
            if 'shaker' in layers:
                for k in range(8):
                    n = hp(rng.uniform(-1, 1, int(0.06 * sr)), 5000, sr) * env(int(0.06 * sr), 0.005, 0.015, sr)
                    put(b0 + k * beat / 2, n, 0.05 if k % 2 else 0.08)
    if 'melody' in layers:
        for s, name, d in melody:
            for r in range(bars_rep):
                put(r * len(prog) * bar + s * beat, whistle_note(hz(name), d * beat, sr), 0.28)
    out = fast_reverb(out, sr, decay=0.9, wet=0.35)
    # make it loop without a click: wrap the ringing tail back over the start
    n = int(total * sr)
    loop = out[:n].copy()
    tl = out[n:]
    loop[:len(tl)] += tl[:n]
    return loop


def music_street():
    prog = ['Am', 'Am', 'G', 'G', 'F', 'F', 'E', 'E', 'Am', 'Am', 'G', 'G', 'F', 'G', 'Am', 'E']
    # a lonesome whistled tune (beats from the start)
    mel = [(0, 'E5', 1.5), (1.5, 'A5', 0.5), (2, 'C6', 1), (3, 'B5', 1), (4, 'A5', 3),
           (8, 'G5', 1.5), (9.5, 'A5', 0.5), (10, 'B5', 1), (11, 'D6', 1), (12, 'B5', 3),
           (16, 'A5', 1.5), (17.5, 'C6', 0.5), (18, 'A5', 1), (19, 'F5', 1), (20, 'E5', 3),
           (24, 'E5', 1), (25, 'G#5', 1), (26, 'B5', 2), (28, 'E5', 3.5),
           (32, 'E5', 1.5), (33.5, 'A5', 0.5), (34, 'C6', 1), (35, 'E6', 1), (36, 'D6', 3),
           (40, 'D6', 1), (41, 'C6', 1), (42, 'B5', 1), (43, 'G5', 1), (44, 'A5', 3),
           (48, 'F5', 1), (49, 'A5', 1), (50, 'C6', 1), (52, 'B5', 2), (54, 'G5', 2),
           (56, 'A5', 4), (60, 'E5', 2), (62, 'G#5', 2)]
    return song(84, prog, mel, {'guitar', 'bass', 'shaker', 'melody'})


def music_title():
    prog = ['Am', 'F', 'C', 'G', 'Am', 'F', 'E', 'E']
    mel = [(0, 'A4', 1), (1, 'C5', 1), (2, 'E5', 2), (4, 'F5', 1.5), (5.5, 'E5', 0.5), (6, 'C5', 2),
           (8, 'G5', 1.5), (9.5, 'E5', 0.5), (10, 'C5', 1), (11, 'D5', 1), (12, 'B4', 3.5),
           (16, 'A4', 1), (17, 'C5', 1), (18, 'E5', 2), (20, 'A5', 1.5), (21.5, 'G5', 0.5), (22, 'F5', 2),
           (24, 'E5', 2), (26, 'G#4', 2), (28, 'B4', 2), (30, 'E5', 2)]
    return song(76, prog, mel, {'guitar', 'bass', 'melody', 'shaker'}, bars_rep=2)


def music_cave():
    sr = MSR
    d = 48.0
    x = t(d, sr)
    # drone on E with a slow beating fifth: all periods divide the loop length, so it loops seamlessly
    drone = (np.sin(2 * np.pi * 41.25 * x) + 0.6 * np.sin(2 * np.pi * 61.875 * x + 0.5 * np.sin(2 * np.pi * x / 12))
             + 0.3 * np.sin(2 * np.pi * 82.5 * x))
    drone *= 0.55 + 0.25 * np.sin(2 * np.pi * x / 16)
    wind = lp(rng.uniform(-1, 1, len(x)), 400, sr) * (0.5 + 0.5 * np.sin(2 * np.pi * x / 24)) * 0.8
    out = drone * 0.5 + wind
    # water drips
    for _ in range(26):
        s = rng.uniform(0, d - 1)
        f = rng.uniform(1300, 2600)
        dx = t(0.25, sr)
        drip = np.sin(2 * np.pi * (f + 900 * np.exp(-dx / 0.02)) * dx) * env(len(dx), 0.001, 0.04, sr)
        i = int(s * sr)
        out[i:i + len(drip)] += drip * rng.uniform(0.15, 0.35)
    # a lonely low guitar now and then
    for s, n in ((2, 'E2'), (14, 'B2'), (26, 'G2'), (38, 'E2')):
        p = pluck(hz(n), 6, sr, bright=0.3, decay=0.999)
        i = int(s * sr)
        out[i:i + len(p)] += p * 0.4
    out = fast_reverb(out, sr, decay=1.8, wet=0.5)
    n = int(d * sr)
    loop = out[:n].copy()
    tl = out[n:]
    loop[:len(tl)] += tl
    return loop


# ---------------------------------------------------------------- voices
COURIER_VOICE = 'Rocko (English (US))'
VOICES = {
    # courier barks: key -> lines (one file per line: key_1, key_2 ...)
    'v_pickup': ["Got the package. Let's ride.", "Package secured.", "Alright. Where's this headed?"],
    'v_deliver': ["Special delivery!", "Here you go, folks. Safe and sound."],
    'v_ambush': ["Skeletons! Here they come.", "Ambush!", "Should've known it wouldn't be easy."],
    'v_kill': ["Stay down, bones.", "That's one less.", "Back to the grave with you.", "Rest in pieces."],
    'v_reload': ["Reloading!", "Cover me... oh wait. It's just me."],
    'v_mount': ["Come on, girl.", "Hyah!", "Let's go, partner."],
    'v_hurt': ["Argh!", "That stung.", "Ugh!"],
    'v_cave': ["Dark down here.", "Watch your step, courier."],
    'v_complete': ["Another job done.", "Zwiggy always delivers."],
    'v_ko': ["Not today..."],
    'v_recall': ["Here, girl!"],
}
# who answers the door in each level (order of LEVELS in levels.js); the text is read from levels.js
RESIDENT_VOICES = ['Grandpa (English (US))', 'Grandma (English (US))', 'Ralph', 'Reed (English (US))', 'Ralph']


def tts(text, voice, pitch=0.9, warm=True):
    with tempfile.TemporaryDirectory() as d:
        path = os.path.join(d, 'v.wav')
        subprocess.run(['say', '-v', voice, '-o', path, '--file-format=WAVE', '--data-format=LEI16@22050', text], check=True)
        with wave.open(path) as w:
            sr = w.getframerate()
            a = np.frombuffer(w.readframes(w.getnframes()), '<i2').astype(float) / 32768
    if pitch != 1:
        # lower pitch (and pace) by resampling: 0.9 = 10% deeper
        a = signal.resample(a, int(len(a) / pitch))
    if warm:
        a = hp(a, 90, sr)
        a = np.tanh(a * 2.2) * 0.6 + lp(a, 2500, sr) * 0.4          # a little grit, less hiss
        a = reverb(a, sr, wet=0.12)
    # trim silence
    idx = np.flatnonzero(np.abs(a) > 0.02)
    if len(idx):
        a = a[max(0, idx[0] - 200): idx[-1] + 2000]
    return a, sr


def voices():
    manifest = {}
    for key, lines in VOICES.items():
        for i, line in enumerate(lines, 1):
            a, sr = tts(line, COURIER_VOICE, pitch=0.88)
            save(f'{key}_{i}', a, sr, peak=0.85)
        manifest[key] = len(lines)
    src = open(os.path.join(os.path.dirname(__file__), '..', 'src', 'config', 'levels.js')).read()
    thanks = re.findall(r"thanks:\s*'((?:[^'\\]|\\.)*)'", src)
    for i, line in enumerate(thanks):
        voice = RESIDENT_VOICES[i % len(RESIDENT_VOICES)]
        a, sr = tts(line.replace("\\'", "'"), voice, pitch=0.97)
        save(f'v_thanks_{i + 1}', a, sr, peak=0.85)
    manifest['v_thanks'] = len(thanks)
    return manifest


# ---------------------------------------------------------------- the opening story (StoryScene)
NARRATOR_VOICE = 'Ralph'
STORY_LINES = {
    # key: (voice, pitch, text)    one line per shot, so each lands on its picture
    's_n1a': (NARRATOR_VOICE, 0.82, "Dustwater. Eighteen eighty-seven."),
    's_n1b': (NARRATOR_VOICE, 0.82, "The miners dug too deep..."),
    's_n1c': (NARRATOR_VOICE, 0.82, "and the dead dug their way out."),
    's_n2a': (NARRATOR_VOICE, 0.82, "The charms on the doors kept the dead out."),
    's_n2b': (NARRATOR_VOICE, 0.82, "But they could not keep out the hunger."),
    's_c3': (COURIER_VOICE, 0.86, "This town ain't big enough for the two of us."),   # tools/voice/s_c3.mp3 is used when present
    's_n4': (NARRATOR_VOICE, 0.82, "Every shop in Dustwater shut its doors. Except one."),
}


def phone_ping():
    """a modern phone notification, two soft bell tones (very out of place in 1887)"""
    def tone(f, d):
        x = t(d)
        return (np.sin(2 * np.pi * f * x) + 0.3 * np.sin(2 * np.pi * 2 * f * x)) * env(len(x), 0.003, 0.18)
    return reverb(mix([(0, tone(1318.5, 0.6)), (0.12, tone(1975.5, 0.8))]), wet=0.15)


def cylinder():
    """revolver: the cylinder spun (a ratchet slowing down), then the hammer cocked"""
    parts, tt = [], 0.0
    gap = 0.018
    for _ in range(26):
        parts.append((tt, click(4200, 0.012, 0.3) * 0.7))
        parts.append((tt, knock(1400, 0.02) * 0.2))
        tt += gap
        gap *= 1.09
    parts.append((tt + 0.25, click(2600, 0.03, 0.4) * 1.2))
    parts.append((tt + 0.3, knock(700, 0.06) * 0.8))
    return mix(parts)


def buckle():
    """a leather strap pulled tight and a brass buckle"""
    x = t(0.35)
    creak = bp(rng.uniform(-1, 1, len(x)), 300, 1200) * np.sin(np.pi * x / 0.35) * 0.6
    return mix([(0, creak), (0.33, click(3000, 0.03, 0.3)), (0.36, knock(900, 0.08) * 0.5)])


def jaw_harp():
    """the comedy boing (a Western jaw harp)"""
    d = 0.9
    x = t(d)
    f = 110
    formant = 700 + 600 * np.sin(2 * np.pi * 5 * x) ** 2          # the mouth shape wobbling
    saw = signal.sawtooth(2 * np.pi * f * x)
    out = np.zeros_like(x)
    # a crude moving band-pass in blocks
    blk = 256
    for i in range(0, len(x), blk):
        fc = formant[i]
        seg = saw[max(0, i - 64):i + blk]
        y = bp(seg, fc * 0.8, fc * 1.25)
        out[i:i + blk] = y[-len(out[i:i + blk]):]
    return out * env(len(x), 0.005, 0.35) + 0.3 * saw * env(len(x), 0.002, 0.08)


def story_boom():
    """a deep cinematic hit for big moments"""
    x = t(3.0)
    sub = np.sin(2 * np.pi * np.cumsum(32 + 60 * np.exp(-x / 0.1)) / SR) * np.exp(-x / 1.0)
    thump = lp(noise(3.0), 200) * np.exp(-x / 0.08) * 2
    return fast_reverb(np.tanh(sub * 1.3 + thump), decay=1.2, wet=0.3)


def music_story():
    """dark and slow: a D minor drone, a distant tolling bell, a lone tremolo guitar, wind"""
    sr = MSR
    d = 32.0
    x = t(d, sr)
    drone = (np.sin(2 * np.pi * 36.71 * x) + 0.5 * np.sin(2 * np.pi * 55.0 * x) + 0.25 * np.sin(2 * np.pi * 73.42 * x))
    drone *= 0.6 + 0.2 * np.sin(2 * np.pi * x / 16)
    wind = lp(rng.uniform(-1, 1, len(x)), 350, sr) * (0.5 + 0.5 * np.sin(2 * np.pi * x / 8)) * 0.7
    out = drone * 0.45 + wind
    # the bell, far away
    for s in (0, 8, 16, 24):
        bx = t(7, sr)
        b = sum(a * np.sin(2 * np.pi * f * bx) * np.exp(-bx / dd) for f, a, dd in
                ((146.8, 1, 3.0), (2.0 * 146.8, 0.5, 2.0), (2.76 * 146.8, 0.35, 1.2), (5.4 * 146.8, 0.15, 0.6)))
        i = int(s * sr)
        seg = lp(b, 1800, sr) * 0.35
        out[i:i + len(seg)] += seg[:len(out) - i]
    # tremolo guitar: Dm  Bb  Gm  A, one chord per 8 seconds, picked slowly and trembling
    chords = [('D3', 'F3', 'A3', 'D4'), ('A#2', 'D3', 'F3', 'A#3'), ('G2', 'D3', 'G3', 'A#3'), ('A2', 'C#3', 'E3', 'A3')]
    for c, ch in enumerate(chords):
        for k, nname in enumerate(ch):
            s = c * 8 + 1.0 + k * 0.6
            p = pluck(hz(nname), 6.5, sr, bright=0.35, decay=0.9993)
            px = np.arange(len(p)) / sr
            p *= 0.7 + 0.3 * np.sin(2 * np.pi * 7 * px)
            i = int(s * sr)
            out[i:i + len(p)] += p[:len(out) - i] * 0.35
    out = fast_reverb(out, sr, decay=2.2, wet=0.5)
    n = int(d * sr)
    loop = out[:n].copy()
    tail = out[n:]
    loop[:len(tail)] += tail[:n]
    return loop


def pebbles():
    """small stones falling down a shaft, each tick echoing"""
    parts = []
    for k in range(9):
        tt = 0.15 * k + rng.uniform(0, 0.12)
        parts.append((tt, click(rng.uniform(1800, 3800), 0.02, 0.4) * rng.uniform(0.3, 0.8)))
        parts.append((tt, knock(rng.uniform(300, 700), 0.05) * 0.3))
    return fast_reverb(mix(parts), decay=1.4, wet=0.6)


def bone_creak():
    """a slow dry creak of old bones"""
    d = 1.4
    x = t(d)
    rate = np.interp(x, [0, 0.6, 1.4], [18, 45, 25])
    ph = np.cumsum(rate) / SR
    pulses = (np.diff(np.floor(ph), prepend=0) > 0).astype(float)
    creak = bp(pulses, 900, 3200) * 8 * np.sin(np.pi * x / d)
    return fast_reverb(creak + 0.3 * bp(noise(d), 200, 600) * np.sin(np.pi * x / d) * 0.3, decay=0.8, wet=0.35)


def march_muffled():
    """an army marching past, heard through a wall: dull thuds and faint clinks"""
    d = 6.0
    parts = []
    tt = 0.0
    while tt < d - 0.3:
        parts.append((tt, knock(70, 0.25) * 0.8))
        parts.append((tt + 0.02, lp(noise(0.12), 300) * env(int(0.12 * SR), 0.002, 0.03) * 0.6))
        if rng.random() < 0.5:
            parts.append((tt + rng.uniform(0.05, 0.3), bp(noise(0.06), 2500, 5000) * env(int(0.06 * SR), 0.001, 0.015) * 0.12))
        tt += 0.52 + rng.uniform(-0.03, 0.03)
    out = lp(mix(parts), 900)
    x = np.arange(len(out)) / SR
    return out * np.interp(x, [0, 1.5, d - 1.5, d], [0.3, 1, 1, 0.3])


def stomach():
    """a long hungry stomach growl"""
    d = 1.3
    x = t(d)
    f = 70 + 30 * np.sin(2 * np.pi * 1.6 * x) + 15 * np.sin(2 * np.pi * 7 * x)
    g = signal.sawtooth(2 * np.pi * np.cumsum(f) / SR) * (0.5 + 0.5 * np.sin(2 * np.pi * 11 * x))
    return lp(g, 500) * np.sin(np.pi * x / d) ** 0.7


def slowmo_ding():
    """the freeze-frame hit: a low whoosh then a bright ding"""
    x = t(2.2)
    ding = sum(a * np.sin(2 * np.pi * f * x) * np.exp(-x / dd) for f, a, dd in ((1568, 1, 1.0), (3136, 0.4, 0.5), (4700, 0.2, 0.25)))
    return mix([(0, whoosh(0.4, 200, 1500) * 0.8), (0.25, reverb(ding * 0.6, wet=0.3))])


VOICE_DIR = os.path.join(os.path.dirname(os.path.abspath(__file__)), 'voice')


def recording(key, sr=22050):
    """A real recorded line (tools/voice/<key>.mp3 or .wav) instead of the computer voice: decoded to mono,
    the silence before and after trimmed, a little room added. Returns None when there is no recording."""
    src = next((os.path.join(VOICE_DIR, key + e) for e in ('.mp3', '.wav', '.m4a') if os.path.exists(os.path.join(VOICE_DIR, key + e))), None)
    if not src:
        return None
    with tempfile.TemporaryDirectory() as d:
        out = os.path.join(d, 'v.wav')
        subprocess.run(['afconvert', '-f', 'WAVE', '-d', f'LEI16@{sr}', '-c', '1', src, out], check=True)
        with wave.open(out) as w:
            a = np.frombuffer(w.readframes(w.getnframes()), '<i2') / 32768
    level = np.sqrt(np.convolve(a ** 2, np.ones(int(sr * 0.02)) / int(sr * 0.02), 'same'))
    loud = np.where(level > level.max() * 0.15)[0]
    a = a[max(0, loud[0] - int(sr * 0.05)): loud[-1] + int(sr * 0.4)]
    return reverb(a, sr, decay=0.4, wet=0.1), sr


def make_story():
    for key, (voice, pitch, text) in STORY_LINES.items():
        rec = recording(key)
        if rec:
            a, sr = rec
            save(key, a, sr, peak=0.92)
            print('story', key, round(len(a) / sr, 2), 's (recording)')
            continue
        a, sr = tts(text, voice, pitch=pitch)
        if voice == NARRATOR_VOICE:
            a = reverb(a, sr, decay=0.6, wet=0.18)       # a bigger room for the narrator
        save(key, a, sr, peak=0.88)
        print('story', key, round(len(a) / sr, 2), 's')
    for name, fn in (('phone_ping', phone_ping), ('cylinder', cylinder), ('buckle', buckle), ('jaw_harp', jaw_harp),
                     ('story_boom', story_boom), ('pebbles', pebbles), ('bone_creak', bone_creak),
                     ('march_muffled', march_muffled), ('stomach', stomach), ('slowmo_ding', slowmo_ding)):
        save(name, fn())
        print('story', name)
    save('music_story', music_story(), MSR, peak=0.8)
    print('story music_story')


# ---------------------------------------------------------------- studio intro
def intro_arcade(sr=MSR):
    """The TETRA GAMES arcade intro: a coin drops in, the CRT thunks on, each letter of TETRA lands with a
    chip note, the frame sweeps round, G-A-M-E-S blip in, then a power-up jingle and the CRT switching off.
    Times come from assets/ui/intro.json, the same file the IntroScene animates by."""
    import json
    tl = json.load(open(os.path.join(os.path.dirname(__file__), '..', 'assets', 'ui', 'intro.json')))
    n = int(tl['end'] * sr) + sr
    out = np.zeros(n)

    def put(start, a, v=1.0):
        i = int(start * sr)
        a = a[:max(0, n - i)]
        out[i:i + len(a)] += a * v

    def tt(d):
        return np.arange(int(d * sr)) / sr

    def sq(f, d, duty=0.5, decay=None, sweep=None):
        """square / pulse wave, optional pitch sweep (f -> sweep) and exponential decay"""
        x = tt(d)
        fr = f if sweep is None else f * (sweep / f) ** (x / d)
        ph = np.cumsum(np.broadcast_to(fr, x.shape)) / sr
        w = np.where((ph % 1) < duty, 1.0, -1.0)
        e = np.exp(-x / decay) if decay else np.ones_like(x)
        return w * e * np.clip((d - x) / 0.006, 0, 1)

    def tri(f, d, decay=None):
        x = tt(d)
        w = 2 * np.abs(2 * ((f * x) % 1) - 1) - 1
        return w * (np.exp(-x / decay) if decay else 1) * np.clip((d - x) / 0.01, 0, 1)

    def crush(x, bits=5, hold=3):
        """8-bit flavour: fewer levels and a lower sample rate"""
        x = np.repeat(x[::hold], hold)[:len(x)]
        q = 2 ** (bits - 1)
        return np.round(x * q) / q

    def nz(d, decay):
        x = tt(d)
        return crush(rng.uniform(-1, 1, len(x)), 4, 4) * np.exp(-x / decay)

    N = lambda name: hz(name)

    # coin in (the key press): the classic two-note bling
    put(0.0, sq(N('B5'), 0.07, 0.5) * 0.35)
    put(0.07, sq(N('E6'), 0.45, 0.5, decay=0.14) * 0.35)
    # the CRT switching on: a deep thunk, static, a fading whine
    x = tt(0.5)
    put(0.03, np.sin(2 * np.pi * 55 * x) * np.exp(-x / 0.12) * 0.9)
    put(0.03, nz(0.3, 0.08) * 0.25)
    put(0.05, np.sin(2 * np.pi * 7800 * tt(0.6)) * np.exp(-tt(0.6) / 0.25) * 0.04)

    # TETRA: blocks falling (a short downward zip) and landing with a note, rising
    notes = ['C5', 'D5', 'E5', 'G5', 'A5']
    d = tl['letter_dur']
    for s, nn in zip(tl['letters'], notes):
        put(s + 0.04, crush(sq(1800, 0.12, 0.25, sweep=500)) * 0.09)
        land = s + d - 0.04
        put(land, crush(sq(N(nn), 0.16, 0.25, decay=0.09)) * 0.32)
        put(land, crush(sq(N(nn) / 2, 0.1, 0.5, decay=0.05)) * 0.18)
        put(land, nz(0.05, 0.015) * 0.22)

    # the frame tracing round: a fast rising arpeggio sweep
    f0, f1 = tl['frame']
    steps = 16
    for k in range(steps):
        f = 330 * 2 ** (k * 2 / steps * 1.0) * 1.0
        put(f0 + (f1 - f0) * k / steps, crush(sq(f, 0.035, 0.125)) * 0.12)

    # G A M E S: bright little coin blips
    for s, nn in zip(tl['games'], ['C6', 'E6', 'G6', 'B6', 'C7']):
        put(s, crush(sq(N(nn), 0.09, 0.25, decay=0.05)) * 0.25)

    # the power-up jingle on the hit: a drum, a quick run up, then a big held chord
    h = tl['hit']
    x = tt(0.4)
    put(h, np.sin(2 * np.pi * np.cumsum(50 + 120 * np.exp(-x / 0.03)) / sr) * np.exp(-x / 0.18) * 0.9)
    put(h, nz(0.25, 0.06) * 0.35)
    run = ['C5', 'E5', 'G5', 'C6', 'E6', 'G6']
    for k, nn in enumerate(run):
        put(h + k * 0.045, crush(sq(N(nn), 0.06, 0.25)) * 0.16)
    c = h + len(run) * 0.045
    chord_d = 1.35
    x = tt(chord_d)
    vib = 1 + 0.006 * np.sin(2 * np.pi * 6 * x)
    for nn, v in (('C6', 0.16), ('E6', 0.12), ('G6', 0.12)):
        ph = np.cumsum(N(nn) * vib) / sr
        w = np.where((ph % 1) < 0.5, 1.0, -1.0) * np.exp(-x / 0.9) * np.clip((chord_d - x) / 0.05, 0, 1)
        put(c, crush(w) * v)
    put(c, tri(N('C3'), chord_d, decay=0.8) * 0.45)
    put(c, tri(N('C4'), chord_d, decay=0.6) * 0.2)
    # a sparkle twinkle or two
    for k, nn in enumerate(['G7', 'C8', 'E7', 'G7']):
        put(c + 0.25 + k * 0.22, sq(N(nn), 0.05, 0.5, decay=0.02) * 0.06)

    # the CRT switching off: a falling bwoop and a click
    o = tl['power_off']
    put(o, crush(sq(900, 0.42, 0.5, decay=0.25, sweep=60)) * 0.22)
    put(o + 0.45, nz(0.04, 0.01) * 0.3)

    out = reverb(out, sr, decay=0.25, wet=0.12)[:n]
    return out[:int(tl['end'] * sr)]

# ---------------------------------------------------------------- go
if __name__ == '__main__':
    save('intro_arcade', intro_arcade(), MSR, peak=0.85)
    print('intro intro_arcade')
    if sys.argv[2:] == ['intro']:      # only the studio intro
        sys.exit()
    make_story()
    if sys.argv[2:] == ['story']:      # only the opening story's sound
        sys.exit()
    sfx = {
        'gunshot': gunshot, 'reload': reload, 'empty': empty, 'ricochet': ricochet, 'bone_hit': bone_hit,
        'arrow_shot': arrow_shot, 'arrow_hit': arrow_hit, 'sword_swing': lambda: whoosh(0.3, 300, 2200),
        'spear_thrust': lambda: whoosh(0.22, 600, 3200), 'skel_rattle': skel_hiss, 'skel_death': skel_death,
        'hurt': hurt, 'neigh': neigh, 'snort': snort, 'gallop': gallop_loop, 'trot': walk_loop,
        'footstep': footstep, 'jump': jump, 'land': land, 'whistle': whistle,
        'pickup': coin, 'deliver': bell, 'door': door, 'fanfare': fanfare, 'ambush': sting, 'ko': ko,
        'ui_move': lambda: ui_tick(2600, 0.5), 'ui_back': lambda: ui_tick(1500, 0.6), 'ui_select': ui_select,
        'ui_open': ui_open, 'toast': lambda: chime([1046.5, 1568], dur=0.7, gap=0.06),
    }
    for name, fn in sfx.items():
        save(name, fn())
        print('sfx', name)
    for name, fn in (('music_title', music_title), ('music_street', music_street), ('music_cave', music_cave)):
        save(name, fn(), MSR, peak=0.8)
        print('music', name)
    m = voices()
    print('voices', m)
