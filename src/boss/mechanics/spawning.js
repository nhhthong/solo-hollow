// Putting entities into a fight: hitboxes on the boss, projectiles, debris, minions.
import { spawn, spd, clampX, midX, playerMidY } from '../sim.js';

/** x of a spawn: 'boss' (+ ox forward), 'player', 'random', 'wallNear', 'wallFar', or a number. */
function resolveX(f, at, ox = 0, w = 0) {
  const b = f.boss, a = f.arena, p = f.player;
  let x;
  if (at === 'player') x = p.x + ox;
  else if (at === 'random') x = f.rng.range(a.minX + w / 2 + 20, a.maxX - w / 2 - 20);
  else if (at === 'center') x = midX(f) + ox;
  else if (at === 'wallNear') x = p.x < midX(f) ? a.minX + w / 2 : a.maxX - w / 2;
  else if (at === 'aim') x = (f.run?.vars.aim?.x ?? p.x) + ox;
  else if (typeof at === 'number') x = at;
  else x = b.x + b.facing * ox;
  return clampX(f, x, w);
}

/** Centre y of a spawn: 'floor' (sits on the floor), 'ceil', or lift = bottom above the boss feet. */
function resolveY(f, s) {
  if (s.y === 'floor') return f.arena.groundY - s.h / 2 - (s.lift ?? 0);
  if (s.y === 'ceil') return f.arena.ceilY + s.h / 2;
  if (typeof s.y === 'number') return s.y;
  return f.boss.y - (s.lift ?? 0) - s.h / 2;
}

/** Entity fields shared by attached hitboxes and spawns. */
function hurtFields(f, s) {
  return {
    dmg: s.dmg ?? 0, unblockable: s.unblockable, knock: s.knock, grab: s.grab, status: s.status, noIframes: s.noIframes,
    onHit: s.onHit, dieOnHit: s.dieOnHit, kind: s.kind ?? 'hitbox', tag: s.tag, look: s.look, clears: s.clears, tickMs: s.tickMs, ignoreIframes: s.ignoreIframes,
  };
}

export function attachHit(f, s) {
  return spawn(f, { ...hurtFields(f, s), attached: true, w: s.w, h: s.h, ox: s.ox ?? 0, lift: s.lift ?? 0, kind: s.kind ?? 'hitbox' });
}

/** Spawn n entities from a spec (see 'spawn' step). */
export function spawnSpec(f, s) {
  const out = [];
  const n = s.n ?? 1;
  const xs = [];
  for (let i = 0; i < n; i++) {
    let x = resolveX(f, s.at, (s.ox ?? 0) + i * (s.spacing ?? 0), s.w);
    if (s.at === 'random' && s.minGap) {
      for (let k = 0; k < 20 && xs.some(o => Math.abs(o - x) < s.minGap); k++) x = resolveX(f, 'random', 0, s.w);
    }
    xs.push(x);
    const dirs = s.both ? [-1, 1] : [s.dir ?? f.boss.facing];
    for (const d of dirs) {
      const e = spawn(f, {
        ...hurtFields(f, s), x, y: resolveY(f, s), w: s.w, h: s.h,
        vx: spd(f, s.vx ?? 0) * d, vy: spd(f, s.vy ?? 0), ay: s.ay ?? 0,
        life: s.life, warn: s.warn, wall: s.wall, floor: s.floor, hp: s.hp, minion: s.minion,
        ai: s.ai, onLand: s.onLand, onBreak: s.onBreak, onTouch: s.onTouch, harmless: s.harmless,
        persistent: s.persistent, dir: d, data: { ...s.data }, skillOnly: s.skillOnly, sourceX: s.sourceX,
        marker: s.marker, onExpire: s.onExpire,
      });
      if (s.aim) aimAt(f, e, (s.aim === true ? 0 : s.aim) + (s.fan ? (i - (n - 1) / 2) * s.fan : 0)); // fan: deg between shots
      out.push(e);
    }
  }
  return out;
}

/** Point an entity's velocity at the knight (offset deg rotates it). */
export function aimAt(f, e, offsetDeg = 0, speed) {
  const p = f.player, v = speed ?? Math.hypot(e.vx, e.vy);
  const ang = Math.atan2(playerMidY(f) - e.y, p.x - e.x) + (offsetDeg * Math.PI) / 180;
  e.vx = Math.cos(ang) * v; e.vy = Math.sin(ang) * v;
}

/** Hitboxes along a segment (AABBs can't tilt): boxes of height h whose bottom is lift px above the path. */
export function segBoxes(f, x0, y0, x1, y1, h, lift, spec) {
  const len = Math.hypot(x1 - x0, y1 - y0), n = Math.max(1, Math.ceil(len / 120));
  for (let i = 0; i < n; i++) {
    const t0 = i / n, t1 = (i + 1) / n;
    const xa = x0 + (x1 - x0) * t0, xb = x0 + (x1 - x0) * t1, ym = y0 + (y1 - y0) * (t0 + t1) / 2;
    spawn(f, { ...spec, x: (xa + xb) / 2, y: ym - lift - h / 2, w: Math.max(40, Math.abs(xb - xa)), h, vx: 0, vy: 0 });
  }
}

/** Turn a drifting entity around at the edges of the arena (margins in px). */
export function turnBackInside(f, e, { side, top, bottom }) {
  const a = f.arena;
  if (e.x < a.minX + side || e.x > a.maxX - side) e.vx = -Math.sign(e.x - midX(f)) * Math.abs(e.vx);
  if (e.y < a.ceilY + top || e.y > a.groundY - bottom) e.vy = -Math.sign(e.y - (a.ceilY + a.groundY) / 2) * Math.abs(e.vy);
}
