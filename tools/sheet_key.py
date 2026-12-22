# Shared helpers for the sprite tools: key out a flat green or magenta screen, find the pale head/mask blob,
# remove the generator's star watermark, cut a sheet into frames.
import warnings
import numpy as np
from PIL import Image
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
