import { describe, it, expect } from 'vitest';
import wasp from '../../src/boss/defs/wasp.js';
import { validateDef, telegraphs, MIN_WINDUP, applyMutation } from '../../src/boss/bossLogic.js';
import { createFight, tick, ARENA, startSkill } from '../../src/boss/fight.js';
import { BEHAVIOURS } from '../../src/boss/mechanics/index.js';
import { newCombat, resolveHit, applyStatus, activeFx, confuseInput, knightSlow } from '../../src/logic.js';
import { simulate, runSkill, countEv, knightRect } from './bossSim.js';

const all = { ...wasp.skills, ...wasp.extraSkills };
const at = (...thr) => thr.reduce((d, x) => applyMutation(d, x), wasp);
const G = ARENA.groundY;
const evs = (ctx, type) => ctx.events.filter(e => e.type === type);
const real = ctx => ctx.hits.filter(h => h.dmg > 0);

describe('wasp def', () => {
  it('has 5 base skills, mutations at 75/50/25, opens with the needle fan and hovers', () => {
    expect(validateDef(wasp)).toEqual([]);
    expect(Object.keys(wasp.skills)).toEqual(['stingerFan', 'diveSting', 'smokeVanish', 'cloneDive', 'venomMist']);
    expect([wasp.opener, wasp.afterStagger]).toEqual(['stingerFan', 'diveSting']);
    expect(createFight(wasp).boss).toMatchObject({ air: true, maxHp: 550 });
  });
  it('never winds up faster than the minimum', () => {
    const tl = [...Object.values(all).map(s => s.timeline), at(75, 50).skills.cloneDive.timeline];
    for (const t of tl.flatMap(telegraphs)) if (!t.raw) expect(t.ms).toBeGreaterThanOrEqual(MIN_WINDUP.fast);
  });
});

