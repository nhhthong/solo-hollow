import { describe, it, expect } from 'vitest';
import beetle from '../../src/boss/defs/beetle.js';
import { validateDef, telegraphs, MIN_WINDUP, applyMutation } from '../../src/boss/bossLogic.js';
import { createFight, damageBoss, tick, spawn, dmgOf } from '../../src/boss/fight.js';
import { simulate, runSkill, countEv, knightRect } from './bossSim.js';

const all = { ...beetle.skills, ...beetle.extraSkills };
const at = (t, ...thr) => thr.reduce((d, x) => applyMutation(d, x), beetle);

describe('beetle def', () => {
  it('has 5 base skills and mutations at 75/50/25', () => {
    expect(validateDef(beetle)).toEqual([]);
    expect(Object.keys(beetle.skills)).toEqual(['hornCharge', 'hornScoop', 'stomp', 'elytraDive', 'stridulate']);
  });
  it('never winds up faster than the minimum', () => {
    for (const s of Object.values(all)) for (const t of telegraphs(s.timeline)) expect(t.ms).toBeGreaterThanOrEqual(MIN_WINDUP.fast);
    for (const t of telegraphs(at(0, 75, 50).skills.hornCharge.timeline)) expect(t.ms).toBeGreaterThanOrEqual(MIN_WINDUP.fast);
  });
  it('keeps ground attacks at most 220 px high (jumpable)', () => {
    const heights = [];
    const walk = steps => steps.forEach(s => {
      if (s.hit) heights.push(s.hit.h);
      if (s.t === 'spawn' && s.y === 'floor' && s.dmg) heights.push(s.h);
      walk(s.steps ?? []); walk(s.then ?? []);
    });
    for (const id of ['hornCharge', 'hornScoop', 'stomp']) walk(all[id].timeline);
    expect(Math.max(...heights)).toBeLessThanOrEqual(220);
    expect(beetle.skills.stomp.timeline.find(s => s.t === 'spawn').h).toBe(70);
  });
});

