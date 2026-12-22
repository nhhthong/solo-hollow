import { test, expect } from '@playwright/test';
import { openGame, state, until } from './helpers.js';

const boss = page => page.evaluate(() => window.__boss.snapshot());
const startDummy = async page => {
  await page.click('#bossBtn');
  await page.click('[data-boss=dummy]');
  await until(page, s => s.boss && s.boss.id === 'dummy');
};
// Park the boss next to the knight and keep it idle, so a test can poke it (what it had in the air goes too).
const park = (page, dx = 130) => page.evaluate(dx => {
  const a = window.__boss.arena(), f = a.fight, k = window.__ak.scene.knight;
  f.boss.state = 'idle'; f.idleUntil = f.t + 1e9; f.run = null; f.boss.tele = null; f.ents = [];
  f.boss.x = k.body.center.x + dx; f.boss.facing = -1;
}, dx);

test.describe('boss fight (M0)', () => {
  let errors;
  test.beforeEach(async ({ page }) => { ({ errors } = await openGame(page, '?dev=1')); });
  test.afterEach(() => expect(errors).toEqual([]));

  test('the Boss menu starts a fight: the whole room is the arena, HP bar shows', async ({ page }) => {
    await expect(page.locator('#panel')).toBeHidden();
    await startDummy(page);
    await expect(page.locator('#panel')).toBeHidden();
    const s = await state(page);
    expect(s.bounds).toEqual({ min: 0, max: 1800 }); // user bug: a boss used to shrink the room to 180–1620
    expect(s.hp).toBe(100);
    expect(s.boss).toMatchObject({ hp: 120, maxHp: 120, difficulty: 'hard' });
    await until(page, s => s.boss.state === 'skill' && s.boss.tele === 'normal');
  });

  test('the menu pauses the game and closes without starting a fight', async ({ page }) => {
    const paused = () => page.evaluate(() => window.__ak.scene.scene.isPaused());
    await page.click('#bossBtn');
    await expect(page.locator('#panel')).toBeVisible();
    await expect.poll(paused).toBe(true);
    await page.click('#closePanel');
    await expect(page.locator('#panel')).toBeHidden();
    await expect.poll(paused).toBe(false);
    expect((await state(page)).boss).toBeFalsy();
  });

  test("a boss's art loads when its first fight starts, not with the page", async ({ page }) => {
    const has = () => page.evaluate(() => ['boss.beetle.idle', 'boss.horsefly.fly', 'marsh_back'].map(k => window.__ak.game.textures.exists(k)));
    expect(await has()).toEqual([false, false, false]);
    await page.click('#bossBtn');
    await page.click('[data-boss=horsefly]');
    await until(page, s => s.boss && s.boss.id === 'horsefly');
    expect(await has()).toEqual([false, true, true]);
    await expect(page.locator('#loading')).toBeHidden();
    // Changing to a boss that still has to load ends the old fight first; the last pick wins.
    const during = await page.evaluate(() => { window.__boss.start('beetle'); const old = window.__ak.state().boss; window.__boss.start('dummy'); return old; });
    expect(during).toBeFalsy();
    await until(page, s => s.boss && s.boss.id === 'dummy');
  });

  test('in a fight the knight still reaches both room edges; a boss out of view gets an edge arrow', async ({ page }) => {
    await startDummy(page);
    await park(page, 2000); // boss idle, out of the way
    await page.evaluate(() => { window.__boss.arena().fight.boss.x = 1700; });
    await page.keyboard.down('ArrowLeft');
    await until(page, s => s.bodyLeft <= 0.5 && s.cameraX < 0.5, null, 30000);
    await page.keyboard.up('ArrowLeft');
    await until(page, s => s.boss.offscreen === 1);   // boss at 1700, view 0–1440: arrow on the right
    await page.keyboard.down('ArrowRight');
    await until(page, s => s.bodyRight >= 1799.5 && s.cameraX > 359, null, 30000);
    await page.keyboard.up('ArrowRight');
    const s = await state(page);
    expect(s.cameraX + 1440 - s.bodyRight).toBeLessThanOrEqual(1); // touches the right screen edge
    expect(s.boss.offscreen).toBe(0);
  });

  test('the dummy telegraphs, rushes and knocks the knight back', async ({ page }) => {
    await startDummy(page);
    await page.evaluate(() => { const f = window.__boss.arena().fight; f.boss.x = 900; });
    await until(page, s => s.hp < 100, null, 60000);
    expect((await state(page)).hp).toBe(90);
  });

  test('beating it shows the win screen and retry starts a fresh fight', async ({ page }) => {
    await startDummy(page);
    await page.keyboard.press('g'); // god
    await page.keyboard.press(']'); // 2× game speed: three 1.2 s transforms are slow at headless fps
    await page.keyboard.press('4'); // jump to phase 4: three transforms
    await until(page, s => s.boss.done.length === 3 && s.boss.phase === 4 && s.boss.state !== 'transform', null, 60000);
    await page.keyboard.press('[');
    const hp0 = (await boss(page)).hp;
    for (let i = 0; i < 5 && (await boss(page)).hp === hp0; i++) { // a slow headless frame can eat one press
      await park(page);
      await page.keyboard.press('j');
      await until(page, (s, h) => s.boss.hp < h || (s.mode !== 'attack' && s.swingId > 0), hp0).catch(() => {});
      await page.waitForTimeout(300);
    }
    expect((await boss(page)).hp).toBe(hp0 - 10);
    await page.evaluate(() => window.__boss.arena().hurt(999));
    await expect(page.locator('#result')).toBeVisible({ timeout: 30000 });
    await expect(page.locator('#resTitle')).toHaveText('Victory');
    await page.click('#retry');
    await expect(page.locator('#result')).toBeHidden();
    expect(await boss(page)).toMatchObject({ hp: 120, state: 'intro', done: [] });
  });

  test('three chained J: the 3rd is the flurry, 5 fanned stabs that each land (D-44)', async ({ page }) => {
    await page.keyboard.press('y'); // the beetle: 700 HP, no phase change in 70 damage (the dummy transforms at 90)
    await page.keyboard.press('g');
    await until(page, s => s.boss && s.boss.id === 'beetle' && s.boss.state === 'idle', null, 30000);
    await page.evaluate(() => {
      window.__ak.scene.knight.god = true; window.__modes = new Set();
      const sc = window.__ak.scene; sc.events.on('postupdate', () => window.__modes.add(sc.knight.state.mode));
    });
    await park(page);
    const hp0 = (await boss(page)).hp, id0 = (await state(page)).swingId;
    for (let i = 1; i <= 3; i++) { // presses during a swing are kept and fire when it ends, so they chain
      await page.keyboard.press('j');
      await until(page, (s, n) => s.swingId >= n, id0 + i);
    }
    await until(page, s => s.mode !== 'flurry' && s.mode !== 'attack' && window.__modes.has('flurry'));
    expect((await boss(page)).hp).toBe(hp0 - 70); // 2 swings + 5 stabs, 10 each
  });

  test('losing shows the defeat screen; leaving gives the camera back', async ({ page }) => {
    await startDummy(page);
    await page.evaluate(() => window.__ak.scene.knight.hit({ dmg: 999, sourceX: 0 }));
    await expect(page.locator('#result')).toBeVisible({ timeout: 30000 });
    await expect(page.locator('#resTitle')).toHaveText('Defeat');
    await page.click('#leave');
    const s = await state(page);
    expect(s.boss).toBeNull();
    expect(s.bounds).toEqual({ min: 0, max: 1800 });
    expect(s.hp).toBe(100);
    expect(s.mode).not.toBe('dead');
  });

  test('dev keys: spawn, force a skill, hitboxes, timescale', async ({ page }) => {
    await page.keyboard.press('t');
    await until(page, s => s.boss && s.boss.id === 'dummy');
    await page.keyboard.press('Shift+Digit1');
    await until(page, s => s.boss.skill === 'rush');
    await page.keyboard.press('h');
    await page.keyboard.press(']');
    expect(await boss(page)).toMatchObject({ debug: true, timescale: 2 });
    await page.keyboard.press('[');
    await page.keyboard.press('[');
    expect((await boss(page)).timescale).toBe(0.5);
  });
});

