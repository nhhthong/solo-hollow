// Phaser side of a boss fight: feeds the pure sim (fight.js) with the knight, turns its events into effects, and draws
// it each frame through its parts: sprite art where the boss has it, greybox shapes otherwise, HUD, effects on the knight.
import { createFight, tick, snapshot, damageBoss } from '../fight.js';
import { byId } from '../defs/index.js';
import { Backdrop } from '../../backdrop.js';
import { bossName } from '../../lang.js';
import { BossArt } from './bossArt.js';
import { BossHud } from './bossHud.js';
import { KnightFx } from './knightFx.js';
import { FireflyView } from './fireflyView.js';
import { HitboxOverlay, bindDevKeys } from './devTools.js';
import { drawBody, drawStars, drawShadow, drawEnt, drawRain, drawDiveLine, drawGlint } from './greybox.js';
import { glintAt } from '../art/index.js';

const DEPTH = { boss: 4.8, ents: 6, blind: 23, debug: 25 };
/** Bosses that need a layer of their own (darkness and lights), by def.look.body. */
const OVERLAYS = { firefly: FireflyView };
/** Camera shake per fight event: [ms, intensity]. */
const SHAKES = { wallHit: [140, 0.004], land: [140, 0.004], transform: [400, 0.006], cut: [100, 0.003], slam: [140, 0.005] };

export class BossArena {
  constructor(scene, knight, { dev = false } = {}) {
    this.scene = scene;
    this.knight = knight;
    this.fight = null;
    this.pending = null; // the fight waiting for its art
    this.result = null;
    this.reduceFlashes = false; // flash codes as a steady lamp + symbol (settings checkbox)
    this.timescale = 1;
    this.flashUntil = 0;
    this.lockUntil = 0;
    this.glintUntil = 0;
    this.g = scene.add.graphics().setDepth(DEPTH.boss);
    this.ge = scene.add.graphics().setDepth(DEPTH.ents);
    this.hitboxes = new HitboxOverlay(scene, DEPTH.debug);
    this.knightFx = new KnightFx(scene, DEPTH.blind);
    this.hud = new BossHud(scene);
    this.art = new BossArt(scene, DEPTH);
    this.overlay = null;
    scene.events.on('playerDead', () => this.finish('lose'));
    scene.events.on('cue', type => { if (type === 'hurt') this.stats.hits++; if (type === 'perfect') this.stats.perfects++; });
    this.stats = { hits: 0, perfects: 0 }; // of this fight, for the result screen
    if (dev) bindDevKeys(this);
  }

  get active() { return !!this.fight; }
  /** The boss is holding the knight (a grab). */
  get holding() { return !!this.fight?.hold; }
  /** How the fight slows the knight ({ speed, jump }), if it does. */
  get slow() { return this.fight?.slow; }

  /** Start (or restart) a fight, after loading the boss's art if this is its first one. The last call wins. */
  start(id, difficulty = 'hard', seed = Date.now() % 100000) {
    const def = byId(id), { load } = this.scene;
    if (!def) return false;
    BossArt.queue(this.scene, id);
    Backdrop.queue(this.scene, id);
    if (!load.list.size && !load.isLoading()) { this.begin(def, difficulty, seed); return true; }
    if (this.active) this.stop(); // don't let the old boss hit behind the loading bar
    const begin = this.pending = () => { if (this.pending === begin) this.begin(def, difficulty, seed); };
    load.once('complete', begin);
    if (!load.isLoading()) load.start();
    return true;
  }

  /** The whole room is the arena and the camera keeps following the knight (D-35). */
  begin(def, difficulty, seed) {
    const { id } = def;
    this.pending = null;
    this.id = id; this.difficulty = difficulty;
    this.fight = createFight(def, { seed, difficulty });
    this.result = null;
    this.stats = { hits: 0, perfects: 0 };
    this.setOverlay(OVERLAYS[def.look?.body]);
    this.art.select(id);
    this.hud.show(bossName(def));
    this.knight.reset(500);
    this.scene.followKnight();
    this.scene.events.emit('bossStart', { id, difficulty });
  }

  /** Leave the fight and give the room back. */
  stop() {
    const sc = this.scene, k = this.knight;
    this.fight = null; this.result = null; this.pending = null;
    this.setOverlay(null);
    this.g.clear(); this.ge.clear(); this.hitboxes.g.clear();
    this.art.select(null);
    this.hud.hide();
    sc.followKnight();
    if (k.hp <= 0) k.reset(k.x);
    k.clearEffects(); this.knightFx.clear(); // leaving the fight stops bleeding and poison
    sc.events.emit('bossResult', null);
  }

  retry() { return this.start(this.id, this.difficulty); }

  setOverlay(View) {
    this.overlay?.destroy();
    this.overlay = View ? new View(this) : null;
  }

