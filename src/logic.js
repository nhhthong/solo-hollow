// Pure game logic: no Phaser here, so it can be unit tested in Node.
export const CONFIG = Object.freeze({
  width: 1440,          // view size, matches the 2:1 art at 50%
  height: 720,
  worldWidth: 1800,     // 1.25 screens: a compact arena, enough scroll for parallax
  playMinX: 0,          // walls = camera bounds, so the knight reaches the visible screen edges
  playMaxX: 1800,
  groundY: 595,         // walking line on the foreground floor art
  gravity: 2400,
  runSpeed: 420,
  attackMoveSpeed: 90,
  jumpVelocity: -1200,
  airJumpVelocity: -960,
  scale: 0.8,
  frame: { width: 260, height: 300, baseline: 280 },
  body: { width: 90, height: 210, offsetX: 85, offsetY: 70 },
  maxHp: 100,
  blockDamageFactor: 0.3, // a raised shield stops 70% of a hit (and drains the guard, see GUARD)
});

// Animation definitions: sheet key, frame range, rate, repeat.
export const ANIMS = Object.freeze({
  idle: { sheet: 'idle', start: 0, end: 5, rate: 7, repeat: -1 },
  run: { sheet: 'run', start: 0, end: 5, rate: 15, repeat: -1 },
  jump: { sheet: 'jump', start: 1, end: 3, rate: 12, repeat: 0 },
  fall: { sheet: 'jump', start: 4, end: 4, rate: 1, repeat: 0 },
  attack: { sheet: 'attack', start: 0, end: 5, rate: 22, repeat: 0 }, // 273 ms a swing (was 16 fps / 375 ms, D-44)
  flurry: { sheet: 'attack', start: 2, end: 3, rate: 28, repeat: -1 },  // combo finisher: thrust frames, looped (COMBO)
  blockIn: { sheet: 'block', start: 0, end: 3, rate: 18, repeat: 0 },
  blockHold: { sheet: 'block', start: 4, end: 4, rate: 1, repeat: 0 },
  blockOut: { sheet: 'block', start: 5, end: 5, rate: 12, repeat: 0 },
  land: { sheet: 'land', start: 0, end: 2, rate: 16, repeat: 0 },
  hurt: { sheet: 'hurt', start: 0, end: 2, rate: 14, repeat: 0 },
  stunned: { sheet: 'stunned', start: 0, end: 3, rate: 8, repeat: -1 },
  grabbed: { sheet: 'grabbed', start: 0, end: 2, rate: 8, repeat: -1 },
  dead: { sheet: 'death', start: 0, end: 7, rate: 10, repeat: 0 },
});

// Knight sheets (assets/<name>.webp) and their frame counts; all frames are CONFIG.frame sized.
export const SHEET_FRAMES = Object.freeze({ idle: 6, attack: 6, block: 6, jump: 6, run: 6, land: 3, hurt: 3, stunned: 4, grabbed: 3, death: 8 });
export const SHEETS = Object.keys(SHEET_FRAMES);

// The arena is a flat floor: no floating ledges.
export const PLATFORMS = Object.freeze([]);

/*
 * blur = Gaussian radius (px) baked into the file by the asset script: far layers are
 * out of focus (depth of field) at no runtime cost.
 * Parallax layers, back to front. factor = scrollFactor (0 = fixed to the camera,
 * 1 = moves with the world). copies = how many times the image is laid side by side;
 * every second copy is mirrored so the seams match.
 */
export const LAYERS = Object.freeze([
  { key: 'back', blur: 2.4, file: 'assets/bg/back.webp', factor: 0.1, width: 1728, height: 864, y: -72, copies: 1, depth: 0, tint: 0x8c90bd },
  { key: 'mid', blur: 1.0, file: 'assets/bg/mid.webp', factor: 0.4, width: 1728, height: 864, y: -60, copies: 1, depth: 2, tint: 0xb4b1d4 },
  { key: 'floor', blur: 0, file: 'assets/bg/floor.webp', factor: 1, width: 2160, height: 1080, y: -290, copies: 1, depth: 4, tint: 0xffffff },
  { key: 'frame', blur: 0, file: 'assets/bg/frame.webp', factor: 0, width: 1440, height: 720, y: 0, copies: 1, depth: 20, tint: 0xffffff },
]);

