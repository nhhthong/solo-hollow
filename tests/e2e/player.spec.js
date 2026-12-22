// What a player meets around the fights: title, tutorial, perfect block, slash lights, trophies, records, language.
import { test, expect } from '@playwright/test';
import { openGame, state, until } from './helpers.js';

const save = page => page.evaluate(() => JSON.parse(localStorage['ak.save'] ?? '{}'));
const winNow = page => page.evaluate(() => {
  const arena = window.__boss.arena();
  arena.fight.done = [75, 50, 25]; // no phase changes on the way
  arena.hurt(9999);
});

// The boss never leaves idle: a slow machine can't have it run off between two steps of a test.
const startBoss = async (page, id) => {
  await page.evaluate(b => { window.__boss.start(b, 'normal'); }, id);
  await page.waitForFunction(() => window.__boss.arena().fight);
  await page.evaluate(() => { Object.defineProperty(window.__boss.arena().fight, 'idleUntil', { get: () => Infinity, set() {} }); });
  await until(page, s => s.boss?.state === 'idle');
  await page.evaluate(() => { window.__ak.scene.knight.god = true; });
};

test('a new player: Play opens the tutorial, which goes on as each move is used', async ({ page }) => {
  await openGame(page, '', null);
  await expect(page.locator('#title')).toBeVisible();
  await expect(page.locator('#play')).toHaveText('Play');
  await page.click('#play');
  await until(page, s => s.boss?.id === 'dummy' && s.boss.state === 'idle');
  await expect(page.locator('#title')).toBeHidden();
  const hint = page.locator('#hint');
  await expect(hint).toBeVisible();
  const cue = (type, data) => page.evaluate(([t, d]) => window.__ak.scene.events.emit('cue', t, d), [type, data]);
  const first = 'Move with ← →, jump with ↑';
  await page.waitForTimeout(1500);
  expect((await state(page)).boss.state).toBe('idle'); // no charge before the shield is taught
  await expect(hint).toHaveText(first);
  await page.keyboard.down('ArrowLeft');
  await expect(hint).not.toHaveText(first);
  await page.keyboard.up('ArrowLeft');
  for (const [type, data] of [['swing', { mode: 'flurry' }], ['perfect', {}], ['boss', { type: 'powerHit', dmg: 45 }]]) {
    const before = await hint.textContent();
    await cue(type, data);
    await expect(hint).not.toHaveText(before);
  }
  await winNow(page);
  await expect(page.locator('#resTitle')).toHaveText('Victory', { timeout: 60000 }); // 1.5 s of game time: long at a few fps
  expect((await save(page)).tutorialDone).toBe(true);
  await expect(page.locator('#next')).toHaveText('Next: Beetle Warlord');
});

test('a perfect block costs nothing and the next stab hits three times as hard', async ({ page }) => {
  await openGame(page);
  await startBoss(page, 'dummy');
  await page.evaluate(() => {
    const { knight } = window.__ak.scene, boss = window.__boss.arena().fight.boss;
    knight.god = false; knight.sprite.x = 700; boss.x = 830;
    window.__cues = [];
    window.__ak.scene.events.on('cue', (t, d) => window.__cues.push(d?.type ?? t));
    // hit at the first frame the shield goes up, whatever the frame rate
    window.__ak.scene.events.on('postupdate', function wait() {
      if (knight.state.mode !== 'blockIn') return;
      window.__ak.scene.events.off('postupdate', wait);
      knight.combat.iUntil = 0; knight.hp = 100; knight.state.facing = 1;
      knight.hit({ dmg: 20, sourceX: knight.x + 100, knockback: 300 });
    });
  });
  await page.keyboard.down('k');
  await expect.poll(() => page.evaluate(() => window.__cues)).toContain('perfect');
  await page.keyboard.up('k');
  const s = await state(page);
  expect(s.hp).toBe(100);
  expect(s.riposte).toBe(true);
  await page.evaluate(() => { const k = window.__ak.scene.knight; k.god = true; k.combat.riposteUntil = 1e12; k.sprite.x = window.__boss.arena().fight.boss.x - 130; });
  await expect.poll(async () => { await page.keyboard.press('j', { delay: 60 }); return page.evaluate(() => window.__cues); }).toContain('powerHit');
  expect((await state(page)).riposte).toBe(false); // spent
});

