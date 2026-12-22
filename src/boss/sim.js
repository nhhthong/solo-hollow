// The fight's vocabulary: what a mechanic (mechanics/*.js) may do to a fight `f`. Pure, no Phaser. It knows no
// step or behaviour by name, so fight.js and the mechanics both depend on it and never on each other.
import {
  recoveryMul, crossed, noteUsed, staggerHit, IDLE, STAGGER_CAP, scaleDmg, scaleWindup,
} from './bossLogic.js';
import { CONFIG, overlaps } from '../logic.js';

/** The whole room (D-35). */
export const ARENA = Object.freeze({ minX: CONFIG.playMinX, maxX: CONFIG.playMaxX, groundY: CONFIG.groundY, ceilY: 40 });

/* ---- geometry ---- */
export const sign = v => (v > 0 ? 1 : v < 0 ? -1 : 0);
export const minionCount = (f, tag) => f.ents.filter(e => e.minion && (!tag || e.tag === tag)).length;
export const bossRect = b => ({ left: b.x - b.w / 2, right: b.x + b.w / 2, top: b.y - b.h, bottom: b.y });
export const entRect = e => ({ left: e.x - e.w / 2, right: e.x + e.w / 2, top: e.y - e.h / 2, bottom: e.y + e.h / 2 });
/** A tilted beam (seg = { x0, y0, x1, y1, w }) touches a rect: samples every 10 px against the rect grown by w/2. */
export function segHitsRect(sg, r) {
  const len = Math.hypot(sg.x1 - sg.x0, sg.y1 - sg.y0), n = Math.max(1, Math.ceil(len / 10)), m = sg.w / 2;
  for (let i = 0; i <= n; i++) {
    const x = sg.x0 + ((sg.x1 - sg.x0) * i) / n, y = sg.y0 + ((sg.y1 - sg.y0) * i) / n;
    if (x >= r.left - m && x <= r.right + m && y >= r.top - m && y <= r.bottom + m) return true;
  }
  return false;
}
/** Still a warning: it neither moves nor hurts yet. */
export const isWaiting = e => e.warn !== undefined && !e.armed;
/** Entity e touches rect r. */
export const touches = (e, r) => (e.seg ? segHitsRect(e.seg, r) : overlaps(entRect(e), r));
/** x kept inside the arena for something w wide. */
export const clampX = (f, x, w) => Math.max(f.arena.minX + w / 2, Math.min(f.arena.maxX - w / 2, x));
/** Middle of the arena. */
export const midX = f => (f.arena.minX + f.arena.maxX) / 2;
/** Height of the knight's middle. */
export const playerMidY = f => (f.player.top + f.player.bottom) / 2;
/** Move o ({ x, y }) straight toward a point by at most v px. Returns true when it arrives. */
export function moveTowards(o, x, y, v) {
  const dx = x - o.x, dy = y - o.y, d = Math.hypot(dx, dy);
  if (d <= v) { o.x = x; o.y = y; return true; }
  o.x += (dx / d) * v; o.y += (dy / d) * v;
  return false;
}

/* ---- events, numbers after difficulty and phase ---- */
export const emit = (f, type, data = {}) => f.events.push({ type, ...data });
/** Speed after difficulty and enrage (mods.speedMul). */
export const spd = (f, v) => v * f.diff.speed * (f.def.mods?.speedMul ?? 1);
export const dmgOf = (f, d) => scaleDmg(d, f.diff);
export const windupMs = (f, ms, floor) => scaleWindup(ms, f.diff, f.def.mods?.windupMul ?? 1, floor);
export const recoverMs = (f, ms) => (ms / f.diff.speed) * recoveryMul(f.phase);

export function spawn(f, e) {
  const ent = { id: f.nextId++, x: 0, y: 0, w: 40, h: 40, vx: 0, vy: 0, ay: 0, age: 0, dmg: 0, born: f.t, ...e };
  if (ent.dmg) ent.dmg = dmgOf(f, ent.dmg * (f.run?.dmgMul ?? 1)); // skill dmgMul (e.g. a mutation nerf)
  f.ents.push(ent);
  return ent;
}

export const kill = (f, e) => { e.dead = true; };

/** World position of a hitbox attached to the boss (ox forward from centre, lift = box bottom above the feet). */
export function placeAttached(f, e) {
  const b = f.boss;
  e.x = b.x + b.facing * (e.ox ?? 0);
  e.y = b.y - (e.lift ?? 0) - e.h / 2;
}

/** Show a windup cue of this kind (README §1.5) for ms. */
export function startTele(f, kind, ms) {
  f.boss.tele = { kind, ms };
  emit(f, 'telegraph', { kind, ms });
}

/** The timeline step running now, or null. */
export function currentStep(f) {
  const fr = f.run?.stack.at(-1);
  return fr?.steps[fr.i] ?? null;
}

/** Start a skill now (also used by dev tools to force one). */
export function startSkill(f, id) {
  const skill = f.def.skills[id] ?? f.def.extraSkills?.[id];
  if (!skill) return false;
  endSkill(f, true);
  f.ai = noteUsed({ skills: { ...f.def.skills, [id]: skill } }, f.ai, id, f.t);
  f.run = { id, stack: [{ steps: skill.timeline, i: 0, st: null }], hit: false, vars: {}, dmgMul: skill.dmgMul ?? 1 };
  f.boss.state = 'skill';
  f.boss.vx = 0;
  emit(f, 'skill', { id });
  return true;
}

