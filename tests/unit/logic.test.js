import { describe, it, expect } from 'vitest';
import { step, initialState, CONFIG, ANIMS, SHEETS, SHEET_FRAMES, LAYERS, ARENA_LAYERS, layersFor, PLATFORMS, requiredWidth, screenX, applyDamage, hpFraction, stickInput } from '../../src/logic.js';

const NONE = { left: false, right: false, jump: false, attack: false, block: false };
const GROUND = { onGround: true, vy: 0, animDone: false };
const AIR_UP = { onGround: false, vy: -300, animDone: false };
const AIR_DOWN = { onGround: false, vy: 300, animDone: false };
const s = (mode, facing = 1) => ({ mode, facing });
const inp = o => ({ ...NONE, ...o });

describe('initial state', () => {
  it('starts idle facing right', () => expect(initialState()).toEqual({ mode: 'idle', facing: 1 }));
});

describe('movement', () => {
  it('stays idle with no input', () => {
    expect(step(s('idle'), NONE, GROUND)).toEqual({ mode: 'idle', facing: 1, vx: 0, vy: null });
  });
  it('runs right', () => {
    const r = step(s('idle'), inp({ right: true }), GROUND);
    expect(r).toMatchObject({ mode: 'run', facing: 1, vx: CONFIG.runSpeed });
  });
  it('runs left and turns around', () => {
    const r = step(s('idle'), inp({ left: true }), GROUND);
    expect(r).toMatchObject({ mode: 'run', facing: -1, vx: -CONFIG.runSpeed });
  });
  it('left+right cancel out and keep facing', () => {
    const r = step(s('run', -1), inp({ left: true, right: true }), GROUND);
    expect(r).toMatchObject({ mode: 'idle', facing: -1, vx: 0 });
  });
  it('returns to idle when keys are released', () => {
    expect(step(s('run'), NONE, GROUND).mode).toBe('idle');
  });
});

describe('jumping', () => {
  it('jumps from the ground', () => {
    expect(step(s('idle'), inp({ jump: true }), GROUND)).toMatchObject({ mode: 'jump', vy: CONFIG.jumpVelocity });
  });
  it('cannot jump in the air', () => {
    expect(step(s('jump'), inp({ jump: true }), AIR_UP).vy).toBeNull();
  });
  it('is "jump" while rising and "fall" while falling', () => {
    expect(step(s('jump'), NONE, AIR_UP).mode).toBe('jump');
    expect(step(s('jump'), NONE, AIR_DOWN).mode).toBe('fall');
  });
  it('can steer in the air', () => {
    expect(step(s('fall'), inp({ left: true }), AIR_DOWN)).toMatchObject({ vx: -CONFIG.runSpeed, facing: -1 });
  });
  it('lands in the landing pose, then idle once it has played', () => {
    expect(step(s('fall'), NONE, GROUND).mode).toBe('land');
    expect(step(s('land'), NONE, { ...GROUND, animDone: false }).mode).toBe('land');
    expect(step(s('land'), NONE, { ...GROUND, animDone: true }).mode).toBe('idle');
  });
  it('a move cancels the landing pose', () => {
    expect(step(s('fall'), inp({ right: true }), GROUND)).toMatchObject({ mode: 'run', vx: CONFIG.runSpeed });
    expect(step(s('land'), inp({ left: true }), { ...GROUND, animDone: false }).mode).toBe('run');
    expect(step(s('land'), inp({ jump: true }), { ...GROUND, animDone: false }).mode).toBe('jump');
  });
});

describe('attack (J)', () => {
  it('starts an attack', () => {
    expect(step(s('idle'), inp({ attack: true }), GROUND).mode).toBe('attack');
  });
  it('keeps attacking until the animation ends', () => {
    expect(step(s('attack'), NONE, GROUND).mode).toBe('attack');
    expect(step(s('attack'), NONE, { ...GROUND, animDone: true }).mode).toBe('idle');
  });
  it('moves slowly on the ground while attacking', () => {
    expect(step(s('attack'), inp({ right: true }), GROUND).vx).toBe(CONFIG.attackMoveSpeed);
  });
  it('keeps full air speed when attacking in the air', () => {
    expect(step(s('fall'), inp({ attack: true, right: true }), AIR_DOWN)).toMatchObject({ mode: 'attack', vx: CONFIG.runSpeed });
  });
  it('does not jump mid-attack', () => {
    expect(step(s('attack'), inp({ jump: true }), GROUND).vy).toBeNull();
  });
  it('can chain a new attack after the last one ends', () => {
    expect(step(s('attack'), inp({ attack: true }), { ...GROUND, animDone: true }).mode).toBe('attack');
  });
});