test('dev keys do nothing without ?dev=1', async ({ page }) => {
  const { errors } = await openGame(page);
  await page.keyboard.press('t');
  await page.waitForTimeout(500);
  expect((await state(page)).boss).toBeNull();
  expect(errors).toEqual([]);
});

test.describe('boss 01 beetle', () => {
  let errors;
  test.beforeEach(async ({ page }) => { ({ errors } = await openGame(page, '?dev=1')); });
  test.afterEach(() => expect(errors).toEqual([]));

  test('is in the Boss menu and opens with the stomp', async ({ page }) => {
    await page.click('#bossBtn');
    await expect(page.locator('[data-boss=beetle]')).toHaveText('Beetle Warlord');
    await page.click('[data-boss=beetle]');
    await until(page, s => s.boss && s.boss.id === 'beetle' && s.boss.maxHp === 700);
    await until(page, s => s.boss.skill === 'stomp', null, 30000);
  });

  test('is drawn with its sprite sheets; the animation follows the skill (D-38)', async ({ page }) => {
    await page.keyboard.press('y');
    await page.keyboard.press('g');
    await until(page, s => s.boss && s.boss.id === 'beetle' && s.boss.state === 'idle', null, 30000);
    const art = () => page.evaluate(() => { const sp = window.__boss.arena().art.sprite; return { vis: sp.visible, tex: sp.texture.key, anim: sp.anims.currentAnim?.key, w: sp.width }; });
    expect(await art()).toMatchObject({ vis: true, w: 460 });
    expect((await art()).anim).toMatch(/^boss\.beetle\.(idle|walk)$/);
    await page.keyboard.press('Shift+Digit1'); // horn charge: wind-up, run, horn stuck in the wall, then toppled (D-44)
    const anim = key => page.waitForFunction(k => window.__boss.arena().art.sprite.anims.currentAnim?.key === k, key, { timeout: 30000, polling: 30 });
    await anim('boss.beetle.charge_run');
    await anim('boss.beetle.wall_stuck');
    await anim('boss.beetle.land_exposed');
    expect((await boss(page)).flags.stunned).toBe(true);
  });

  test('its FX are sprites: shockwave at its feet, travelling waves, falling bark that bursts (D-40)', async ({ page }) => {
    await page.keyboard.press('y');
    await page.keyboard.press('g');
    await until(page, s => s.boss && s.boss.id === 'beetle' && s.boss.state === 'idle', null, 30000);
    await page.evaluate(() => { window.__ak.scene.knight.god = true; window.__boss.arena().setTimescale(0.5); });
    const fx = (pred, arg) => page.waitForFunction(pred, arg, { timeout: 30000, polling: 30 });
    await page.keyboard.press('Shift+Digit3'); // stomp
    await fx(() => [...window.__boss.arena().art.oneShots].some(sp => sp.texture.key === 'boss.beetle.fx_shockwave'));
    await fx(() => { const a = window.__boss.arena(); return a.fight.ents.some(e => e.kind === 'wave')
      && [...a.art.fxSprites.values()].filter(sp => sp.texture.key === 'boss.beetle.fx_wave' && sp.visible).length >= 1; });
    await until(page, s => s.boss.state === 'idle', null, 30000);
    await page.keyboard.press('Shift+Digit1'); // horn charge into the wall: bark falls
    await fx(() => { const a = window.__boss.arena(); return a.fight.ents.some(e => e.tag === 'bark' && e.armed)
      && [...a.art.fxSprites.values()].some(sp => sp.texture.key === 'boss.beetle.fx_bark'); });
    await fx(() => [...window.__boss.arena().art.oneShots].some(sp => sp.texture.key === 'boss.beetle.fx_bark'));
    // the greybox no longer draws them: no sprite is left behind once the ents are gone
    await until(page, s => s.boss.state === 'idle' && !s.boss.ents.some(e => e.tag === 'bark' || e.kind === 'wave'), null, 30000);
    expect(await page.evaluate(() => window.__boss.arena().art.fxSprites.size)).toBe(0);
  });

  test('every skill can be forced and runs (S1–S7)', async ({ page }) => {
    await page.keyboard.press('y');
    await page.keyboard.press('g');
    await until(page, s => s.boss && s.boss.id === 'beetle');
    const expectSkill = async (n, id) => {
      await page.keyboard.press(`Shift+Digit${n}`);
      await until(page, (s, id) => s.boss.skill === id, id);
    };
    for (const [n, id] of [[1, 'hornCharge'], [2, 'hornScoop'], [3, 'stomp'], [4, 'elytraDive'], [5, 'stridulate']]) await expectSkill(n, id);
    await until(page, s => s.boss.ents.some(e => e.kind === 'cone' || e.kind === 'rock'));
    await page.keyboard.press(']');
    await page.keyboard.press('4'); // phase 4: S6 and S7 join
    await until(page, s => s.boss.done.length === 3 && s.boss.state !== 'transform', null, 60000);
    await page.keyboard.press('[');
    await expectSkill(6, 'pincerGrab');
    await expectSkill(7, 'grubBurst');
    await until(page, s => s.boss.ents.some(e => e.kind === 'erupt'), null, 30000);
  });
});

