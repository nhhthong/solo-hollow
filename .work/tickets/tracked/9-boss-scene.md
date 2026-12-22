# 9 Boss fight in the scene: HUD, camera lock, select, dev tools
**Tracker:** https://github.com/nhhthong/solo-hollow/issues/9 · **Epic:** 6 · **Status:** done · **Base:** fb0c8c3

## Result
`src/boss/view.js` (BossArena: camera lock + arena walls, greybox boss/entities, telegraph colours, boss HP bar with marks, win/lose, dev keys), `src/boss/defs/index.js` roster, scene hooks (`resetKnight`, grab pin, timescale), HTML menu/result in `index.html` + `src/main.js`.
Proof: `npm test` 124 passed; `npx playwright test` 31 passed (boss.spec 6). VERIFIED.
Decisions: D-17, D-18.
Since: The camera lock and the narrower walls are gone (D-35); the view was split into `src/boss/view/`, `resetKnight` is `Knight.reset` (D-45).
