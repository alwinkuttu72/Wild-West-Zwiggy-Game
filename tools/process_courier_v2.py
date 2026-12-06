"""Courier v2: the stocky, arm-free courier + a separate gun arm (Mini Militia-style aiming).

Sources (Assets 01, all on a flat magenta background):
  Arm-Free Cowboy Pixel Sprite Sheet.png          walk (row 1, 8) + run (row 2, 8)
  Cowboy Adventurer Jump Animation Spritesheet.png jump (6)
  Pixel Cowboy Hurt and Fall Sequence.png          hurt (3) + death (6)
  Pixel Cowboy Courier in Profile.png              rider pose (1)
  Pixel Cowboy Revolver Sprite Sheet.png           arm: aim (1) / reload (6) / shoot (3) / bullet (1)

Every sheet was drawn at a different size, so each gets its own scale, chosen so the courier is the
same size everywhere (76 px tall standing, like the old courier). The idle is built here from walk
frame 3 (ChatGPT's idle sheets came out too tall): a 1 px breathing loop of the upper body.

Outputs (assets/characters):
  courier2.png/json   body frames in one uniform cell; feet on `feetRow`, body centre on `anchorX`;
                      `shoulder` = where the gun arm's pivot goes, per frame (null = no gun arm)
  courier_arm.png/json arm frames in one cell; `pivot` = shoulder point, `muzzle` = barrel tip
  courier_rider2.png  rider without the gun arm (+ shoulder point in courier2.json)
  bullet.png          bullet tracer

Run from the game folder:
  python3 tools/process_courier_v2.py "../Assets 01" assets/characters
"""
import sys, os, json
import numpy as np
from PIL import Image
from scipy import ndimage as nd

SRC, OUT = sys.argv[1], sys.argv[2]

TARGET_H = 76                      # standing height in game px (same as the old courier)
WALK_H = 345                       # standing height in the arm-free sheet
S_WALK = TARGET_H / WALK_H
WALK_HAT = 127                     # hat width in the arm-free sheet: the size reference for other sheets
S_JUMP = S_WALK * WALK_HAT / 180   # jump sheet hat ~180 px
S_HURT = S_WALK                    # drawn on the same canvas size as the walk sheet
S_RIDER = S_WALK * WALK_HAT / 442
S_ARM = S_WALK * 0.6               # the arm sheet is drawn ~1.65x the body's scale

CELL_W, CELL_H = 128, 100
ANCHOR_X, FEET_ROW = 64, 92        # body centre column, feet row inside the cell
COLOURS = 40


# ---------- helpers ----------
def load(name):
    a = np.asarray(Image.open(os.path.join(SRC, name)).convert("RGB")).astype(int)
    r, g, b = a[..., 0], a[..., 1], a[..., 2]
    # magenta background and the pink fringe around the art (min(r,b) far above g)
    bg = (np.minimum(r, b) - g > 60) & (b > 100)
    rgba = np.dstack([a, np.where(bg, 0, 255)]).astype(float)
    return rgba


def components(rgba, dilate=4, min_area=1500):
    fg = rgba[..., 3] > 0
    fg = nd.binary_opening(fg, iterations=1)
    lab, _ = nd.label(nd.binary_dilation(fg, iterations=dilate))
    objs = [s for s in nd.find_objects(lab) if (s[0].stop - s[0].start) * (s[1].stop - s[1].start) > min_area]
    return objs


def rows(objs, gap=120):
    """group frames into rows (by vertical position), each sorted left to right"""
    objs = sorted(objs, key=lambda s: s[0].start)
    out = []
    for s in objs:
        mid = (s[0].start + s[0].stop) / 2
        for row in out:
            rmid = np.mean([(o[0].start + o[0].stop) / 2 for o in row])
            if abs(mid - rmid) < gap:
                row.append(s); break
        else:
            out.append([s])
    out.sort(key=lambda row: min(o[0].start for o in row))
    return [merge_x(sorted(r, key=lambda s: s[1].start)) for r in out]


def merge_x(row):
    """pieces of one frame that overlap horizontally (e.g. a hat flying above the body) become one"""
    merged = []
    for s in row:
        if merged and s[1].start < merged[-1][1].stop - 10:
            m = merged[-1]
            merged[-1] = (slice(min(m[0].start, s[0].start), max(m[0].stop, s[0].stop)),
                          slice(min(m[1].start, s[1].start), max(m[1].stop, s[1].stop)))
        else:
            merged.append(s)
    return merged


