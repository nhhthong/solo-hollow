// Boss roster in play order; devKey spawns it with ?dev=1 (README §3).
import dummy from './dummy.js';
import beetle from './beetle.js';
import horsefly from './horsefly.js';

export const ROSTER = [
  { def: dummy, devKey: 'T' },
  { def: beetle, devKey: 'Y' },
  { def: horsefly, devKey: 'U' },
];

export const byId = id => ROSTER.find(r => r.def.id === id)?.def;
