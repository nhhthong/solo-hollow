// Pure game logic: no Phaser here, so it can be unit tested in Node.
export const CONFIG = Object.freeze({
  width: 1440,          // view size, matches the 2:1 art at 50%
  height: 720,
  worldWidth: 1800,     // 1.25 screens: a compact arena, enough scroll for parallax
  playMinX: 0,          // walls = camera bounds, so the knight reaches the visible screen edges
  playMaxX: 1800,
  groundY: 595,         // walking line on the foreground floor art
  gravity: 2400,
  runSpeed: 340,
  attackMoveSpeed: 90,
  jumpVelocity: -1200,
  scale: 0.8,
  frame: { width: 200, height: 300, baseline: 280 },
  body: { width: 90, height: 210, offsetX: 55, offsetY: 70 },
  maxHp: 100,
  blockDamageFactor: 0.2, // a raised shield lets 20% of a hit through
});

// Animation definitions: sheet key, frame range, rate, repeat.
export const ANIMS = Object.freeze({
  idle: { sheet: 'idle', start: 0, end: 5, rate: 7, repeat: -1 },
  run: { sheet: 'idle', start: 0, end: 5, rate: 14, repeat: -1 },
  jump: { sheet: 'jump', start: 1, end: 3, rate: 12, repeat: 0 },
  fall: { sheet: 'jump', start: 4, end: 4, rate: 1, repeat: 0 },
  attack: { sheet: 'attack', start: 0, end: 5, rate: 16, repeat: 0 },
  blockIn: { sheet: 'block', start: 0, end: 3, rate: 18, repeat: 0 },
  blockHold: { sheet: 'block', start: 4, end: 4, rate: 1, repeat: 0 },
  blockOut: { sheet: 'block', start: 5, end: 5, rate: 12, repeat: 0 },
});

export const SHEETS = ['idle', 'attack', 'block', 'jump'];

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
  const dir = input.left && !input.right ? -1 : input.right && !input.left ? 1 : 0;
  const { onGround, animDone } = env;
  let facing = prev.facing;

  // Blocking: only on the ground; the shield pose is held while the key is down.
  if (input.block && onGround && prev.mode !== 'attack') {
    const mode = prev.mode === 'blockIn' ? (animDone ? 'blockHold' : 'blockIn')
      : prev.mode === 'blockHold' ? 'blockHold' : 'blockIn';
    return { mode, facing, vx: 0, vy: null };
  }
  if (BLOCK_MODES.has(prev.mode)) return { mode: 'blockOut', facing, vx: 0, vy: null };
  if (prev.mode === 'blockOut' && !animDone) return { mode: 'blockOut', facing, vx: 0, vy: null };

  if (dir) facing = dir;

  // Attack: plays to the end; slow movement on the ground, normal in the air.
  if (prev.mode === 'attack' && !animDone) {
    const speed = onGround ? CONFIG.attackMoveSpeed : CONFIG.runSpeed;
    return { mode: 'attack', facing, vx: dir * speed, vy: null };
  }
  if (input.attack) {
    const speed = onGround ? CONFIG.attackMoveSpeed : CONFIG.runSpeed;
    return { mode: 'attack', facing, vx: dir * speed, vy: null };
  }

  const vx = dir * CONFIG.runSpeed;
  if (input.jump && onGround) return { mode: 'jump', facing, vx, vy: CONFIG.jumpVelocity };
  if (!onGround) return { mode: env.vy > 0 ? 'fall' : 'jump', facing, vx, vy: null };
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
