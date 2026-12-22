import { describe, it, expect } from 'vitest';
import { createFight, tick, damageBoss, startSkill, snapshot } from '../../src/boss/fight.js';
import { validateDef, PLAYER_HIT, STAGGER_CAP } from '../../src/boss/bossLogic.js';
import dummy from '../../src/boss/defs/dummy.js';
import { ROSTER } from '../../src/boss/defs/index.js';
import { simulate, knightRect, countEv } from './bossSim.js';

const idleIn = (f, ms, x = 400, extra = {}) => {
  const ev = [];
  for (let t = 0; t < ms; t += 16) ev.push(...tick(f, 16, { player: knightRect(x), hitPlayer: () => true, ...extra }));
  return ev;
};

describe('dummy def', () => {
  it('passes the schema (not a roster boss)', () => {
    expect(validateDef(dummy, { boss: false })).toEqual([]);
  });
});

describe("a boss's body (D-57)", () => {
  it.each(ROSTER.map(({ def }) => [def.id, def]))('%s: a knight inside it loses no health while it rests or winds up', (id, def) => {
    const f = createFight(def), hits = [];
    f.boss.state = 'idle'; f.idleUntil = 2000;
    const inside = () => ({ player: { ...knightRect(f.boss.x, f.boss.y), onGround: false }, hitPlayer: h => { hits.push(h); return true; } });
    let windup = 0;
    while (f.t < 6000 && !hits.length && !(windup && !f.boss.tele)) { tick(f, 16, inside()); if (f.boss.tele) windup++; }
    expect(windup).toBeGreaterThan(0);
    // The loop ends with the windup: only the attack itself, with its own hitbox, may have landed by then.
    expect(hits.length === 0 || !f.boss.tele).toBe(true);
    expect(f.t).toBeGreaterThan(2000);
  });
});

describe('fight flow', () => {
  it('is immune during the intro, then opens with its opener', () => {
    const f = createFight(dummy);
    expect(damageBoss(f, 10)).toBe(0);
    const ev = idleIn(f, 900);
    expect(ev.find(e => e.type === 'skill').id).toBe('rush');
    expect(snapshot(f).tele).toBe('normal');
  });

  it('telegraphs, then rushes into the knight with a knockback hit', () => {
    const { ctx } = simulate({ def: dummy, x: 500, ms: 4000, until: (f, c) => c.hits.length > 0 });
    const hit = ctx.hits[0];
    expect(hit.dmg).toBe(10);
    expect(hit.knock.dist).toBe(150);
    const tele = ctx.events.find(e => e.type === 'telegraph');
    expect(hit.t - tele.t).toBeGreaterThanOrEqual(600);
  });

  it('hits the wall at the end of the rush and opens a punish window', () => {
    const { f, ctx } = simulate({ def: dummy, x: 1000, god: true, ms: 6000, until: f => f.boss.dmgMul > 1 });
    expect(countEv(ctx, 'wallHit')).toBe(1);
    expect(f.boss.x - f.boss.w / 2).toBeCloseTo(f.arena.minX, 0);
    expect(f.boss.dmgMul).toBe(1.5);
  });

  it('is beaten by a knight that keeps poking, with each threshold firing once', () => {
    const { f, ctx, snap } = simulate({ def: dummy, x: 900, god: true, follow: true, swingEvery: 450, ms: 180000 });
    expect(snap.state).toBe('dead');
    expect(snap.hp).toBe(0);
    expect(snap.done).toEqual([75, 50, 25]);
    expect(countEv(ctx, 'transform')).toBe(3);
    expect(countEv(ctx, 'dead')).toBe(1);
    expect(f.phase).toBe(4);
  });

  it('is deterministic for a seed', () => {
    const run = seed => simulate({ def: dummy, seed, x: 900, god: true, follow: true, swingEvery: 450 }).f.t;
    expect(run(3)).toBe(run(3));
  });
});

describe('stagger and transform', () => {
  const ready = () => { const f = createFight(dummy); idleIn(f, 900, 300); return f; };

  it('staggers after the hit count and caps the damage taken while staggered', () => {
    const f = ready();
    for (let i = 0; i < dummy.stagger.hits; i++) { f.t += 100; damageBoss(f, 1, {}); }
    expect(f.boss.state).toBe('stagger');
    const before = f.boss.hp;
    for (let i = 0; i < 10; i++) damageBoss(f, PLAYER_HIT);
    expect(before - f.boss.hp).toBeCloseTo(f.boss.maxHp * STAGGER_CAP, 5);
    idleIn(f, dummy.stagger.ms + 200, 300);
    expect(f.boss.state).not.toBe('stagger');
  });

  it('transforms once per threshold, pushes the knight back and is immune meanwhile', () => {
    const f = ready();
    const hits = [];
    f.boss.hp = f.boss.maxHp * 0.8;
    damageBoss(f, f.boss.maxHp * 0.35, { raw: true }); // one hit crosses 75 and 50
    expect(f.pending).toEqual([75, 50]);
    const ev = idleIn(f, 3500, 300, { hitPlayer: h => (hits.push(h), true) });
    expect(ev.filter(e => e.type === 'transform').map(e => e.threshold)).toEqual([75, 50]);
    expect(f.done).toEqual([75, 50]);
    expect(hits.filter(h => h.knock?.dist === 200)).toHaveLength(2);
    f.boss.state = 'transform'; f.boss.until = f.t + 1000;
    expect(damageBoss(f, 10)).toBe(0);
  });
});

