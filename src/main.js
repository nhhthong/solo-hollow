import { CONFIG } from './logic.js';
import { MainScene } from './scene.js';
import { setLang } from './lang.js';
import { createPad } from './pad.js';
import { bindMenu, showLoading, translatePage } from './menu.js';
import { loadSave } from './progress.js';
import { Sound } from './sound.js';

const store = (() => { try { return window.localStorage; } catch { return null; } })(); // blocked in some private modes
const save = loadSave(store);
setLang(save.lang);
translatePage();

const pad = createPad();
const sound = new Sound(save.sound);
for (const ev of ['pointerup', 'keydown']) window.addEventListener(ev, () => { if (sound.on) sound.unlock(); });
document.addEventListener('visibilitychange', () => sound.hold(document.hidden || document.getElementById('panel').open));
const hot = window.claude?.hot;

function start(saved = {}) {
  const dev = new URLSearchParams(location.search).has('dev');
  const scene = new MainScene(saved ?? {}, pad.touch, {
    dev, sound, onProgress: showLoading, onReady: sc => bindMenu(sc, { release: pad.release, sound, save, store }),
  });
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
    audio: { noAudio: true }, // sound.js makes its own
    scene,
  });
  // Test hook used by the e2e suite.
  window.__ak = { game, scene, sound, touch: pad.touch, state: () => (scene.knight ? scene.snapshot() : null) };
  window.__boss = { arena: () => scene.boss, snapshot: () => scene.boss?.snapshot() ?? null,
    start: (id, d) => scene.boss.start(id, d), stop: () => scene.boss.stop(), retry: () => scene.boss.retry() };
  hot?.snapshot(() => (scene.knight ? { x: Math.round(scene.knight.x), hp: scene.knight.hp } : {}));
}

hot?.ready ? hot.ready(start) : start(hot?.data ?? {});
