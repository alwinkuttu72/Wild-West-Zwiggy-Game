"""Cut the 12 supply items out of the two Western Supply sprite sheets and make them game-ready:
box-downscale to world scale (heights in px, courier = 38 px), clean alpha, and snap each item
to its own <=16-colour palette so it matches the buildings' 16-colour look.

Run: python3 tools/process_supplies.py "<Assets 01 folder>" assets/props
"""
import sys, os
import numpy as np
from PIL import Image

SRC, OUT = sys.argv[1], sys.argv[2]
# optional 3rd argument: resolution scale (2 = the 1280x720 HD build); heights below are at 1x
SCALE = int(sys.argv[3]) if len(sys.argv) > 3 else 1
os.makedirs(OUT, exist_ok=True)

SHEETS = {
    "Pixel Art Western Supply Sprite Sheet 1.png": [
        # name,           x0,   x1,   target height (px in game)
        ("box",            73,  290, 14),
        ("crate",         361,  578, 16),
        ("parcel",        641,  864, 13),   # wax-seal parcel: the delivery package
        ("sack",          911, 1142, 15),
        ("barrel",       1195, 1414, 18),
        ("chest",        1465, 1715, 13),
    ],
    "Pixel Art Western Supply Sprite Sheet 2.png": [
        ("tool_chest",     66,  306, 13),
        ("medkit",        362,  583, 12),
        ("produce_crate", 639,  862, 14),
        ("ammo_box",      913, 1142, 12),
        ("gem_case",     1193, 1418, 13),
        ("gift",         1471, 1715, 12),
    ],
}
MAX_COLOURS = 16


def downscale(im, h):
    """premultiplied box downscale, so the transparent edge doesn't darken or bleed"""
    w = max(1, round(im.width * h / im.height))
    a = np.asarray(im).astype(np.float64)
    a[..., :3] *= a[..., 3:4] / 255
    small = np.asarray(Image.fromarray(a.astype(np.uint8)).resize((w, h), Image.BOX)).astype(np.float64)
    al = small[..., 3:4]
    rgb = np.where(al > 0, small[..., :3] * 255 / np.maximum(al, 1), 0)
    out = np.dstack([np.clip(rgb, 0, 255), np.where(al >= 110, 255, 0)]).astype(np.uint8)
    out[out[..., 3] == 0] = 0
    return Image.fromarray(out)


def limit_palette(im, n):
    a = np.asarray(im).copy()
    solid = a[..., 3] == 255
    pix = a[solid][:, :3]
    strip = Image.fromarray(pix.reshape(1, -1, 3))
    q = strip.quantize(colors=n, method=Image.MEDIANCUT, dither=Image.Dither.NONE).convert("RGB")
    a[solid, :3] = np.asarray(q).reshape(-1, 3)
    return Image.fromarray(a)


for sheet, items in SHEETS.items():
    src = Image.open(os.path.join(SRC, sheet)).convert("RGBA")
    for name, x0, x1, h in items:
        item = src.crop((x0, 0, x1, src.height))
        item = item.crop(item.getbbox())
        out = limit_palette(downscale(item, h * SCALE), MAX_COLOURS * (2 if SCALE > 1 else 1))
        out = out.crop(out.getbbox())
        out.save(os.path.join(OUT, name + ".png"))
        print(f"{name}: {out.width}x{out.height}")
