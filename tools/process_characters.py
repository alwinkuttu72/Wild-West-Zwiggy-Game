"""Slice the AI animation sheet, normalize every frame to the master pixel sprites
(same scale, same 16-colour palette, feet-aligned) and pack Phaser sprite sheets."""
import sys, os, json
import numpy as np, scipy.ndimage as nd
from PIL import Image

SHEET, ASSETS, OUT = sys.argv[1], sys.argv[2], sys.argv[3]
# optional 4th argument: resolution scale. 2 = the 1280x720 HD build (courier 76 px, horse 82 px)
SCALE = int(sys.argv[4]) if len(sys.argv) > 4 else 1
os.makedirs(OUT, exist_ok=True)

COURIER_H, HORSE_H = 38 * SCALE, 41 * SCALE   # target in-game heights (px)
METAL = [(178,178,184), (118,118,126), (62,62,70)]   # revolver greys not in the master palette

# frame boxes (x0,y0,x1,y1) in the sheet, in play order
C = {
 "idle":   [(171,86,230,201),(286,86,346,201),(397,84,462,201),(517,86,578,201)],
 "walk":   [(163,226,218,335),(248,226,305,335),(333,226,387,335),(414,226,478,334),
            (504,226,557,335),(590,226,642,335),(673,226,728,335),(759,226,812,335)],
 "run":    [(162,361,224,465),(259,361,321,465),(355,360,418,461),(449,361,516,465),
            (547,361,614,464),(647,361,713,459)],
 "jump":   [(182,504,240,588),(293,490,358,571),(416,510,476,588)],
 "reload": [(185,744,239,854),(287,744,348,853),(390,744,454,854),(495,744,549,853)],
}
H = {
 "idle":   [(1048,100,1160,195),(1184,99,1296,195),(1319,98,1430,194),(1454,107,1569,195)],
 "walk":   [(1048,256,1147,339),(1167,254,1266,339),(1287,255,1387,339),(1405,260,1507,340),
            (1523,256,1625,339),(1642,257,1747,338)],
 "gallop": [(1044,397,1150,478),(1166,399,1272,476),(1289,399,1395,478),(1410,399,1516,474),
            (1531,398,1638,477),(1654,400,1760,479)],
 "jump":   [(1055,547,1169,626),(1210,532,1327,612),(1367,547,1483,629)],
}
GUN_ARM = (630,646,696,671)
# per-animation size correction: the AI drew some rows smaller. Measured from fixed
# features (courier face area, horse saddle size) relative to the idle row.
ADJ = {"courier": {"jump": 1.08, "walk": 1.07, "run": 1.05, "reload": 1.04}, "horse": {"walk": 1.17, "gallop": 1.20, "jump": 1.07}}
FPS = {"idle":5, "walk":10, "run":12, "jump":8, "reload":8, "gallop":12}

def solid(im):
    a = np.array(im); a[...,3] = np.where(a[...,3] >= 128, 255, 0); a[a[...,3]==0] = 0
    return Image.fromarray(a)

def keep_main(im, min_area=40):
    """drop stray fragments (frame-border slivers) not part of the sprite"""
    a = np.array(im); lab, n = nd.label(a[...,3] > 0, structure=np.ones((3,3)))
    if n:
        sizes = nd.sum(np.ones_like(lab), lab, range(1, n+1))
        for i, s in enumerate(sizes, 1):
            if s < min_area: a[lab == i] = 0
    return Image.fromarray(a)

def downscale(im, s):
    a = np.array(im).astype(float); al = a[...,3:4]/255
    pm = np.concatenate([a[...,:3]*al, a[...,3:4]], -1).astype(np.uint8)
    w, h = max(1, round(im.width*s)), max(1, round(im.height*s))
    sm = np.array(Image.fromarray(pm, "RGBA").resize((w, h), Image.BOX)).astype(float)
    al = sm[...,3:4]/255
    rgb = np.where(al > 0, sm[...,:3]/np.maximum(al, 1e-6), 0).clip(0, 255)
    return np.concatenate([rgb, sm[...,3:4]], -1)

def snap(arr, pal):
    pal = np.array(pal, float); w = np.array([3, 4, 2])
    rgb = arr[...,:3]; d = (((rgb[:,:,None,:] - pal[None,None])**2) * w).sum(-1)
    out = np.zeros(arr.shape[:2] + (4,), np.uint8)
    out[...,:3] = pal[d.argmin(-1)]; out[...,3] = np.where(arr[...,3] >= 128, 255, 0)
    out[out[...,3]==0] = 0
    im = Image.fromarray(out, "RGBA"); return im.crop(im.getbbox())

def palette(path):
    im = Image.open(path).convert("RGBA"); a = np.array(im).reshape(-1, 4)
    return [tuple(int(v) for v in c) for c in {tuple(p[:3]) for p in a if p[3] == 255}]

GUN_ANIMS = {"reload"}

def outline(im, pal):
    """give AI-sheet frames the same 1px dark outline as the hand-snapped master sprites"""
    dark = min(pal, key=sum); a = np.array(im); op = a[...,3] > 0
    pad = np.pad(op, 1); inner = pad[:-2,1:-1] & pad[2:,1:-1] & pad[1:-1,:-2] & pad[1:-1,2:]
    edge = op & ~inner; a[edge] = list(dark) + [255]
    return Image.fromarray(a)