def crop(rgba, s, pad=2):
    y0, y1 = max(0, s[0].start - pad), min(rgba.shape[0], s[0].stop + pad)
    x0, x1 = max(0, s[1].start - pad), min(rgba.shape[1], s[1].stop + pad)
    c = rgba[y0:y1, x0:x1].copy()
    m = c[..., 3] > 0
    ys, xs = np.nonzero(m)
    return c[ys.min():ys.max() + 1, xs.min():xs.max() + 1]


def shrink(arr, scale):
    """premultiplied BOX downscale, hard alpha"""
    h, w = arr.shape[:2]
    W, H = max(1, round(w * scale)), max(1, round(h * scale))
    a = arr.copy(); al = a[..., 3:4] / 255; a[..., :3] *= al
    img = Image.fromarray(np.clip(a, 0, 255).astype(np.uint8), "RGBA").resize((W, H), Image.BOX)
    s = np.asarray(img).astype(float)
    al = s[..., 3:4] / 255
    rgb = np.where(al > 0, s[..., :3] / np.maximum(al, 1e-6), 0)
    out = np.concatenate([rgb, s[..., 3:4]], -1)
    solid = out[..., 3] >= 110
    out[..., 3] = np.where(solid, 255, 0); out[~solid] = 0
    return out


def hat_centre(f):
    """x of the hat's middle (a few rows below the crown) and the top row"""
    m = f[..., 3] > 0
    ys = np.nonzero(m.any(1))[0]; top = ys[0]
    r = min(top + max(2, int(0.06 * m.shape[0])), m.shape[0] - 1)
    xs = np.nonzero(m[r])[0]
    return (xs.min() + xs.max()) / 2, top


def toe(f):
    m = f[..., 3] > 0
    ys = np.nonzero(m.any(1))[0]; bot = ys[-1]
    band = m[max(0, bot - max(3, int(0.15 * (bot - ys[0])))):bot + 1]
    return np.nonzero(band.any(0))[0].max()


def place(f, ax, ay_feet=None, ay_top=None):
    """put frame f into a cell so its point (ax, feet bottom) lands on (ANCHOR_X, FEET_ROW),
    or its top row lands on ay_top"""
    cell = np.zeros((CELL_H, CELL_W, 4))
    m = f[..., 3] > 0
    ys = np.nonzero(m.any(1))[0]
    dx = int(round(ANCHOR_X - ax))
    dy = (FEET_ROW - ys[-1]) if ay_top is None else (ay_top - ys[0])
    h, w = f.shape[:2]
    for y in range(h):
        cy = y + dy
        if not (0 <= cy < CELL_H): continue
        x0, x1 = max(0, dx), min(CELL_W, dx + w)
        if x1 <= x0: continue
        src = f[y, x0 - dx:x1 - dx]
        mm = src[..., 3] > 0
        cell[cy, x0:x1][mm] = src[mm]
    return cell


def quantize(frames, colours=COLOURS):
    """one shared palette for a whole set of frames, so colours never flicker between frames"""
    allpix = np.concatenate([f[f[..., 3] > 0][:, :3] for f in frames]).astype(np.uint8)
    pal_img = Image.fromarray(allpix.reshape(1, -1, 3)).quantize(colours, method=Image.MEDIANCUT, dither=Image.Dither.NONE)
    out = []
    for f in frames:
        g = f.copy(); m = g[..., 3] > 0
        if m.any():
            px = Image.fromarray(g[m][:, :3].astype(np.uint8).reshape(1, -1, 3))
            q = px.quantize(palette=pal_img, dither=Image.Dither.NONE).convert("RGB")
            g[m, :3] = np.asarray(q).reshape(-1, 3)
        out.append(g)
    return out


def sheet(frames, cw, ch, cols=8):
    rows_n = (len(frames) + cols - 1) // cols
    img = np.zeros((ch * rows_n, cw * cols, 4))
    for i, f in enumerate(frames):
        r, c = divmod(i, cols)
        img[r * ch:(r + 1) * ch, c * cw:(c + 1) * cw] = f
    return Image.fromarray(img.astype(np.uint8), "RGBA")


