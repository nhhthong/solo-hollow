# Art pipeline

Every image in the game is WebP, 6.9 MB in all. The page loads about 1 MB of it; each boss's share loads with its first fight. Knight sheets are saved at quality 85 (alpha 85); boss, FX and arena sheets at quality 75 (alpha 80). The scripts in `tools/` save with these settings and need Python with Pillow, numpy and scipy.

## Lights

`assets/fx.webp` packs 6 textures of [Kenney's Particle Pack](https://kenney.nl/assets/particle-pack) (CC0, 1.1), white on alpha, 256 px each. `python tools/slash_fx.py <folder with the pack's PNGs>` rebuilds it; the cell order is `FX` in `src/fx.js`.

## Rebuild a sheet

| Script | Input folder holds | Writes |
|---|---|---|
| `tools/knight_sheets.py` | `ant_knight_{idle,attack,block,jump}.png` | `assets/` |
| `tools/knight_anims.py` | `ant_knight_{run,land,hurt,stunned,grabbed,death}.png` | `assets/` |
| `tools/boss_sheets.py` | `boss_*.png` | `assets/bosses/beetle/` |
| `tools/fx_sheets.py` | `fx_beetle_*.png` | `assets/bosses/beetle/fx_*.webp` |
| `tools/horsefly_sheets.py` | `horsefly_idle_hover.png`, `horsefly_fly.png`, `full_sheet_v1.png`, `fx_*.png` | `assets/bosses/horsefly/` |
| `tools/marsh_layers.py` | two folders: arena, sprites | `assets/bg/marsh_*.webp` |
| `tools/frog_sheets.py` | `frog_*.png`, `fx_frog_*.png`, `shrine_*.png`, on a magenta screen | `assets/bosses/frog/`, `assets/bg/shrine_*.webp` |
| `tools/firefly_sheets.py` | `firefly_*.png`, `fx_firefly_*.png`, `eerie_insectoid_cathedral_abyss_*.png`, on a magenta screen | `assets/bosses/firefly/`, `assets/bg/abyss_*.webp` |

## Knight

Frames are 260×300 (`assets/meta.json`), all at the same scale with the feet on y=280. The scripts key out the green screen, drop the ✦ watermark, cut each frame and match the idle pose's scale and foot line. Frame counts are `SHEET_FRAMES` in `src/logic.js`.

## Bosses

`manifest.json` in each boss's folder lists its sheets, animations and FX. `src/boss/art/<boss>.js` picks the animation from the boss's state and running step.

| Boss | Frame | Feet at |
|---|---|---|
| Beetle | 460×420 | y=400 |
| Horsefly | 372×320, long sheets wrap into a grid up to 4096 px wide | y=314 |
| Frog | 416×488, below the feet is room for hanging from the ceiling | y=381 |
| Firefly | 340×286, she flies: the line is the bottom of her hitbox, her legs hang below it | y=201 |

The firefly's lamp is drawn dark. `fx_lamp.webp` holds its lit shape for every body frame, and `marks` in the manifest says where the lamp and the eyes are, so `src/boss/view/fireflyView.js` can light them.

The dummy and boss 04 are still drawn as shapes. Prompts for their art: [ASSET-PROMPTS.md](../documents/bosses/ASSET-PROMPTS.md).

## Parallax

`assets/bg/` holds the four layers of the room, cut from 2880×1440 art for the 1440×720 view (`LAYERS` in `src/logic.js`):

| Layer | Scroll factor | Notes |
|---|---|---|
| `back.webp` | 0.1 | 1728×864, tinted darker for distance |
| `mid.webp` | 0.4 | 1728×864 |
| `floor.webp` | 1.0 | 2160×1080, the plane the knight walks on, walk line y=595 |
| `frame.webp` | 0 | fixed to the camera, over the knight |

The room is 1800 px wide and flat. The back and mid layers are blurred in the files, and the vignette is painted into the frame layer once at start, so neither costs anything per frame. Fog, embers, bokeh and lantern glow are drawn live (`src/backdrop.js`).

A boss can bring its own arena: `ARENA_LAYERS` swaps these layers during its fight. The horsefly's is the Drowned Marsh, the frog's the Rain Shrine, the firefly's the Abyss Cathedral.
