import { describe, it, expect } from 'vitest';
import { readFileSync, readdirSync } from 'node:fs';
import { BOSS_ART, artPath, pickAnim, animConfigs, fxConfigs, entArt, eventFx } from '../../src/boss/art/index.js';
import { byId } from '../../src/boss/defs/index.js';
import { ARENA, currentStep } from '../../src/boss/sim.js';
import { snapshot } from '../../src/boss/fight.js';
import { simulate } from './bossSim.js';

const manifest = id => JSON.parse(readFileSync(artPath(id, 'manifest.json'), 'utf8'));
// WebP VP8X header: canvas width-1 / height-1 as 24-bit little endian at bytes 24 and 27.
function webpSize(file) {
  const b = readFileSync(file);
  expect(b.toString('latin1', 12, 16)).toBe('VP8X');
  return { w: b.readUIntLE(24, 3) + 1, h: b.readUIntLE(27, 3) + 1 };
}

describe('boss art manifests (README §2.2)', () => {
  for (const id of BOSS_ART) {
    const m = manifest(id);
    it(`${id}: every sheet is a webp of whole frames, in a strip or a grid that holds them all`, () => {
      expect(m.id).toBe(id);
      const files = readdirSync(`assets/bosses/${id}`).filter(f => f.endsWith('.webp') && !f.startsWith('fx_')).map(f => f.slice(0, -5));
      expect(files.sort()).toEqual(Object.keys(m.sheets).sort());
      for (const [sheet, n] of Object.entries(m.sheets)) {
        const { w, h } = webpSize(artPath(id, `${sheet}.webp`)), cols = w / m.frameWidth, rows = h / m.frameHeight;
        expect(Number.isInteger(cols) && Number.isInteger(rows), sheet).toBe(true);
        expect(cols * rows, sheet).toBeGreaterThanOrEqual(n);
        expect(cols * (rows - 1), sheet).toBeLessThan(n); // no empty row
        if (rows > 1) expect(w, sheet).toBeLessThanOrEqual(4096); // a grid only where a strip would pass the GPU limit
      }
    });
    it(`${id}: every FX sheet is a webp strip of frameWidth × frames`, () => {
      const files = readdirSync(`assets/bosses/${id}`).filter(f => f.startsWith('fx_') && f.endsWith('.webp')).map(f => f.slice(3, -5));
      expect(files.sort()).toEqual(Object.keys(m.fx ?? {}).sort());
      for (const [name, s] of Object.entries(m.fx ?? {})) {
        expect(webpSize(artPath(id, `fx_${name}.webp`)), name).toEqual({ w: s.frameWidth * s.frames, h: s.frameHeight });
        expect(s.originY).toBeGreaterThan(0);
        expect(s.originY).toBeLessThanOrEqual(1);
      }
      for (const c of fxConfigs(id, m)) {
        const n = m.fx[c.texture.split('.')[2].slice(3)].frames;
        expect(c.start, c.key).toBeGreaterThanOrEqual(0);
        expect(c.end, c.key).toBe(n - 1);
        expect(c.start, c.key).toBeLessThanOrEqual(c.end);
      }
    });
    it(`${id}: every anim stays inside its sheet`, () => {
      for (const c of animConfigs(id, m)) {
        const sheet = c.texture.split('.')[2];
        expect(m.sheets[sheet], c.key).toBeGreaterThan(0);
        expect(c.start).toBeGreaterThanOrEqual(0);
        expect(c.end).toBeLessThan(m.sheets[sheet]);
        expect(c.start).toBeLessThanOrEqual(c.end);
      }
    });
  }
});

