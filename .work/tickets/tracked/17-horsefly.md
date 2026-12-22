# 17 Horsefly def, skills and tests (greybox)
**Tracker:** https://github.com/nhhthong/solo-hollow/issues/17 · **Epic:** 16 · **Status:** done · **Base:** 7067344

## Result
`src/boss/defs/horsefly.js` (S1 hammer slam + orange column, S2 rolling spin, S3 boomerang low/high, S4 grab lance with heal ≤8%/phase + bleed, S5 zigzag; 75% triple slam, 50% ceiling eggs → maggots cap 4, 25% mud flood + idle min + bleed 6 s), engine (fly/lunge/lock/waitTag/startPassive steps, boomerang AI, crawlOnLand, PASSIVES.mud, flyer idle hover and stagger fall, mutation force), logic.js bleed + mud slow, scene bleed tick, view flyer/mud/snorkel.
Proof: `npm test` 166 passed (horsefly 20, bleed/mud 3); `npx playwright test` 35 passed. VERIFIED.
Decisions: D-21, D-22, D-23, N-6.
Since: Bleed is `combat.dots` (D-24); sprite art and its own arena art (D-42); boomerang and mud are in `src/boss/mechanics/horsefly.js` (D-45).
