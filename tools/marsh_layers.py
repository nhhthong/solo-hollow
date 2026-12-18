# Boss 02 arena (Drowned Marsh) layers -> assets/bg/marsh_{back,mid,floor,frame}.webp, sized like the default
# layers (logic.js LAYERS). Removes the generator's star (its alpha comes from the green-screen sprite sheets),
# bakes a light blur into back/mid and prints the floor's top edge for ARENA_LAYERS.horsefly.
# usage: python3 tools/marsh_layers.py <arena dir with 01..04 png> <dir with green-screen sheets> [out dir, default assets/bg]
import sys, os, glob; sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from sheet_key import *
from PIL import ImageFilter
A, G = sys.argv[1].rstrip('/') + '/', sys.argv[2].rstrip('/') + '/'
OUT = sys.argv[3] if len(sys.argv) > 3 else 'assets/bg'
BOX = (-152, -88, -152, -88)
STAR = star_template(sorted(glob.glob(G + '*.png')), BOX)
LAYERS = {  # name: (source, size, blur)
    'back': ('01_Background', (1728, 864), 1.4),
    'mid': ('02_Midground', (1728, 864), 0.8),
    'floor': ('03_Fixed_Frame_San_Tien_Canh', (2160, 1080), 0),
    'frame': ('04_Fixed_Frame_Khung_Vien', (1440, 720), 0),
}
for name, (src, size, blur) in LAYERS.items():
    a = unblend_star(np.array(Image.open(A + src + '.png').convert('RGBA')).astype(float), STAR, BOX)
    a[a[..., 3] < 3] = 0
    im = Image.fromarray(a.astype(np.uint8)).convert('RGBa').resize(size, Image.LANCZOS)
    if blur: im = im.filter(ImageFilter.GaussianBlur(blur))
    im = im.convert('RGBA')
    if name == 'back': im = im.convert('RGB')
    im.save(f'{OUT}/marsh_{name}.webp', 'WEBP', quality=75, method=6, alpha_quality=80)
    if name == 'floor':  # walkable top edge: median over columns of the first mostly opaque row
        al = np.array(im)[..., 3]
        tops = [np.argmax(al[:, x] > 160) for x in range(0, al.shape[1], 4) if (al[:, x] > 160).any()]
        print('floor top edge (px of the 1080-tall layer):', int(np.median(tops)), 'p10', int(np.percentile(tops, 10)), 'p90', int(np.percentile(tops, 90)))
