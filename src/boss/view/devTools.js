// Dev tools (README): hitbox overlay, and the keys that ?dev=1 turns on.
import { startSkill, damageBoss, bossRect, entRect } from '../fight.js';
import { ROSTER } from '../defs/index.js';

export class HitboxOverlay {
  constructor(scene, depth) {
    this.g = scene.add.graphics().setDepth(depth);
    this.on = false;
  }

  draw(fight, knight) {
    const gd = this.g;
    gd.clear();
    if (!this.on) return;
    const b = knight.body;
    gd.lineStyle(2, 0x40ff80, 1).strokeRect(b.left, b.top, b.width, b.height);
    const box = (r, width, color) => gd.lineStyle(width, color, 1).strokeRect(r.left, r.top, r.right - r.left, r.bottom - r.top);
    const spear = knight.spear();
    if (spear) box(spear, 2, 0x40c0ff);
    box(bossRect(fight.boss), 2, 0xff4060);
    for (const e of fight.ents) box(entRect(e), 1, e.dmg ? 0xff4060 : 0xffffff);
  }
}

/** Force the n-th skill (0-based, base skills then mutation skills). */
function forceSkill(f, i) {
  const ids = [...new Set([...Object.keys(f.def.skills), ...Object.keys(f.def.extraSkills ?? {})])];
  if (f.boss.state === 'intro') f.boss.state = 'idle';
  return ids[i] ? startSkill(f, ids[i]) : false;
}

/** Jump down to the start of phase n (thresholds fire as usual). */
function setPhase(f, n) {
  const b = f.boss;
  const target = b.maxHp * [1, 0.75, 0.5, 0.25][n - 1] - (n > 1 ? 1 : 0);
  if (target >= b.hp) return;
  if (b.state === 'intro') b.state = 'idle';
  b.invulnUntil = 0;
  if (b.state === 'transform') b.state = 'idle';
  damageBoss(f, b.hp - target, { raw: true });
}

/** Dev tools (README §3), only with ?dev=1. */
export function bindDevKeys(arena) {
  const kb = arena.scene.input.keyboard;
  const keyIdx = ['ONE', 'TWO', 'THREE', 'FOUR', 'FIVE', 'SIX', 'SEVEN'];
  for (const r of ROSTER) kb.on(`keydown-${r.devKey}`, () => arena.start(r.def.id, arena.difficulty ?? 'hard'));
  keyIdx.forEach((k, i) => kb.on(`keydown-${k}`, ev => {
    if (!arena.fight) return;
    if (ev.shiftKey) forceSkill(arena.fight, i);
    else if (i < 4) setPhase(arena.fight, i + 1);
  }));
  kb.on('keydown-G', () => { arena.knight.god = !arena.knight.god; });
  kb.on('keydown-H', () => { arena.hitboxes.on = !arena.hitboxes.on; });
  kb.on('keydown-OPEN_BRACKET', () => arena.setTimescale(arena.timescale / 2));
  kb.on('keydown-CLOSED_BRACKET', () => arena.setTimescale(arena.timescale * 2));
  kb.on('keydown-R', () => { if (arena.fight) arena.retry(); });
}