test.describe('boss 02 horsefly', () => {
  let errors;
  test.beforeEach(async ({ page }) => { ({ errors } = await openGame(page, '?dev=1')); });
  test.afterEach(() => expect(errors).toEqual([]));

  test('is in the Boss menu, hovers and opens with the hammer slam', async ({ page }) => {
    await page.click('#bossBtn');
    await expect(page.locator('[data-boss=horsefly]')).toHaveText('Horsefly Butcher');
    await page.click('[data-boss=horsefly]');
    await until(page, s => s.boss && s.boss.id === 'horsefly' && s.boss.maxHp === 600 && s.boss.y === 330);
    await until(page, s => s.boss.skill === 'hammerSlam', null, 30000);
    await until(page, s => s.boss.ents.some(e => e.tag === 'column'));
  });

  test('every skill can be forced and runs (S1–S7), mud floods at 25%', async ({ page }) => {
    await page.keyboard.press('u');
    await page.keyboard.press('g');
    await until(page, s => s.boss && s.boss.id === 'horsefly');
    const expectSkill = async (n, id) => {
      await page.keyboard.press(`Shift+Digit${n}`);
      await until(page, (s, id) => s.boss.skill === id, id);
    };
    for (const [n, id] of [[1, 'hammerSlam'], [2, 'hammerSpin'], [3, 'hammerThrow'], [4, 'bloodLance'], [5, 'zigzagDash']]) await expectSkill(n, id);
    await page.keyboard.press(']');
    await page.keyboard.press('4'); // phase 4: S6 joins, S7 is forced once
    await until(page, s => s.boss.done.length === 3, null, 60000);
    await until(page, s => s.boss.ents.some(e => e.kind === 'mud'), null, 60000);
    await page.keyboard.press('[');
    await expectSkill(6, 'eggCeiling');
    await until(page, s => s.boss.ents.some(e => e.kind === 'egg'), null, 30000);
  });

  test('hovering, flying and unarmed sheets draw the boss at one size (I-9)', async ({ page }) => {
    await page.keyboard.press('u'); // its art loads with the fight
    await until(page, s => s.boss && s.boss.id === 'horsefly');
    // Largest pale skull over each sheet's frames (frames where the scarf hides part of it don't count).
    const head = await page.evaluate(() => Object.fromEntries(['idle_hover', 'fly', 'unarmed_hover'].map(n => {
      const tex = window.__ak.scene.textures.get(`boss.horsefly.${n}`), img = tex.getSourceImage();
      const c = document.createElement('canvas'); c.width = img.width; c.height = img.height;
      const ctx = c.getContext('2d'); ctx.drawImage(img, 0, 0);
      const d = ctx.getImageData(0, 0, c.width, c.height).data;
      let best = 0;
      for (const name of tex.getFrameNames()) {
        const f = tex.get(name); let px = 0;
        for (let y = f.cutY; y < f.cutY + f.cutHeight; y++) for (let x = f.cutX; x < f.cutX + f.cutWidth; x++) {
          const o = (y * c.width + x) * 4;
          if (d[o + 3] > 200 && d[o] > 200 && d[o + 1] > 185 && d[o + 2] > 185) px++;
        }
        best = Math.max(best, px);
      }
      return [n, best];
    })));
    for (const n of ['fly', 'unarmed_hover']) {
      expect(Math.sqrt(head[n] / head.idle_hover), n).toBeGreaterThan(0.92);
      expect(Math.sqrt(head[n] / head.idle_hover), n).toBeLessThan(1.08);
    }
  });

  test('its body hits (dash, spin, slam) draw no box over the sprite (I-8)', async ({ page }) => {
    await page.keyboard.press('u');
    await page.keyboard.press('g');
    await until(page, s => s.boss && s.boss.id === 'horsefly' && s.boss.state === 'idle', null, 30000);
    await page.evaluate(() => { window.__ak.scene.knight.god = true; });
    await page.keyboard.press('Shift+Digit5'); // zigzag dash: a 'body' hitbox rides on the boss
    const drawn = await page.waitForFunction(() => {
      const a = window.__boss.arena();
      return a.fight.ents.some(e => e.attached && e.kind === 'body') && { cmds: a.ge.commandBuffer.length };
    }, null, { timeout: 30000, polling: 30 });
    expect(await drawn.jsonValue()).toEqual({ cmds: 0 });
  });

  test('has its own sprites, FX and marsh arena; leaving gives the old room back (D-42)', async ({ page }) => {
    const floor = () => page.evaluate(() => { const s = window.__ak.state(); return [s.arena, s.layers.floor[0].tex, s.layers.back[0].tex]; });
    expect(await floor()).toEqual([null, 'floor', 'back']);
    await page.keyboard.press('u');
    await page.keyboard.press('g');
    await until(page, s => s.boss && s.boss.id === 'horsefly' && s.boss.state === 'idle', null, 30000);
    expect(await floor()).toEqual(['horsefly', 'marsh_floor', 'marsh_back']);
    const art = () => page.evaluate(() => { const sp = window.__boss.arena().art.sprite; return { vis: sp.visible, anim: sp.anims.currentAnim?.key }; });
    expect(await art()).toMatchObject({ vis: true, anim: expect.stringMatching(/^boss\.horsefly\.(idle_hover|fly)$/) });
    await page.evaluate(() => { window.__ak.scene.knight.god = true; window.__boss.arena().setTimescale(0.5); });
    const fx = pred => page.waitForFunction(pred, null, { timeout: 30000, polling: 30 });
    await page.keyboard.press('Shift+Digit1'); // hammer slam: wind-up, shockwave at the hammer
    await fx(() => window.__boss.arena().art.sprite.anims.currentAnim?.key === 'boss.horsefly.slam_windup');
    await fx(() => [...window.__boss.arena().art.oneShots].some(sp => sp.texture.key === 'boss.horsefly.fx_shockwave'));
    await until(page, s => s.boss.state === 'idle', null, 30000);
    await page.keyboard.press('Shift+Digit3'); // hammer throw: the spinning hammer is a sprite
    await fx(() => [...window.__boss.arena().art.fxSprites.values()].some(sp => sp.texture.key === 'boss.horsefly.fx_hammer' && sp.visible));
    await page.evaluate(() => window.__boss.stop());
    expect(await floor()).toEqual([null, 'floor', 'back']);
  });
});

