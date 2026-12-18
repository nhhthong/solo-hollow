# Shared helpers for the sprite tools: key out a flat green screen, find the pale head/mask blob,
# remove the generator's star watermark.
import warnings
import numpy as np
from PIL import Image
from scipy import ndimage as nd

def key_out(path, t0=25):
    src = path if isinstance(path, Image.Image) else Image.open(path)
    p = np.array(src.convert('RGB')).astype(float)
    H, W = p.shape[:2]
    corners = np.concatenate([p[:8, :8].reshape(-1, 3), p[:8, -8:].reshape(-1, 3), p[-8:, :8].reshape(-1, 3), p[-8:, -8:].reshape(-1, 3)])
    K = np.median(corners, 0)
    kd = K[1] - max(K[0], K[2])
    d = p[..., 1] - np.maximum(p[..., 0], p[..., 2])
    t = np.clip((d - t0) / (kd - t0), 0, 1)
    a = 1 - t
    fg = np.clip((p - t[..., None] * K) / np.maximum(a, 1e-3)[..., None], 0, 255)
    edge = a < 0.9
    fg[..., 1] = np.where(edge, np.minimum(fg[..., 1], np.maximum(fg[..., 0], fg[..., 2]) + 8), fg[..., 1])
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
def star_template(paths, box):
    ests = []
    for f in paths:
        a = np.array(Image.open(f).convert('RGB')).astype(float)
        bg = a[-60:, -60:].reshape(-1, 3).mean(0)
        b = a[box[0]:box[1], box[2]:box[3]]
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
