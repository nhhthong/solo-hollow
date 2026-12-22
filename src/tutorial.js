// First fight: the straw dummy teaches one move at a time. It can't die, and neither can the knight, until every move was used.
import { t } from './lang.js';

const COARSE = globalThis.matchMedia?.('(pointer: coarse)').matches;
const STEPS = ['hMove', 'hStab', 'hBlock', 'hRiposte', 'hFinish'];

export class Tutorial {
  /** el: the hint line over the canvas. */
  constructor(scene, el) {
    this.scene = scene;
    this.el = el;
    this.step = -1; // not running
    scene.events.on('cue', (type, e) => {
      if (type === 'swing' && e.mode === 'flurry') this.done('hStab');
      if (type === 'perfect') this.done('hBlock');
      if (type === 'boss' && e.type === 'powerHit') this.done('hRiposte');
      if (type === 'boss' && e.type === 'bossHit') this.keepAlive();
    });
    scene.events.on('postupdate', (time, delta) => this.watch(delta));
  }

  get running() { return this.step >= 0; }

  start() {
    this.fight = this.scene.boss.fight;
    this.fight.done = [75, 50, 25]; // no phase changes
    this.ran = 0; // ms
    this.go(0);
  }
  stop() { this.go(-1); }

  go(step) {
    this.step = step;
    this.el.hidden = !this.running;
    this.show();
  }
  /** Also after a language change. */
  show() {
    const key = STEPS[this.step];
    if (key) this.el.textContent = t(COARSE && ['hMove', 'hStab', 'hBlock'].includes(key) ? `${key}T` : key);
  }
  done(key) { if (STEPS[this.step] === key) this.go(this.step + 1); }

  watch(delta) {
    if (!this.running) return;
    const { knight, boss } = this.scene;
    if (boss.fight !== this.fight) { this.stop(); return; }
    if (knight.state.mode === 'run' && (this.ran += delta) > 400) this.done('hMove');
    if (this.step < STEPS.indexOf('hBlock')) this.fight.idleUntil = this.fight.t + 900; // it stands still until there is a charge to block
    if (this.step < STEPS.length - 1 && knight.hp < 40) knight.heal(60);
  }
  keepAlive() {
    if (this.running && this.step < STEPS.length - 1) this.fight.boss.hp = this.fight.boss.maxHp;
  }
}
