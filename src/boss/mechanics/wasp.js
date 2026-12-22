// Boss 04 wasp: needles that stick and home, clones, soldier wasps and their nests, the stagger swarm.
import { spawn, emit, spd, windupMs, minionCount, clampX, moveTowards, playerMidY } from '../sim.js';
import { aimAt, turnBackInside } from './spawning.js';
import { register } from './registry.js';

/** One aimed needle from (x, y) (a clone's throw). */
function shootNeedle(f, x, y, n) {
  const e = spawn(f, { kind: 'needle', x, y, w: 30, h: 14, vx: 1, dmg: n.dmg ?? 10, floor: 'land', onLand: 'stick', wall: 'die', dieOnHit: true, clears: 'mark', ai: 'home', skillOnly: false, data: {} });
  aimAt(f, e, 0, spd(f, n.speed ?? 900));
}

/** Soldier wasps (cap 3 per def.soldierCap), from the ceiling corners or (x, y). */
function summonSoldiers(f, n, x, y) {
  const a = f.arena, cap = f.def.soldierCap ?? 3;
  for (let i = 0; i < n && minionCount(f, 'soldier') < cap; i++) {
    const sx = x ?? (i % 2 ? a.maxX - 60 : a.minX + 60);
    spawn(f, { kind: 'soldier', tag: 'soldier', minion: true, ai: 'soldier', harmless: true, hp: 1, w: 50, h: 40, x: sx, y: y ?? a.ceilY + 60, dmg: 8, data: {}, look: { color: 0xe0b020 } });
  }
  emit(f, 'summon');
}

function shuffle(f, arr) {
  for (let i = arr.length - 1; i > 0; i--) { const j = Math.floor(f.rng() * (i + 1)); [arr[i], arr[j]] = [arr[j], arr[i]]; }
  return arr;
}

