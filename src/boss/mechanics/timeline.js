// Steps every boss shares: windup, wait, punish window, hitboxes and spawns, flow control. Plus the shared entity AIs.
import { spawn, kill, emit, spd, windupMs, recoverMs, minionCount, sign, startTele } from '../sim.js';
import { attachHit, spawnSpec } from './spawning.js';
import { register, PASSIVES } from './registry.js';

const timed = (msOf) => ({
  start(f, s, st) { st.left = msOf(f, s); },
  update(f, s, st, dt) { st.left -= dt; return st.left <= 0; },
});

function faceKnight(f) { const d = sign(f.player.x - f.boss.x); if (d) f.boss.facing = d; }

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
  blocked: f => !!f.run?.blocked,
};
const check = (f, cond) => Object.entries(cond).every(([k, v]) => COND[k]?.(f, v));

register({ steps: {
  /** Windup with a colour cue (README §1.5): kind normal | unblockable | grab | zone | counter. */
  telegraph: {
    start(f, s, st) {
      st.left = s.raw ? s.ms : windupMs(f, s.ms, s.floor);
      if (s.code) f.boss.code = { p: s.code, at: f.t }; // firefly: the windup is a flash code
      if (s.pose !== undefined) f.boss.pose = s.pose;
      startTele(f, s.kind ?? 'normal', st.left);
    },
    update(f, s, st, dt) {
      if (s.track) faceKnight(f);
      st.left -= dt; return st.left <= 0;
    },
    end(f) { f.boss.tele = null; f.boss.code = null; },
  },
  wait: timed((f, s) => (s.scaled ? s.ms / f.diff.speed : s.ms)),
  /**
   * Punish window: shortened 10% per phase; exposed multiplies the damage the boss takes.
   * stun: ms (not shortened): the boss is stunned (dizzy stars), its body doesn't hurt the knight (D-44).
   */
  recover: {
    start(f, s, st) {
      const b = f.boss;
      st.left = s.stun ?? recoverMs(f, s.ms);
      b.dmgMul = s.exposed ?? 1;
      b.vx = 0;
      if (s.pose !== undefined) b.pose = s.pose;
      if (s.flag) { b.flags[s.flag] = true; f.run.flag = s.flag; }
      if (s.stun) { b.noContact = true; b.flags.stunned = true; emit(f, 'stun', { ms: st.left }); }
      emit(f, 'recover', { ms: st.left });
    },
    update(f, s, st, dt) { st.left -= dt; return st.left <= 0; },
    end(f, s) {
      const b = f.boss;
      b.dmgMul = 1; b.pose = null;
      if (s.flag) b.flags[s.flag] = false;
      if (s.stun) { b.noContact = false; b.flags.stunned = false; }
    },
  },
  face: { start: faceKnight },
  turn: { start(f) { f.boss.facing = -f.boss.facing; } },
  pose: { start(f, s) { f.boss.pose = s.pose ?? null; } },
  set: { start(f, s) { f.boss.flags[s.flag] = s.value ?? true; } },
  emit: { start(f, s) { emit(f, s.event, s.data); } },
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
  /** Wait until no entity with this tag is left (e.g. a thrown hammer comes back). */
  waitTag: { update(f, s) { return !f.ents.some(e => e.tag === s.tag && !e.dead); } },
  /** Wait until the run's vars[key] time (clone turn). */
  waitUntil: { update(f, s) { return f.t >= (f.run.vars[s.key] ?? 0); } },
  /** Start a background effect for the rest of the fight. */
  startPassive: { start(f, s) { if (f.passives?.[s.id]) return; (f.passives ??= {})[s.id] = { on: true }; PASSIVES[s.id]?.start?.(f, s); } },
  /** Wait until the knight is released (grab). */
  holdWait: { update(f) { return !f.hold; } },
}, behaviours: {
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
} });