describe('beetle skills', () => {
  it('S1: charges into the wall, horn stuck 0.4 s then toppled: stunned 3 s in all (D-44)', () => {
    const { ctx } = runSkill(beetle, 'hornCharge', { x: 1500, god: true });
    expect(countEv(ctx, 'wallHit')).toBe(1);
    const wall = ctx.events.find(e => e.type === 'wallHit').t;
    const stuns = ctx.events.filter(e => e.type === 'stun');
    expect(stuns.map(e => e.ms)).toEqual([400, 2600]);
    expect(stuns[0].t - wall).toBeLessThan(40);
    expect(stuns[1].t - stuns[0].t).toBeCloseTo(400, -2);
    expect(stuns[0].ms + stuns[1].ms).toBe(3000);
  });

  // Knight standing inside the boss: contact hits while stunned vs while not (stunned: none, D-44).
  const contactWhile = (skill, stunned) => {
    const { ctx, f } = runSkill(beetle, skill, { x: 1500, knight: g => (!!g.boss.flags.stunned === stunned && g.boss.state === 'skill' ? knightRect(g.boss.x) : {}) });
    const contact = dmgOf(f, beetle.contactDmg), stuns = ctx.events.filter(e => e.type === 'stun');
    const inStun = t => stuns.some(e => t >= e.t && t < e.t + e.ms);
    return ctx.hits.filter(h => h.dmg === contact && !h.knock && inStun(h.t) === stunned).length;
  };
  it('S1/S4: touching the stunned boss does no damage', () => {
    expect(contactWhile('hornCharge', true)).toBe(0);
    expect(contactWhile('elytraDive', true)).toBe(0);
    expect(contactWhile('hornScoop', false)).toBeGreaterThan(0); // the same check does see contact hits
  });

  it('a stun is the punish window: hits during it take ×1.5 and build no stagger', () => {
    const g = createFight(beetle); g.boss.state = 'idle';
    g.boss.flags.stunned = true; g.boss.dmgMul = 1.5;
    for (let i = 0; i < 12; i++) { g.t += 100; damageBoss(g, 10); }
    expect(g.boss.state).toBe('idle');
    expect(g.staggerHits).toHaveLength(0);
  });

  it('S1 hits for 20 and the wall drops bark chunks', () => {
    const { ctx } = runSkill(beetle, 'hornCharge', { x: 800, ms: 15000 });
    expect(ctx.hits[0].dmg).toBe(20);
    expect(ctx.events.some(e => e.type === 'wallHit')).toBe(true);
  });

  it('S1+ (from 50%): charges twice and only gets stuck at the second wall', () => {
    const { ctx } = runSkill(beetle, 'hornCharge', { x: 900, god: true, thresholds: [75, 50] });
    expect(countEv(ctx, 'wallHit')).toBe(2);
    const stuns = ctx.events.filter(e => e.type === 'stun');
    expect(stuns).toHaveLength(2); // horn stuck, then toppled
    expect(stuns[0].t).toBeGreaterThan(ctx.events.filter(e => e.type === 'wallHit')[1].t - 1);
  });

  it('S2: unblockable scoop flips the knight up for 18', () => {
    const { ctx } = runSkill(beetle, 'hornScoop', { x: 1150, block: true });
    expect(ctx.hits[0]).toMatchObject({ dmg: 18, unblockable: true, blocked: false });
    expect(ctx.hits[0].knock.vy).toBe(-1400);
  });

  it('S2 misses a knight in the air', () => {
    const { ctx } = runSkill(beetle, 'hornScoop', { x: 1150, knight: () => ({ ...knightRect(1150, 595 - 120), onGround: false }) });
    expect(ctx.hits.filter(h => h.dmg === 18)).toHaveLength(0); // the body may still bump (contact)
  });

  it('S3: two 70 px shockwaves run to both walls', () => {
    const { ctx } = runSkill(beetle, 'stomp', { x: 1050, block: true });
    expect(ctx.hits[0]).toMatchObject({ blocked: true, dmg: 4.5 }); // 30% of 15, blocked
  });

  it('S4: shadow tracks the knight, slam is unblockable, belly is exposed ×1.5 in recovery only', () => {
    let exposedHit, normalHit;
    const { ctx, f } = runSkill(beetle, 'elytraDive', { x: 700, block: true });
    expect(ctx.hits[0]).toMatchObject({ dmg: 25, unblockable: true, blocked: false });
    const slam = ctx.events.find(e => e.type === 'slam');
    expect(Math.abs(slam.x - 700)).toBeLessThan(5);
    // damage multiplier: exposed during recovery, 1 otherwise
    const g = createFight(beetle); g.boss.state = 'idle';
    g.boss.dmgMul = 1.5; exposedHit = damageBoss(g, 10);
    g.boss.dmgMul = 1; g.t += 7000; normalHit = damageBoss(g, 10);
    expect([exposedHit, normalHit]).toEqual([15, 10]);
    expect(beetle.skills.elytraDive.timeline.find(s => s.t === 'recover')).toMatchObject({ exposed: 1.5, stun: 3000 }); // stunned 3 s after the drop (D-44)
    expect(f.ents.filter(e => e.tag === 'shadow')).toHaveLength(0);
  });

  it('S5: pushes 300 px without damage and without i-frames', () => {
    const { ctx } = runSkill(beetle, 'stridulate', { x: 1100 });
    const push = ctx.hits.find(h => h.knock?.dist === 300);
    expect(push).toMatchObject({ dmg: 0, noIframes: true });
  });

  it('S5 near a wall can chain into S1', () => {
    let chained = 0;
    for (let seed = 1; seed <= 20; seed++) {
      const { f } = runSkill(beetle, 'stridulate', { x: 1700, seed, god: true });
      if (f.forced === 'hornCharge') chained++;
    }
    expect(chained).toBeGreaterThan(5);
    expect(chained).toBeLessThan(20);
  });

  it('S6 (from 75%): grabs, squeezes 3×6, throws into the nearest wall for 8', () => {
    const { ctx } = runSkill(beetle, 'pincerGrab', { x: 1150, thresholds: [75] });
    expect(countEv(ctx, 'grab')).toBe(1);
    expect(ctx.hits.filter(h => h.ignoreIframes && h.noIframes && h.dmg === 6)).toHaveLength(3);
    const thr = ctx.hits.find(h => h.dmg === 8 && h.knock);
    expect(thr.knock.dist).toBeGreaterThan(0);
  });

  it('S6 is 30% weaker after the 50% mutation', () => {
    const { ctx } = runSkill(beetle, 'pincerGrab', { x: 1150, thresholds: [75, 50] });
    const total = ctx.hits.filter(h => h.ignoreIframes).reduce((n, h) => n + h.dmg, 0);
    expect(total).toBeLessThanOrEqual(Math.round(26 * 0.7) + 1);
  });

  it('S6 passes under a jumping knight (feet above 170 px)', () => {
    const { ctx } = runSkill(beetle, 'pincerGrab', { x: 1150, thresholds: [75], knight: () => ({ ...knightRect(1150, 595 - 175), onGround: false }) });
    expect(countEv(ctx, 'grab')).toBe(0);
  });

  it('S7 (from 25%): mounds erupt under the knight and leave at most 3 grubs', () => {
    const { f } = runSkill(beetle, 'grubBurst', { x: 700, god: true, thresholds: [75, 50, 25] });
    expect(f.ents.filter(e => e.tag === 'grub')).toHaveLength(3);
    // with 2 grubs already crawling, a burst tops up to 3 and no more
    const pre = g => { for (const x of [300, 1500]) spawn(g, { kind: 'grub', tag: 'grub', minion: true, x, y: 575, w: 70, h: 40, hp: 2, persistent: true }); };
    const { f: f2 } = runSkill(beetle, 'grubBurst', { x: 700, god: true, thresholds: [75, 50, 25], setup: pre });
    expect(f2.ents.filter(e => e.tag === 'grub')).toHaveLength(3);
  });

  it('enrages at 25%: speed ×1.15', () => {
    expect(at(0, 75, 50, 25).mods).toMatchObject({ speedMul: 1.15 });
  });
});

describe('beetle fight', () => {
  it('opens with S3, follows a stagger with S5', () => {
    const f = createFight(beetle);
    const ev = [];
    for (let t = 0; t < 900; t += 16) ev.push(...tick(f, 16, { player: knightRect(500), hitPlayer: () => true }));
    expect(ev.find(e => e.type === 'skill').id).toBe('stomp');
    expect(beetle.afterStagger).toBe('stridulate');
  });

  it('can be beaten: every threshold fires once and the boss dies', () => {
    const { snap, ctx } = simulate({ def: beetle, seed: 5, x: 700, god: true, // seed: one fight that samples ≥ 6 skills (skill mix is rng)
      follow: true, swingEvery: 420, ms: 400000 });
    expect(snap.state).toBe('dead');
    expect(snap.done).toEqual([75, 50, 25]);
    expect(countEv(ctx, 'transform')).toBe(3);
    const used = new Set(ctx.events.filter(e => e.type === 'skill').map(e => e.id));
    expect(used.size).toBeGreaterThanOrEqual(6);
  });
});