  finish(kind) {
    if (!this.fight || this.result) return;
    this.result = kind;
    const { def, boss, t: ms } = this.fight;
    const result = { kind, id: this.id, difficulty: this.difficulty, name: bossName(def), ms, ...this.stats, pct: Math.ceil((100 * boss.hp) / boss.maxHp) };
    this.scene.time.delayedCall(kind === 'win' ? 1500 : 1200, () => {
      if (this.result === kind) this.scene.events.emit('bossResult', result);
    });
  }

  /** One frame, after the knight's step. dt: ms on the game clock. */
  update(dt) {
    const f = this.fight, k = this.knight;
    if (!f) return;
    if (this.result !== 'lose') {
      const events = tick(f, dt, { player: k.simView(), spears: k.spears(), swingId: k.swingId, power: k.power, hitPlayer: hit => k.hitResult(hit) });
      for (const e of events) this.onEvent(e);
      if (f.boss.state === 'dead') this.finish('win');
      if (f.hold) k.pinTo(f.hold.x, f.hold.y);
    }
    this.draw();
  }

  onEvent(e) {
    const gt = this.scene.gt, shake = SHAKES[e.type];
    if (shake) this.scene.cameras.main.shake(...shake);
    if (e.type === 'powerHit') this.knight.spendPower();
    this.scene.events.emit('cue', 'boss', e);
    if (e.type === 'bossHit') {
      this.flashUntil = gt + 30; // plus the freeze of the hit (juice.js)
      this.hud.hit((100 * (e.dmg ?? 10)) / this.fight.boss.maxHp);
    }
    if (e.type === 'lock') this.lockUntil = gt + 200;
    if (e.type === 'glint') this.glintUntil = gt + 160;
    if (e.type === 'dead') this.finish('win');
    if (e.type === 'healPlayer') this.knight.heal(e.amt); // firefly S4: a lure broken in time
    this.art.playEvent(e.type, this.fight.boss, this.fight.arena.groundY, this.knight.x);
  }

  draw() {
    const f = this.fight, s = snapshot(f), art = this.art, look = f.def.look ?? {}, gt = this.scene.gt;
    this.g.clear(); this.ge.clear();
    const p = {
      gt, g: this.g, ge: this.ge, fight: f, look, overlay: this.overlay, lockUntil: this.lockUntil, glintUntil: this.glintUntil,
      color: look.phaseColors?.[s.phase - 1] ?? look.color ?? 0x7a6a8a, accent: look.accent ?? 0xd0c0e0,
    };
    const alpha = this.bodyAlpha(s);
    if (alpha > 0) {
      const flash = gt < this.flashUntil || (s.state === 'transform' && !art.active && Math.floor(gt / 90) % 2); // art: its transform anim + a gold glow instead
      if (f.def.shadow) drawShadow(p, s.x, s.y, alpha);
      if (art.active) art.draw(f, s, { alpha, flash, deadAt: this.deadAt });
      else drawBody(p, s, alpha, flash);
      const glint = art.active && gt < this.glintUntil && glintAt(this.id);
      if (glint) drawGlint(this.ge, s.x + s.facing * glint.x, s.y + glint.y);
      if (s.state === 'stagger' || s.flags.stunned) drawStars(p, s);
    }
    if (alpha <= 0 || !art.active) art.hideBody();
    for (const e of f.ents) {
      if (e.attached && (e.kind === 'hitbox' || (art.active && e.kind !== 'cone'))) continue; // with art the sprite shows the hit; a cone is an effect area
      const drawn = art.drawEnt(e); // the overlay may add its light to a sprite
      if (drawn || this.overlay?.owns(e)) continue;
      drawEnt(p, e, s);
    }
    art.sweep();
    if (s.flags.rain) drawRain(p);
    this.overlay?.draw(f, s);
    drawDiveLine(p);
    this.knightFx.draw(this.knight, art);
    this.hud.draw(s);
    this.hitboxes.draw(f, this.knight);
  }

  /** 1, 0 while hidden, fading out once dead (with art: after its death anim). */
  bodyAlpha(s) {
    if (s.state !== 'dead') { this.deadAt = null; return s.hidden ? 0 : 1; }
    this.deadAt ??= this.fight.t;
    return Math.max(0, Math.min(1, 1 - (this.fight.t - this.deadAt - (this.art.active ? 1100 : 0)) / 900));
  }

  setTimescale(v) {
    this.timescale = Math.max(0.25, Math.min(2, v));
    this.scene.physics.world.timeScale = 1 / this.timescale;
    this.scene.anims.globalTimeScale = this.timescale;
  }

  /** Test hook: damage the boss directly. */
  hurt(amount) { return this.fight ? damageBoss(this.fight, amount, { raw: true }) : 0; }

  snapshot() {
    return this.fight ? { ...snapshot(this.fight), offscreen: this.hud.offscreen, result: this.result, difficulty: this.difficulty, debug: this.hitboxes.on, timescale: this.timescale } : null;
  }
}
