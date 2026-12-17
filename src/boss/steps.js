// Timeline step types (ADR-0001). Each: start(f, step, st), update(f, step, st, dt) -> done | {push: steps},
// end(f, step, st). Entity hooks: ent(f, e, dt) per frame, hit(f, e) on landing, touch(f, e), brk(f, e).
import {
  spawn, kill, emit, spd, dmgOf, windupMs, recoverMs, placeAttached, hitPlayer, releaseHold, minionCount, endSkill,
} from './fight.js';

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
