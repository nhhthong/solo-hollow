// Seeded RNG (mulberry32): Phaser's helpers use Math.random and can't be seeded (ADR-0001).
export function makeRng(seed = 1) {
  let a = seed >>> 0;
  const r = () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
  r.range = (min, max) => min + r() * (max - min);
  r.int = (min, max) => min + Math.floor(r() * (max - min + 1));
  r.pick = arr => arr[Math.floor(r() * arr.length)];
  return r;
}