test.describe('boss 03 frog', () => {
  let errors;
  test.beforeEach(async ({ page }) => { ({ errors } = await openGame(page, '?dev=1')); });
  test.afterEach(() => expect(errors).toEqual([]));

  test('is in the Boss menu and opens with the still stance', async ({ page }) => {
    await page.click('#bossBtn');
    await expect(page.locator('[data-boss=frog]')).toHaveText('Frog Ronin');
    await page.click('[data-boss=frog]');
    await until(page, s => s.boss && s.boss.id === 'frog' && s.boss.maxHp === 650);
    await until(page, s => s.boss.skill === 'stillStance' && s.boss.tele === 'counter', null, 30000);
  });

  test('every skill can be forced and runs (S1–S7), the rain starts', async ({ page }) => {
    await page.keyboard.press('i');
    await page.keyboard.press('g');
    await until(page, s => s.boss && s.boss.id === 'frog');
    const expectSkill = async (n, id) => {
      await page.keyboard.press(`Shift+Digit${n}`);
      await until(page, (s, id) => s.boss.skill === id, id, 30000);
    };
    for (const [n, id] of [[1, 'iaidoFlash'], [2, 'tongueLash'], [3, 'leapPlunge'], [4, 'stillStance'], [5, 'tripleCombo']]) await expectSkill(n, id);
    await page.keyboard.press(']');
    await page.keyboard.press('4'); // phase 4: S6 and S7 join
    await until(page, s => s.boss.done.length === 3, null, 60000);
    await expectSkill(6, 'croakWave');
    await until(page, s => s.boss.flags.rain || s.boss.state === 'stagger', null, 30000);
    await expectSkill(7, 'poisonRain');
    await until(page, s => s.boss.ents.some(e => e.kind === 'glob' || e.kind === 'puddle'), null, 30000);
    await page.keyboard.press('[');
  });

  test('has its own sprites, FX and shrine arena; the tongue reaches out from its mouth (D-55)', async ({ page }) => {
    await page.keyboard.press('i');
    await page.keyboard.press('g');
    await until(page, s => s.boss && s.boss.id === 'frog' && s.boss.state === 'idle', null, 30000);
    expect(await page.evaluate(() => { const b = window.__ak.scene.backdrop; return [b.arena, b.layers.floor[0].texture.key, b.lanterns.some(l => l.visible)]; }))
      .toEqual(['frog', 'shrine_floor', false]);
    expect(await page.evaluate(() => { const a = window.__boss.arena().art; return [a.sprite.visible, a.sprite.texture.key.split('.')[1]]; })).toEqual([true, 'frog']);
    await page.keyboard.press('Shift+Digit2');
    await page.waitForFunction(() => [...window.__boss.arena().art.fxSprites.values()].some(sp => sp.texture.key === 'boss.frog.fx_tongue' && sp.reel?.displayWidth > 60), null, { timeout: 30000 });
  });
});

