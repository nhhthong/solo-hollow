// Boss roster in play order; devKey spawns it with ?dev=1 (README §3).
// hidden: not in the menu until it has art; drawn as shapes, still reachable with its devKey.
import dummy from './dummy.js';
import beetle from './beetle.js';
import horsefly from './horsefly.js';
import frog from './frog.js';
import wasp from './wasp.js';
import firefly from './firefly.js';

export const ROSTER = [
  { def: dummy, devKey: 'T' },
  { def: beetle, devKey: 'Y' },
  { def: horsefly, devKey: 'U' },
  { def: frog, devKey: 'I' },
  { def: wasp, devKey: 'O', hidden: true },
  { def: firefly, devKey: 'P' },
];

export const byId = id => ROSTER.find(r => r.def.id === id)?.def;