/**
 * Arena art of one boss fight, drawn in place of the room's layers (same keys, factors and depths). Only the
 * fields that differ. Horsefly: Drowned Marsh; its floor's walkable edge is at 860 of 1080, 10 px under the feet.
 * Frog: Rain Shrine, floor edge at 768; no lanterns hang in its frame, so no lantern light. Firefly: Abyss Cathedral, floor edge at 756.
 */
export const ARENA_LAYERS = Object.freeze({
  horsefly: {
    back: { tex: 'marsh_back', file: 'assets/bg/marsh_back.webp', blur: 1.4, tint: 0xa4a8b4 },
    mid: { tex: 'marsh_mid', file: 'assets/bg/marsh_mid.webp', blur: 0.8, tint: 0xc4c4cc },
    floor: { tex: 'marsh_floor', file: 'assets/bg/marsh_floor.webp', y: CONFIG.groundY + 10 - 860 },
    frame: { tex: 'marsh_frame', file: 'assets/bg/marsh_frame.webp' },
  },
  frog: {
    back: { tex: 'shrine_back', file: 'assets/bg/shrine_back.webp', blur: 1, tint: 0xc4c8d4 },
    mid: { tex: 'shrine_mid', file: 'assets/bg/shrine_mid.webp', y: -26, blur: 0.6, tint: 0xc4c4cc },
    floor: { tex: 'shrine_floor', file: 'assets/bg/shrine_floor.webp', y: CONFIG.groundY - 10 - 768 },
    frame: { tex: 'shrine_frame', file: 'assets/bg/shrine_frame.webp', lanterns: false },
  },
  firefly: {
    back: { tex: 'abyss_back', file: 'assets/bg/abyss_back.webp', blur: 1, tint: 0xc4c8d4 },
    mid: { tex: 'abyss_mid', file: 'assets/bg/abyss_mid.webp', y: -94, blur: 0.6, tint: 0xc4c4cc },
    floor: { tex: 'abyss_floor', file: 'assets/bg/abyss_floor.webp', y: CONFIG.groundY - 10 - 756 },
    frame: { tex: 'abyss_frame', file: 'assets/bg/abyss_frame.webp', lanterns: false },
  },
});

/** The layers a fight with boss `id` draws (the room's when it has no arena art); each has tex, its texture key. */
export const layersFor = id => LAYERS.map(l => ({ ...l, tex: l.key, ...ARENA_LAYERS[id]?.[l.key] }));

/** Width a layer must cover so no gap shows anywhere in the world. */
export const requiredWidth = (factor, view = CONFIG.width, world = CONFIG.worldWidth) =>
  view + (world - view) * factor;

/** Screen x of a layer point at world-layer x for a given camera scroll. */
export const screenX = (layerX, scrollX, factor) => layerX - scrollX * factor;

export const initialState = () => ({ mode: 'idle', facing: 1 });

const BLOCK_MODES = new Set(['blockIn', 'blockHold']);

/**
 * Decide the next state from the previous state, the player's input and the world.
 * input: { left, right, jump, attack (just pressed), block (held) }
 * env:   { onGround, vy, animDone }
 * returns { mode, facing, vx, vy|null } — vy is null when the velocity should not change.
 */
export function step(prev, input, env) {
  const r = baseStep(prev, input, env);
  const slow = env.slow; // mud (horsefly S7): { speed, jump } multipliers
  if (!slow || ['hurt', 'dead', 'grabbed', 'stunned'].includes(r.mode)) return r;
  return { ...r, vx: r.vx * slow.speed, vy: r.vy === CONFIG.jumpVelocity ? r.vy * slow.jump : r.vy };
}

