# 20 Frog def, skills and tests (greybox)
**Tracker:** https://github.com/nhhthong/solo-hollow/issues/20 · **Epic:** 19 · **Status:** done · **Base:** 08b48d0

## Result
`src/boss/defs/frog.js` (S1 iaido 900 px dash after a fixed 300 ms glint + delayed slash line, S2 chest-high tongue grab → may chain S1 on a miss, S3 leap whose crouch length sets the range + plunge + drops, S4 counter stance → warp behind 25 unblockable / bite 15, S5 triple combo; 75% croak sac (3 hits pop it) → rings + rain, 50% three-dash iaido via the wall, 25% poison skin + poison rain puddles), engine steps (blink, cut, cling, leapCharge, stance, warpBehind, charge, mod, puddle), DoT generalised (bleed + poison), view (hat, glint, slash line, puddles, rain).
Proof: `npm test` 184 passed (frog 18); `npx playwright test` 37 passed. VERIFIED.
Decisions: D-24, D-25, D-26, N-7.
Since: The frog's steps are in `src/boss/mechanics/frog.js` (D-45).
Removed: code and art taken out of the game for a redesign (D-61); last version at 4b5b19d.
