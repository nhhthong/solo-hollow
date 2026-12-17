import { chromium } from '@playwright/test';
import { openGame } from './tests/e2e/helpers.js';
const b = await chromium.launch({ executablePath: process.env.CHROMIUM_PATH });
const p = await b.newPage({ viewport: { width: 1100, height: 900 }, baseURL: 'http://localhost:4173' });
await openGame(p);
await p.waitForTimeout(3000);
console.log(await p.evaluate(() => ({ fps: window.__ak.game.loop.actualFps, type: window.__ak.game.renderer.type, s: window.__ak.state().embers })));
await p.locator('#game canvas').screenshot({ path: '/tmp/scripts/g0.png' });
await b.close();
