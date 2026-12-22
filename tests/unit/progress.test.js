import { describe, it, expect } from 'vitest';
import { newSave, loadSave, storeSave, rankOf, clock, recordWin, recordLoss, bestOf, triesOf, earnedTrophies, nextBoss } from '../../src/progress.js';
import { TABLES, setLang, t, tip, bossName, trophyText } from '../../src/lang.js';
import { TROPHIES } from '../../src/trophies.js';
import { ROSTER } from '../../src/boss/defs/index.js';

const store = (v = null) => ({ v, getItem() { return this.v; }, setItem(k, x) { this.v = x; } });

describe('save', () => {
  it('survives a round trip, and a missing, broken or blocked store gives a fresh one', () => {
    const s = store(), won = recordWin(newSave(), 'beetle', 'hard', { ms: 61000, hits: 1 }).save;
    storeSave(s, won);
    expect(loadSave(s)).toEqual(won);
    for (const bad of [store(), store('{oops'), store('null'), store('7'), null]) expect(loadSave(bad)).toEqual(newSave());
    expect(() => storeSave(null, won)).not.toThrow();
  });
  it('keeps fields a newer version added', () => expect(loadSave(store('{"lang":"vi"}'))).toMatchObject({ lang: 'vi', difficulty: 'normal', records: {} }));
});

describe('records', () => {
  it('the first win of a boss earns its trophy and carries it; the dummy has none', () => {
    const a = recordWin(newSave(), 'beetle', 'normal', { ms: 90000, hits: 3 });
    expect(a).toMatchObject({ trophy: true, newTime: false, newRank: false, save: { trophy: 'beetle' } });
    expect(earnedTrophies(a.save)).toEqual(['beetle']);
    expect(recordWin(a.save, 'beetle', 'hard', { ms: 90000, hits: 3 }).trophy).toBe(false);
    expect(recordWin(newSave(), 'dummy', 'normal', { ms: 1, hits: 0 })).toMatchObject({ trophy: false, save: { trophy: null } });
  });
  it('best time and fewest hits are kept apart, per difficulty', () => {
    let r = recordWin(newSave(), 'frog', 'hard', { ms: 90000, hits: 3 });
    r = recordWin(r.save, 'frog', 'hard', { ms: 80000, hits: 9 });
    expect(r).toMatchObject({ newTime: true, newRank: false });
    r = recordWin(r.save, 'frog', 'hard', { ms: 99000, hits: 0 });
    expect(r).toMatchObject({ newTime: false, newRank: true });
    expect(bestOf(r.save, 'frog', 'hard')).toEqual({ ms: 80000, hits: 0 });
    expect(bestOf(r.save, 'frog', 'normal')).toBeNull();
    expect(triesOf(r.save, 'frog')).toBe(3);
  });
  it('a loss counts as a try and says when it was the closest', () => {
    let r = recordLoss(newSave(), 'wasp', 60);
    expect(r.closest).toBe(false);
    r = recordLoss(r.save, 'wasp', 12);
    expect(r.closest).toBe(true);
    expect(recordLoss(r.save, 'wasp', 30).closest).toBe(false);
  });
  it('next boss is the first one not beaten', () => {
    const order = ['beetle', 'horsefly'], a = recordWin(newSave(), 'beetle', 'normal', { ms: 1, hits: 0 }).save;
    expect(nextBoss(newSave(), order)).toBe('beetle');
    expect(nextBoss(a, order)).toBe('horsefly');
    expect(nextBoss(recordWin(a, 'horsefly', 'hard', { ms: 1, hits: 0 }).save, order)).toBeNull();
  });
  it('ranks by hits taken, and shows time as m:ss', () => {
    expect([0, 1, 2, 3, 5, 6].map(rankOf)).toEqual(['S', 'A', 'A', 'B', 'B', 'C']);
    expect([clock(0), clock(61999), clock(600000)]).toEqual(['0:00', '1:01', '10:00']);
  });
});

describe('texts', () => {
  it('Vietnamese has every English text, with the same blanks', () => {
    const blanks = s => (String(s).match(/\{\w+\}/g) ?? []).sort();
    for (const { en, vi } of [TABLES.TEXT, TABLES.TROPHY_TEXT, TABLES.BOSS_TIPS]) {
      expect(Object.keys(vi).sort()).toEqual(Object.keys(en).sort());
      for (const k of Object.keys(en)) expect(blanks(vi[k]), k).toEqual(blanks(en[k]));
    }
  });
  it('every boss has a name, a trophy and a tip', () => {
    for (const { def } of ROSTER) {
      expect(TABLES.NAMES_VI[def.id]).toBeTruthy();
      if (def.id === 'dummy') continue;
      expect(TROPHIES[def.id]).toBeTruthy();
      expect(TABLES.TROPHY_TEXT.en[def.id]).toHaveLength(2);
      expect(TABLES.BOSS_TIPS.en[def.id]).toBeTruthy();
    }
  });
  it('switches language and fills the blanks', () => {
    const beetle = ROSTER[1].def;
    expect(t('fight', { name: bossName(beetle) })).toBe('Fight Beetle Warlord');
    expect([1, 2, 5].map(n => tip('beetle', n))).toEqual([TABLES.BOSS_TIPS.en.beetle, TABLES.TEXT.en.tips[0], TABLES.BOSS_TIPS.en.beetle]);
    setLang('vi');
    expect(t('fight', { name: bossName(beetle) })).toBe('Đấu Độc Giác Đại Tướng');
    expect(trophyText('wasp')).toContain('Cánh Giấy');
    setLang('xx');
    expect(t('play')).toBe('Play');
  });
});
