# 14 Beetle def, skills and tests (greybox)
**Tracker:** https://github.com/nhhthong/solo-hollow/issues/14 · **Epic:** 13 · **Status:** done · **Base:** d8d1cf1

## Result
`src/boss/defs/beetle.js` (S1–S5, S6 pincer at 75%, S1+ horn sword at 50%, S7 grubs + enrage at 25%), engine additions (idle walk, frozen warn entities, hide/warpTo/fall/next/stopAi/killTag steps, followPlayer/crawl AI, spawnThen, throw to nearest wall, skill dmgMul), view (phase colours, ground markers, effect areas).
Proof: `npm test` 143 passed (beetle 19); `npx playwright test` 33 passed. VERIFIED.
Decisions: D-19, D-20, N-5.
Since: Sprite art (D-39, D-40); wall hit and dive now stun 3 s (D-44).
