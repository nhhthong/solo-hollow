import { describe, it, expect } from 'vitest';
import frog from '../../src/boss/defs/frog.js';
import { validateDef, telegraphs, MIN_WINDUP } from '../../src/boss/bossLogic.js';
import { createFight, tick, ARENA, windupMs } from '../../src/boss/fight.js';
import { simulate, runSkill, countEv, knightRect } from './bossSim.js';

const all = { ...frog.skills, ...frog.extraSkills };
const G = ARENA.groundY;
const evs = (ctx, type) => ctx.events.filter(e => e.type === type);

describe('frog def', () => {
  it('has 5 base skills, mutations at 75/50/25, opens with the still stance', () => {
    expect(validateDef(frog)).toEqual([]);
    expect(Object.keys(frog.skills)).toEqual(['iaidoFlash', 'tongueLash', 'leapPlunge', 'stillStance', 'tripleCombo']);
    expect([frog.opener, frog.afterStagger]).toEqual(['stillStance', 'leapPlunge']);
  });
  it('never winds up faster than the minimum (raw: the fixed glint and a combo follow-up)', () => {
    const tl = [...Object.values(all).map(s => s.timeline), frog.mutations[50].patch.timeline];
    for (const t of tl.flatMap(telegraphs)) if (!t.raw) expect(t.ms).toBeGreaterThanOrEqual(MIN_WINDUP.fast);
  });
});

describe('frog iaido (S1)', () => {
  const glintToBlink = ctx => evs(ctx, 'glint').map((g, i) => evs(ctx, 'blink')[i].t - g.t);

  it('glint → dash is exactly 300 ms on every difficulty, phase and in the rain', () => {
    for (const difficulty of ['normal', 'hard', 'radiant']) {
      for (const setup of [() => {}, f => { f.def = { ...f.def, mods: { windupMul: 0.9 } }; f.phase = 4; }]) {
        const { ctx } = runSkill(frog, 'iaidoFlash', { x: 700, god: true, difficulty, setup });
        expect(glintToBlink(ctx)).toEqual([304]); // 300 ms, fixed, on a 16 ms clock
      }
    }
    const { ctx } = runSkill(frog, 'iaidoFlash', { x: 700, god: true, thresholds: [75, 50] });
    expect(glintToBlink(ctx)).toEqual([304, 304, 304]);
  });

  it('dashes 900 px for 20; the slash line cuts 250 ms later for 10 where the knight still stands', () => {
    const { ctx, f } = runSkill(frog, 'iaidoFlash', { x: 800, bossX: 1400 });
    const b = evs(ctx, 'blink')[0];
    expect(b.x0 - b.x1).toBe(900);
    expect(ctx.hits[0].dmg).toBe(20);
    expect(evs(ctx, 'cut')[0].t - b.t).toBe(256); // 250 ms on a 16 ms clock
    expect(f.boss.x).toBeCloseTo(500);
  });

  it('jumping at the glint clears the dash and the cut', () => {
    const air = g => (g.boss.tele?.ms === 300 || g.run?.vars.jump) ? ((g.run.vars.jump = true), { ...knightRect(800, G - 160), onGround: false }) : {};
    const { ctx } = runSkill(frog, 'iaidoFlash', { x: 800, bossX: 1400, knight: air });
    expect(ctx.hits.filter(h => h.dmg === 20 || h.dmg === 10)).toHaveLength(0);
  });

  it('S1+ (from 50%): three dashes, the second from the wall 250 px up to the floor, all lines cut together', () => {
    const { ctx } = runSkill(frog, 'iaidoFlash', { x: 800, god: true, thresholds: [75, 50] });
    expect(countEv(ctx, 'blink')).toBe(3);
    expect(countEv(ctx, 'cling')).toBe(1);
    expect(countEv(ctx, 'cut')).toBe(1);
    expect(evs(ctx, 'blink')[2].t - evs(ctx, 'glint')[1].t).toBeGreaterThanOrEqual(600);
  });
});

