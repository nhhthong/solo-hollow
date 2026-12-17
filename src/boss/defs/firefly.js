// Boss 05 — Huỳnh Mẫu Đèn Tàn (documents/bosses/05-firefly-matriarch.md). Greybox placeholder art.
import { code } from '../firefly.js';
import { ARENA } from '../fight.js';

const W = (p1, p2 = p1, p3 = p2, p4 = p3) => ({ P1: p1, P2: p2, P3: p3, P4: p4 });
const MID = (ARENA.minX + ARENA.maxX) / 2, HOVER = 300, HIGH = ARENA.ceilY + 110; // HIGH: body bottom near the ceiling
const swarm = (n, extra = {}) => [
  { t: 'face' }, code('syncSwarm'),
  { t: 'motes', n, ms: 6000, cycle: 1200, preview: 300, flash: 200, dmg: 10, ...extra },
  { t: 'recover', ms: 400 },
];
const dash = [
  { t: 'telegraph', kind: 'normal', ms: 350, track: true },
  { t: 'lock' },
  { t: 'lunge', speed: 1400, past: 300, hit: { w: 170, h: 90, dmg: 20, knock: { dist: 120, ms: 250 } }, trail: { h: 60, dmg: 10, life: 600 } },
];

export default {
  id: 'firefly', name: 'Huỳnh Mẫu Đèn Tàn', hpHits: 60, contactDmg: 10,
  size: { w: 170, h: 90 }, flying: true, hoverY: HOVER,
  walk: { speed: 220, stopAt: 400, rise: 450 },
  stagger: { hits: 9, windowMs: 6000, ms: 1500 }, // the lamp goes out and she drops (arena dark)
  opener: 'coldBeams', afterStagger: 'lanternDash',
  look: { color: 0x3a2a1a, accent: 0xff9070, lamp: 0xd8ff60, red: 0xff3a2a, firefly: true },
  skills: {
    // S1 ▬: from the middle of the arena, 5 cold beams fanned over the lower half (≥ 180 px gaps on the floor).
    coldBeams: {
      range: 'any', weight: W(3, 2, 2, 2), cooldownMs: 3000,
      timeline: [
        { t: 'fly', to: { x: MID, y: HIGH }, speed: 900 }, { t: 'face' },
        code('coldBeams'),
        { t: 'beams', n: 5, w: 40, warn: 500, activeMs: 400, dmg: 18 },
        { t: 'wait', ms: 900 },
        { t: 'recover', ms: 700 },
      ],
    },
    // S2 ●●: 10 motes drift for 6 s and flash together every 1.2 s (300 ms brighter first). Never two swarms at once.
    syncSwarm: { range: 'any', weight: W(2, 2, 3, 2), cooldownMs: 8000, minionCap: 1, minionTag: 'mote', timeline: swarm(10) },
    // S3 ●●●: three dashes through the knight at 1400 px/s, each leaving a light trail 600 ms.
    lanternDash: {
      range: 'any', weight: W(3), cooldownMs: 2500,
      timeline: [{ t: 'face' }, code('lanternDash'), ...dash, ...dash, ...dash, { t: 'recover', ms: 800 }],
    },
    // S4 ▬●: 3 coral lures (the knight's HP colour) drift in; armed at 150 px they explode after 500 ms (16, unblockable).
    lureLights: {
      range: 'any', weight: W(2), cooldownMs: 5000,
      timeline: [
        { t: 'face' }, code('lureLights'),
        { t: 'lures', n: 3, speed: 120, armR: 150, armMs: 500, lifeMs: 10000, blast: { r: 150, dmg: 16 } },
        { t: 'recover', ms: 500 },
      ],
    },
    // S5 ◢: 3 glowworms crawl in (2 hits each) and latch on: 3/s and −30% speed until 2 jumps or 2 swings.
    glowworms: {
      range: 'any', weight: W(2, 2, 1, 1), cooldownMs: 7000, minionCap: 3, minionTag: 'larva',
      timeline: [
        code('glowworms'),
        { t: 'glowworms', n: 3, cap: 3, speed: 150, dps: 3, slow: 0.3 },
        { t: 'recover', ms: 600 },
      ],
    },
  },
  extraSkills: {
    // S6 (75%): every 15 s three slow blinks, then 5 s of darkness (only eyes and flash codes show; only S3/S4).
    blackout: { range: 'any', weight: W(0), timeline: [{ t: 'blackout' }] },
    // S7 (25%): eats every mote and larva left (+1 s of red each); then red 2.5 s / yellow 3 s: hits while red spray back 6.
    toxicBlood: {
      range: 'any', weight: W(0),
      timeline: [
        { t: 'telegraph', kind: 'normal', ms: 600 },
        { t: 'devour', speed: 1400, maxMs: 3000 },
        { t: 'startPassive', id: 'toxic' },
        { t: 'recover', ms: 600 },
      ],
    },
    // Lóe Cuối (≤ 5%, once): ▬▬▬, the dark behind her back is safe for 1.5 s, then light everywhere else (30); 3 s exhausted.
    finalFlare: {
      range: 'any', weight: W(0),
      timeline: [
        { t: 'fly', to: { x: MID, y: HOVER }, speed: 900 }, { t: 'face' },
        code('finalFlare'),
        { t: 'finalFlare', ms: 1500, margin: 60, dmg: 30 },
        { t: 'set', flag: 'exhausted' }, { t: 'fly', to: 'ground', speed: 900 }, { t: 'wait', ms: 3000 }, { t: 'set', flag: 'exhausted', value: false },
      ],
    },
  },
  mutations: {
    75: { type: 'add', skill: 'blackout', force: 'blackout' },
    // S2+ relay wave: 18 motes in 3 rows, the flash runs wall to wall at 900 px/s.
    50: { type: 'upgrade', skill: 'syncSwarm', patch: { timeline: swarm(18, { rows: 3, wave: 900 }) } },
    25: { type: 'add', skill: 'toxicBlood', force: 'toxicBlood', plus: { idleMin: true } },
  },
  passives: [{ id: 'lantern' }, { id: 'wane', at: 25, perSec: 0.004 }],
};