describe('wasp skills', () => {
  it('S1: five needles 12° apart (≥ 120 px gaps at 600 px) that stick in the floor 1.5 s, harmless', () => {
    const g = createFight(wasp, { seed: 2 });
    g.boss.x = 1300; g.boss.state = 'idle'; g.idleUntil = 1e9;
    const ents = [];
    const step = () => tick(g, 16, { player: knightRect(700), hitPlayer: () => true });
    step(); startSkill(g, 'stingerFan');
    for (let i = 0; i < 60 && !ents.length; i++) { step(); ents.push(...g.ents.filter(e => e.kind === 'needle')); }
    expect(ents).toHaveLength(5);
    const ang = ents.map(e => Math.atan2(e.vy, -e.vx) * 180 / Math.PI).sort((a, b) => a - b); // thrown leftward: mirror to avoid ±180°
    for (let i = 1; i < 5; i++) expect(ang[i] - ang[i - 1]).toBeCloseTo(12, 6);
    expect(600 * Math.tan(12 * Math.PI / 180)).toBeGreaterThanOrEqual(120);
    for (let i = 0; i < 200; i++) step();
    const stuck = g.ents.filter(e => e.kind === 'needle');
    expect(stuck.length).toBeGreaterThan(0);
    expect(stuck.every(e => e.harmless && e.vx === 0 && e.vy === 0)).toBe(true);
    for (let i = 0; i < 100; i++) step();
    expect(g.ents.filter(e => e.kind === 'needle')).toHaveLength(0);
  });

  it('S2: from the ceiling corner on the knight’s side, dives to where the line locked (18) and sticks 700 ms', () => {
    const { ctx, f } = runSkill(wasp, 'diveSting', { x: 500, bossX: 1200 });
    const lock = evs(ctx, 'lock')[0];
    expect(lock.x).toBe(500);
    expect(real(ctx)[0].dmg).toBe(18);
    expect(evs(ctx, 'recover')[0].ms).toBe(700);
    expect(f.boss.y).toBeLessThanOrEqual(G);
    const corner = simulate({ def: wasp, x: 500, ms: 1000, setup: g => { g.boss.state = 'idle'; g.idleUntil = 1e9; g.boss.x = 1200; },
      until: (g) => { if (!g.run && g.t < 50) startSkill(g, 'diveSting'); return g.boss.tele?.kind === 'normal'; } });
    expect(corner.f.boss.x).toBeLessThan(400); // the left corner, near the knight
    expect(corner.f.boss.y).toBeLessThan(260);
  });

  it('S3: vanishes 600 ms, reappears 150 px behind the knight with a whoosh; a hit from behind gets through the shield', () => {
    const { ctx, f } = runSkill(wasp, 'smokeVanish', { x: 700, bossX: 1300, block: true, knight: () => ({ facing: 1 }) });
    expect(countEv(ctx, 'whoosh')).toBe(1);
    expect(evs(ctx, 'warp')[0].t - evs(ctx, 'smoke')[0].t).toBeGreaterThanOrEqual(600);
    expect(real(ctx).find(h => h.dmg === 16)).toMatchObject({ blocked: false });
  });

  it('S3 blocked (turned to face it): half the time it chains into the venom mist', () => {
    let chained = 0;
    for (let seed = 1; seed <= 16; seed++) {
      const { ctx, f } = runSkill(wasp, 'smokeVanish', { x: 700, bossX: 1300, seed, block: true });
      expect(real(ctx).find(h => h.blocked)).toBeTruthy();
      if (f.forced === 'venomMist') chained++;
    }
    expect(chained).toBeGreaterThan(3);
    expect(chained).toBeLessThan(13);
  });

  it('S4: exactly one real wasp among three divers, 300 ms apart; clones deal 12, die in one hit, leave no shadow', () => {
    for (let seed = 1; seed <= 6; seed++) {
      const g = createFight(wasp, { seed });
      g.boss.state = 'idle'; g.idleUntil = 1e9;
      const hits = [];
      const step = () => tick(g, 16, { player: knightRect(800), hitPlayer: h => { hits.push(h); return true; } });
      step(); startSkill(g, 'cloneDive');
      const dives = [];
      let maxClones = 0;
      for (let i = 0; i < 300 && g.run; i++) {
        const ev = step();
        for (const e of ev) if (e.type === 'dash') dives.push(g.t);
        maxClones = Math.max(maxClones, g.ents.filter(e => e.kind === 'clone').length);
        for (const e of g.ents.filter(e => e.kind === 'clone')) expect(e.real).toBe(false);
      }
      expect(maxClones).toBe(2);
      expect(dives).toHaveLength(3);
      const gaps = dives.slice(1).map((t, i) => t - dives[i]);
      for (const d of gaps) expect(Math.abs(d - 300)).toBeLessThanOrEqual(16);
      expect(hits.filter(h => h.dmg > 0).map(h => h.dmg).every(d => d === 12 || d === 18 || d === 10)).toBe(true);
    }
    expect(wasp.skills.cloneDive.timeline.find(s => s.t === 'clones')).toMatchObject({ n: 2, dmg: 12 });
  });

  it('S4: a spear hit pops a clone', () => {
    const g = createFight(wasp, { seed: 3 });
    g.boss.state = 'idle'; g.idleUntil = 1e9;
    tick(g, 16, { player: knightRect(800), hitPlayer: () => true });
    startSkill(g, 'cloneDive');
    for (let i = 0; i < 60 && !g.ents.some(e => e.kind === 'clone'); i++) tick(g, 16, { player: knightRect(800), hitPlayer: () => true });
    for (let i = 0; i < 26; i++) tick(g, 16, { player: knightRect(800), hitPlayer: () => true }); // clones reach their ceiling slots
    const c = g.ents.find(e => e.kind === 'clone' && Math.abs(e.x - g.boss.x) > 200);
    const spear = { left: c.x - 60, right: c.x + 60, top: c.y - 60, bottom: c.y + 60 };
    const ev = tick(g, 16, { player: knightRect(800), spear, swingId: 1, hitPlayer: () => true });
    expect(c.dead).toBe(true);
    expect(ev.some(e => e.type === 'bossHit')).toBe(false);
  });

  it('S4+ (from 50%): four clones (five divers), each clone throws one needle; fake shadows flicker', () => {
    const { ctx } = runSkill(wasp, 'cloneDive', { x: 800, god: true, thresholds: [75, 50] });
    expect(evs(ctx, 'clones')[0].n).toBe(4);
    expect(countEv(ctx, 'dash')).toBe(5);
    const g = createFight(at(75, 50), { seed: 5 });
    g.boss.state = 'idle'; g.idleUntil = 1e9;
    tick(g, 16, { player: knightRect(800), hitPlayer: () => true });
    startSkill(g, 'cloneDive');
    let needles = 0;
    const seen = new Set();
    for (let i = 0; i < 200; i++) {
      tick(g, 16, { player: knightRect(800), hitPlayer: () => true });
      for (const e of g.ents) if (e.kind === 'needle' && !seen.has(e.id)) { seen.add(e.id); needles++; }
      for (const e of g.ents) if (e.kind === 'clone') expect(e.data.fakeShadow).toBe(true);
    }
    expect(needles).toBe(4);
  });

  it('S5: a 400 px mist for 2.5 s hurts 4 every 0.5 s; blindness lasts 3 s after leaving it', () => {
    const { ctx } = runSkill(wasp, 'venomMist', { x: 1050, bossX: 1300 });
    const mist = real(ctx).filter(h => h.dmg === 4);
    expect(mist.length).toBeGreaterThanOrEqual(4);
    for (let i = 1; i < mist.length; i++) expect(mist[i].t - mist[i - 1].t).toBeGreaterThanOrEqual(500);
    expect(mist[0]).toMatchObject({ unblockable: true, status: { kind: 'blind', ms: 3000 } });
    expect(ctx.pc.fx.blind).toBe(mist.at(-1).t + 3000);
    expect(wasp.skills.venomMist.timeline.find(s => s.kind === 'mist')).toMatchObject({ w: 400, life: 2500 });
  });

  it('S6 (75%): a 1300 px/s needle marks the knight 6 s and calls two soldiers (never more than 3)', () => {
    const { ctx, f } = runSkill(wasp, 'alarmMark', { x: 900, bossX: 1300, thresholds: [75] });
    expect(real(ctx)[0]).toMatchObject({ dmg: 8, status: { kind: 'mark', ms: 6000 } });
    expect(activeFx(ctx.pc, f.t)).toContain('mark');
    expect(f.ents.filter(e => e.kind === 'soldier')).toHaveLength(2);
    const twice = runSkill(wasp, 'alarmMark', { x: 900, bossX: 1300, thresholds: [75], setup: g => {
      for (let i = 0; i < 3; i++) g.ents.push({ id: 900 + i, kind: 'soldier', tag: 'soldier', minion: true, x: 300, y: 300, w: 50, h: 40, vx: 0, vy: 0, born: 0, harmless: true, hp: 1, data: { state: 'hover', diveAt: 1e9 } });
    } });
    expect(twice.f.ents.filter(e => e.kind === 'soldier').length).toBeLessThanOrEqual(3);
  });

  it('S6: a blocked needle neither marks nor summons', () => {
    const { ctx, f } = runSkill(wasp, 'alarmMark', { x: 900, bossX: 1300, thresholds: [75], block: true });
    expect(real(ctx)[0].blocked).toBe(true);
    expect(activeFx(ctx.pc, f.t)).not.toContain('mark');
    expect(f.ents.filter(e => e.kind === 'soldier')).toHaveLength(0);
  });

  it('needles home (≤ 60°/s) only while the knight is marked', () => {
    const turn = marked => {
      const g = createFight(wasp);
      g.events = []; g.player = { ...knightRect(800, G), fx: marked ? ['mark'] : [] };
      const e = { id: 1, kind: 'needle', x: 300, y: 200, vx: 900, vy: 0, w: 30, h: 14, data: { turnDeg: 60 } };
      const a0 = Math.atan2(e.vy, e.vx);
      for (let i = 0; i < 10; i++) STEPS_home(g, e);
      return (Math.atan2(e.vy, e.vx) - a0) * 180 / Math.PI;
    };
    expect(turn(false)).toBe(0);
    expect(turn(true)).toBeGreaterThan(0);
    expect(turn(true)).toBeLessThanOrEqual(60 * 0.16 + 1e-9);
  });

  it('S7 (25%): beat 1 numbs (10), beat 2 only after a hit confuses (12); neither can be blocked', () => {
    const hit = runSkill(wasp, 'parasiteSting', { x: 800, bossX: 1300, block: true, thresholds: [75, 50, 25] });
    const dm = real(hit.ctx).filter(h => h.dmg === 10 || h.dmg === 12);
    expect(dm.map(h => [h.dmg, h.status.kind, h.blocked])).toEqual([[10, 'numb', false], [12, 'confuse', false]]);
    const miss = runSkill(wasp, 'parasiteSting', { x: 800, bossX: 1300, thresholds: [75, 50, 25], knight: () => ({ ...knightRect(800, G - 200), onGround: false }) });
    expect(real(miss.ctx).filter(h => h.dmg === 12)).toHaveLength(0);
    expect(at(75, 50, 25).mods.speedMul).toBe(1.15);
  });

  it('25%: two paper nests (6 hits) send a soldier every 8 s, respecting the cap of 3', () => {
    const f = createFight(wasp);
    for (const t of [75, 50, 25]) f.pending.push(t);
    f.only = ['venomMist'];
    let max = 0;
    for (let i = 0; i < 2500; i++) {
      tick(f, 16, { player: knightRect(200), hitPlayer: () => true });
      max = Math.max(max, f.ents.filter(e => e.kind === 'soldier').length);
    }
    const nests = f.ents.filter(e => e.kind === 'nest');
    expect(nests).toHaveLength(2);
    expect(nests[0].hp).toBe(6);
    expect(max).toBe(3);
  });
});