describe('pickAnim (beetle)', () => {
  const m = manifest('beetle');
  const snap = (o = {}) => ({ state: 'idle', skill: null, hidden: false, hold: null, flags: {}, ...o });
  const pick = (o, t, ctx) => pickAnim('beetle', snap(o), t ? { t } : null, ctx);

  it('bosses without art fall back to the greybox', () => {
    expect(pickAnim('wasp', snap(), null)).toBeUndefined();
  });

  it('maps states and skill steps to the right animation', () => {
    expect(pick({}, null, { moving: true })).toBe('walk');
    expect(pick({})).toBe('idle');
    expect(pick({ hidden: true })).toBeNull();
    expect(pick({ state: 'dead' })).toBe('death');
    expect(pick({ state: 'stagger' })).toBe('stagger');
    expect(pick({ state: 'skill', skill: 'hornCharge' }, 'telegraph')).toBe('charge_windup');
    expect(pick({ state: 'skill', skill: 'hornCharge' }, 'dash')).toBe('charge_run');
    expect(pick({ state: 'skill', skill: 'hornCharge', flags: { stuck: true } }, 'recover')).toBe('wall_stuck');
    expect(pick({ state: 'skill', skill: 'hornCharge', flags: { toppled: true } }, 'recover')).toBe('land_exposed');
    expect(pick({ state: 'skill', skill: 'stomp' }, 'telegraph')).toBe('stomp_raise');
    expect(pick({ state: 'skill', skill: 'stomp' }, 'hitbox')).toBe('stomp_slam');
    expect(pick({ state: 'skill', skill: 'elytraDive', flags: { bellyUp: true } }, 'wait')).toBe('land_exposed');
    expect(pick({ state: 'skill', skill: 'pincerGrab', hold: {} }, 'wait')).toBe('pincer_hold');
    expect(pick({ state: 'skill', skill: 'pincerGrab' }, 'recover', { held: true })).toBe('throw');
    expect(pick({ state: 'skill', skill: 'pincerGrab' }, 'recover')).toBe('idle');
  });

  it('every pick of every beetle skill and step exists in the manifest', () => {
    const def = byId('beetle');
    const skills = [...Object.keys(def.skills), ...Object.keys(def.extraSkills ?? {})];
    const states = ['idle', 'intro', 'stagger', 'transform', 'dead', 'skill'];
    const steps = [null, 'telegraph', 'dash', 'spawn', 'recover', 'face', 'fall', 'hitbox', 'wait', 'holdWait', 'next', 'boss'];
    const flags = [{}, { stuck: true }, { toppled: true }, { bellyUp: true }];
    const seen = new Set();
    for (const state of states) for (const skill of skills) for (const t of steps) for (const f of flags)
      for (const hold of [null, {}]) for (const held of [false, true]) for (const moving of [false, true]) {
        const a = pick({ state, skill, flags: f, hold }, t, { held, moving });
        if (a === null) continue;
        expect(m.anims, `${state}/${skill}/${t}`).toHaveProperty(a);
        seen.add(a);
      }
    expect([...seen].sort()).toEqual(Object.keys(m.anims).sort());
  });
});

describe('beetle FX (entArt, eventFx)', () => {
  const m = manifest('beetle');
  const ent = o => ({ x: 0, y: 0, w: 60, h: 60, age: 0, ...o });

  it('falling bark: hidden while its floor warning shows, then the chunk turning, bursting where it ends', () => {
    expect(entArt('beetle', ent({ kind: 'rock', tag: 'bark', warn: 500, armed: false }))).toBeNull();
    const a = entArt('beetle', ent({ kind: 'rock', tag: 'bark', warn: 500, armed: true, age: 800 }));
    expect(a).toMatchObject({ fx: 'bark', frame: 0, endFx: 'bark' });
    expect(a.rot).toBeGreaterThan(0);
  });

  it('shockwave faces the way it travels; erupt waits for its warning; grubs crawl or idle facing their way', () => {
    expect(entArt('beetle', ent({ kind: 'wave', vx: 600 }))).toMatchObject({ fx: 'wave', flipX: false });
    expect(entArt('beetle', ent({ kind: 'wave', vx: -600 }))).toMatchObject({ fx: 'wave', flipX: true });
    expect(entArt('beetle', ent({ kind: 'erupt', warn: 600, armed: false }))).toBeNull();
    expect(entArt('beetle', ent({ kind: 'erupt', warn: 600, armed: true }))).toMatchObject({ fx: 'grub_erupt' });
    expect(entArt('beetle', ent({ kind: 'grub', vx: 0 }))).toMatchObject({ fx: 'grub_idle', flipX: false });
    expect(entArt('beetle', ent({ kind: 'grub', vx: -120, dir: -1 }))).toMatchObject({ fx: 'grub_crawl', flipX: true });
  });

  it('other entities and bosses without FX keep the greybox', () => {
    expect(entArt('beetle', ent({ kind: 'zone', tag: 'shadow' }))).toBeNull();
    expect(entArt('beetle', ent({ kind: 'hitbox' }))).toBeNull();
    expect(entArt('wasp', ent({ kind: 'wave', vx: 1 }))).toBeNull();
  });

  it('a slam on the floor (stomp, dive landing) plays the shockwave', () => {
    expect(eventFx('beetle', 'stomp')).toEqual({ fx: 'shockwave' });
    expect(eventFx('beetle', 'land')).toEqual({ fx: 'shockwave' });
    expect(eventFx('beetle', 'wallHit')).toBeNull();
    expect(eventFx('wasp', 'land')).toBeNull();
  });

  it('every FX that entArt and eventFx name is in the manifest', () => {
    const kinds = [{ kind: 'rock', tag: 'bark', armed: true }, { kind: 'wave', vx: 1 }, { kind: 'erupt' }, { kind: 'grub', vx: 1 }, { kind: 'grub', vx: 0 }];
    for (const k of kinds) {
      const a = entArt('beetle', ent(k));
      expect(m.fx, k.kind).toHaveProperty(a.fx);
      if (a.endFx) expect(m.fx).toHaveProperty(a.endFx);
    }
    expect(m.fx).toHaveProperty(eventFx('beetle', 'stomp').fx);
  });
});

