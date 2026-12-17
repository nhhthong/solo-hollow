// Boss 04 — Ảnh Châm Nhẫn Giả (documents/bosses/04-wasp-shinobi.md). Greybox placeholder art.
const W = (p1, p2 = p1, p3 = p2, p4 = p3) => ({ P1: p1, P2: p2, P3: p3, P4: p4 });

// A thrown needle: sticks in the floor 1.5 s (harmless), homes 60°/s while the knight is marked, blocking one clears the mark.
const needle = { kind: 'needle', at: 'boss', ox: 40, lift: 75, w: 30, h: 14, floor: 'land', onLand: 'stick', wall: 'die', dieOnHit: true,
  clears: 'mark', ai: 'home', data: { turnDeg: 60, stickMs: 1500 } };
// S2 body: from a ceiling corner, a faint diagonal line tracks the knight during the windup, then locks.
const dive = [
  { t: 'telegraph', kind: 'normal', ms: 450, line: true },
  { t: 'lock' },
  { t: 'lunge', toFloor: true, speed: 1500, hit: { w: 80, h: 120, dmg: 18, knock: { dist: 120, ms: 250 } } },
];
const clones = (n, extra = {}) => [
  { t: 'telegraph', kind: 'normal', ms: 600 },
  { t: 'clones', n, dmg: 12, gap: 300, windMs: 450, moveMs: 400, ...extra },
  { t: 'fly', to: 'slot', speed: 4000, ms: 400 },
  { t: 'waitUntil', key: 'turnAt' },
  ...dive,
  { t: 'waitTag', tag: 'clone' },
  { t: 'recover', ms: 800, flag: 'stuck' },
];