test('every slash lights up, and a landed one flashes; Reduce flashes dims both', async ({ page }) => {
  await openGame(page);
  await startBoss(page, 'dummy');
  const slash = far => page.evaluate(async miss => {
    const { scene } = window.__ak, { knight, juice } = scene, { boss } = window.__boss.arena().fight;
    const cueAlpha = [], add = juice.lights.add;
    juice.lights.add = function spy(name, o) { cueAlpha.push([name, o.alpha]); return add.call(this, name, o); };
    knight.sprite.x = 600; boss.x = miss ? 1500 : 730; knight.state.facing = 1;
    scene.controls.touch.J = true;
    await new Promise(r => { setTimeout(r, 700); });
    scene.controls.touch.J = false;
    juice.lights.add = add;
    return Object.fromEntries(cueAlpha);
  }, far);
  const miss = await slash(true);
  expect(Object.keys(miss)).toEqual(expect.arrayContaining(['crescent', 'edge']));
  expect(miss.burst).toBeUndefined();
  await page.waitForTimeout(800);
  expect((await slash(false)).burst).toBe(1);
  await page.waitForTimeout(800);
  await page.evaluate(() => { window.__boss.arena().reduceFlashes = true; });
  expect((await slash(true)).crescent).toBeLessThan(0.5);
});

test('a win is kept: record, trophy, next boss', async ({ page }) => {
  await openGame(page, '', { difficulty: 'normal', tutorialDone: true });
  await expect(page.locator('#play')).toHaveText('Fight Beetle Warlord');
  await startBoss(page, 'beetle');
  await winNow(page);
  await expect(page.locator('#resTitle')).toHaveText('Victory', { timeout: 60000 }); // 1.5 s of game time: long at a few fps
  await expect(page.locator('#resNote')).toContainText('Horn Guard');
  await expect(page.locator('#next')).toBeFocused();
  expect((await state(page)).trophy).toBe('beetle');
  await page.click('#leave');
  await page.click('#bossBtn');
  await expect(page.locator('[data-boss="beetle"] small')).toHaveText(/^S\s+\d+:\d\d$/);
  await page.selectOption('#carry', '');
  expect((await state(page)).trophy).toBe(null);
  await page.reload();
  await until(page, s => s.onGround);
  await expect(page.locator('#play')).toHaveText('Fight Horsefly Butcher');
});

test('Vietnamese is one tap away and stays', async ({ page }) => {
  await openGame(page);
  await expect(page.locator('html')).toHaveAttribute('lang', 'en');
  await page.click('#bossBtn');
  await page.click('#lang');
  await expect(page.locator('[data-boss="beetle"] span')).toHaveText('Độc Giác Đại Tướng');
  await page.reload();
  await expect(page.locator('html')).toHaveAttribute('lang', 'vi');
});

test('Last Lamp saves the knight once', async ({ page }) => {
  await openGame(page);
  await startBoss(page, 'dummy');
  const die = () => page.evaluate(() => {
    const { knight } = window.__ak.scene;
    knight.trophy = 'firefly'; knight.god = false; knight.combat.iUntil = 0;
    knight.hit({ dmg: 999, sourceX: 0, ignoreIframes: true, unblockable: true });
    return knight.hp;
  });
  expect(await die()).toBe(20);
  expect(await die()).toBe(0);
  await expect(page.locator('#resTitle')).toHaveText('Defeat', { timeout: 60000 }); // 1.5 s of game time: long at a few fps
  await expect(page.locator('#retry')).toBeFocused();
});

test('the engine failing to load says so', async ({ page }) => {
  await page.route(/phaser/, r => r.abort());
  await page.goto('/');
  await expect(page.locator('#loading')).toContainText('did not load');
});

test('sound effects load once a key is pressed, and play', async ({ page }) => {
  await openGame(page);
  await page.keyboard.press('j');
  await page.waitForFunction(() => { const c = Object.values(window.__ak.sound.clips); return c.length === 15 && c.flat().length === 18; });
  const played = await page.evaluate(async () => {
    const { sound } = window.__ak, { SAMPLES } = await import('/src/sound.js');
    let n = 0;
    const make = sound.ctx.createBufferSource.bind(sound.ctx);
    sound.ctx.createBufferSource = () => { const s = make(), start = s.start.bind(s); s.start = (...a) => { n += s.buffer.duration > 0.1 ? 1 : 0; start(...a); }; return s; };
    await sound.ctx.resume();
    for (const name in SAMPLES) sound.play(name);
    return n;
  });
  expect(played).toBe(15);
});

test('the boss music loads at the first fight, opens up with the phase and stops with the fight', async ({ page }) => {
  await openGame(page);
  await page.keyboard.press('j');
  await page.evaluate(() => window.__ak.sound.ctx.resume());
  expect(await page.evaluate(() => window.__ak.sound.song)).toBeNull();
  await startBoss(page, 'beetle');
  await page.waitForFunction(() => window.__ak.sound.track);
  const hz = () => page.evaluate(() => window.__ak.sound.track.filter.frequency.value);
  expect(await page.evaluate(() => { const { src } = window.__ak.sound.track; return src.loop && src.buffer.duration > src.loopEnd + 0.2; })).toBe(true);
  expect(await hz()).toBeLessThan(900);
  await page.evaluate(() => window.__ak.sound.music(4));
  await expect.poll(hz).toBeGreaterThan(5000);
  await page.evaluate(() => window.__boss.stop());
  await page.waitForFunction(() => !window.__ak.sound.track);
});
