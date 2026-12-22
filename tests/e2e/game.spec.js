import { test, expect } from '@playwright/test';
import { openGame, state, hold, pixel, until, stickPush, stickRelease } from './helpers.js';

test.describe('Ant Knight', () => {
  let errors;
  test.beforeEach(async ({ page }) => { ({ errors } = await openGame(page)); });
  test.afterEach(() => expect(errors).toEqual([]));

  test('loads, shows the canvas and starts idle on the ground', async ({ page }) => {
    await expect(page.locator('#game canvas')).toBeVisible();
    const s = await state(page);
    expect(s).toMatchObject({ mode: 'idle', anim: 'idle', onGround: true, flipX: false });
  });

  test('knight sheets (WebP) keep one scale and one baseline, transparent with no green left', async ({ page }) => {
    // Regression for "the knight shrinks when attacking", moved here from the unit tests when
    // the sheets became lossy WebP: decoding needs the browser.
    const r = await page.evaluate(async () => {
      const { CONFIG, SHEETS, SHEET_FRAMES } = await import('/src/logic.js');
      const { width: FW, height: FH } = CONFIG.frame;
      const out = {};
      for (const n of SHEETS) {
        const img = window.__ak.scene.textures.get(n).getSourceImage();
        const c = document.createElement('canvas'); c.width = img.width; c.height = img.height;
        const ctx = c.getContext('2d'); ctx.drawImage(img, 0, 0);
        const d = ctx.getImageData(0, 0, c.width, c.height).data;
        let green = 0;
        for (let o = 0; o < d.length; o += 4) if (d[o + 3] > 128 && d[o + 1] > 180 && d[o] < 100 && d[o + 2] < 100) green++;
        const frames = Array.from({ length: SHEET_FRAMES[n] }, (_, i) => {
          let head = 0, bottomDark = -1;
          for (let y = 0; y < FH; y++) for (let x = i * FW; x < (i + 1) * FW; x++) {
            const o = (y * c.width + x) * 4;
            if (d[o + 3] < 200) continue;
            if (d[o] > 200 && d[o + 1] > 185 && d[o + 2] > 185) head++;          // pale head + antennae
            if (d[o] + d[o + 1] + d[o + 2] < 200) bottomDark = Math.max(bottomDark, y); // dark legs/outline
          }
          return { head, bottomDark };
        });
        out[n] = { corner: d[3], green, head: frames[0].head, low: Math.max(...frames.map(f => f.bottomDark)) };
      }
      return { out, baseline: CONFIG.frame.baseline };
    });
    const ref = r.out.idle.head;
    for (const [n, m] of Object.entries(r.out)) {
      expect(m.corner, n).toBe(0);
      expect(m.green, n).toBe(0);
      expect(Math.sqrt(m.head / ref), n).toBeGreaterThan(0.92);
      expect(Math.sqrt(m.head / ref), n).toBeLessThan(1.08);
      expect(Math.abs(m.low - r.baseline), n).toBeLessThanOrEqual(6);
    }
  });

  test('loads all four parallax layers with the right scroll factors', async ({ page }) => {
    const { layers } = await state(page);
    expect(Object.keys(layers)).toEqual(['back', 'mid', 'floor', 'frame']);
    expect(layers.back[0].factor).toBeLessThan(layers.mid[0].factor);
    expect(layers.mid[0].factor).toBeLessThan(layers.floor[0].factor);
    expect(layers.floor[0].factor).toBe(1);
    expect(layers.frame[0].factor).toBe(0);
    for (const k of Object.keys(layers)) expect(layers[k]).toHaveLength(1); // no repeated/mirrored art
    const tex = await page.evaluate(() => ['back', 'mid', 'floor', 'frame'].map(k => window.__ak.game.textures.exists(k)));
    expect(tex).toEqual([true, true, true, true]);
  });

  test('frame is drawn in front of the knight, floor behind', async ({ page }) => {
    const s = await state(page);
    const d = await page.evaluate(() => window.__ak.scene.knight.sprite.depth);
    expect(s.layers.frame[0].depth).toBeGreaterThan(d);
    expect(s.layers.floor[0].depth).toBeLessThan(d);
  });

  test('camera follows the knight and layers scroll at different speeds', async ({ page }) => {
    await page.evaluate(() => { const p = window.__ak.scene.knight.sprite; p.body.reset(1500, 400); });
    await until(page, s => s.cameraX > 200);
    // On-screen offset of each layer = scrollX * factor (what Phaser draws).
    const { cam, shifts } = await page.evaluate(() => {
      const c = window.__ak.scene.cameras.main;
      return { cam: c.scrollX, shifts: Object.fromEntries(Object.entries(window.__ak.scene.backdrop.layers).map(([k, [img]]) => [k, c.scrollX * img.scrollFactorX])) };
    });
    expect(shifts.frame).toBe(0);
    expect(shifts.back).toBeLessThan(shifts.mid);
    expect(shifts.mid).toBeLessThan(shifts.floor);
    expect(shifts.floor).toBeCloseTo(cam, 5);
  });

  test('no empty gaps: scene pixels are painted at the far right of the world', async ({ page }) => {
    await page.evaluate(() => { const p = window.__ak.scene.knight.sprite; p.body.reset(1540, 400); });
    await until(page, s => Math.abs(s.cameraX - (1800 - 1440)) < 1, null, 15000);
    const bg = [20, 17, 42]; // game background colour shows only where no layer covers
    for (const [x, y] of [[720, 60], [1400, 200], [40, 400], [1430, 650], [720, 700]]) {
      const c = await pixel(page, x, y);
      expect(c).not.toEqual(bg);
    }
  });

  test('arena has no floating ledges and is a compact width', async ({ page }) => {
    const n = await page.evaluate(() => window.__ak.scene.physics.world.staticBodies.size);
    expect(n).toBe(1); // only the floor
    expect(await page.evaluate(() => window.__ak.scene.cameras.main.getBounds().width)).toBe(1800);
  });

  test('health bar: coral fill, full at start, drops on a hit with a trailing bar', async ({ page }) => {
    let s = await state(page);
    expect(s.hp).toBe(100);
    expect(s.hpFillW).toBe(340);
    expect(s.hud.scroll).toBe(0);                       // fixed to the screen
    expect(s.hud.depth).toBeGreaterThan(s.layers.frame[0].depth); // above the frame art
    // Three spots 100 px apart: the 64 px sheen can cover at most one of them.
    const spots = [];
    for (const x of [40, 140, 240]) spots.push(await pixel(page, 26 + 104 + x, 22 + 34 + 12)); // one snapshot at a time
    const coral = ([r, g, b]) => r > 200 && g > 80 && g < 170 && b < 120; // strong red, medium green, little blue
    expect(spots.filter(coral).length).toBeGreaterThanOrEqual(2);
    const text = await page.evaluate(() => window.__ak.scene.hud.text.text);
    expect(text).toBe('100 / 100');
    await page.evaluate(() => window.__ak.scene.knight.damage(40));
    s = await state(page);
    expect(s.hp).toBe(60);
    expect(s.hpFillW).toBe(204);
    expect(s.hpShown).toBeGreaterThan(60);              // trail still showing the lost HP
    await until(page, s => s.hpShown === 60);
  });

  test('health bar feel: the hit shakes it, the lost part stays grey then drains, low HP turns crimson, heals preview', async ({ page }) => {
    const hud = () => page.evaluate(() => { const { hud } = window.__ak.scene; return { x: hud.box.x, ghost: hud.bar.ghost, fill: hud.bar.fill, low: hud.low.alpha, heal: hud.heal.visible, scale: hud.text.scaleX }; });
    // read inside the 650 ms grey hold: the hit and the next two frames in one call
    const hit = await page.evaluate(async () => {
      const { hud, knight } = window.__ak.scene;
      knight.damage(30);
      const shakeAmp = hud.bar.shakeAmp; // the offset itself (hpbar.test.js) is a 95 rad/s sine: ~10 fps samples land near its zeros
      await new Promise(r => requestAnimationFrame(r));
      return { shakeAmp, fill: hud.bar.fill, ghost: hud.bar.ghost };
    });
    expect(hit.shakeAmp).toBeGreaterThan(2);                            // shakes
    expect(hit.fill).toBe(70);
    expect(hit.ghost).toBe(100);                                        // grey part still there
    let h;
    await page.waitForFunction(() => window.__ak.scene.hud.text.scaleX === 1); // the popping number's brown outline covers this spot
    const c = await pixel(page, 26 + 104 + Math.round(340 * 0.78), 22 + 34 + 15); // inside the lost part, under the HP number
    expect(Math.abs(c[0] - c[2])).toBeLessThan(40);                     // grey/white, not coral
    await until(page, s => s.hpShown === 70 && s.hud.x === 26);        // drained, shake over
    await page.evaluate(() => window.__ak.scene.knight.damage(50));            // 20 HP left
    await until(page, () => true);
    h = await hud();
    expect(h.low).toBeGreaterThan(0.5);                                 // crimson cross-fade
    await page.evaluate(() => window.__ak.scene.knight.heal(40));
    h = await hud();
    expect(h.heal).toBe(true);                                          // gold preview to 60 while the fill climbs
    expect(h.fill).toBeLessThan(60);
    await until(page, s => s.hpFillW === 204);
  });

  test('a raised shield cuts the damage', async ({ page }) => {
    await page.keyboard.down('k');
    await until(page, s => s.mode === 'blockHold');
    const hp = await page.evaluate(() => window.__ak.scene.knight.damage(50));
    await page.keyboard.up('k');
    expect(hp).toBe(85); // 70% stopped (D-38)
  });

  test('embers and bokeh drift with a changing wind', async ({ page }) => {
    await until(page, s => s.embers > 5 && s.bokeh > 0);
    const a = await state(page);
    await page.waitForTimeout(1500);
    const b = await state(page);
    expect(b.wind).not.toBe(a.wind);
    const pos = () => page.evaluate(() => { const ps = []; window.__ak.scene.backdrop.embers.forEachAlive(p => ps.push([p.velocityX, p.velocityY])); return ps; });
    const v = await pos();
    expect(v.every(([, vy]) => vy < 20)).toBe(true);   // embers rise
    expect(new Set(v.map(([vx]) => Math.round(vx))).size).toBeGreaterThan(3); // each its own drift
  });


  test('moves right with ArrowRight and D', async ({ page }) => {
    const x0 = (await state(page)).x;
    await page.keyboard.down('ArrowRight');
    await until(page, (s, x0) => s.mode === 'run' && s.x > x0 + 20, x0);
    await page.keyboard.up('ArrowRight');
    const x1 = (await state(page)).x;
    await page.keyboard.down('d');
    await until(page, (s, x1) => s.x > x1 + 20, x1);
    await page.keyboard.up('d');
    await until(page, s => s.mode === 'idle');
  });

  test('moves left and faces left', async ({ page }) => {
    const x0 = (await state(page)).x;
    await page.keyboard.down('ArrowLeft');
    await until(page, (s, x0) => s.x < x0 - 20, x0);
    const s = await state(page);
    await page.keyboard.up('ArrowLeft');
    expect(s.flipX).toBe(true);
  });

  test('walks up to the visible screen edge at both ends (bug #4)', async ({ page }) => {
    const { bounds } = await state(page);
    expect(bounds).toEqual({ min: 0, max: 1800 });
    await page.keyboard.down('ArrowLeft');
    await until(page, s => s.bodyLeft <= 0.5 && s.cameraX < 0.5);
    let s = await state(page);
    await page.keyboard.up('ArrowLeft');
    expect(s.bodyLeft).toBeGreaterThanOrEqual(0);
    expect(s.bodyLeft - s.cameraX).toBeLessThanOrEqual(1); // touches the left screen edge
    await page.evaluate(() => { const p = window.__ak.scene.knight.sprite; p.body.reset(1700, 400); });
    await page.keyboard.down('ArrowRight');
    await until(page, s => s.bodyRight >= 1799.5);
    await until(page, s => s.cameraX > 359, null, 15000); // camera settles at the world end
    s = await state(page);
    await page.keyboard.up('ArrowRight');
    expect(s.bodyRight).toBeLessThanOrEqual(1800);
    expect(s.cameraX + 1440 - s.bodyRight).toBeLessThanOrEqual(1); // touches the right screen edge
  });

  test('stands on the painted floor line', async ({ page }) => {
    expect(Math.abs((await state(page)).bodyBottom - 595)).toBeLessThan(1);
  });

  test('jumps and lands', async ({ page }) => {
    const y0 = (await state(page)).y;
    await page.keyboard.down('ArrowUp');
    await until(page, (s, y0) => !s.onGround && s.y < y0 - 30, y0);
    await page.keyboard.up('ArrowUp');
    await until(page, s => s.onGround);
    await until(page, s => s.mode === 'idle'); // after the short landing crouch
    const s = await state(page);
    expect(Math.abs(s.y - y0)).toBeLessThan(2);
  });

  test('Space also jumps', async ({ page }) => {
    await page.keyboard.down('Space');
    await until(page, s => !s.onGround);
    await page.keyboard.up('Space');
  });


  test('J attacks without changing the character scale (bug fix)', async ({ page }) => {
    const before = await state(page);
    await page.keyboard.down('j'); // held until seen: a press can fall between two slow frames
    // sample every frame of the swing in the page (a swing is only a few frames at headless frame rates)
    const sizes = await page.evaluate(async () => {
      const out = [];
      for (let i = 0; i < 200 && out.length < 6; i++) {
        const s = window.__ak.state();
        if (s.mode === 'attack') out.push([s.scaleX, s.scaleY, s.displayHeight, s.texture]);
        else if (out.length) break;
        await new Promise(r => requestAnimationFrame(r));
      }
      return out;
    });
    await page.keyboard.up('j');
    expect(sizes.length).toBeGreaterThan(0);
    for (const [sx, sy, h, tex] of sizes) {
      expect(tex).toBe('attack');
      expect(sx).toBe(before.scaleX);
      expect(sy).toBe(before.scaleY);
      expect(h).toBe(before.displayHeight);
    }
    await until(page, s => s.mode === 'idle');
  });

  test('attack keeps the character on the ground (no jump or sink)', async ({ page }) => {
    const y0 = (await state(page)).y;
    await page.keyboard.down('j'); // held until seen: a press can fall between two slow frames
    await until(page, s => s.mode === 'attack');
    await page.keyboard.up('j');
    for (let i = 0; i < 5; i++) {
      const s = await state(page);
      expect(Math.abs(s.y - y0)).toBeLessThan(1);
      await page.waitForTimeout(60);
    }
  });

  test('holding K keeps the shield up and the knight still', async ({ page }) => {
    await page.keyboard.down('ArrowRight');
    await page.keyboard.down('k');
    await until(page, s => s.mode === 'blockHold');
    const a = await state(page);
    expect(a.anim).toBe('blockHold');
    expect(a.vx).toBe(0);
    await page.waitForTimeout(800); // still held a long time later
    const b = await state(page);
    expect(b.mode).toBe('blockHold');
    expect(b.frame).toBe(a.frame);
    expect(b.x).toBe(a.x);
    await page.keyboard.up('k');
    await page.keyboard.up('ArrowRight');
    await until(page, s => s.mode === 'blockOut' || s.mode === 'idle');
    await until(page, s => s.mode === 'idle');
  });

  test('blocking: 70% stopped, a thin guard bar drains; hits in a row break it red, knock the knight away and daze it (D-38)', async ({ page }) => {
    await page.keyboard.down('k');
    await until(page, s => s.mode === 'blockHold');
    const hit = () => page.evaluate(() => { const k = window.__ak.scene.knight;
      return k.hitResult({ dmg: 20, sourceX: k.x + 150, knock: { dist: 60, ms: 200 } }); });
    let r = await hit();
    expect(r).toMatchObject({ blocked: true, guardBreak: false, dmg: 6 });
    let s = await state(page);
    expect(s).toMatchObject({ hp: 94, guardBroken: false });
    expect(s.guard).toBeLessThan(100);
    await until(page, () => window.__ak.scene.knight.guardAlpha > 0.9); // white bar over the head
    await until(page, s => s.mode === 'blockHold'); // the small block push-back is over
    await page.evaluate(() => { window.__ak.scene.knight.combat.iUntil = 0; }); // next hit right away
    r = await hit();
    expect(r).toMatchObject({ blocked: true, guardBreak: true });
    s = await state(page);
    const x0 = s.x;
    expect(s).toMatchObject({ guardBroken: true, mode: 'hurt' });
    await until(page, (s, x0) => s.x < x0 - 150 && s.mode === 'stunned', x0); // knocked away from the hit, dazed
    expect((await state(page)).anim).toBe('stunned');
    await until(page, s => s.mode === 'idle' || s.mode.startsWith('block'), null, 60000);
    await until(page, s => !s.guardBroken && s.guard === 100, null, 60000);   // refilled
    await until(page, s => s.mode === 'blockHold');                          // K still held: shield back up
    await page.keyboard.up('k');
  });

  test('K does not block in the air', async ({ page }) => {
    await page.keyboard.down('ArrowUp');
    await until(page, s => !s.onGround);
    await page.keyboard.up('ArrowUp');
    await page.keyboard.down('k');
    await page.waitForTimeout(100);
    expect((await state(page)).mode).not.toMatch(/^block/);
    await page.keyboard.up('k');
  });
});