function baseStep(prev, input, env) {
  if (env.dead) return { mode: 'dead', facing: prev.facing, vx: 0, vy: null };
  // Bị khống chế (D-5): input is ignored, the hit decides the velocity.
  if (env.grabbed) return { mode: 'grabbed', facing: prev.facing, vx: 0, vy: null };
  if (env.hurt) return { mode: 'hurt', facing: prev.facing, vx: env.hurt.vx, vy: env.hurt.vy ?? null };
  // Guard break: dazed a moment after the knockback, input ignored.
  if (env.stunned) return { mode: 'stunned', facing: prev.facing, vx: 0, vy: null };
  const dir = input.left && !input.right ? -1 : input.right && !input.left ? 1 : 0;
  const { onGround, animDone } = env;
  let facing = prev.facing;

  // Blocking: only on the ground; the shield pose is held while the key is down. A broken guard can't block.
  if (input.block && onGround && prev.mode !== 'attack' && prev.mode !== 'flurry' && !env.guardBroken) {
    const mode = prev.mode === 'blockIn' ? (animDone ? 'blockHold' : 'blockIn')
      : prev.mode === 'blockHold' ? 'blockHold' : 'blockIn';
    return { mode, facing, vx: 0, vy: null };
  }
  if (BLOCK_MODES.has(prev.mode)) return { mode: 'blockOut', facing, vx: 0, vy: null };
  if (prev.mode === 'blockOut' && !animDone) return { mode: 'blockOut', facing, vx: 0, vy: null };

  if (dir) facing = dir;

  // Attack (and the combo flurry, env.flurry): plays to the end; slow movement on the ground, normal in the air.
  const swingSpeed = onGround ? CONFIG.attackMoveSpeed : CONFIG.runSpeed;
  if ((prev.mode === 'attack' || prev.mode === 'flurry') && !animDone) return { mode: prev.mode, facing, vx: dir * swingSpeed, vy: null };
  if (input.attack) return { mode: env.flurry ? 'flurry' : 'attack', facing, vx: dir * swingSpeed, vy: null };

  const vx = dir * CONFIG.runSpeed;
  if (input.jump && onGround) return { mode: 'jump', facing, vx, vy: CONFIG.jumpVelocity };
  if (env.airJump) return { mode: 'jump', facing, vx, vy: CONFIG.airJumpVelocity }; // Paper Wings (trophies.js)
  if (!onGround) return { mode: env.vy > 0 ? 'fall' : 'jump', facing, vx, vy: null };
  // Landing pose after a fall; any move cancels it.
  if (!dir && (prev.mode === 'fall' || (prev.mode === 'land' && !animDone))) return { mode: 'land', facing, vx: 0, vy: null };
  return { mode: dir ? 'run' : 'idle', facing, vx, vy: null };
}

/** HP after a hit; a raised shield (blockHold) cuts the damage. Never below 0. */
export function applyDamage(hp, amount, mode) {
  const dmg = mode === 'blockHold' ? amount * CONFIG.blockDamageFactor : amount;
  return Math.max(0, Math.min(CONFIG.maxHp, hp - Math.max(0, dmg)));
}

/** Health bar fill, 0..1. */
export const hpFraction = hp => Math.max(0, Math.min(1, hp / CONFIG.maxHp));

/**
 * Virtual joystick: map the knob offset (px) to directions.
 * dead = dead-zone as a fraction of the radius. Returns clamped knob position too.
 */
export function stickInput(dx, dy, radius, dead = 0.3) {
  const len = Math.hypot(dx, dy);
  const k = len > radius ? radius / len : 1;
  const kx = dx * k, ky = dy * k;
  const nx = kx / radius, ny = ky / radius;
  return {
    left: nx < -dead, right: nx > dead,
    up: ny < -0.65 && Math.abs(nx) < 0.85,
    kx, ky,
  };
}