test.describe('boss 04 wasp', () => {
  let errors;
  test.beforeEach(async ({ page }) => { ({ errors } = await openGame(page, '?dev=1')); });
  test.afterEach(() => expect(errors).toEqual([]));

  test('is hidden from the Boss menu until it has art (D-58); its dev key starts it, it hovers and opens with the needle fan', async ({ page }) => {
    await page.click('#bossBtn');
    await expect(page.locator('[data-boss=frog]')).toBeVisible();
    await expect(page.locator('[data-boss=wasp]')).toHaveCount(0);
    await page.click('#closePanel');
    await page.keyboard.press('o');
    await until(page, s => s.boss && s.boss.id === 'wasp' && s.boss.maxHp === 550);
    await until(page, s => s.boss.ents.some(e => e.kind === 'needle'), null, 30000);
  });

  test('every skill can be forced and runs (S1–S7); clones split, nests grow at 25%', async ({ page }) => {
    await page.keyboard.press('o');
    await page.keyboard.press('g');
    await until(page, s => s.boss && s.boss.id === 'wasp');
    const expectSkill = async (n, id) => {
      await page.keyboard.press(`Shift+Digit${n}`);
      await until(page, (s, id) => s.boss.skill === id, id, 30000);
    };
    for (const [n, id] of [[1, 'stingerFan'], [2, 'diveSting'], [3, 'smokeVanish'], [5, 'venomMist']]) await expectSkill(n, id);
    await expectSkill(4, 'cloneDive');
    await until(page, s => s.boss.ents.filter(e => e.kind === 'clone').length === 2, null, 30000);
    await page.keyboard.press(']');
    await page.keyboard.press('4'); // phase 4: S6 and S7 join, nests grow
    await until(page, s => s.boss.done.length === 3, null, 60000);
    await until(page, s => s.boss.ents.filter(e => e.kind === 'nest').length === 2, null, 30000);
    await expectSkill(6, 'alarmMark');
    await expectSkill(7, 'parasiteSting');
    await page.keyboard.press('[');
  });
});

