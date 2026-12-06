"""Dusk versions of the parallax layers (the street at evening).

  assets/env/mountains_loop.png -> assets/env/mountains_dusk.png  (sky cut out, peaks/hills recoloured)
  assets/env/forest_loop.png    -> assets/env/forest_dusk.png     (darker, cooler silhouettes)

The sky itself is a gradient drawn in the game (WorldScene), behind the mountains.
Buildings, ground and plants are only tinted in the game; characters are left untouched so they pop.

A plain tint can only darken (a blue sky x orange tint = grey), so the layers are re-coloured here with a
gradient map: each pixel's brightness picks a colour from a dusk ramp, mixed with a little of its own colour.

Run from the game folder:  python3 tools/process_dusk.py assets/env
"""
import sys, os
import numpy as np
from PIL import Image
from scipy import ndimage as nd

ENV = sys.argv[1]


def ramp(stops):
    """stops: [(pos 0-1, '#rrggbb')] -> 256x3 lookup"""
    pos = np.array([p for p, _ in stops])
    cols = np.array([[int(c[i:i + 2], 16) for i in (1, 3, 5)] for _, c in stops], float)
    x = np.linspace(0, 1, 256)
    return np.stack([np.interp(x, pos, cols[:, k]) for k in range(3)], -1)


def lum(rgb):
    return (0.299 * rgb[..., 0] + 0.587 * rgb[..., 1] + 0.114 * rgb[..., 2])


def grade(rgb, lut, keep, tint):
    """gradient map by brightness, plus `keep` of the original colour multiplied by `tint`"""
    l = np.clip(lum(rgb), 0, 255).astype(int)
    mapped = lut[l]
    own = rgb * (np.array(tint, float) / 255)
    return mapped * (1 - keep) + own * keep


# ramps (dark -> light)
MOUNTAIN = ramp([(0, '#1f1c38'), (0.35, '#3f3560'), (0.6, '#7a5a86'), (0.8, '#c4808a'), (1, '#f6c2a0')])
CLOUD = ramp([(0, '#4a3a6a'), (0.55, '#a86a8a'), (0.8, '#e89a8a'), (1, '#ffd2a8')])
FOREST = ramp([(0, '#12142a'), (0.4, '#232a44'), (0.7, '#3b4a5e'), (1, '#6a7a7e')])


def mountains():
    a = np.asarray(Image.open(os.path.join(ENV, 'mountains_loop.png')).convert('RGBA')).astype(float)
    rgb = a[..., :3]
    r, g, b = rgb[..., 0], rgb[..., 1], rgb[..., 2]
    # sky: the source sky is a flat two-tone blue; match those exact colours (a looser 'blue' rule also ate the
    # pale-blue far mountains, leaving floating snow caps), connected to the top edge
    def near(cols, tol):
        return np.any([np.abs(rgb - np.array(c)).max(-1) <= tol for c in cols], axis=0)
    SKY = [(90, 183, 254), (107, 192, 252)]
    sky_like = near(SKY, 6)
    lab, _ = nd.label(sky_like)
    top_ids = np.unique(lab[0]); sky = np.isin(lab, top_ids[top_ids > 0])
    # clouds: bright, low-saturation pixels in the upper part, not snow (snow sits on the peaks, lower down)
    whiteish = (rgb.min(-1) > 170) & ~sky
    h = a.shape[0]
    rows = np.arange(h)[:, None] * np.ones((1, a.shape[1]))
    cloud = whiteish & (rows < h * 0.55)
    # clouds touching the sky region only (a peak's snow touches hills instead)
    near_sky = nd.binary_dilation(sky, iterations=3)
    clab, _ = nd.label(nd.binary_dilation(cloud, iterations=1))
    keep_ids = np.unique(clab[cloud & near_sky])
    cloud = cloud & np.isin(clab, keep_ids[keep_ids > 0])

    out = grade(rgb, MOUNTAIN, 0.22, (190, 150, 200))
    out[cloud] = grade(rgb[cloud], CLOUD, 0.1, (255, 200, 190))
    alpha = np.where(sky, 0, 255)
    # pixels between sky and cloud (the soft blue cloud edges) also go, or they would stay blue
    halo = (~sky) & (~cloud) & nd.binary_dilation(sky, iterations=1) & near(SKY, 30)
    alpha[halo] = 0
    img = np.dstack([np.clip(out, 0, 255), alpha]).astype(np.uint8)
    Image.fromarray(img, 'RGBA').save(os.path.join(ENV, 'mountains_dusk.png'))
    print('mountains_dusk', img.shape[1], img.shape[0], f'sky {sky.mean():.0%} clouds {cloud.mean():.1%}')


def forest():
    a = np.asarray(Image.open(os.path.join(ENV, 'forest_loop.png')).convert('RGBA')).astype(float)
    out = grade(a[..., :3], FOREST, 0.25, (120, 130, 170))
    img = np.dstack([np.clip(out, 0, 255), a[..., 3]]).astype(np.uint8)
    Image.fromarray(img, 'RGBA').save(os.path.join(ENV, 'forest_dusk.png'))
    print('forest_dusk', img.shape[1], img.shape[0])


if __name__ == '__main__':
    mountains()
    forest()
