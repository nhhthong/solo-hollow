# 8 Pure boss core and fight simulation
**Tracker:** https://github.com/nhhthong/solo-hollow/issues/8 · **Epic:** 6 · **Status:** done · **Base:** 162bfed

## Result
`src/boss/` rng, bossLogic (phases, thresholds, mutations, AI pick, stagger, difficulty, schema), fight (pure sim: intro, skills, stagger, transform, entities, AABB hits, grab), steps (timeline vocabulary), defs/dummy.
Proof: `npm test` 124 passed (bossLogic 15, fight 16 incl. a whole dummy fight to 0 HP). VERIFIED.
Decisions: D-15, D-16, N-4.
Since: `steps` was split into `src/boss/sim.js` and `src/boss/mechanics/` (D-45).
