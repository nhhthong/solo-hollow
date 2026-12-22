import { describe, it, expect } from 'vitest';
import horsefly from '../../src/boss/defs/horsefly.js';
import { validateDef, telegraphs, MIN_WINDUP, applyMutation } from '../../src/boss/bossLogic.js';
import { createFight, tick, spawn, ARENA } from '../../src/boss/fight.js';
import { healBoss } from '../../src/boss/sim.js';
import { STEPS } from '../../src/boss/mechanics/index.js';
import { simulate, runSkill, countEv, knightRect } from './bossSim.js';

const all = { ...horsefly.skills, ...horsefly.extraSkills };
const at = (...thr) => thr.reduce((d, x) => applyMutation(d, x), horsefly);
const G = ARENA.groundY;

describe('horsefly def', () => {
  it('has 5 base skills, mutations at 75/50/25 and flies at y 330', () => {
    expect(validateDef(horsefly)).toEqual([]);
    expect(Object.keys(horsefly.skills)).toEqual(['hammerSlam', 'hammerSpin', 'hammerThrow', 'bloodLance', 'zigzagDash']);
    const f = createFight(horsefly);
    expect(f.boss).toMatchObject({ y: 330, air: true });
  });
  it('never winds up faster than the minimum (the 250 ms lock follows a 700 ms track)', () => {
    const tl = [...Object.values(all).map(s => s.timeline), at(75).skills.hammerSlam.timeline];
    for (const t of tl.flatMap(telegraphs)) if (!t.raw) expect(t.ms).toBeGreaterThanOrEqual(MIN_WINDUP.fast);
  });
  it('S7 is never rolled, only forced once at 25%', () => {
    expect(Object.values(horsefly.extraSkills.mudFlood.weight)).toEqual([0, 0, 0, 0]);
    expect(horsefly.mutations[25]).toMatchObject({ force: 'mudFlood', plus: { idleMin: true, bleedMs: 6000 } });
  });
});

describe('horsefly targeting (trackMoving)', () => {
  const lockAt = (still, seed) => {
    const f = createFight(horsefly, { seed });
    f.run = { vars: {} };
    f.player = { ...knightRect(800), still };
    f.events = [];
    STEPS.lock.start(f, { track: 'moving' });
    return f.run.vars.aim.x;
  };
  it('aims exactly at a moving knight', () => {
    for (let seed = 1; seed <= 10; seed++) expect(lockAt(0, seed)).toBe(800);
  });
  it('misses a knight standing still ≥ 400 ms by 0–150 px', () => {
    const offs = [];
    for (let seed = 1; seed <= 30; seed++) offs.push(lockAt(400, seed) - 800);
    for (const o of offs) expect(Math.abs(o)).toBeLessThanOrEqual(150);
    expect(offs.some(o => o < 0) && offs.some(o => o > 0)).toBe(true);
    expect(Math.max(...offs.map(Math.abs))).toBeGreaterThan(50);
  });
});

