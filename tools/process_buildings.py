"""Resize Part 1 buildings to one shared pixel scale, snap colours back to each
asset's own palette, clean alpha, and strip baked white backgrounds."""
import sys, os
from collections import deque
from PIL import Image

SRC, OUT = sys.argv[1], sys.argv[2]
# scale = target door height (~34 px, ~ courier height) / native door height
R = 0.8   # v2: everything except warehouse and sign 20% smaller (Alwin, Dec 5)
JOBS = {
 "building 01 warehouse.png":          ("01_warehouse", 1.00, False),
 "building 02 Miller Residence .png":  ("02_miller_residence", 34/45*R, True),
 "building 03 willow house .png":      ("03_willow_house", 34/48*R, True),
 "building 04 little chappel .png":    ("04_little_chapel", 38/50*R, False),
 "building 05 woodland stable.png":    ("05_woodland_stable", 34/40*R, False),
 "building 06 Rosewood residence .png":("06_rosewood_residence", 34/45*R, False),
 "building 07 travellers cabin .png":  ("07_travellers_cabin", 34/38*R, False),
 "building 08 Wooden Sign .png":       ("08_welcome_sign", 0.50, False),
}

def strip_white(im):
    # the baked background uses its own near-white palette slots; clear every pixel of
    # exactly those colours (also catches pockets enclosed by porches), then flood-fill edges
    bgcols = {c for c in (im.getpixel((0,0))[:3], im.getpixel((5,5))[:3], (255,255,255), (247,247,247), (252,252,251))}
    px0 = im.load()
    for y in range(im.height):
        for x in range(im.width):
            if px0[x,y][:3] in bgcols: px0[x,y] = (0,0,0,0)
    w, h = im.size; px = im.load(); seen = set(); q = deque()
    def bg(p): r,g,b,a = p; return a == 0 or (min(r,g,b) > 222 and max(r,g,b)-min(r,g,b) < 18)
    for x in range(w):
        q.append((x,0)); q.append((x,h-1))
    for y in range(h):
        q.append((0,y)); q.append((w-1,y))
    while q:
        x,y = q.popleft()
        if (x,y) in seen or not (0<=x<w and 0<=y<h): continue
        seen.add((x,y))
        if not bg(px[x,y]): continue
        px[x,y] = (0,0,0,0)
        q.extend(((x+1,y),(x-1,y),(x,y+1),(x,y-1)))
    return im

def clean_alpha(im):
    px = im.load()
    for y in range(im.height):
        for x in range(im.width):
            r,g,b,a = px[x,y]
            px[x,y] = (r,g,b,255) if a >= 128 else (0,0,0,0)
    return im

def palette(im):
    return list({p[:3] for p in im.getdata() if p[3] == 255})

def snap(im, pal):
    px = im.load(); cache = {}
    for y in range(im.height):
        for x in range(im.width):
            r,g,b,a = px[x,y]
            if a < 128: px[x,y] = (0,0,0,0); continue
            k = (r,g,b)
            if k not in cache:
                cache[k] = min(pal, key=lambda c:(c[0]-r)**2*3+(c[1]-g)**2*4+(c[2]-b)**2*2)
            px[x,y] = cache[k] + (255,)
    return im

def downscale(im, s):
    if s == 1.0: return im
    w, h = max(1,round(im.width*s)), max(1,round(im.height*s))
    pm = im.copy(); px = pm.load()
    for y in range(pm.height):            # premultiply so transparent pixels don't bleed
        for x in range(pm.width):
            r,g,b,a = px[x,y]; px[x,y] = (r*a//255, g*a//255, b*a//255, a)
    small = pm.resize((w,h), Image.BOX); sp = small.load()
    for y in range(h):
        for x in range(w):
            r,g,b,a = sp[x,y]
            sp[x,y] = (min(255,r*255//a), min(255,g*255//a), min(255,b*255//a), a) if a else (0,0,0,0)
    return small

def fill_pinholes(im, passes=2):
    """fill transparent pixels that are almost fully surrounded by solid art"""
    from collections import Counter
    for _ in range(passes):
        px = im.load(); fixes = []
        for y in range(1, im.height-1):
            for x in range(1, im.width-1):
                if px[x,y][3]: continue
                nb = [px[x+dx,y+dy] for dx,dy in ((1,0),(-1,0),(0,1),(0,-1),(1,1),(-1,-1),(1,-1),(-1,1))]
                solid = [c for c in nb if c[3]]
                if len(solid) >= 6: fixes.append((x,y,Counter(solid).most_common(1)[0][0]))
        for x,y,c in fixes: px[x,y] = c
    return im

def fill_small_enclosed(im, pal, maxsize=12):
    """transparent pockets fully inside the art (e.g. lantern cores that were white) -> lightest palette colour"""
    light = max(pal, key=sum); px = im.load(); w, h = im.size; seen = set()
    for sy in range(h):
        for sx in range(w):
            if px[sx,sy][3] or (sx,sy) in seen: continue
            comp, stack, edge = [], [(sx,sy)], False
            while stack:
                x,y = stack.pop()
                if (x,y) in seen: continue
                if not (0<=x<w and 0<=y<h): edge = True; continue
                if px[x,y][3]: continue
                seen.add((x,y)); comp.append((x,y))
                stack += [(x+1,y),(x-1,y),(x,y+1),(x,y-1)]
            if not edge and len(comp) <= maxsize:
                for x,y in comp: px[x,y] = light + (255,)
    return im

def extend_posts(im, band=(64, 71), repeats=5):
    """make the arch taller: repeat a plain stretch of post (below the hanging board)
    so a mounted rider fits underneath (~29 px -> ~64 px clearance)"""
    a, b = band; slice_ = im.crop((0, a, im.width, b))
    new = Image.new("RGBA", (im.width, im.height + slice_.height * repeats), (0,0,0,0))
    new.paste(im.crop((0, 0, im.width, b)), (0, 0))
    y = b
    for _ in range(repeats):
        new.paste(slice_, (0, y)); y += slice_.height
    new.paste(im.crop((0, b, im.width, im.height)), (0, y))
    return new

# Chimney smoke baked into the art looks frozen in the air, so it is cut off.
# (x_from, rows_above): clear everything right of x_from in the rows above the chimney cap.
# Animated smoke can be added in the game later as a separate sprite.
SMOKE = {"07_travellers_cabin": (60, 13)}

def remove_smoke(im, area):
    x0, rows = area
    px = im.load()
    for y in range(rows):
        for x in range(x0, im.width):
            px[x, y] = (0, 0, 0, 0)
    return im.crop(im.getbbox())

for src, (name, s, white) in JOBS.items():
    im = Image.open(os.path.join(SRC, src)).convert("RGBA")
    if white: strip_white(im)
    clean_alpha(im)
    pal = palette(im)
    out = snap(downscale(im, s), pal)
    if white:
        fill_pinholes(out); fill_small_enclosed(out, pal)
    out = out.crop(out.getbbox())       # tight crop: bottom edge = ground contact line
    if name in SMOKE:
        out = remove_smoke(out, SMOKE[name])
    if name == "08_welcome_sign":
        out = extend_posts(out)
    out.save(os.path.join(OUT, name + ".png"))
    print(f"{name}: {out.width}x{out.height}  scale {s:.2f}  colours {len(pal)}")
