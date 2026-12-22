import { describe, it, expect } from 'vitest';
import { Swing, isSwing } from '../../src/swing.js';
import { COMBO } from '../../src/logic.js';

const IDLE = { swinging: false, done: false }, BUSY = { swinging: true, done: false }, ENDED = { swinging: true, done: true };
/** Press and start a swing at `now`, as the knight does. */
const swingAt = (s, now, state = IDLE) => {
  const r = s.press(true, state, now);
  s.begin(r.flurry ? 'flurry' : 'attack', now);
  return r;
};

describe('swing: the kept J press and the combo (D-44)', () => {
  it('a press outside a swing attacks at once', () => {
    expect(new Swing().press(true, IDLE, 0)).toEqual({ attack: true, flurry: false });
    expect(new Swing().press(false, IDLE, 0).attack).toBe(false);
  });

  it('a press during a swing waits, and fires when the swing ends within bufferMs', () => {
    const s = new Swing();
    swingAt(s, 0);
    expect(s.press(true, BUSY, 200).attack).toBe(false);
    expect(s.press(false, ENDED, 200 + COMBO.bufferMs).attack).toBe(true);
    expect(s.press(false, IDLE, 600).attack).toBe(false); // used up
  });

  it('a press kept longer than bufferMs is dropped', () => {
    const s = new Swing();
    swingAt(s, 0);
    s.press(true, BUSY, 100);
    expect(s.press(false, ENDED, 101 + COMBO.bufferMs).attack).toBe(false);
  });

  it('the 3rd chained swing is the flurry, then the count starts over', () => {
    const s = new Swing();
    expect(swingAt(s, 0).flurry).toBe(false);
    expect(swingAt(s, 300, ENDED).flurry).toBe(false);
    expect(swingAt(s, 600, ENDED).flurry).toBe(true);
    expect(s.combo).toBe(0);
    expect(swingAt(s, 1200, ENDED).flurry).toBe(false);
  });

  it('a pause longer than chainMs breaks the chain; reset() too', () => {
    const s = new Swing();
    swingAt(s, 0); swingAt(s, 300, ENDED);
    expect(swingAt(s, 301 + COMBO.chainMs).flurry).toBe(false);
    expect(s.combo).toBe(1);
    s.reset();
    expect(s.combo).toBe(0);
  });
});

describe('swing: what the spear hits', () => {
  it('a slow frame that jumps over the hit window still hits, once per swing id', () => {
    const s = new Swing();
    swingAt(s, 1000);
    s.endFrame('attack', 1010);
    const hits = s.spears('attack', 500, 595, 1, 1200); // 10 -> 200 ms
    expect(hits).toHaveLength(1);
    expect(hits[0].id).toBe(s.id);
    s.endFrame('attack', 1200);
    expect(s.spears('attack', 500, 595, 1, 1210)).toEqual([]);
  });

  it('each stab of the flurry has its own id; nothing hits outside a swing', () => {
    const s = new Swing();
    s.begin('flurry', 0);
    const hits = s.spears('flurry', 500, 595, 1, 500);
    expect(hits.map(h => h.id)).toEqual(['1.0', '1.1', '1.2', '1.3', '1.4']);
    expect(s.spears('idle', 500, 595, 1, 500)).toEqual([]);
    expect(isSwing('blockHold')).toBe(false);
  });
});
