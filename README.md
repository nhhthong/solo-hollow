# Ant Knight (Phaser 3)

Run: `npm run serve` then open http://127.0.0.1:4173

Tests:
- `npm test` — unit tests (game logic state machine + sprite-sheet scale/baseline regression), Vitest
- `npm run test:e2e` — Playwright e2e in Chromium (`npx playwright install chromium` first, or set `CHROMIUM_PATH`)

Controls: ←/→ or A/D move, ↑/W/Space jump, J attack, hold K to block.
Mobile: virtual gamepad (analog stick: left/right, push up to jump; buttons: jump, attack, shield). Landscape = fullscreen overlay.

`assets/*.png`: 6 frames of 200×300 each, green screen removed, every sheet normalized to the same character scale with feet on y=280.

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

Health bar (src/scene.js buildHud): coral #FF7F50 fill with etched runes, bronze frame, rune emblem, engraved rune band, pale trail showing recent damage. `scene.damage(n)` / `scene.heal(n)`; a raised shield (blockHold) takes 20%.
Tune in `src/logic.js` (`LAYERS`, `PLATFORMS`, `CONFIG`).

## Claude Code skills

`.claude/skills/` holds a standalone copy of the 37 skills from [nhhthong/skills](https://github.com/nhhthong/skills) (see `.claude/skills/SOURCE.md` for the commit). Claude Code loads them as project skills, invoked as `/<skill-name>` (e.g. `/setup-repo`, `/implement-ticket`). To update, copy `skills/*` from a newer checkout over this folder.