describe('wasp stagger and fight', () => {
  it('stagger breaks it into a swarm: only the red-edged bee takes damage; it re-forms there after 1.5 s', () => {
    const f = createFight(wasp, { seed: 4 });
    f.boss.state = 'idle'; f.idleUntil = 1e9;
    const step = (spear, swingId) => tick(f, 16, { player: knightRect(300), spear, swingId, hitPlayer: () => true });
    step();
    // land 8 spear hits quickly
    for (let k = 1; k <= 8; k++) step({ left: f.boss.x - 20, right: f.boss.x + 20, top: f.boss.y - 100, bottom: f.boss.y - 20 }, k);
    expect(f.boss.state).toBe('stagger');
    expect(f.boss.hidden).toBe(true);
    const bees = f.ents.filter(e => e.kind === 'bee');
    expect(bees).toHaveLength(7);
    expect(bees.filter(e => e.proxy)).toHaveLength(1);
    for (let i = 0; i < 20; i++) step(); // let the bees scatter
    const proxy = bees.find(e => e.proxy);
    const fake = bees.filter(e => !e.proxy).sort((a, b) => Math.hypot(b.x - proxy.x, b.y - proxy.y) - Math.hypot(a.x - proxy.x, a.y - proxy.y))[0];
    const hp0 = f.boss.hp;
    step({ left: fake.x - 5, right: fake.x + 5, top: fake.y - 5, bottom: fake.y + 5 }, 100);
    expect(f.boss.hp).toBe(hp0);
    step({ left: proxy.x - 5, right: proxy.x + 5, top: proxy.y - 5, bottom: proxy.y + 5 }, 101);
    expect(f.boss.hp).toBeLessThan(hp0);
    let last;
    for (let i = 0; i < 100 && f.boss.state === 'stagger'; i++) { last = { x: proxy.x }; step(); }
    expect(f.boss.hidden).toBe(false);
    expect(Math.abs(f.boss.x - last.x)).toBeLessThan(60);
    expect(f.ents.filter(e => e.kind === 'bee')).toHaveLength(0);
  });

  it('can be beaten: every threshold fires once and the boss dies', () => {
    const { snap, ctx } = simulate({ def: wasp, x: 700, god: true, follow: true, swingEvery: 420, ms: 500000 });
    expect(snap.state).toBe('dead');
    expect(snap.done).toEqual([75, 50, 25]);
    const used = new Set(ctx.events.filter(e => e.type === 'skill').map(e => e.id));
    expect(used.size).toBeGreaterThanOrEqual(6);
  });
});

