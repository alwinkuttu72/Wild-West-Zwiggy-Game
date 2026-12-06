"""HD (1280x720) asset pipeline: rebuild world art at 2x the old 640x360 sizes
from the high-res originals in "Assets 01", so every asset shares one pixel density.

Each image: remove the background, box-downscale (premultiplied, no edge bleed) to its
target size, hard alpha, and limit colours (<=32, no dithering) so pixels stay crisp.

Run from the game folder:
  python3 tools/process_hd.py "../Assets 01" "../Assets 02  pixel (16 colour)" assets
"""
import sys, os
from collections import deque
import numpy as np
from PIL import Image

HI, PX, OUT = sys.argv[1], sys.argv[2], sys.argv[3]
COLOURS = 32

# building file -> (high-res source, target width in px at 1280x720)
# widths are exactly 2x the 640x360 versions, so all layout numbers simply double
BUILDINGS = {
    "01_warehouse":          ("Pixel-Art Wild West Warehouse.png",           634),
    "02_miller_residence":   ("Rustic Wild West Cabin with Lanterns.png",    282),
    "03_willow_house":       ("Willow House in Bloom.png",                   322),
    "04_little_chapel":      ("little_chapel_clean_transparent.png",         196),
    "05_woodland_stable":    ("Rustic Pixel-Art Western Stable.png",         382),
    "06_rosewood_residence": ("Rosewood Residence Pixel Art.png",            332),
    "07_travellers_cabin":   ("travellers_cabin_bg_removed.png",             254),
    "08_welcome_sign":       ("Rustic Wild West Wooden Sign Arch.png",       314),
}


# ---------- helpers ----------
def is_bg(rgb):
    """near-white / light-grey studio background (incl. the faint checker some exports have)"""
    mn = rgb.min(-1); spread = rgb.max(-1) - mn
    return (mn > 215) & (spread < 22)


def alpha_mask(im):
    """opaque art pixels: existing alpha, minus near-white background connected to the border"""
    a = np.asarray(im.convert("RGBA")).astype(int)
    solid = a[..., 3] >= 128
    bg = is_bg(a[..., :3]) | ~solid
    h, w = bg.shape
    seen = np.zeros_like(bg)
    q = deque([(y, x) for x in range(w) for y in (0, h - 1)] + [(y, x) for y in range(h) for x in (0, w - 1)])
    while q:
        y, x = q.popleft()
        if y < 0 or x < 0 or y >= h or x >= w or seen[y, x] or not bg[y, x]:
            continue
        seen[y, x] = True
        q.extend(((y + 1, x), (y - 1, x), (y, x + 1), (y, x - 1)))
    return solid & ~seen


def keep_big(mask, min_frac=0.002):
    """drop specks (stray background pixels, sheet dust)"""
    from scipy import ndimage as nd
    lab, n = nd.label(mask, structure=np.ones((3, 3)))
    if n == 0:
        return mask
    sizes = nd.sum(mask, lab, range(1, n + 1))
    keep = np.zeros(n + 1, bool); keep[1:] = sizes >= max(30, mask.sum() * min_frac)
    return keep[lab]


def resize_rgba(arr, w, h):
    """premultiplied BOX resize; arr float RGBA 0-255"""
    a = arr.copy(); al = a[..., 3:4] / 255
    a[..., :3] *= al
    img = Image.fromarray(np.clip(a, 0, 255).astype(np.uint8), "RGBA")
    method = Image.BOX if w <= arr.shape[1] else Image.LANCZOS
    s = np.asarray(img.resize((w, h), method)).astype(float)
    al = s[..., 3:4] / 255
    rgb = np.where(al > 0, s[..., :3] / np.maximum(al, 1e-6), 0)
    return np.concatenate([np.clip(rgb, 0, 255), s[..., 3:4]], -1)


