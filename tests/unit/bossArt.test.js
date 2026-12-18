import { describe, it, expect } from 'vitest';
import { readFileSync, readdirSync } from 'node:fs';
import { BOSS_ART, artPath, pickAnim, animConfigs } from '../../src/boss/art.js';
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
      const files = readdirSync(`assets/bosses/${id}`).filter(f => f.endsWith('.webp')).map(f => f.slice(0, -5));
      expect(files.sort()).toEqual(Object.keys(m.sheets).sort());
      for (const [sheet, n] of Object.entries(m.sheets)) {
        expect(webpSize(artPath(id, `${sheet}.webp`)), sheet).toEqual({ w: m.frameWidth * n, h: m.frameHeight });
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
