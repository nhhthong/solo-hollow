// Pure boss-fight simulation (ADR-0001): no Phaser. The scene feeds the knight's rect and spear each
// frame and renders what this returns. Time is in ms of the scene's game clock.
import { makeRng } from './rng.js';
import {
  phaseOf, recoveryMul, crossed, applyMutation, pickSkill, noteUsed, staggerHit,
  DIFFICULTY, IDLE, TRANSFORM_MS, STAGGER_CAP, PLAYER_HIT, scaleDmg, scaleWindup,
} from './bossLogic.js';
import { STEPS, PASSIVES } from './steps.js';
import { overlaps } from '../logic.js';

export const ARENA = Object.freeze({ minX: 0, maxX: 1800, groundY: 595, ceilY: 40 });
export const GRAVITY = 2400;

/**
 * def: a boss def (src/boss/defs). opts: { seed, difficulty, arena, x }
 */
export function createFight(def, opts = {}) {
  const arena = { ...ARENA, ...opts.arena };
  const maxHp = def.hpHits * PLAYER_HIT;
  const f = {
    def, base: def, rng: makeRng(opts.seed ?? 1), diff: DIFFICULTY[opts.difficulty ?? 'hard'],
    arena, t: 0, events: [], ents: [], nextId: 1,
    player: { x: 0, left: 0, right: 0, top: 0, bottom: arena.groundY, vx: 0, onGround: true, mode: 'idle', facing: 1, still: 0 },
    boss: {
      x: opts.x ?? (arena.minX + arena.maxX) / 2 + 460, y: def.flying ? def.hoverY : arena.groundY,
      w: def.size.w, h: def.size.h, vx: 0, vy: 0, facing: -1, air: !!def.flying,
      hp: maxHp, maxHp, state: 'intro', until: 800, invulnUntil: 0, tele: null, dmgMul: 1,
      pose: null, flags: {}, hidden: false,
    },
    phase: 1, done: [], pending: [],
    ai: { history: [], cdUntil: {}, since: {} }, forced: def.opener, idleUntil: 0,
    run: null, staggerHits: [], staggerDmg: 0, swingHit: {}, hold: null,
  };
  return f;
}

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
const touches = (e, r) => (e.seg ? segHitsRect(e.seg, r) : overlaps(entRect(e), r));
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

