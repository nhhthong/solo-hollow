# Gameplay and tuning

The knight's numbers live in `src/logic.js` (`CONFIG`, `COMBO`, `GUARD`, `COMBAT`); each boss's live in its file in `src/boss/defs/`.

## Attack

A `J` pressed during a swing fires as soon as it ends. The third swing chained within 0.45 s is a flurry of 5 fanned stabs, 10 damage each (`COMBO`).

## Block

- Holding the shield stops 70% of a blockable hit (`CONFIG.blockDamageFactor` is 0.3).
- Each blocked hit drains the guard (`GUARD`): 20 plus twice the damage, out of 100. It refills at 40 per second after 0.9 s.
- A thin bar over the knight's head shows the guard, white while it holds.
- At 0 the guard breaks and the bar turns red. The knight is knocked away 260 px, dazed for 0.6 s, safe from that same attack, and cannot block until the bar is full again (60 per second).

## Health bar

Drawn by `src/hud.js`, moved by `src/hpbar.js`. On a hit the bar shakes, the lost part flashes white, stays grey, then drains. A heal shows a gold preview while the fill climbs. Under 30% it turns crimson and pulses.

`scene.knight.damage(n)` and `scene.knight.heal(n)` change it from code.

## Boss fights

The arena is the whole room (x 0–1800) and the camera keeps following the knight. When the boss is out of view, an arrow at that screen edge shows where it is, in its windup colour while it winds up. The bar at the bottom shows its health, with marks at 75, 50 and 25%.

A boss's art loads when its first fight starts, so the page itself opens fast.

- Horsefly: its lance makes the knight bleed 2 HP/s; its mud slows running by 35% and jumps by 20%.
- Frog: from 25% health its hits poison for 3 HP/s.
- Wasp: its mist blinds; its sting numbs, then swaps left and right.
- Firefly: larvae that latch on let go after 2 jumps or 2 swings.

The full rules are in [documents/bosses](../documents/bosses/README.md).

## Add a boss

1. Write its def in `src/boss/defs/` and add its line to `defs/index.js`.
2. If it needs a new mechanic, add a file in `src/boss/mechanics/` and its line in that folder's `index.js`.
3. Until it has art it is drawn as a greybox (`view/greybox.js`, shape from `def.look.body`). Art gets a file in `src/boss/art/` and its line in `index.js`; see [the art pipeline](art.md).

[ADR 0002](adr/0002-registry-of-mechanics-and-parts-by-responsibility.md) explains why the code is split this way.

## Dev keys

Open the page with `?dev=1`:

| Key | Does |
|---|---|
| `T` `Y` `U` `I` `O` `P` | start the dummy, or bosses 1 to 5 |
| `1` to `4` | jump to a phase |
| `Shift` + `1` to `7` | force a skill |
| `G` | god mode |
| `H` | show hitboxes |
| `[` `]` | slower, faster |
| `R` | restart the fight |

`window.__boss.snapshot()` returns the state of the fight.
