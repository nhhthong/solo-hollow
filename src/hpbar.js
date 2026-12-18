// Player health bar motion (pure, no Phaser): the AAA "chip" bar.
// A hit drops the fill at once; the lost part stays as a pale ghost, flashes white, holds,
// then drains to the fill. A heal shows its target at once and the fill climbs to it.
// The bar shakes and the number pops on a hit; under lowFrac the fill turns crimson and pulses.

export const HPBAR = Object.freeze({
  holdMs: 650,        // ghost waits this long after the last hit before draining
  drainMin: 35,       // HP/s: ghost drains at least this fast,
  drainK: 3.2,        //       or gap × drainK per second when the gap is big (eases out)
  healPerSec: 70,     // fill climbs this fast after a heal
  flashMs: 140,       // lost chunk is white this long, then fades to grey
  shakeMs: 300,
  shakePx: 9,         // shake for a hit of shakeFull HP or more (blocked hits shake 40%)
  shakeFull: 20,
  popMs: 220,         // HP number pop
  lowFrac: 0.3,       // under 30% HP: crimson, pulsing
});

/** Bar state for a knight at hp. All times are game ms (scene.gt). */
export const newHpBar = hp => ({ hp, fill: hp, ghost: hp, holdUntil: 0, hitAt: -1e9, shakeAmp: 0 });

/** A hit landed (dmg after block): shake, flash and pop. Bigger hits shake harder. */
export function hpBarHit(bar, dmg, now, blocked = false) {
  if (!(dmg > 0)) return bar;
  const amp = HPBAR.shakePx * Math.min(1, dmg / HPBAR.shakeFull) * (blocked ? 0.4 : 1);
  // A second hit while shaking keeps the stronger shake.
  const live = shakeLeft(bar, now) > 0 ? bar.shakeAmp * shakeLeft(bar, now) : 0;
  return { ...bar, hitAt: now, shakeAmp: Math.max(amp, live) };
}

/** Follow the knight's hp for dtMs. Any loss (hits and bleed alike) feeds the ghost. */
export function hpBarStep(bar, hp, now, dtMs) {
  const b = { ...bar }, dt = dtMs / 1000;
  if (hp < b.hp) {
    b.ghost = Math.max(b.ghost, b.fill, b.hp); // the ghost keeps what was there before
    b.fill = hp;                               // the fill drops at once
    if (b.hp - hp >= 1) b.holdUntil = now + HPBAR.holdMs; // a real hit restarts the hold; a bleed tick (≪ 1 HP) doesn't
  } else if (hp > b.hp) {
    b.ghost = Math.max(b.ghost, hp);
  }
  b.hp = hp;
  if (b.fill < hp) b.fill = Math.min(hp, b.fill + HPBAR.healPerSec * dt);
  else b.fill = hp;
  // The ghost drains to hp (= the fill after a hit; during a heal the fill is still climbing below hp).
  if (b.ghost > hp && now >= b.holdUntil) {
    const gap = b.ghost - hp;
    b.ghost = Math.max(hp, b.ghost - Math.max(HPBAR.drainMin, gap * HPBAR.drainK) * dt);
  }
  if (b.ghost < hp) b.ghost = hp;
  return b;
}

const shakeLeft = (bar, now) => Math.max(0, 1 - (now - bar.hitAt) / HPBAR.shakeMs);

/** HUD offset for the shake: a fast, decaying jitter (mostly sideways). */
export function hpBarShake(bar, now) {
  const k = shakeLeft(bar, now);
  if (k <= 0 || !bar.shakeAmp) return { x: 0, y: 0 };
  const a = bar.shakeAmp * k * k, t = (now - bar.hitAt) / 1000;
  return { x: a * Math.sin(t * 95), y: a * 0.45 * Math.sin(t * 131 + 1.7) };
}

/** What to draw: 0–1 flash of the lost chunk, number scale, low-HP pulse 0–1 (0 when not low). */
export function hpBarLook(bar, now, maxHp) {
  const since = now - bar.hitAt;
  const flash = since < HPBAR.flashMs ? 1 - since / HPBAR.flashMs : 0;
  const pop = since < HPBAR.popMs ? 1 + 0.25 * Math.sin((since / HPBAR.popMs) * Math.PI) : 1;
  const low = bar.hp > 0 && bar.hp / maxHp < HPBAR.lowFrac;
  const pulse = low ? 0.5 + 0.5 * Math.sin(now / 1000 * Math.PI * (bar.hp / maxHp < 0.15 ? 3 : 2)) : 0;
  return { flash, pop, low, pulse };
}
