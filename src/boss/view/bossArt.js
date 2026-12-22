// Sprite art of a boss that has it (../art/): the body with its glow, and FX sprites that follow entities.
import { teleColor } from '../bossLogic.js';
import { currentStep } from '../sim.js';
import { BOSS_ART, artPath, pickAnim, animConfigs, fxConfigs, entArt, eventFx, phaseTint } from '../art/index.js';

/** y to draw an FX sprite at: its origin sits on the entity's bottom (ground FX), top (hanging FX) or centre. */
const fxY = (e, m) => (m.originY > 0.6 ? e.y + e.h / 2 : m.originY < 0.3 ? e.y - e.h / 2 : e.y);

export class BossArt {
  /** The manifests only (README §2.2); a boss's sheets load when its fight starts. */
  static preload(scene) {
    for (const id of BOSS_ART) scene.load.json(`boss.${id}.manifest`, artPath(id, 'manifest.json'));
  }

  /** Queue boss `id`'s sheets, unless they are there already or it has no art. */
  static queue(scene, id) {
    const m = scene.cache.json.get(`boss.${id}.manifest`);
    if (!m) return;
    const sheet = (name, { frameWidth, frameHeight }) => {
      const key = `boss.${id}.${name}`;
      if (!scene.textures.exists(key)) scene.load.spritesheet(key, artPath(id, `${name}.webp`), { frameWidth, frameHeight });
    };
    for (const name of Object.keys(m.sheets)) sheet(name, m);
    for (const [name, fx] of Object.entries(m.fx ?? {})) sheet(`fx_${name}`, fx);
  }

  /** depth: { boss, ents } */
  constructor(scene, depth) {
    this.scene = scene;
    this.entsDepth = depth.ents;
    this.glow = scene.add.sprite(0, 0, '__DEFAULT').setDepth(depth.boss - 0.01).setVisible(false).setBlendMode('ADD');
    this.sprite = scene.add.sprite(0, 0, '__DEFAULT').setDepth(depth.boss).setVisible(false);
    this.fxSprites = new Map(); // entity -> its sprite
    this.oneShots = new Set();
    this.seen = new Set();      // entities drawn this frame
    this.manifest = null;       // of the current boss; null: it has no art
    this.manifests = {};        // of every boss whose art has loaded
  }

  /** Is the current boss drawn with sprites? */
  get active() { return !!this.manifest; }

  /** Switch to boss `id` (null: none). */
  select(id) {
    this.id = id;
    if (id && !this.manifests[id]) this.buildAnims(id);
    this.manifest = this.manifests[id] ?? null;
    this.clearFx();
    this.memo = { x: null, skill: null, held: false, anim: null };
    this.hideBody();
    this.sprite.anims.stop();
    if (this.manifest) this.sprite.setOrigin(this.manifest.originX, this.manifest.originY);
  }

  hideBody() { this.sprite.setVisible(false); this.glow.setVisible(false); }

  /** One-shot FX that a fight event plays, if this boss has one. b: the boss; knightX: who a body FX is thrown at. */
  playEvent(type, b, groundY, knightX) {
    const ev = this.manifest?.fx && eventFx(this.id, type), dir = knightX < b.x ? -1 : 1;
    if (!ev) return;
    if (ev.body) this.playOnce(ev.fx, b.x + (dir * b.w) / 2, b.y - b.h / 2, dir < 0);
    else this.playOnce(ev.fx, b.x, groundY);
  }

  /** What the manifest marks on the frame shown now (firefly: lamp and eyes), or undefined. */
  get mark() { return this.sprite.visible ? this.manifest?.marks?.[this.sprite.texture.key.split('.')[2]]?.[this.sprite.frame.name] : undefined; }

  /** Animations of boss `id`, once its art has loaded (manifest + sheets). */
  buildAnims(id) {
    const sc = this.scene, m = sc.cache.json.get(`boss.${id}.manifest`);
    if (!m || !Object.keys(m.sheets).every(n => sc.textures.exists(`boss.${id}.${n}`))) return;
    const fx = Object.keys(m.fx ?? {}).every(n => sc.textures.exists(`boss.${id}.fx_${n}`)) ? fxConfigs(id, m) : [];
    for (const a of [...animConfigs(id, m), ...fx]) {
      sc.anims.create({ key: a.key, frames: sc.anims.generateFrameNumbers(a.texture, { start: a.start, end: a.end }), frameRate: a.rate, repeat: a.repeat });
    }
    this.manifests[id] = fx.length ? m : { ...m, fx: undefined };
  }

