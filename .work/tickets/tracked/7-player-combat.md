# 7 Player combat: attack hitbox, hurt state, i-frames
**Tracker:** https://github.com/nhhthong/solo-hollow/issues/7 · **Epic:** 6 · **Status:** done · **Base:** d43b95d

## Result
Pure combat in `src/logic.js` (COMBAT, attackBox, resolveHit, hurt/dead modes in step), wired in `src/scene.js` (`hit()`, `spear()`, game clock `gt`).
Proof: `npm test` 93 passed; `npx playwright test` 25 passed. VERIFIED.
Decisions: D-14, notes N-2, N-3.
Applied: implement-ticket (light tier), test-tdd. skip: review-code subagents: tier light, own diff read once.
