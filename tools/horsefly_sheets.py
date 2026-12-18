# Boss 02 (horsefly) body sheets + FX sheets -> assets/bosses/horsefly/ and its manifest.json.
# usage: python3 tools/horsefly_sheets.py <dir> [out dir, default assets/bosses/horsefly]
# <dir> holds full_sheet_v1.png (16 rows on a green screen, one anim per row, doc 02 §7 order) and
# sprites/*.png (1493x640 green screens): idle_hover (6) and fly (4) replace/add body anims, the rest are FX.
# The FX files are named one step off from what they show (fx_horsefly_hammer.png is the shockwave, ...);
# FX below maps each sheet by what it shows.
# Body: one scale per source sheet (set from the skull's area, so every anim has the same skull size), each frame centred on its
# body (hammer left out), each anim's lowest point on the baseline. Frames go in a grid at most 4096 px wide.
import sys, os, json, glob; sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from sheet_key import *
D = sys.argv[1].rstrip('/') + '/'
OUT = sys.argv[2] if len(sys.argv) > 2 else 'assets/bosses/horsefly'
SP = D + 'sprites/'
STAR_BOX = (-152, -88, -152, -88)          # watermark of the 1493x640 sheets, from the bottom-right corner
STAR = star_template(sorted(glob.glob(SP + '*.png')), STAR_BOX)
IDLE_H = 250                               # idle_hover (hammer to feet) in game px
MAX_W = 4096

# full sheet rows: name, row centre y. Row 1 (old idle_hover) is replaced by sprites/idle_hover.png.
ROWS = ['idle_hover', 'slam_windup', 'slam_drop', 'hammer_stuck', 'spin', 'throw', 'catch', 'unarmed_hover',
        'lance_windup', 'lance_dash', 'drain', 'zigzag', 'lay_eggs', 'roar', 'stagger_ground', 'death']
RY = [61, 224, 384, 526, 672, 826, 978, 1117, 1296, 1410, 1537, 1663, 1798, 1922, 2110, 2240]

def green_sheet(name):
    raw = np.array(Image.open(SP + name + '.png').convert('RGB')).astype(float)
    unblend_star(raw, STAR, STAR_BOX)
    return key_out(Image.fromarray(raw.astype(np.uint8)), 40)

def specks(rgba, n=12):
    m = rgba[..., 3] > 20
    lab, k = nd.label(m, structure=np.ones((3, 3)))
    if k:
        sizes = nd.sum(m, lab, range(1, k + 1))
        rgba[np.isin(lab, 1 + np.nonzero(sizes < n)[0])] = 0
    return rgba

