# Shared helpers for the sprite tools: key out a flat green or magenta screen, find the pale head/mask blob,
# remove the generator's star watermark, cut a sheet into frames; Folder: from a folder of magenta sheets to the game's files.
import warnings, glob, json, os
import numpy as np
from PIL import Image, ImageFilter
from scipy import ndimage as nd

def key_out(path, t0=25, screen='green'):
    src = path if isinstance(path, Image.Image) else Image.open(path)
    p = np.array(src.convert('RGB')).astype(float)
    H, W = p.shape[:2]
    corners = np.concatenate([p[:8, :8].reshape(-1, 3), p[:8, -8:].reshape(-1, 3), p[-8:, :8].reshape(-1, 3), p[-8:, -8:].reshape(-1, 3)])
    K = np.median(corners, 0)
    excess = (lambda c: c[..., 1] - np.maximum(c[..., 0], c[..., 2])) if screen == 'green' else (lambda c: np.minimum(c[..., 0], c[..., 2]) - c[..., 1])
    if screen == 'magenta': K = np.median(p[excess(p) > 150], 0)   # arena layers have art in their corners
    kd, d = excess(K), excess(p)
    t = np.clip((d - t0) / (kd - t0), 0, 1)
    a = 1 - t
    fg = np.clip((p - t[..., None] * K) / np.maximum(a, 1e-3)[..., None], 0, 255)
    edge = a < 0.9
    if screen == 'green': fg[..., 1] = np.where(edge, np.minimum(fg[..., 1], np.maximum(fg[..., 0], fg[..., 2]) + 8), fg[..., 1])
    else: fg[..., [0, 2]] -= np.maximum(excess(fg) - 6, 0)[..., None]   # all over: the screen's purple also bleeds into the outlines
    rgba = np.dstack([fg, a * 255]).astype(np.uint8)
    rgba[a < 0.02] = 0
    return rgba

def white_area(rgba):
    p = rgba[..., :3].astype(int)
    w = (p.min(-1) > 185) & (p.max(-1) - p.min(-1) < 40) & (rgba[..., 3] > 200)
    lab, k = nd.label(w)
    if k == 0: return 0, None
    sizes = nd.sum(w, lab, range(1, k + 1))
    j = int(np.argmax(sizes)) + 1
    return float(sizes[j - 1]), nd.center_of_mass(w, lab, j)

# The watermark is one semi-transparent white star at the same spot from the bottom-right corner of every
# image. star_template estimates its alpha from the pixels that are plain key green in each green-screen sheet;
# unblend_star then removes it (orig = (out - a*255) / (1 - a), premultiplied) so the art under it comes back.
def star_template(paths, box, screen='green'):
    ests = []
    for f in paths:
        a = np.array(Image.open(f).convert('RGB')).astype(float)
        bg = a[-60:, -60:].reshape(-1, 3).mean(0)
        b = a[box[0]:box[1], box[2]:box[3]]
        if screen == 'green':
            plain = (b[..., 1] > 200) & (b[..., 0] < 180) & (b[..., 2] < 180)
            al = ((b[..., 0] - bg[0]) / (255 - bg[0]) + (b[..., 2] - bg[2]) / (255 - bg[2])) / 2
        else:
            plain = (b[..., 0] > 200) & (b[..., 2] > 200) & (b[..., 1] < 180)
            al = (b[..., 1] - bg[1]) / (255 - bg[1])
        ests.append(np.where(plain, al, np.nan))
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

def unblend_star(img, a, box):
    """Remove the star (alpha map a at box) from an RGB or RGBA float/uint8 array, in place; returns it."""
    b = img[box[0]:box[1], box[2]:box[3]].astype(float)
    k = a[..., None]
    if b.shape[-1] == 4:
        al = b[..., 3:4] / 255
        na = np.clip((al - k) / (1 - k), 0, 1)
        rgb = np.clip((b[..., :3] * al - k * 255) / (1 - k) / np.maximum(na, 1e-3), 0, 255)
        b = np.concatenate([np.where(na > 0.02, rgb, 0), na * 255], -1)
    else:
        b = np.clip((b - k * 255) / (1 - k), 0, 255)
    img[box[0]:box[1], box[2]:box[3]] = b.astype(img.dtype)
    return img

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

def bbox(img, t=40):
    ys, xs = np.nonzero(img[..., 3] > t); return xs.min(), ys.min(), xs.max() + 1, ys.max() + 1

