// Boss 03 — Vũ Kiếm Lãng Khách (documents/bosses/03-frog-ronin.md). Greybox placeholder art.
const W = (p1, p2 = p1, p3 = p2, p4 = p3) => ({ P1: p1, P2: p2, P3: p3, P4: p4 });
const G = 595; // arena floor (ARENA.groundY)

const CROUCH = { w: 150, h: 120 };
// Blade glint: always exactly 300 ms before the dash (never scaled by difficulty, rain or phase).
const glint = [{ t: 'emit', event: 'glint' }, { t: 'telegraph', kind: 'normal', ms: 300, raw: true, pose: CROUCH }];
const iaido = { t: 'blink', dist: 900, dmg: 20, lineDmg: 10, knock: { dist: 120, ms: 250 } };
const drops = { t: 'spawn', kind: 'drop', at: 'boss', w: 30, h: 30, y: 'floor', lift: 20, vx: 300, both: true, wall: 'die', life: 2000, dmg: 6, dieOnHit: true, look: { color: 0x7ab8e0 } };
const plunge = { t: 'fly', to: 'ground', aim: true, speed: 1800, hit: { w: 120, h: 200, dmg: 22, knock: { dist: 140, ms: 250 } } };
const landing = { t: 'spawn', kind: 'zone', tag: 'landing', at: 'aim', w: 160, h: 18, y: 'floor', harmless: true, skillOnly: true };