def cells(rgba, n):
    """n frames side by side: each frame = the components whose centre lies in its column."""
    m = rgba[..., 3] > 30
    lab, k = nd.label(m, structure=np.ones((3, 3)))
    com = nd.center_of_mass(m, lab, range(1, k + 1)); cw = rgba.shape[1] / n
    out = []
    for i in range(n):
        ids = [j + 1 for j in range(k) if min(n - 1, int(com[j][1] // cw)) == i]
        img = rgba.copy(); img[~nd.binary_dilation(np.isin(lab, ids), iterations=2)] = 0
        out.append(img)
    return out

def full_rows():
    """{name: [frame rgba]} from the full sheet: frames found by the pale skulls in each row (as split_v1 did)."""
    src = D + 'full_sheet_v1.png'
    rgba = key_out(src, 40); H, W = rgba.shape[:2]
    p = np.array(Image.open(src).convert('RGB')).astype(int); c = p[H - 300:, W - 300:]
    star = (c[..., 1] - np.maximum(c[..., 0], c[..., 2]) > 12) & (c[..., 0] > 70)
    sl, sk = nd.label(star)
    if sk:
        big = 1 + int(np.argmax(nd.sum(star, sl, range(1, sk + 1))))
        rgba[H - 300:, W - 300:][nd.binary_dilation(sl == big, iterations=4)] = 0
    q = rgba[..., :3].astype(int); white = (q.min(-1) > 185) & (q.max(-1) - q.min(-1) < 40) & (rgba[..., 3] > 200)
    wl, wk = nd.label(white); ws = nd.sum(white, wl, range(1, wk + 1)); wc = nd.center_of_mass(white, wl, range(1, wk + 1))
    row_of = lambda y: int(np.argmin([abs(y - r) for r in RY]))
    anch = [[] for _ in RY]
    for (y, x), s in zip(wc, ws):
        if s > 400: anch[row_of(y)].append(x)
    anch[1].append(250); anch[5].append(560)   # slam_windup: a skull hidden by the hammer; throw: the hammer alone
    anch = [sorted(a) for a in anch]
    m = rgba[..., 3] > 30
    lab, k = nd.label(m, structure=np.ones((3, 3))); sz = nd.sum(m, lab, range(1, k + 1)); com = nd.center_of_mass(m, lab, range(1, k + 1))
    groups = {}
    for i in range(k):
        if sz[i] < 20: continue
        r = row_of(com[i][0]); groups.setdefault((r, int(np.argmin([abs(com[i][1] - x) for x in anch[r]]))), []).append(i + 1)
    rows = {}
    for r, a in enumerate(anch):
        fr = []
        for f in range(len(a)):
            img = rgba.copy(); img[~nd.binary_dilation(np.isin(lab, groups.get((r, f), [])), iterations=2)] = 0
            fr.append(img)
        rows[ROWS[r]] = fr
    rows['throw'] = rows['throw'][:3]          # frame 4 is the thrown hammer alone (the FX "hammer" has it)
    del rows['idle_hover']
    return rows

def bbox(img, t=40):
    ys, xs = np.nonzero(img[..., 3] > t); return xs.min(), ys.min(), xs.max() + 1, ys.max() + 1

def body_x(img):
    """x of the body's centre: opaque pixels that are not the rusty hammer."""
    p = img[..., :3].astype(int)
    rust = (p[..., 0] > 80) & (p[..., 0] - p[..., 2] > 35) & (p[..., 0] - p[..., 1] > 20)
    ys, xs = np.nonzero((img[..., 3] > 150) & ~rust)
    return xs.mean()

def skull(frames):
    return np.median([white_area(f)[0] for f in frames])

def grid(n, fw):
    cols = min(n, MAX_W // fw); return cols, -(-n // cols)

# ---- body anims
new = {n: cells(green_sheet(n), c) for n, c in (('idle_hover', 6), ('fly', 4))}
old = full_rows()
s_new = IDLE_H / np.median([bbox(f)[3] - bbox(f)[1] for f in new['idle_hover']])
s_old = s_new * np.sqrt(skull(new['idle_hover']) / np.median([skull(f) for f in old.values()]))
s_fly = s_new * np.sqrt(skull(new['idle_hover']) / skull(new['fly']))   # fly.png draws the fly bigger: match idle's skull
anims = {'idle_hover': (new['idle_hover'], s_new), 'fly': (new['fly'], s_fly), **{n: (f, s_old) for n, f in old.items()}}
placed, L, R, T = {}, 0, 0, 0                  # every frame scaled, relative to (body centre, anim baseline)
for n, (frames, s) in anims.items():
    low = max(bbox(f)[3] for f in frames)
    out = []
    for img in frames:
        x0, y0, x1, y1 = bbox(img, 8); x0, y0 = max(0, x0 - 2), max(0, y0 - 2); x1 += 2; y1 += 2
        w, h = round((x1 - x0) * s), round((y1 - y0) * s)
        part = Image.fromarray(np.ascontiguousarray(img[y0:y1, x0:x1])).convert('RGBa').resize((w, h), Image.LANCZOS).convert('RGBA')
        dx, dy = round((x0 - body_x(img)) * s), round((y0 - low) * s)
        out.append((part, dx, dy)); L = min(L, dx); R = max(R, dx + w); T = min(T, dy)
    placed[n] = out
AX = max(-L, R) + 4; FW = 2 * AX; BASE = -T + 4; FH = BASE + 6
sheets = {}
for n, fr in placed.items():
    cols, rows = grid(len(fr), FW)
    sheet = Image.new('RGBA', (FW * cols, FH * rows))
    for i, (part, dx, dy) in enumerate(fr):
        sheet.alpha_composite(part, ((i % cols) * FW + AX + dx, (i // cols) * FH + BASE + dy))
    sheet.save(f'{OUT}/{n}.webp', 'WEBP', quality=75, method=6, alpha_quality=80)
    sheets[n] = len(fr)

# ---- FX: name: (file, frames, x range inside a cell, size in game px as ('w'|'h', px), anchor)
# anchor: bottom = origin on the ground line, top = origin at the top edge (hangs), center.
FX = {
    'hammer': ('actions_sprite_sheet', range(8), None, ('w', round(176 * s_new)), 'center'),
    'shockwave': ('fx_horsefly_hammer', range(4), None, ('w', 330), 'bottom'),
    'wave': ('fx_horsefly_hammer', [1, 2], (0.5, 1), ('h', 90), 'bottom'),
    'egg_idle': ('fx_horsefly_shockwave', range(4), None, ('w', 96), 'top'),
    'egg_hatch': ('fx_horsefly_egg_cluster_idle', range(4), None, ('w', 120), 'center'),
    'maggot_crawl': ('fx_horsefly_egg_cluster_hatch', range(4), None, ('w', 84), 'bottom'),
    'maggot_lunge': ('fx_horsefly_maggot_crawl', range(4), None, ('w', 90), 'bottom'),
    'mud': ('fx_horsefly_maggot_lunge', range(4), None, ('h', 90), 'top'),
    'snorkel': ('fx_horsefly_mud_surface', range(4), None, ('h', 46), 'bottom'),
    'blood_drip': ('fx_horsefly_snorkel', range(4), None, ('h', 44), 'top'),
}
fx, cache = {}, {}
for name, (src, idx, xr, (dim, px), anchor) in FX.items():
    if src not in cache:
        rgba = green_sheet(src); p = rgba[..., :3].astype(int)
        p[..., 1] = np.minimum(p[..., 1], np.maximum(p[..., 0], p[..., 2]) + 10)   # despill
        rgba[..., :3] = p.astype(np.uint8)
        cache[src] = specks(rgba)
    rgba = cache[src]; n = 8 if src == 'actions_sprite_sheet' else 4; cw = rgba.shape[1] / n
    cs = []
    for i in idx:
        a, b = (xr or (0, 1))
        cs.append(rgba[:, round((i + a) * cw): round((i + b) * cw)])
    w0 = min(c.shape[1] for c in cs); cs = [c[:, :w0] for c in cs]
    ys, xs = np.nonzero(np.any([c[..., 3] > 20 for c in cs], 0))
    x0, y0, x1, y1 = max(0, xs.min() - 3), max(0, ys.min() - 3), xs.max() + 4, ys.max() + 4
    if name == 'mud':                          # a tile: cut to its own columns so tiles butt together
        x0, x1 = xs.min() + 2, xs.max() - 1
    s = px / ((x1 - x0) if dim == 'w' else (y1 - y0))
    fw, fh = round((x1 - x0) * s), round((y1 - y0) * s)
    sheet = Image.new('RGBA', (fw * len(cs), fh))
    for i, c in enumerate(cs):
        part = Image.fromarray(np.ascontiguousarray(c[y0:y1, x0:x1])).convert('RGBa').resize((fw, fh), Image.LANCZOS)
        sheet.alpha_composite(part.convert('RGBA'), (i * fw, 0))
    sheet.save(f'{OUT}/fx_{name}.webp', 'WEBP', quality=75, method=6, alpha_quality=80)
    al = np.array(sheet)[..., 3][:, :fw] > 60; rows = np.nonzero(al.any(1))[0]
    oy = {'bottom': (rows.max() - 3) / fh, 'top': rows.min() / fh, 'center': 0.5}[anchor]
    fx[name] = {'frames': len(cs), 'frameWidth': fw, 'frameHeight': fh, 'originX': 0.5, 'originY': round(float(oy), 4)}

ANIMS = {  # name: (sheet, rate, repeat, start?, end?)
    'idle_hover': ('idle_hover', 10, -1), 'fly': ('fly', 12, -1), 'slam_windup': ('slam_windup', 8, 0),
    'slam_drop': ('slam_drop', 12, 0), 'hammer_stuck': ('hammer_stuck', 6, -1), 'spin': ('spin', 16, -1),
    'throw_windup': ('throw', 6, 0, 0, 1), 'throw_release': ('throw', 10, 0, 2, 2), 'catch': ('catch', 8, 0),
    'unarmed_hover': ('unarmed_hover', 10, -1), 'lance_windup': ('lance_windup', 8, 0), 'lance_dash': ('lance_dash', 12, -1),
    'drain': ('drain', 6, -1), 'zigzag': ('zigzag', 12, -1), 'lay_eggs': ('lay_eggs', 8, 0), 'roar': ('roar', 10, 0),
    'stagger_ground': ('stagger_ground', 6, -1), 'death': ('death', 10, 0),
}
def anim(a):
    d = {'sheet': a[0]}
    if len(a) > 3: d['start'], d['end'] = a[3], a[4]
    d['rate'], d['repeat'] = a[1], a[2]
    return d
m = {'id': 'horsefly', 'frameWidth': FW, 'frameHeight': FH, 'originX': 0.5, 'originY': round(BASE / FH, 4),
     'sheets': sheets, 'anims': {k: anim(a) for k, a in ANIMS.items()}, 'fx': fx}
line = lambda d: json.dumps(d, separators=(', ', ': '))
text = ('{\n  "id": "horsefly",\n' + f'  "frameWidth": {FW},\n  "frameHeight": {FH},\n  "originX": 0.5,\n  "originY": {m["originY"]},\n'
        + '  "sheets": ' + line(sheets) + ',\n  "anims": {\n' + ',\n'.join(f'    "{k}": {line(v)}' for k, v in m['anims'].items())
        + '\n  },\n  "fx": {\n' + ',\n'.join(f'    "{k}": {line(v)}' for k, v in fx.items()) + '\n  }\n}\n')
assert json.loads(text) == m
open(f'{OUT}/manifest.json', 'w').write(text)
print(json.dumps({'s_new': round(float(s_new), 3), 's_old': round(float(s_old), 3), 'frame': [FW, FH, BASE], 'sheets': sheets}))
