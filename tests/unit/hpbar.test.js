import { describe, it, expect } from 'vitest';
import { HPBAR, newHpBar, hpBarStep, hpBarHit, hpBarShake, hpBarLook } from '../../src/hpbar.js';

const run = (bar, hp, from, to, dt = 16) => { for (let t = from; t < to; t += dt) bar = hpBarStep(bar, hp, t, dt); return bar; };

describe('health bar (chip bar)', () => {
  it('a hit drops the fill at once; the ghost holds the lost part, then drains to the fill', () => {
    let b = hpBarStep(newHpBar(100), 60, 1000, 0);
    expect(b.fill).toBe(60);
    expect(b.ghost).toBe(100);
    b = run(b, 60, 1000, 1000 + HPBAR.holdMs - 20);
    expect(b.ghost).toBe(100);                     // still waiting
    b = run(b, 60, 1000 + HPBAR.holdMs, 1000 + HPBAR.holdMs + 300);
    expect(b.ghost).toBeLessThan(100);             // draining,
    expect(b.ghost).toBeGreaterThan(60);
    b = run(b, 60, 2000, 4000);
    expect(b.ghost).toBe(60);                      // and settles on the fill
  });

  it('a drain eases out: a big gap drains faster than a small one', () => {
    const rate = gap => { const b = run(hpBarStep(newHpBar(100), 100 - gap, 0, 0), 100 - gap, 0, HPBAR.holdMs + 100); return (100 - b.ghost) / 0.1; };
    expect(rate(60)).toBeGreaterThan(rate(5) * 3);
  });

  it('a second hit while the ghost waits restarts the hold and keeps the first top', () => {
    let b = hpBarStep(newHpBar(100), 80, 0, 0);
    b = run(b, 80, 0, 400);
    b = hpBarStep(b, 70, 400, 16);
    expect(b.ghost).toBe(100);
    expect(b.holdUntil).toBe(400 + HPBAR.holdMs);
  });

  it('a bleed tick does not restart the hold, so the ghost keeps up', () => {
    let b = hpBarStep(newHpBar(100), 90, 0, 0);
    let hp = 90;
    for (let t = 0; t < 3000; t += 16) { hp -= 2 * 0.016; b = hpBarStep(b, hp, t, 16); }
    expect(b.ghost - b.fill).toBeLessThan(1);
  });

  it('a heal shows its target at once and the fill climbs to it', () => {
    let b = run(hpBarStep(newHpBar(100), 40, 0, 0), 40, 0, 3000);
    b = hpBarStep(b, 70, 3000, 16);
    expect(b.fill).toBeLessThan(70);
    expect(b.ghost).toBe(70);                      // never below the fill
    b = run(b, 70, 3016, 3016 + (30 / HPBAR.healPerSec) * 1000 + 50);
    expect(b.fill).toBe(70);
  });

  it('a hit shakes the bar, harder for bigger hits, less when blocked, and the shake fades', () => {
    const peak = (dmg, blocked) => {
      const b = hpBarHit(newHpBar(100), dmg, 0, blocked);
      let m = 0; for (let t = 0; t < 60; t += 2) m = Math.max(m, Math.abs(hpBarShake(b, t).x)); return m;
    };
    expect(peak(25)).toBeGreaterThan(6);
    expect(peak(25)).toBeLessThanOrEqual(HPBAR.shakePx);
    expect(peak(4)).toBeLessThan(peak(25) / 2);
    expect(peak(25, true)).toBeLessThan(peak(25) / 2);
    const b = hpBarHit(newHpBar(100), 25, 0);
    expect(hpBarShake(b, HPBAR.shakeMs + 1)).toEqual({ x: 0, y: 0 });
    expect(hpBarHit(newHpBar(100), 0, 0).hitAt).toBeLessThan(0); // a fully blocked hit: no shake
  });

  it('the lost chunk flashes white first, the number pops, then both settle', () => {
    const b = hpBarHit(newHpBar(100), 20, 1000);
    expect(hpBarLook(b, 1000, 100).flash).toBe(1);
    expect(hpBarLook(b, 1000 + HPBAR.flashMs, 100).flash).toBe(0);
    expect(hpBarLook(b, 1000 + HPBAR.popMs / 2, 100).pop).toBeCloseTo(1.25, 2);
    expect(hpBarLook(b, 1000 + HPBAR.popMs, 100).pop).toBe(1);
  });

  it('under 30% HP the bar is low and pulses; at 0 it stops', () => {
    const at = hp => hpBarLook(newHpBar(hp), 250, 100);
    expect(at(31).low).toBe(false);
    expect(at(29).low).toBe(true);
    expect(at(29).pulse).toBeGreaterThan(0);
    expect(at(0).low).toBe(false);
  });
});
