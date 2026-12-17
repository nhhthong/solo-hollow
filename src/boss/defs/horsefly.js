// Boss 02 — Mòng Đồ Tể (documents/bosses/02-horsefly-butcher.md). Greybox placeholder art.
const W = (p1, p2 = p1, p3 = p2, p4 = p3) => ({ P1: p1, P2: p2, P3: p3, P4: p4 });
const G = 595; // arena floor (ARENA.groundY)

// S1: an orange column follows the knight, the eyes flash (lock), then the hammer drops at 1600 px/s.
const column = { t: 'spawn', kind: 'zone', tag: 'column', at: 'player', w: 180, h: 18, y: 'floor', harmless: true, ai: 'followPlayer', data: { speed: 900 }, skillOnly: true };
const wave = life => ({
  t: 'spawn', kind: 'wave', at: 'boss', w: 50, h: 80, y: 'floor', vx: 500, both: true, wall: 'die', life, dmg: 12,
  knock: { dist: 90, ms: 200 }, look: { color: 0x8b2a1a },
});
const slam = (trackMs, stuckMs, waveLife) => [
  column,
  { t: 'fly', to: 'above', speed: 900, ms: trackMs }, // hovers over the knight while the column tracks
  { t: 'lock', track: 'moving' },
  { t: 'telegraph', kind: 'normal', ms: 250, raw: true },
  { t: 'fly', to: 'ground', aim: true, speed: 1600, hit: { w: 160, h: 120, dmg: 22, kind: 'hammer', knock: { dist: 140, ms: 250 } } },
  { t: 'killTag', tag: 'column' },
  wave(waveLife),
  ...(stuckMs ? [{ t: 'recover', ms: stuckMs, flag: 'stuck' }] : [{ t: 'wait', ms: 150 }]),
];
const rise = { t: 'fly', to: 'hover', speed: 700 };

// S4 proboscis lunge: grab, 3 sucks of 5 that heal 3% each (8% cap per phase), bleed, then flung 200 px.
const lance = [
  { t: 'face' }, { t: 'telegraph', kind: 'grab', ms: 550, track: true },
  { t: 'lock' },
  { t: 'lunge', speed: 1300, dist: 500,
    hit: { w: 120, h: 90, ox: 100, lift: 30, grab: { ticks: 3, tickMs: 300, tickDmg: 5, heal: 0.03, ox: 110, lift: 30, status: { kind: 'bleed', ms: 4000 }, throw: { dist: 200, ms: 300 } } } },
  { t: 'if', cond: { hit: true }, then: [{ t: 'holdWait' }, { t: 'recover', ms: 500 }], else: [{ t: 'recover', ms: 800 }] },
  rise,
];

const maggot = {
  kind: 'maggot', tag: 'maggot', cap: 4, w: 60, h: 36, y: 'ceil', warn: 600, marker: 'floor', ay: 2600, floor: 'land',
  onLand: 'crawlOnLand', hp: 3, minion: true, dmg: 10, data: { speed: 100, dmg: 10 }, look: { color: 0xe8e0c0 },
};