/*
 * Combat (M0). Decisions D-5, D-6, D-8, D-10 in .work/notes.md.
 * attackBox.top/bottom: px above the feet; attackBox.reach0: px in front of the body centre where it starts.
 */
export const COMBAT = Object.freeze({
  playerHit: 10,
  attackBox: { w: 110, h: 90, top: 140, reach0: 16 },
  attackActive: [87, 145], // ms after the swing starts: frames ~2–3 of the attack anim (6 frames at 22 fps = 273 ms)
  iframesMs: 900,
});

export const overlaps = (a, b) => a.left < b.right && a.right > b.left && a.top < b.bottom && a.bottom > b.top;

/**
 * World rect of the spear while the swing is active, else null.
 * prevMs: swing time at the previous frame, so a slow frame that jumps over the window still hits.
 */
export function attackBox(x, bottom, facing, swingMs, prevMs = swingMs) {
  const [a, b] = COMBAT.attackActive;
  if (swingMs < a || prevMs >= b) return null;
  const { w, h, top, reach0 } = COMBAT.attackBox;
  const left = facing > 0 ? x + reach0 : x - reach0 - w;
  return { left, right: left + w, top: bottom - top, bottom: bottom - top + h };
}

/**
 * Combo (tam liên kích, D-44): a 3rd swing pressed within chainMs of the end of the 2nd becomes the flurry,
 * 5 quick stabs fanned from the spear (45 px above the feet), 36° up to 12° down. Each stab is its own hit (playerHit each).
 * A press during a swing is kept (bufferMs) and fires as soon as the swing ends, so mashing J chains.
 */
export const COMBO = Object.freeze({
  chainMs: 450,
  hits: 3,
  bufferMs: 300,
  flurry: { stabs: 5, startMs: 60, stabMs: 70, activeMs: 45, endMs: 120, angles: [36, 24, 12, 0, -12], reach: 175, from: 30, thick: 46, chest: 45 },
});
const FL = COMBO.flurry;
export const FLURRY_MS = FL.startMs + FL.stabs * FL.stabMs + FL.endMs; // 530

/** Combo count after a new swing; gapMs = time since the last swing ended. The count reaching COMBO.hits = flurry. */
export const nextCombo = (count, gapMs) => (count > 0 && count < COMBO.hits && gapMs <= COMBO.chainMs ? count + 1 : 1);

/** Stab i of the flurry: [start, end) ms after the flurry starts. */
export const stabWindow = i => { const a = FL.startMs + i * FL.stabMs; return [a, a + FL.activeMs]; };

/** Stabs whose active part overlaps (prevMs, ms]: a slow frame that jumps over a stab still lands it. */
export function flurryStabs(ms, prevMs = ms) {
  const out = [];
  for (let i = 0; i < FL.stabs; i++) {
    const [a, b] = stabWindow(i);
    if (a <= ms && b > prevMs) out.push(i);
  }
  return out;
}

/** World rect around stab i (from the chest along its fan angle) and the stab's line for drawing. */
export function flurryBox(x, bottom, facing, i) {
  const a = (FL.angles[i] * Math.PI) / 180, cx = x, cy = bottom - FL.chest;
  const x0 = cx + facing * FL.from * Math.cos(a), y0 = cy - FL.from * Math.sin(a);
  const x1 = cx + facing * FL.reach * Math.cos(a), y1 = cy - FL.reach * Math.sin(a);
  const t = FL.thick / 2;
  return {
    left: Math.min(x0, x1) - t / 2, right: Math.max(x0, x1) + t / 2,
    top: Math.min(y0, y1) - t, bottom: Math.max(y0, y1) + t,
    line: { x0, y0, x1, y1 },
  };
}

