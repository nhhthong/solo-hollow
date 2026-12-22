// HTML over the canvas (D-17): boss menu, result, loading bar, fullscreen button.
import { ROSTER } from './boss/defs/index.js';

const $ = id => document.getElementById(id);

/** p: 0..1; the bar hides at 1. */
export function showLoading(p) {
  $('loading').classList.toggle('on', p < 1);
  $('loadBar').style.setProperty('--p', p);
}

function bindFullscreen() {
  const btn = $('fsBtn');
  btn.hidden = !(document.fullscreenEnabled && matchMedia('(pointer: coarse)').matches); // iPhone Safari has no fullscreen for pages
  btn.onclick = async () => {
    btn.blur();
    if (document.fullscreenElement) { document.exitFullscreen(); return; }
    try { await document.documentElement.requestFullscreen(); await screen.orientation.lock('landscape'); } catch {} // the lock is Android only
  };
}

/** release: lets go of the touch pad when a dialog covers it. */
export function bindMenu(scene, release) {
  const panel = $('panel'), result = $('result'), options = $('options'), flashes = $('reduceFlashes'), { boss } = scene;
  const open = dlg => { release(); dlg.showModal(); };
  for (const dlg of [panel, result]) dlg.addEventListener('close', () => document.activeElement?.blur()); // keep Space/Enter for the game

  // The game waits while the menu covers it.
  $('bossBtn').onclick = () => { $('leaveFight').hidden = !boss.active; scene.scene.pause(); open(panel); };
  panel.addEventListener('close', () => scene.scene.resume());
  panel.onclick = e => { if (e.target === panel) panel.close(); }; // a tap outside
  $('closePanel').onclick = () => panel.close();
  $('leaveFight').onclick = () => { panel.close(); boss.stop(); };

  $('bossList').replaceChildren(...ROSTER.map(({ def }) => {
    const b = document.createElement('button');
    b.type = 'button'; b.dataset.boss = def.id;
    b.textContent = def.name;
    b.onclick = () => { panel.close(); boss.start(def.id, options.diff.value); };
    return b;
  }));

  // Photosensitivity: flash codes become a steady lamp plus a symbol (boss 05).
  const store = (() => { try { return window.localStorage; } catch { return null; } })();
  flashes.checked = store?.getItem('ak.reduceFlashes') === '1';
  boss.reduceFlashes = flashes.checked;
  flashes.onchange = () => { boss.reduceFlashes = flashes.checked; store?.setItem('ak.reduceFlashes', flashes.checked ? '1' : '0'); };

  const leave = () => { result.close(); boss.stop(); };
  $('retry').onclick = () => { result.close(); boss.retry(); };
  $('leave').onclick = leave;
  result.addEventListener('cancel', e => { e.preventDefault(); leave(); }); // Esc
  scene.events.on('bossResult', r => {
    if (!r) { result.close(); return; }
    const win = r.kind === 'win';
    result.className = r.kind;
    $('resTitle').textContent = win ? 'Chiến thắng' : 'Bại trận';
    $('resSub').textContent = win ? `Đã hạ ${r.name}.` : `${r.name} đã hạ bạn.`;
    if (panel.open) panel.close();
    open(result);
  });
  bindFullscreen();
}
