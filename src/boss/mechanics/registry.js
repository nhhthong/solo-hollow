// Strategy tables: a boss def names what it uses, fight.js looks the name up here (ADR-0002). A mechanics module
// registers its own entries, so a new boss adds a module and touches neither fight.js nor another boss's file.

/** Timeline steps: start(f, step, st), update(f, step, st, dt) -> done | { push: steps }, end(f, step, st), spear(f) while run.onSpear names it. */
export const STEPS = {};
/** Entity hooks: ent(f, e, dt) each frame (e.ai), land (e.onLand), hit (e.onHit), touch (e.onTouch), brk (e.onBreak), expire (e.onExpire). */
export const BEHAVIOURS = {};
/** Background effects of a fight: start(f, spec), tick(f, spec, dt) each frame, spear(f, spec) when the spear hits the boss. */
export const PASSIVES = {};

function add(table, entries = {}) {
  for (const [name, entry] of Object.entries(entries)) {
    if (table[name]) throw new Error(`${name} is registered twice`);
    table[name] = entry;
  }
}

export function register({ steps, behaviours, passives }) {
  add(STEPS, steps); add(BEHAVIOURS, behaviours); add(PASSIVES, passives);
}
