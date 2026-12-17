import { describe, it, expect } from 'vitest';
import {
  phaseOf, recoveryMul, crossed, scaleDmg, scaleWindup, applyMutation, pickSkill, noteUsed, staggerHit,
  validateDef, telegraphs, rangeOf, DIFFICULTY, MIN_WINDUP,
} from '../../src/boss/bossLogic.js';
import { makeRng } from '../../src/boss/rng.js';

const rng = () => makeRng(7);
const sk = (w, extra = {}) => ({ weight: { P1: w, P2: w, P3: w, P4: w }, timeline: [{ t: 'wait', ms: 1 }], ...extra });

describe('phases and thresholds', () => {
  it('maps hp share to phases 1–4', () => {
    expect([100, 76, 75, 51, 50, 26, 25, 1].map(h => phaseOf(h, 100))).toEqual([1, 1, 2, 2, 3, 3, 4, 4]);
  });
  it('shrinks recovery 10% per phase, capped at 30%', () => {
    expect([1, 2, 3, 4].map(recoveryMul).map(v => +v.toFixed(2))).toEqual([1, 0.9, 0.8, 0.7]);
  });
  it('fires each threshold once, highest first, even when one hit crosses two', () => {
    expect(crossed(80, 40, 100)).toEqual([75, 50]);
    expect(crossed(80, 40, 100, [75])).toEqual([50]);
    expect(crossed(74, 70, 100)).toEqual([]);
  });
});

describe('difficulty', () => {
  it('scales damage, with a flat 40 on radiant', () => {
    expect(scaleDmg(10, DIFFICULTY.normal)).toBe(9);
    expect(scaleDmg(10, DIFFICULTY.hard)).toBe(10);
    expect(scaleDmg(25, DIFFICULTY.radiant)).toBe(40);
    expect(scaleDmg(0, DIFFICULTY.radiant)).toBe(0);
  });
  it('never shortens a windup below its floor', () => {
    expect(scaleWindup(600, DIFFICULTY.hard)).toBe(600);
    expect(scaleWindup(400, DIFFICULTY.radiant, 0.5)).toBe(MIN_WINDUP.fast);
    expect(scaleWindup(900, DIFFICULTY.radiant, 0.5, MIN_WINDUP.heavy)).toBe(MIN_WINDUP.heavy);
    expect(scaleWindup(600, DIFFICULTY.normal)).toBeCloseTo(705.9, 1);
  });
});

describe('mutations', () => {
  const def = {
    skills: { a: sk(1, { dmg: 10, hit: { w: 100 } }) }, extraSkills: { b: sk(1) },
    mutations: { 75: { type: 'add', skill: 'b' }, 50: { type: 'upgrade', skill: 'a', patch: { hit: { h: 50 } }, plus: { speedMul: 1.2 } } },
  };
  it('adds a skill and upgrades another without touching the base def', () => {
    const d1 = applyMutation(def, 75);
    expect(Object.keys(d1.skills)).toEqual(['a', 'b']);
    const d2 = applyMutation(d1, 50);
    expect(d2.skills.a.hit).toEqual({ w: 100, h: 50 });
    expect(d2.mods.speedMul).toBe(1.2);
    expect(d2.applied).toEqual([75, 50]);
    expect(def.skills.a.hit).toEqual({ w: 100 });
  });
  it('ignores a threshold with no mutation', () => {
    expect(applyMutation(def, 25)).toBe(def);
  });
});

describe('skill choice', () => {
  const ai0 = { history: [], cdUntil: {}, since: {} };
  const ctx = { t: 0, phase: 1, dist: 400 };
  it('never picks the same skill 3 times in a row', () => {
    const def = { skills: { a: sk(100), b: sk(1) } };
    let ai = ai0; const r = rng(); const seq = [];
    for (let i = 0; i < 60; i++) { const id = pickSkill(def, ai, ctx, r); seq.push(id); ai = noteUsed(def, ai, id, i); }
    expect(seq.join('')).not.toMatch(/aaa|bbb/);
  });
  it('respects cooldown, range, minion caps and phase weights', () => {
    const def = {
      skills: {
        cd: sk(1, { cooldownMs: 5000 }), near: sk(1, { range: 'near' }),
        summon: sk(1, { minionCap: 2 }), late: { ...sk(0), weight: { P1: 0, P2: 0, P3: 5, P4: 5 } }, base: sk(1),
      },
    };
    const ai = { history: [], cdUntil: { cd: 3000 }, since: {} };
    const seen = new Set(); const r = rng();
    for (let i = 0; i < 200; i++) seen.add(pickSkill(def, ai, { ...ctx, minions: { summon: 2 } }, r));
    expect([...seen].sort()).toEqual(['base']);
    for (let i = 0; i < 200; i++) seen.add(pickSkill(def, ai, { t: 0, phase: 3, dist: 100, minions: {} }, r));
    expect([...seen].sort()).toEqual(['base', 'late', 'near', 'summon']);
  });
  it('forces a skill after its pity count', () => {
    const def = { skills: { a: sk(1000), b: sk(1, { pity: 3 }) } };
    const ai = { history: ['a', 'b', 'a'], cdUntil: {}, since: { b: 3 } };
    expect(pickSkill(def, ai, ctx, rng())).toBe('b');
  });
  it('falls back when every skill is blocked', () => {
    const def = { skills: { a: sk(1, { cooldownMs: 9e9 }) } };
    expect(pickSkill(def, noteUsed(def, ai0, 'a', 0), ctx, rng())).toBe('a');
  });
  it('labels ranges', () => {
    expect([100, 400, 700].map(rangeOf)).toEqual(['near', 'mid', 'far']);
  });
});

describe('stagger counter', () => {
  it('staggers after N hits inside the window', () => {
    const cfg = { hits: 3, windowMs: 1000 };
    let h = [];
    for (const t of [0, 100]) { const r = staggerHit(h, t, cfg); expect(r.stagger).toBe(false); h = r.hits; }
    expect(staggerHit(h, 200, cfg)).toEqual({ hits: [], stagger: true });
    expect(staggerHit(h, 1500, cfg).stagger).toBe(false);
  });
});

describe('def schema', () => {
  it('reports missing parts', () => {
    expect(validateDef({ id: 'x' })).toContain('missing hpHits');
    expect(validateDef({ id: 'x', name: 'x', hpHits: 1, size: {}, opener: 'a', stagger: {}, skills: { a: sk(1) } }, { boss: false })).toEqual([]);
  });
  it('finds nested telegraphs', () => {
    const tl = [{ t: 'telegraph', ms: 1 }, { t: 'if', cond: {}, then: [{ t: 'telegraph', ms: 2 }], else: [{ t: 'repeat', n: 2, steps: [{ t: 'telegraph', ms: 3 }] }] }];
    expect(telegraphs(tl).map(s => s.ms)).toEqual([1, 2, 3]);
  });
});
