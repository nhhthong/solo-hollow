# Boss 03 (frog) body sheets, FX, manifest.json -> assets/bosses/frog/, and its arena (Rain Shrine) -> assets/bg/shrine_*.webp.
# usage: python3 tools/frog_sheets.py <dir> [assets dir, default assets]
# <dir> holds the magenta-screen PNGs made from documents/bosses/ASSET-PROMPTS.md: frog_*, fx_frog_*, shrine_*.
import sys, os, json, glob; sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from sheet_key import *
from PIL import ImageFilter
D = sys.argv[1].rstrip('/') + '/'
OUT = sys.argv[2] if len(sys.argv) > 2 else 'assets'
BOSS = f'{OUT}/bosses/frog'
os.makedirs(BOSS, exist_ok=True)
BOX = (-152, -88, -152, -88)               # the generator's star, from the bottom-right corner of every sheet
STAR = star_template(sorted(glob.glob(D + '*frog_*.png')), BOX, 'magenta')
MAX_W = 4096
save = lambda im, path: im.save(path, 'WEBP', quality=75, method=6, alpha_quality=80)

def unstarred(name):
    return unblend_star(np.array(Image.open(f'{D}{name}.png').convert('RGB')).astype(float), STAR, BOX)

def screen(name):
    return key_out(Image.fromarray(unstarred(name).astype(np.uint8)), 40, 'magenta')

def scaled(img, box, w, h):
    x0, y0, x1, y1 = box
    return Image.fromarray(np.ascontiguousarray(img[y0:y1, x0:x1])).convert('RGBa').resize((w, h), Image.LANCZOS).convert('RGBA')

# ---- body anims. Every sheet is drawn at its own scale; the hat's brim, the same size in all of them, sets it.
HAT = 190                                  # brim in game px: the frog stands about 240 px tall with its hat
SHEETS = {  # cling: a narrower hat, so its size comes from the body. name: (rows, columns, brim in source px, where each frame sits: 'sheet' = the sheet row's lowest foot on the
            # floor line, 'own' = the frame's own lowest point, 'top' = its feet on the ceiling)
    'idle': (1, 6, 320, 'sheet'), 'hop': (1, 4, 336, 'sheet'), 'iaido': (1, 6, 182, 'sheet'), 'resheathe': (1, 4, 299, 'sheet'),
    'tongue': (1, 6, 197, 'sheet'), 'leap': (1, 6, 205, 'own'), 'land': (1, 4, 303, 'sheet'), 'stance': (1, 4, 309, 'sheet'),
    'counter': (1, 4, 237, 'sheet'), 'bite': (1, 4, 299, 'sheet'), 'combo': (2, 4, 255, 'sheet'), 'croak': (2, 4, 257, 'sheet'),
    'cling': (1, 6, 222, 'own own top top top top'), 'transform': (1, 6, 218, 'sheet'), 'stagger': (1, 4, 288, 'sheet'),
    'death': (2, 4, 240, 'sheet'),
}
TONGUE_CUT = 252
UNUSED = {('iaido', 0), ('cling', 2), ('cling', 3)}   # iaido's first frame has the sword already out; it hangs only to spit
IDLE_X = 1.22                              # the idle sheet came out squeezed: its face and hat are this much narrower
BODY_H = 190                               # the boss's hitbox (defs/frog.js): hanging, its feet are this far above the floor line

def body_x(img):
    """x of the body's centre: straw, trousers and skin; not the red scarf, the steel or the black scabbard."""
    p = img[..., :3].astype(int); r, g, b = p[..., 0], p[..., 1], p[..., 2]
    straw = (r > 150) & (r - b > 60) & (g > 110); skin = (g - r > 20) & (g - b > 20)
    return np.nonzero((img[..., 3] > 150) & (straw | skin))[1].mean()

