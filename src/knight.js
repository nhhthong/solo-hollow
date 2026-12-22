// The knight on the stage: sprite, state machine (logic.js step), HP, guard and spear, driven once per frame.
import {
  CONFIG, SHEETS, ANIMS, GUARD, COMBO, FLURRY_MS, flurryBox, initialState, step, applyDamage, newCombat, resolveHit,
  guardStep, dotDamage, activeDots, activeFx, confuseInput, knightSlow,
} from './logic.js';
import { Swing, isSwing } from './swing.js';

const DEPTH = 5;

export class Knight {
  static preload(scene) {
    for (const n of SHEETS) {
      scene.load.spritesheet(n, `assets/${n}.webp`, { frameWidth: CONFIG.frame.width, frameHeight: CONFIG.frame.height });
    }
  }

  /** hud: { reset(hp), hit(dmg, blocked), update(hp) } (KnightHud). */
  constructor(scene, hud, { x, hp }) {
    this.scene = scene;
    this.hud = hud;
    for (const [key, a] of Object.entries(ANIMS)) {
      scene.anims.create({
        key,
        frames: scene.anims.generateFrameNumbers(a.sheet, { start: a.start, end: a.end }),
        frameRate: a.rate,
        repeat: a.repeat,
      });
    }
    const p = this.sprite = scene.physics.add.sprite(x, 400, 'idle', 0).setScale(CONFIG.scale).setDepth(DEPTH);
    const b = CONFIG.body;
    p.body.setSize(b.width, b.height).setOffset(b.offsetX, b.offsetY);
    p.setCollideWorldBounds(true);

    this.shadow = scene.add.ellipse(p.x, CONFIG.groundY, 90, 14, 0x000000, 0.4).setDepth(DEPTH - 0.1);
    this.guardG = scene.add.graphics().setDepth(DEPTH + 0.2);
    this.stabG = scene.add.graphics().setDepth(DEPTH + 0.1); // flurry streaks
    this.guardAlpha = 0;

    this.state = initialState();
    this.animDone = false;
    p.on('animationcomplete', () => { this.animDone = true; });
    p.play('idle');

    this.hp = hp;
    this.combat = newCombat();   // i-frames and the "bị khống chế" lock; hp lives in this.hp
    this.swing = new Swing();
    this.god = false;            // dev: takes no damage
    this.frameSpears = [];       // what hit this frame (read after the frame, e.g. by tests)
    this.feet = null;            // body bottom − sprite y, for pinning during a grab
  }

  get body() { return this.sprite.body; }
  get x() { return this.sprite.x; }
  get swingId() { return this.swing.id; }

  /** Take a hit (test hook now, enemies later). */
  damage(amount) {
    const before = this.hp;
    this.hp = applyDamage(this.hp, amount, this.state.mode);
    if (this.hp < before) {
      this.sprite.setTintFill(0xffffff);
      this.scene.time.delayedCall(70, () => this.sprite.clearTint());
      this.scene.cameras.main.shake(120, 0.004);
      this.hud.hit(before - this.hp, this.state.mode === 'blockHold');
    }
    this.hud.update(this.hp);
    return this.hp;
  }

  /** A boss hit (see resolveHit in logic.js). Returns true when it landed. */
  hit(hit) { return this.hitResult(hit).applied; }

  /** Same as hit(), but returns resolveHit's { applied, blocked, dmg, pc }. */
  hitResult(hit) {
    const p = this.sprite, now = this.scene.gt;
    const pc = { ...this.combat, hp: this.hp, x: p.x, facing: this.state.facing, mode: this.state.mode, god: this.god };
    const r = resolveHit(pc, hit, now);
    if (!r.applied) return r;
    const { hp, ...combat } = r.pc;
    this.combat = combat;
    if (r.dmg > 0) {
      this.hp = hp;
      p.setTintFill(r.blocked ? 0xffe9a0 : 0xffffff);
      this.scene.time.delayedCall(70, () => p.clearTint());
      this.scene.cameras.main.shake(120, r.blocked ? 0.002 : 0.005);
      this.hud.hit(r.dmg, r.blocked);
      this.hud.update(this.hp);
    }
    if (r.guardBreak) { // guard broken: red flash, harder shake
      p.setTintFill(0xff4040);
      this.scene.time.delayedCall(140, () => p.clearTint());
      this.scene.cameras.main.shake(220, 0.008);
      this.scene.events.emit('guardBreak');
    }
    if (this.hp <= 0) this.scene.events.emit('playerDead');
    return r;
  }