describe('block (hold K)', () => {
  it('raises the shield and stops', () => {
    expect(step(s('run'), inp({ block: true, right: true }), GROUND)).toEqual({ mode: 'blockIn', facing: 1, vx: 0, vy: null });
  });
  it('holds the shield pose once raised', () => {
    expect(step(s('blockIn'), inp({ block: true }), { ...GROUND, animDone: true }).mode).toBe('blockHold');
  });
  it('stays still while K is held, even with arrows pressed', () => {
    let st = s('blockHold');
    for (let i = 0; i < 100; i++) {
      const r = step(st, inp({ block: true, left: i % 2 === 0, right: i % 3 === 0, jump: true }), { ...GROUND, animDone: true });
      expect(r).toMatchObject({ mode: 'blockHold', vx: 0, vy: null, facing: 1 });
      st = r;
    }
  });
  it('lowers the shield on release and then goes idle', () => {
    expect(step(s('blockHold'), NONE, GROUND).mode).toBe('blockOut');
    expect(step(s('blockOut'), NONE, GROUND).mode).toBe('blockOut');
    expect(step(s('blockOut'), NONE, { ...GROUND, animDone: true }).mode).toBe('idle');
  });
  it('cannot block in the air', () => {
    expect(step(s('fall'), inp({ block: true }), AIR_DOWN).mode).toBe('fall');
  });
  it('does not cancel an attack', () => {
    expect(step(s('attack'), inp({ block: true }), GROUND).mode).toBe('attack');
  });
});

describe('animation config', () => {
  it('has an animation for every mode step() can return', () => {
    for (const m of ['idle', 'run', 'jump', 'fall', 'land', 'attack', 'blockIn', 'blockHold', 'blockOut', 'hurt', 'stunned', 'grabbed', 'dead']) expect(ANIMS[m]).toBeDefined();
  });
  it('uses only known sheets and valid frame ranges', () => {
    for (const a of Object.values(ANIMS)) {
      expect(SHEETS).toContain(a.sheet);
      expect(a.start).toBeGreaterThanOrEqual(0);
      expect(a.end).toBeLessThan(SHEET_FRAMES[a.sheet]);
      expect(a.start).toBeLessThanOrEqual(a.end);
    }
  });
  it('run, hurt, death and the rest use their own sheets, not borrowed idle/jump frames', () => {
    for (const [m, sheet] of [['run', 'run'], ['land', 'land'], ['hurt', 'hurt'], ['stunned', 'stunned'], ['grabbed', 'grabbed'], ['dead', 'death']]) expect(ANIMS[m].sheet).toBe(sheet);
    expect(ANIMS.dead.repeat).toBe(0); // plays once and stays down
  });
  it('blockHold is a single static frame', () => {
    expect(ANIMS.blockHold.start).toBe(ANIMS.blockHold.end);
    expect(ANIMS.blockHold.repeat).toBe(0);
  });
  it('physics body ends at the feet baseline', () => {
    expect(CONFIG.body.offsetY + CONFIG.body.height).toBe(CONFIG.frame.baseline);
    expect(CONFIG.body.offsetX * 2 + CONFIG.body.width).toBe(CONFIG.frame.width);
  });
});

describe('parallax layers', () => {
  const byKey = Object.fromEntries(LAYERS.map(l => [l.key, l]));
  it('has background, midground, floor and fixed frame, back to front', () => {
    expect(LAYERS.map(l => l.key)).toEqual(['back', 'mid', 'floor', 'frame']);
    const depths = LAYERS.map(l => l.depth);
    expect([...depths].sort((a, b) => a - b)).toEqual(depths);
  });
  it('far layers move slower than near layers', () => {
    expect(byKey.back.factor).toBeLessThan(byKey.mid.factor);
    expect(byKey.mid.factor).toBeLessThan(byKey.floor.factor);
  });
  it('depth of field: farther layers are blurred more, the play plane is sharp', () => {
    expect(byKey.back.blur).toBeGreaterThan(byKey.mid.blur);
    expect(byKey.mid.blur).toBeGreaterThan(0);
    expect(byKey.floor.blur).toBe(0);
    expect(byKey.frame.blur).toBe(0);
  });
  it('floor moves with the world and the frame is fixed to the camera', () => {
    expect(byKey.floor.factor).toBe(1);
    expect(byKey.frame.factor).toBe(0);
  });
  it.each(LAYERS.map(l => [l.key, l]))('%s covers the whole view at every camera position', (_, l) => {
    expect(l.width * l.copies).toBeGreaterThanOrEqual(requiredWidth(l.factor));
  });
  it.each(LAYERS.map(l => [l.key, l]))('%s covers the full view height', (_, l) => {
    expect(l.y).toBeLessThanOrEqual(0);
    expect(l.y + l.height).toBeGreaterThanOrEqual(CONFIG.height);
  });
  it('a boss arena (horsefly marsh) swaps the art of all four layers and keeps their scroll factors and depths', () => {
    const room = layersFor(null), marsh = layersFor('horsefly');
    expect(room.map(l => l.tex)).toEqual(['back', 'mid', 'floor', 'frame']);
    expect(layersFor('beetle')).toEqual(room); // no arena art: the room's layers
    expect(marsh.map(l => l.tex)).toEqual(['marsh_back', 'marsh_mid', 'marsh_floor', 'marsh_frame']);
    for (const [i, l] of marsh.entries()) {
      expect(l.key).toBe(room[i].key);
      expect(l.factor).toBe(room[i].factor);
      expect(l.depth).toBe(room[i].depth);
      expect(l.width).toBeGreaterThanOrEqual(requiredWidth(l.factor));
      expect(l.y).toBeLessThanOrEqual(0);
      expect(l.y + l.height).toBeGreaterThanOrEqual(CONFIG.height);
    }
    expect(Object.keys(ARENA_LAYERS.horsefly)).toEqual(['back', 'mid', 'floor', 'frame']);
  });
  it('requiredWidth is the view width for a fixed layer and the world width for factor 1', () => {
    expect(requiredWidth(0)).toBe(CONFIG.width);
    expect(requiredWidth(1)).toBe(CONFIG.worldWidth);
  });
  it('screenX shifts a layer by scroll × factor', () => {
    expect(screenX(100, 1000, 0)).toBe(100);
    expect(screenX(100, 1000, 0.5)).toBe(-400);
    expect(screenX(100, 1000, 1)).toBe(-900);
  });
  it('world is wider than the view so the parallax can be seen', () => {
    expect(CONFIG.worldWidth).toBeGreaterThan(CONFIG.width);
  });
});

