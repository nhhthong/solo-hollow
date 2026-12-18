"""Turn green-screen knight sheets into game sprite sheets.

Usage: python3 tools/knight_sheets.py SRC_DIR [OUT_DIR=assets]

SRC_DIR holds ant_knight_{idle,attack,block,jump}.png: 6 frames side by side
on a green key. Each sheet is keyed to alpha, each frame is cut by connected
parts (a spear tip may cross into the next cell), then scaled and placed into
260x300 frames so it lines up with the current sheet in OUT_DIR (same height,
feet on the same baseline). Needs Pillow, numpy and scipy.
"""
import json, sys
import numpy as np
from PIL import Image
from scipy import ndimage as nd

KEY = np.array([16, 240, 14], float)
FW, FH, N = 260, 300, 6


def key_out(path):
    p = np.array(Image.open(path).convert('RGB')).astype(float)
    d = p[..., 1] - np.maximum(p[..., 0], p[..., 2])  # green excess: key ~226, art <20
    t = np.clip((d - 25) / (226 - 25), 0, 1)
    a = 1 - t
    fg = np.clip((p - t[..., None] * KEY) / np.maximum(a, 1e-3)[..., None], 0, 255)
    edge = a < 0.9  # despill what is left on soft edges
    fg[..., 1] = np.where(edge, np.minimum(fg[..., 1], np.maximum(fg[..., 0], fg[..., 2]) + 8), fg[..., 1])
    rgba = np.dstack([fg, a * 255]).astype(np.uint8)
    rgba[a < 0.02] = 0
    return rgba


def frames(rgba):
    cw = rgba.shape[1] / N
    m = rgba[..., 3] > 25
    lab, k = nd.label(m, structure=np.ones((3, 3)))
    idx = range(1, k + 1)
    sizes = nd.sum(m, lab, idx)
    cells = [min(N - 1, int(c[1] // cw)) for c in nd.center_of_mass(m, lab, idx)]
    out = []
    for i in range(N):
        ids = [j + 1 for j in range(k) if cells[j] == i and sizes[j] >= 6]
        img = rgba.copy()
        img[~nd.binary_dilation(np.isin(lab, ids), iterations=2)] = 0
        ys, xs = np.nonzero(img[..., 3] > 40)
        out.append((img, xs - i * cw, ys, i * cw))
    return out


def fit(fr, ref):
    """Scale and offset that put the new frames where the reference frames are."""
    s, dx, dy = [], [], []
    for i, (_, xs, ys, _) in enumerate(fr):
        oy, ox = np.nonzero(ref[:, i * FW:(i + 1) * FW])
        s.append((oy.max() - oy.min()) / (ys.max() - ys.min()))
    s = float(np.median(s))
    for i, (_, xs, ys, _) in enumerate(fr):
        oy, ox = np.nonzero(ref[:, i * FW:(i + 1) * FW])
        dx += [ox.min() - s * xs.min(), ox.max() - s * xs.max()]
        dy.append(oy.max() - s * ys.max())
    return s, float(np.median(dx)), float(np.median(dy))


def build(src, out):
    report = {}
    for n in ['idle', 'attack', 'block', 'jump']:
        fr = frames(key_out(f'{src}/ant_knight_{n}.png'))
        ref = np.array(Image.open(f'{out}/{n}.webp'))[..., 3] > 40
        s, dx, dy = fit(fr, ref)
        sheet = Image.new('RGBA', (FW * N, FH))
        for i, (img, xs, ys, cx) in enumerate(fr):
            x0, y0 = max(int(xs.min() + cx) - 4, 0), max(int(ys.min()) - 4, 0)
            x1, y1 = int(xs.max() + cx) + 5, int(ys.max()) + 5
            part = Image.fromarray(img[y0:y1, x0:x1]).convert('RGBa')
            w, h = round((x1 - x0) * s), round((y1 - y0) * s)
            part = part.resize((w, h), Image.LANCZOS).convert('RGBA')
            pad = Image.new('RGBA', (FW + 2 * w, FH + 2 * h))
            pad.alpha_composite(part, (round(s * (x0 - cx) + dx) + w, round(s * y0 + dy) + h))
            sheet.alpha_composite(pad.crop((w, h, w + FW, h + FH)), (i * FW, 0))
        sheet.save(f'{out}/{n}.webp', 'WEBP', quality=85, method=6, alpha_quality=85)
        report[n] = {'scale': round(s, 4), 'dx': round(dx, 1), 'dy': round(dy, 1)}
    print(json.dumps(report))


if __name__ == '__main__':
    build(sys.argv[1], sys.argv[2] if len(sys.argv) > 2 else 'assets')
