// One spear swing after another (pure, no Phaser): the combo count, the kept J press, and what the spear hits now.
import { COMBO, nextCombo, attackBox, flurryStabs, flurryBox } from './logic.js';

/** Is the knight swinging in this mode? */
export const isSwing = mode => mode === 'attack' || mode === 'flurry';

export class Swing {
  constructor() {
    this.id = 0;          // of the current swing: a target takes each id once
    this.start = 0;
    this.prevMs = 0;      // swing time at the previous frame, so a slow frame that jumps over the hit window still hits
    this.combo = 0;       // swings chained so far: the COMBO.hits-th becomes the flurry
    this.next = 1;        // combo count if a swing starts now
    this.endAt = -1e9;    // the last time a swing was still running
    this.bufferedAt = 0;  // a J press kept during a swing (0 = none)
  }

  reset() { this.combo = 0; this.bufferedAt = 0; }

  /**
   * Each frame before the state machine. pressed: J went down; swinging: the knight is in a swing; done: that swing has
   * played to its end. A press during a swing is kept COMBO.bufferMs and fires when the swing ends.
   * Returns { attack: start a swing now, flurry: that swing would be the flurry }.
   */
  press(pressed, { swinging, done }, now) {
    const busy = swinging && !done;
    let attack = pressed;
    if (swinging) this.endAt = now;
    if (busy) {
      if (pressed) this.bufferedAt = now;
      attack = false;
    } else if (this.bufferedAt) {
      attack ||= now - this.bufferedAt <= COMBO.bufferMs;
      this.bufferedAt = 0;
    }
    this.next = nextCombo(this.combo, now - this.endAt);
    return { attack, flurry: this.next === COMBO.hits };
  }

  /** A swing starts in this mode. */
  begin(mode, now) {
    this.id++;
    this.start = now;
    this.prevMs = -1;
    this.combo = mode === 'flurry' ? 0 : this.next;
  }

  /** Every spear hit this frame as { box, id }: one for a swing, one per stab of the flurry (ids are unique per stab). */
  spears(mode, x, bottom, facing, now) {
    const ms = now - this.start;
    if (mode === 'attack') {
      const box = attackBox(x, bottom, facing, ms, this.prevMs);
      return box ? [{ box, id: this.id }] : [];
    }
    if (mode !== 'flurry') return [];
    return flurryStabs(ms, this.prevMs).map(i => {
      const { line, ...box } = flurryBox(x, bottom, facing, i);
      return { box, id: `${this.id}.${i}` };
    });
  }

  /** Remember this frame's swing time; call after everything that read spears() this frame. */
  endFrame(mode, now) { if (isSwing(mode)) this.prevMs = now - this.start; }
}
