# Boss 05 (firefly) body sheets, FX, manifest.json -> assets/bosses/firefly/, and its arena (Abyss Cathedral) -> assets/bg/abyss_*.webp.
# usage: python3 tools/firefly_sheets.py <dir> [assets dir, default assets]
# <dir> holds the magenta-screen PNGs made from documents/bosses/ASSET-PROMPTS.md: firefly_*, fx_firefly_*, eerie_insectoid_cathedral_abyss_*.
# The lamp is drawn dark. Its lit shape goes to fx_lamp (one frame per body frame, pale, tinted in the game), and manifest.marks
# says where the lamp ([x, y, its frame]) and the two eyes are in every frame, from the origin, facing right. Dead, she needs neither.
import sys, os; sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from sheet_key import *
from scipy.spatial import Delaunay
F = Folder(sys.argv[1], 'firefly', *sys.argv[2:3])

# ---- body anims. Every sheet is drawn at its own scale; the coral rim of the hood, the same size in all of them, sets it.
RIM = 112                                  # rim width in game px: she is about 230 px from lamp to mask
RIM_AT = (44, -78)                         # where frame 0's rim sits, from (body centre, hitbox bottom); the others keep their place in the sheet
SHEETS = {  # name: (rows, columns, rim in source px, frames lined up by their own rim, first frame lying on the floor)
    'hover': (1, 6, 113, (), 99), 'fly': (1, 4, 166, (), 99), 'cast': (1, 4, 165, (), 99), 'release': (1, 4, 174, (), 99),
    'dash': (1, 4, 161, (2, 3), 99), 'devour': (1, 4, 181, (), 99), 'flare': (1, 6, 111, (), 99), 'fall': (1, 4, 156, (), 1),
    'transform': (1, 6, 116, (5,), 99), 'death': (2, 4, 148, (), 3),
}
LAMP = 84                                  # frame size of fx_lamp

def rim(img):
    r, g, b = (img[..., i].astype(int) for i in range(3))
    ys, xs = np.nonzero((img[..., 3] > 200) & (r > 150) & (r - g > 60) & (r - b > 60))
    return xs.mean(), ys.mean()

def blob(m):
    lab, k = nd.label(m)
    return lab == 1 + np.argmax(nd.sum(m, lab, range(1, k + 1))) if k else m

def lamp(img):
    """The lamp's plates and the thin lines between them, without the wing in front."""
    r, g, b = (img[..., i].astype(int) for i in range(3))
    plates = (img[..., 3] > 200) & (abs(r - g) < 16) & (g - b >= 2) & (g - b < 30) & (g > 95) & (g < 185)
    near = blob(nd.binary_dilation(nd.binary_opening(plates, iterations=2), iterations=4))
    return nd.binary_closing(near & plates, iterations=3)

def eyes(img):
    """Centres of the two holes of the mask, or none when it is covered."""
    r, b = img[..., 0].astype(int), img[..., 2].astype(int)
    mask = blob(nd.binary_opening((img[..., 3] > 200) & (r > 225) & (r - b > 8) & (r - b < 45)))
    ys, xs = np.nonzero(mask); yy, xx = np.mgrid[:mask.shape[0], :mask.shape[1]]
    hull = Delaunay(np.c_[xs, ys]).find_simplex(np.c_[xx.ravel(), yy.ravel()]).reshape(mask.shape) >= 0   # the far eye is open to the side
    holes = nd.binary_opening(hull & (r < 60) & (yy < ys.min() + 0.72 * np.ptp(ys)))   # not the mouth
    lab, k = nd.label(holes); sizes = nd.sum(holes, lab, range(1, k + 1)) if k else []
    two = [i + 1 for i in np.argsort(sizes)[::-1][:2] if sizes[i] > 25]
    return sorted((x, y) for y, x in nd.center_of_mass(holes, lab, two)) if len(two) == 2 else []

