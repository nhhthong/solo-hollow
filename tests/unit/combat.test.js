import { describe, it, expect } from 'vitest';
import { ANIMS, COMBO, FLURRY_MS, nextCombo, flurryStabs, flurryBox, COMBAT, CONFIG, GUARD, attackBox, resolveHit, guardStep, newCombat, step, initialState, overlaps, applyStatus, dotDamage, DOTS } from '../../src/logic.js';

const ground = { onGround: true, vy: 0, animDone: false };
const pcAt = (over = {}) => ({ ...newCombat(), x: 500, facing: 1, mode: 'idle', ...over });

describe('combo: the 3rd chained swing is a flurry of 5 fanned stabs (D-44)', () => {
  it('counts swings chained within chainMs and starts over after the flurry or a pause', () => {
    expect(nextCombo(0, 0)).toBe(1);
    expect(nextCombo(1, 100)).toBe(2);
    expect(nextCombo(2, COMBO.chainMs)).toBe(COMBO.hits); // = flurry
    expect(nextCombo(2, COMBO.chainMs + 1)).toBe(1);      // too slow: a fresh swing
    expect(nextCombo(COMBO.hits, 0)).toBe(1);
  });
  it("step(): a press with env.flurry starts the flurry, which runs to its end and can't be blocked out of", () => {
    const env = { ...ground, flurry: true };
    expect(step(initialState(), { attack: true }, env).mode).toBe('flurry');
    expect(step({ mode: 'flurry', facing: 1 }, { block: true, attack: true }, { ...ground }).mode).toBe('flurry');
    expect(step({ mode: 'flurry', facing: 1 }, {}, { ...ground, animDone: true }).mode).toBe('idle');
    expect(step(initialState(), { attack: true }, ground).mode).toBe('attack');
  });
  it('five stabs in order; a slow frame that jumps over stabs still lands each of them', () => {
    const seen = [];
    for (let t = 0, prev = -1; t <= FLURRY_MS; prev = t, t += 16) seen.push(...flurryStabs(t, prev));
    expect([...new Set(seen)]).toEqual([0, 1, 2, 3, 4]); // a stab spans a few frames; its id lands it once
    expect(flurryStabs(300, 50)).toEqual([0, 1, 2, 3]); // one 250 ms frame
    expect(FLURRY_MS).toBeLessThan(600);
  });
  it('fans from high to low in front of the knight', () => {
    const boxes = [0, 1, 2, 3, 4].map(i => flurryBox(500, 595, 1, i));
    expect(boxes.every(b => b.left > 500)).toBe(true);
    expect(boxes[0].line.y1).toBeLessThan(boxes[2].line.y1);
    expect(boxes[4].line.y1).toBeGreaterThan(boxes[2].line.y1);
    expect(flurryBox(500, 595, -1, 2).right).toBeLessThan(500);
  });
});

describe('player attack hitbox (D-8)', () => {
  it('is 110×90, 10 damage, active on the thrust frames (2–3) of the faster swing', () => {
    expect(COMBAT.playerHit).toBe(10);
    expect(COMBAT.attackBox.w).toBe(110);
    expect(COMBAT.attackBox.h).toBe(90);
    const frameMs = 1000 / ANIMS.attack.rate;
    expect(ANIMS.attack.rate).toBe(22); // 273 ms a swing (was 375, D-44)
    expect(COMBAT.attackActive[0]).toBeCloseTo(1.9 * frameMs, -1);
    expect(COMBAT.attackActive[1]).toBeCloseTo(3.2 * frameMs, -1);
  });
  it('exists only inside the active window', () => {
    const [a, b] = COMBAT.attackActive;
    expect(attackBox(500, 595, 1, a - 1)).toBeNull();
    expect(attackBox(500, 595, 1, a)).not.toBeNull();
    expect(attackBox(500, 595, 1, b - 1)).not.toBeNull();
    expect(attackBox(500, 595, 1, b)).toBeNull();
  });
  it('a slow frame that jumps over the window still counts once', () => {
    expect(attackBox(500, 595, 1, 250, 100)).not.toBeNull(); // frame went 100 -> 250 ms
    expect(attackBox(500, 595, 1, 400, 250)).toBeNull();
  });
  it('sits in front of the knight on the side it faces', () => {
    const r = attackBox(500, 595, 1, COMBAT.attackActive[0]);
    const l = attackBox(500, 595, -1, COMBAT.attackActive[0]);
    expect(r.left).toBeGreaterThan(500);
    expect(r.right - r.left).toBe(110);
    expect(l.right).toBeLessThan(500);
    expect(r.bottom - r.top).toBe(90);
    expect(r.bottom).toBeLessThan(595); // chest height, not the feet
  });
  it('overlaps() is a strict AABB test', () => {
    const a = { left: 0, top: 0, right: 10, bottom: 10 };
    expect(overlaps(a, { left: 5, top: 5, right: 15, bottom: 15 })).toBe(true);
    expect(overlaps(a, { left: 10, top: 0, right: 20, bottom: 10 })).toBe(false);
  });
});

