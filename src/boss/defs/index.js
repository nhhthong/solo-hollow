// Boss roster in play order; devKey spawns it with ?dev=1 (README §3).
import dummy from './dummy.js';

export const ROSTER = [
  { def: dummy, devKey: 'T' },
];

export const byId = id => ROSTER.find(r => r.def.id === id)?.def;
