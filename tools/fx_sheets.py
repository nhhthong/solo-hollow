# Boss 01 (beetle) FX sheets -> assets/bosses/beetle/fx_<name>.webp + the "fx" part of manifest.json.
# usage: python3 tools/fx_sheets.py <dir with fx_beetle_<name>.png> [out dir, default assets/bosses/beetle]
# Each source is 4 frames of 512x512 on a green screen. Keys it, removes green spill (no FX here is green),
# the watermark and stray specks, crops all frames to one shared box, scales to game size.
# "wave" is the travelling shockwave: the right-hand dust burst of shockwave frames 1-2.
import sys, json, os, re, warnings; sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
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

# The watermark is one semi-transparent white star at the same spot in every sheet. Estimate its alpha from
# the pixels that are plain key green in each sheet, then un-blend it (orig = (out - a*255) / (1 - a)) so
# the art under it comes back instead of a hole.
BOX = (-172, -62, -178, -58)   # rows, cols from the bottom-right corner

def star_alpha():
    ests = []
    for f in sorted(os.listdir(D)):
        if not (f.startswith('fx_beetle_') and f.endswith('.png')): continue
        a = np.array(Image.open(D + f).convert('RGB')).astype(float)
        bg = a[-60:, -60:].reshape(-1, 3).mean(0)
        b = a[BOX[0]:BOX[1], BOX[2]:BOX[3]]
        green = (b[..., 1] > 200) & (b[..., 0] < 180) & (b[..., 2] < 180)
        al = ((b[..., 0] - bg[0]) / (255 - bg[0]) + (b[..., 2] - bg[2]) / (255 - bg[2])) / 2
        ests.append(np.where(green, al, np.nan))
    with warnings.catch_warnings():
        warnings.simplefilter('ignore')
        e = np.nanmedian(ests, 0)
    m = np.nan_to_num(e) > 0.15
    lab, k = nd.label(m)
    star = lab == 1 + np.argmax(nd.sum(m, lab, range(1, k + 1)))
    ys, xs = np.nonzero(star)
    level = np.median(e[star])
    # pixels hidden by art in every sheet: take them from the star's 4-fold mirror images
    yy, xx = np.mgrid[:e.shape[0], :e.shape[1]]
    my = np.clip(np.round(2 * ys.mean() - yy).astype(int), 0, e.shape[0] - 1)
    mx = np.clip(np.round(2 * xs.mean() - xx).astype(int), 0, e.shape[1] - 1)
    star = nd.binary_fill_holes(star | star[my, xx] | star[yy, mx] | star[my, mx])
    a = np.where(star, level, 0.0)
    rim = (star & ~nd.binary_erosion(star)) | (nd.binary_dilation(star) & ~star & (np.nan_to_num(e) > 0.03))
    rim &= ~np.isnan(e)
    a[rim] = np.clip(e[rim], 0, level)                                          # soft anti-aliased edge
    return a

def clean(src):
    raw = np.array(Image.open(D + f'fx_beetle_{src}.png').convert('RGB')).astype(float)
    b = raw[BOX[0]:BOX[1], BOX[2]:BOX[3]]
    b[:] = np.clip((b - STAR[..., None] * 255) / (1 - STAR[..., None]), 0, 255)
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
    sheet.save(f'{OUT}/fx_{name}.webp', 'WEBP', quality=88, method=6, alpha_quality=90)
    # ground FX: origin at the lowest opaque row of the first frame's base (the ground line)
    oy = 0.5
    if anchor == 'bottom':
        a = np.array(sheet)[..., 3] > 60
        rows = np.nonzero(a.any(1))[0]
        oy = round(float((rows.max() - 4) / fh), 4)
    return {'frames': len(cells), 'frameWidth': fw, 'frameHeight': fh, 'originX': 0.5, 'originY': oy}

STAR = star_alpha()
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