test.describe('touch controls (portrait)', () => {
  test.use({ hasTouch: true, isMobile: true, viewport: { width: 420, height: 860 } });

  test('shows the rotate hint', async ({ page }) => {
    await openGame(page);
    await expect(page.locator('#rotate')).toBeVisible();
  });


  test('virtual gamepad: stick moves and jumps, buttons attack and block', async ({ page }) => {
    const { errors } = await openGame(page);
    await expect(page.locator('#pad')).toBeVisible();
    const x0 = (await state(page)).x;
    const btn = id => page.locator(id);
    await stickPush(page, 1, 0);                       // push the stick right
    await until(page, (s, x0) => s.x > x0 + 20 && !s.flipX, x0);
    await stickRelease(page);
    await until(page, s => s.mode === 'idle');
    const x1 = (await state(page)).x;
    await stickPush(page, -1, 0);                      // and left
    await until(page, (s, x1) => s.x < x1 - 20 && s.flipX, x1);
    await stickRelease(page);
    await stickPush(page, 0, -1);                      // up on the stick jumps
    await until(page, s => !s.onGround);
    await stickRelease(page);
    await until(page, s => s.onGround);
    await btn('#bU').dispatchEvent('pointerdown');     // jump button
    await until(page, s => !s.onGround);
    await btn('#bU').dispatchEvent('pointerup');
    await until(page, s => s.onGround);

    await btn('#bJ').dispatchEvent('pointerdown');
    await until(page, s => s.mode === 'attack');
    await btn('#bJ').dispatchEvent('pointerup');
    await until(page, s => s.mode === 'idle');

    await btn('#bK').dispatchEvent('pointerdown');
    await until(page, s => s.mode === 'blockHold');
    await btn('#bK').dispatchEvent('pointerup');
    expect(errors).toEqual([]);
  });
});

