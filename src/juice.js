// Game feel: what a moment of the fight looks, sounds and feels like. Listens to the scene's 'cue' events and never
// changes the rules. Freezes are part of the game clock (rate), so the knight, the boss and physics stop together.
import { t } from './lang.js';
import { Lights } from './fx.js';
import { trophyOf } from './trophies.js';

const SPARK = { hit: 0xffe3b0, riposte: 0xffb040, perfect: 0xfff4d8, block: 0xd8c8a0, hurt: 0xff5a5a };
const STEEL = 0x9fc4ff; // glow of a slash with no trophy
const COARSE = globalThis.matchMedia?.('(pointer: coarse)').matches;

export class Juice {
  constructor(scene, sound) {
    this.scene = scene;
    this.sound = sound;
    this.rate = 1;      // share of this frame's time the game gets
    this.slowMs = 0;    // real ms of the freeze left
    this.slowTo = 1;
    this.lights = new Lights(scene, 6.6);
    this.feet = { get x() { return scene.knight.x; }, get y() { return scene.knight.body.bottom; } }; // of the knight: slashes move with them
    this.tip = [105, -95]; // of the last stab, from the knight's feet
    this.sparks = scene.add.particles(0, 0, 'fx', {
      frame: 3, emitting: false, speed: { min: 260, max: 900 }, lifespan: { min: 120, max: 320 }, blendMode: 'ADD',
      scaleX: { start: 0.42, end: 0.1 }, scaleY: { start: 0.05, end: 0 }, rotate: { onEmit: p => (Math.atan2(p.velocityY, p.velocityX) * 180) / Math.PI },
    }).setDepth(6.7);
    this.word = scene.add.text(0, 0, '', { fontFamily: 'Georgia, "Times New Roman", serif', fontStyle: 'bold', fontSize: '34px', color: '#fff0c8', stroke: '#4a1c14', strokeThickness: 6 })
      .setOrigin(0.5).setDepth(24).setAlpha(0);
    scene.events.on('preupdate', (time, delta) => this.clock(delta));
    scene.events.on('cue', (type, data = {}) => this[type]?.(data));
  }

  /** Before physics runs: how much of this frame the freeze takes. */
  clock(delta) {
    const cut = Math.min(this.slowMs, delta) * (1 - this.slowTo);
    this.slowMs = Math.max(0, this.slowMs - delta);
    this.rate = delta > 0 ? 1 - cut / delta : 1;
    const { scene } = this;
    scene.physics.world._elapsed -= cut; // physics counts real ms: take the frozen part back
    scene.anims.globalTimeScale = scene.boss.timescale * this.rate;
  }

  slow(ms, to = 0) { if (ms >= this.slowMs) { this.slowMs = ms; this.slowTo = to; } }
  burst(kind, n, x, y) { this.sparks.setParticleTint(SPARK[kind]); this.sparks.explode(n, x, y); }
  buzz(pattern) { if (COARSE) navigator.vibrate?.(pattern); }
  shake(ms, k) { this.scene.cameras.main.shake(ms, k); }

  say(text, x, y) {
    this.scene.tweens.killTweensOf(this.word);
    this.word.setText(text).setPosition(x, y).setAlpha(1).setScale(1.25);
    this.scene.tweens.add({ targets: this.word, y: y - 46, scale: 1, alpha: { value: 0, delay: 380, duration: 320 }, duration: 260, ease: 'Cubic.easeOut' });
  }

  /** Where the last stab ends, where hits flash. */
  get hitAt() { const { x, y } = this.feet; return [x + this.tip[0], y + this.tip[1]]; }
  /** Reduce flashes: keep the shapes, take most of the light away. */
  light(name, o) { this.lights.add(name, { ...o, alpha: (o.alpha ?? 1) * (this.scene.boss.reduceFlashes ? 0.35 : 1) }); }
  /** Colour of the spear's light: gold for a strong stab, else of the trophy carried. */
  glow() { const k = this.scene.knight; return k.power > 1 ? SPARK.riposte : trophyOf(k.trophy).color ?? STEEL; }

  /** A stab hits: crossed rays, a burst and sparks. big: a riposte. */
  impact(big) {
    const [x, y] = this.hitAt, k = big ? 1.9 : 1, color = big ? SPARK.riposte : this.glow(), ms = big ? 320 : 170;
    this.light('star', { x, y, w: 300 * k, angle: 15 + Math.random() * 60, ms });
    this.light('burst', { x, y, w: 200 * k, angle: Math.random() * 360, color, ms: ms * 1.2, from: [0.4, 0.4] });
    this.light('star', { x, y, w: 240 * k, color, ms: ms * 0.8, from: [1, 1], to: [0.3, 0.3] });
    this.burst(big ? 'riposte' : 'hit', big ? 30 : 10, x, y);
    if (!big) return;
    this.light('ray', { x, y, w: 1300, h: 60, ms: 260, from: [0.5, 1], to: [1, 0.1] });
  }