test.describe('boss 05 firefly', () => {
  let errors;
  test.beforeEach(async ({ page }) => { ({ errors } = await openGame(page, '?dev=1')); });
  test.afterEach(() => expect(errors).toEqual([]));

  test('is in the Boss menu, dims the arena and opens with the cold beams', async ({ page }) => {
    await page.click('#bossBtn');
    await expect(page.locator('[data-boss=firefly]')).toHaveText('Firefly Matriarch');
    await page.click('#reduceFlashes');
    expect(await page.evaluate(() => [window.__boss.arena().reduceFlashes, localStorage.getItem('ak.reduceFlashes')]))
      .toEqual([true, '1']);
    await page.click('[data-boss=firefly]');
    await until(page, s => s.boss && s.boss.id === 'firefly' && s.boss.maxHp === 600);
    await until(page, s => s.boss.light && s.boss.light.ambient < 1);
    await until(page, s => s.boss.ents.some(e => e.kind === 'beam'), null, 30000);
  });

  test('every skill can be forced and runs (S1–S7); the lights go out', async ({ page }) => {
    await page.keyboard.press('p');
    await page.keyboard.press('g');
    await until(page, s => s.boss && s.boss.id === 'firefly');
    const expectSkill = async (n, id) => {
      await page.keyboard.press(`Shift+Digit${n}`);
      await until(page, (s, id) => s.boss.skill === id, id, 30000);
    };
    for (const [n, id] of [[1, 'coldBeams'], [2, 'syncSwarm'], [3, 'lanternDash'], [4, 'lureLights'], [5, 'glowworms']]) await expectSkill(n, id);
    await until(page, s => s.boss.ents.some(e => e.kind === 'larva'), null, 30000);
    await page.keyboard.press(']');
    await page.keyboard.press('4');
    await until(page, s => s.boss.done.length === 3, null, 60000);
    await page.keyboard.press('Shift+Digit6'); // S6 is one instant step: watch the lights, not the skill
    await until(page, s => s.boss.light.dark, null, 30000);
    await expectSkill(7, 'toxicBlood');
    await page.keyboard.press('[');
  });

  test('has its own sprites and abyss arena; the lamp and the eyes in the dark follow the sprite (D-56)', async ({ page }) => {
    await page.keyboard.press('p');
    await page.keyboard.press('g');
    await until(page, s => s.boss && s.boss.id === 'firefly' && s.boss.light); // drawn once; her first idle comes only after ~4 s of game time
    await page.waitForFunction(() => window.__boss.arena().art.mark);
    expect(await page.evaluate(() => { const b = window.__ak.scene.backdrop; return [b.arena, b.layers.floor[0].texture.key]; })).toEqual(['firefly', 'abyss_floor']);
    expect(await page.evaluate(() => {
      const { art, overlay } = window.__boss.arena(), sp = art.sprite, { lamp } = art.mark;
      overlay.draw(window.__boss.arena().fight, window.__boss.arena().snapshot()); // same frame as the mark read above
      return [sp.visible, overlay.lamp.visible, overlay.lamp.texture.key, overlay.lamp.frame.name === lamp[2], Math.abs(Math.abs(overlay.lamp.x - sp.x) - Math.abs(lamp[0])) < 1];
    })).toEqual([true, true, 'boss.firefly.fx_lamp', true, true]);
    await page.keyboard.press('Shift+Digit2');
    await page.waitForFunction(() => [...window.__boss.arena().art.fxSprites.values()].some(sp => sp.texture.key === 'boss.firefly.fx_mote'), null, { timeout: 30000 });
  });
});
