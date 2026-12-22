// A grab: the knight is pinned to the boss, hurt every tickMs, then thrown or let go. f.hold is its state.
import { kill, emit, dmgOf, hitPlayer, releaseHold, healBoss } from '../sim.js';

/** A grab hitbox e landed on the knight. */
export function startGrab(f, e) {
  const g = e.grab;
  f.hold = { ...g, x: 0, y: 0, k: 0, timer: g.tickMs ?? 300, ox: g.ox ?? 90, mul: f.run?.dmgMul ?? 1 };
  if (f.run) f.run.hit = true;
  kill(f, e);
  emit(f, 'grab');
  pinToBoss(f);
}

function pinToBoss(f) {
  const b = f.boss, h = f.hold;
  h.x = b.x + b.facing * h.ox;
  h.y = b.y - (h.lift ?? 0);
}

/** One frame of the hold: g.ticks hits, then the throw. */
export function holdTick(f, dt) {
  const h = f.hold;
  pinToBoss(f);
  h.timer -= dt;
  if (h.timer > 0) return;
  h.timer += h.tickMs ?? 300;
  if (h.k < h.ticks) {
    h.k++;
    hitPlayer(f, { dmg: dmgOf(f, h.tickDmg * h.mul), sourceX: f.boss.x, unblockable: true, ignoreIframes: true, noIframes: true, status: h.status });
    if (h.heal) healBoss(f, h.heal);
    emit(f, 'grabTick', { k: h.k });
    return;
  }
  const t = h.throw;
  if (!t) { releaseHold(f, null); return; }
  const dmg = dmgOf(f, (t.dmg ?? 0) * h.mul);
  if (!t.toWall) { releaseHold(f, { dmg, knock: t }); return; }
  const a = f.arena, left = h.x - a.minX < a.maxX - h.x; // thrown into the nearest wall
  const dist = Math.max(40, left ? h.x - a.minX : a.maxX - h.x);
  releaseHold(f, { dmg, sourceX: h.x + (left ? 10 : -10), knock: { dist, ms: t.ms ?? 300, vy: t.vy } });
}
