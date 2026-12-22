// What the player keeps between visits (pure; the store is passed in): settings, records, the trophy carried.
import { TROPHIES } from './trophies.js';

const KEY = 'ak.save';
export const newSave = () => ({ lang: 'en', sound: true, difficulty: 'normal', trophy: null, tutorialDone: false, records: {} });

/** A missing, broken or blocked store gives a fresh save. */
export function loadSave(store) {
  try {
    const s = JSON.parse(store.getItem(KEY));
    return s && typeof s === 'object' ? { ...newSave(), ...s, records: { ...s.records } } : newSave();
  } catch { return newSave(); }
}
export function storeSave(store, save) { try { store.setItem(KEY, JSON.stringify(save)); } catch {} }

export const rankOf = hits => (hits === 0 ? 'S' : hits <= 2 ? 'A' : hits <= 5 ? 'B' : 'C');
export const clock = ms => `${Math.floor(ms / 60000)}:${String(Math.floor(ms / 1000) % 60).padStart(2, '0')}`;

/** records[boss] = { tries, low: least % the boss was left with, best: { [difficulty]: { ms, hits } } } */
const recordOf = (save, id) => ({ tries: 0, low: 100, best: {}, ...save.records[id] });
const withRecord = (save, id, r) => ({ ...save, records: { ...save.records, [id]: r } });
export const hasBeaten = (save, id) => Object.keys(recordOf(save, id).best).length > 0;

/** Returns { save, trophy: this win earned it, newTime, newRank }. A new trophy is carried at once. */
export function recordWin(save, id, difficulty, { ms, hits }) {
  const r = recordOf(save, id), old = r.best[difficulty];
  const trophy = !!TROPHIES[id] && !hasBeaten(save, id);
  const best = { ms: Math.min(ms, old?.ms ?? Infinity), hits: Math.min(hits, old?.hits ?? Infinity) };
  const next = withRecord(save, id, { ...r, tries: r.tries + 1, best: { ...r.best, [difficulty]: best } });
  return {
    save: trophy ? { ...next, trophy: id } : next, trophy,
    newTime: !!old && ms < old.ms, newRank: !!old && rankOf(hits) !== rankOf(old.hits) && hits < old.hits,
  };
}

/** Returns { save, closest: nearer to winning than any try before }. */
export function recordLoss(save, id, pct) {
  const r = recordOf(save, id);
  return { save: withRecord(save, id, { ...r, tries: r.tries + 1, low: Math.min(r.low, pct) }), closest: r.tries > 0 && pct < r.low };
}

export const triesOf = (save, id) => recordOf(save, id).tries;
export const bestOf = (save, id, difficulty) => recordOf(save, id).best[difficulty] ?? null;
export const earnedTrophies = save => Object.keys(TROPHIES).filter(id => hasBeaten(save, id));
/** First of `order` not beaten yet, or null. */
export const nextBoss = (save, order) => order.find(id => !hasBeaten(save, id)) ?? null;