/**
 * Guard (stamina of the shield, D-38). Each blocked hit drains cost(dmg); at 0 the guard breaks:
 * the knight is knocked away, dazed (stunned) and can't block until the guard has refilled.
 */
export const GUARD = Object.freeze({
  max: 100,
  cost: dmg => 20 + 2 * dmg,   // horn charge (20 dmg) = 60: two in a row break it; a 10 dmg hit = 40
  regenPerSec: 40,              // after regenDelayMs without a blocked hit
  regenDelayMs: 900,
  brokenRegenPerSec: 60,        // red bar refills in ~1.7 s, then blocking is back
  knock: { dist: 260, vy: -700, ms: 450 },
  stunMs: 600,                  // dazed after the knockback
});

/**
 * Perfect block (D-49): a blockable hit (not a grab) that lands while the shield is still going up (blockIn, 222 ms) does nothing,
 * gives guard back, and makes the next stab a riposte. Raising the shield again within restMs is an ordinary block, so
 * tapping K all the time doesn't work.
 */
export const PERFECT = Object.freeze({ restMs: 700, guard: 30, riposteMs: 2000, power: 3 });

/** Fresh combat state of the knight. */
export const newCombat = () => ({ hp: CONFIG.maxHp, iUntil: 0, hurtUntil: 0, hurt: null, god: false, dots: {}, fx: {},
  guard: GUARD.max, guardAt: -1e9, guardBroken: false, stunUntil: 0, riposteUntil: 0 });

/** Refill the guard over dtMs (broken: faster, and blocking comes back once full). */
export function guardStep(pc, now, dtMs) {
  const g = pc.guard ?? GUARD.max;
  if (g >= GUARD.max && !pc.guardBroken) return pc;
  const rate = pc.guardBroken ? GUARD.brokenRegenPerSec : now - pc.guardAt >= GUARD.regenDelayMs ? GUARD.regenPerSec : 0;
  const guard = Math.min(GUARD.max, g + (rate * dtMs) / 1000);
  return { ...pc, guard, guardBroken: pc.guardBroken && guard < GUARD.max };
}

/** Damage over time (D-7, D-22): bleed (horsefly) and poison (frog); a new one refreshes its kind, never stacks. */
export const DOTS = Object.freeze({ bleed: { dps: 2, ms: 4000 }, poison: { dps: 3, ms: 4000 } });
/** Timed effects without damage (wasp): blind (dark vignette), mark (needles home, soldiers come), numb (run −40%), confuse (left/right swapped). */
export const FX = Object.freeze({ blind: 3000, mark: 6000, numb: 2000, confuse: 2500 });
export function applyStatus(pc, status, now) {
  if (FX[status?.kind]) {
    const until = Math.max(pc.fx?.[status.kind] ?? 0, now + (status.ms ?? FX[status.kind]));
    return { ...pc, fx: { ...pc.fx, [status.kind]: until } };
  }
  const base = DOTS[status?.kind];
  if (!base) return pc;
  const cur = pc.dots?.[status.kind];
  const until = Math.max(cur?.until ?? 0, now + (status.ms ?? base.ms));
  return { ...pc, dots: { ...pc.dots, [status.kind]: { until, dps: status.dps ?? base.dps } } };
}
/** Damage-over-time taken during the dtMs ending at now. */
export function dotDamage(pc, now, dtMs) {
  if (pc.god) return 0;
  let n = 0;
  for (const d of Object.values(pc.dots ?? {})) {
    const from = now - dtMs;
    if (from < d.until) n += (d.dps * Math.min(dtMs, d.until - from)) / 1000;
  }
  return n;
}
/** Kinds active at now (for the HUD and tests). */
export const activeDots = (pc, now) => Object.keys(pc.dots ?? {}).filter(k => now < pc.dots[k].until);
export const activeFx = (pc, now) => Object.keys(pc.fx ?? {}).filter(k => now < pc.fx[k]);
/** Confusion swaps left and right (keyboard and touch stick alike). */
export const confuseInput = (input, confused) => (confused ? { ...input, left: input.right, right: input.left } : input);
/** Movement slow for the knight: mud (horsefly) and numb (wasp S7, run −40%) multiply. */
export function knightSlow(mud, fx) {
  if (!fx?.includes('numb')) return mud ?? undefined;
  return { speed: (mud?.speed ?? 1) * 0.6, jump: mud?.jump ?? 1 };
}