describe('taking hits', () => {
  it('a hit deals damage and grants 900 ms of i-frames', () => {
    const r = resolveHit(pcAt(), { dmg: 20, sourceX: 600 }, 1000);
    expect(r.applied).toBe(true);
    expect(r.pc.hp).toBe(80);
    expect(r.pc.iUntil).toBe(1000 + COMBAT.iframesMs);
    expect(COMBAT.iframesMs).toBe(900);
  });
  it('a second hit inside the i-frames is ignored (D-10: only the first of a frame counts)', () => {
    const a = resolveHit(pcAt(), { dmg: 20, sourceX: 600 }, 1000);
    const b = resolveHit(a.pc, { dmg: 12, sourceX: 600 }, 1000);
    expect(b.applied).toBe(false);
    expect(b.pc.hp).toBe(80);
    expect(resolveHit(a.pc, { dmg: 12, sourceX: 600 }, 1900).applied).toBe(true);
  });
  it('blocking from the front stops 70%; from behind or unblockable takes all', () => {
    const blocking = pcAt({ mode: 'blockHold', facing: 1 });
    expect(resolveHit(blocking, { dmg: 20, sourceX: 600 }, 0).pc.hp).toBe(94);
    expect(resolveHit(blocking, { dmg: 20, sourceX: 600 }, 0).blocked).toBe(true);
    expect(resolveHit(blocking, { dmg: 20, sourceX: 400 }, 0).pc.hp).toBe(80);
    expect(resolveHit(blocking, { dmg: 20, sourceX: 600, unblockable: true }, 0).pc.hp).toBe(80);
  });
  it('knockback locks controls (bị khống chế) and pushes away from the source (D-5)', () => {
    const r = resolveHit(pcAt(), { dmg: 18, sourceX: 600, knock: { dist: 150, vy: -1400, ms: 400 } }, 1000);
    expect(r.pc.hurtUntil).toBe(1400);
    expect(r.pc.hurt.vx).toBeLessThan(0);
    expect(r.pc.hurt.vy).toBe(-1400);
  });
  it('a blocked knockback is halved and does not launch', () => {
    const r = resolveHit(pcAt({ mode: 'blockHold' }), { dmg: 20, sourceX: 600, knock: { dist: 300, vy: -500, ms: 400 } }, 0);
    const free = resolveHit(pcAt(), { dmg: 20, sourceX: 600, knock: { dist: 300, vy: -500, ms: 400 } }, 0);
    expect(Math.abs(r.pc.hurt.vx * (r.pc.hurtUntil / 1000))).toBeCloseTo(150, 0);
    expect(Math.abs(free.pc.hurt.vx * (free.pc.hurtUntil / 1000))).toBeCloseTo(300, 0);
    expect(r.pc.hurt.vy).toBeNull();
  });
  it('grab ticks ignore i-frames and do not start new ones; release starts them (D-6)', () => {
    let pc = resolveHit(pcAt(), { dmg: 6, sourceX: 600, noIframes: true }, 0).pc;
    expect(pc.iUntil).toBe(0);
    pc = { ...pc, iUntil: 5000 };
    const tick = resolveHit(pc, { dmg: 6, sourceX: 600, ignoreIframes: true, noIframes: true }, 100);
    expect(tick.applied).toBe(true);
    expect(tick.pc.hp).toBe(88);
    const release = resolveHit(tick.pc, { dmg: 8, sourceX: 600, ignoreIframes: true }, 200);
    expect(release.pc.iUntil).toBe(200 + COMBAT.iframesMs);
  });
  it('a zero-damage push still applies the knockback (S5-style)', () => {
    const r = resolveHit(pcAt(), { dmg: 0, sourceX: 600, knock: { dist: 300, ms: 400 } }, 0);
    expect(r.applied).toBe(true);
    expect(r.pc.hp).toBe(100);
    expect(r.pc.hurt.vx).toBeLessThan(0);
  });
  it('god mode takes no damage; a dead knight takes no hits', () => {
    expect(resolveHit(pcAt({ god: true }), { dmg: 50, sourceX: 600 }, 0).pc.hp).toBe(100);
    expect(resolveHit(pcAt({ hp: 0 }), { dmg: 5, sourceX: 600 }, 0).applied).toBe(false);
  });
  it('hp never drops below 0', () => {
    expect(resolveHit(pcAt({ hp: 5 }), { dmg: 40, sourceX: 600 }, 0).pc.hp).toBe(0);
  });
});