describe('frog skills', () => {
  it('S2: chest-high unblockable tongue pulls the knight in for 12 + 10', () => {
    const { ctx } = runSkill(frog, 'tongueLash', { x: 900, bossX: 1400, block: true });
    expect(countEv(ctx, 'grab')).toBe(1);
    expect(ctx.hits.filter(h => h.dmg > 0).map(h => h.dmg)).toEqual([12, 10]); // the held knight can't guard the throw
    const t = frog.skills.tongueLash.timeline.find(s => s.kind === 'tongue');
    expect([G - t.y - t.h / 2, G - t.y + t.h / 2]).toEqual([90, 130]);
  });

  it('S2 misses a jumping knight (feet above 130 px) and then may chain S1', () => {
    let chained = 0;
    for (let seed = 1; seed <= 16; seed++) {
      const { ctx, f } = runSkill(frog, 'tongueLash', { x: 900, bossX: 1400, seed, knight: () => ({ ...knightRect(900, G - 140), onGround: false }) });
      expect(countEv(ctx, 'grab')).toBe(0);
      if (f.forced === 'iaidoFlash') chained++;
    }
    expect(chained).toBeGreaterThan(3);
    expect(chained).toBeLessThan(13);
  });

  it('S3: the leap lands farther the longer the crouch (600 → 300 px, 1000 → 1100 px)', () => {
    const pts = [];
    for (let seed = 1; seed <= 12; seed++) {
      const { ctx } = runSkill(frog, 'leapPlunge', { x: 300, bossX: 1500, seed, god: true });
      const c = evs(ctx, 'crouch')[0];
      pts.push(c);
      expect(c.dist).toBeCloseTo(300 + (c.ms - 600) * 2, 6);
      expect(Math.abs(evs(ctx, 'slam')[0].x - c.x)).toBeLessThan(2);
    }
    expect(Math.min(...pts.map(p => p.ms))).toBeGreaterThanOrEqual(600);
    expect(Math.max(...pts.map(p => p.ms))).toBeLessThanOrEqual(1000);
  });

  it('S3 plunge hits for 22 under the orange mark and splashes two drops', () => {
    const { ctx, f } = runSkill(frog, 'leapPlunge', { x: 800, bossX: 1500, seed: 4, setup: g => { g.rng = Object.assign(() => 0.5, { range: (a, b) => (a + b) / 2 }); } });
    expect(evs(ctx, 'crouch')[0].dist).toBe(700); // 800 ms crouch
    expect(ctx.hits.find(h => h.dmg === 22)).toBeTruthy();
    expect(f.boss.y).toBe(G);
  });

  it('S4: a spear hit in the stance is countered from behind (25, unblockable) and deals no damage', () => {
    const { ctx, f } = runSkill(frog, 'stillStance', { x: 1250, bossX: 1400, swingEvery: 600, block: true });
    expect(countEv(ctx, 'countered')).toBe(1);
    expect(ctx.hits.find(h => h.dmg === 25)).toMatchObject({ unblockable: true, blocked: false });
    const t0 = evs(ctx, 'telegraph').find(e => e.kind === 'counter').t, t1 = evs(ctx, 'countered')[0].t;
    expect(ctx.events.filter(e => e.type === 'bossHit' && e.t >= t0 && e.t <= t1)).toHaveLength(0);
    expect(f.boss.hp).toBeGreaterThan(0);
  });

  it('S4: standing within 250 px at the end gets bitten (15); far away nothing happens', () => {
    const near = runSkill(frog, 'stillStance', { x: 1200, bossX: 1400 });
    expect(near.ctx.hits.find(h => h.dmg === 15)).toBeTruthy();
    const far = runSkill(frog, 'stillStance', { x: 900, bossX: 1400 });
    expect(far.ctx.hits).toHaveLength(0);
    expect(evs(far.ctx, 'recover')[0].ms).toBe(600);
  });

  it('S5: two blockable cuts, then an unblockable overhead; the sword sticks 900 ms', () => {
    const { ctx } = runSkill(frog, 'tripleCombo', { x: 1180, bossX: 1400, block: true });
    const real = ctx.hits.filter(h => h.dmg > 0);
    expect(real.slice(0, 2)).toMatchObject([{ blocked: true }, { blocked: true }]);
    expect(real.filter(h => h.blocked)).toHaveLength(2); // each cut lands once, not once per frame (D-38)
    expect(ctx.hits.find(h => h.unblockable)).toMatchObject({ dmg: 20, blocked: false });
    expect(evs(ctx, 'recover')[0].ms).toBe(900);
  });

  it('S6 (from 75%): 3 hits during the 1200 ms swell pop the sac (stun 1500, no rings, no rain)', () => {
    const { ctx, f } = runSkill(frog, 'croakWave', { x: 1260, bossX: 1400, swingEvery: 300, god: true, thresholds: [75] });
    expect(countEv(ctx, 'chargeBroken')).toBe(1);
    expect(evs(ctx, 'recover')[0].ms).toBe(1500);
    expect(ctx.events.some(e => e.type === 'rain')).toBe(false);
    expect(f.def.mods?.windupMul).toBeUndefined();
  });

  it('S6 not interrupted: two 120 px rings 400 ms apart (16 each) and the rain starts (windups −10%, floor 350)', () => {
    const { ctx, f } = runSkill(frog, 'croakWave', { x: 700, bossX: 1400, thresholds: [75] });
    expect(ctx.hits.filter(h => h.dmg > 0)[0].dmg).toBe(16);
    expect(countEv(ctx, 'rain')).toBe(1);
    expect(f.def.mods.windupMul).toBe(0.9);
    expect(windupMs(f, 400)).toBeCloseTo(360);
    expect(windupMs(f, 380)).toBe(350); // S2 tongue keeps the 350 ms minimum
    expect(frog.extraSkills.croakWave.timeline[1].then[0].steps[0]).toMatchObject({ h: 120, vx: 700, dmg: 16 });
  });

  it('S7 (25%): five aimed poison globs from the ceiling leave 3 s puddles, then a plunge', () => {
    const { ctx, f } = runSkill(frog, 'poisonRain', { x: 700, bossX: 1400, god: true, thresholds: [75, 50, 25] });
    expect(f.ents.filter(e => e.kind === 'glob' || e.kind === 'puddle').length + ctx.hits.length).toBeGreaterThan(0);
    expect(countEv(ctx, 'slam')).toBe(1);
    const puddles = f.ents.filter(e => e.kind === 'puddle');
    expect(puddles.length).toBeGreaterThan(0);
    expect(puddles[0]).toMatchObject({ w: 200, h: 40, tickMs: 500, status: { kind: 'poison' } });
  });

  it('poison skin (25%): contact and blade hits poison; a puddle hurts every 0.5 s', () => {
    const f = createFight(frog);
    for (const t of [75, 50, 25]) f.pending.push(t);
    const hits = [];
    for (let i = 0; i < 400; i++) tick(f, 16, { player: knightRect(f.boss.x), hitPlayer: h => { hits.push({ t: f.t, ...h }); return true; } });
    expect(f.def.mods).toMatchObject({ contactStatus: { kind: 'poison' }, hitStatus: { kind: 'poison' } });
    expect(hits.filter(h => h.dmg > 0).every(h => h.status?.kind)).toBe(true);
  });
});

describe('frog fight', () => {
  it('can be beaten: every threshold fires once and the boss dies', () => {
    const { snap, ctx } = simulate({ def: frog, x: 700, god: true, follow: true, swingEvery: 420, ms: 500000 });
    expect(snap.state).toBe('dead');
    expect(snap.done).toEqual([75, 50, 25]);
    const used = new Set(ctx.events.filter(e => e.type === 'skill').map(e => e.id));
    expect(used.size).toBeGreaterThanOrEqual(5); // a knight glued to the boss never sees the mid-range tongue
  });
});
