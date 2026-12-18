# Shared helpers for the sprite tools: key out a flat green screen, find the pale head/mask blob.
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