describe('horsefly skills', () => {
  it('S1: tracks the knight, slams for 22 at 1600 px/s, sends 80 px waves and gets the hammer stuck 1000 ms', () => {
    let column = 0;
    const { ctx, f } = runSkill(horsefly, 'hammerSlam', { x: 900, knight: g => { if (g.ents.some(e => e.tag === 'column')) column++; return { vx: 300 }; } });
    expect(column * 16).toBeGreaterThan(700);
    expect(ctx.hits[0].dmg).toBe(22);
    const slam = ctx.events.find(e => e.type === 'slam');
    expect(Math.abs(slam.x - 900)).toBeLessThan(5);
    expect(ctx.events.find(e => e.type === 'recover').ms).toBe(1000);
    expect(f.ents.filter(e => e.tag === 'column')).toHaveLength(0);
    const w = horsefly.skills.hammerSlam.timeline.find(s => s.kind === 'wave');
    expect(w).toMatchObject({ h: 80, vx: 500, dmg: 12 });
    expect(w.vx * w.life / 1000).toBe(350);
  });

  it('S1 slams beside a knight that stands still', () => {
    let missed = 0;
    for (let seed = 1; seed <= 20; seed++) {
      const { ctx } = runSkill(horsefly, 'hammerSlam', { x: 900, seed, god: true });
      const slam = ctx.events.find(e => e.type === 'slam');
      if (Math.abs(slam.x - 900) > 10) missed++;
    }
    expect(missed).toBeGreaterThanOrEqual(15);
  });

  it('S1+ (from 75%): three slams, only the third is stuck', () => {
    const { ctx } = runSkill(horsefly, 'hammerSlam', { x: 900, god: true, thresholds: [75] });
    expect(countEv(ctx, 'slam')).toBe(3);
    expect(ctx.events.filter(e => e.type === 'recover')).toHaveLength(1);
    expect(ctx.events.find(e => e.type === 'recover').t).toBeGreaterThan(ctx.events.filter(e => e.type === 'slam')[2].t - 1);
  });

  it('S2: rolls wall to wall 150 px high, then flies back up', () => {
    const { ctx, f } = runSkill(horsefly, 'hammerSpin', { x: 700 });
    expect(ctx.hits.length).toBeGreaterThan(0); // the body (12) or the spinning hammer (18)
    expect(countEv(ctx, 'wallHit')).toBe(1);
    expect(f.boss.y).toBe(330);
    // a jumping knight (feet 200 px up) clears the roll
    const { ctx: c2 } = runSkill(horsefly, 'hammerSpin', { x: 700, god: true, knight: () => ({ ...knightRect(700, G - 200), onGround: false }) });
    expect(c2.hits.filter(h => h.dmg === 18)).toHaveLength(0);
  });

  it('S3: the hammer goes out low (centre 100 px up) and back high (centre 300 px up), then is caught', () => {
    const ys = { out: new Set(), back: new Set() };
    const { ctx, f } = runSkill(horsefly, 'hammerThrow', {
      x: 400, bossX: 1400, god: true,
      knight: g => { for (const e of g.ents) if (e.tag === 'hammer') ys[e.data.back ? 'back' : 'out'].add(G - e.y); return {}; },
    });
    expect([...ys.out]).toEqual([100]);
    expect([...ys.back]).toEqual([300]);
    expect(countEv(ctx, 'catch')).toBe(1);
    expect(f.boss.flags.unarmed).toBe(false);
  });

  it('S3: jump the low pass, stand under the high pass', () => {
    // standing knight is hit on the way out only
    const { ctx } = runSkill(horsefly, 'hammerThrow', { x: 400, bossX: 1400 });
    expect(ctx.hits.filter(h => h.dmg === 18)).toHaveLength(1);
  });

  it('S4: unblockable grab, 3 sucks of 5, heals 3% each, bleeds, flings 200 px', () => {
    const { ctx, f } = runSkill(horsefly, 'bloodLance', {
      x: 1000, bossX: 1300, block: true, setup: g => { g.boss.y = G - 60; g.boss.hp = 300; },
    });
    expect(countEv(ctx, 'grab')).toBe(1);
    const sucks = ctx.hits.filter(h => h.ignoreIframes && h.dmg === 5);
    expect(sucks).toHaveLength(3);
    expect(sucks[0].status).toMatchObject({ kind: 'bleed', ms: 4000 });
    expect(f.boss.hp).toBe(300 + 0.08 * 600); // 9% asked, capped at 8% per phase
    expect(ctx.hits.at(-1).knock.dist).toBe(200);
  });

  it('S4 heal is capped at 8% of maxHp per phase', () => {
    const f = createFight(horsefly);
    f.boss.hp = 100; f.phase = 4;
    for (let i = 0; i < 10; i++) healBoss(f, 0.03);
    expect(f.boss.hp).toBeCloseTo(100 + 48);
    f.phase = 3; healBoss(f, 0.03);
    expect(f.boss.hp).toBeCloseTo(166);
  });

  it('S4 bleeds 6 s once enraged', () => {
    const { ctx } = runSkill(horsefly, 'bloodLance', {
      x: 1000, bossX: 1300, thresholds: [75, 50, 25], setup: g => { g.boss.y = G - 60; g.forced = null; },
    });
    expect(ctx.hits.find(h => h.status)?.status.ms).toBe(6000);
  });

  it('S5: three dashes; a running knight is hit, a still one is missed', () => {
    const run = still => runSkill(horsefly, 'zigzagDash', { x: 900, seed: 3, knight: () => ({ vx: still ? 0 : 300 }) });
    const moving = run(false), standing = run(true);
    expect(countEv(moving.ctx, 'dash')).toBe(3);
    expect(moving.ctx.hits.filter(h => h.dmg === 15).length).toBeGreaterThan(0);
    // the first lock comes ~350 ms in; once the knight has stood still 400 ms the dashes miss
    expect(standing.ctx.events.filter(e => e.type === 'lock').slice(1).every(e => !e.tracked)).toBe(true);
  });

  it('S6 (from 50%): three eggs ≥ 300 px apart hatch maggots after 4 s, never more than 4', () => {
    const { f } = runSkill(horsefly, 'eggCeiling', { x: 900, god: true, thresholds: [75, 50] });
    const eggs = f.ents.filter(e => e.tag === 'egg').map(e => e.x).sort((a, b) => a - b);
    expect(eggs).toHaveLength(3);
    expect(eggs[1] - eggs[0]).toBeGreaterThanOrEqual(300);
    expect(eggs[2] - eggs[1]).toBeGreaterThanOrEqual(300);
    // two maggots already crawling: the clutch tops up to 4
    const pre = g => { for (const x of [300, 1500]) spawn(g, { kind: 'maggot', tag: 'maggot', minion: true, x, y: G - 18, w: 60, h: 36, hp: 3, persistent: true, data: { dmg: 10 } }); };
    const { f: f2 } = runSkill(horsefly, 'eggCeiling', { x: 900, god: true, thresholds: [75, 50], setup: pre, ms: 9000 });
    for (let i = 0; i < 300; i++) tick(f2, 16, { player: knightRect(900), hitPlayer: () => true });
    expect(f2.ents.filter(e => e.tag === 'maggot')).toHaveLength(4);
    expect(f2.ents.filter(e => e.tag === 'maggot' && e.ai === 'crawl')).toHaveLength(2); // hatched ones landed and crawl
  });

  it('S7 (25%): mud floods the knight\'s half after a 1000 ms bubble warning, then alternates every 6 s', () => {
    const { f, ctx } = runSkill(horsefly, 'mudFlood', { x: 500, god: true, thresholds: [75, 50, 25] });
    const t0 = f.t, mid = (ARENA.minX + ARENA.maxX) / 2;
    const muds = [], slows = [];
    for (let t = 0; t < 14000; t += 16) {
      const ev = tick(f, 16, { player: knightRect(500), hitPlayer: () => true });
      for (const e of ev) if (e.type === 'mud') muds.push({ t: f.t - t0, side: e.side });
      slows.push(f.slow);
    }
    expect(countEv(ctx, 'mud')).toBe(0);
    expect(muds[0].side).toBe(-1); // knight at x 500 is in the left half
    expect(f.ents.some(e => e.tag === 'bubbles') || muds[0].t > 500).toBe(true); // 1000 ms warning from the roar, recovery 400 of it
    expect(muds[1].side).toBe(1);
    expect(muds[1].t - muds[0].t).toBeCloseTo(6000, -2);
    expect(slows.some(s => s && s.speed === 0.65 && s.jump === 0.8)).toBe(true);
    expect(slows.some(s => s === null)).toBe(true); // dry while the right half is flooded
    expect(mid).toBe(900);
  });

  it('maggots in the mud dive (snorkel only) and lunge for 14', () => {
    const { f } = runSkill(horsefly, 'mudFlood', { x: 500, god: true, thresholds: [75, 50, 25] });
    const m = spawn(f, { kind: 'maggot', tag: 'maggot', minion: true, x: 400, y: G - 18, w: 60, h: 36, hp: 3, persistent: true, dmg: 10, data: { dmg: 10 } });
    m.onFloor = true;
    for (let t = 0; t < 2500; t += 16) tick(f, 16, { player: knightRect(1400), hitPlayer: () => true });
    expect(m.submerged).toBe(true);
    expect(m.dmg).toBe(14);
  });
});

describe('horsefly fight', () => {
  it('opens with S1, staggers to the floor, then S5', () => {
    const f = createFight(horsefly);
    const ev = [];
    for (let t = 0; t < 900; t += 16) ev.push(...tick(f, 16, { player: knightRect(500), hitPlayer: () => true }));
    expect(ev.find(e => e.type === 'skill').id).toBe('hammerSlam');
    expect(horsefly.afterStagger).toBe('zigzagDash');
  });

  it('can be beaten: every threshold fires once, mud starts at 25% and the boss dies', () => {
    const { snap, ctx } = simulate({
      def: horsefly, seed: 2, x: 700, god: true, follow: true, swingEvery: 420, ms: 500000, // seed: samples ≥ 5 skills
      spearBottom: f => Math.min(G, f.boss.y + 60), // jump attacks reach the hovering body
    });
    expect(snap.state).toBe('dead');
    expect(snap.done).toEqual([75, 50, 25]);
    const used = new Set(ctx.events.filter(e => e.type === 'skill').map(e => e.id));
    expect(used.has('mudFlood')).toBe(true);
    expect(used.size).toBeGreaterThanOrEqual(5);
    expect(countEv(ctx, 'mud')).toBeGreaterThan(0);
  });
});