export function startStagger(f) {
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

function endSwarm(f) {
  const b = f.boss, a = f.arena, real = f.ents.find(e => e.proxy && !e.dead);
  if (real) { b.x = Math.max(a.minX + b.w / 2, Math.min(a.maxX - b.w / 2, real.x)); b.y = Math.min(a.groundY, real.y + b.h / 2); }
  for (const e of f.ents) if (e.tag === 'swarm') kill(f, e);
  b.hidden = false; b.kin = false;
}

function startTransform(f) {
  const thr = f.pending.shift();
  f.done.push(thr);
  endSkill(f, true);
  const b = f.boss;
  b.state = 'transform';
  b.until = f.t + TRANSFORM_MS;
  f.def = applyMutation(f.def, thr);
  f.phase = phaseOf(b.hp, b.maxHp);
  hitPlayer(f, { dmg: 0, sourceX: b.x, ignoreIframes: true, noIframes: true, knock: { dist: 200, ms: 300 } });
  emit(f, 'transform', { threshold: thr, phase: f.phase });
  if (f.def.mutations?.[thr]?.force) f.forced = f.def.mutations[thr].force;
  for (const p of f.def.passives ?? []) if (p.at === thr) PASSIVES[p.id]?.start?.(f, p);
}

function inWindup(f) {
  const r = f.run;
  if (!r) return false;
  const fr = r.stack[r.stack.length - 1];
  const s = fr?.steps[fr.i];
  return s?.t === 'telegraph';
}

/** Advance the running timeline. */
function runTimeline(f, dt) {
  let budget = 64;
  while (f.run && budget-- > 0) {
    const stack = f.run.stack;
    const fr = stack[stack.length - 1];
    if (!fr) { endSkill(f); return; }
    if (fr.i >= fr.steps.length) {
      stack.pop();
      if (!stack.length) { endSkill(f); return; }
      continue;
    }
    const step = fr.steps[fr.i];
    const T = STEPS[step.t];
    if (!T) throw new Error(`unknown step ${step.t}`);
    if (!fr.st) { fr.st = {}; T.start?.(f, step, fr.st); }
    if (!f.run || f.run.stack !== stack) return; // the step ended or replaced the skill
    const r = T.update ? T.update(f, step, fr.st, dt) : true;
    if (!f.run || f.run.stack !== stack) return;
    if (r && typeof r === 'object' && r.push) { stack.push({ steps: r.push, i: 0, st: null }); dt = 0; continue; }
    if (!r) return;
    T.end?.(f, step, fr.st);
    fr.i++; fr.st = null; dt = 0;
  }
}

/** Between skills a walker faces the knight and closes in to mid range (def.walk = { speed, stopAt }). */
function idleWalk(f, dt) {
  const b = f.boss, w = f.def.walk, dx = f.player.x - b.x;
  if (Math.abs(dx) > 8) b.facing = Math.sign(dx);
  if (Math.abs(dx) > (w.stopAt ?? 300)) b.vx = b.facing * spd(f, w.speed);
  if (f.def.flying && !b.falling && b.state === 'idle') { // drift back to hover height
    const v = spd(f, w.rise ?? 400) * dt / 1000, dy = f.def.hoverY - b.y;
    b.y += Math.max(-v, Math.min(v, dy));
    b.air = true;
  }
}

function moveBoss(f, dt) {
  const b = f.boss, a = f.arena, s = dt / 1000;
  if (b.state === 'dead') return;
  b.x += b.vx * s;
  if ((!f.def.flying || b.falling) && !b.kin) { // kin: moved by a fly/lunge/blink step, no gravity
    if (b.air) {
      b.vy += GRAVITY * s;
      b.y += b.vy * s;
      if (b.y >= a.groundY) { b.y = a.groundY; b.vy = 0; b.air = false; b.falling = false; emit(f, 'land'); }
    }
  } else {
    b.y += b.vy * s;
  }
  const half = (b.pose?.w ?? b.w) / 2;
  b.wall = 0;
  if (b.x - half <= a.minX) { b.x = a.minX + half; b.wall = -1; }
  if (b.x + half >= a.maxX) { b.x = a.maxX - half; b.wall = 1; }
}

function updateEnts(f, dt) {
  const s = dt / 1000, a = f.arena;
  for (const e of f.ents) {
    if (e.dead) continue;
    const fresh = e.born === f.t; // spawned this frame: no time has passed for it yet
    e.age = f.t - e.born;
    const waiting = e.warn !== undefined && !e.armed; // a warned entity holds still until it arms
    if (e.ai && !fresh && !waiting) STEPS[e.ai]?.ent?.(f, e, dt);
    if (e.attached) placeAttached(f, e);
    else if (!fresh && !waiting) {
      e.vy += (e.ay ?? 0) * s;
      e.x += e.vx * s;
      e.y += e.vy * s;
    }
    if (e.warn !== undefined && e.age >= e.warn && !e.armed) { e.armed = true; e.activeAt = e.age; }
    if (e.life !== undefined && e.age >= e.life) { kill(f, e); if (e.onExpire) STEPS[e.onExpire]?.expire?.(f, e); }
    if (e.wall && (e.x - e.w / 2 <= a.minX || e.x + e.w / 2 >= a.maxX)) {
      if (e.wall === 'die') kill(f, e);
      else if (e.wall === 'stop') { e.vx = 0; e.x = Math.max(a.minX + e.w / 2, Math.min(a.maxX - e.w / 2, e.x)); }
      else if (e.wall === 'bounce') { e.vx = -e.vx; e.x = Math.max(a.minX + e.w / 2, Math.min(a.maxX - e.w / 2, e.x)); }
    }
    if (e.floor && e.y + e.h / 2 >= a.groundY) {
      e.y = a.groundY - e.h / 2;
      if (e.floor === 'die') kill(f, e);
      else { e.vy = 0; e.ay = 0; e.onFloor = true; if (e.onLand) STEPS[e.onLand]?.land?.(f, e); }
    }
  }
}

const isLive = e => !e.dead && (e.warn === undefined || e.armed) && !e.harmless;

function hurtPlayer(f) {
  const p = f.player, b = f.boss;
  if (f.hold) return;
  // D-10: only the first hit of a frame counts (i-frames stop the rest).
  for (const e of f.ents) {
    if (!isLive(e) || !(e.dmg || e.knock || e.grab || e.onTouch)) continue;
    if (!touches(e, p)) continue;
    if (e.tickMs && f.t - (e.lastTick ?? -Infinity) < e.tickMs) continue; // lingering hazard: one hit per tickMs
    if (e.onTouch) { STEPS[e.onTouch]?.touch?.(f, e); continue; }
    const hit = {
      dmg: e.dmg, sourceX: e.sourceX ?? (e.attached ? b.x : e.x), unblockable: !!e.unblockable,
      knock: e.knock, status: e.status, noIframes: !!e.grab || !!e.noIframes, ignoreIframes: !!e.ignoreIframes, clears: e.clears,
    };
    const landed = hitPlayer(f, hit);
    if (landed) {
      if (e.tickMs) e.lastTick = f.t;
      if (e.ignoreIframes || (e.noIframes && !e.grab && !e.tickMs)) e.harmless = true; // lands once (no i-frames to stop a second hit; D-38: else a guard would drain every frame)
      if (f.run && e.attached) f.run.hit = true;
      if (e.grab) STEPS.grabStart.grab(f, e);
      if (e.onHit) STEPS[e.onHit]?.hit?.(f, e);
      if (e.dieOnHit) kill(f, e);
      return;
    }
    if (e.dieOnHit && e.dieOnBlock) kill(f, e);
  }
  const attacking = f.ents.some(e => e.attached && !e.dead && e.dmg > 0); // an attack hitbox replaces body contact while it lasts
  const bodyHurts = f.def.contactDmg && !['dead', 'transform', 'intro'].includes(b.state) && !b.hidden && !b.noContact && !attacking;
  if (bodyHurts && overlaps(bossRect(b), p)) {
    hitPlayer(f, { dmg: dmgOf(f, f.def.contactDmg), sourceX: b.x, status: f.def.mods?.contactStatus });
  }
}

/** spears: [{ box, id }] this frame (a flurry can land several stabs in one slow frame); each id hits a target once. */
function spearHits(f, spears) {
  for (const { box, id } of spears) if (box && id !== undefined) spearHit(f, box, id);
}

function spearHit(f, spear, swingId) {
  const b = f.boss;
  const targets = [];
  if (b.state !== 'dead' && !b.hidden && overlaps(spear, bossRect(b))) targets.push('boss');
  for (const e of f.ents) if (!e.dead && e.hp > 0 && overlaps(spear, entRect(e))) targets.push(e);
  for (const t of targets) {
    const key = t === 'boss' ? 'boss' : t.id;
    if (f.swingHit[key] === swingId) continue;
    f.swingHit[key] = swingId;
    if (t === 'boss') {
      const handler = f.run && f.def.skills[f.run.id] && f.run.onSpear;
      if (handler) STEPS[handler]?.spear?.(f);
      else damageBoss(f, PLAYER_HIT);
      for (const id in f.passives ?? {}) PASSIVES[id]?.spear?.(f, f.passives[id]); // e.g. firefly reflex bleeding
      emit(f, 'spearHit', { target: 'boss' });
    } else if (t.proxy) { // the real bee of a stagger swarm
      damageBoss(f, PLAYER_HIT);
      emit(f, 'spearHit', { target: 'boss' });
    } else {
      t.hp -= 1;
      emit(f, 'spearHit', { target: t.tag ?? t.kind });
      if (t.hp <= 0) {
        kill(f, t);
        if (t.onBreak) STEPS[t.onBreak]?.brk?.(f, t);
        emit(f, 'entBroken', { tag: t.tag });
      }
    }
  }
}

/**
 * One frame. input: { player: { x, left, right, top, bottom, vx, onGround, mode, facing }, spear, swingId, hitPlayer(hit) -> bool }
 * Returns the events of this frame (also in f.events).
 */
export function tick(f, dt, input) {
  f.events = [];
  f.t += dt;
  f.slow = null; // set by passives (mud) for the scene to slow the knight
  f.hitPlayerFn = input.hitPlayer;
  const moving = Math.abs(input.player.vx ?? 0) > 5 || !input.player.onGround;
  if (f.player.onGround && !input.player.onGround) f.jumps = (f.jumps ?? 0) + 1; // leaving the floor (larvae count these)
  if (input.swingId !== undefined && input.swingId !== f.lastSwing) { if (f.lastSwing !== undefined) f.swings = (f.swings ?? 0) + 1; f.lastSwing = input.swingId; }
  f.player = { ...input.player, still: moving ? 0 : f.player.still + dt };
  const b = f.boss;

  if (b.state !== 'dead') {
    if (b.state === 'intro' && f.t >= b.until) { b.state = 'idle'; f.idleUntil = f.t; }
    if (b.state === 'stagger' && f.t >= b.until) {
      if (f.def.swarm) endSwarm(f);
      b.state = 'idle';
      f.forced = f.def.afterStagger ?? f.forced;
      f.idleUntil = f.t + 150;
      if (f.def.flying) b.air = true;
    }
    if (b.state === 'transform' && f.t >= b.until) { b.state = 'idle'; f.idleUntil = f.t + 200; }
    if (f.pending.length && (b.state === 'idle' || (b.state === 'skill' && inWindup(f)))) startTransform(f);
    for (const p of f.def.passives ?? []) if (f.done.includes(p.at) || p.at === undefined) PASSIVES[p.id]?.tick?.(f, p, dt);
    for (const id in f.passives ?? {}) PASSIVES[id]?.tick?.(f, f.passives[id], dt); // started by a startPassive step
    if (b.state === 'idle' && f.t >= f.idleUntil && b.state !== 'dead') {
      const forced = f.forced; f.forced = null;
      const dist = Math.abs(f.player.x - b.x);
      const id = forced ?? pickSkill(f.def, f.ai, {
        t: f.t, phase: f.phase, dist, exclude: f.exclude ?? [], only: f.only,
        minions: Object.fromEntries([...new Set(f.ents.filter(e => e.minion).map(e => e.tag))].map(t => [t, minionCount(f, t)])),
      }, f.rng);
      startSkill(f, id);
    }
    if (b.state === 'skill') runTimeline(f, dt);
    if (b.state === 'stagger' || b.state === 'transform' || b.state === 'idle') b.vx = 0;
    if (b.state === 'idle' && f.def.walk) idleWalk(f, dt);
  }
  moveBoss(f, dt);
  updateEnts(f, dt);
  if (f.hold) STEPS.grabStart.holdTick(f, dt);
  if (b.state !== 'dead') {
    hurtPlayer(f);
    spearHits(f, input.spears ?? (input.spear ? [{ box: input.spear, id: input.swingId }] : []));
  }
  f.ents = f.ents.filter(e => !e.dead);
  return f.events;
}

/** Plain data for rendering and tests. */
export function snapshot(f) {
  const b = f.boss;
  return {
    id: f.def.id, t: f.t, phase: f.phase, state: b.state, skill: f.run?.id ?? null,
    hp: b.hp, maxHp: b.maxHp, x: b.x, y: b.y, w: b.pose?.w ?? b.w, h: b.pose?.h ?? b.h, facing: b.facing,
    tele: b.tele?.kind ?? null, dmgMul: b.dmgMul, light: f.light ? { ...f.light } : null, hidden: b.hidden, flags: { ...b.flags },
    done: [...f.done], hold: f.hold ? { x: f.hold.x, y: f.hold.y } : null,
    ents: f.ents.map(e => ({ id: e.id, kind: e.kind, tag: e.tag, x: e.x, y: e.y, w: e.w, h: e.h, live: isLive(e), hp: e.hp, real: e.proxy || undefined, glow: e.glow })),
  };
}
