"""Slash and hit lights: pack a few textures of Kenney's Particle Pack (CC0) into assets/fx.webp, white on alpha.

Usage: python tools/slash_fx.py <folder with slash_02.png, star_07.png, ...>
The pack: https://kenney.nl/assets/particle-pack. Cell order = FX in src/fx.js.
"""
import sys
from pathlib import Path

from PIL import Image

CELL, COLS = 256, 4
# texture, turn (degrees, counter-clockwise), stretch the cropped shape over the whole cell (else keep its proportions)
CELLS = [
    ("slash_02", 90, True),    # crescent, bulging right
    ("slash_03", 0, True),     # its sharp edge
    ("twirl_03", 0, True),     # speed streaks behind it
    ("trace_01", 90, True),    # thin lens of light, lying flat
    ("star_08", 0, False),     # crossed rays
    ("star_07", 0, False),     # four-pointed star
    ("scorch_01", 0, False),   # burst
    ("circle_02", 0, False),   # ring
]


def cell(src, name, turn, stretch):
    alpha = Image.open(src / f"{name}.png").convert("RGBA").getchannel("A").rotate(turn)
    alpha = alpha.crop(alpha.point(lambda a: 255 if a > 6 else 0).getbbox())
    w, h = alpha.size
    k = (CELL - 4) / max(w, h)
    size = (CELL - 4, CELL - 4) if stretch else (round(w * k), round(h * k))
    alpha = alpha.resize(size, Image.LANCZOS)
    out = Image.new("L", (CELL, CELL))
    out.paste(alpha, ((CELL - size[0]) // 2, (CELL - size[1]) // 2))
    return out


def main():
    src = Path(sys.argv[1])
    alpha = Image.new("L", (CELL * COLS, CELL * (len(CELLS) // COLS)))
    for i, (name, turn, stretch) in enumerate(CELLS):
        alpha.paste(cell(src, name, turn, stretch), (i % COLS * CELL, i // COLS * CELL))
    sheet = Image.new("RGBA", alpha.size, (255, 255, 255, 0))
    sheet.putalpha(alpha)
    sheet.save(Path(__file__).parent.parent / "assets" / "fx.webp", quality=80, alpha_quality=85, method=6, exact=True)


if __name__ == "__main__":
    main()