describe('hurt and dead modes in step()', () => {
  it('while hurt the input is ignored and the forced velocity is used', () => {
    const s = step(initialState(), { right: true, jump: true, attack: true }, { ...ground, hurt: { vx: -300, vy: -500 } });
    expect(s).toMatchObject({ mode: 'hurt', vx: -300, vy: -500 });
  });
  it('dead stops all movement', () => {
    const s = step(initialState(), { right: true, jump: true }, { ...ground, dead: true });
    expect(s).toMatchObject({ mode: 'dead', vx: 0 });
  });
  it('control returns once the hurt time is over', () => {
    const s = step({ mode: 'hurt', facing: 1 }, { right: true }, ground);
    expect(s.mode).toBe('run');
    expect(s.vx).toBe(CONFIG.runSpeed);
  });
});

describe('bleeding (D-7) and mud slow', () => {
  const pc = () => ({ ...newCombat(), x: 500, facing: 1, mode: 'idle' });
  const bleed = { kind: 'bleed', ms: 4000 };
  it('an unblocked hit with a bleed status bleeds 2 dmg/s for 4 s', () => {
    const r = resolveHit(pc(), { dmg: 5, sourceX: 600, status: bleed }, 1000);
    expect(r.pc.dots.bleed).toEqual({ until: 5000, dps: DOTS.bleed.dps });
    let total = 0;
    for (let t = 1016; t <= 7000; t += 16) total += dotDamage(r.pc, t, 16);
    expect(total).toBeCloseTo(8, 1);
  });
  it('a blocked hit does not bleed; a new bleed refreshes instead of stacking', () => {
    const blocked = resolveHit({ ...pc(), mode: 'blockHold' }, { dmg: 5, sourceX: 600, status: bleed }, 0);
    expect(blocked.pc.dots).toEqual({});
    const a = applyStatus(pc(), bleed, 0), b = applyStatus(a, bleed, 1000);
    expect(b.dots.bleed).toEqual({ until: 5000, dps: 2 });
    expect(dotDamage({ ...b, god: true }, 2000, 16)).toBe(0);
    const both = applyStatus(b, { kind: 'poison' }, 1000); // poison 3/s runs beside bleed 2/s
    expect(dotDamage(both, 2000, 1000)).toBeCloseTo(5);
  });
  it('mud: run −35%, jump −20% — apex still clears an 80 px shockwave', () => {
    const slow = { speed: 0.65, jump: 0.8 };
    expect(step(initialState(), { right: true }, { ...ground, slow }).vx).toBeCloseTo(CONFIG.runSpeed * 0.65);
    const j = step(initialState(), { jump: true }, { ...ground, slow });
    const apex = (j.vy * j.vy) / (2 * CONFIG.gravity);
    expect(apex).toBeGreaterThanOrEqual(150);
    expect(apex).toBeGreaterThan(80);
    expect(step(initialState(), { jump: true }, { ...ground, hurt: { vx: 0, vy: -500 }, slow }).vy).toBe(-500);
  });
});

