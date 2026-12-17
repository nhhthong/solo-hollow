import { CONFIG, stickInput } from './logic.js';
import { MainScene } from './scene.js';

// L/R/SU come from the joystick, U/J/K from the action buttons.
const touch = { L: false, R: false, SU: false, U: false, J: false, K: false };

for (const [id, k] of [['bU', 'U'], ['bJ', 'J'], ['bK', 'K']]) {
  const b = document.getElementById(id);
  if (!b) continue;
  const on = e => { e.preventDefault(); touch[k] = true; b.classList.add('on'); };
  const off = e => { e.preventDefault(); touch[k] = false; b.classList.remove('on'); };
  b.addEventListener('pointerdown', on);
  for (const ev of ['pointerup', 'pointerleave', 'pointercancel']) b.addEventListener(ev, off);
  b.addEventListener('contextmenu', e => e.preventDefault());
}

// Floating-free analog stick: drag anywhere inside the base.
const stick = document.getElementById('stick'), knob = document.getElementById('knob');
if (stick && knob) {
  let active = null;
  const apply = e => {
    const r = stick.getBoundingClientRect();
    const s = stickInput(e.clientX - (r.left + r.width / 2), e.clientY - (r.top + r.height / 2), r.width * 0.36);
    touch.L = s.left; touch.R = s.right; touch.SU = s.up;
    knob.style.transform = `translate(${s.kx}px, ${s.ky}px)`;
  };
  const reset = () => {
    active = null; touch.L = touch.R = touch.SU = false;
    knob.style.transform = ''; stick.classList.remove('on');
  };
  stick.addEventListener('pointerdown', e => {
    e.preventDefault(); active = e.pointerId; stick.classList.add('on');
    try { stick.setPointerCapture(e.pointerId); } catch {}
    apply(e);
  });
  window.addEventListener('pointermove', e => { if (e.pointerId === active) apply(e); });
  for (const ev of ['pointerup', 'pointercancel']) window.addEventListener(ev, e => { if (e.pointerId === active) reset(); });
}

const hot = window.claude?.hot;

function start(saved = {}) {
  const scene = new MainScene(saved ?? {}, touch);
  const game = new Phaser.Game({
    type: Phaser.AUTO,
    parent: 'game',
    width: CONFIG.width,
    height: CONFIG.height,
    backgroundColor: '#14112a',
    scale: { mode: Phaser.Scale.FIT, autoCenter: Phaser.Scale.CENTER_BOTH },
    physics: { default: 'arcade', arcade: { gravity: { y: CONFIG.gravity } } },
    scene,
  });
  // Test hook used by the e2e suite.
  window.__ak = { game, scene, touch, state: () => (scene.player ? scene.snapshot() : null) };
  hot?.snapshot(() => (scene.player ? { x: Math.round(scene.player.x), y: Math.round(scene.player.y), hp: scene.hp } : {}));
}

hot?.ready ? hot.ready(start) : start(hot?.data ?? {});