register({ steps: {
  /** Split into clones on the ceiling (wasp S4): n clones + the boss take random slots and dive in random order, gap ms apart. */
  clones: {
    start(f, s) {
      const a = f.arena, b = f.boss, n = s.n, span = a.maxX - a.minX;
      const xs = Array.from({ length: n + 1 }, (_, i) => a.minX + ((i + 1) * span) / (n + 2));
      const order = shuffle(f, xs.map((_, i) => i));
      const t0 = f.t + (s.moveMs ?? 400), wind = windupMs(f, s.windMs ?? 450), y = a.ceilY + b.h + 20;
      const real = Math.floor(f.rng() * (n + 1));
      let k = 0;
      for (let i = 0; i <= n; i++) {
        const turn = order[i], at = t0 + turn * (s.gap ?? 300);
        if (i === real) { f.run.vars.slot = { x: xs[i], y }; f.run.vars.turnAt = at; continue; }
        spawn(f, {
          kind: 'clone', tag: 'clone', ai: 'clone', harmless: true, hp: 1, skillOnly: true, real: false, w: b.w, h: b.h,
          x: b.x, y: b.y - b.h / 2, dmg: s.dmg ?? 12, look: s.look,
          data: { sx: xs[i], sy: y - b.h / 2, windAt: at, diveAt: at + wind, speed: spd(f, s.speed ?? 1500), needle: s.needle, fakeShadow: s.fakeShadow, k: k++,
            moveV: Math.max(600, (Math.hypot(xs[i] - b.x, y - b.y) / (s.moveMs ?? 400)) * 1000) },
        });
      }
      emit(f, 'clones', { n, real: order[real] });
    },
  },
}, behaviours: {
  /** Landing hook: a thrown needle sticks in the floor, harmless, for data.stickMs. */
  stick: {
    land(f, e) { Object.assign(e, { harmless: true, vx: 0, vy: 0, ay: 0, ai: null, floor: null, onLand: null, life: e.age + (e.data.stickMs ?? 1500) }); emit(f, 'stick'); },
  },
  /** Needle AI: while the knight is marked (wasp S6) it turns toward them at most turnDeg/s. */
  home: {
    ent(f, e, dt) {
      if (!f.player.fx?.includes('mark')) return;
      const p = f.player, want = Math.atan2(playerMidY(f) - e.y, p.x - e.x), cur = Math.atan2(e.vy, e.vx);
      let d = want - cur;
      while (d > Math.PI) d -= 2 * Math.PI;
      while (d < -Math.PI) d += 2 * Math.PI;
      const max = ((e.data.turnDeg ?? 60) * Math.PI / 180) * dt / 1000, a = cur + Math.max(-max, Math.min(max, d)), v = Math.hypot(e.vx, e.vy);
      e.vx = Math.cos(a) * v; e.vy = Math.sin(a) * v;
    },
  },
  /** Mark hit (wasp S6): unless blocked, call s.data.summon soldiers (respecting their cap). */
  alarm: { hit(f, e) { if (!f.lastBlocked) summonSoldiers(f, e.data.summon ?? 2); emit(f, 'alarm', { blocked: f.lastBlocked }); } },
  clone: {
    ent(f, e, dt) {
      const d = e.data;
      if (d.state === 'dive' || d.state === 'down') return;
      if (f.t < d.windAt) { // move to its ceiling slot
        moveTowards(e, d.sx, d.sy, d.moveV * dt / 1000);
        return;
      }
      if (!d.state) { d.state = 'wind'; e.tele = true; if (d.needle) shootNeedle(f, e.x, e.y, d.needle); }
      if (f.t >= d.diveAt) {
        const p = f.player, tx = p.x, ty = f.arena.groundY - e.h / 2, len = Math.hypot(tx - e.x, ty - e.y) || 1;
        Object.assign(e, { tele: false, harmless: false, vx: ((tx - e.x) / len) * d.speed, vy: ((ty - e.y) / len) * d.speed, floor: 'land', onLand: 'cloneLand' });
        d.state = 'dive';
        emit(f, 'dash');
      }
    },
  },
  cloneLand: { land(f, e) { Object.assign(e, { harmless: true, vx: 0, vy: 0, floor: null, onLand: null, life: e.age + 300 }); e.data.state = 'down'; } },
  /** Soldier wasp (wasp S6/nests): hovers near the knight, dives for 8, rises again. 1 hit kills it. */
  soldier: {
    ent(f, e, dt) {
      const d = e.data, p = f.player, a = f.arena;
      d.state ??= 'hover'; d.diveAt ??= f.t + 1200 + f.rng() * 800;
      if (d.state === 'hover') {
        moveTowards(e, p.x + (e.x < p.x ? -120 : 120), a.groundY - 260, spd(f, 350) * (dt / 1000));
        e.vx = 0; e.vy = 0;
        if (f.t >= d.diveAt) { d.state = 'dive'; e.harmless = false; aimAt(f, e, 0, spd(f, 800)); }
      } else if (d.state === 'dive') {
        if (e.y + e.h / 2 >= a.groundY) { d.state = 'rise'; e.harmless = true; e.vx = 0; e.vy = -spd(f, 400); }
      } else if (e.y <= a.groundY - 280) { d.state = 'hover'; e.vy = 0; d.diveAt = f.t + 1500 + f.rng() * 800; }
      e.x = clampX(f, e.x, e.w);
    },
  },
  /** Paper nest on a wall (wasp 25%): a soldier every data.everyMs, respecting the cap. */
  nest: {
    ent(f, e, dt) {
      e.data.timer = (e.data.timer ?? e.data.everyMs) - dt;
      if (e.data.timer > 0) return;
      e.data.timer += e.data.everyMs;
      summonSoldiers(f, 1, e.x, e.y);
    },
  },
  /** Stagger swarm (wasp): small bees fly about; the red-edged one is the boss (proxy). */
  swarm: {
    ent(f, e, dt) {
      e.data.turn = (e.data.turn ?? 0) - dt;
      if (e.data.turn <= 0) { e.data.turn = 300; const ang = f.rng() * Math.PI * 2; e.vx = Math.cos(ang) * 260; e.vy = Math.sin(ang) * 260; }
      turnBackInside(f, e, { side: 30, top: 80, bottom: 40 });
    },
  },
}, passives: {
  /** Wasp 25% "take the nest": a paper nest on each wall (6 hits), each sends a soldier every 8 s (cap 3). */
  nests: {
    start(f, p) {
      const a = f.arena;
      for (const x of [a.minX + 40, a.maxX - 40]) {
        spawn(f, { kind: 'nest', tag: 'nest', ai: 'nest', harmless: true, persistent: true, hp: p.hp ?? 6, w: 80, h: 110, x, y: a.groundY - 300, data: { everyMs: p.everyMs ?? 8000 } });
      }
      emit(f, 'nests');
    },
  },
} });
