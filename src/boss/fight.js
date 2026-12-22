// Pure boss-fight simulation (ADR-0001): no Phaser. The scene feeds the knight's rect and spear each
// frame and renders what this returns. Time is in ms of the scene's game clock.
import { makeRng } from './rng.js';
import { phaseOf, applyMutation, pickSkill, DIFFICULTY, TRANSFORM_MS, PLAYER_HIT } from './bossLogic.js';
import {
  ARENA, emit, spd, dmgOf, kill, placeAttached, startSkill, endSkill, hitPlayer, damageBoss, endSwarm, currentStep,
  minionCount, bossRect, entRect, touches, clampX, isWaiting,
} from './sim.js';
import { STEPS, BEHAVIOURS, PASSIVES } from './mechanics/index.js';
import { startGrab, holdTick } from './mechanics/grab.js';
import { CONFIG, overlaps } from '../logic.js';

// What the scene and the tests need besides the loop below: this file is the door to the sim.
export { ARENA, startSkill, damageBoss, spawn, dmgOf, windupMs, bossRect, entRect, segHitsRect, healBoss, currentStep } from './sim.js';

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

const inWindup = f => currentStep(f)?.t === 'telegraph';

/** Run entity e's hook if the behaviour it names has one. */
const behave = (name, hook, f, e, dt) => BEHAVIOURS[name]?.[hook]?.(f, e, dt);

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
      b.vy += CONFIG.gravity * s;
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
    const waiting = isWaiting(e); // a warned entity holds still until it arms
    if (!fresh && !waiting) behave(e.ai, 'ent', f, e, dt);
    if (e.attached) placeAttached(f, e);
    else if (!fresh && !waiting) {
      e.vy += (e.ay ?? 0) * s;
      e.x += e.vx * s;
      e.y += e.vy * s;
    }
    if (e.warn !== undefined && e.age >= e.warn && !e.armed) { e.armed = true; e.activeAt = e.age; }
    if (e.life !== undefined && e.age >= e.life) { kill(f, e); behave(e.onExpire, 'expire', f, e); }
    if (e.wall && (e.x - e.w / 2 <= a.minX || e.x + e.w / 2 >= a.maxX)) {
      if (e.wall === 'die') kill(f, e);
      else if (e.wall === 'stop') { e.vx = 0; e.x = clampX(f, e.x, e.w); }
      else if (e.wall === 'bounce') { e.vx = -e.vx; e.x = clampX(f, e.x, e.w); }
    }
    if (e.floor && e.y + e.h / 2 >= a.groundY) {
      e.y = a.groundY - e.h / 2;
      if (e.floor === 'die') kill(f, e);
      else { e.vy = 0; e.ay = 0; e.onFloor = true; behave(e.onLand, 'land', f, e); }
    }
  }
}

const isLive = e => !e.dead && !isWaiting(e) && !e.harmless;

function hurtPlayer(f) {
  const p = f.player, b = f.boss;
  if (f.hold) return;
  // D-10: only the first hit of a frame counts (i-frames stop the rest).
  for (const e of f.ents) {
    if (!isLive(e) || !(e.dmg || e.knock || e.grab || e.onTouch)) continue;
    if (!touches(e, p)) continue;
    if (e.tickMs && f.t - (e.lastTick ?? -Infinity) < e.tickMs) continue; // lingering hazard: one hit per tickMs
    if (e.onTouch) { behave(e.onTouch, 'touch', f, e); continue; }
    const hit = {
      dmg: e.dmg, sourceX: e.sourceX ?? (e.attached ? b.x : e.x), unblockable: !!e.unblockable,
      knock: e.knock, status: e.status, noIframes: !!e.grab || !!e.noIframes, ignoreIframes: !!e.ignoreIframes, clears: e.clears, grabs: !!e.grab,
    };
    const landed = hitPlayer(f, hit);
    if (landed) {
      if (e.tickMs) e.lastTick = f.t;
      if (e.ignoreIframes || (e.noIframes && !e.grab && !e.tickMs)) e.harmless = true; // lands once (no i-frames to stop a second hit; D-38: else a guard would drain every frame)
      if (f.run && e.attached) f.run.hit = true;
      if (e.grab) startGrab(f, e);
      behave(e.onHit, 'hit', f, e);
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

/** One stab into the boss. A riposte's extra power is spent once, and only when it did damage. */
function stabBoss(f) {
  const dmg = damageBoss(f, PLAYER_HIT * f.power);
  if (f.power > 1 && dmg > 0) { f.power = 1; emit(f, 'powerHit', { dmg }); }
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
      else stabBoss(f);
      for (const id in f.passives ?? {}) PASSIVES[id]?.spear?.(f, f.passives[id]); // e.g. firefly reflex bleeding
      emit(f, 'spearHit', { target: 'boss' });
    } else if (t.proxy) { // the real bee of a stagger swarm
      stabBoss(f);
      emit(f, 'spearHit', { target: 'boss' });
    } else {
      t.hp -= 1;
      emit(f, 'spearHit', { target: t.tag ?? t.kind });
      if (t.hp <= 0) {
        kill(f, t);
        behave(t.onBreak, 'brk', f, t);
        emit(f, 'entBroken', { tag: t.tag });
      }
    }
  }
}

/**
 * One frame. input: { player: { x, left, right, top, bottom, vx, onGround, mode, facing }, spear, swingId, power, hitPlayer(hit) -> bool }
 * Returns the events of this frame (also in f.events).
 */
export function tick(f, dt, input) {
  f.events = [];
  f.t += dt;
  f.slow = null; // set by passives (mud) for the scene to slow the knight
  f.hitPlayerFn = input.hitPlayer;
  f.power = input.power ?? 1; // damage factor of the next stab that lands (a riposte)
  const moving = Math.abs(input.player.vx ?? 0) > 5 || !input.player.onGround;
  if (f.player.onGround && !input.player.onGround) f.jumps = (f.jumps ?? 0) + 1; // leaving the floor (larvae count these)
  if (input.swingId !== undefined && input.swingId !== f.lastSwing) { if (f.lastSwing !== undefined) f.swings = (f.swings ?? 0) + 1; f.lastSwing = input.swingId; }
  f.player = { ...input.player, still: moving ? 0 : f.player.still + dt };
  const b = f.boss;

  if (b.state !== 'dead') {
    if (b.state === 'intro' && f.t >= b.until) { b.state = 'idle'; f.idleUntil = Math.max(f.idleUntil, f.t); } // later: the tutorial holds it still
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
  if (f.hold) holdTick(f, dt);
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