/**
 * Apply one boss hit to the knight. pc: newCombat() + { x, facing, mode }.
 * pc.perfect: the shield went up just now (PERFECT); pc.guardCost: share of the guard a blocked hit drains (default 1).
 * hit: { dmg, sourceX, unblockable, knock: { dist, vy, ms }, ignoreIframes, noIframes }
 * A shield (blockHold) only stops blockable hits coming from the side the knight faces,
 * and each one drains the guard; the hit that empties it breaks the guard (guardBreak).
 * Returns { pc, applied, blocked, perfect, guardBreak, dmg }.
 */
export function resolveHit(pc, hit, now) {
  if (pc.hp <= 0 || (!hit.ignoreIframes && now < pc.iUntil)) return { pc, applied: false, blocked: false, perfect: false, guardBreak: false, dmg: 0 };
  const side = Math.sign(hit.sourceX - pc.x);
  const perfect = pc.mode === 'blockIn' && !!pc.perfect && !hit.grabs;
  const blocked = (pc.mode === 'blockHold' || perfect) && !pc.guardBroken && !hit.unblockable && (side === 0 || side === pc.facing);
  const dmg = pc.god || (blocked && perfect) ? 0 : (blocked ? hit.dmg * CONFIG.blockDamageFactor : hit.dmg);
  let next = { ...pc, hp: applyDamage(pc.hp, dmg, 'hit') };
  if (hit.status && !blocked) next = applyStatus(next, hit.status, now);
  if (blocked && hit.clears && next.fx?.[hit.clears]) next = { ...next, fx: { ...next.fx, [hit.clears]: 0 } }; // wasp: block a needle to lose the mark
  if (!hit.noIframes) next.iUntil = now + COMBAT.iframesMs;
  if (blocked && perfect) { // the shield doesn't give an inch: no knockback, no drain
    next = { ...next, guard: Math.min(GUARD.max, (pc.guard ?? GUARD.max) + PERFECT.guard), guardAt: now, riposteUntil: now + PERFECT.riposteMs };
    return { pc: next, applied: true, blocked, perfect, guardBreak: false, dmg };
  }
  let guardBreak = false;
  if (blocked) {
    const guard = (pc.guard ?? GUARD.max) - GUARD.cost(hit.dmg ?? 0) * (pc.guardCost ?? 1);
    guardBreak = guard <= 0;
    next = { ...next, guard: Math.max(0, guard), guardAt: now, guardBroken: guardBreak };
  }
  const dir = Math.sign(pc.x - hit.sourceX) || -pc.facing;
  if (guardBreak) { // knocked away (at least GUARD.knock), then dazed
    const k = GUARD.knock, dist = Math.max(k.dist, hit.knock?.dist ?? 0);
    next.hurt = { vx: dir * dist / (k.ms / 1000), vy: k.vy };
    next.hurtUntil = now + k.ms;
    next.stunUntil = next.hurtUntil + GUARD.stunMs;
    next.iUntil = Math.max(next.iUntil ?? 0, next.stunUntil); // a dash that broke the guard can't also hit the dazed knight
  } else if (hit.knock) {
    const k = blocked ? 0.5 : 1;
    const ms = hit.knock.ms * k;
    next.hurt = { vx: dir * (hit.knock.dist * k) / (ms / 1000), vy: blocked ? null : (hit.knock.vy ?? null) };
    next.hurtUntil = now + ms;
  }
  return { pc: next, applied: true, blocked, perfect: false, guardBreak, dmg };
}
