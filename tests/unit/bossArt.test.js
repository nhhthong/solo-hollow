import { describe, it, expect } from 'vitest';
import { readFileSync, readdirSync } from 'node:fs';
import { BOSS_ART, artPath, pickAnim, animConfigs, fxConfigs, entArt, eventFx } from '../../src/boss/art.js';
import { byId } from '../../src/boss/defs/index.js';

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
    it(`${id}: every sheet is a webp strip of frameWidth × frames`, () => {
      expect(m.id).toBe(id);
      const files = readdirSync(`assets/bosses/${id}`).filter(f => f.endsWith('.webp') && !f.startsWith('fx_')).map(f => f.slice(0, -5));
      expect(files.sort()).toEqual(Object.keys(m.sheets).sort());
      for (const [sheet, n] of Object.entries(m.sheets)) {
        expect(webpSize(artPath(id, `${sheet}.webp`)), sheet).toEqual({ w: m.frameWidth * n, h: m.frameHeight });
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
    expect(pickAnim('horsefly', snap(), null)).toBeUndefined();
  });

  it('maps states and skill steps to the right animation', () => {
    expect(pick({}, null, { moving: true })).toBe('walk');
    expect(pick({})).toBe('idle');
    expect(pick({ hidden: true })).toBeNull();
    expect(pick({ state: 'dead' })).toBe('death');
    expect(pick({ state: 'stagger' })).toBe('stagger');
    expect(pick({ state: 'skill', skill: 'hornCharge' }, 'telegraph')).toBe('charge_windup');
    expect(pick({ state: 'skill', skill: 'hornCharge' }, 'dash')).toBe('charge_run');
    expect(pick({ state: 'skill', skill: 'hornCharge', flags: { stuck: true } }, 'wait')).toBe('wall_stuck');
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
    const flags = [{}, { stuck: true }, { bellyUp: true }];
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
    expect(entArt('horsefly', ent({ kind: 'wave', vx: 1 }))).toBeNull();
  });

  it('a slam on the floor (stomp, dive landing) plays the shockwave', () => {
    expect(eventFx('beetle', 'stomp')).toEqual({ fx: 'shockwave' });
    expect(eventFx('beetle', 'land')).toEqual({ fx: 'shockwave' });
    expect(eventFx('beetle', 'wallHit')).toBeNull();
    expect(eventFx('horsefly', 'land')).toBeNull();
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
