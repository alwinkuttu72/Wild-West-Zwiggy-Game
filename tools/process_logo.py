"""The title logo: 'Wild West Zwiggy Pixel Emblem.png' (magenta background) -> assets/ui/logo.png

  - magenta keyed out, pink fringe on the edges pulled back to the neighbouring colour
  - cropped to the emblem and scaled to WIDTH px (the size it is drawn at on the 1280x720 title screen)

Run from the game folder:  python3 tools/process_logo.py "../Wild West Zwiggy Pixel Emblem.png" assets/ui
"""
import sys, os
import numpy as np
from PIL import Image
from scipy import ndimage as nd

SRC, OUT = sys.argv[1], sys.argv[2]
WIDTH = 520   # drawn at 1:1 on the title screen

a = np.asarray(Image.open(SRC).convert('RGB')).astype(int)
r, g, b = a[..., 0], a[..., 1], a[..., 2]
bg = (np.minimum(r, b) - g > 60) & (b > 100)
# every magenta patch is background (also the ones inside the rope loops); specks under 40 px are noise
lab, n = nd.label(bg)
sizes = nd.sum(bg, lab, range(1, n + 1))
bg = np.isin(lab, 1 + np.flatnonzero(sizes >= 40))
# grow the background 2 px to eat the pink anti-aliased rim
solid = ~bg
solid = nd.binary_erosion(solid, iterations=2)
# remaining rim pixels that are still pinkish: replace with the nearest non-pink colour
pinkish = solid & (np.minimum(r, b) - g > 25) & (b > 90)
rim = pinkish & ~nd.binary_erosion(solid, iterations=6)
good = solid & ~pinkish
_, idx = nd.distance_transform_edt(~good, return_indices=True)
rgb = a.copy()
rgb[rim] = a[idx[0][rim], idx[1][rim]]

ys, xs = np.where(solid)
y0, y1, x0, x1 = ys.min(), ys.max() + 1, xs.min(), xs.max() + 1
img = np.dstack([rgb, np.where(solid, 255, 0)])[y0:y1, x0:x1].astype(np.uint8)
im = Image.fromarray(img, 'RGBA')
h = round(im.height * WIDTH / im.width)
# premultiplied resize so the cut-out edge doesn't pick up dark/pink halos
im = im.convert('RGBa').resize((WIDTH, h), Image.LANCZOS).convert('RGBA')
al = np.asarray(im)[..., 3]
arr = np.asarray(im).copy()
arr[..., 3] = np.where(al > 110, 255, 0)   # hard edge, like the rest of the pixel art
os.makedirs(OUT, exist_ok=True)
Image.fromarray(arr, 'RGBA').save(os.path.join(OUT, 'logo.png'))
print('logo', WIDTH, h, f'rim fixed {rim.sum()} px')
