# 23 Wasp def, skills and tests (greybox)
**Tracker:** https://github.com/nhhthong/solo-hollow/issues/23 · **Epic:** 22 · **Status:** done · **Base:** 44dc733

## Result
`src/boss/defs/wasp.js` (S1 five-needle fan 12° that sticks 1.5 s, S2 corner dive with a tracking line, S3 smoke → appears 150 px behind with a whoosh (blocked → 50% S5), S4 two clones without shadow diving 300 ms apart, S5 venom mist 4/0.5 s + blind 3 s; 75% pheromone mark (needles home 60°/s, 2 soldiers, cap 3, block a needle to clear), 50% four clones that throw a needle + flickering fake shadows, 25% parasite sting numb → confuse, speed ×1.15, two paper nests), stagger swarm with one real bee, knight fx (blind/mark/numb/confuse), view.
Proof: `npm test` 203 passed (wasp 19); 39 e2e pass.
Decisions: D-27..D-30, N-8.
Since: The wasp's steps and entity AIs are in `src/boss/mechanics/wasp.js`, the knight effects in `src/boss/view/knightFx.js` (D-45).
Removed: code and art taken out of the game for a redesign (D-61); last version at 4b5b19d.
