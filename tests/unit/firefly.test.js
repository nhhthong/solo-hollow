import { describe, it, expect } from 'vitest';
import firefly from '../../src/boss/defs/firefly.js';
import { CODES, codeMs, codeLevel, flashStarts } from '../../src/boss/mechanics/firefly.js';
import { validateDef, telegraphs, MIN_WINDUP, applyMutation } from '../../src/boss/bossLogic.js';
import { createFight, tick, ARENA, startSkill, snapshot, segHitsRect } from '../../src/boss/fight.js';
import { simulate, runSkill, countEv, knightRect } from './bossSim.js';

const all = { ...firefly.skills, ...firefly.extraSkills };
const at = (...thr) => thr.reduce((d, x) => applyMutation(d, x), firefly);
const G = ARENA.groundY;
const evs = (ctx, type) => ctx.events.filter(e => e.type === type);
const real = ctx => ctx.hits.filter(h => h.dmg > 0);
/** A fight held idle so a test drives it frame by frame. */
function held(def = firefly, seed = 1) {
  const g = createFight(def, { seed });
  g.boss.state = 'idle'; g.idleUntil = 1e9;
  return g;
}
const frame = (g, x = 500, extra = {}) => tick(g, 16, { player: { ...knightRect(x), ...extra }, hitPlayer: () => true });

describe('firefly def', () => {
  it('has 5 base skills, mutations at 75/50/25, opens with cold beams, 600 HP and hovers', () => {
    expect(validateDef(firefly)).toEqual([]);
    expect(Object.keys(firefly.skills)).toEqual(['coldBeams', 'syncSwarm', 'lanternDash', 'lureLights', 'glowworms']);
    expect([firefly.opener, firefly.afterStagger]).toEqual(['coldBeams', 'lanternDash']);
    expect(createFight(firefly).boss).toMatchObject({ air: true, maxHp: 600 });
  });
  it('never winds up faster than the minimum', () => {
    for (const t of Object.values(all).flatMap(s => telegraphs(s.timeline))) expect(t.ms).toBeGreaterThanOrEqual(MIN_WINDUP.fast);
  });
  it('each skill plays its own flash code, ≤ 3 flashes a second', () => {
    const used = Object.entries(all).map(([id, s]) => [id, telegraphs(s.timeline).find(t => t.code)?.code]).filter(([, c]) => c);
    expect(used.map(([id]) => id)).toEqual(['coldBeams', 'syncSwarm', 'lanternDash', 'lureLights', 'glowworms', 'finalFlare']);
    const keys = used.map(([, c]) => JSON.stringify(c));
    expect(new Set(keys).size).toBe(keys.length);
    for (const c of Object.values(CODES)) {
      const s = flashStarts(c);
      for (let i = 1; i < s.length; i++) expect(s[i] - s[i - 1]).toBeGreaterThanOrEqual(1000 / 3);
    }
    expect(codeMs(CODES.coldBeams)).toBe(600);
    expect([codeLevel(CODES.syncSwarm, 100), codeLevel(CODES.syncSwarm, 200), codeLevel(CODES.syncSwarm, 450)]).toEqual([1, 0, 1]);
    expect(codeLevel('rise', 400)).toBeCloseTo(0.5);
  });
});

describe('firefly light', () => {
  it('the lamp dims by phase (100% → 45%) and flashes the code during a windup', () => {
    const g = held();
    frame(g);
    expect(g.light).toMatchObject({ ambient: 0.6, lamp: 1, dark: false });
    startSkill(g, 'syncSwarm');
    const seen = [];
    for (let i = 0; i < 40; i++) { frame(g); if (g.boss.code) seen.push(g.light.lamp); }
    expect(seen.some(l => l === 1) && seen.some(l => l < 0.2)).toBe(true);
    const h = held();
    h.phase = 4; h.boss.hp = h.boss.maxHp * 0.25;
    frame(h);
    expect(h.light.lamp).toBeCloseTo(0.45, 2);
  });
  it('a stagger puts the lamp out: she falls and the arena goes dark (eyes only)', () => {
    const { f, ctx } = simulate({ def: firefly, x: 500, follow: true, swingEvery: 300, god: true, ms: 20000, spearBottom: g => g.boss.y + 60,
      until: g => g.boss.state === 'stagger' && !g.boss.air });
    expect(countEv(ctx, 'stagger')).toBe(1);
    expect(f.light).toMatchObject({ lamp: 0, dark: true, ambient: 0.15, eyes: true });
    expect(f.boss.y).toBe(G);
  });
});