describe('horsefly art (pickAnim, entArt, eventFx)', () => {
  const m = manifest('horsefly');
  const snap = (o = {}) => ({ state: 'idle', skill: null, hidden: false, hold: null, flags: {}, ...o });
  const pick = (o, st, ctx) => pickAnim('horsefly', snap(o), st, ctx);
  const sk = (skill, o = {}) => ({ state: 'skill', skill, ...o });
  const ent = o => ({ x: 0, y: 0, w: 60, h: 60, age: 0, ...o });

  it('hovers with its hammer, bare while the hammer is thrown, and flies when it moves', () => {
    expect(pick({})).toBe('idle_hover');
    expect(pick({}, null, { moving: true })).toBe('fly');
    expect(pick({ flags: { unarmed: true } })).toBe('unarmed_hover');
    expect(pick({ state: 'intro' })).toBe('roar');
    expect(pick({ state: 'stagger' })).toBe('stagger_ground');
    expect(pick({ state: 'dead' })).toBe('death');
  });

  it('maps each skill step to its anim', () => {
    expect(pick(sk('hammerSlam'), { t: 'fly', to: 'above' })).toBe('slam_windup');
    expect(pick(sk('hammerSlam'), { t: 'telegraph' })).toBe('slam_windup');
    expect(pick(sk('hammerSlam'), { t: 'fly', to: 'ground' })).toBe('slam_drop');
    expect(pick(sk('hammerSlam', { flags: { stuck: true } }), { t: 'recover' })).toBe('hammer_stuck');
    expect(pick(sk('hammerSlam'), { t: 'fly', to: 'hover' })).toBe('fly');
    expect(pick(sk('hammerSpin'), { t: 'dash' })).toBe('spin');
    expect(pick(sk('hammerThrow'), { t: 'telegraph' })).toBe('throw_windup');
    expect(pick(sk('hammerThrow'), { t: 'spawn' })).toBe('throw_release');
    expect(pick(sk('hammerThrow', { flags: { unarmed: true } }), { t: 'waitTag' })).toBe('unarmed_hover');
    expect(pick(sk('hammerThrow'), { t: 'recover' })).toBe('catch');
    expect(pick(sk('bloodLance'), { t: 'telegraph', kind: 'grab' })).toBe('lance_windup');
    expect(pick(sk('bloodLance'), { t: 'lunge' })).toBe('lance_dash');
    expect(pick(sk('bloodLance', { hold: {} }), { t: 'holdWait' })).toBe('drain');
    expect(pick(sk('zigzagDash'), { t: 'lunge' })).toBe('zigzag');
    expect(pick(sk('eggCeiling'), { t: 'fly', to: 'ceil' })).toBe('lay_eggs');
    expect(pick(sk('mudFlood'), { t: 'telegraph' })).toBe('roar');
  });

  it('every pick of every horsefly skill and step exists in the manifest, and every anim is used', () => {
    const def = byId('horsefly');
    const skills = [...Object.keys(def.skills), ...Object.keys(def.extraSkills ?? {})];
    const states = ['idle', 'intro', 'stagger', 'transform', 'dead', 'skill'];
    const steps = [null, { t: 'telegraph' }, { t: 'telegraph', kind: 'grab' }, { t: 'face' }, { t: 'lock' }, { t: 'lunge' }, { t: 'dash' },
      { t: 'spawn' }, { t: 'spawn', kind: 'wave' }, { t: 'set' }, { t: 'waitTag' }, { t: 'recover' }, { t: 'wait' }, { t: 'killTag' },
      { t: 'holdWait' }, { t: 'startPassive' }, ...['above', 'ground', 'hover', 'ceil'].map(to => ({ t: 'fly', to }))];
    const flags = [{}, { stuck: true }, { unarmed: true }];
    const seen = new Set();
    for (const state of states) for (const skill of skills) for (const st of steps) for (const f of flags)
      for (const hold of [null, {}]) for (const moving of [false, true]) {
        const a = pick({ state, skill, flags: f, hold }, st, { moving });
        expect(m.anims, `${state}/${skill}/${st?.t}`).toHaveProperty(a);
        seen.add(a);
      }
    expect([...seen].sort()).toEqual(Object.keys(m.anims).sort());
  });

  it('entities: the hammer spins its way, eggs hang then hatch, maggots fall curled, crawl, snorkel in mud', () => {
    expect(entArt('horsefly', ent({ kind: 'hammer', vx: -900 }))).toMatchObject({ fx: 'hammer', flipX: true });
    expect(entArt('horsefly', ent({ kind: 'wave', vx: 500 }))).toMatchObject({ fx: 'wave', flipX: false });
    expect(entArt('horsefly', ent({ kind: 'egg' }))).toMatchObject({ fx: 'egg_idle', endFx: 'egg_hatch' });
    expect(entArt('horsefly', ent({ kind: 'maggot', warn: 600, armed: false }))).toBeNull();
    expect(entArt('horsefly', ent({ kind: 'maggot', warn: 600, armed: true }))).toMatchObject({ fx: 'maggot_lunge', frame: 0 });
    expect(entArt('horsefly', ent({ kind: 'maggot', onFloor: true, dir: -1 }))).toMatchObject({ fx: 'maggot_crawl', flipX: true });
    expect(entArt('horsefly', ent({ kind: 'maggot', onFloor: true, submerged: true }))).toMatchObject({ fx: 'snorkel' });
    expect(entArt('horsefly', ent({ kind: 'mud' }))).toMatchObject({ fx: 'mud', tile: true });
    expect(entArt('horsefly', ent({ kind: 'zone', tag: 'column' }))).toBeNull(); // the tracking column stays a marker
    expect(eventFx('horsefly', 'slam')).toEqual({ fx: 'shockwave' });
    expect(eventFx('horsefly', 'catch')).toBeNull();
  });

  it('every FX that entArt and eventFx name is in the manifest, ground FX stand on their bottom, eggs hang by the top', () => {
    const kinds = [{ kind: 'hammer' }, { kind: 'wave', vx: 1 }, { kind: 'egg' }, { kind: 'maggot' }, { kind: 'maggot', onFloor: true },
      { kind: 'maggot', onFloor: true, submerged: true }, { kind: 'mud' }];
    for (const k of kinds) {
      const a = entArt('horsefly', ent(k));
      expect(m.fx, k.kind).toHaveProperty(a.fx);
      if (a.endFx) expect(m.fx).toHaveProperty(a.endFx);
    }
    expect(m.fx).toHaveProperty('blood_drip'); // bleed drips (view)
    for (const n of ['shockwave', 'wave', 'maggot_crawl', 'snorkel']) expect(m.fx[n].originY, n).toBeGreaterThan(0.6);
    for (const n of ['egg_idle', 'mud', 'blood_drip']) expect(m.fx[n].originY, n).toBeLessThan(0.3);
  });
});