describe('difficulty', () => {
  it('hits for a flat 40 on radiant', () => {
    const { ctx } = simulate({ def: dummy, difficulty: 'radiant', x: 500, ms: 4000, until: (f, c) => c.hits.length > 0 });
    expect(ctx.hits[0].dmg).toBe(40);
  });
  it('rushes slower on normal', () => {
    const t = d => simulate({ def: dummy, difficulty: d, x: 500, ms: 6000, until: (f, c) => c.hits.length > 0 }).ctx.hits[0].t;
    expect(t('normal')).toBeGreaterThan(t('hard'));
  });
});

describe('step vocabulary', () => {
  const base = { id: 't', name: 't', hpHits: 50, size: { w: 120, h: 200 }, stagger: { hits: 99, windowMs: 1000, ms: 1000 }, opener: 'x' };
  const def = (timeline, more = {}) => ({ ...base, skills: { x: { weight: { P1: 1, P2: 1, P3: 1, P4: 1 }, timeline } }, ...more });

  it('drops warned debris that only hurts once armed', () => {
    const d = def([{ t: 'spawn', kind: 'rock', at: 'player', w: 60, h: 60, y: 'ceil', vy: 0, ay: 0, warn: 500, life: 600, dmg: 20 }, { t: 'wait', ms: 2000 }]);
    const { ctx } = simulate({ def: d, x: 600, ms: 2000, until: (f, c) => c.hits.length > 0 });
    expect(ctx.hits).toHaveLength(0); // it stays at the ceiling, above the knight
    const d2 = def([{ t: 'spawn', kind: 'rock', at: 'player', w: 60, h: 600, y: 'floor', warn: 500, life: 700, dmg: 20 }, { t: 'wait', ms: 2000 }]);
    const r = simulate({ def: d2, x: 600, ms: 3000, until: (f, c) => c.hits.length > 0 });
    const spawnT = r.ctx.events.find(e => e.type === 'skill').t;
    expect(r.ctx.hits[0].t - spawnT).toBeGreaterThanOrEqual(500);
  });

  it('fires projectiles both ways that die at the walls', () => {
    const d = def([{ t: 'spawn', kind: 'shot', at: 'boss', w: 30, h: 30, y: 'floor', vx: 900, both: true, wall: 'die', dmg: 10 }, { t: 'wait', ms: 3000 }]);
    const f = createFight(d);
    idleIn(f, 820, 1000);
    expect(f.ents).toHaveLength(2);
    expect(f.ents.map(e => Math.sign(e.vx)).sort()).toEqual([-1, 1]);
    idleIn(f, 2000, 1000);
    expect(f.ents).toHaveLength(0);
  });

  it('repeats and branches on what happened', () => {
    const d = def([
      { t: 'repeat', n: 3, steps: [{ t: 'emit', event: 'tick' }, { t: 'wait', ms: 50 }] },
      { t: 'if', cond: { hit: true }, then: [{ t: 'emit', event: 'yes' }], else: [{ t: 'emit', event: 'no' }] },
      { t: 'set', flag: 'done' }, { t: 'wait', ms: 5000 },
    ]);
    const f = createFight(d);
    const ev = idleIn(f, 1200);
    expect(ev.filter(e => e.type === 'tick')).toHaveLength(3);
    expect(ev.some(e => e.type === 'no')).toBe(true);
    expect(f.boss.flags.done).toBe(true);
  });

  it('grabs: pins the knight, ticks through i-frames, then throws', () => {
    const d = def([
      { t: 'hitbox', w: 200, h: 200, ox: 80, ms: 300, grab: { ticks: 3, tickMs: 200, tickDmg: 5, throw: { dist: 300, ms: 300, dmg: 10 } } },
      { t: 'holdWait' }, { t: 'wait', ms: 5000 },
    ]);
    const { f, ctx } = simulate({ def: d, x: 1300, ms: 4000, until: f => f.t > 2500 });
    expect(countEv(ctx, 'grab')).toBe(1);
    const ticks = ctx.hits.filter(h => h.dmg === 5 && h.ignoreIframes);
    expect(ticks).toHaveLength(3);
    expect(ctx.hits.find(h => h.knock?.dist === 300)).toBeTruthy();
    expect(f.hold).toBeNull();
  });

  it('lets the spear break an entity with hp', () => {
    const d = def([{ t: 'spawn', kind: 'egg', at: 'player', ox: 70, w: 60, h: 60, y: 'floor', hp: 2, tag: 'egg', minion: true }, { t: 'wait', ms: 9000 }]);
    const { f, ctx } = simulate({ def: d, x: 700, swingEvery: 450, ms: 3000, until: (f, c) => countEv(c, 'entBroken') > 0 });
    expect(countEv(ctx, 'entBroken')).toBe(1);
    expect(f.ents.filter(e => e.tag === 'egg')).toHaveLength(0);
  });

  it('can be forced from dev tools', () => {
    const f = createFight(def([{ t: 'wait', ms: 10 }], { skills: { x: { weight: { P1: 1, P2: 1, P3: 1, P4: 1 }, timeline: [{ t: 'wait', ms: 10 }] }, y: { weight: { P1: 1 }, timeline: [{ t: 'wait', ms: 10 }] } } }));
    expect(startSkill(f, 'y')).toBe(true);
    expect(snapshot(f).skill).toBe('y');
    expect(startSkill(f, 'nope')).toBe(false);
  });
});
