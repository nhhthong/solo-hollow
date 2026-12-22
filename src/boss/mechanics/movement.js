// Steps that move the boss: dash, warp, fall, fly, lunge.
import { kill, emit, spd, sign, clampX, moveTowards, playerMidY } from '../sim.js';
import { attachHit } from './spawning.js';
import { register } from './registry.js';

/** Where a 'fly' step goes, by its `to` (default hover): [x of the body, y of its bottom]. */
const FLY_TO = {
  hover: f => [f.boss.x, f.def.hoverY],
  low: f => [f.boss.x, f.arena.groundY],
  ground: (f, s) => [inside(f, s.aim ? aimX(f) ?? f.boss.x : f.boss.x + (s.dx ?? 0) * f.boss.facing), f.arena.groundY],
  above: (f, s) => [inside(f, f.player.x), s.y ?? f.def.slamY ?? f.def.hoverY],
  aim: (f, s) => [inside(f, aimX(f) ?? f.player.x), s.y ?? f.boss.y], // the last lock
  ceil: (f, s) => [s.x === undefined ? f.boss.x : inside(f, s.x), f.arena.ceilY + f.boss.h],
};
const inside = (f, x) => clampX(f, x, f.boss.w);
const aimX = f => f.run.vars.aim?.x;
const flyTarget = (f, s) => (typeof s.to === 'object' ? [inside(f, s.to.x), s.to.y] : FLY_TO[s.to ?? 'hover'](f, s));

register({ steps: {
  /** Move along facing until a wall, a distance or a time; hit = hitbox carried while moving. */
  dash: {
    start(f, s, st) {
      const b = f.boss;
      st.v = spd(f, s.speed);
      b.vx = b.facing * st.v;
      st.dist = 0; st.ms = 0;
      if (s.pose !== undefined) b.pose = s.pose;
      if (s.hit) st.box = attachHit(f, s.hit);
      if (s.vy !== undefined) { b.vy = s.vy; b.air = true; }
      f.run.vars.wall = false;
      emit(f, 'dash');
    },
    update(f, s, st, dt) {
      const b = f.boss;
      st.ms += dt; st.dist += st.v * dt / 1000;
      b.vx = b.facing * st.v;
      if (b.wall === b.facing && st.ms > 0) { f.run.vars.wall = true; emit(f, 'wallHit', { x: b.x + b.facing * b.w / 2 }); return true; }
      if (s.until === 'dist' && st.dist >= s.dist) return true;
      if (s.stopOnHit && f.run.hit) return true;
      if (s.until === 'ms' && st.ms >= s.ms) return true;
      if (s.until === 'land' && !b.air && st.ms > 50) return true;
      if (s.until === 'player' && sign(f.player.x - b.x) !== b.facing) return true;
      return false;
    },
    end(f, s, st) { f.boss.vx = 0; if (st.box) kill(f, st.box); if (s.pose !== undefined) f.boss.pose = null; },
  },
  /** Put the boss above a tagged entity (or the knight). */
  warpTo: {
    start(f, s) {
      const e = f.ents.find(x => x.tag === s.tag && !x.dead);
      f.boss.x = inside(f, e ? e.x : f.player.x);
    },
  },
  /** Drop from height px above the floor with vy, carrying a hitbox until it lands. */
  fall: {
    start(f, s, st) {
      const b = f.boss;
      b.y = f.arena.groundY - s.height; b.vy = s.vy ?? 0; b.air = true; b.falling = true;
      if (s.hit) st.box = attachHit(f, s.hit);
    },
    update(f) { return !f.boss.air; },
    end(f, s, st) { if (st.box) kill(f, st.box); emit(f, 'slam', { x: f.boss.x }); },
  },
  /** Fly straight to a point: to = a FLY_TO name or {x, y}. y is the body bottom. */
  fly: {
    start(f, s, st) {
      st.ms = 0;
      if (s.hit) st.box = attachHit(f, s.hit);
      if (s.pose !== undefined) f.boss.pose = s.pose;
      f.boss.air = true; f.boss.falling = false; f.boss.vx = 0; f.boss.vy = 0; f.boss.kin = true;
    },
    update(f, s, st, dt) {
      const b = f.boss, [tx, ty] = flyTarget(f, s);
      st.ms += dt;
      const v = spd(f, s.speed ?? 700) * dt / 1000, dx = tx - b.x;
      if (Math.abs(dx) > 4) b.facing = Math.sign(dx);
      const arrived = moveTowards(b, tx, ty, v);
      if (s.ms !== undefined) return st.ms >= s.ms; // timed: keep tracking for ms
      return arrived;
    },
    end(f, s, st) {
      if (st.box) kill(f, st.box);
      if (s.pose !== undefined) f.boss.pose = null;
      if (s.to === 'ground') { f.boss.y = f.arena.groundY; f.boss.kin = false; if (!f.def.flying) f.boss.air = false; emit(f, 'slam', { x: f.boss.x }); }
    },
  },
  /** Choose where to strike. track 'moving' (horsefly): a knight standing still ≥ 400 ms is missed by 0–150 px. */
  lock: {
    start(f, s) {
      const p = f.player, b = f.boss;
      let x = p.x;
      const tracked = !(s.track === 'moving' && p.still >= 400);
      if (!tracked) x += (f.rng() < 0.5 ? -1 : 1) * f.rng.range(0, 150);
      x = inside(f, x);
      f.run.vars.aim = { x, y: playerMidY(f) };
      for (const e of f.ents) if (e.tag === (s.marker ?? 'column')) { e.x = x; e.ai = null; }
      emit(f, 'lock', { x, tracked });
    },
  },
  /** Dash in a straight line toward the aim (or the knight) for dist px; stops at the floor and walls. */
  lunge: {
    start(f, s, st) {
      const b = f.boss, aim = f.run.vars.aim ?? { x: f.player.x, y: playerMidY(f) };
      const ty = s.toFloor ? f.arena.groundY : Math.min(f.arena.groundY, aim.y + b.h / 2), dx = aim.x - b.x, dy = ty - b.y, d = Math.hypot(dx, dy) || 1;
      st.ux = dx / d; st.uy = dy / d; st.left = s.dist ?? d + (s.past ?? 0); // past: carry on through the aim
      if (Math.abs(dx) > 4) b.facing = Math.sign(dx);
      b.air = true; b.falling = false; b.kin = true;
      if (s.hit) st.box = attachHit(f, s.hit);
      emit(f, 'dash');
    },
    update(f, s, st, dt) {
      const b = f.boss, a = f.arena, v = Math.min(st.left, spd(f, s.speed) * dt / 1000);
      b.x += st.ux * v; b.y += st.uy * v; st.left -= v;
      const half = b.w / 2;
      const stop = b.y >= a.groundY || b.x - half <= a.minX || b.x + half >= a.maxX || (s.until === 'hit' && f.run.hit);
      b.y = Math.min(a.groundY, b.y);
      b.x = inside(f, b.x);
      return st.left <= 0 || stop;
    },
    end(f, s, st) { if (st.box) kill(f, st.box); },
  },
} });
