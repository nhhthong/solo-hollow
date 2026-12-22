import { describe, it, expect } from 'vitest';
import { newCombat, resolveHit, step, CONFIG, GUARD, PERFECT } from '../../src/logic.js';
import { createFight, tick } from '../../src/boss/fight.js';
import beetle from '../../src/boss/defs/beetle.js';

const pc = (over = {}) => ({ ...newCombat(), x: 500, facing: 1, mode: 'blockIn', perfect: true, guard: 50, ...over });
const hit = { dmg: 20, sourceX: 700, knock: { dist: 90, ms: 200 } };

describe('perfect block', () => {
  it('takes no damage and no knockback, gives guard back and readies a riposte', () => {
    const r = resolveHit(pc(), hit, 1000);
    expect(r).toMatchObject({ applied: true, blocked: true, perfect: true, guardBreak: false, dmg: 0 });
    expect(r.pc).toMatchObject({ hp: 100, guard: 50 + PERFECT.guard, riposteUntil: 1000 + PERFECT.riposteMs, hurtUntil: 0 });
    expect(r.pc.iUntil).toBeGreaterThan(1000);
  });
  it.each([
    ['a shield raised again too soon', { perfect: false }, {}],
    ['an unblockable hit', {}, { unblockable: true }],
    ['a grab', {}, { grabs: true }],
    ['a hit from behind', {}, { sourceX: 300 }],
    ['a broken guard', { guardBroken: true }, {}],
  ])('not for %s', (_, a, b) => {
    const r = resolveHit(pc(a), { ...hit, ...b }, 1000);
    expect(r).toMatchObject({ applied: true, perfect: false, dmg: 20 });
  });
  it('a held shield still blocks as before; Horn Guard halves its cost', () => {
    const held = { mode: 'blockHold', guard: GUARD.max };
    expect(resolveHit(pc(held), hit, 0)).toMatchObject({ blocked: true, perfect: false, pc: { guard: 40 } });
    expect(resolveHit(pc({ ...held, guardCost: 0.5 }), hit, 0).pc.guard).toBe(70);
  });
});

describe('riposte in the fight', () => {
  const run = power => {
    const f = createFight(beetle, { x: 700 });
    f.t = 5000; f.boss.state = 'idle'; f.idleUntil = 1e9;
    const box = { left: 600, right: 720, top: 400, bottom: 560 };
    const player = { x: 500, left: 464, right: 536, top: 427, bottom: 595, vx: 0, onGround: true, mode: 'attack', facing: 1 };
    const events = tick(f, 16, { player, spears: [{ box, id: 'a' }, { box, id: 'b' }], swingId: 1, power, hitPlayer: () => true });
    return { lost: f.boss.maxHp - f.boss.hp, power: events.filter(e => e.type === 'powerHit') };
  };
  it('one stab carries the power, the next of the same frame is ordinary', () => {
    expect(run(1)).toEqual({ lost: 20, power: [] });
    expect(run(3)).toEqual({ lost: 40, power: [{ type: 'powerHit', dmg: 30 }] });
  });
});

it('Paper Wings: an air jump works in the air only', () => {
  const input = { left: false, right: false, jump: true, attack: false, block: false }, env = { onGround: false, vy: 200, animDone: false };
  expect(step({ mode: 'fall', facing: 1 }, input, { ...env, airJump: true })).toMatchObject({ mode: 'jump', vy: CONFIG.airJumpVelocity });
  expect(step({ mode: 'fall', facing: 1 }, input, env)).toMatchObject({ mode: 'fall', vy: null });
});
