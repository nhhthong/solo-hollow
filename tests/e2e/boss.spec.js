import { test, expect } from '@playwright/test';
import { openGame, state, until } from './helpers.js';

const boss = page => page.evaluate(() => window.__boss.snapshot());
const startDummy = async page => {
  await page.click('#bossBtn');
  await page.click('[data-boss=dummy]');
  await until(page, s => s.boss && s.boss.id === 'dummy');
};
// Park the boss next to the knight and keep it idle, so a test can poke it.
const park = (page, dx = 130) => page.evaluate(dx => {
  const a = window.__boss.arena(), f = a.fight, sc = window.__ak.scene;
  f.boss.state = 'idle'; f.idleUntil = f.t + 1e9; f.run = null; f.boss.tele = null;
  f.boss.x = sc.player.body.center.x + dx; f.boss.facing = -1;
}, dx);

test.describe('boss fight (M0)', () => {
  let errors;
  test.beforeEach(async ({ page }) => { ({ errors } = await openGame(page, '?dev=1')); });
  test.afterEach(() => expect(errors).toEqual([]));

  test('the Boss menu starts a fight: camera locks, walls move to the view, HP bar shows', async ({ page }) => {
    await expect(page.locator('#panel')).toBeHidden();
    await startDummy(page);
    await expect(page.locator('#panel')).toBeHidden();
    const s = await state(page);
    expect(s.cameraX).toBe(180);
    expect(s.bounds).toEqual({ min: 180, max: 1620 });
    expect(s.hp).toBe(100);
    expect(s.boss).toMatchObject({ hp: 120, maxHp: 120, difficulty: 'hard' });
    await until(page, s => s.boss.state === 'skill' && s.boss.tele === 'normal');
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
    await page.keyboard.press('4'); // jump to phase 4: three transforms
    await until(page, s => s.boss.done.length === 3 && s.boss.phase === 4 && s.boss.state !== 'transform', null, 60000);
    await park(page);
    const hp0 = (await boss(page)).hp;
    await page.keyboard.press('j');
    await until(page, (s, h) => s.boss.hp < h, hp0);
    expect((await boss(page)).hp).toBe(hp0 - 10);
    await page.evaluate(() => window.__boss.arena().hurt(999));
    await expect(page.locator('#result')).toBeVisible({ timeout: 30000 });
    await expect(page.locator('#resTitle')).toHaveText('Chiến thắng');
    await page.click('#retry');
    await expect(page.locator('#result')).toBeHidden();
    expect(await boss(page)).toMatchObject({ hp: 120, state: 'intro', done: [] });
  });

  test('losing shows the defeat screen; leaving gives the camera back', async ({ page }) => {
    await startDummy(page);
    await page.evaluate(() => window.__ak.scene.hit({ dmg: 999, sourceX: 0 }));
    await expect(page.locator('#result')).toBeVisible({ timeout: 30000 });
    await expect(page.locator('#resTitle')).toHaveText('Bại trận');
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
