// Timeline step types (ADR-0001). Each: start(f, step, st), update(f, step, st, dt) -> done | {push: steps},
// end(f, step, st). Entity hooks: ent(f, e, dt) per frame, hit(f, e) on landing, touch(f, e), brk(f, e).
import {
  spawn, kill, emit, spd, dmgOf, windupMs, recoverMs, placeAttached, hitPlayer, releaseHold, minionCount, endSkill, damageBoss,
} from './fight.js';
import { PLAYER_HIT } from './bossLogic.js';

/* Passive (background) effects: { id, at } in def.passives; start(f, p) at the threshold, tick(f, p, dt) each frame. */
export const PASSIVES = {};

const sign = v => (v > 0 ? 1 : v < 0 ? -1 : 0);
const timed = (msOf) => ({
  start(f, s, st) { st.left = msOf(f, s); },
  update(f, s, st, dt) { st.left -= dt; return st.left <= 0; },
});

/** x of a spawn: 'boss' (+ ox forward), 'player', 'random', 'wallNear', 'wallFar', or a number. */
export function resolveX(f, at, ox = 0, w = 0) {
  const b = f.boss, a = f.arena, p = f.player;
  let x;
  if (at === 'player') x = p.x + ox;
  else if (at === 'random') x = f.rng.range(a.minX + w / 2 + 20, a.maxX - w / 2 - 20);
  else if (at === 'center') x = (a.minX + a.maxX) / 2 + ox;
  else if (at === 'wallNear') x = p.x < (a.minX + a.maxX) / 2 ? a.minX + w / 2 : a.maxX - w / 2;
  else if (at === 'aim') x = (f.run?.vars.aim?.x ?? p.x) + ox;
  else if (typeof at === 'number') x = at;
  else x = b.x + b.facing * ox;
  return Math.max(a.minX + w / 2, Math.min(a.maxX - w / 2, x));
}

/** Centre y of a spawn: 'floor' (sits on the floor), 'ceil', or lift = bottom above the boss feet. */
export function resolveY(f, s) {
  if (s.y === 'floor') return f.arena.groundY - s.h / 2 - (s.lift ?? 0);
  if (s.y === 'ceil') return f.arena.ceilY + s.h / 2;
  if (typeof s.y === 'number') return s.y;
  return f.boss.y - (s.lift ?? 0) - s.h / 2;
}

/** Entity fields shared by attached hitboxes and spawns. */
function hurtFields(f, s) {
  return {
    dmg: s.dmg ?? 0, unblockable: s.unblockable, knock: s.knock, grab: s.grab, status: s.status, noIframes: s.noIframes,
    onHit: s.onHit, dieOnHit: s.dieOnHit, kind: s.kind ?? 'hitbox', tag: s.tag, look: s.look,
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
      if (s.aim) aimAt(f, e, s.aim === true ? 0 : s.aim);
      out.push(e);
    }
  }
  return out;
}

/** Point an entity's velocity at the knight (offset deg rotates it). */
export function aimAt(f, e, offsetDeg = 0, speed) {
  const p = f.player, v = speed ?? Math.hypot(e.vx, e.vy);
  const py = (p.top + p.bottom) / 2;
  const ang = Math.atan2(py - e.y, p.x - e.x) + (offsetDeg * Math.PI) / 180;
  e.vx = Math.cos(ang) * v; e.vy = Math.sin(ang) * v;
}

const COND = {
  hit: f => !!f.run?.hit,
  wall: f => !!f.run?.vars.wall,
  phase: (f, v) => f.phase >= v,
  flag: (f, v) => !!f.boss.flags[v],
  noFlag: (f, v) => !f.boss.flags[v],
  chance: (f, v) => f.rng() < v,
  near: (f, v) => Math.abs(f.player.x - f.boss.x) < v,
  playerNearWall: (f, v) => Math.min(f.player.x - f.arena.minX, f.arena.maxX - f.player.x) < v,
  playerAir: f => !f.player.onGround,
  miss: f => !f.run?.hit,
  notBroken: f => !f.run?.vars.broken,
};
export const check = (f, cond) => Object.entries(cond).every(([k, v]) => COND[k]?.(f, v));