def anchor_x(im, band):
    """horizontal anchor = centre of mass of a body band (ignores swinging legs / scarf)"""
    a = np.array(im)[...,3] > 0; h = a.shape[0]
    rows = a[int(h*band[0]):int(h*band[1])]; ys, xs = np.nonzero(rows)
    return float(xs.mean()) if len(xs) else im.width/2

sheet = keep_main(solid(Image.open(SHEET).convert("RGBA")), 1)
cpal = palette(os.path.join(ASSETS, "Pixel Wild West Courier Sprite 1-pixel-snapper.png")) + METAL
hpal = palette(os.path.join(ASSETS, "Retro Pixel Horse with Saddle and Satchel 1-pixel-snapper.png"))

def process(groups, ref_box, target_h, pal, band, extra=None, who=''):
    rx0, ry0, rx1, ry1 = ref_box
    ref = keep_main(sheet.crop((rx0-4, ry0-4, rx1+4, ry1+4)))
    s = target_h / ref.crop(ref.getbbox()).height      # one scale for the whole character
    frames = []
    for anim, boxes in groups.items():
        for i, (x0, y0, x1, y1) in enumerate(boxes):
            f = keep_main(sheet.crop((x0-2, y0-2, x1+2, y1+2)))
            p_ = pal if anim in GUN_ANIMS else [c for c in pal if c not in METAL]
            f = outline(snap(downscale(f.crop(f.getbbox()), s*ADJ.get(who,{}).get(anim,1.0)), p_), pal)
            frames.append((anim, i, f, anchor_x(f, band)))
    for anim, im in (extra or {}).items():
        frames.append((anim, 0, im, anchor_x(im, band)))
    # uniform cell: everything bottom-aligned, body anchor at cell centre
    left = max(ax for *_, ax in frames); right = max(f.width - ax for _, _, f, ax in frames)
    cw = int(np.ceil(max(left, right))) * 2 + 2; ch = max(f.height for _, _, f, _ in frames) + 1
    return s, frames, cw, ch

def pack(name, frames, cw, ch, cols=8):
    rows = -(-len(frames)//cols); sheet_im = Image.new("RGBA", (cw*cols, ch*rows), (0,0,0,0))
    anims = {}
    for k, (anim, i, f, ax) in enumerate(frames):
        cx, cy = (k % cols)*cw, (k // cols)*ch
        sheet_im.alpha_composite(f, (cx + round(cw/2 - ax), cy + ch - f.height))
        anims.setdefault(anim, []).append(k)
    sheet_im.save(os.path.join(OUT, f"{name}.png"))
    meta = {"image": f"{name}.png", "frameWidth": cw, "frameHeight": ch, "origin": [0.5, 1.0],
            "animations": {a: {"frames": ix, "frameRate": FPS.get(a, 1),
                               "repeat": 0 if a in ("jump", "reload", "shoot") else -1}
                           for a, ix in anims.items()}}
    json.dump(meta, open(os.path.join(OUT, f"{name}.json"), "w"), indent=1)
    return meta

# extra single poses from the clean pixel files, at the master scale (master 64px -> 38px)
def from_file(fn, pal, s, strip_light=False):
    im = Image.open(os.path.join(ASSETS, fn)).convert("RGBA")
    if strip_light:
        a = np.array(im); h, w = a.shape[:2]
        light = (a[...,:3].min(-1) > 180) & (np.ptp(a[...,:3], -1) < 20)
        lab, _ = nd.label(light)
        edge = set(lab[0]) | set(lab[-1]) | set(lab[:,0]) | set(lab[:,-1]); edge.discard(0)
        a[np.isin(lab, list(edge))] = 0; im = Image.fromarray(a)
    im = im.crop(im.getbbox())
    if SCALE > 1:
        # these masters are small (64 px); scaling them up unevenly would make lumpy pixels,
        # so build at 1x and double every pixel cleanly. Replace when HD rider/shoot art exists.
        base = snap(downscale(im, s / SCALE), pal)
        return base.resize((base.width * SCALE, base.height * SCALE), Image.NEAREST)
    return snap(downscale(im, s), pal)

MS = COURIER_H / 64
shoot = from_file("Pixel Cowboy Courier with Missing Arm-pixel-snapper.png", cpal, MS, True)
rider = from_file("Pixel Cowboy Rider Sprite-pixel-snapper.png", cpal, MS, True)

cs, cframes, ccw, cch = process(C, C["idle"][0], COURIER_H, cpal, (0.25, 0.6), {"shoot": shoot}, who="courier")
hs, hframes, hcw, hch = process(H, H["idle"][0], HORSE_H, hpal, (0.2, 0.55), who="horse")
cm = pack("courier", cframes, ccw, cch); hm = pack("horse", hframes, hcw, hch)
rider.save(os.path.join(OUT, "courier_rider.png"))

arm = keep_main(sheet.crop((GUN_ARM[0]-4, GUN_ARM[1]-4, GUN_ARM[2]+4, GUN_ARM[3]+4)))
arm = snap(downscale(arm.crop(arm.getbbox()), cs), cpal); arm.save(os.path.join(OUT, "courier_gun_arm.png"))
print(f"courier scale {cs:.3f} cell {ccw}x{cch}  horse scale {hs:.3f} cell {hcw}x{hch}")
print("rider", rider.size, "gun arm", arm.size, "shoot", shoot.size)
for n, m in (("courier", cm), ("horse", hm)):
    print(n, {a: len(v["frames"]) for a, v in m["animations"].items()})