def frames(name, rows, cols):
    """Per grid row, its frames; loose bits (motion lines, drips) dropped."""
    rgba = screen(name); H = rgba.shape[0]
    if name == 'frog_tongue': rgba[:, TONGUE_CUT] = 0   # frame 2's blade touches frame 1's cape
    out = []
    for r in range(rows):
        row = rgba.copy(); row[:r * H // rows] = 0; row[(r + 1) * H // rows:] = 0
        out.append([specks(f, 900) for f in cells(row, cols)])
    return out

placed, half, top, bottom = {}, 0, 0, 0    # every frame scaled, relative to (body centre, floor line)
for n, (rows, cols, brim, anchor) in SHEETS.items():
    s, sx = HAT / brim, IDLE_X if n == 'idle' else 1
    anchors = (anchor.split() * 99)[:rows * cols]
    out = []
    for r, fr in enumerate(frames(f'frog_{n}', rows, cols)):
        low = max(bbox(f)[3] for f in fr)
        for c, img in enumerate(fr):
            x0, y0, x1, y1 = bbox(img, 8); a = anchors[r * cols + c]
            w, h = round((x1 - x0) * s * sx), round((y1 - y0) * s)
            dx = round((x0 - body_x(img)) * s * sx)
            dy = {'sheet': round((y0 - low) * s), 'own': -h, 'top': -BODY_H}[a]
            out.append((scaled(img, (x0, y0, x1, y1), w, h), dx, dy))
            half = max(half, -dx, dx + w); top = min(top, dy); bottom = max(bottom, dy + h)
    placed[n] = [f for i, f in enumerate(out) if (n, i) not in UNUSED]
FW, BASE = 2 * (half + 3), 3 - top; FH = BASE + bottom + 3
sheets = {}
for n, fr in placed.items():
    cols = min(len(fr), MAX_W // FW); rows = -(-len(fr) // cols)
    sheet = Image.new('RGBA', (FW * cols, FH * rows))
    for i, (part, dx, dy) in enumerate(fr):
        sheet.alpha_composite(part, ((i % cols) * FW + FW // 2 + dx, (i // cols) * FH + BASE + dy))
    save(sheet, f'{BOSS}/{n}.webp')
    sheets[n] = len(fr)

# ---- FX: name: (file, columns, frames, scale from: ('w'|'h', game px of the widest or tallest frame), anchor)
FX = {
    'tongue': ('fx_frog_tongue', 2, [0], ('h', 46), 'center'), 'tongue_body': ('fx_frog_tongue', 2, [1], ('h', 30), 'center'),
    'drop': ('fx_frog_water', 4, [0], ('h', 34), 'center'), 'splash': ('fx_frog_water', 4, [1, 2, 3], ('w', 90), 'bottom'),
    'sound': ('fx_frog_sound', 4, range(4), ('h', 130), 'bottom'),
    'glob': ('fx_frog_poison', 4, [0, 1], ('w', 62), 'center'), 'puddle': ('fx_frog_poison', 4, [2, 3], ('w', 210), 'bottom'),
}
fx = {}
for name, (src, n, idx, (dim, px), anchor) in FX.items():
    cs = [cells(specks(screen(src)), n)[i] for i in idx]
    bs = [bbox(c, 20) for c in cs]; w0 = max(b[2] - b[0] for b in bs); y0, y1 = min(b[1] for b in bs), max(b[3] for b in bs)
    if name == 'tongue_body': bs[0] = (bs[0][0] + 6, y0, bs[0][2] - 6, y1); w0 -= 12   # cut square: it is stretched to length
    s = px / (w0 if dim == 'w' else y1 - y0); fw, fh = round(w0 * s) + (0 if name == 'tongue_body' else 4), round((y1 - y0) * s) + 4
    sheet = Image.new('RGBA', (fw * len(cs), fh))
    for i, (c, (x0, _, x1, _)) in enumerate(zip(cs, bs)):
        w = min(fw, round((x1 - x0) * s))
        sheet.alpha_composite(scaled(c, (x0, y0, x1, y1), w, fh - 4), (i * fw + (fw - w) // 2, 2))
    save(sheet, f'{BOSS}/fx_{name}.webp')
    fx[name] = {'frames': len(cs), 'frameWidth': fw, 'frameHeight': fh, 'originX': 0.5, 'originY': 0.5 if anchor == 'center' else round((fh - 4) / fh, 4)}

ANIMS = {  # name: (sheet, rate, repeat, start?, end?)
    'idle': ('idle', 7, -1), 'hop': ('hop', 8, -1),
    'sheathe_crouch': ('iaido', 6, 0, 0, 1), 'blade_glint': ('iaido', 1, 0, 2, 2), 'iaido_dash': ('iaido', 12, 0, 3, 4), 'resheathe': ('resheathe', 5, 0),
    'tongue_windup': ('tongue', 8, 0, 0, 1), 'tongue_out': ('tongue', 14, 0, 2, 3), 'tongue_pull': ('tongue', 8, -1, 4, 5),
    'leap_crouch': ('leap', 8, 0, 0, 1), 'leap_air': ('leap', 5, 0, 2, 3), 'plunge': ('leap', 14, 0, 4, 5), 'land': ('land', 7, 0),
    'still_stance': ('stance', 6, -1), 'counter_slash': ('counter', 18, 0), 'ambush_bite': ('bite', 14, 0),
    'combo_1_windup': ('combo', 1, 0, 0, 0), 'combo_1': ('combo', 1, 0, 1, 1), 'combo_2_windup': ('combo', 1, 0, 2, 2), 'combo_2': ('combo', 1, 0, 3, 3),
    'combo_3_windup': ('combo', 1, 0, 4, 4), 'combo_3': ('combo', 1, 0, 5, 5), 'sword_stuck': ('combo', 4, -1, 6, 7),
    'croak_inflate': ('croak', 3.6, 0, 0, 3), 'croak_burst': ('croak', 14, -1, 4, 5), 'sac_pop_stun': ('croak', 4, -1, 6, 7),
    'wall_cling': ('cling', 5, -1, 0, 1), 'spit': ('cling', 10, -1, 2, 3),
    'transform': ('transform', 6, 0), 'stagger': ('stagger', 5, -1), 'death': ('death', 8, 0),
}
def anim(a):
    d = {'sheet': a[0]}
    if len(a) > 3: d['start'], d['end'] = a[3], a[4]
    return {**d, 'rate': a[1], 'repeat': a[2]}
line = lambda d: json.dumps(d, separators=(', ', ': '))
block = lambda d: '{\n' + ',\n'.join(f'    "{k}": {line(v)}' for k, v in d.items()) + '\n  }'
open(f'{BOSS}/manifest.json', 'w').write(
    '{\n  "id": "frog",\n' + f'  "frameWidth": {FW},\n  "frameHeight": {FH},\n  "originX": 0.5,\n  "originY": {round(BASE / FH, 4)},\n'
    + f'  "sheets": {line(sheets)},\n  "anims": {block({k: anim(a) for k, a in ANIMS.items()})},\n  "fx": {block(fx)}\n}}\n')
print('frame', FW, FH, 'floor line', BASE)

# ---- arena layers, sized like the room's (logic.js LAYERS)
for name, size, blur in (('back', (1728, 864), 1.0), ('mid', (1728, 864), 0.6), ('floor', (2160, 1080), 0), ('frame', (1440, 720), 0)):
    im = Image.fromarray(unstarred('shrine_back').astype(np.uint8)) if name == 'back' else Image.fromarray(screen('shrine_' + name)).convert('RGBa')
    im = im.resize(size, Image.LANCZOS)
    if blur: im = im.filter(ImageFilter.GaussianBlur(blur))
    if name != 'back': im = im.convert('RGBA')
    save(im, f'{OUT}/bg/shrine_{name}.webp')
    if name == 'floor':
        al = np.array(im)[..., 3]
        print('floor top edge (px of the 1080-tall layer):', int(np.median(np.argmax(al > 160, 0))))
