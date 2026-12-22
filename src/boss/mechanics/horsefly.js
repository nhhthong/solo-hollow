// Boss 02 horsefly: the boomerang hammer, larvae that land and crawl, the mud flood.
import { spawn, kill, emit, spd, dmgOf, midX } from '../sim.js';
import { register } from './registry.js';

register({ behaviours: {
  /** Entity AI: boomerang out low to the far wall, back high to the boss, caught there. */
  boomerang: {
    ent(f, e, dt) {
      const d = e.data, a = f.arena;
      if (!d.back) {
        e.vx = e.dir * spd(f, d.speed);
        if (e.x - e.w / 2 <= a.minX || e.x + e.w / 2 >= a.maxX) {
          d.back = true; e.y = a.groundY - d.high; emit(f, 'hammerTurn');
        }
      } else {
        const dx = f.boss.x - e.x;
        e.vx = Math.sign(dx) * spd(f, d.speed);
        if (Math.abs(dx) < spd(f, d.speed) * dt / 1000 + 10) { kill(f, e); f.boss.flags.unarmed = false; emit(f, 'catch'); }
      }
    },
  },
  /** Landing hook: start crawling. */
  crawlOnLand: { land(f, e) { e.ai = 'crawl'; e.harmless = false; } },
}, passives: {
  /** Mud (horsefly S7): one half of the arena floods, alternating every cycleMs with a 1000 ms bubble warning. */
  mud: {
    start(f, s) {
      const c = f.def.mud;
      f.mud = { side: f.player.x < midX(f) ? -1 : 1, next: f.t + c.warnMs, active: null }; // floods under the knight first
    },
    tick(f, p, dt) {
      const m = f.mud, c = f.def.mud, a = f.arena, mid = midX(f);
      if (!m) return;
      const half = side => (side < 0 ? [a.minX, mid] : [mid, a.maxX]);
      if (f.t >= m.next - c.warnMs && m.warned !== m.next) { // bubbles over the half about to flood
        m.warned = m.next;
        const [l, r] = half(m.side);
        spawn(f, { kind: 'zone', tag: 'bubbles', x: (l + r) / 2, y: a.groundY - 8, w: r - l, h: 16, harmless: true, life: c.warnMs, persistent: true });
      }
      if (f.t >= m.next) {
        m.active = m.side; m.side = -m.side; m.next = f.t + c.cycleMs;
        for (const e of f.ents) if (e.tag === 'mud') kill(f, e);
        const [l, r] = half(m.active);
        spawn(f, { kind: 'mud', tag: 'mud', x: (l + r) / 2, y: a.groundY - 10, w: r - l, h: 20, harmless: true, persistent: true });
        emit(f, 'mud', { side: m.active });
      }
      const [l, r] = half(m.active);
      if (m.active && f.player.x >= l && f.player.x <= r && f.player.bottom >= a.groundY - 2) f.slow = c.slow;
      for (const e of f.ents) if (e.tag === c.diverTag) { // larvae dive in the mud: only a snorkel shows, they lunge harder
        e.submerged = m.active && e.x >= l && e.x <= r && e.onFloor;
        e.dmg = dmgOf(f, e.submerged ? c.diveDmg : e.data.dmg);
      }
    },
  },
} });
