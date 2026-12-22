# Ant Knight (Phaser 3)

Run: `npm run serve` then open http://127.0.0.1:4173

Tests:
- `npm test` — unit tests (game logic state machine + sprite-sheet scale/baseline regression), Vitest
- `npm run test:e2e` — Playwright e2e in Chromium (`npx playwright install chromium` first, or set `CHROMIUM_PATH`)

Controls: ←/→ or A/D move, ↑/W/Space jump, J attack, hold K to block. A J pressed during a swing fires as soon as it ends; the 3rd swing chained within 0.45 s is a flurry of 5 fanned stabs (10 each, `COMBO` in `src/logic.js`).
Mobile: virtual gamepad (analog stick: left/right, push up to jump; buttons: jump, attack, shield). Landscape = fullscreen overlay.

`assets/*.webp`: knight sheets (WebP q85), 260×300 frames (`assets/meta.json`), green screen removed, every sheet at the same character scale with feet on y=280. Frame counts are `SHEET_FRAMES` in `src/logic.js`: idle, attack, block, jump (6), run (6), land (3), hurt (3), stunned (4), grabbed (3), death (8). Rebuild idle/attack/block/jump with `python3 tools/knight_sheets.py <folder with ant_knight_{idle,attack,block,jump}.png>` and the others with `python3 tools/knight_anims.py <folder with ant_knight_{run,land,hurt,stunned,grabbed,death}.png>` (Pillow, numpy, scipy): they key the green, drop the ✦ watermark, cut each frame and match the idle scale and foot line.

Image sizes: every image is WebP (4.2 MB in all). Knight sheets are saved at quality 85 (alpha 85); boss, FX and arena sheets at quality 75 (alpha 80). The `tools/*.py` scripts save with these settings.

Block (hold K): stops 70% of a blockable hit (`CONFIG.blockDamageFactor` 0.3). Each blocked hit drains the guard (`GUARD` in `src/logic.js`: 100, cost 20 + 2×damage, refills 40/s after 0.9 s). A thin bar tapered at both ends shows it over the knight's head: white while it holds; at 0 it breaks (red bar): the knight is knocked away 260 px, dazed 0.6 s, safe from that same attack, and can't block until the bar refills (60/s).

## Parallax
`assets/bg/` holds the 4 layers (from 2880×1440 art, resized to the 1440×720 view):
| layer | scrollFactor | note |
|---|---|---|
| back.webp | 0.1 | 1728×864, tinted darker (aerial perspective) |
| mid.webp | 0.4 | 1728×864, one copy |
| floor.webp | 1.0 | 2160×1080, gameplay plane, walk line y=595 |
| frame.webp | 0 | fixed to camera, drawn over the knight |
World is 1800 px wide (flat arena, no floating ledges), knight walks the whole world (x 0–1800), up to the visible screen edges. Back/mid layers are pre-blurred (depth of field, baked in assets/bg by the asset script, no runtime FX cost). Extra: 2 fog bands, wind-blown embers + foreground bokeh, lantern glow, vignette.

## HUD

Health bar (`src/hud.js`): coral #FF7F50 fill with etched runes, bronze frame, rune emblem, engraved rune band, 10% notches and a sweeping sheen. On a hit the bar shakes (by hit size), the lost part flashes white, stays grey, then drains (motion in `src/hpbar.js`); a heal shows a gold preview while the fill climbs; under 30% HP it turns crimson and pulses. `scene.knight.damage(n)` / `scene.knight.heal(n)`; a raised shield (blockHold) takes 30%.
Tune in `src/logic.js` (`LAYERS`, `CONFIG`).

## Boss fights

**Boss** button (top right) picks a boss and difficulty (Thường / Khó / Rực rỡ). In a fight the arena is the whole room (x 0–1800) and the camera keeps following the knight; when the boss is out of view an arrow at that screen edge shows where it is (in its windup colour while it winds up); a bottom bar shows the boss HP with 75/50/25 marks. Rules and roster: `documents/bosses/`. Playable: training dummy, 01 beetle, 02 horsefly (its lance makes the knight bleed 2 HP/s; its mud slows running 35% and jumps 20%), 03 frog (watch the blade glint: the dash comes 300 ms later; from 25% its hits poison 3 HP/s), 04 wasp (only the real one casts a shadow; its mist blinds, its sting numbs then swaps left/right), 05 firefly (the arena goes dark; read her lamp's flash code, or tick Giảm nhấp nháy in the Boss panel for steady light plus symbols; larvae that latch let go after 2 jumps or 2 swings).
Code (`docs/adr/0002-*.md`): the pure sim is `src/boss/fight.js` (frame loop) on `sim.js` (what a mechanic may do) and `bossLogic.js` (phases, skill pick, difficulty); boss data in `src/boss/defs/`; steps, entity behaviours and passives in `src/boss/mechanics/`, looked up by name. Phaser view: `src/boss/view/` (`arena.js` runs a fight).
To add a boss: a def in `defs/` plus its line in `defs/index.js`; if it needs them, a file in `mechanics/` and one in `art/`, each with a line in that folder's `index.js`. Until it has art it is drawn as a greybox (`view/greybox.js`, shape by `def.look.body`).
Art: boss 01 (beetle) uses sprite sheets in `assets/bosses/beetle/` (18 WebP strips, 460×420 frames, feet at y=400, `manifest.json` lists sheets and anims; `src/boss/art/beetle.js` picks the anim from the state and the running step). Rebuild with `python3 tools/boss_sheets.py <folder with boss_*.png>`. Its FX (travelling shockwave, falling bark that bursts on the floor, grub erupt and grubs, a shockwave burst at its feet on stomp and dive landing) are `fx_*.webp` in the same folder, listed under `fx` in the manifest and picked by `entArt` and `events` in `src/boss/art/beetle.js`; rebuild with `python3 tools/fx_sheets.py <folder with fx_beetle_*.png>`. Boss 02 (horsefly) uses `assets/bosses/horsefly/`: 17 WebP sheets (372×320 frames, feet at y=314; long sheets wrap into a grid ≤4096 px wide) and FX (spinning thrown hammer, slam shockwave and travelling wave, egg cluster that hatches, maggots that crawl/lunge/snorkel under mud, mud floor tiles, blood drips while the knight bleeds). Rebuild with `python3 tools/horsefly_sheets.py <folder with horsefly_idle_hover.png, horsefly_fly.png, full_sheet_v1.png and the fx_*.png>`. Its fight has its own arena (Drowned Marsh): `ARENA_LAYERS` in `src/logic.js` swaps the back, mid, floor and frame layers while that boss fights and puts the room back when the fight ends; rebuild with `python3 tools/marsh_layers.py <arena folder> <sprites folder>`. The other bosses are still greybox drawn in code. The boss HP bar is a bronze-framed plate with gem caps, a crimson gradient fill, a grey chip trail that drains after a hit and diamond marks at 75/50/25.
Dev tools with `?dev=1`: T/Y/U/I/O/P spawn the dummy / bosses 1–5, 1–4 jump to a phase, Shift+1..7 force a skill, G god mode, H hitboxes, `[` `]` timescale, R restart. `window.__boss.snapshot()` returns the fight state.

## Claude Code skills

`.claude/skills/` holds a standalone copy of the 37 skills from [nhhthong/skills](https://github.com/nhhthong/skills) (see `.claude/skills/SOURCE.md` for the commit). Claude Code loads them as project skills, invoked as `/<skill-name>` (e.g. `/setup-repo`, `/implement-ticket`). To update, copy `skills/*` from a newer checkout over this folder.