/** Stop the running skill: attached hitboxes go, free projectiles stay. */
export function endSkill(f, cancelled = false) {
  if (!f.run) return;
  for (const e of f.ents) if (e.attached || e.skillOnly) kill(f, e);
  const b = f.boss;
  b.tele = null; b.code = null; b.pose = null; b.dmgMul = 1; b.vx = 0; b.hidden = false; b.kin = false; // a walker left mid-air falls
  b.noContact = false; b.flags.stunned = false; if (f.run.flag) b.flags[f.run.flag] = false; // a cut-short recover leaves no flag behind
  if (f.hold) releaseHold(f, null);
  f.run = null;
  if (!cancelled) {
    const [a, c] = IDLE[f.phase];
    f.idleUntil = f.t + (f.def.mods?.idleMin ? a : f.rng.range(a, c)) * (f.def.mods?.idleMul ?? 1);
    b.state = 'idle';
  }
}

export function releaseHold(f, knock) {
  const h = f.hold;
  f.hold = null;
  if (h && knock) hitPlayer(f, { dmg: knock.dmg ?? 0, sourceX: knock.sourceX ?? f.boss.x, ignoreIframes: true, unblockable: true, knock: knock.knock ?? knock });
  else if (h) hitPlayer(f, { dmg: 0, sourceX: f.boss.x, ignoreIframes: true }); // i-frames start on release (D-6)
}

/** Send a hit to the knight through the scene's callback. Returns whether it landed. */
export function hitPlayer(f, hit) {
  if (hit.status?.kind === 'bleed' && f.def.mods?.bleedMs) hit = { ...hit, status: { ...hit.status, ms: f.def.mods.bleedMs } };
  if (!hit.status && hit.dmg > 0 && f.def.mods?.hitStatus) hit = { ...hit, status: f.def.mods.hitStatus }; // frog P4: poisoned blade
  const r = f.hitPlayerFn ? f.hitPlayerFn(hit) : true; // true or resolveHit's { applied, blocked }
  const landed = r === true || !!r?.applied;
  f.lastBlocked = landed && !!r?.blocked;
  if (f.lastBlocked && f.run) f.run.blocked = true;
  if (landed) emit(f, 'playerHit', { dmg: hit.dmg, sourceX: hit.sourceX, blocked: f.lastBlocked });
  return landed;
}

/** Damage the boss (spear or effects). Returns the damage dealt. */
export function damageBoss(f, amount, { raw = false, quiet = false } = {}) {
  const b = f.boss;
  if (b.state === 'dead' || b.state === 'transform' || b.state === 'intro' || f.t < b.invulnUntil) {
    if (!quiet) emit(f, 'bossImmune');
    return 0;
  }
  let dmg = raw ? amount : amount * b.dmgMul * (f.def.mods?.takenMul ?? 1);
  if (b.state === 'stagger') {
    const cap = b.maxHp * STAGGER_CAP - f.staggerDmg;
    dmg = Math.max(0, Math.min(dmg, cap));
    f.staggerDmg += dmg;
  }
  if (dmg <= 0) return 0;
  const before = b.hp;
  b.hp = Math.max(0, b.hp - dmg);
  if (!quiet) emit(f, 'bossHit', { dmg }); // quiet: a slow drain (firefly P4) doesn't flash the boss
  if (b.hp <= 0) {
    endSkill(f, true);
    b.state = 'dead';
    if (f.light) f.light = { ...f.light, lamp: 0, eyes: false }; // the lamp goes out on the killing hit, not a frame later
    f.ents = f.ents.filter(e => e.persistent);
    emit(f, 'dead');
    return dmg;
  }
  f.pending.push(...crossed(before, b.hp, b.maxHp, [...f.done, ...f.pending]));
  if (b.state !== 'stagger' && !raw && !b.flags.stunned) { // a stun is already the punish window: no stagger on top (D-44)
    const r = staggerHit(f.staggerHits, f.t, f.def.stagger);
    f.staggerHits = r.hits;
    if (r.stagger) startStagger(f);
  }
  return dmg;
}

function startStagger(f) {
  endSkill(f, true);
  const b = f.boss;
  b.state = 'stagger';
  b.kin = false;
  b.until = f.t + f.def.stagger.ms;
  f.staggerDmg = 0;
  if (f.def.swarm) { startSwarm(f); return; }
  if (b.air && !f.def.staggerHover) { b.vy = 0; if (f.def.flying) b.falling = true; } // flyers drop to the floor
  emit(f, 'stagger');
}

/** Wasp stagger: the body breaks into a swarm; only the red-edged bee (proxy) takes the spear for the boss. */
function startSwarm(f) {
  const b = f.boss, sw = f.def.swarm, life = f.def.stagger.ms;
  b.hidden = true; b.kin = true; b.vx = 0; b.vy = 0;
  const real = Math.floor(f.rng() * sw.n);
  for (let i = 0; i < sw.n; i++) {
    spawn(f, { kind: 'bee', tag: 'swarm', ai: 'swarm', harmless: true, hp: 1, proxy: i === real, w: sw.size ?? 44, h: sw.size ?? 44,
      x: b.x, y: b.y - b.h / 2, life, data: {} });
  }
  emit(f, 'swarm');
}

/** The swarm gathers again where the real bee is. */
export function endSwarm(f) {
  const b = f.boss, a = f.arena, real = f.ents.find(e => e.proxy && !e.dead);
  if (real) { b.x = clampX(f, real.x, b.w); b.y = Math.min(a.groundY, real.y + b.h / 2); }
  for (const e of f.ents) if (e.tag === 'swarm') kill(f, e);
  b.hidden = false; b.kin = false;
}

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