describe('firefly skills', () => {
  it('S1: 5 beams from the middle; ≥ 180 px clear between beams on the floor; 18 between the gaps hurts nobody', () => {
    const g = held();
    frame(g);
    startSkill(g, 'coldBeams');
    let beams = [];
    for (let i = 0; i < 200 && !beams.length; i++) { frame(g, 300); beams = g.ents.filter(e => e.kind === 'beam'); }
    expect(beams).toHaveLength(5);
    expect(g.boss.x).toBe((ARENA.minX + ARENA.maxX) / 2);
    const floor = beams.filter(b => Math.abs(b.seg.y1 - G) < 1).map(b => b.seg.x1).sort((a, b) => a - b);
    for (let i = 1; i < floor.length; i++) {
      const w = beams[0].seg.w / Math.sin(Math.atan2(G - beams[0].seg.y0, Math.abs(floor[i] - beams[0].seg.x0)) || 1);
      expect(floor[i] - floor[i - 1] - w).toBeGreaterThanOrEqual(180);
    }
    for (let i = 1; i < floor.length; i++) { // a full knight fits between two beams (they spread toward the floor)
      let safe = 0;
      for (let x = floor[i - 1]; x <= floor[i]; x += 5) if (!beams.some(b => segHitsRect(b.seg, knightRect(x)))) safe += 5;
      expect(safe).toBeGreaterThanOrEqual(100);
    }
    expect(beams.some(b => segHitsRect(b.seg, knightRect(floor[1])))).toBe(true);
    const under = runSkill(firefly, 'coldBeams', { x: (ARENA.minX + ARENA.maxX) / 2 });
    expect(real(under.ctx).map(h => h.dmg)).toEqual([18]);
    expect(evs(under.ctx, 'recover')[0].ms).toBe(700);
  });

  it('S2: 10 motes flash together every 1.2 s (300 ms brighter first), 10 each, one hit breaks one', () => {
    const g = held();
    frame(g);
    startSkill(g, 'syncSwarm');
    for (let i = 0; i < 60 && !g.ents.some(e => e.kind === 'mote'); i++) frame(g, 300);
    const motes = g.ents.filter(e => e.kind === 'mote');
    expect(motes).toHaveLength(10);
    const born = motes[0].born, live = [];
    while (g.t - born < 3700) { frame(g, 300); live.push([g.t - born, g.ents.filter(e => e.kind === 'mote' && !e.harmless).length, motes[0].glow]); }
    const on = live.filter(([, n]) => n === 10).map(([t]) => t);
    expect(Math.min(...on)).toBeGreaterThanOrEqual(1200);
    expect(Math.min(...on)).toBeLessThan(1220);
    expect(on.every(t => t % 1200 < 200)).toBe(true);
    expect(live.find(([t]) => t > 1000 && t < 1150)[2]).toBeGreaterThan(20); // brighter before the flash
    const res = runSkill(firefly, 'syncSwarm', { x: 900 });
    expect(evs(res.ctx, 'recover')[0].ms).toBe(400);
    expect(createFight(firefly).def.skills.syncSwarm.minionCap).toBe(1); // never two swarms
    const brk = simulate({ def: firefly, x: 500, ms: 3000, swingEvery: 300,
      setup: f => { f.boss.state = 'idle'; f.idleUntil = 1e9; f.boss.x = 1400; startSkill(f, 'syncSwarm'); },
      until: f => { for (const e of f.ents) if (e.kind === 'mote' && !e.moved) { e.moved = true; e.x = 540 + (e.id % 3) * 200; e.y = 500; e.vx = 0; e.vy = 0; } return false; } });
    expect(countEv(brk.ctx, 'entBroken')).toBeGreaterThan(0);
  });

  it('S2+ (50%): 18 motes in 3 rows; the flash runs from one wall to the other at 900 px/s', () => {
    const g = held(at(75, 50));
    frame(g);
    startSkill(g, 'syncSwarm');
    let from;
    for (let i = 0; i < 60 && from === undefined; i++) from = frame(g, 300).find(e => e.type === 'motes')?.from;
    const motes = g.ents.filter(e => e.kind === 'mote');
    expect(motes).toHaveLength(18);
    expect(new Set(motes.map(m => m.y)).size).toBe(3);
    const first = {};
    while (g.t - motes[0].born < 4500) { frame(g, 300); for (const m of motes) if (!m.harmless && first[m.id] === undefined) first[m.id] = g.t - m.born; }
    for (const m of motes) expect(first[m.id] - 1200).toBeCloseTo((Math.abs(m.x - from) / 900) * 1000, -1.5);
  });

  it('S3: three dashes through the knight at 20 each; each leaves a 600 ms light trail (10)', () => {
    const { ctx } = runSkill(firefly, 'lanternDash', { x: 500, bossX: 1300 });
    expect(evs(ctx, 'dash')).toHaveLength(3);
    expect(evs(ctx, 'lock')).toHaveLength(3);
    expect(real(ctx)[0].dmg).toBe(20);
    expect(evs(ctx, 'recover')[0].ms).toBe(800);
    const g = held();
    g.boss.x = 1300; frame(g);
    startSkill(g, 'lanternDash');
    let trail = [];
    for (let i = 0; i < 200 && !trail.length; i++) { frame(g, 500, { top: 0, bottom: 1 }); trail = g.ents.filter(e => e.kind === 'trail'); }
    expect(trail.length).toBeGreaterThan(0);
    expect(trail.every(e => e.life === 600 && e.dmg === 10 && e.h === 60)).toBe(true);
  });

  it('S4: 3 coral lures drift in; at 150 px they arm and explode 500 ms later (16, unblockable); a hit breaks one and heals 3', () => {
    const g = held();
    g.boss.x = 1300; frame(g);
    startSkill(g, 'lureLights');
    for (let i = 0; i < 80 && !g.ents.some(e => e.kind === 'lure'); i++) frame(g);
    expect(g.ents.filter(e => e.kind === 'lure')).toHaveLength(3);
    const hits = [];
    let armAt = null;
    for (let i = 0; i < 1200 && !hits.length; i++) {
      if (!g.run) g.idleUntil = 1e9;
      const ev = tick(g, 16, { player: knightRect(500), hitPlayer: h => { hits.push({ t: g.t, ...h }); return true; } });
      if (!armAt && ev.some(e => e.type === 'lureArm')) armAt = g.t;
    }
    expect(hits[0].dmg).toBe(16);
    expect(hits[0].unblockable).toBe(true);
    expect(hits[0].t - armAt).toBeGreaterThanOrEqual(500);
    expect(hits[0].t - armAt).toBeLessThan(540);
    const brk = simulate({ def: firefly, x: 500, ms: 8000, swingEvery: 200,
      setup: f => { f.boss.state = 'idle'; f.idleUntil = 1e9; f.boss.x = 1400; startSkill(f, 'lureLights'); },
      until: (f, c) => countEv(c, 'healPlayer') > 0 });
    expect(evs(brk.ctx, 'healPlayer')[0].amt).toBe(3);
  });

  it('S5: 3 glowworms crawl in and latch: 3 a second and −30% speed until 2 jumps or 2 swings; then stunned 1 s', () => {
    const g = held();
    g.boss.x = 1300; frame(g);
    startSkill(g, 'glowworms');
    const hits = [];
    let latchedAt = null;
    for (let i = 0; i < 600 && !latchedAt; i++) {
      tick(g, 16, { player: knightRect(500), hitPlayer: h => { hits.push({ t: g.t, ...h }); return true; } });
      if (g.ents.some(e => e.kind === 'larva' && e.data.latched)) latchedAt = g.t;
    }
    expect(g.ents.filter(e => e.kind === 'larva')).toHaveLength(3);
    expect(g.ents.find(e => e.kind === 'larva').hp).toBe(2);
    for (let i = 0; i < 130; i++) tick(g, 16, { player: knightRect(500), hitPlayer: h => { hits.push({ t: g.t, ...h }); return true; } });
    expect(g.slow.speed).toBeLessThanOrEqual(0.7);
    const n = g.ents.filter(e => e.data?.latched).length;
    const ticks = hits.filter(h => h.dmg === 3).length; // 3 a second each, ~2 s since the first latched
    expect(ticks).toBeGreaterThanOrEqual(n);
    expect(ticks).toBeLessThanOrEqual(2 * n);
    // two jumps shake them off
    const air = { ...knightRect(500, 400), onGround: false };
    for (const p of [air, knightRect(500), air]) tick(g, 16, { player: p, hitPlayer: () => true });
    const off = g.ents.filter(e => e.kind === 'larva' && !e.data.latched);
    expect(off.length).toBe(g.ents.filter(e => e.kind === 'larva').length);
    expect(off.every(e => e.harmless && e.data.stunUntil > g.t)).toBe(true);
    // two swings do it too
    const h = held(); h.boss.x = 1300; frame(h); startSkill(h, 'glowworms');
    for (let i = 0; i < 600 && !h.ents.some(e => e.data?.latched); i++) frame(h);
    for (const id of [1, 2, 3]) tick(h, 16, { player: knightRect(500), swingId: id, hitPlayer: () => true });
    expect(h.ents.filter(e => e.data?.latched)).toHaveLength(0);
  });
});