# ---------- body ----------
def body_frames():
    frames, anims, upright = [], {}, []

    def add(name, cells, fps, repeat, gun=True):
        start = len(frames)
        frames.extend(cells)
        anims[name] = {"frames": list(range(start, start + len(cells))), "frameRate": fps, "repeat": repeat}
        upright.extend([gun] * len(cells))

    # walk + run (arm-free sheet), anchored by the hat centre, feet on the floor row
    walk_src = load("Arm-Free Cowboy Pixel Sprite Sheet.png")
    rw = rows(components(walk_src))
    assert [len(r) for r in rw] == [8, 8], [len(r) for r in rw]
    walk_cells = row_cells(walk_src, rw[0], S_WALK)
    run_cells = row_cells(walk_src, rw[1], S_WALK)

    # idle: walk frame 3 (upright, feet together), upper body breathes 1 px
    base = walk_cells[2]
    belt = idle_split_row(base)
    idle_cells = []
    for d in (0, 0, 1, 1, 1, 0):
        c = base.copy()
        if d:
            up = base[:belt].copy()
            c[:belt] = 0
            c[d:belt + d][up[..., 3] > 0] = up[up[..., 3] > 0]
        idle_cells.append(c)

    add("idle", idle_cells, 6, -1)
    add("walk", walk_cells, 11, -1)
    add("run", run_cells, 14, -1)

    # jump: crouch + land on the floor; airborne frames keep the head where it is when standing
    jsrc = load("Cowboy Adventurer Jump Animation Spritesheet.png")
    jr = rows(components(jsrc), gap=400)
    js = sorted([s for r in jr for s in r], key=lambda s: s[1].start)
    assert len(js) == 6, len(js)
    jf = [shrink(crop(jsrc, s), S_JUMP) for s in js]
    stand_top = FEET_ROW - TARGET_H + 1
    jump_cells = []
    for i, f in enumerate(jf):
        hx = hat_centre(f)[0]
        jump_cells.append(place(f, hx) if i in (0, 5) else place(f, hx, ay_top=stand_top))
    add("jump", jump_cells, 10, 0)

    # hurt (hat anchored) + death (front toe anchored, so the feet stay put while he falls back)
    hsrc = load("Pixel Cowboy Hurt and Fall Sequence.png")
    hr = rows(components(hsrc, dilate=9), gap=150)
    assert [len(r) for r in hr] == [3, 6], [len(r) for r in hr]
    hurt = [shrink(crop(hsrc, s), S_HURT) for s in hr[0]]
    death = [shrink(crop(hsrc, s), S_HURT) for s in hr[1]]
    add("hurt", [place(f, hat_centre(f)[0]) for f in hurt], 12, 0, gun=False)
    d1 = toe(death[0]) - hat_centre(death[0])[0]
    add("death", [place(f, toe(f) - d1) for f in death], 9, 0, gun=False)

    frames = quantize(frames)
    return frames, anims, upright, walk_cells[2]


def row_cells(src, objs, scale):
    """frames of one sheet row keep their vertical positions from the sheet (the head stays level
    while the feet lift in airborne run frames); the row's lowest feet land on FEET_ROW"""
    tops, bots = [], []
    for o in objs:
        m = src[o][..., 3] > 0
        ys = np.nonzero(m.any(1))[0]
        tops.append(o[0].start + ys[0]); bots.append(o[0].start + ys[-1])
    row_bottom = max(bots)
    cells = []
    for o, t in zip(objs, tops):
        f = shrink(crop(src, o), scale)
        top = FEET_ROW + 1 - round((row_bottom - t + 1) * scale)
        cells.append(place(f, hat_centre(f)[0], ay_top=top))
    return cells


def idle_split_row(cell):
    """row just below the belt: the darkest wide row in the middle of the body"""
    m = cell[..., 3] > 0
    ys = np.nonzero(m.any(1))[0]; top, bot = ys[0], ys[-1]
    h = bot - top
    return top + int(h * 0.56)


# ---------- shoulder points (where the gun arm attaches) ----------
def find_shoulders(frames, upright, ref_cell, ref_pt):
    """template-match the round shoulder pad from the reference frame in every body frame"""
    rx, ry = ref_pt
    R = 5
    tpl = ref_cell[ry - R:ry + R + 1, rx - R:rx + R + 1].astype(float)
    tm = tpl[..., 3] > 0
    pts = []
    for f, gun in zip(frames, upright):
        if not gun:
            pts.append(None); continue
        m = f[..., 3] > 0
        best, bp = 1e18, (rx, ry)
        # search near the hat-relative guess
        hx, top = hat_centre(f)
        gx, gy = int(round(hx + (rx - hat_centre(ref_cell)[0]))), int(top + (ry - hat_centre(ref_cell)[1]))
        for y in range(gy - 7, gy + 8):
            for x in range(gx - 7, gx + 8):
                win = f[y - R:y + R + 1, x - R:x + R + 1]
                if win.shape[:2] != tpl.shape[:2]: continue
                wm = win[..., 3] > 0
                d = np.abs(win[..., :3] - tpl[..., :3]).sum(-1)
                cost = (d * (tm & wm)).sum() + 400 * (tm ^ wm).sum()
                if cost < best: best, bp = cost, (x, y)
        pts.append([int(bp[0]), int(bp[1])])
    return pts