describe('frog art (pickAnim, entArt)', () => {
  const m = manifest('frog'), G = ARENA.groundY;
  const pick = (skill, step, { y = G, anim = null, flags = {}, hold = null, state = 'skill', moving = false } = {}) =>
    pickAnim('frog', { state, skill, hidden: false, hold, flags, y }, step, { anim, moving });

  it('the sword comes out in the order of the fight: crouch, glint, dash, resheathe', () => {
    expect(pick('iaidoFlash', { t: 'telegraph' })).toBe('sheathe_crouch');
    expect(pick('iaidoFlash', { t: 'telegraph', raw: true })).toBe('blade_glint');
    expect(pick('iaidoFlash', { t: 'wait' }, { anim: 'blade_glint' })).toBe('iaido_dash');
    expect(pick('iaidoFlash', { t: 'telegraph', raw: true }, { y: G - 250 })).toBe('wall_cling');
    expect(pick('iaidoFlash', { t: 'recover' })).toBe('resheathe');
  });

  it('the two level cuts of the combo look different', () => {
    expect(pick('tripleCombo', { t: 'dash' }, { anim: 'combo_1_windup' })).toBe('combo_1');
    expect(pick('tripleCombo', { t: 'dash' }, { anim: 'combo_2_windup' })).toBe('combo_2');
    expect(pick('tripleCombo', { t: 'dash' }, { anim: 'combo_2' })).toBe('combo_2');
  });

  it('a recovery holds the attack it ends', () => {
    expect(pick('stillStance', { t: 'recover' }, { anim: 'counter_slash' })).toBe('counter_slash');
    expect(pick('stillStance', { t: 'recover' }, { anim: 'still_stance' })).toBe('idle');
  });

  it('whole fights only pick anims and FX of the manifest, and use all of them', () => {
    const anims = new Set(), fxs = new Set();
    const runs = [...[1, 2, 3, 4, 5, 6].map(seed => ({ seed, follow: seed % 2 === 0, swingEvery: seed % 3 ? 900 : 420 })),
      { x: 1340, ms: 4000 }, { x: 1340, follow: true, swingEvery: 400, ms: 5000, setup: f => { f.forced = 'croakWave'; f.def = { ...f.def, skills: { ...f.def.skills, ...f.def.extraSkills } }; } }]; // stays close to the stance; breaks the croak
    for (const run of runs) {
      let anim = null, x = null;
      simulate({ def: byId('frog'), god: true, x: 600, ...run, until: f => {
        const s = snapshot(f);
        anim = pickAnim('frog', s, currentStep(f), { anim, moving: x !== null && Math.abs(s.x - x) > 0.5 });
        x = s.x;
        if (anim) anims.add(anim);
        for (const e of f.ents) { const a = entArt('frog', e) ?? {}; for (const n of [a.fx, a.endFx, a.reel?.fx]) if (n) fxs.add(n); }
        return s.state === 'dead';
      } });
    }
    expect([...anims].sort()).toEqual(Object.keys(m.anims).sort());
    expect([...fxs].sort()).toEqual(Object.keys(m.fx).sort());
  });
});

