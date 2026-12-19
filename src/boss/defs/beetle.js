// Boss 01 — Độc Giác Đại Tướng (documents/bosses/01-beetle-warlord.md). Greybox placeholder art.
const W = (p1, p2 = p1, p3 = p2, p4 = p3) => ({ P1: p1, P2: p2, P3: p3, P4: p4 });

const CHARGE_POSE = { w: 220, h: 160 };
const horn = w => ({ w, h: 160, ox: (w - 200) / 2, dmg: 20, knock: { dist: 220, ms: 300 } });
// Bark chunks fall from the ceiling at random x after a 500 ms orange warning (wall hit, S5).
const bark = (n, warn, dmg) => ({
  t: 'spawn', kind: 'rock', tag: 'bark', at: 'random', n, minGap: 160, w: 80, h: 80, y: 'ceil',
  warn, ay: 2600, floor: 'die', dmg, dieOnHit: true, marker: 'floor', look: { color: 0x8c6a48 },
});
// Stunned on its back for 3 s after the wall hit and after the dive (D-44): takes 1.5x damage, its body doesn't hurt.
const TOPPLED = { w: 260, h: 150 };
const STUN_MS = 3000;
const stunned = (flag, ms = STUN_MS, pose = TOPPLED) => ({ t: 'recover', stun: ms, exposed: 1.5, flag, pose });
// Wall hit: the horn sticks for 0.4 s, then it topples onto its back for the rest of the 3 s.
const wallStuck = [bark(3, 500, 12), stunned('stuck', 400, CHARGE_POSE), stunned('toppled', STUN_MS - 400)];
const wave = (h, speed, dmg, life) => ({
  t: 'spawn', kind: 'wave', at: 'boss', w: 60, h, y: 'floor', vx: speed, both: true, wall: 'die', life, dmg,
  knock: { dist: 90, ms: 200 }, look: { color: 0xd8b070 },
});