def finish(arr, colours=COLOURS, alpha_cut=128):
    """hard alpha + limited palette, no dithering"""
    out = arr.copy()
    solid = out[..., 3] >= alpha_cut
    out[..., 3] = np.where(solid, 255, 0)
    out[~solid] = 0
    pix = out[solid][:, :3].astype(np.uint8)
    if len(pix):
        q = Image.fromarray(pix.reshape(1, -1, 3)).quantize(colours, method=Image.MEDIANCUT, dither=Image.Dither.NONE)
        out[solid, :3] = np.asarray(q.convert("RGB")).reshape(-1, 3)
    img = Image.fromarray(out.astype(np.uint8), "RGBA")
    return img.crop(img.getbbox())


def load_cut(path):
    im = Image.open(path).convert("RGBA")
    m = keep_big(alpha_mask(im))
    a = np.asarray(im).astype(float).copy()
    a[..., 3] = np.where(m, 255, 0)
    ys, xs = np.nonzero(m)
    return a[ys.min():ys.max() + 1, xs.min():xs.max() + 1]


def to_width(arr, w):
    h = max(1, round(arr.shape[0] * w / arr.shape[1]))
    return resize_rgba(arr, w, h)


# ---------- buildings ----------
def remove_smoke(img, x_from, rows):
    a = np.asarray(img).copy(); a[:rows, x_from:] = 0
    i = Image.fromarray(a); return i.crop(i.getbbox())


def extend_posts(img, band, repeats):
    """taller arch so a mounted rider fits under the welcome sign"""
    a, b = band; sl = img.crop((0, a, img.width, b))
    new = Image.new("RGBA", (img.width, img.height + sl.height * repeats), (0, 0, 0, 0))
    new.paste(img.crop((0, 0, img.width, b)), (0, 0)); y = b
    for _ in range(repeats):
        new.paste(sl, (0, y)); y += sl.height
    new.paste(img.crop((0, b, img.width, img.height)), (0, y))
    return new


def enclosed(mask):
    """label the components of mask that do not touch the image border"""
    from scipy import ndimage as nd
    lab, n = nd.label(mask)
    border = set(np.unique(np.concatenate([lab[0], lab[-1], lab[:, 0], lab[:, -1]]))) - {0}
    return lab, [i for i in range(1, n + 1) if i not in border]


def load_cut_clean(path, pocket_px=None, glass=False):
    """load_cut, plus two fixes for backgrounds that were removed imperfectly:
    - glass: window/door/lantern glass that an earlier tool made transparent gets its colour back
      (enclosed transparent pixels whose stored colour is not the white backdrop)
    - pockets: white backdrop showing through open porch ends (enclosed pale, flat regions of at
      least pocket_px source pixels) is cut out"""
    from scipy import ndimage as nd
    im = Image.open(path).convert("RGBA")
    a = np.asarray(im).astype(float).copy()
    rgb = a[..., :3]; mn = rgb.min(-1); sp = rgb.max(-1) - mn
    m = keep_big(alpha_mask(im))
    pale = (mn > 195) & (sp < 50)
    lab, ids = enclosed(~m)
    hole = np.isin(lab, ids)
    if glass:
        m |= hole & ~pale & (rgb.sum(-1) > 60)
    if pocket_px:
        lab, ids = enclosed(m & pale)
        sizes = nd.sum(np.ones_like(mn), lab, ids)
        m &= ~np.isin(lab, [i for i, sz in zip(ids, sizes) if sz >= pocket_px])
        m = nd.binary_opening(m, iterations=1) | (m & ~nd.binary_dilation(~m, iterations=3))
    a[..., 3] = np.where(m, 255, 0)
    ys, xs = np.nonzero(m)
    return a[ys.min():ys.max() + 1, xs.min():xs.max() + 1]