describe('arena layout', () => {
  it('has no floating ledges', () => {
    expect(PLATFORMS).toEqual([]);
  });
  it('is a compact arena: wider than one screen but at most 1.3 screens', () => {
    expect(CONFIG.worldWidth).toBeGreaterThan(CONFIG.width);
    expect(CONFIG.worldWidth).toBeLessThanOrEqual(CONFIG.width * 1.3);
  });
  it('lets the knight walk up to the visible screen edge at both world ends', () => {
    // the camera scrolls 0 .. worldWidth - width, so the screen edges at the ends are 0 and worldWidth
    expect(CONFIG.playMinX).toBe(0);
    expect(CONFIG.playMaxX).toBe(CONFIG.worldWidth);
  });
  it('the knight is big enough to read (at least 1/6 of the view height)', () => {
    expect(176 * CONFIG.scale).toBeGreaterThanOrEqual(CONFIG.height / 6);
  });
  it('every layer is drawn once (no mirrored repeats)', () => {
    for (const l of LAYERS) expect(l.copies).toBe(1);
  });
});

describe('health', () => {
  it('a hit removes HP', () => {
    expect(applyDamage(100, 30, 'idle')).toBe(70);
  });
  it('a raised shield (blockHold) lets only part of the hit through', () => {
    expect(applyDamage(100, 30, 'blockHold')).toBe(100 - 30 * CONFIG.blockDamageFactor);
  });
  it('the shield only counts once it is fully raised', () => {
    expect(applyDamage(100, 30, 'blockIn')).toBe(70);
  });
  it('HP never drops below 0 or rises above max', () => {
    expect(applyDamage(10, 50, 'idle')).toBe(0);
    expect(applyDamage(100, -20, 'idle')).toBe(100);
  });
  it('hpFraction is clamped to 0..1', () => {
    expect(hpFraction(CONFIG.maxHp)).toBe(1);
    expect(hpFraction(CONFIG.maxHp / 4)).toBe(0.25);
    expect(hpFraction(-5)).toBe(0);
    expect(hpFraction(999)).toBe(1);
  });
});

describe('virtual joystick', () => {
  const R = 50;
  it('centre and dead zone give no direction', () => {
    expect(stickInput(0, 0, R)).toMatchObject({ left: false, right: false, up: false, kx: 0, ky: 0 });
    expect(stickInput(10, -10, R)).toMatchObject({ left: false, right: false, up: false });
  });
  it('pushing sideways moves left or right', () => {
    expect(stickInput(40, 0, R)).toMatchObject({ right: true, left: false });
    expect(stickInput(-40, 5, R)).toMatchObject({ left: true, right: false });
  });
  it('pushing up jumps, also on a diagonal', () => {
    expect(stickInput(0, -45, R).up).toBe(true);
    expect(stickInput(30, -40, R)).toMatchObject({ up: true, right: true });
    expect(stickInput(0, 45, R).up).toBe(false);
  });
  it('the knob is clamped to the stick radius', () => {
    const s = stickInput(300, 400, R);
    expect(Math.hypot(s.kx, s.ky)).toBeCloseTo(R);
    expect(s.kx / s.ky).toBeCloseTo(0.75);
  });
});