export const STEPS = {
  /** Windup with a colour cue (README §1.5): kind normal | unblockable | grab | zone | counter. */
  telegraph: {
    start(f, s, st) {
      st.left = s.raw ? s.ms : windupMs(f, s.ms, s.floor);
      f.boss.tele = { kind: s.kind ?? 'normal', ms: st.left };
      if (s.pose !== undefined) f.boss.pose = s.pose;
      emit(f, 'telegraph', { kind: s.kind ?? 'normal', ms: st.left });
    },
    update(f, s, st, dt) {
      if (s.track) STEPS.face.start(f, s, st);
      st.left -= dt; return st.left <= 0;
    },
    end(f) { f.boss.tele = null; },
  },
  wait: timed((f, s) => (s.scaled ? s.ms / f.diff.speed : s.ms)),
  /** Punish window: shortened 10% per phase; exposed multiplies the damage the boss takes. */
  recover: {
    start(f, s, st) {
      st.left = recoverMs(f, s.ms);
      f.boss.dmgMul = s.exposed ?? 1;
      f.boss.vx = 0;
      if (s.pose !== undefined) f.boss.pose = s.pose;
      if (s.flag) f.boss.flags[s.flag] = true;
      emit(f, 'recover', { ms: st.left });
    },
    update(f, s, st, dt) { st.left -= dt; return st.left <= 0; },
    end(f, s) { f.boss.dmgMul = 1; f.boss.pose = null; if (s.flag) f.boss.flags[s.flag] = false; },
  },
  face: { start(f) { const d = sign(f.player.x - f.boss.x); if (d) f.boss.facing = d; } },
  turn: { start(f) { f.boss.facing = -f.boss.facing; } },
  pose: { start(f, s) { f.boss.pose = s.pose ?? null; } },
  set: { start(f, s) { f.boss.flags[s.flag] = s.value ?? true; } },
  emit: { start(f, s) { emit(f, s.event, s.data); } },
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
      if (s.until === 'ms' && st.ms >= s.ms) return true;
      if (s.until === 'land' && !b.air && st.ms > 50) return true;
      if (s.until === 'player' && sign(f.player.x - b.x) !== b.facing) return true;
      return false;
    },
    end(f, s, st) { f.boss.vx = 0; if (st.box) kill(f, st.box); if (s.pose !== undefined) f.boss.pose = null; },
  },
  /** Hitbox on the boss for ms (blocks the timeline unless async). */
  hitbox: {
    start(f, s, st) { st.box = attachHit(f, s); st.left = s.ms; },
    update(f, s, st, dt) { if (s.async) { st.box.life = s.ms; return true; } st.left -= dt; return st.left <= 0; },
    end(f, s, st) { if (!s.async) kill(f, st.box); },
  },
  /** Free entities: projectiles, falling debris (warn = orange zone first), minions. */
  spawn: { start(f, s) { const list = spawnSpec(f, s); if (f.run) f.run.vars.last = list; } },
  repeat: {
    start(f, s, st) { st.k = 0; },
    update(f, s, st) { if (st.k >= (typeof s.n === 'function' ? s.n(f) : s.n)) return true; st.k++; return { push: s.steps }; },
  },
  if: {
    update(f, s, st) { if (st.did) return true; st.did = true; return { push: (check(f, s.cond) ? s.then : s.else) ?? [] }; },
  },
  /** Hide the boss (off screen): no body, no contact, spear passes. */
  hide: { start(f, s) { f.boss.hidden = s.value ?? true; } },
  /** Start a skill next instead of rolling one (combos); cond like 'if'. */
  next: { start(f, s) { if (!s.cond || check(f, s.cond)) f.forced = s.skill; } },
  /** Stop the AI of tagged entities (e.g. a tracking shadow locks). */
  stopAi: { start(f, s) { for (const e of f.ents) if (e.tag === s.tag) { e.ai = null; e.vx = 0; } } },
  killTag: { start(f, s) { for (const e of f.ents) if (e.tag === s.tag) kill(f, e); } },
  /** Put the boss above a tagged entity (or the knight). */
  warpTo: {
    start(f, s) {
      const e = f.ents.find(x => x.tag === s.tag && !x.dead);
      const b = f.boss, a = f.arena, half = b.w / 2;
      b.x = Math.max(a.minX + half, Math.min(a.maxX - half, e ? e.x : f.player.x));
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
  /** Entity AI: slide along the floor under the knight. */
  followPlayer: {
    ent(f, e, dt) {
      const v = spd(f, e.data.speed ?? 700) * dt / 1000, dx = f.player.x - e.x;
      e.x += Math.max(-v, Math.min(v, dx));
    },
  },
  /** Entity AI: crawl toward the knight. */
  crawl: {
    ent(f, e) { const d = sign(f.player.x - e.x); e.vx = d * spd(f, e.data.speed ?? 120); if (d) e.dir = d; },
  },
  /** On expiry, spawn data.then where the entity was (respecting data.then.cap per tag). */
  spawnThen: {
    expire(f, e) {
      const t = e.data.then;
      if (t.cap && minionCount(f, t.tag) >= t.cap) return;
      spawnSpec(f, { ...t, at: e.x });
    },
  },
  /** Fly straight to a point: to = hover | ground | ceil | above (the knight) | aim (last lock) | {x, y}. y is the body bottom. */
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
      const v = spd(f, s.speed ?? 700) * dt / 1000, dx = tx - b.x, dy = ty - b.y, d = Math.hypot(dx, dy);
      if (Math.abs(dx) > 4) b.facing = Math.sign(dx);
      if (d <= v) { b.x = tx; b.y = ty; } else { b.x += (dx / d) * v; b.y += (dy / d) * v; }
      if (s.ms !== undefined) return st.ms >= s.ms; // timed: keep tracking for ms
      return d <= v;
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
      const p = f.player, b = f.boss, a = f.arena;
      let x = p.x;
      const tracked = !(s.track === 'moving' && p.still >= 400);
      if (!tracked) x += (f.rng() < 0.5 ? -1 : 1) * f.rng.range(0, 150);
      x = Math.max(a.minX + b.w / 2, Math.min(a.maxX - b.w / 2, x));
      f.run.vars.aim = { x, y: (p.top + p.bottom) / 2 };
      for (const e of f.ents) if (e.tag === (s.marker ?? 'column')) { e.x = x; e.ai = null; }
      emit(f, 'lock', { x, tracked });
    },
  },
  /** Dash in a straight line toward the aim (or the knight) for dist px; stops at the floor and walls. */
  lunge: {
    start(f, s, st) {
      const b = f.boss, aim = f.run.vars.aim ?? { x: f.player.x, y: (f.player.top + f.player.bottom) / 2 };
      const ty = Math.min(f.arena.groundY, aim.y + b.h / 2), dx = aim.x - b.x, dy = ty - b.y, d = Math.hypot(dx, dy) || 1;
      st.ux = dx / d; st.uy = dy / d; st.left = s.dist ?? d;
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
      b.x = Math.max(a.minX + half, Math.min(a.maxX - half, b.x));
      return st.left <= 0 || stop;
    },
    end(f, s, st) { if (st.box) kill(f, st.box); },
  },
  /** Wait until no entity with this tag is left (e.g. a thrown hammer comes back). */
  waitTag: { update(f, s) { return !f.ents.some(e => e.tag === s.tag && !e.dead); } },
  /** Start a background effect for the rest of the fight. */
  startPassive: { start(f, s) { if (f.passives?.[s.id]) return; (f.passives ??= {})[s.id] = { on: true }; PASSIVES[s.id]?.start?.(f, s); } },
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
  /** Iaido (frog): teleport dist px along facing (to the floor if toFloor), leaving a sweep hitbox along the path for
   *  ~80 ms and a slash line (harmless until a 'cut' step) 70 px above it. */
  blink: {
    start(f, s) {
      const b = f.boss, a = f.arena, half = b.w / 2;
      const x0 = b.x, y0 = b.y, dist = s.dist ?? 900;
      const y1 = s.toFloor ? a.groundY : y0;
      const dx = Math.sqrt(Math.max(0, dist * dist - (y1 - y0) ** 2));
      const x1 = Math.max(a.minX + half, Math.min(a.maxX - half, x0 + b.facing * dx));
      segBoxes(f, x0, y0, x1, y1, s.h ?? 140, 0, { dmg: s.dmg ?? 20, life: 80, kind: 'sweep', knock: s.knock, skillOnly: true });
      segBoxes(f, x0, y0, x1, y1, 40, 70 - 20, { dmg: s.lineDmg ?? 10, harmless: true, kind: 'line', tag: 'slash', skillOnly: true });
      b.x = x1; b.y = y1;
      if (y1 >= a.groundY) { b.kin = false; b.air = false; }
      emit(f, 'blink', { x0, x1 });
    },
  },
  /** Every slash line cuts once (10 dmg) and fades. */
  cut: {
    start(f, s) {
      for (const e of f.ents) if (e.tag === (s.tag ?? 'slash') && !e.dead) { e.harmless = false; e.life = e.age + (s.ms ?? 100); }
      emit(f, 'cut');
    },
  },
  /** Cling to the nearest wall at height px (frog: sticky toe pads), facing the arena. */
  cling: {
    start(f, s) {
      const b = f.boss, a = f.arena, left = b.x - a.minX < a.maxX - b.x;
      b.x = left ? a.minX + b.w / 2 : a.maxX - b.w / 2; b.y = a.groundY - (s.height ?? 250);
      b.facing = left ? 1 : -1; b.kin = true; b.air = true; b.vy = 0;
      emit(f, 'cling');
    },
  },
  /** Crouch for a random min–max ms; the longer the crouch, the farther the leap lands (near–far px). */
  leapCharge: {
    start(f, s, st) {
      const b = f.boss, a = f.arena, ms = f.rng.range(s.min, s.max);
      const dist = s.near + ((ms - s.min) / (s.max - s.min)) * (s.far - s.near);
      const x = Math.max(a.minX + b.w / 2, Math.min(a.maxX - b.w / 2, b.x + b.facing * dist));
      f.run.vars.aim = { x };
      st.left = windupMs(f, ms);
      b.tele = { kind: 'normal', ms: st.left };
      if (s.pose) b.pose = s.pose;
      emit(f, 'crouch', { ms, dist, x });
    },
    update(f, s, st, dt) { st.left -= dt; return st.left <= 0; },
    end(f) { f.boss.tele = null; f.boss.pose = null; },
  },
  /** Counter stance (frog S4): a spear hit runs s.counter; at the end a knight within s.range runs s.bite, else s.miss. */
  stance: {
    start(f, s, st) {
      st.left = s.ms; f.run.onSpear = 'stance'; f.run.vars.countered = false;
      f.boss.tele = { kind: 'counter', ms: s.ms };
      if (s.pose) f.boss.pose = s.pose;
      emit(f, 'telegraph', { kind: 'counter', ms: s.ms });
    },
    spear(f) { f.run.vars.countered = true; emit(f, 'countered'); },
    update(f, s, st, dt) {
      if (st.did) return true;
      st.left -= dt;
      const countered = f.run.vars.countered;
      if (!countered && st.left > 0) return false;
      st.did = true; f.run.onSpear = null; f.boss.tele = null; f.boss.pose = null;
      if (countered) return { push: s.counter };
      return { push: Math.abs(f.player.x - f.boss.x) <= s.range ? s.bite : s.miss ?? [] };
    },
    end(f) { if (f.run) f.run.onSpear = null; f.boss.tele = null; },
  },
  /** Step behind the knight (relative to where they face) and face them. */
  warpBehind: {
    start(f, s) {
      const b = f.boss, a = f.arena, p = f.player;
      b.x = Math.max(a.minX + b.w / 2, Math.min(a.maxX - b.w / 2, p.x - (p.facing || 1) * (s.dist ?? 130)));
      b.facing = sign(p.x - b.x) || b.facing;
      emit(f, 'warp');
    },
  },
  /** Interruptible windup (frog S6): breakHits spear hits during it run s.onBreak instead of continuing. Hits still hurt. */
  charge: {
    start(f, s, st) {
      st.left = windupMs(f, s.ms); f.run.onSpear = 'charge'; f.run.vars.taken = 0;
      f.boss.tele = { kind: s.kind ?? 'normal', ms: st.left };
      emit(f, 'telegraph', { kind: s.kind ?? 'normal', ms: st.left });
    },
    spear(f) { const n = ++f.run.vars.taken; damageBoss(f, PLAYER_HIT); emit(f, 'chargeHit', { n }); },
    update(f, s, st, dt) {
      if (st.did) return true;
      st.left -= dt;
      if (f.run.vars.taken >= s.breakHits) { st.did = true; f.run.vars.broken = true; f.run.onSpear = null; f.boss.tele = null; emit(f, 'chargeBroken'); return { push: s.onBreak }; }
      return st.left <= 0;
    },
    end(f) { if (f.run) f.run.onSpear = null; f.boss.tele = null; },
  },
  /** Merge fields into def.mods for the rest of the fight (frog rain: windups −10%); once. */
  mod: {
    start(f, s) {
      if (f.boss.flags[s.flag]) return;
      f.boss.flags[s.flag] = true;
      f.def = { ...f.def, mods: { ...f.def.mods, ...s.mods } };
      emit(f, s.flag);
    },
  },
  /** Landing hook: a poison glob becomes a lingering puddle. */
  puddle: {
    land(f, e) {
      const d = e.data.puddle;
      Object.assign(e, { kind: 'puddle', w: d.w, h: d.h, y: f.arena.groundY - d.h / 2, vx: 0, vy: 0, ay: 0, dmg: dmgOf(f, d.dmg),
        tickMs: d.tickMs, noIframes: true, dieOnHit: false, status: d.status, life: e.age + d.ms, onLand: null, floor: null });
    },
  },
  /** Wait until the knight is released (grab). */
  holdWait: { update(f) { return !f.hold; } },
  /** Grab bookkeeping (used by hurtPlayer when a grab hitbox lands). */
  grabStart: {
    grab(f, e) {
      const g = e.grab;
      f.hold = { ...g, x: 0, y: 0, k: 0, timer: g.tickMs ?? 300, ox: g.ox ?? 90, mul: f.run?.dmgMul ?? 1 };
      f.run && (f.run.hit = true);
      kill(f, e);
      emit(f, 'grab');
      STEPS.grabStart.place(f);
    },
    place(f) {
      const b = f.boss, h = f.hold;
      h.x = b.x + b.facing * h.ox;
      h.y = b.y - (h.lift ?? 0);
    },
    holdTick(f, dt) {
      const h = f.hold;
      STEPS.grabStart.place(f);
      h.timer -= dt;
      if (h.timer > 0) return;
      h.timer += h.tickMs ?? 300;
      if (h.k < h.ticks) {
        h.k++;
        hitPlayer(f, { dmg: dmgOf(f, h.tickDmg * h.mul), sourceX: f.boss.x, unblockable: true, ignoreIframes: true, noIframes: true, status: h.status });
        if (h.heal) healBoss(f, h.heal);
        emit(f, 'grabTick', { k: h.k });
        return;
      }
      const t = h.throw;
      if (t?.toWall) { // thrown into the nearest wall
        const a = f.arena, left = h.x - a.minX < a.maxX - h.x;
        const dist = Math.max(40, left ? h.x - a.minX : a.maxX - h.x);
        releaseHold(f, { dmg: dmgOf(f, (t.dmg ?? 0) * h.mul), sourceX: h.x + (left ? 10 : -10), knock: { dist, ms: t.ms ?? 300, vy: t.vy } });
      } else releaseHold(f, t ? { dmg: dmgOf(f, (t.dmg ?? 0) * h.mul), knock: t } : null);
    },
  },
};

