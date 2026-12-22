import { CONFIG } from './logic.js';
import { MainScene } from './scene.js';
import { createPad } from './pad.js';
import { bindMenu, showLoading } from './menu.js';

const pad = createPad();
const hot = window.claude?.hot;

function start(saved = {}) {
  const dev = new URLSearchParams(location.search).has('dev');
  const scene = new MainScene(saved ?? {}, pad.touch, { dev, onProgress: showLoading, onReady: sc => bindMenu(sc, pad.release) });
  const game = new Phaser.Game({
    type: Phaser.AUTO,
    parent: 'game',
    width: CONFIG.width,
    height: CONFIG.height,
    backgroundColor: '#14112a',
    scale: { mode: Phaser.Scale.FIT, autoCenter: Phaser.Scale.CENTER_BOTH },
    physics: { default: 'arcade', arcade: { gravity: { y: CONFIG.gravity } } },
    // Phaser caps each frame's delta to 1/60 s for panicMax frames after start and every focus/resume (default 120).
    // Below 60 fps that is slow motion: 120 frames at 12 fps = 10 s at 0.2× speed. Keep only a few frames (F-6).
    fps: { panicMax: 3 },
    scene,
  });
  // Test hook used by the e2e suite.
  window.__ak = { game, scene, touch: pad.touch, state: () => (scene.knight ? scene.snapshot() : null) };
  window.__boss = { arena: () => scene.boss, snapshot: () => scene.boss?.snapshot() ?? null,
    start: (id, d) => scene.boss.start(id, d), stop: () => scene.boss.stop(), retry: () => scene.boss.retry() };
  hot?.snapshot(() => (scene.knight ? { x: Math.round(scene.knight.x), hp: scene.knight.hp } : {}));
}

hot?.ready ? hot.ready(start) : start(hot?.data ?? {});