export default {
  id: 'beetle', name: 'Độc Giác Đại Tướng', hpHits: 70, contactDmg: 10,
  size: { w: 200, h: 260 }, walk: { speed: 160, stopAt: 300 },
  stagger: { hits: 10, windowMs: 6000, ms: 1500 },
  opener: 'stomp', afterStagger: 'stridulate',
  // Elytra dries from black to olive as it weakens (diegetic HP, §3).
  look: { color: 0x3a2614, phaseColors: [0x3e2c22, 0x6a4422, 0x6e6c34, 0x8a8650], accent: 0xc8a060 },
  skills: {
    // S1: paw the ground, then charge into the wall and topple over, stunned (biggest punish window).
    hornCharge: {
      range: 'any', weight: W(3, 3, 4, 3), cooldownMs: 2500,
      timeline: [
        { t: 'face' }, { t: 'telegraph', kind: 'normal', ms: 650, track: true },
        { t: 'dash', speed: 950, until: 'wall', pose: CHARGE_POSE, hit: horn(200) },
        ...wallStuck,
      ],
    },
    // S2: horn goes under the shield and flips the knight up.
    hornScoop: {
      range: 'near', weight: W(3, 2, 2, 2), cooldownMs: 1800,
      timeline: [
        { t: 'face' }, { t: 'telegraph', kind: 'unblockable', ms: 450, pose: { w: 210, h: 200 } },
        { t: 'dash', speed: 720, until: 'dist', dist: 180, pose: { w: 210, h: 200 },
          hit: { w: 180, h: 90, ox: 40, dmg: 18, unblockable: true, knock: { dist: 120, vy: -1400, ms: 400 } } },
        { t: 'recover', ms: 700 },
      ],
    },
    // S3: two shockwaves (70 px high) run to both walls.
    stomp: {
      range: 'any', weight: W(2), cooldownMs: 2200,
      timeline: [
        { t: 'face' }, { t: 'telegraph', kind: 'normal', ms: 700 },
        { t: 'emit', event: 'stomp' }, wave(70, 600, 15), { t: 'recover', ms: 600 },
      ],
    },
    // S4: clumsy flight off screen, a shadow tracks the knight, locks, then a guard-breaking slam.
    elytraDive: {
      range: ['mid', 'far'], weight: W(1, 2, 2, 2), cooldownMs: 5000,
      timeline: [
        { t: 'telegraph', kind: 'normal', ms: 800 },
        { t: 'hide' },
        { t: 'spawn', kind: 'zone', tag: 'shadow', at: 'player', w: 220, h: 18, y: 'floor', harmless: true, ai: 'followPlayer', data: { speed: 650 }, skillOnly: true },
        { t: 'wait', ms: 900 }, { t: 'stopAi', tag: 'shadow' },
        { t: 'telegraph', kind: 'unblockable', ms: 350, raw: true },
        { t: 'warpTo', tag: 'shadow' }, { t: 'hide', value: false }, { t: 'killTag', tag: 'shadow' },
        { t: 'fall', height: 600, vy: 1300, hit: { w: 240, h: 200, dmg: 25, unblockable: true, knock: { dist: 200, ms: 300 } } },
        wave(60, 700, 12, 570),
        stunned('bellyUp'),
      ],
    },
    // S5: stridulation cone pushes the knight 300 px (no damage) while bark rains; near a wall it chains S1.
    stridulate: {
      range: 'any', weight: W(2, 1, 1, 1), cooldownMs: 4000,
      timeline: [
        { t: 'face' }, { t: 'telegraph', kind: 'normal', ms: 500 },
        { t: 'hitbox', w: 600, h: 260, ox: 400, ms: 400, dmg: 0, noIframes: true, knock: { dist: 300, ms: 400 }, kind: 'cone' },
        bark(4, 600, 14),
        { t: 'recover', ms: 500 },
        { t: 'next', skill: 'hornCharge', cond: { playerNearWall: 300, chance: 0.6 } },
      ],
    },
  },
  extraSkills: {
    // S6 (75%): pincer grab, 3 squeezes, thrown into the nearest wall. Jump over it (box starts 30 px up).
    pincerGrab: {
      range: ['near', 'mid'], weight: W(0, 3, 2, 2), cooldownMs: 3500,
      timeline: [
        { t: 'face' }, { t: 'telegraph', kind: 'grab', ms: 600 },
        { t: 'dash', speed: 900, until: 'dist', dist: 300,
          hit: { w: 160, h: 140, ox: 110, lift: 30, grab: { ticks: 3, tickMs: 300, tickDmg: 6, ox: 120, throw: { toWall: true, dmg: 8, ms: 300 } } } },
        { t: 'if', cond: { hit: true }, then: [{ t: 'holdWait' }, { t: 'recover', ms: 500 }], else: [{ t: 'recover', ms: 700 }] },
      ],
    },
    // S7 (25%): three mounds erupt under the knight; each leaves a grub (max 3).
    grubBurst: {
      range: 'any', weight: W(0, 0, 0, 3), cooldownMs: 7000, minionCap: 3, minionTag: 'grub',
      timeline: [
        { t: 'telegraph', kind: 'normal', ms: 600 },
        { t: 'repeat', n: 3, steps: [
          { t: 'spawn', kind: 'erupt', at: 'player', w: 110, h: 220, y: 'floor', warn: 600, life: 800, dmg: 16,
            onExpire: 'spawnThen', look: { color: 0xc89058 },
            data: { then: { kind: 'grub', tag: 'grub', cap: 3, w: 70, h: 40, y: 'floor', hp: 2, minion: true, ai: 'crawl', dmg: 8, data: { speed: 120 }, look: { color: 0xe8e0c0 } } } },
          { t: 'wait', ms: 700 },
        ] },
        { t: 'recover', ms: 600 },
      ],
    },
  },
  mutations: {
    75: { type: 'add', skill: 'pincerGrab' },
    // S1+ Golofa horn sword: longer reach, turns at the first wall and charges again; pincer loses 30% damage.
    50: {
      type: 'upgrade', skill: 'hornCharge',
      patch: {
        timeline: [
          { t: 'face' }, { t: 'telegraph', kind: 'normal', ms: 650, track: true },
          { t: 'dash', speed: 950, until: 'wall', pose: CHARGE_POSE, hit: horn(280) },
          { t: 'face' }, { t: 'telegraph', kind: 'normal', ms: 350 },
          { t: 'dash', speed: 950, until: 'wall', pose: CHARGE_POSE, hit: horn(280) },
          ...wallStuck,
        ],
      },
      patches: { pincerGrab: { dmgMul: 0.7 } },
    },
    25: { type: 'add', skill: 'grubBurst', plus: { speedMul: 1.15, enraged: true } },
  },
};