test.describe('touch controls (landscape)', () => {
  test.use({ hasTouch: true, isMobile: true, viewport: { width: 860, height: 412 } });

  test('game fills the screen and the gamepad sits on top of it', async ({ page }) => {
    const { errors } = await openGame(page);
    await expect(page.locator('h1')).toBeHidden();
    const g = await page.locator('#game').boundingBox();
    expect(g.height).toBeGreaterThan(400);
    for (const id of ['#stick', '#bK', '#bJ', '#bU']) {
      const b = await page.locator(id).boundingBox();
      expect(b.y + b.height).toBeLessThanOrEqual(412);      // inside the viewport
      expect(b.y).toBeGreaterThanOrEqual(g.y);              // over the game
      expect(b.x).toBeGreaterThanOrEqual(0);
      expect(b.x + b.width).toBeLessThanOrEqual(860);
    }
    const st = await page.locator('#stick').boundingBox(), bj = await page.locator('#bJ').boundingBox();
    expect(st.x + st.width / 2).toBeLessThan(430);         // stick on the left half
    expect(bj.x + bj.width / 2).toBeGreaterThan(430);      // actions on the right half
    expect(errors).toEqual([]);
  });

  test('the Boss menu fits without scrolling, hides the gamepad and lets go of it', async ({ page }) => {
    await openGame(page);
    await page.locator('#bK').dispatchEvent('pointerdown');
    await until(page, s => s.mode === 'blockHold');
    await page.locator('#bossBtn').tap();
    await expect(page.locator('#stick')).toBeHidden();
    expect(await page.evaluate(() => window.__ak.touch.K)).toBe(false);
    expect(await page.evaluate(() => { const e = document.getElementById('options'); return e.scrollHeight - e.clientHeight; })).toBe(0);
    await page.locator('#closePanel').tap();
    await expect(page.locator('#stick')).toBeVisible();
    await until(page, s => s.mode === 'idle');
  });
});