  /** Spear rect this frame, or null (prev swing time makes slow frames still count). */
  spear() { return this.spears()[0]?.box ?? null; }

  /** Every spear hit this frame as { box, id }: one for a swing, one per stab of the flurry (ids are unique per stab). */
  spears() {
    const p = this.sprite;
    return this.swing.spears(this.state.mode, p.x, p.body.bottom, this.state.facing, this.scene.gt);
  }

  /** What the boss-fight sim sees of the knight. */
  simView() {
    const b = this.body;
    return {
      x: b.center.x, left: b.left, right: b.right, top: b.top, bottom: b.bottom,
      vx: b.velocity.x, onGround: b.blocked.down, mode: this.state.mode, facing: this.state.facing,
      fx: activeFx(this.combat, this.scene.gt),
    };
  }

  /** Hold the knight with their feet at (x, bottom): a grab. */
  pinTo(x, bottom) {
    this.feet ??= this.body.bottom - this.sprite.y;
    this.body.reset(x, bottom - this.feet);
  }

  /** Full HP, no i-frames, standing at x (fight start and retry). */
  reset(x) {
    const p = this.sprite;
    this.hp = CONFIG.maxHp;
    this.hud.reset(this.hp);
    this.combat = newCombat();
    this.guardAlpha = 0;
    this.state = initialState();
    this.swing.reset();
    p.body.reset(x, p.y);
    p.setAngle(0).setAlpha(1).clearTint().setFlipX(false);
    this.animDone = false;
    p.play('idle');
    this.hud.update(this.hp);
  }

  heal(amount) {
    this.hp = Math.min(CONFIG.maxHp, this.hp + amount);
    this.hud.update(this.hp);
  }

  /** Stop every status effect (damage over time, blind, mark…). */
  clearEffects() { this.combat.dots = {}; this.combat.fx = {}; }

  /** Move, block and swing for one frame. ms: game time; held: the boss has grabbed them; slow: { speed, jump } or null. */
  update(input, ms, { held, slow }) {
    const p = this.sprite, prev = this.state, c = this.combat, gt = this.scene.gt;
    const hurt = held ? { vx: 0, vy: null } : gt < c.hurtUntil ? c.hurt : null;
    const fx = activeFx(this.combat, gt);
    this.combat = guardStep(this.combat, gt, ms); // shield stamina refills
    if (prev.mode === 'flurry' && gt - this.swing.start >= FLURRY_MS) this.animDone = true; // its anim loops: timed
    const swinging = isSwing(prev.mode);
    const { attack, flurry } = this.swing.press(input.attack, { swinging, done: this.animDone }, gt);
    const next = step(prev, confuseInput({ ...input, attack }, fx.includes('confuse')), {
      onGround: p.body.blocked.down,
      vy: p.body.velocity.y,
      animDone: this.animDone,
      flurry,
      hurt,
      grabbed: held,
      stunned: gt < this.combat.stunUntil,
      guardBroken: this.combat.guardBroken,
      dead: this.hp <= 0,
      slow: knightSlow(slow, fx), // mud (horsefly S7), numb (wasp S7)
    });
    if (hurt && hurt.vy !== null) this.combat.hurt = { ...hurt, vy: null }; // launch once, then gravity
    p.setVelocityX(next.vx);
    if (next.vy !== null) p.setVelocityY(next.vy);
    p.setFlipX(next.facing < 0);

    const started = next.mode !== prev.mode || (swinging && this.animDone && isSwing(next.mode)); // a new mode, or a chained swing
    if (started) {
      this.animDone = false;
      p.play(next.mode);
      if (isSwing(next.mode)) this.swing.begin(next.mode, gt);
    }
    this.state = next;
    p.setAlpha(gt < c.iUntil && next.mode !== 'dead' ? (Math.floor(gt / 80) % 2 ? 0.35 : 1) : 1);
  }

