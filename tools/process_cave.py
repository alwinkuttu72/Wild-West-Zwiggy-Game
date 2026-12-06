"""Cave / mine art (Part 3 underground), from the four ChatGPT sheets in the Wild West Zwiggy folder:
  Retro Cave Mining Tileset.png              4x4 rock tiles      -> assets/cave/rock.png  (+ rock.json)
  Wild West Mine Structures Sprite Sheet.png 4x4 wood/rail tiles -> assets/cave/wood.png  (+ wood.json)
  Wild West Mine Pixel Props Sprite Sheet.png 16 props           -> assets/cave/props/*.png
  Amber Lanterns in a Purple Mine Tunnel.png background          -> assets/cave/cave_bg.png

Tiles are 64x64 in the game (at 32 px the rock pixels were much finer than the courier's).
The tile sheets are 1254 px with thin dark grid lines between the 313 px cells: each cell is cut
inside the lines, keyed (magenta), shrunk to 64 px and given one shared palette.

Run from the game folder:
  python3 tools/process_cave.py ".." assets/cave
"""
import sys, os, json, glob
import numpy as np
from PIL import Image
from scipy import ndimage as nd

SRC, OUT = sys.argv[1], sys.argv[2]
T = 64
CELLS = [(0, 308), (319, 621), (633, 935), (946, 1254)]   # inside the grid lines at 313, 626-627, 940
WOOD_CELLS = [(4, 309), (317, 623), (631, 936), (944, 1250)]  # this sheet also has a border line around it
SCALE = T / 311                                            # one source cell -> one tile
PROP_SCALE = SCALE                                         # same pixel density as the tiles
ROCK = [["tl", "t", "tr", "float"], ["l", "fill", "r", "fill_crack"],
        ["bl", "b", "br", "fill_gold"], ["in_tl", "in_tr", "in_bl", "in_br"]]
WOOD = [["plank_l", "plank_m", "plank_r", "post"], ["beam", "beam_t", "ladder_top", "ladder_mid"],
        ["ladder_bot", "rail", "rail_end", "rope_bridge"], ["stairs_r", "stairs_l", "chain", "fence"]]
PROPS = [["hanging_lantern", "wall_lantern", "minecart", "minecart_gold"],
         ["crate", "crate_stack", "barrel", "pickaxe"],
         ["gold_big", "gold_small", "stalagmite_tall", "stalagmite_short", "stalactite"],
         ["sign", "dynamite", "mine_frame"]]


def load_keyed(path):
    a = np.asarray(Image.open(path).convert("RGBA")).astype(float)
    r, g, b = a[..., 0], a[..., 1], a[..., 2]
    a[..., 3] = np.where((np.minimum(r, b) - g > 60) & (b > 100), 0, 255)
    return a


def resize(arr, w, h):
    """premultiplied BOX resize, hard alpha"""
    a = arr.copy(); al = a[..., 3:4] / 255
    a[..., :3] *= al
    s = np.asarray(Image.fromarray(np.clip(a, 0, 255).astype(np.uint8), "RGBA").resize((w, h), Image.BOX)).astype(float)
    al = s[..., 3:4] / 255
    rgb = np.where(al > 0, s[..., :3] / np.maximum(al, 1e-6), 0)
    out = np.concatenate([np.clip(rgb, 0, 255), s[..., 3:4]], -1)
    solid = out[..., 3] >= 128
    out[..., 3] = np.where(solid, 255, 0)
    out[~solid] = 0
    return out


def make_palette(arrays, colours):
    pix = np.concatenate([a[a[..., 3] > 0][:, :3] for a in arrays]).astype(np.uint8)
    return Image.fromarray(pix.reshape(1, -1, 3)).quantize(colours, method=Image.MEDIANCUT, dither=Image.Dither.NONE)


def apply_palette(arr, pal):
    out = arr.copy()
    solid = out[..., 3] > 0
    if solid.any():
        q = Image.fromarray(out[solid][:, :3].astype(np.uint8).reshape(1, -1, 3)).quantize(palette=pal, dither=Image.Dither.NONE)
        out[solid, :3] = np.asarray(q.convert("RGB")).reshape(-1, 3)
    return Image.fromarray(out.astype(np.uint8), "RGBA")


def bleed(t, ring=3):
    """the sheets have thin grid lines with a pinkish halo at cell borders: the outer `ring` rows and
    columns are replaced by the first clean row/column inside them (where that one is rock), so
    neighbouring tiles join without a seam"""
    t = t.copy()
    for k in range(ring - 1, -1, -1):
        for (dst, src) in [((k, slice(None)), (k + 1, slice(None))), ((T - 1 - k, slice(None)), (T - 2 - k, slice(None))),
                           ((slice(None), k), (slice(None), k + 1)), ((slice(None), T - 1 - k), (slice(None), T - 2 - k))]:
            solid = t[src][..., 3] > 0
            t[dst][solid] = t[src][solid]
    return t


def cut_grid(path, cells=CELLS, edge_bleed=True):
    a = load_keyed(path)
    grid = [[resize(a[y0:y1, x0:x1], T, T) for (x0, x1) in cells] for (y0, y1) in cells]
    return [[bleed(t) for t in row] for row in grid] if edge_bleed else grid


