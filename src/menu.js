// HTML over the canvas (D-17): title, boss menu, result, loading bar, fullscreen button. Also keeps the player's save.
import { ROSTER, byId } from './boss/defs/index.js';
import { t, setLang, getLang, LANGS, bossName, trophyText, tip } from './lang.js';
import { storeSave, recordWin, recordLoss, bestOf, triesOf, earnedTrophies, nextBoss, rankOf, clock } from './progress.js';
import { Tutorial } from './tutorial.js';

const $ = id => document.getElementById(id);
const SHOWN = ROSTER.filter(r => !r.hidden);
const ORDER = SHOWN.map(r => r.def.id).filter(id => id !== 'dummy');

/** p: 0..1; the bar hides at 1. */
export function showLoading(p) {
  $('loading').classList.toggle('on', p < 1);
  $('loadBar').style.setProperty('--p', p);
}

/** Fill every element that names its text with data-t (or data-label, for a screen reader). */
export function translatePage() {
  document.documentElement.lang = getLang();
  for (const el of document.querySelectorAll('[data-t]')) el.textContent = t(el.dataset.t);
  for (const el of document.querySelectorAll('[data-label]')) el.setAttribute('aria-label', t(el.dataset.label));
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

/** release: lets go of the touch pad when a dialog covers it. save, store: progress.js. */
export function bindMenu(scene, { release, sound, save, store }) {
  const panel = $('panel'), result = $('result'), options = $('options'), title = $('title'), { boss, knight } = scene;
  const tutorial = new Tutorial(scene, $('hint'));
  const keep = change => { save = { ...save, ...change }; storeSave(store, save); };
  const open = dlg => { release(); dlg.showModal(); };
  for (const dlg of [panel, result]) dlg.addEventListener('close', () => document.activeElement?.blur()); // keep Space/Enter for the game

  const fight = id => { hideTitle(); boss.start(id, save.difficulty); };
  /** The dummy until it has taught the moves, then the first boss still standing, then the first again. */
  const upNext = () => (save.tutorialDone ? nextBoss(save, ORDER) ?? ORDER[0] : 'dummy');

  /* ---- title: over the running room, gone at the first move ---- */
  const hideTitle = () => { title.hidden = true; };
  $('play').onclick = () => fight(upNext());
  $('pad').addEventListener('pointerdown', hideTitle);
  window.addEventListener('keydown', e => { if (/^(Arrow|[adwjk ]$)/i.test(e.key) && e.target !== $('play')) hideTitle(); });
  scene.events.on('bossStart', ({ id }) => {
    hideTitle();
    sound.music(1);
    if (id === 'dummy' && !save.tutorialDone) tutorial.start();
  });

  /* ---- menu ---- */
  const rows = SHOWN.map(({ def }) => {
    const b = document.createElement('button');
    b.type = 'button'; b.dataset.boss = def.id;
    b.append(document.createElement('span'), document.createElement('small'));
    b.onclick = () => { panel.close(); fight(def.id); };
    return { b, def };
  });
  $('bossList').replaceChildren(...rows.map(r => r.b));

  const draw = () => {
    setLang(save.lang);
    translatePage();
    tutorial.show();
    for (const { b, def } of rows) {
      const best = bestOf(save, def.id, save.difficulty);
      b.children[0].textContent = bossName(def);
      b.children[1].textContent = best ? `${rankOf(best.hits)}  ${clock(best.ms)}` : '';
    }
    $('play').textContent = save.tutorialDone ? t('fight', { name: bossName(byId(upNext())) }) : t('play');
    options.diff.value = save.difficulty;
    $('soundOn').checked = save.sound;
    const earned = earnedTrophies(save), carry = $('carry');
    $('noTrophy').hidden = earned.length > 0;
    $('carryRow').hidden = !earned.length;
    carry.replaceChildren(new Option(t('nothing'), ''), ...earned.map(id => new Option(trophyText(id), id)));
    carry.value = earned.includes(save.trophy) ? save.trophy : '';
    knight.trophy = carry.value || null;
  };

  // The game waits while the menu covers it.
  $('bossBtn').onclick = () => { $('leaveFight').hidden = !boss.active; scene.scene.pause(); sound.hold(true); draw(); open(panel); };
  panel.addEventListener('close', () => { scene.scene.resume(); sound.hold(false); });
  panel.onclick = e => { if (e.target === panel) panel.close(); }; // a tap outside
  $('closePanel').onclick = () => panel.close();
  $('leaveFight').onclick = () => { panel.close(); leave(); };
  for (const r of options.diff) r.onchange = () => { keep({ difficulty: options.diff.value }); draw(); };
  $('carry').onchange = e => { keep({ trophy: e.target.value || null }); draw(); };
  $('soundOn').onchange = e => { keep({ sound: e.target.checked }); sound.setOn(save.sound); };
  $('lang').onclick = () => { keep({ lang: LANGS[(LANGS.indexOf(getLang()) + 1) % LANGS.length] }); draw(); };

  // Photosensitivity: flash codes become a steady lamp plus a symbol (boss 05).
  const flashes = $('reduceFlashes');
  flashes.checked = (() => { try { return store.getItem('ak.reduceFlashes') === '1'; } catch { return false; } })();
  boss.reduceFlashes = flashes.checked;
  flashes.onchange = () => { boss.reduceFlashes = flashes.checked; try { store.setItem('ak.reduceFlashes', flashes.checked ? '1' : '0'); } catch {} };

  /* ---- result ---- */
  const leave = () => { result.close(); boss.stop(); };
  $('retry').onclick = () => { result.close(); boss.retry(); };
  $('leave').onclick = leave;
  result.addEventListener('cancel', e => { e.preventDefault(); leave(); }); // Esc

  const showWin = r => {
    const won = recordWin(save, r.id, r.difficulty, r);
    keep({ ...won.save, tutorialDone: save.tutorialDone || r.id === 'dummy' });
    const next = nextBoss(save, ORDER);
    $('resSub').textContent = t('won', { name: r.name, time: clock(r.ms) });
    $('resStats').textContent = t('stats', { rank: rankOf(r.hits), hits: r.hits, perfects: r.perfects });
    $('resNote').textContent = won.trophy ? t('trophy', { what: trophyText(r.id) })
      : won.newTime ? t('newTime') : won.newRank ? t('newRank') : next ? '' : t('allDone');
    $('next').hidden = !next;
    if (next) { $('next').textContent = t('next', { name: bossName(byId(next)) }); $('next').onclick = () => { result.close(); fight(next); }; }
    $('retry').textContent = t('again');
  };
  const showLoss = r => {
    const lost = recordLoss(save, r.id, r.pct);
    keep(lost.save);
    $('resSub').textContent = t('lost', { name: r.name, pct: r.pct });
    $('resStats').textContent = lost.closest ? t('closest') : '';
    $('resNote').textContent = tip(r.id, triesOf(save, r.id));
    $('next').hidden = true;
    $('retry').textContent = t('retry');
  };
  scene.events.on('bossResult', r => {
    sound.music(0);
    if (!r) { result.close(); return; }
    sound.play(r.kind);
    result.className = r.kind;
    $('resTitle').textContent = t(r.kind);
    (r.kind === 'win' ? showWin : showLoss)(r);
    draw();
    for (const id of ['resStats', 'resNote']) $(id).hidden = !$(id).textContent;
    $('retry').classList.toggle('main', $('next').hidden);
    if (panel.open) panel.close();
    open(result);
    ($('next').hidden ? $('retry') : $('next')).focus();
  });

  draw();
  title.hidden = false;
  bindFullscreen();
}
