import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const phaserJs = readFileSync(require.resolve('phaser/dist/phaser.min.js'));

// Serve Phaser from node_modules (same version as the CDN) and drop web fonts,
// so tests run offline and deterministically.
// save: what the player kept from earlier visits; by default the tutorial is done and the fights are on Hard.
export async function openGame(page, query = '', save = { difficulty: 'hard', tutorialDone: true }) {
  await page.addInitScript(v => { if (v) localStorage['ak.save'] ??= v; }, save && JSON.stringify(save));
  // Without a GPU every pixel is drawn by the CPU: smoothing off gives about 20% more frames.
  await page.addInitScript(() => {
    const get = HTMLCanvasElement.prototype.getContext;
    HTMLCanvasElement.prototype.getContext = function smoothless(type, o) { return get.call(this, type, /webgl/.test(type) ? { ...o, antialias: false } : o); };
  });
  await page.route('https://cdnjs.cloudflare.com/ajax/libs/phaser/**', r =>
    r.fulfill({ status: 200, contentType: 'text/javascript', body: phaserJs }));
  await page.route(/fonts\.(googleapis|gstatic)\.com/, r => r.abort());
  const errors = [];
  page.on('pageerror', e => errors.push(e.message));
  await page.goto('/index.html' + query);
  await page.waitForFunction(() => window.__ak?.state()?.onGround === true, null, { timeout: 15_000 });
  await page.locator('#game canvas').click({ position: { x: 5, y: 60 } }); // focus for keyboard; away from the title's button
  await settle(page);
  return { errors };
}

export const state = page => page.evaluate(() => window.__ak.state());

export async function settle(page, ms = 300) {
  await page.waitForTimeout(ms);
  await page.waitForFunction(() => window.__ak.state().onGround);
}

export async function hold(page, key, ms) {
  await page.keyboard.down(key);
  await page.waitForTimeout(ms);
  await page.keyboard.up(key);
}

// Read one canvas pixel in game coordinates.
export const pixel = (page, x, y) => page.evaluate(([x, y]) => {
  const g = window.__ak.game;
  return new Promise(res => g.renderer.snapshotPixel(x, y, c => res([c.r, c.g, c.b])));
}, [x, y]);

// Wait until a predicate over the game state is true. Frame-rate independent:
// headless Chromium renders in software and can run well below 60 fps.
export function until(page, predicate, arg, timeout = 60000) {
  return page.waitForFunction(([src, a]) => {
    const s = window.__ak.state();
    return s && new Function('s', 'a', `return (${src})(s, a)`)(s, a);
  }, [predicate.toString(), arg], { timeout, polling: 30 });
}

// Drive the virtual joystick: dir (-1..1, -1..1) as a fraction of the stick radius.
export async function stickPush(page, dx, dy) {
  await page.evaluate(([dx, dy]) => {
    const el = document.getElementById('stick'), r = el.getBoundingClientRect();
    const o = { pointerId: 7, bubbles: true, cancelable: true, pointerType: 'touch',
      clientX: r.left + r.width / 2 + dx * r.width * 0.4, clientY: r.top + r.height / 2 + dy * r.height * 0.4 };
    el.dispatchEvent(new PointerEvent('pointerdown', o));
    window.dispatchEvent(new PointerEvent('pointermove', o));
  }, [dx, dy]);
}

export const stickRelease = page => page.evaluate(() =>
  window.dispatchEvent(new PointerEvent('pointerup', { pointerId: 7, bubbles: true })));