placed, lamps, marks = {}, [], {}
for n, (rows, cols, width, own_rim, floor) in SHEETS.items():
    s = RIM / width; placed[n] = []
    for r, row in enumerate(grid(F.screen(f'firefly_{n}'), rows, cols)):
        for c, img in enumerate(row):
            i = r * cols + c; img = specks(img, 400); cell = c * img.shape[1] / cols
            if i == 0: at0 = rim(img)
            ax, ay = rim(img) if i in own_rim else (at0[0] + cell, at0[1])          # the source point that goes to RIM_AT
            box = x0, y0, x1, y1 = bbox(img, 8)
            if i >= floor: ay = y1 + RIM_AT[1] / s
            X, Y = (lambda x: round((x - ax) * s + RIM_AT[0])), (lambda y: round((y - ay) * s + RIM_AT[1]))
            placed[n].append((scaled(img, box, round((x1 - x0) * s), round((y1 - y0) * s)), X(x0), Y(y0)))
            if n == 'death': continue
            # the lamp: plates to near white, the lines between them stay dark
            m = lamp(img); lx0, ly0, lx1, ly1 = (v + d for v, d in zip((np.nonzero(m)[1].min(), np.nonzero(m)[0].min(), np.nonzero(m)[1].max() + 1, np.nonzero(m)[0].max() + 1), (-2, -2, 2, 2)))
            lit = np.clip(img[..., :3].mean(-1) / 150, 0, 1)[..., None] * 255
            part = scaled(np.dstack([lit.repeat(3, -1), nd.gaussian_filter(m.astype(float), 1) * 255]).astype(np.uint8), (lx0, ly0, lx1, ly1), round((lx1 - lx0) * s), round((ly1 - ly0) * s))
            cx, cy = X((lx0 + lx1) / 2), Y((ly0 + ly1) / 2)
            marks.setdefault(n, []).append({'lamp': [cx, cy, len(lamps)], **({'eyes': [[X(x), Y(y)] for x, y in e]} if (e := eyes(img)) else {})})
            lamps.append(part)
packed = F.pack(placed)

FX = {  # the motes came out facing left; a lure hangs from a thread: its bead is below the middle
    'mote': ('fx_firefly_mote', 2, range(2), ('w', 50), 'center', 'flip'),
    'lure': ('fx_firefly_lure', 4, [0, 1], ('h', 74), 0.6), 'lure_armed': ('fx_firefly_lure', 4, [2], ('h', 74), 0.6),
    'lure_break': ('fx_firefly_lure', 4, [3], ('h', 96), 'center'),
    'worm': ('fx_firefly_worm', 6, range(4), ('w', 72), 'bottom'), 'worm_latched': ('fx_firefly_worm', 6, [4, 5], ('h', 46), 'center'),
    'blood': ('fx_firefly_blood', 4, range(4), ('w', 200), 'center'),
}
fx = F.fx(FX)
sheet = Image.new('RGBA', (LAMP * len(lamps), max(im.height for im in lamps)))
for i, im in enumerate(lamps): sheet.alpha_composite(im, (i * LAMP + (LAMP - im.width) // 2, (sheet.height - im.height) // 2))
save(sheet, f'{F.dir}/fx_lamp.webp')
fx['lamp'] = {'frames': len(lamps), 'frameWidth': LAMP, 'frameHeight': sheet.height, 'originX': 0.5, 'originY': 0.5}
print('widest lamp', max(im.width for im in lamps), 'frames without eyes', [(n, i) for n, ms in marks.items() for i, m in enumerate(ms) if 'eyes' not in m])

ANIMS = {
    'hover': ('hover', 10, -1), 'fly': ('fly', 12, -1),
    'cast_windup': ('cast', 6, 0, 0, 1), 'cast': ('cast', 6, 0, 2, 3), 'release': ('release', 6, 0),
    'dash_windup': ('dash', 8, 0, 0, 1), 'dash': ('dash', 14, -1, 2, 3), 'devour': ('devour', 12, -1),
    'flare_curl': ('flare', 5, 0, 0, 2), 'flare': ('flare', 10, 0, 3, 5),
    'stagger_fall': ('fall', 1, 0, 0, 0), 'stagger_land': ('fall', 1, 0, 1, 1), 'exhausted': ('fall', 3, -1, 2, 3),
    'transform': ('transform', 6, 0), 'death': ('death', 8, 0),
}
F.manifest(packed, ANIMS, fx, marks)
LOW = (0, 84, 1344, 756)                   # the sheets are 16:9; the frame is cut closer, so its rocks and spikes leave the fighters in sight
F.arena('eerie_insectoid_cathedral_abyss', 'abyss', {'back': LOW, 'mid': LOW, 'floor': LOW, 'frame': (72, 56, 1272, 656)})
