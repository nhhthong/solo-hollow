// Trophies (pure): an ant carries what it beats. Each boss leaves one; the knight carries one at a time.
// Names and descriptions are in lang.js, by boss id.
export const TROPHIES = Object.freeze({
  beetle: { color: 0xc8a060, guardCost: 0.5 },          // Horn Guard: a blocked hit drains half the guard
  horsefly: { color: 0xe8465a, riposteHeal: 8 },        // Blood Needle: a riposte heals
  frog: { color: 0x9ad04a, patientMs: 2000, power: 2 }, // Ronin's Patience: the first stab after a pause hits twice as hard
  wasp: { color: 0xffc830, airJumps: 1 },               // Paper Wings: jump once more in the air
  firefly: { color: 0xd8ff60, lampHp: 20 },             // Last Lamp: once a fight, a killing blow leaves this much HP
});

export const trophyOf = id => TROPHIES[id] ?? {};
