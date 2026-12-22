# Boss 03 (frog) body sheets, FX, manifest.json -> assets/bosses/frog/, and its arena (Rain Shrine) -> assets/bg/shrine_*.webp.
# usage: python3 tools/frog_sheets.py <dir> [assets dir, default assets]
# <dir> holds the magenta-screen PNGs made from documents/bosses/ASSET-PROMPTS.md: frog_*, fx_frog_*, shrine_*.
import sys, os; sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from sheet_key import *
F = Folder(sys.argv[1], 'frog', *sys.argv[2:3])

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
    rgba = F.screen(name)
    if name == 'frog_tongue': rgba[:, TONGUE_CUT] = 0   # frame 2's blade touches frame 1's cape
    return [[specks(f, 900) for f in row] for row in grid(rgba, rows, cols)]

placed = {}                                # every frame scaled, relative to (body centre, floor line)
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
    placed[n] = [f for i, f in enumerate(out) if (n, i) not in UNUSED]
packed = F.pack(placed)

FX = {
    'tongue': ('fx_frog_tongue', 2, [0], ('h', 46), 'center'), 'tongue_body': ('fx_frog_tongue', 2, [1], ('h', 30), 'strip'),
    'drop': ('fx_frog_water', 4, [0], ('h', 34), 'center'), 'splash': ('fx_frog_water', 4, [1, 2, 3], ('w', 90), 'bottom'),
    'sound': ('fx_frog_sound', 4, range(4), ('h', 130), 'bottom'),
    'glob': ('fx_frog_poison', 4, [0, 1], ('w', 62), 'center'), 'puddle': ('fx_frog_poison', 4, [2, 3], ('w', 210), 'bottom'),
}

ANIMS = {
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
F.manifest(packed, ANIMS, F.fx(FX))
F.arena('shrine', 'shrine')
