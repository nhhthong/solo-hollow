// Headless knight for boss-fight tests: stands, pokes with the spear, optionally takes hits.
import { createFight, tick, snapshot } from '../../src/boss/fight.js';
import { newCombat, resolveHit, attackBox, CONFIG } from '../../src/logic.js';

const W = CONFIG.body.width * CONFIG.scale, H = CONFIG.body.height * CONFIG.scale;

export function knightRect(x, bottom = 595) {
  return { x, left: x - W / 2, right: x + W / 2, top: bottom - H, bottom, vx: 0, onGround: true, mode: 'idle', facing: 1 };
}

/**
 * Run a fight. opts: { def, seed, difficulty, x (knight), god, swingEvery (ms, 0 = never), follow (walk to the boss),
 * ms (max), dt, until(f, ctx) }. Returns { f, ctx } where ctx tracks the knight and every event.
 */
export function simulate(opts) {
  const f = createFight(opts.def, { seed: opts.seed ?? 1, difficulty: opts.difficulty });
  const dt = opts.dt ?? 16;
  const ctx = { x: opts.x ?? 500, pc: { ...newCombat(), god: !!opts.god }, events: [], swingId: 0, swingAt: -1e9, prevMs: 0, hits: [] };
  const hitPlayer = hit => {
    const r = resolveHit(ctx.pc, hit, f.t);
    ctx.pc = r.pc;
    if (r.applied) ctx.hits.push({ t: f.t, ...hit, blocked: r.blocked, dmg: r.dmg });
    return r.applied;
  };
  const end = f.t + (opts.ms ?? 120000);
  while (f.t < end) {
    const b = f.boss;
    if (opts.follow && b.state !== 'dead') {
      const want = b.x - Math.sign(b.x - ctx.x || 1) * (b.w / 2 + 60);
      ctx.x += Math.max(-6, Math.min(6, want - ctx.x));
    }
    const facing = Math.sign(b.x - ctx.x) || 1;
    let spear = null;
    if (opts.swingEvery && f.t - ctx.swingAt >= opts.swingEvery) { ctx.swingId++; ctx.swingAt = f.t; ctx.prevMs = 0; }
    const swingMs = f.t - ctx.swingAt;
    if (swingMs < 400) {
      spear = attackBox(ctx.x, 595, facing, swingMs, ctx.prevMs);
      ctx.prevMs = swingMs;
    }
    const player = { ...knightRect(ctx.x), facing, mode: 'idle' };
    if (f.hold) Object.assign(player, knightRect(f.hold.x, f.hold.y));
    const ev = tick(f, dt, { player, spear, swingId: ctx.swingId, hitPlayer });
    ctx.events.push(...ev.map(e => ({ t: f.t, ...e })));
    if (opts.until?.(f, ctx)) break;
    if (f.boss.state === 'dead' && !opts.until) break;
  }
  return { f, ctx, snap: snapshot(f) };
}

export const countEv = (ctx, type) => ctx.events.filter(e => e.type === type).length;