/** Hitboxes along a segment (AABBs can't tilt): boxes of height h whose bottom is lift px above the path. */
function segBoxes(f, x0, y0, x1, y1, h, lift, spec) {
  const len = Math.hypot(x1 - x0, y1 - y0), n = Math.max(1, Math.ceil(len / 120));
  for (let i = 0; i < n; i++) {
    const t0 = i / n, t1 = (i + 1) / n;
    const xa = x0 + (x1 - x0) * t0, xb = x0 + (x1 - x0) * t1, ym = y0 + (y1 - y0) * (t0 + t1) / 2;
    spawn(f, { ...spec, x: (xa + xb) / 2, y: ym - lift - h / 2, w: Math.max(40, Math.abs(xb - xa)), h, vx: 0, vy: 0 });
  }
}

function flyTarget(f, s) {
  const b = f.boss, a = f.arena, def = f.def;
  const to = s.to ?? 'hover';
  const clampX = x => Math.max(a.minX + b.w / 2, Math.min(a.maxX - b.w / 2, x));
  if (to === 'ground') return [clampX(s.aim ? f.run.vars.aim?.x ?? b.x : b.x + (s.dx ?? 0) * b.facing), a.groundY];
  if (to === 'aimAbove') return [clampX(f.run.vars.aim?.x ?? b.x), a.groundY - (s.h ?? 450)];
  if (to === 'ceil') return [s.x !== undefined ? clampX(s.x) : b.x, a.ceilY + b.h];
  if (to === 'above') return [clampX(f.player.x), s.y ?? def.slamY ?? def.hoverY];
  if (to === 'aim') return [clampX(f.run.vars.aim?.x ?? f.player.x), s.y ?? b.y];
  if (typeof to === 'object') return [clampX(to.x), to.y];
  return [b.x, def.hoverY];
}

/* Mud (horsefly S7): one half of the arena floods, alternating every cycleMs with a 1000 ms bubble warning. */
PASSIVES.mud = {
  start(f, s) {
    const c = f.def.mud;
    f.mud = { side: f.player.x < (f.arena.minX + f.arena.maxX) / 2 ? -1 : 1, next: f.t + c.warnMs, active: null }; // floods under the knight first
  },
  tick(f, p, dt) {
    const m = f.mud, c = f.def.mud, a = f.arena, mid = (a.minX + a.maxX) / 2;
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
};

/** Heal the boss by a share of maxHp, capped per phase by def.healCapPerPhase. */
export function healBoss(f, share) {
  const b = f.boss;
  const cap = (f.def.healCapPerPhase ?? 1) * b.maxHp;
  f.healed = f.healed ?? {};
  const used = f.healed[f.phase] ?? 0;
  const amt = Math.max(0, Math.min(share * b.maxHp, cap - used, b.maxHp - b.hp));
  f.healed[f.phase] = used + amt;
  b.hp += amt;
  if (amt) emit(f, 'bossHeal', { amt });
  return amt;
}

export { minionCount, endSkill, kill, sign, placeAttached, releaseHold };