# ---------- gun arm ----------
ARM_W, ARM_H = 96, 48
ARM_PIVOT = (10, 24)


def arm_frames():
    src = load("Pixel Cowboy Revolver Sprite Sheet.png")
    rr = rows(components(src, dilate=6, min_area=300), gap=90)
    counts = [len(r) for r in rr]
    assert counts == [1, 6, 3, 1], counts
    aim, reload, shoot, bullet = rr
    out, meta = [], {}
    for name, group in (("aim", aim), ("reload", reload), ("shoot", shoot)):
        start = len(out)
        for s in group:
            f = shrink(crop(src, s), S_ARM)
            m = f[..., 3] > 0
            # pivot = centre of the shoulder ball: opaque pixels in the leftmost 8 columns
            cols = np.nonzero(m.any(0))[0]
            band = m[:, cols[0]:cols[0] + 8]
            ys, xs = np.nonzero(band)
            px, py = cols[0] + 4, int(round(ys.mean()))
            cell = np.zeros((ARM_H, ARM_W, 4))
            dx, dy = ARM_PIVOT[0] - px, ARM_PIVOT[1] - py
            h, w = f.shape[:2]
            for y in range(h):
                cy = y + dy
                if 0 <= cy < ARM_H:
                    x0, x1 = max(0, dx), min(ARM_W, dx + w)
                    seg = f[y, x0 - dx:x1 - dx]; mm = seg[..., 3] > 0
                    cell[cy, x0:x1][mm] = seg[mm]
            out.append(cell)
        meta[name] = list(range(start, len(out)))
    out = quantize(out, 32)
    # muzzle = barrel tip of the aim frame (rightmost gun pixels)
    m = out[meta["aim"][0]][..., 3] > 0
    xs = np.nonzero(m.any(0))[0]; tip = xs.max()
    ys = np.nonzero(m[:, tip - 2:tip + 1].any(1))[0]
    muzzle = [int(tip), int(round(ys.mean()))]
    b = shrink(crop(src, bullet[0]), S_ARM * 1.2)
    bimg = Image.fromarray(b.astype(np.uint8), "RGBA")
    return out, meta, muzzle, bimg


def rider_frame():
    src = load("Pixel Cowboy Courier in Profile.png")
    objs = components(src, dilate=6)
    s = max(objs, key=lambda s: (s[0].stop - s[0].start) * (s[1].stop - s[1].start))
    f = shrink(crop(src, s), S_RIDER)
    f = quantize([f])[0]
    return Image.fromarray(f.astype(np.uint8), "RGBA")


if __name__ == "__main__":
    os.makedirs(OUT, exist_ok=True)
    frames, anims, upright, ref = body_frames()
    # shoulder pad of walk frame 3: measured once (see README), matched in every other frame
    ref_pt = tuple(json.loads(sys.argv[3])) if len(sys.argv) > 3 else None
    shoulders = find_shoulders(frames, upright, frames[anims["walk"]["frames"][2]], ref_pt) if ref_pt else None
    sheet(frames, CELL_W, CELL_H).save(os.path.join(OUT, "courier2.png"))

    arm, arm_anims, muzzle, bullet = arm_frames()
    sheet(arm, ARM_W, ARM_H, cols=10).save(os.path.join(OUT, "courier_arm.png"))
    bullet.save(os.path.join(OUT, "bullet.png"))
    rider_frame().save(os.path.join(OUT, "courier_rider2.png"))

    json.dump({"image": "courier2.png", "frameWidth": CELL_W, "frameHeight": CELL_H,
               "anchorX": ANCHOR_X, "feetRow": FEET_ROW, "animations": anims, "shoulder": shoulders},
              open(os.path.join(OUT, "courier2.json"), "w"), indent=1)
    json.dump({"image": "courier_arm.png", "frameWidth": ARM_W, "frameHeight": ARM_H,
               "pivot": list(ARM_PIVOT), "muzzle": muzzle, "animations": arm_anims},
              open(os.path.join(OUT, "courier_arm.json"), "w"), indent=1)
    print("body frames", len(frames), {k: len(v["frames"]) for k, v in anims.items()})
    print("arm frames", len(arm), arm_anims, "muzzle", muzzle)
