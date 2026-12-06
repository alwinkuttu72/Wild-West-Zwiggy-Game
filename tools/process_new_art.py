"""Second HD art pass:
  - parallax mountains + forest: the pixel-snapped (16 colour) versions, doubled with clean 2x pixels
    (the chunkier pixels suit the background better than the high-res versions)
  - plants: cut from the high-res "Pixel Art Nature Asset Sprite Sheet 1.png" (Assets 01/Page 5)
  - warehouse interior: "Wild West Delivery Depot Interior.png" (Assets 01)

Run from the game folder:
  python3 tools/process_new_art.py "../Assets 01" "../Assets 02  pixel (16 colour)" assets
"""
import sys, os, glob
import numpy as np
from PIL import Image
from scipy import ndimage as nd

HI, PX, OUT = sys.argv[1], sys.argv[2], sys.argv[3]


def resize_rgba(arr, w, h):
    """premultiplied BOX resize; arr float RGBA 0-255"""
    a = arr.copy(); al = a[..., 3:4] / 255
    a[..., :3] *= al
    img = Image.fromarray(np.clip(a, 0, 255).astype(np.uint8), "RGBA")
    s = np.asarray(img.resize((w, h), Image.BOX)).astype(float)
    al = s[..., 3:4] / 255
    rgb = np.where(al > 0, s[..., :3] / np.maximum(al, 1e-6), 0)
    return np.concatenate([np.clip(rgb, 0, 255), s[..., 3:4]], -1)


def finish(arr, colours, alpha_cut=128, crop=True):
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
    return img.crop(img.getbbox()) if crop else img


# ---------- parallax: pixel-snapped art, 2x pixels, mirrored into a seamless loop ----------
PARALLAX = {
    "mountains_loop": "Pixel Art Mountain Range Panorama-pixel-snapper.png",
    "forest_loop":    "Layered Evergreen Forest Parallax 1-pixel-snapper.png",
}


def parallax():
    for name, src in PARALLAX.items():
        im = Image.open(os.path.join(PX, src)).convert("RGBA")
        if name == "forest_loop":   # cut the white background above the trees
            a = np.asarray(im).copy()
            rgb = a[..., :3].astype(int)
            white = (rgb.min(-1) > 215) & (rgb.max(-1) - rgb.min(-1) < 22)
            lab, _ = nd.label(white)
            edge = set(np.unique(np.concatenate([lab[0], lab[:, 0], lab[:, -1]]))) - {0}
            a[np.isin(lab, list(edge)), 3] = 0
            im = Image.fromarray(a)
        im = im.resize((im.width * 2, im.height * 2), Image.NEAREST)
        loop = Image.new("RGBA", (im.width * 2, im.height))
        loop.paste(im, (0, 0)); loop.paste(im.transpose(Image.FLIP_LEFT_RIGHT), (im.width, 0))
        loop.save(os.path.join(OUT, "env", name + ".png"))
        print(f"{name}: {loop.width}x{loop.height}")


# ---------- plants ----------
PLANT_SHEET = "Page 5/Pixel Art Nature Asset Sprite Sheet 1.png"
PLANT_SCALE = 0.4    # one scale for the whole sheet keeps the sizes relative to each other
PLANT_COLOURS = 24


def plants():
    a = np.asarray(Image.open(os.path.join(HI, PLANT_SHEET)).convert("RGBA")).astype(float)
    solid = a[..., 3] > 128
    lab, n = nd.label(nd.binary_dilation(solid, iterations=6))   # join flower stems to their plant
    ids = {}
    objs = []
    for i, s in enumerate(nd.find_objects(lab)):
        if (s[0].stop - s[0].start) * (s[1].stop - s[1].start) > 2000:
            ids[(s[0].start, s[1].start)] = i + 1
            objs.append(s)
    # reading order: three rows (pines + bushes / bushes / small plants), left to right
    rows = {}
    for s in objs:
        rows.setdefault(0 if s[0].start < 300 else 1 if s[0].start < 500 else 2, []).append(s)
    top = sorted(rows[0], key=lambda s: s[1].start)
    pines = [s for s in top if s[0].stop - s[0].start > 400]
    bushes = [s for s in top if s not in pines] + sorted(rows[1], key=lambda s: s[1].start)
    small = sorted(rows[2], key=lambda s: s[1].start)
    names = [f"pine_{i:02d}" for i in range(3)] + [f"bush_{i:02d}" for i in range(3, 10)] + \
            [f"small_{i:02d}" for i in range(10, 19)]
    assert (len(pines), len(bushes), len(small)) == (3, 7, 9), (len(pines), len(bushes), len(small))

    d = os.path.join(OUT, "plants")
    for f in glob.glob(os.path.join(d, "*.png")):
        os.remove(f)
    for name, s in zip(names, pines + bushes + small):
        crop = a[s].copy()
        crop[..., 3] *= (lab[s] == ids[(s[0].start, s[1].start)])   # keep only this object
        h, w = crop.shape[:2]
        img = finish(resize_rgba(crop, max(1, round(w * PLANT_SCALE)), max(1, round(h * PLANT_SCALE))), PLANT_COLOURS)
        img.save(os.path.join(d, name + ".png"))
        print(f"{name}: {img.width}x{img.height}")


# ---------- warehouse interior ----------
INTERIOR_SRC = "Wild West Delivery Depot Interior.png"
INTERIOR_SCALE = 0.5


def interior():
    im = Image.open(os.path.join(HI, INTERIOR_SRC)).convert("RGBA")
    a = np.asarray(im).astype(float)
    w, h = round(im.width * INTERIOR_SCALE), round(im.height * INTERIOR_SCALE)
    img = finish(resize_rgba(a, w, h), 64, crop=False)
    img.save(os.path.join(OUT, "env", "warehouse_interior.png"))
    print(f"warehouse_interior: {img.width}x{img.height}")


if __name__ == "__main__":
    parallax()
    plants()
    interior()
