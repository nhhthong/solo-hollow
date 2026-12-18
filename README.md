# Ant Knight (Phaser 3)

Run: `npm run serve` then open http://127.0.0.1:4173

Tests:
- `npm test` — unit tests (game logic state machine + sprite-sheet scale/baseline regression), Vitest
- `npm run test:e2e` — Playwright e2e in Chromium (`npx playwright install chromium` first, or set `CHROMIUM_PATH`)

Controls: ←/→ or A/D move, ↑/W/Space jump, J attack, hold K to block.
Mobile: virtual gamepad (analog stick: left/right, push up to jump; buttons: jump, attack, shield). Landscape = fullscreen overlay.

`assets/*.png`: 6 frames of 200×300 each, green screen removed, every sheet normalized to the same character scale with feet on y=280. Rebuild them from new green-screen sheets with `python3 tools/knight_sheets.py <folder with ant_knight_{idle,attack,block,jump}.png>` (Pillow, numpy, scipy): it keys the green, cuts each frame and lines it up with the current sheet.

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

Health bar (src/scene.js buildHud): coral #FF7F50 fill with etched runes, bronze frame, rune emblem, engraved rune band, 10% notches and a sweeping sheen. On a hit the bar shakes (by hit size), the lost part flashes white, stays grey, then drains (motion in `src/hpbar.js`); a heal shows a gold preview while the fill climbs; under 30% HP it turns crimson and pulses. `scene.damage(n)` / `scene.heal(n)`; a raised shield (blockHold) takes 20%.
Tune in `src/logic.js` (`LAYERS`, `PLATFORMS`, `CONFIG`).

## Boss fights

**Boss** button (top right) picks a boss and difficulty (Thường / Khó / Rực rỡ). In a fight the arena is the whole room (x 0–1800) and the camera keeps following the knight; when the boss is out of view an arrow at that screen edge shows where it is (in its windup colour while it winds up); a bottom bar shows the boss HP with 75/50/25 marks. Rules and roster: `documents/bosses/`. Playable: training dummy, 01 beetle, 02 horsefly (its lance makes the knight bleed 2 HP/s; its mud slows running 35% and jumps 20%), 03 frog (watch the blade glint: the dash comes 300 ms later; from 25% its hits poison 3 HP/s), 04 wasp (only the real one casts a shadow; its mist blinds, its sting numbs then swaps left/right), 05 firefly (the arena goes dark; read her lamp's flash code, or tick Giảm nhấp nháy in the Boss panel for steady light plus symbols; larvae that latch let go after 2 jumps or 2 swings).
Code: pure sim in `src/boss/` (`bossLogic.js`, `fight.js`, `steps.js`, defs in `src/boss/defs/`), Phaser view in `src/boss/view.js`. Art is greybox placeholder drawn in code.
Dev tools with `?dev=1`: T/Y/U/I/O/P spawn the dummy / bosses 1–5, 1–4 jump to a phase, Shift+1..7 force a skill, G god mode, H hitboxes, `[` `]` timescale, R restart. `window.__boss.snapshot()` returns the fight state.

## Claude Code skills

`.claude/skills/` holds a standalone copy of the 37 skills from [nhhthong/skills](https://github.com/nhhthong/skills) (see `.claude/skills/SOURCE.md` for the commit). Claude Code loads them as project skills, invoked as `/<skill-name>` (e.g. `/setup-repo`, `/implement-ticket`). To update, copy `skills/*` from a newer checkout over this folder.