describe('firefly mutations', () => {
  it('S6 (75%): every 15 s, 3 slow blinks then 5 s dark; in the dark only S3/S4 are picked and codes still show', () => {
    const { f, ctx } = simulate({ def: firefly, x: 600, god: true, ms: 40000,
      setup: g => { g.boss.state = 'idle'; g.boss.hp = g.boss.maxHp * 0.74; g.pending.push(75); } });
    const out = evs(ctx, 'lightsOut'), on = evs(ctx, 'lightsOn');
    expect(out.length).toBeGreaterThanOrEqual(2);
    expect(on[0].t - out[0].t).toBeCloseTo(5000, -2);
    expect(out[1].t - out[0].t).toBeCloseTo(15000, -2);
    const started = ctx.events.filter(e => e.type === 'skill' && out.some((o, i) => e.t >= o.t && e.t < (on[i]?.t ?? Infinity)));
    expect(started.length).toBeGreaterThan(0);
    expect(started.every(e => ['lanternDash', 'lureLights'].includes(e.id))).toBe(true);
    expect(f.done).toContain(75);
  });

  it('S7 (25%): eats motes and larvae, then red 2.5 s (+1 s each) / yellow 3 s; only a hit while red sprays back 6', () => {
    const g = held(at(75, 50, 25));
    g.phase = 4; g.boss.hp = 140; g.done = [75, 50, 25];
    frame(g);
    startSkill(g, 'glowworms');
    for (let i = 0; i < 120; i++) frame(g, 1500);
    const prey = g.ents.filter(e => e.kind === 'larva').length;
    expect(prey).toBe(3);
    startSkill(g, 'toxicBlood');
    for (let i = 0; i < 400 && !g.toxic; i++) frame(g, 1500);
    expect(g.ents.filter(e => e.kind === 'larva')).toHaveLength(0);
    expect(g.toxic.redMs).toBe(2500 + prey * 1000);
    frame(g, 1500);
    expect(g.light.red).toBe(true);
    const sprays = [];
    const hitAt = (when) => {
      while (g.t < g.toxic.at + when) frame(g, 1500);
      const b = g.boss, spear = { left: b.x - 20, right: b.x + 20, top: b.y - 60, bottom: b.y - 10 };
      tick(g, 16, { player: knightRect(1500), spear, swingId: Math.round(g.t), hitPlayer: h => { sprays.push(h); return true; } });
    };
    g.boss.invulnUntil = 0;
    hitAt(1000);
    expect(sprays.map(h => h.dmg)).toEqual([6]);
    hitAt(g.toxic.redMs + 1000);
    expect(sprays).toHaveLength(1);
  });

  it('Đèn Tàn (25%): she loses 0.4% maxHP a second; at ≤ 5% the last flare runs once, safe only behind her', () => {
    const g = held(at(75, 50, 25));
    g.phase = 4; g.done = [75, 50, 25]; g.boss.hp = 100;
    for (let i = 0; i < 125; i++) frame(g, 1500);
    expect(100 - g.boss.hp).toBeCloseTo(0.004 * 600 * 2, 0);
    const run = (x, moveTo) => simulate({ def: at(75, 50, 25), x, ms: 12000,
      setup: f => { f.phase = 4; f.done = [75, 50, 25]; f.boss.hp = 29; f.boss.state = 'idle'; f.idleUntil = 0; f.forced = null; },
      until: (f, c) => { if (moveTo && f.run?.id === 'finalFlare' && f.boss.code) c.x = moveTo; return countEv(c, 'flare') > 0 && f.t > c.events.find(e => e.type === 'flare').t + 300; } });
    const front = run(300), behind = run(300, 1500); // she faces the knight, who runs behind her during the code
    expect(evs(front.ctx, 'skill').filter(e => e.id === 'finalFlare')).toHaveLength(1);
    expect(real(front.ctx).map(h => h.dmg)).toContain(30);
    const facing = Math.sign(300 - (ARENA.minX + ARENA.maxX) / 2);
    expect(facing).toBe(-1);
    expect(real(behind.ctx).filter(h => h.dmg === 30)).toHaveLength(0);
    expect(front.f.boss.flags.exhausted).toBe(true);
  });

  it('a full fight is beatable on hard', () => {
    const { f, ctx } = simulate({ def: firefly, seed: 3, x: 500, follow: true, swingEvery: 450, god: true, ms: 300000 });
    expect(f.boss.state).toBe('dead');
    expect(f.done).toEqual([75, 50, 25]);
    expect(countEv(ctx, 'transform')).toBe(3);
    expect(snapshot(f).light.lamp).toBe(0);
  });
});