test.describe('combat (M0)', () => {
  let errors;
  test.beforeEach(async ({ page }) => { ({ errors } = await openGame(page)); });
  test.afterEach(() => expect(errors).toEqual([]));

  test('a boss hit knocks the knight back, locks control and grants blinking i-frames', async ({ page }) => {
    const x0 = (await state(page)).x;
    const landed = await page.evaluate(x => window.__ak.scene.knight.hit({ dmg: 18, sourceX: x + 100, knock: { dist: 150, vy: -900, ms: 400 } }), x0);
    expect(landed).toBe(true);
    await until(page, s => s.hurt && s.iframes);
    const again = await page.evaluate(x => window.__ak.scene.knight.hit({ dmg: 18, sourceX: x + 100 }), x0);
    expect(again).toBe(false); // i-frames
    await until(page, (s, x) => !s.hurt && !s.iframes && s.onGround && s.x < x - 100, x0);
    const s = await state(page);
    expect(s.hp).toBe(82);
    expect(s.alpha).toBe(1);
  });

  test('J swings the spear: the hitbox appears in front during the swing', async ({ page }) => {
    await page.evaluate(() => { window.__spear = []; const sc = window.__ak.scene;
      sc.events.on('postupdate', () => { const b = sc.knight.frameSpears[0]?.box; if (b) window.__spear.push(b); }); }); // spear() after the frame has moved on
    const s0 = await state(page);
    await page.keyboard.press('j');
    await until(page, (s, id) => s.swingId > id && s.mode !== 'attack', s0.swingId);
    const boxes = await page.evaluate(() => window.__spear);
    expect(boxes.length).toBeGreaterThan(0);
    expect(boxes[0].left).toBeGreaterThan(s0.x);
  });

  test('a J tap whose down and up land in the same frame still swings', async ({ page }) => {
    const s0 = await state(page);
    await page.evaluate(() => {
      for (const type of ['keydown', 'keyup']) window.dispatchEvent(new KeyboardEvent(type, { key: 'j', code: 'KeyJ', keyCode: 74, bubbles: true }));
    });
    await until(page, (s, id) => s.swingId > id, s0.swingId);
  });

  test('at 0 HP the knight falls and stops', async ({ page }) => {
    await page.evaluate(() => window.__ak.scene.knight.hit({ dmg: 999, sourceX: 0 }));
    await until(page, s => s.mode === 'dead');
    await page.keyboard.down('ArrowRight');
    await page.waitForTimeout(400);
    await page.keyboard.up('ArrowRight');
    expect((await state(page)).vx).toBe(0);
  });
});