export default {
  id: 'wasp', name: 'Ảnh Châm Nhẫn Giả', hpHits: 55, contactDmg: 10,
  size: { w: 100, h: 150 }, flying: true, hoverY: 380, shadow: true,
  walk: { speed: 260, stopAt: 350, rise: 500 },
  stagger: { hits: 8, windowMs: 6000, ms: 1500 },
  swarm: { n: 7, size: 40 }, // stagger: breaks into bees, the red-edged one is real
  soldierCap: 3,
  opener: 'stingerFan', afterStagger: 'diveSting',
  // Amber and black; P4 the stripes glow (diegetic HP, §2).
  look: { color: 0xe0b020, phaseColors: [0xe0b020, 0xd8a820, 0xd09a20, 0xffc830], accent: 0xb8a890, stripes: true },
  skills: {
    // S1: five needles 12° apart at 900 px/s (≈125 px gaps at 600 px), aimed at the knight.
    stingerFan: {
      range: ['far', 'mid'], weight: W(3, 3, 2, 2), cooldownMs: 2000,
      timeline: [
        { t: 'face' }, { t: 'telegraph', kind: 'normal', ms: 450, track: true },
        { t: 'spawn', ...needle, n: 5, fan: 12, aim: true, vx: 900, dmg: 10 },
        { t: 'recover', ms: 500 },
      ],
    },
    // S2: up to the ceiling corner on the knight's side, dive at 1500 px/s; the sting sticks 700 ms.
    diveSting: {
      range: 'any', weight: W(3), cooldownMs: 1800,
      timeline: [
        { t: 'fly', to: 'corner', speed: 2600, ms: 400 },
        ...dive,
        { t: 'recover', ms: 700, flag: 'stuck' },
      ],
    },
    // S3: paper smoke, gone 600 ms, appears 150 px behind the knight with a whoosh, 450 ms windup, slash 16.
    smokeVanish: {
      range: 'any', weight: W(2), cooldownMs: 4000,
      timeline: [
        { t: 'face' }, { t: 'wait', ms: 300 }, // throws the paper bomb (no attack yet: the threat is the 450 ms windup behind)
        { t: 'spawn', kind: 'smoke', at: 'boss', w: 300, h: 300, lift: -60, harmless: true, life: 1400, look: { color: 0xb8a890 } },
        { t: 'emit', event: 'smoke' },
        { t: 'hide' }, { t: 'wait', ms: 600 },
        { t: 'warpBehind', dist: 150, floor: true }, { t: 'hide', value: false }, { t: 'emit', event: 'whoosh' },
        { t: 'telegraph', kind: 'normal', ms: 450 },
        { t: 'hitbox', w: 140, h: 130, ox: 60, ms: 150, dmg: 16, knock: { dist: 100, ms: 200 } },
        { t: 'if', cond: { blocked: true, chance: 0.5 }, then: [{ t: 'next', skill: 'venomMist' }] }, // spray the knight still behind the shield
        { t: 'recover', ms: 600 },
      ],
    },
    // S4: two clones on the ceiling, all three dive in random order 300 ms apart; only the real one casts a shadow.
    cloneDive: { range: 'any', weight: W(1, 2, 3, 3), cooldownMs: 7000, pity: 6, timeline: clones(2) },
    // S5: venom mist cone 400 px ahead for 2.5 s: 4 per 0.5 s and blindness that lasts 3 s after leaving it.
    venomMist: {
      range: 'near', weight: W(2, 1, 1, 1), cooldownMs: 6000,
      timeline: [
        { t: 'face' }, { t: 'fly', to: 'low', speed: 900 },
        { t: 'telegraph', kind: 'normal', ms: 500 },
        { t: 'spawn', kind: 'mist', at: 'boss', ox: 220, w: 400, h: 200, y: 'floor', life: 2500, dmg: 4, tickMs: 500, noIframes: true,
          unblockable: true, status: { kind: 'blind', ms: 3000 }, look: { color: 0x9ad04a } },
        { t: 'wait', ms: 2500 },
        { t: 'recover', ms: 600 },
      ],
    },
  },
  extraSkills: {
    // S6 (75%): one fast needle; a hit marks the knight 6 s (needles home, two soldiers come). Block a needle to clear it.
    alarmMark: {
      range: 'any', weight: W(0, 3, 2, 2), cooldownMs: 5000,
      timeline: [
        { t: 'face' }, { t: 'emit', event: 'pheromone' }, { t: 'telegraph', kind: 'normal', ms: 350, track: true },
        { t: 'spawn', ...needle, kind: 'markNeedle', aim: true, vx: 1300, dmg: 8, status: { kind: 'mark', ms: 6000 }, onHit: 'alarm',
          data: { ...needle.data, summon: 2 }, look: { color: 0xff9a2e } },
        { t: 'recover', ms: 500 },
      ],
    },
    // S7 (25%): purple flash, short lunge; a hit numbs (run −40%, 2 s), then 600 ms later a head sting confuses (2.5 s). Unblockable.
    parasiteSting: {
      range: 'any', weight: W(0, 0, 0, 3), cooldownMs: 5000,
      timeline: [
        { t: 'fly', to: 'besidePlayer', dx: 300, speed: 1400 }, { t: 'face' },
        { t: 'telegraph', kind: 'grab', ms: 450 },
        { t: 'dash', speed: 1400, until: 'dist', dist: 350, stopOnHit: true,
          hit: { w: 90, h: 120, ox: 40, dmg: 10, unblockable: true, status: { kind: 'numb', ms: 2000 } } },
        { t: 'if', cond: { hit: true },
          then: [
            { t: 'telegraph', kind: 'grab', ms: 600, raw: true },
            { t: 'hitbox', w: 120, h: 140, ox: 60, lift: 40, ms: 150, dmg: 12, unblockable: true, ignoreIframes: true, status: { kind: 'confuse', ms: 2500 } }, // beat 2 lands inside beat 1's i-frames
            { t: 'recover', ms: 700 },
          ],
          else: [{ t: 'recover', ms: 800 }] },
      ],
    },
  },
  mutations: {
    75: { type: 'add', skill: 'alarmMark' },
    // S4+: four clones, each throws a needle first; their fake shadows flicker at 3 Hz.
    50: { type: 'upgrade', skill: 'cloneDive', patch: { timeline: clones(4, { needle: { dmg: 10, speed: 900 }, fakeShadow: true }) } },
    // Take the nest: S7, speed ×1.15, two paper nests on the walls.
    25: { type: 'add', skill: 'parasiteSting', plus: { speedMul: 1.15 } },
  },
  passives: [{ id: 'nests', at: 25, hp: 6, everyMs: 8000 }],
};
