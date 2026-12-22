# 26 Firefly def, skills and tests (greybox)
**Tracker:** https://github.com/nhhthong/solo-hollow/issues/26 · **Epic:** 25 · **Status:** done · **Base:** cca88e1

## Result
`src/boss/firefly.js`, `src/boss/defs/firefly.js`, `src/boss/fireflyView.js`: darkness layer with lamp/knight/glow holes, flash codes (≤3/s) with a reduce-flashes option, S1 five cold beams fanned from high, S2 synced mote swarm (cap 1), S3 three lantern dashes leaving a burning trail, S4 three lures that arm at 150 px and blast (break one: +3 HP), S5 glowworm larvae that latch (3 HP/s, slow 30%, shake off with 2 jumps or 2 swings); 75% blackout 5 s every 15 s (only S3/S4 in the dark), 50% relay swarm 18 motes in 3 rows, 25% toxic blood (eats motes/larvae, red phase sprays 6 back) and waning 0.4%/s down to a final flare (30 in front, safe behind).
Proof: `npm test` 218 passed (firefly 15); 41 e2e pass.
Decisions: D-31..D-34, N-9.
Since: `src/boss/firefly.js` is now `src/boss/mechanics/firefly.js`, `fireflyView.js` is in `src/boss/view/` (D-45).
Removed: code and art taken out of the game for a redesign (D-61); last version at 4b5b19d.
