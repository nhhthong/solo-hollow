import { CONFIG, stickInput } from './logic.js';
import { MainScene } from './scene.js';
import { ROSTER } from './boss/defs/index.js';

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
  const dev = new URLSearchParams(location.search).has('dev');
  const scene = new MainScene(saved ?? {}, touch, { dev, onReady: bossUi });
  const game = new Phaser.Game({
    type: Phaser.AUTO,
    parent: 'game',
    width: CONFIG.width,
    height: CONFIG.height,
    backgroundColor: '#14112a',
    scale: { mode: Phaser.Scale.FIT, autoCenter: Phaser.Scale.CENTER_BOTH },
    physics: { default: 'arcade', arcade: { gravity: { y: CONFIG.gravity } } },
    // Phaser caps each frame's delta to 1/60 s for panicMax frames after start and every focus/resume (default 120).
    // Below 60 fps that is slow motion: 120 frames at 12 fps = 10 s at 0.2× speed. Keep only a few frames (D-41).
    fps: { panicMax: 3 },
    scene,
  });
  // Test hook used by the e2e suite.
  window.__ak = { game, scene, touch, state: () => (scene.player ? scene.snapshot() : null) };
  window.__boss = { arena: () => scene.boss, snapshot: () => scene.boss?.snapshot() ?? null,
    start: (id, d) => scene.boss.start(id, d), stop: () => scene.boss.stop(), retry: () => scene.boss.retry() };
  hot?.snapshot(() => (scene.player ? { x: Math.round(scene.player.x), y: Math.round(scene.player.y), hp: scene.hp } : {}));
}

// Boss menu, result overlay (HTML so it also works over the touch pad).
function bossUi(scene) {
  const $ = id => document.getElementById(id);
  const btn = $('bossBtn'), panel = $('panel'), list = $('bossList'), diff = $('diff'), result = $('result');
  if (!btn) return;
  const done = el => el.blur(); // keep Space/Enter for the game
  const show = open => { panel.hidden = !open; btn.setAttribute('aria-expanded', String(open)); };
  btn.onclick = () => { show(panel.hidden); $('leaveFight').hidden = !scene.boss?.active; done(btn); };
  list.replaceChildren(...ROSTER.map(({ def }) => {
    const b = document.createElement('button');
    b.textContent = def.name; b.dataset.boss = def.id;
    b.onclick = () => { scene.boss.start(def.id, diff.value); show(false); result.hidden = true; done(b); };
    return b;
  }));
  // Photosensitivity: flash codes become a steady lamp plus a symbol (boss 05).
  const rf = $('reduceFlashes'), store = (() => { try { return window.localStorage; } catch { return null; } })();
  if (rf) {
    rf.checked = store?.getItem('ak.reduceFlashes') === '1';
    scene.boss.reduceFlashes = rf.checked;
    rf.onchange = () => { scene.boss.reduceFlashes = rf.checked; store?.setItem('ak.reduceFlashes', rf.checked ? '1' : '0'); done(rf); };
  }
  $('leaveFight').onclick = e => { scene.boss.stop(); show(false); done(e.target); };
  $('retry').onclick = e => { scene.boss.retry(); result.hidden = true; done(e.target); };
  $('leave').onclick = e => { scene.boss.stop(); result.hidden = true; done(e.target); };
  scene.events.on('bossResult', r => {
    result.hidden = !r;
    if (!r) return;
    $('resTitle').textContent = r.kind === 'win' ? 'Chiến thắng' : 'Bại trận';
    $('resSub').textContent = r.kind === 'win' ? `Đã hạ ${r.name}.` : `${r.name} đã hạ bạn.`;
  });
}

hot?.ready ? hot.ready(start) : start(hot?.data ?? {});
