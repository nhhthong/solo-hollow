# Boss 01 (beetle) FX sheets -> assets/bosses/beetle/fx_<name>.webp + the "fx" part of manifest.json.
# usage: python3 tools/fx_sheets.py <dir with fx_beetle_<name>.png> [out dir, default assets/bosses/beetle]
# Each source is 4 frames of 512x512 on a green screen. Keys it, removes green spill (no FX here is green),
# the watermark and stray specks, crops all frames to one shared box, scales to game size.
# "wave" is the travelling shockwave: the right-hand dust burst of shockwave frames 1-2.
import sys, json, os, re; sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from sheet_key import *
D = sys.argv[1].rstrip('/') + '/'
OUT = sys.argv[2] if len(sys.argv) > 2 else 'assets/bosses/beetle'
CELL = 512
# name: (source, frames, x range inside a cell, scale, anchor) ; anchor 'bottom' = origin at the ground line
FX = {
    'shockwave': ('shockwave', [0, 1, 2, 3], (0, 512), 0.76, 'bottom'),
    'wave': ('shockwave', [1, 2], (256, 512), 0.62, 'bottom'),
    'bark': ('bark_chunk', [0, 1, 2, 3], (0, 512), 0.5, 'center'),
    'grub_idle': ('grub_idle', [0, 1, 2, 3], (0, 512), 0.26, 'bottom'),
    'grub_crawl': ('grub_crawl', [0, 1, 2, 3], (0, 512), 0.26, 'bottom'),
    'grub_erupt': ('grub_erupt', [0, 1, 2, 3], (0, 512), 0.55, 'bottom'),
}

BOX = (-172, -62, -178, -58)   # watermark star: rows, cols from the bottom-right corner

def clean(src):
    raw = np.array(Image.open(D + f'fx_beetle_{src}.png').convert('RGB')).astype(float)
    unblend_star(raw, STAR, BOX)
    rgba = key_out(Image.fromarray(raw.astype(np.uint8)), 40)
    p = rgba[..., :3].astype(int)
    p[..., 1] = np.minimum(p[..., 1], np.maximum(p[..., 0], p[..., 2]) + 6)   # despill: nothing here is green
    rgba[..., :3] = p.astype(np.uint8)
    m = rgba[..., 3] > 20                                                       # stray specks
    lab, k = nd.label(m, structure=np.ones((3, 3)))
    if k:
        sizes = nd.sum(m, lab, range(1, k + 1))
        rgba[np.isin(lab, 1 + np.nonzero(sizes < 12)[0])] = 0
    return rgba

def build(name, src, idx, xr, s, anchor, rgba):
    cells = [rgba[:, i * CELL + xr[0]: i * CELL + xr[1]] for i in idx]
    ys, xs = np.nonzero(np.any([c[..., 3] > 20 for c in cells], 0))
    x0, y0, x1, y1 = max(0, xs.min() - 4), max(0, ys.min() - 4), xs.max() + 5, ys.max() + 5
    fw, fh = round((x1 - x0) * s), round((y1 - y0) * s)
    sheet = Image.new('RGBA', (fw * len(cells), fh))
    for i, c in enumerate(cells):
        part = Image.fromarray(np.ascontiguousarray(c[y0:y1, x0:x1])).convert('RGBa').resize((fw, fh), Image.LANCZOS)
        sheet.alpha_composite(part.convert('RGBA'), (i * fw, 0))
    sheet.save(f'{OUT}/fx_{name}.webp', 'WEBP', quality=75, method=6, alpha_quality=80)
    # ground FX: origin at the lowest opaque row of the first frame's base (the ground line)
    oy = 0.5
    if anchor == 'bottom':
        a = np.array(sheet)[..., 3] > 60
        rows = np.nonzero(a.any(1))[0]
        oy = round(float((rows.max() - 4) / fh), 4)
    return {'frames': len(cells), 'frameWidth': fw, 'frameHeight': fh, 'originX': 0.5, 'originY': oy}

STAR = star_template([D + f for f in sorted(os.listdir(D)) if f.startswith('fx_beetle_') and f.endswith('.png')], BOX)
cache = {}
fx = {}
for name, (src, idx, xr, s, anchor) in FX.items():
    if src not in cache: cache[src] = clean(src)
    fx[name] = build(name, src, idx, xr, s, anchor, cache[src])
# write only the "fx" block, one line per sheet, keeping the rest of the hand-laid manifest as it is
mf = f'{OUT}/manifest.json'
text = open(mf).read()
block = ',\n  "fx": {\n' + ',\n'.join(f'    "{n}": {json.dumps(v, separators=(", ", ": "))}' for n, v in fx.items()) + '\n  }'
text = re.sub(r',\n  "fx": \{.*?\n  \}', '', text, flags=re.S)
text = text.rstrip()[:-1].rstrip() + block + '\n}\n'
json.loads(text)
open(mf, 'w').write(text)
print(json.dumps(fx))
