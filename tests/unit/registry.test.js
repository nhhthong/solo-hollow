import { describe, it, expect } from 'vitest';
import { STEPS, BEHAVIOURS, PASSIVES } from '../../src/boss/mechanics/index.js';
import { register } from '../../src/boss/mechanics/registry.js';
import { ROSTER } from '../../src/boss/defs/index.js';

const HOOKS = ['ai', 'onLand', 'onHit', 'onTouch', 'onBreak', 'onExpire'];
/** Every { t } step, behaviour name and passive id anywhere inside a def. */
function namesIn(node, out = { steps: new Set(), behaviours: new Set(), passives: new Set() }) {
  if (Array.isArray(node)) node.forEach(n => namesIn(n, out));
  else if (node && typeof node === 'object') {
    if (typeof node.t === 'string') out.steps.add(node.t);
    if (node.t === 'startPassive') out.passives.add(node.id);
    for (const h of HOOKS) if (typeof node[h] === 'string') out.behaviours.add(node[h]);
    Object.values(node).forEach(n => namesIn(n, out));
  }
  return out;
}

describe('mechanics registry (ADR-0002)', () => {
  it.each(ROSTER.map(({ def }) => [def.id, def]))('%s only names registered steps, behaviours and passives', (id, def) => {
    const used = namesIn(def);
    if (id !== 'dummy') expect(used.steps.size).toBeGreaterThan(5);
    for (const p of def.passives ?? []) used.passives.add(p.id);
    expect([...used.steps].filter(n => !STEPS[n])).toEqual([]);
    expect([...used.behaviours].filter(n => !BEHAVIOURS[n])).toEqual([]);
    expect([...used.passives].filter(n => !PASSIVES[n])).toEqual([]);
  });

  it('refuses two entries with the same name', () => {
    expect(() => register({ steps: { wait: {} } })).toThrow('wait is registered twice');
  });
});