export default {
  id: 'horsefly', name: 'Mòng Đồ Tể', hpHits: 60, contactDmg: 12,
  size: { w: 180, h: 150 }, flying: true, hoverY: 330, slamY: 300,
  walk: { speed: 220, stopAt: 220, rise: 400 },
  stagger: { hits: 8, windowMs: 6000, ms: 1500 },
  opener: 'hammerSlam', afterStagger: 'zigzagDash',
  healCapPerPhase: 0.08,
  mud: { cycleMs: 6000, warnMs: 1000, slow: { speed: 0.65, jump: 0.8 }, diverTag: 'maggot', diveDmg: 14 },
  look: { color: 0x6b6b6b, phaseColors: [0x6b6b6b, 0x74605a, 0x7e5048, 0x8a3c34], accent: 0x8b2a1a, eyes: 0x40e0a0 },
  skills: {
    hammerSlam: { range: 'any', weight: W(3), cooldownMs: 2500, timeline: [...slam(700, 1000, 700), rise] },
    // S2: spin the hammer, dive to the floor and roll wall to wall (150 px high: jump it), bounce back up.
    hammerSpin: {
      range: 'any', weight: W(2), cooldownMs: 3500,
      timeline: [
        { t: 'face' }, { t: 'telegraph', kind: 'normal', ms: 600, track: true },
        { t: 'fly', to: 'ground', dx: 220, speed: 1000, hit: { w: 150, h: 150, dmg: 18, kind: 'spin' } },
        { t: 'dash', speed: 700, until: 'wall', hit: { w: 150, h: 150, dmg: 18, kind: 'spin', knock: { dist: 140, ms: 250 } } },
        rise, { t: 'recover', ms: 700 },
      ],
    },
    // S3: boomerang — out low (jump it), back high (stay on the ground). From P3 40% chains the lance meanwhile.
    hammerThrow: {
      range: 'far', weight: W(2), cooldownMs: 3500,
      timeline: [
        { t: 'face' }, { t: 'telegraph', kind: 'normal', ms: 500 },
        { t: 'spawn', kind: 'hammer', tag: 'hammer', at: 'boss', ox: 100, w: 110, h: 90, y: G - 100, ai: 'boomerang',
          data: { speed: 1100, high: 300 }, dmg: 18, knock: { dist: 120, ms: 250 }, look: { color: 0x8b2a1a } },
        { t: 'set', flag: 'unarmed' },
        { t: 'if', cond: { phase: 3, chance: 0.4 }, then: lance },
        { t: 'waitTag', tag: 'hammer' },
        { t: 'set', flag: 'unarmed', value: false },
        { t: 'recover', ms: 600 },
      ],
    },
    bloodLance: { range: 'any', weight: W(2, 2, 3, 3), cooldownMs: 3000, pity: 4, timeline: lance },
    // S5: three dashes; a knight that stands still is missed (trackMoving).
    zigzagDash: {
      range: 'any', weight: W(2, 2, 1, 2), cooldownMs: 2500,
      timeline: [
        rise,
        { t: 'repeat', n: 3, steps: [
          { t: 'telegraph', kind: 'normal', ms: 350, track: true },
          { t: 'lock', track: 'moving' },
          { t: 'lunge', speed: 1100, dist: 700, hit: { w: 180, h: 150, dmg: 15, kind: 'body' } },
        ] },
        { t: 'recover', ms: 600 }, rise,
      ],
    },
  },
  extraSkills: {
    // S6 (50%): three egg clusters on the ceiling; after 4 s each drops a maggot (cap 4).
    eggCeiling: {
      range: 'any', weight: W(0, 0, 2, 1), cooldownMs: 9000, minionCap: 4, minionTag: 'maggot',
      timeline: [
        { t: 'telegraph', kind: 'normal', ms: 600 },
        { t: 'fly', to: 'ceil', speed: 900 },
        { t: 'spawn', kind: 'egg', tag: 'egg', at: 'random', n: 3, minGap: 300, w: 70, h: 60, y: 'ceil', harmless: true,
          life: 4000, onExpire: 'spawnThen', look: { color: 0xd8d0a0 }, data: { then: maggot } },
        { t: 'recover', ms: 500 }, rise,
      ],
    },
    // S7 (25%): roar; half the arena floods with mud for the rest of the fight (see PASSIVES.mud).
    mudFlood: {
      range: 'any', weight: W(0), cooldownMs: 999999,
      timeline: [{ t: 'telegraph', kind: 'normal', ms: 800 }, { t: 'startPassive', id: 'mud' }, { t: 'recover', ms: 400 }],
    },
  },
  mutations: {
    // S1+: three slams (first tracks 700 ms, then 450), only the third gets stuck; slam 2–3 waves go 500 px.
    75: { type: 'upgrade', skill: 'hammerSlam', patch: { timeline: [...slam(700, 0, 700), ...slam(450, 0, 1000), ...slam(450, 1000, 1000), rise] } },
    50: { type: 'add', skill: 'eggCeiling' },
    25: { type: 'add', skill: 'mudFlood', force: 'mudFlood', plus: { idleMin: true, bleedMs: 6000 } },
  },
};
