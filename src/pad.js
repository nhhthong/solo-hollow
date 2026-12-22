// Virtual gamepad (touch): writes what the thumbs hold into `touch` (read by input.js).
import { stickInput } from './logic.js';

/** L/R/SU come from the stick, U/J/K from the buttons. release() lets go of everything (a dialog covers the pad). */
export function createPad() {
  const touch = { L: false, R: false, SU: false, U: false, J: false, K: false };
  const lets = [];

  for (const [id, k] of [['bU', 'U'], ['bJ', 'J'], ['bK', 'K']]) {
    const b = document.getElementById(id);
    const set = on => { touch[k] = on; b.classList.toggle('on', on); };
    b.addEventListener('pointerdown', e => { e.preventDefault(); set(true); });
    for (const ev of ['pointerup', 'pointerleave', 'pointercancel']) b.addEventListener(ev, e => { e.preventDefault(); set(false); });
    b.addEventListener('contextmenu', e => e.preventDefault());
    lets.push(() => set(false));
  }

  const stick = document.getElementById('stick'), knob = document.getElementById('knob');
  let active = null, box = null; // box: measured once per drag, so moving the thumb never forces a layout
  const show = s => {
    touch.L = s.left; touch.R = s.right; touch.SU = s.up;
    stick.classList.toggle('l', s.left); stick.classList.toggle('r', s.right); stick.classList.toggle('u', s.up);
    knob.style.transform = s.kx || s.ky ? `translate(${s.kx}px, ${s.ky}px)` : '';
  };
  const apply = e => show(stickInput(e.clientX - (box.left + box.width / 2), e.clientY - (box.top + box.height / 2), box.width * 0.36));
  const reset = () => { active = null; stick.classList.remove('on'); show({ left: false, right: false, up: false, kx: 0, ky: 0 }); };
  stick.addEventListener('pointerdown', e => {
    e.preventDefault(); active = e.pointerId; box = stick.getBoundingClientRect(); stick.classList.add('on');
    try { stick.setPointerCapture(e.pointerId); } catch {}
    apply(e);
  });
  window.addEventListener('pointermove', e => { if (e.pointerId === active) apply(e); });
  for (const ev of ['pointerup', 'pointercancel']) window.addEventListener(ev, e => { if (e.pointerId === active) reset(); });
  lets.push(reset);

  return { touch, release: () => lets.forEach(f => f()) };
}