  /* ---- the knight ---- */
  swing() { this.sound.play('swing'); }
  /** The crescent in front of the knight; the second of a chain sweeps back up. */
  slash({ facing, second }) {
    const on = this.feet, color = this.glow(), k = this.scene.knight.power > 1 ? 1.35 : 1;
    const arc = { on, x: facing * 92 * k, y: -88, angle: facing * (second ? -14 : 10), flipX: facing < 0, flipY: second };
    this.tip = [facing * 118, -95];
    this.light('crescent', { ...arc, w: 150 * k, h: 250 * k, color, ms: 210, from: [0.5, 0.75], to: [1.1, 1.05] });
    this.light('edge', { ...arc, x: arc.x + facing * 20 * k, w: 64 * k, h: 235 * k, ms: 170, from: [1.3, 0.7], to: [0.4, 1.1] });
    this.light('streaks', { ...arc, x: arc.x - facing * 26, w: 170 * k, h: 220 * k, color, alpha: 0.8, ms: 240, from: [0.4, 0.8] });
  }
  /** One stab of the flurry: a lance of light along its line. */
  stab({ facing, line: { x0, y0, x1, y1 } }) {
    const on = this.feet, color = this.glow(), angle = (Math.atan2(y1 - y0, x1 - x0) * 180) / Math.PI;
    const ray = { on, x: (x0 + x1) / 2 + facing * 20, y: (y0 + y1) / 2, angle };
    this.tip = [x1, y1];
    this.light('ray', { ...ray, w: 330, h: 74, color, ms: 170, from: [0.4, 1], to: [1.1, 0.4] });
    this.light('ray', { ...ray, w: 270, h: 26, ms: 130, from: [0.5, 1], to: [1.15, 0.3] });
    this.light('star', { on, x: x1, y: y1, w: 110, ms: 120 });
  }
  jump() { this.sound.play('jump'); }
  land() { this.sound.play('land'); }
  blocked() { this.sound.play('block'); this.burst('block', 6, ...this.shield()); this.slow(30); }
  hurt() { this.sound.play('hurt'); this.burst('hurt', 10, this.scene.knight.x, this.scene.knight.body.center.y); this.slow(70); this.buzz(40); }
  guardBreak() { this.sound.play('guardBreak'); this.slow(110); this.buzz([30, 30, 60]); }
  perfect() {
    const [x, y] = this.shield();
    this.sound.play('perfect'); this.burst('perfect', 22, x, y); this.slow(120); this.buzz(20);
    this.light('star', { x, y, w: 420, ms: 260, from: [1, 1], to: [0.2, 0.2] });
    this.light('ray', { x, y, w: 900, h: 46, color: SPARK.riposte, ms: 240, from: [0.4, 1], to: [1, 0.1] });
    this.say(t('perfect'), this.scene.knight.x, this.scene.knight.body.top - 50);
  }
  lamp() { this.sound.play('lamp'); this.slow(400, 0.15); this.say(t('lamp'), this.scene.knight.x, this.scene.knight.body.top - 50); }
  shield() { const k = this.scene.knight; return [k.x + k.state.facing * 48, k.body.center.y]; }

  /* ---- the boss: cue 'boss' carries the sim's events (fight.js) ---- */
  boss(e) {
    if (e.type === 'telegraph') this.sound.play(`tele_${e.kind}`);
    else if (e.type === 'spearHit') { this.sound.play('hit'); this.impact(false); this.slow(45); }
    else if (e.type === 'powerHit') {
      this.sound.play('riposte'); this.impact(true); this.slow(130); this.shake(160, 0.006);
      this.say(Math.round(e.dmg), this.hitAt[0], this.hitAt[1] - 70);
    } else if (e.type === 'entBroken') this.sound.play('break');
    else if (e.type === 'land' || e.type === 'slam' || e.type === 'wallHit') this.sound.play('slam');
    else if (e.type === 'blink') this.light('ray', { x: (e.x0 + e.x1) / 2, y: (e.y0 + e.y1) / 2 - 90, w: Math.hypot(e.x1 - e.x0, e.y1 - e.y0) * 1.15, h: 120, angle: (Math.atan2(e.y1 - e.y0, e.x1 - e.x0) * 180) / Math.PI, color: STEEL, ms: 260, from: [0.8, 1], to: [1, 0.15] });
    else if (e.type === 'transform') { this.sound.play('roar'); this.sound.music(e.phase); }
    else if (e.type === 'dead') { this.sound.play('riposte'); this.slow(900, 0.25); this.shake(500, 0.008); this.impact(true); }
  }

  update(ms) {
    this.sound.update();
    this.lights.update(ms);
  }
}
