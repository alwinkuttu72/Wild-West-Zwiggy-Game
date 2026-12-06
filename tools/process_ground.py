"""Rebuild the ground strip at the same pixel scale as the Part 1 buildings.

The first ground_forest.png was the pixel-snapped strip used 1:1, while the buildings
were box-downscaled ~0.6x (see process_buildings.py). That made the ground's leaves,
rocks and dirt ~1.7x chunkier than everything standing on it. This script downscales
the high-res original straight to the building scale and snaps it to the strip's own
16-colour palette, so the ground reads as the same art as the houses.

Run: python3 tools/process_ground.py "<Assets 01 folder>" "<Assets 02 folder>" assets/env
"""
import sys, os
from PIL import Image

SRC_HI, SRC_PX, OUT = sys.argv[1], sys.argv[2], sys.argv[3]
HI = "Seamless Pixel Forest Ground Platform.png"
PX = "Seamless Pixel Forest Ground Platform-pixel-snapper.png"
# relative to the pixel-snapped strip (482 px wide) -> matches the buildings.
# Optional 4th argument: resolution scale (2 = the 1280x720 HD build).
SCALE = 0.6 * (int(sys.argv[4]) if len(sys.argv) > 4 else 1)


def opaque_bbox(im):
    """bbox of everything that is not the near-white background"""
    px = im.load(); w, h = im.size
    xs, ys = [], []
    for y in range(0, h):
        for x in range(0, w, 2):
            r, g, b, a = px[x, y]
            if a > 128 and not (min(r, g, b) > 225 and max(r, g, b) - min(r, g, b) < 20):
                xs.append(x); ys.append(y)
    return min(xs), min(ys), max(xs) + 1, max(ys) + 1


def palette(im):
    return list({p[:3] for p in im.getdata() if p[3] >= 128})


def snap(im, pal):
    px = im.load(); cache = {}
    for y in range(im.height):
        for x in range(im.width):
            r, g, b, a = px[x, y]
            if a < 128 or (min(r, g, b) > 225 and max(r, g, b) - min(r, g, b) < 20):
                px[x, y] = (0, 0, 0, 0); continue
            k = (r, g, b)
            if k not in cache:
                cache[k] = min(pal, key=lambda c: (c[0]-r)**2*3 + (c[1]-g)**2*4 + (c[2]-b)**2*2)
            px[x, y] = cache[k] + (255,)
    return im


px_strip = Image.open(os.path.join(SRC_PX, PX)).convert("RGBA")
pal = palette(snap(px_strip.copy(), palette(px_strip)))

hi = Image.open(os.path.join(SRC_HI, HI)).convert("RGBA")
hi = hi.crop(opaque_bbox(hi))
w = round(px_strip.width * SCALE)
h = round(hi.height * w / hi.width)
small = hi.resize((w, h), Image.BOX)
out = snap(small, pal)
out = out.crop(out.getbbox())
out.save(os.path.join(OUT, "ground_forest_v2.png"))
print(f"ground_forest_v2: {out.width}x{out.height}, {len(pal)} colours")
