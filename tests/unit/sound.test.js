import { describe, it, expect } from 'vitest';
import { readFileSync, readdirSync, statSync } from 'node:fs';
import { SAMPLES, SOUNDS } from '../../src/sound.js';

const url = p => new URL(`../../${p}`, import.meta.url);

describe('sound effects', () => {
  it('has a file for every take, no spare file, and the lot stays light', () => {
    const files = readdirSync(url('assets/sfx')).filter(f => f.endsWith('.mp3'));
    const takes = Object.entries(SAMPLES).flatMap(([name, [n]]) => Array.from({ length: n }, (_, i) => `${name}${i + 1}.mp3`));
    expect(files.sort()).toEqual(takes.sort());
    expect(files.reduce((sum, f) => sum + statSync(url(`assets/sfx/${f}`)).size, 0)).toBeLessThan(150_000);
  });

  it('keeps the boss music under 800 KB (it loads at the first fight)', () => {
    expect(statSync(url('assets/music/boss.mp3')).size).toBeLessThan(800_000);
  });

  it('knows every sound the game asks for', () => {
    const asked = [...readFileSync(url('src/juice.js'), 'utf8').matchAll(/sound\.play\('(\w+)'\)/g)].map(m => m[1]);
    expect(asked.length).toBeGreaterThan(10);
    expect(SOUNDS).toEqual(expect.arrayContaining([...asked, 'win', 'lose', ...['normal', 'unblockable', 'zone', 'grab', 'counter'].map(k => `tele_${k}`)]));
  });
});