describe('guard (shield stamina, D-38)', () => {
  const block = (over = {}) => pcAt({ mode: 'blockHold', facing: 1, ...over });
  const horn = { dmg: 20, sourceX: 600, knock: { dist: 220, ms: 300 }, ignoreIframes: true };
  it('a blocked hit drains the guard by 20 + 2×dmg', () => {
    const r = resolveHit(block(), horn, 1000);
    expect(r.pc.guard).toBe(GUARD.max - 60);
    expect(r.pc.guardAt).toBe(1000);
    expect(r.guardBreak).toBe(false);
  });
  it('unblocked hits leave the guard alone', () => {
    expect(resolveHit(pcAt(), horn, 0).pc.guard).toBe(GUARD.max);
    expect(resolveHit(block(), { ...horn, unblockable: true }, 0).pc.guard).toBe(GUARD.max);
  });
  it('two horn charges in a row break it: 70% still stopped, knocked away, launched, then dazed', () => {
    const one = resolveHit(block(), horn, 0).pc;
    const r = resolveHit({ ...one, mode: 'blockHold' }, horn, 500);
    expect(r).toMatchObject({ blocked: true, guardBreak: true, dmg: 20 * CONFIG.blockDamageFactor });
    expect(r.pc).toMatchObject({ guard: 0, guardBroken: true, hurtUntil: 500 + GUARD.knock.ms, stunUntil: 500 + GUARD.knock.ms + GUARD.stunMs });
    expect(r.pc.hurt.vx).toBeLessThan(0);                  // away from the boss on the right
    expect(Math.abs(r.pc.hurt.vx) * GUARD.knock.ms / 1000).toBeCloseTo(GUARD.knock.dist, 5);
    expect(r.pc.hurt.vy).toBe(GUARD.knock.vy);
    expect(r.pc.iUntil).toBe(r.pc.stunUntil);              // the same dash can't hit the dazed knight again
  });
  it('a broken guard can neither block nor be raised until it has refilled', () => {
    const broken = block({ guard: 0, guardBroken: true });
    expect(resolveHit(broken, horn, 0)).toMatchObject({ blocked: false, dmg: 20 });
    expect(step(initialState(), { block: true }, { ...ground, guardBroken: true }).mode).toBe('idle');
    expect(step(initialState(), { block: true }, ground).mode).toBe('blockIn');
  });
  it('refills after a pause; a broken guard refills faster and blocking comes back when full', () => {
    const drained = { ...newCombat(), guard: 40, guardAt: 1000 };
    expect(guardStep(drained, 1500, 100).guard).toBe(40);                  // still within the pause
    expect(guardStep(drained, 2000, 1000).guard).toBeCloseTo(40 + GUARD.regenPerSec);
    let pc = { ...newCombat(), guard: 0, guardBroken: true, guardAt: 0 };
    let t = 0;
    while (pc.guardBroken && t < 5000) { t += 50; pc = guardStep(pc, t, 50); }
    expect(pc.guard).toBe(GUARD.max);
    expect(t).toBeCloseTo((GUARD.max / GUARD.brokenRegenPerSec) * 1000, -2);
  });
  it('dazed after a guard break: no control, no movement', () => {
    expect(step(initialState(), { right: true, block: true, attack: true }, { ...ground, stunned: true })).toMatchObject({ mode: 'stunned', vx: 0 });
  });
  it('held in a pincer grab: the grabbed pose wins over the hurt lock', () => {
    expect(step(initialState(), { right: true }, { ...ground, grabbed: true, hurt: { vx: 0, vy: null } })).toMatchObject({ mode: 'grabbed', vx: 0 });
  });
});