def defringe(img, passes=2, margin=25):
    """drop pale specks on the outline (white backdrop blended into roof / chimney edges):
    edge pixels brighter than every opaque neighbour. Real trim is a line, so it always has
    an equally bright neighbour and is kept."""
    a = np.asarray(img).copy()
    for _ in range(passes):
        op = a[..., 3] > 0
        lum = np.where(op, a[..., :3].astype(float) @ [0.3, 0.59, 0.11], np.nan)
        P = np.pad(lum, 1, constant_values=np.nan)
        h, w = lum.shape
        nb = np.stack([P[1 + dy:1 + dy + h, 1 + dx:1 + dx + w] for dy in (-1, 0, 1) for dx in (-1, 0, 1) if dy or dx])
        edge = op & np.isnan(nb).any(0)
        brightest = np.nanmax(np.where(np.isnan(nb), -1, nb), 0)
        speck = edge & (lum > brightest + margin)
        if not speck.any():
            break
        a[speck] = 0
    return Image.fromarray(a)


# white backdrop visible through open porch ends: minimum pocket size in source px
POCKETS = {"02_miller_residence": 1500, "03_willow_house": 1500}
# buildings whose window glass was made transparent in the source file
GLASS = {"06_rosewood_residence"}


def buildings():
    os.makedirs(os.path.join(OUT, "buildings"), exist_ok=True)
    for name, (src, w) in BUILDINGS.items():
        img = finish(to_width(load_cut_clean(os.path.join(HI, src), POCKETS.get(name), name in GLASS), w))
        img = defringe(img)
        if name in SMOKE:
            img = remove_smoke(img, *SMOKE[name])
        if name in POSTS:
            img = extend_posts(img, *POSTS[name])
        img.save(os.path.join(OUT, "buildings", name + ".png"))
        print(f"{name}: {img.width}x{img.height}")


# Baked chimney smoke looks frozen, so it is cut: (x_from, rows above the chimney cap).
SMOKE = {"07_travellers_cabin": (120, 30)}
# Welcome sign: repeat a plain stretch of post below the hanging board so a mounted
# rider fits under the arch: ((row_from, row_to), repeats)
POSTS = {"08_welcome_sign": ((132, 138), 12)}

# ---------- parallax layers ----------
# (source, target size of ONE copy). The loop is that copy + its mirror, so the wrap has no seam.
PARALLAX = {
    # third value: cut the white background (the mountains are fully opaque: sky + clouds)
    "mountains_loop": ("Pixel Art Mountain Range Panorama.png", (944, 300), False),
    "forest_loop":    ("Layered Evergreen Forest Parallax.png", (1372, 408), True),
}


def parallax():
    os.makedirs(os.path.join(OUT, "env"), exist_ok=True)
    for name, (src, (w, h), cut) in PARALLAX.items():
        im = Image.open(os.path.join(HI, src)).convert("RGBA")
        a = np.asarray(im).astype(float).copy()
        if cut:
            a[..., 3] = np.where(alpha_mask(im), 255, 0)
        img = finish(resize_rgba(a, w, h), colours=48)
        full = Image.new("RGBA", (w, h)); full.alpha_composite(img, (0, h - img.height))
        loop = Image.new("RGBA", (w * 2, h))
        loop.paste(full, (0, 0)); loop.paste(full.transpose(Image.FLIP_LEFT_RIGHT), (w, 0))
        loop.save(os.path.join(OUT, "env", name + ".png"))
        print(f"{name}: {loop.width}x{loop.height}")


# ---------- assets with no high-res original: clean 2x pixel doubling ----------
DOUBLE = ["plants/*.png", "env/warehouse_interior.png"]


def double(src_assets):
    import glob
    for pattern in DOUBLE:
        for f in glob.glob(os.path.join(src_assets, pattern)):
            rel = os.path.relpath(f, src_assets)
            im = Image.open(f).convert("RGBA")
            os.makedirs(os.path.dirname(os.path.join(OUT, rel)), exist_ok=True)
            im.resize((im.width * 2, im.height * 2), Image.NEAREST).save(os.path.join(OUT, rel))
    print("doubled:", ", ".join(DOUBLE))


if __name__ == "__main__":
    buildings()
    # parallax(), plants and the interior now come from tools/process_new_art.py
    # (pixel-snapped backgrounds, high-res plant sheet, depot interior). Pass "--old" to rebuild the first HD versions.
    if "--old" in sys.argv:
        parallax()
        if len(sys.argv) > 5:
            double(sys.argv[4])