  /**
   * Sprite art (art/index.js picks the anim from the state and the running step). Hit = white flash,
   * telegraph = a glow in its colour behind the body, transform = gold glow, exposed (takes extra damage) = cyan glow.
   */
  draw(f, s, { alpha, flash, deadAt }) {
    const sp = this.sprite, gl = this.glow, memo = this.memo, gt = this.scene.gt;
    if (memo.skill !== s.skill) { memo.skill = s.skill; memo.held = false; }
    if (s.hold) memo.held = true;
    const moving = memo.x !== null && Math.abs(s.x - memo.x) > 0.5;
    memo.x = s.x;
    const name = pickAnim(f.def.id, s, currentStep(f), { moving, held: memo.held, anim: memo.anim });
    memo.anim = name;
    if (!name) { this.hideBody(); return; }
    const key = `boss.${f.def.id}.${name}`;
    if (sp.anims.currentAnim?.key !== key) sp.play(key);
    // a flyer stays where it died in the sim: let its art drop to the floor (2400 px/s²) while the death anim plays
    const y = s.state === 'dead' && f.def.flying ? Math.min(f.arena.groundY, s.y + 0.0012 * (f.t - deadAt) ** 2) : s.y;
    sp.setPosition(s.x, y).setFlipX(s.facing < 0).setAlpha(alpha).setVisible(true);
    if (flash) sp.setTintFill(0xffffff);
    else sp.setTint(s.state === 'stagger' ? 0xa8a8b4 : phaseTint(f.def.id, s.phase));
    const gc = s.tele ? teleColor(s.tele) : s.state === 'transform' ? 0xffd890 : s.dmgMul > 1 ? 0x9ef0ff : null;
    if (gc === null || alpha < 1) { gl.setVisible(false); return; }
    const pulse = 0.5 + 0.5 * Math.sin(gt / 70);
    gl.setTexture(sp.texture.key, sp.frame.name).setOrigin(sp.originX, sp.originY).setPosition(s.x, s.y + 4)
      .setFlipX(sp.flipX).setScale(1.07).setTintFill(gc).setAlpha(0.45 + 0.35 * pulse).setVisible(true);
  }

  /** FX sprite for an entity (art/index.js entArt); false = no art for it, draw the greybox. */
  drawEnt(e) {
    if (!this.manifest?.fx) return false;
    const spec = entArt(this.id, e);
    if (!spec) return false;
    if (spec.hide) return true;
    this.seen.add(e);
    const key = `boss.${this.id}.fx_${spec.fx}`, m = this.manifest.fx[spec.fx];
    if (spec.tile) return this.drawTiles(e, key, m);
    let sp = this.fxSprites.get(e);
    if (!sp) { sp = this.scene.add.sprite(0, 0, key).setDepth(this.entsDepth); this.fxSprites.set(e, sp); }
    if (spec.frame !== undefined) { sp.anims.stop(); if (sp.texture.key !== key || sp.frame.name !== spec.frame) sp.setTexture(key, spec.frame); }
    else if (sp.anims.currentAnim?.key !== key) sp.play(key);
    sp.setOrigin(m.originX, m.originY).setPosition(e.x, fxY(e, m)).setFlipX(spec.flipX).setRotation(spec.rot ?? 0);
    sp.endFx = spec.endFx; sp.endAt = [e.x, e.y];
    if (spec.reel) this.drawReel(e, sp, spec);
    return true;
  }

  /** The strip between the boss and an FX sprite it shoots out (frog's tongue); it goes with the sprite. */
  drawReel(e, sp, { reel, flipX }) {
    if (!sp.reel) {
      sp.reel = this.scene.add.image(0, 0, `boss.${this.id}.fx_${reel.fx}`).setDepth(this.entsDepth - 0.01);
      sp.once('destroy', () => sp.reel.destroy());
    }
    const dir = flipX ? -1 : 1, x0 = this.sprite.x + dir * reel.x, y0 = this.sprite.y + reel.y;
    const dx = (e.x - x0) * dir, dy = e.y - y0, tilt = Math.atan2(dy, dx) * dir;
    sp.setRotation(tilt);
    sp.reel.setPosition((x0 + e.x) / 2, (y0 + e.y) / 2).setRotation(tilt).setDisplaySize(Math.hypot(dx, dy), sp.reel.height);
  }

  /** A row of FX tiles across the entity (mud), each starting on another frame so they don't pulse together. */
  drawTiles(e, key, m) {
    let c = this.fxSprites.get(e);
    if (!c) {
      const n = Math.ceil(e.w / m.frameWidth), sx = e.w / (n * m.frameWidth);
      c = this.scene.add.container(0, 0).setDepth(this.entsDepth);
      for (let i = 0; i < n; i++) {
        const t = this.scene.add.sprite((i + 0.5) * m.frameWidth * sx, 0, key).setOrigin(0.5, m.originY).setScale(sx, 1);
        t.play({ key, startFrame: (i * 3) % m.frames });
        c.add(t);
      }
      this.fxSprites.set(e, c);
    }
    c.setPosition(e.x - e.w / 2, fxY(e, m));
    return true;
  }

  /** Remove sprites of entities that are gone; a falling bark chunk bursts where it ended. */
  sweep() {
    for (const [e, sp] of this.fxSprites) {
      if (this.seen.has(e)) continue;
      if (sp.endFx && e.dead) this.playOnce(sp.endFx, ...sp.endAt);
      sp.destroy();
      this.fxSprites.delete(e);
    }
    this.seen.clear();
  }

  /** A one-shot FX anim at (x, y), gone when it ends. */
  playOnce(name, x, y, flipX = false) {
    const m = this.manifest?.fx?.[name];
    if (!m) return;
    const sp = this.scene.add.sprite(x, y, `boss.${this.id}.fx_${name}`).setDepth(this.entsDepth).setOrigin(m.originX, m.originY).setFlipX(flipX);
    this.oneShots.add(sp);
    sp.once('animationcomplete', () => { this.oneShots.delete(sp); sp.destroy(); });
    sp.play(`boss.${this.id}.fx_${name}`);
  }

  clearFx() {
    for (const sp of [...this.fxSprites.values(), ...this.oneShots]) sp.destroy();
    this.fxSprites.clear(); this.oneShots.clear();
  }
}