  /** After the boss's turn: bleed / poison (D-7), shadow, guard bar and streaks, then close the frame. */
  lateUpdate(ms) {
    const p = this.sprite, gt = this.scene.gt;
    const bleed = this.hp > 0 ? dotDamage({ ...this.combat, god: this.god }, gt, ms) : 0;
    if (bleed > 0) {
      this.hp = Math.max(0, this.hp - bleed);
      this.hud.update(this.hp);
      if (this.hp <= 0) this.scene.events.emit('playerDead');
    }
    this.shadow.setPosition(p.x, p.body.bottom).setAlpha(p.body.blocked.down ? 0.4 : 0);
    this.drawGuard(ms);
    this.drawStabs();
    this.frameSpears = this.spears();
    this.swing.endFrame(this.state.mode, gt);
  }

  /** Flurry streaks: a white line along each stab's fan angle, fading out after it. */
  drawStabs() {
    const g = this.stabG; g.clear();
    if (this.state.mode !== 'flurry') return;
    const p = this.sprite, ms = this.scene.gt - this.swing.start, fl = COMBO.flurry;
    for (let i = 0; i < fl.stabs; i++) {
      const t0 = fl.startMs + i * fl.stabMs, k = 1 - (ms - t0) / (fl.stabMs * 1.6);
      if (ms < t0 || k <= 0) continue;
      const { x0, y0, x1, y1 } = flurryBox(p.x, p.body.bottom, this.state.facing, i).line;
      g.lineStyle(9, 0xfff4d8, 0.25 * k).lineBetween(x0, y0, x1, y1);
      g.lineStyle(3, 0xffffff, 0.9 * k).lineBetween(x0, y0, x1, y1);
    }
  }

  /**
   * Guard bar: thin, tapered at both ends, over the knight's head, shrinking to its centre as the guard drains.
   * White while the shield still holds; red while broken (refilling, no blocking). Fades out once full.
   */
  drawGuard(ms) {
    const g = this.guardG, c = this.combat, p = this.sprite;
    const frac = Math.max(0, Math.min(1, c.guard / GUARD.max));
    const blocking = this.state.mode === 'blockIn' || this.state.mode === 'blockHold';
    const show = c.guardBroken || frac < 1 || blocking;
    this.guardAlpha = Math.max(0, Math.min(1, this.guardAlpha + (show ? 1 : -1) * ms / (show ? 120 : 450)));
    g.clear();
    if (this.guardAlpha <= 0 || this.hp <= 0) return;
    const cx = p.body.center.x, cy = p.body.top - 22, full = 120, a = this.guardAlpha;
    const shape = (w, h, color, alpha) => {
      if (w < 1) return;
      const t = Math.min(w / 2, 18), x0 = cx - w / 2, x1 = cx + w / 2;
      g.fillStyle(color, alpha).fillPoints([{ x: x0, y: cy }, { x: x0 + t, y: cy - h / 2 }, { x: x1 - t, y: cy - h / 2 },
        { x: x1, y: cy }, { x: x1 - t, y: cy + h / 2 }, { x: x0 + t, y: cy + h / 2 }], true);
    };
    shape(full + 4, 7, 0x0b0710, 0.45 * a); // track
    const color = c.guardBroken ? 0xe8283c : 0xf6f2ea;
    const hitK = Math.max(0, 1 - (this.scene.gt - c.guardAt) / 160); // a blocked hit flashes the bar
    shape(full * frac + 6, 9, color, (0.18 + 0.3 * hitK) * a); // soft glow
    shape(full * frac, 5, color, a);
  }

  snapshot() {
    const p = this.sprite, c = this.combat, gt = this.scene.gt;
    return {
      x: p.x, y: p.y,
      vx: p.body.velocity.x, vy: p.body.velocity.y,
      onGround: p.body.blocked.down,
      bodyLeft: p.body.left, bodyRight: p.body.right, bodyBottom: p.body.bottom,
      mode: this.state.mode,
      anim: p.anims.currentAnim?.key ?? null,
      frame: p.anims.currentFrame?.index ?? null,
      texture: p.texture.key,
      flipX: p.flipX,
      scaleX: p.scaleX, scaleY: p.scaleY,
      displayWidth: p.displayWidth, displayHeight: p.displayHeight,
      hp: this.hp,
      guard: c.guard, guardBroken: c.guardBroken, stunned: gt < c.stunUntil,
      iframes: gt < c.iUntil, dots: activeDots(c, gt), fx: activeFx(c, gt), hurt: this.state.mode === 'hurt', alpha: p.alpha,
      swingId: this.swing.id, combo: this.swing.combo, spear: this.spear(), spears: this.spears().length, god: this.god,
    };
  }
}