def grid(rgba, rows, cols):
    """The frames of a sheet, row by row."""
    H = rgba.shape[0]; out = []
    for r in range(rows):
        row = rgba.copy(); row[:r * H // rows] = 0; row[(r + 1) * H // rows:] = 0
        out.append(cells(row, cols))
    return out

def scaled(img, box, w, h):
    x0, y0, x1, y1 = box
    return Image.fromarray(np.ascontiguousarray(img[y0:y1, x0:x1])).convert('RGBa').resize((w, h), Image.LANCZOS).convert('RGBA')

save = lambda im, path: im.save(path, 'WEBP', quality=75, method=6, alpha_quality=80)
MAX_W = 4096                               # widest sheet (texture size limit)

class Folder:
    """The magenta-screen PNGs of one boss (made from documents/bosses/ASSET-PROMPTS.md), and where its art goes."""
    BOX = (-152, -88, -152, -88)           # the generator's star, from the bottom-right corner of every sheet

    def __init__(self, src, boss, out='assets'):
        self.src, self.boss, self.out, self.dir = src, boss, out, f'{out}/bosses/{boss}'
        os.makedirs(self.dir, exist_ok=True)
        self.star = star_template(sorted(glob.glob(f'{src}/*{boss}_*.png')), self.BOX, 'magenta')

    def unstarred(self, name):
        return unblend_star(np.array(Image.open(f'{self.src}/{name}.png').convert('RGB')).astype(float), self.star, self.BOX)

    def screen(self, name):
        return key_out(Image.fromarray(self.unstarred(name).astype(np.uint8)), 40, 'magenta')

    def pack(self, placed):
        """placed: sheet -> [(image, x, y) from (body centre, floor line)]. Saves the sheets, all with one frame size."""
        every = [f for fr in placed.values() for f in fr]
        half = max(max(-x, x + im.width) for im, x, _ in every)
        base = 3 - min(y for _, _, y in every)
        fw, fh = 2 * (half + 3), base + max(0, max(y + im.height for im, _, y in every)) + 3
        for n, fr in placed.items():
            cols = min(len(fr), MAX_W // fw)
            sheet = Image.new('RGBA', (fw * cols, fh * -(-len(fr) // cols)))
            for i, (im, x, y) in enumerate(fr):
                sheet.alpha_composite(im, ((i % cols) * fw + fw // 2 + x, (i // cols) * fh + base + y))
            save(sheet, f'{self.dir}/{n}.webp')
        print('frame', fw, fh, 'floor line', base)
        return {n: len(fr) for n, fr in placed.items()}, fw, fh, base

    def fx(self, specs):
        """specs: name -> (file, columns, frames, scale from: ('w'|'h', game px of the widest or tallest frame), anchor, flip?);
        anchor: 'center', 'bottom', 'strip' or the origin's height (0..1)."""
        out = {}
        for name, (src, n, idx, (dim, px), anchor, *flip) in specs.items():
            cs = [cells(specks(self.screen(src)), n)[i] for i in idx]
            if flip: cs = [c[:, ::-1] for c in cs]
            bs = [bbox(c, 20) for c in cs]; w0 = max(b[2] - b[0] for b in bs); y0, y1 = min(b[1] for b in bs), max(b[3] for b in bs)
            if anchor == 'strip': bs[0] = (bs[0][0] + 6, y0, bs[0][2] - 6, y1); w0 -= 12   # cut square: it is stretched to length
            s = px / (w0 if dim == 'w' else y1 - y0); fw, fh = round(w0 * s) + (0 if anchor == 'strip' else 4), round((y1 - y0) * s) + 4
            sheet = Image.new('RGBA', (fw * len(cs), fh))
            for i, (c, (x0, _, x1, _)) in enumerate(zip(cs, bs)):
                w = min(fw, round((x1 - x0) * s))
                sheet.alpha_composite(scaled(c, (x0, y0, x1, y1), w, fh - 4), (i * fw + (fw - w) // 2, 2))
            save(sheet, f'{self.dir}/fx_{name}.webp')
            out[name] = {'frames': len(cs), 'frameWidth': fw, 'frameHeight': fh, 'originX': 0.5, 'originY': {'bottom': round((fh - 4) / fh, 4), 'center': 0.5, 'strip': 0.5}.get(anchor, anchor)}
        return out

    def manifest(self, packed, anims, fx, marks=None):
        """anims: name -> (sheet, rate, repeat, start?, end?)."""
        sheets, fw, fh, base = packed
        def anim(sheet, rate, repeat, *span):
            return {'sheet': sheet, **dict(zip(('start', 'end'), span)), 'rate': rate, 'repeat': repeat}
        line = lambda d: json.dumps(d, separators=(', ', ': '))
        block = lambda d: '{\n' + ',\n'.join(f'    "{k}": {line(v)}' for k, v in d.items()) + '\n  }'
        open(f'{self.dir}/manifest.json', 'w').write(
            f'{{\n  "id": "{self.boss}",\n  "frameWidth": {fw},\n  "frameHeight": {fh},\n  "originX": 0.5,\n  "originY": {round(base / fh, 4)},\n'
            + f'  "sheets": {line(sheets)},\n  "anims": {block({k: anim(*a) for k, a in anims.items()})},\n  "fx": {block(fx)}'
            + (f',\n  "marks": {block(marks)}' if marks else '') + '\n}\n')

    def arena(self, src, name, crop={}):
        """The 4 arena layers <src>_* -> bg/<name>_*, sized like the room's (logic.js LAYERS). crop: layer -> 2:1 box of the source to use (default all of it)."""
        for layer, size, blur in (('back', (1728, 864), 1.0), ('mid', (1728, 864), 0.6), ('floor', (2160, 1080), 0), ('frame', (1440, 720), 0)):
            im = Image.fromarray(self.unstarred(f'{src}_back').astype(np.uint8)) if layer == 'back' else Image.fromarray(self.screen(f'{src}_{layer}')).convert('RGBa')
            if layer in crop: im = im.crop(crop[layer])
            im = im.resize(size, Image.LANCZOS)
            if blur: im = im.filter(ImageFilter.GaussianBlur(blur))
            if layer != 'back': im = im.convert('RGBA')
            save(im, f'{self.out}/bg/{name}_{layer}.webp')
            if layer == 'floor':
                al = np.array(im)[..., 3]
                print('floor top edge (px of the 1080-tall layer):', int(np.median(np.argmax(al > 160, 0))))