describe('knight effects (wasp)', () => {
  it('blind, mark, numb and confuse are timed and refresh; blocking a needle clears the mark', () => {
    let pc = applyStatus(newCombat(), { kind: 'mark', ms: 6000 }, 0);
    expect(activeFx(pc, 5999)).toEqual(['mark']);
    expect(activeFx(pc, 6000)).toEqual([]);
    pc = { ...pc, x: 500, facing: 1, mode: 'blockHold' };
    const r = resolveHit(pc, { dmg: 10, sourceX: 800, clears: 'mark' }, 100);
    expect(r.blocked).toBe(true);
    expect(activeFx(r.pc, 200)).toEqual([]);
  });
  it('confusion swaps left and right; numb slows running 40% (and stacks with mud)', () => {
    expect(confuseInput({ left: true, right: false, jump: true }, true)).toEqual({ left: false, right: true, jump: true });
    expect(confuseInput({ left: true, right: false }, false)).toEqual({ left: true, right: false });
    expect(knightSlow(null, ['numb'])).toEqual({ speed: 0.6, jump: 1 });
    expect(knightSlow({ speed: 0.65, jump: 0.8 }, ['numb']).speed).toBeCloseTo(0.39);
    expect(knightSlow(null, [])).toBeUndefined();
  });
});

function STEPS_home(f, e) { BEHAVIOURS.home.ent(f, e, 16); }