describe('firefly art (pickAnim, entArt, marks)', () => {
  const m = manifest('firefly');

  it('every frame but the death ones marks the lamp, each with its own lit frame', () => {
    const sheets = Object.keys(m.sheets).filter(n => n !== 'death');
    expect(Object.keys(m.marks)).toEqual(sheets);
    for (const n of sheets) expect(m.marks[n]).toHaveLength(m.sheets[n]);
    const lit = Object.values(m.marks).flat().map(k => k.lamp[2]);
    expect(lit).toEqual([...lit.keys()]);
    expect(m.fx.lamp.frames).toBe(lit.length);
  });

  it('frames seen in the dark (hover, fly, dash, release) mark both eyes', () => {
    for (const n of ['hover', 'fly', 'dash', 'release']) for (const k of m.marks[n]) expect(k.eyes, n).toHaveLength(2);
  });

  it('toxic blood is thrown from her body, not played at her feet', () => {
    expect(eventFx('firefly', 'toxicSplash')).toEqual({ fx: 'blood', body: true });
  });

  it('whole fights only pick anims and FX of the manifest, and use all of them', () => {
    const anims = new Set(), fxs = new Set(['lamp', 'blood']); // these two: fireflyView.js and the event above
    for (const run of [1, 2, 3, 4].map(seed => ({ seed, follow: seed % 2 === 0, swingEvery: seed % 2 ? 900 : 420 }))) {
      let anim = null, x = null;
      simulate({ def: byId('firefly'), god: true, x: 600, spearBottom: f => f.boss.y + 60, ...run, until: f => {
        const s = snapshot(f);
        anim = pickAnim('firefly', s, currentStep(f), { anim, moving: x !== null && Math.abs(s.x - x) > 0.5 });
        x = s.x;
        if (anim) anims.add(anim);
        for (const e of f.ents) { const a = entArt('firefly', e) ?? {}; for (const n of [a.fx, a.endFx]) if (n) fxs.add(n); }
        return s.state === 'dead';
      } });
    }
    expect([...anims].sort()).toEqual(Object.keys(m.anims).sort());
    expect([...fxs].sort()).toEqual(Object.keys(m.fx).sort());
  });
});
