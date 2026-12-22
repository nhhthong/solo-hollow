// Trophies (pure): an ant carries what it beats. Each boss leaves one; the knight carries one at a time.
// Names and descriptions are in lang.js, by boss id.
export const TROPHIES = Object.freeze({
  beetle: { color: 0xc8a060, guardCost: 0.5 },          // Horn Guard: a blocked hit drains half the guard
  horsefly: { color: 0xe8465a, riposteHeal: 8 },        // Blood Needle: a riposte heals
});

export const trophyOf = id => TROPHIES[id] ?? {};