def insets(alpha):
    """solid edges of a tile, ignoring stray pebbles: first/last row and column that is mostly rock"""
    m = alpha > 0
    rows, cols = m.mean(1), m.mean(0)
    def first(v): i = np.flatnonzero(v > 0.5); return int(i[0]) if len(i) else None
    def last(v): i = np.flatnonzero(v > 0.5); return int(i[-1]) + 1 if len(i) else None
    t, b, l, r = first(rows), last(rows), first(cols), last(cols)
    if None in (t, b, l, r): return None
    return {"top": t, "bottom": T - b, "left": l, "right": T - r}


def sheet(tiles, names, pal, name):
    os.makedirs(OUT, exist_ok=True)
    img = Image.new("RGBA", (T * 4, T * 4))
    meta = {"tile": T, "frames": {}}
    for ry, row in enumerate(tiles):
        for cx, t in enumerate(row):
            img.paste(apply_palette(t, pal), (cx * T, ry * T))
            meta["frames"][names[ry][cx]] = {"index": ry * 4 + cx, "solid": insets(t[..., 3])}
    img.save(os.path.join(OUT, name + ".png"))
    return meta


def centre_x(t):
    cols = np.flatnonzero((t[..., 3] > 0).any(0))
    return (cols[0] + cols[-1] + 1) / 2


def tiles():
    rock = cut_grid(os.path.join(SRC, "Retro Cave Mining Tileset.png"))
    wood = cut_grid(os.path.join(SRC, "Wild West Mine Structures Sprite Sheet.png"), WOOD_CELLS)   # bleed joins the plank / rail ends too
    # ladder pieces: centre them in their tiles so they stack in one straight column
    for (ry, cx) in [(1, 2), (1, 3), (2, 0)]:
        t = wood[ry][cx]
        wood[ry][cx] = np.roll(t, int(round(T / 2 - centre_x(t))), axis=1)
    pal = make_palette([t for row in rock + wood for t in row], 40)
    rm = sheet(rock, ROCK, pal, "rock")
    wm = sheet(wood, WOOD, pal, "wood")
    # plank deck: the top of the walkable boards
    wm["plankDeck"] = int(np.flatnonzero((wood[0][1][..., 3] > 0).mean(1) > 0.5)[0])
    json.dump(rm, open(os.path.join(OUT, "rock.json"), "w"), indent=1)
    json.dump(wm, open(os.path.join(OUT, "wood.json"), "w"), indent=1)
    for n, f in rm["frames"].items(): print("rock", n, f["solid"])
    print("plank deck", wm["plankDeck"])


def props():
    a = load_keyed(os.path.join(SRC, "Wild West Mine Pixel Props Sprite Sheet.png"))
    solid = a[..., 3] > 0
    lab, n = nd.label(nd.binary_dilation(solid, iterations=10))   # chains, fuses, rocks join their prop
    objs = [s for s in nd.find_objects(lab) if (s[0].stop - s[0].start) * (s[1].stop - s[1].start) > 3000]
    rows = {}
    for s in objs:
        cy = (s[0].start + s[0].stop) / 2
        rows.setdefault(0 if cy < 270 else 1 if cy < 520 else 2 if cy < 760 else 3, []).append(s)
    ordered = [sorted(rows[k], key=lambda s: s[1].start) for k in range(4)]
    assert [len(r) for r in ordered] == [len(r) for r in PROPS], [len(r) for r in ordered]
    d = os.path.join(OUT, "props")
    os.makedirs(d, exist_ok=True)
    for f in glob.glob(os.path.join(d, "*.png")): os.remove(f)
    crops, names = [], []
    for row, nrow in zip(ordered, PROPS):
        for s, name in zip(row, nrow):
            c = a[s].copy()
            c[..., 3] *= lab[s] == lab[s][solid[s]][0]
            crops.append(c); names.append(name)
    scaled = [resize(c, max(1, round(c.shape[1] * PROP_SCALE)), max(1, round(c.shape[0] * PROP_SCALE))) for c in crops]
    # the mine frame is also needed big enough to walk through (cave exit / street entrance)
    big = resize(crops[names.index("mine_frame")], round(crops[names.index("mine_frame")].shape[1] * 0.55),
                 round(crops[names.index("mine_frame")].shape[0] * 0.55))
    pal = make_palette(scaled + [big], 40)
    for img, name in zip(scaled + [big], names + ["mine_frame_big"]):
        im = apply_palette(img, pal)
        im = im.crop(im.getbbox())
        im.save(os.path.join(d, name + ".png"))
        print("prop", name, im.size)


def background():
    im = Image.open(os.path.join(SRC, "Amber Lanterns in a Purple Mine Tunnel.png")).convert("RGB")
    h = 720
    w = round(im.width * h / im.height)
    a = np.asarray(im.resize((w, h), Image.BOX)).astype(float) * 0.7    # darker: background, so its painted walkways don't read as platforms
    img = Image.fromarray(a.astype(np.uint8)).quantize(48, method=Image.MEDIANCUT, dither=Image.Dither.NONE).convert("RGB")
    img.save(os.path.join(OUT, "cave_bg.png"))
    print("cave_bg", img.size)


if __name__ == "__main__":
    tiles()
    props()
    background()