export default {
  id: 'frog', name: 'Vũ Kiếm Lãng Khách', hpHits: 65, contactDmg: 10,
  size: { w: 140, h: 190 }, walk: { speed: 180, stopAt: 260 },
  stagger: { hits: 9, windowMs: 6000, ms: 1500 },
  opener: 'stillStance', afterStagger: 'leapPlunge',
  // Moss green; P4 turns poison-dart orange (diegetic HP, §2).
  look: { color: 0x4a6a2a, phaseColors: [0x4a6a2a, 0x4e6a2c, 0x56702e, 0xe0702a], accent: 0xc8b070, hat: true },
  skills: {
    // S1: crouch, the blade glints at 400 ms, 300 ms later a 900 px dash; the slash line cuts again 250 ms later.
    iaidoFlash: {
      range: 'any', weight: W(3), cooldownMs: 2800,
      timeline: [
        { t: 'face' }, { t: 'telegraph', kind: 'normal', ms: 400, pose: CROUCH, track: true },
        ...glint, iaido,
        { t: 'wait', ms: 250 }, { t: 'cut' },
        { t: 'recover', ms: 900 },
      ],
    },
    // S2: tongue at chest height (90–130 px): unblockable, pulls the knight in for a slash 12 + 10. A miss may chain S1.
    tongueLash: {
      range: 'mid', weight: W(2), cooldownMs: 2500,
      timeline: [
        { t: 'face' }, { t: 'telegraph', kind: 'grab', ms: 380 },
        { t: 'spawn', kind: 'tongue', at: 'boss', ox: 90, w: 60, h: 40, y: G - 110, vx: 3000, life: 233, unblockable: true,
          grab: { ticks: 1, tickMs: 250, tickDmg: 12, ox: 100, throw: { dmg: 10, dist: 160, ms: 300 } }, look: { color: 0xe07a8a } },
        { t: 'wait', ms: 240 },
        { t: 'if', cond: { hit: true },
          then: [{ t: 'holdWait' }, { t: 'recover', ms: 600 }],
          else: [{ t: 'if', cond: { chance: 0.5 }, then: [{ t: 'next', skill: 'iaidoFlash' }], else: [{ t: 'recover', ms: 600 }] }] },
      ],
    },
    // S3: the crouch length tells the range (600→300 px … 1000→1100 px); hang 250 ms over an orange mark, plunge.
    leapPlunge: {
      range: 'any', weight: W(2), cooldownMs: 2000,
      timeline: [
        { t: 'face' }, { t: 'leapCharge', min: 600, max: 1000, near: 300, far: 1100, pose: CROUCH },
        { t: 'fly', to: 'aimAbove', h: 450, speed: 1500 },
        landing, { t: 'fly', to: 'aimAbove', h: 450, ms: 250 },
        plunge, { t: 'killTag', tag: 'landing' }, drops,
        { t: 'recover', ms: 700 },
      ],
    },
    // S4: still stance (blue-white). Hit it ⇒ instant counter from behind (25, guard break); stay within 250 px ⇒ bite 15.
    stillStance: {
      range: ['near', 'mid'], weight: W(2, 2, 1, 1), cooldownMs: 6000, pity: 6,
      timeline: [
        { t: 'face' },
        { t: 'stance', ms: 1500, range: 250, pose: CROUCH,
          counter: [
            { t: 'warpBehind', dist: 130 },
            { t: 'hitbox', w: 180, h: 180, ox: 70, ms: 150, dmg: 25, unblockable: true, knock: { dist: 180, ms: 300 } },
            { t: 'recover', ms: 500 },
          ],
          bite: [
            { t: 'face' },
            { t: 'dash', speed: 1400, until: 'dist', dist: 160, hit: { w: 130, h: 110, ox: 60, dmg: 15, unblockable: true, knock: { dist: 120, ms: 250 } } },
            { t: 'recover', ms: 600 },
          ],
          miss: [{ t: 'recover', ms: 600 }] },
      ],
    },
    // S5: three cuts — block two, jump back from the red overhead; the sword sticks 900 ms.
    tripleCombo: {
      range: 'near', weight: W(3, 2, 2, 2), cooldownMs: 2500,
      timeline: [
        { t: 'face' }, { t: 'telegraph', kind: 'normal', ms: 400 },
        { t: 'dash', speed: 500, until: 'dist', dist: 50, hit: { w: 170, h: 140, ox: 80, dmg: 12, noIframes: true, knock: { dist: 60, ms: 150 } } },
        { t: 'telegraph', kind: 'normal', ms: 250, raw: true }, // combo follow-up (D-24); cuts give no i-frames so the chain can land
        { t: 'dash', speed: 500, until: 'dist', dist: 50, hit: { w: 170, h: 140, ox: 80, dmg: 12, noIframes: true, knock: { dist: 60, ms: 150 } } },
        { t: 'telegraph', kind: 'unblockable', ms: 450 },
        { t: 'hitbox', w: 200, h: 220, ox: 100, ms: 150, dmg: 20, unblockable: true, knock: { dist: 160, ms: 300 } },
        { t: 'recover', ms: 900, flag: 'stuck' },
      ],
    },
  },
  extraSkills: {
    // S6 (75%): vocal sac swells 1200 ms; 3 hits pop it (stun 1500). Else two 120 px sound rings. Starts the rain.
    croakWave: {
      range: 'any', weight: W(0, 2, 2, 2), cooldownMs: 7000,
      timeline: [
        { t: 'charge', ms: 1200, breakHits: 3,
          onBreak: [{ t: 'emit', event: 'sacPop' }, { t: 'recover', ms: 1500, flag: 'stunned' }] },
        { t: 'if', cond: { notBroken: true }, then: [
          { t: 'repeat', n: 2, steps: [
            { t: 'spawn', kind: 'ring', at: 'boss', w: 40, h: 120, y: 'floor', vx: 700, both: true, wall: 'die', dmg: 16, knock: { dist: 90, ms: 200 }, look: { color: 0xc8e0ff } },
            { t: 'wait', ms: 400 },
          ] },
          { t: 'mod', flag: 'rain', mods: { windupMul: 0.9 } },
          { t: 'recover', ms: 600 },
        ] },
      ],
    },
    // S7 (25%): cling to the ceiling, spit 5 aimed poison globs (puddles 3 s), drop with a plunge.
    poisonRain: {
      range: 'any', weight: W(0, 0, 0, 3), cooldownMs: 6000,
      timeline: [
        { t: 'telegraph', kind: 'normal', ms: 400 },
        { t: 'fly', to: 'ceil', speed: 1600 }, { t: 'emit', event: 'cling' },
        { t: 'repeat', n: 5, steps: [
          { t: 'spawn', kind: 'glob', at: 'boss', w: 30, h: 30, lift: 20, vx: 700, aim: true, floor: 'land', onLand: 'puddle', dmg: 8,
            status: { kind: 'poison' }, dieOnHit: true, look: { color: 0x8ae03a },
            data: { puddle: { w: 200, h: 40, ms: 3000, dmg: 4, tickMs: 500, status: { kind: 'poison' } } } },
          { t: 'wait', ms: 200 },
        ] },
        { t: 'lock' }, plunge, drops,
        { t: 'recover', ms: 700 },
      ],
    },
  },
  mutations: {
    75: { type: 'add', skill: 'croakWave' },
    // S1+: three iaidos left↔right, the second from the wall 250 px up; all three lines cut together.
    50: {
      type: 'upgrade', skill: 'iaidoFlash',
      patch: {
        timeline: [
          { t: 'face' }, { t: 'telegraph', kind: 'normal', ms: 400, pose: CROUCH, track: true },
          ...glint, iaido,
          { t: 'cling', height: 250 }, { t: 'wait', ms: 50 }, ...glint, { ...iaido, toFloor: true },
          { t: 'face' }, { t: 'wait', ms: 50 }, ...glint, iaido,
          { t: 'wait', ms: 250 }, { t: 'cut' },
          { t: 'recover', ms: 1200 },
        ],
      },
    },
    // Poison skin: contact and every blade hit poison (3/s × 4 s, refreshed not stacked).
    25: { type: 'add', skill: 'poisonRain', plus: { contactStatus: { kind: 'poison' }, hitStatus: { kind: 'poison' } } },
  },
};
