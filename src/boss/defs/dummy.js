// Training dummy: one telegraphed rush. Exercises the boss core end to end (not part of the roster).
export default {
  id: 'dummy', name: 'Hình nộm rơm', hpHits: 12, contactDmg: 10,
  size: { w: 150, h: 220 }, speed: 160,
  stagger: { hits: 9, windowMs: 6000, ms: 1500 },
  opener: 'rush', afterStagger: 'rush',
  look: { color: 0x8a7a5a, accent: 0xd0c090 },
  skills: {
    rush: {
      range: 'any', weight: { P1: 1, P2: 1, P3: 1, P4: 1 }, cooldownMs: 0,
      timeline: [
        { t: 'face' },
        { t: 'telegraph', kind: 'normal', ms: 600 },
        { t: 'dash', speed: 700, until: 'wall', hit: { w: 150, h: 220, dmg: 10, knock: { dist: 150, ms: 250 } } },
        { t: 'recover', ms: 900, exposed: 1.5 },
      ],
    },
  },
  mutations: {},
};
