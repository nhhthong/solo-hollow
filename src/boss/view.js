// Phaser side of a boss fight: feeds the pure sim (fight.js) and draws it: sprite art where a boss has it
// (art.js, assets/bosses/<id>/), greybox shapes otherwise.
import { createFight, tick, snapshot, startSkill, damageBoss, ARENA, bossRect, entRect } from './fight.js';
import { TELE_COLORS, THRESHOLDS } from './bossLogic.js';
import { activeFx, activeDots } from '../logic.js';
import { ROSTER, byId } from './defs/index.js';
import { FireflyView } from './fireflyView.js';
import { BOSS_ART, pickAnim, animConfigs, fxConfigs, entArt, eventFx, PHASE_TINTS } from './art.js';
import { newHpBar, hpBarStep, hpBarHit, hpBarLook } from '../hpbar.js';

/** y to draw an FX sprite at: its origin sits on the entity's bottom (ground FX), top (hanging FX) or centre. */
const fxY = (e, m) => (m.originY > 0.6 ? e.y + e.h / 2 : m.originY < 0.3 ? e.y - e.h / 2 : e.y);

const DEPTH = { boss: 4.8, ents: 6, blind: 23, debug: 25, hud: 30 };
const BAR = { w: 860, h: 12, y: 680 };
const ENT_COLORS = { shot: 0xe8d6a0, rock: 0x8c7b6a, egg: 0xd8e8b0, minion: 0x9a8a6a, zone: 0xff9a2e, hitbox: 0xffffff, mud: 0x4a2c1c, maggot: 0xe8e0c0,
  line: 0xf4f8ff, sweep: 0xf4f8ff, puddle: 0x6ac020, glob: 0x8ae03a, ring: 0xc8e0ff, drop: 0x7ab8e0,
  needle: 0xd8d8d8, markNeedle: 0xff9a2e, mist: 0x9ad04a, smoke: 0xb8a890, soldier: 0xe0b020, nest: 0xc8b890, bee: 0xe0b020 };
const dark = (c, k = 0.55) => ((((c >> 16) & 255) * k) << 16) | ((((c >> 8) & 255) * k) << 8) | ((c & 255) * k);

export class BossArena {
  constructor(scene, { dev = false } = {}) {
    this.scene = scene;
    this.dev = dev;
    this.fight = null;
    this.result = null;
    this.debug = false;
    this.reduceFlashes = false; // flash codes as a steady lamp + symbol (settings checkbox)
    this.timescale = 1;
    this.flashUntil = 0;
    this.dripAt = 0;
    this.lockUntil = 0;
    this.g = scene.add.graphics().setDepth(DEPTH.boss);
    this.ge = scene.add.graphics().setDepth(DEPTH.ents);
    this.gd = scene.add.graphics().setDepth(DEPTH.debug);
    this.gb = scene.add.graphics().setDepth(DEPTH.blind); // knight effects: blind vignette, mark glow, confusion swirl
    this.hud = scene.add.graphics().setScrollFactor(0).setDepth(DEPTH.hud).setVisible(false);
    this.glow = scene.add.sprite(0, 0, '__DEFAULT').setDepth(DEPTH.boss - 0.01).setVisible(false).setBlendMode('ADD');
    this.sprite = scene.add.sprite(0, 0, '__DEFAULT').setDepth(DEPTH.boss).setVisible(false);
    this.buildArtAnims();
    const font = { fontFamily: 'Georgia, "Times New Roman", serif', color: '#fff4ea', stroke: '#2a1010', strokeThickness: 5 };
    this.nameText = scene.add.text(720, BAR.y - 16, '', { ...font, fontSize: '19px' })
      .setOrigin(0.5, 1).setScrollFactor(0).setDepth(DEPTH.hud).setVisible(false);
    this.banner = scene.add.text(720, 250, '', { ...font, fontSize: '54px', strokeThickness: 8 })
      .setOrigin(0.5).setScrollFactor(0).setDepth(DEPTH.hud).setAlpha(0);
    this.offset = null; // knight body bottom − sprite y, for pinning during a grab
    scene.events.on('playerDead', () => this.finish('lose'));
    if (dev) this.devKeys();
  }

  get active() { return !!this.fight; }

  /** Animations for every boss whose art loaded (manifest + sheets). */
  buildArtAnims() {
    const sc = this.scene;
    this.manifests = {};
    this.fxSprites = new Map(); // ent -> sprite, plus one-shots in this.oneShots
    this.oneShots = new Set();
    for (const id of BOSS_ART) {
      const m = sc.cache.json.get(`boss.${id}.manifest`);
      if (!m || !Object.keys(m.sheets).every(n => sc.textures.exists(`boss.${id}.${n}`))) continue;
      const fx = Object.keys(m.fx ?? {}).every(n => sc.textures.exists(`boss.${id}.fx_${n}`)) ? fxConfigs(id, m) : [];
      for (const a of [...animConfigs(id, m), ...fx]) {
        if (sc.anims.exists(a.key)) continue;
        sc.anims.create({ key: a.key, frames: sc.anims.generateFrameNumbers(a.texture, { start: a.start, end: a.end }), frameRate: a.rate, repeat: a.repeat });
      }
      this.manifests[id] = fx.length ? m : { ...m, fx: undefined };
    }
  }

  /** Start (or restart) a fight: the whole room is the arena and the camera keeps following the knight (D-35). */
  start(id, difficulty = 'hard', seed = Date.now() % 100000) {
    const def = byId(id);
    if (!def) return false;
    const sc = this.scene;
    this.id = id; this.difficulty = difficulty;
    this.fight = createFight(def, { seed, difficulty });
    this.result = null;
    this.ffv?.destroy(); this.ffv = def.look?.firefly ? new FireflyView(this) : null; // boss 05: darkness and lights
    this.art = this.manifests[id] ?? null;
    this.clearFx();
    this.artMemo = { x: null, skill: null, held: false };
    this.sprite.setVisible(false).anims.stop();
    this.glow.setVisible(false);
    if (this.art) this.sprite.setOrigin(this.art.originX, this.art.originY);
    this.bossBar = newHpBar(100);
    this.barT = sc.hudT;
    sc.resetKnight(500);
    sc.cameras.main.startFollow(sc.player, true, 0.09, 0.09);
    sc.physics.world.setBounds(ARENA.minX, 0, ARENA.maxX - ARENA.minX, sc.scale.height);
    this.hud.setVisible(true);
    this.nameText.setText(def.name).setVisible(true);
    this.banner.setText(def.name).setAlpha(1);
    sc.tweens.add({ targets: this.banner, alpha: 0, delay: 900, duration: 700 });
    sc.events.emit('bossStart', { id, difficulty });
    return true;
  }

  /** Leave the fight and give the camera back. */
  stop() {
    const sc = this.scene;
    this.fight = null; this.result = null;
    this.ffv?.destroy(); this.ffv = null;
    this.g.clear(); this.ge.clear(); this.gd.clear(); this.hud.clear().setVisible(false);
    this.sprite.setVisible(false).anims.stop(); this.glow.setVisible(false); this.art = null;
    this.clearFx();
    this.nameText.setVisible(false); this.banner.setAlpha(0);
    sc.physics.world.setBounds(sc.playBounds.min, 0, sc.playBounds.max - sc.playBounds.min, sc.scale.height);
    sc.cameras.main.startFollow(sc.player, true, 0.09, 0.09);
    if (sc.hp <= 0) sc.resetKnight(sc.player.x);
    sc.combat.dots = {}; sc.combat.fx = {}; this.gb.clear(); // leaving the fight stops bleeding and poison
    sc.events.emit('bossResult', null);
  }

  retry() { return this.start(this.id, this.difficulty); }

  finish(kind) {
    if (!this.fight || this.result) return;
    this.result = kind;
    this.scene.time.delayedCall(kind === 'win' ? 1500 : 1200, () => {
      if (this.result === kind) this.scene.events.emit('bossResult', { kind, name: this.fight?.def.name });
    });
  }

  get holding() { return !!this.fight?.hold; }

  /** One frame, after the knight's step. dt: ms on the game clock. */
  update(dt) {
    const f = this.fight;
    if (!f) return;
    const sc = this.scene, p = sc.player, body = p.body;
    if (this.result !== 'lose') {
      const player = {
        x: body.center.x, left: body.left, right: body.right, top: body.top, bottom: body.bottom,
        vx: body.velocity.x, onGround: body.blocked.down, mode: sc.state.mode, facing: sc.state.facing,
        fx: activeFx(sc.combat, sc.gt),
      };
      const events = tick(f, dt, { player, spears: sc.spears(), swingId: sc.swingId, hitPlayer: hit => sc.hitResult(hit) });
      for (const e of events) this.onEvent(e);
      if (f.boss.state === 'dead') this.finish('win');
      if (f.hold) {
        this.offset ??= body.bottom - p.y;
        body.reset(f.hold.x, f.hold.y - this.offset);
      }
    }
    this.draw();
  }

  onEvent(e) {
    const sc = this.scene;
    if (e.type === 'bossHit') {
      this.flashUntil = sc.gt + 70;
      this.bossBar = hpBarHit(this.bossBar, (100 * (e.dmg ?? 10)) / this.fight.boss.maxHp, sc.hudT);
    }
    if (e.type === 'wallHit' || e.type === 'land') sc.cameras.main.shake(140, 0.004);
    if (e.type === 'transform') sc.cameras.main.shake(400, 0.006);
    if (e.type === 'lock') this.lockUntil = sc.gt + 200;
    if (e.type === 'glint') this.glintUntil = sc.gt + 160;
    if (e.type === 'cut') sc.cameras.main.shake(100, 0.003);
    if (e.type === 'slam') sc.cameras.main.shake(140, 0.005);
    if (e.type === 'dead') this.finish('win');
    if (e.type === 'healPlayer') sc.heal(e.amt); // firefly S4: a lure broken in time
    const ev = this.art?.fx && eventFx(this.id, e.type);
    if (ev) this.playOnce(ev.fx, this.fight.boss.x, this.fight.arena.groundY);
  }

  draw() {
    const f = this.fight, sc = this.scene, s = snapshot(f), g = this.g, ge = this.ge;
    g.clear(); ge.clear();
    const look = f.def.look ?? {};
    const color = look.phaseColors?.[s.phase - 1] ?? look.color ?? 0x7a6a8a, accent = look.accent ?? 0xd0c0e0;
    const flash = sc.gt < this.flashUntil || (s.state === 'transform' && !this.art && Math.floor(sc.gt / 90) % 2); // art: its transform anim + a gold glow instead
    const fadeAfter = this.art ? 1100 : 0; // art: let the death anim play first
    const alpha = s.state === 'dead' ? Math.max(0, Math.min(1, 1 - (f.t - (this.deadAt ??= f.t) - fadeAfter) / 900)) : s.hidden ? 0 : 1;
    if (s.state !== 'dead') this.deadAt = null;
    if (alpha > 0) {
      const left = s.x - s.w / 2, top = s.y - s.h;
      if (s.tele && !this.art) g.lineStyle(8, TELE_COLORS[s.tele] ?? TELE_COLORS.normal, 0.9).strokeRoundedRect(left - 6, top - 6, s.w + 12, s.h + 12, 18);
      const body = flash ? 0xffffff : s.state === 'stagger' ? 0x6a6a72 : color;
      if (f.def.shadow) this.drawShadow(s.x, s.y, alpha);
      if (this.art) this.drawArt(s, alpha, flash);
      else if (look.firefly) this.ffv.body(g, s, look, alpha);
      else if (look.stripes) this.drawWasp(g, s.x, s.y, s.w, s.h, s.facing, body, alpha, s.phase === 4);
      else if (f.def.flying) this.drawFlyer(s, look, body, alpha);
      else {
        g.fillStyle(body, alpha).fillRoundedRect(left, top, s.w, s.h, 16);
        g.fillStyle(dark(color), alpha).fillRoundedRect(left + 10, top + s.h * 0.55, s.w - 20, s.h * 0.4, 12);
        const ex = s.x + s.facing * (s.w / 2 - 26), ey = top + s.h * 0.22;
        g.fillStyle(accent, alpha).fillTriangle(ex, ey - 14, ex, ey + 14, ex + s.facing * 34, ey);
        g.fillStyle(s.state === 'stagger' ? 0x888888 : 0xff5a3a, alpha).fillCircle(s.x + s.facing * (s.w / 2 - 44), ey, 7);
        if (look.hat) this.drawRonin(s, alpha);
      }
      if (s.dmgMul > 1 && !this.art) g.lineStyle(3, 0x9ef0ff, 0.8).strokeRoundedRect(left, top, s.w, s.h, 16);
      if (s.state === 'stagger' || s.flags.stunned) for (let i = 0; i < 3; i++) { // dizzy stars
        const a = sc.gt / 300 + (i * Math.PI * 2) / 3;
        g.fillStyle(0xfff3a0, 1).fillCircle(s.x + Math.cos(a) * 40, top - 20 + Math.sin(a) * 8, 6);
      }
    }
    const seen = new Set();
    for (const e of f.ents) {
      if (e.attached && (e.kind === 'hitbox' || (this.art && e.kind !== 'cone'))) continue; // with art the sprite shows the hit; a cone is an effect area
      if (this.ffv?.owns(e)) continue;
      if (this.art?.fx && this.drawEntFx(e)) { seen.add(e); continue; }
      const c = e.look?.color ?? ENT_COLORS[e.kind] ?? 0xcccccc;
      const r = entRect(e);
      if (e.attached) { ge.fillStyle(c, 0.18).fillRect(r.left, r.top, e.w, e.h); continue; } // effect area (e.g. a sound cone)
      if (e.submerged) { ge.fillStyle(c, 1).fillRect(e.x - 4, f.arena.groundY - 34, 8, 26); continue; } // only the snorkel shows in mud
      if (e.kind === 'mud') { // flooded half of the floor (S7)
        const fy = f.arena.groundY, ripple = Math.sin(sc.gt / 220) * 3;
        ge.fillStyle(c, 0.85).fillRect(r.left, fy - 22 + ripple, e.w, 50);
        ge.fillStyle(0x8a5a2a, 0.9).fillRect(r.left, fy - 24 + ripple, e.w, 4);
        continue;
      }
      if (e.kind === 'clone') { // wasp S4: same body, no shadow (a fake one flickers at 3 Hz from 50%)
        if (e.data.fakeShadow && Math.floor(sc.gt / 167) % 2 === 0) this.drawShadow(e.x, e.y + e.h / 2, 0.8);
        this.drawWasp(ge, e.x, e.y + e.h / 2, e.w, e.h, Math.sign(f.player.x - e.x) || 1, color, 0.95, false);
        if (e.tele) ge.lineStyle(6, TELE_COLORS.normal, 0.9).strokeRoundedRect(r.left - 6, r.top - 6, e.w + 12, e.h + 12, 16);
        continue;
      }
      if (e.kind === 'bee') { // stagger swarm: the real one has a red edge
        ge.fillStyle(c, 1).fillEllipse(e.x, e.y, e.w, e.h * 0.7);
        ge.fillStyle(0x1a1a1a, 1).fillRect(e.x - 3, e.y - e.h * 0.35, 6, e.h * 0.7);
        if (e.proxy) ge.lineStyle(3, 0xff3b3b, 1).strokeEllipse(e.x, e.y, e.w + 6, e.h * 0.7 + 6);
        continue;
      }
      if (e.kind === 'soldier') {
        ge.fillStyle(0xdde8f0, 0.3).fillEllipse(e.x, e.y - 14, 50, 20);
        ge.fillStyle(c, 1).fillEllipse(e.x, e.y, e.w, e.h);
        ge.fillStyle(0x1a1a1a, 1).fillRect(e.x - 4, e.y - e.h / 2, 8, e.h);
        continue;
      }
      if (e.kind === 'mist' || e.kind === 'smoke') {
        const k = e.kind === 'smoke' ? 0.75 : 0.4, n = 6;
        for (let i = 0; i < n; i++) {
          const ox = (i / (n - 1) - 0.5) * e.w * 0.8, oy = Math.sin(sc.gt / 300 + i) * 10;
          ge.fillStyle(c, k * 0.5).fillCircle(e.x + ox, e.y + oy, Math.min(e.w, e.h) * 0.4);
        }
        continue;
      }
      if (e.kind === 'puddle') { ge.fillStyle(c, 0.7).fillEllipse(e.x, f.arena.groundY - 6, e.w, 22); continue; }
      if (e.kind === 'line') { ge.fillStyle(c, 0.35 + 0.3 * Math.sin(sc.gt / 40)).fillRect(r.left, e.y - 3, e.w, 6); continue; } // the slash still to cut
      if (e.kind === 'zone') { // ground marker; takes the boss's telegraph colour while it winds up off screen
        ge.fillStyle(s.tele ? TELE_COLORS[s.tele] : TELE_COLORS.zone, s.tele ? 0.75 : 0.4).fillEllipse(e.x, e.y, e.w, e.h);
        continue;
      }
      if (e.warn !== undefined && !e.armed && e.marker === 'floor') {
        const fy = f.arena.groundY;
        ge.fillStyle(TELE_COLORS.zone, 0.12).fillRect(r.left, r.top, e.w, fy - r.top);
        ge.fillStyle(TELE_COLORS.zone, 0.5).fillRect(r.left, fy - 10, e.w, 10);
      }
      if (e.warn !== undefined && !e.armed && e.marker !== 'floor') {
        ge.fillStyle(TELE_COLORS.zone, 0.22).fillRect(r.left, r.top, e.w, e.h);
        ge.lineStyle(2, TELE_COLORS.zone, 0.8).strokeRect(r.left, r.top, e.w, e.h);
      } else {
        ge.fillStyle(c, e.harmless ? 0.45 : 1).fillRoundedRect(r.left, r.top, e.w, e.h, Math.min(10, e.w / 3, e.h / 3));
      }
    }
    this.endEntFx(seen);
    if (alpha <= 0 || !this.art) { this.sprite.setVisible(false); this.glow.setVisible(false); }
    if (s.flags.rain) this.drawRain();
    this.ffv?.draw(f, s);
    this.drawDiveLine(f);
    this.drawKnightFx();
    this.drawBar(s);
    this.drawOffscreen(s);
    this.drawDebug(s);
  }

  /**
   * Sprite art (art.js picks the anim from the state and the running step). Hit = white flash,
   * telegraph = a glow in its colour behind the body, transform = gold glow, exposed (takes extra damage) = cyan glow.
   */
  drawArt(s, alpha, flash) {
    const f = this.fight, sp = this.sprite, gl = this.glow, memo = this.artMemo, gt = this.scene.gt;
    const fr = f.run?.stack.at(-1), st = fr?.steps[fr.i] ?? null;
    if (memo.skill !== s.skill) { memo.skill = s.skill; memo.held = false; }
    if (s.hold) memo.held = true;
    const moving = memo.x !== null && Math.abs(s.x - memo.x) > 0.5;
    memo.x = s.x;
    const name = pickAnim(f.def.id, s, st, { moving, held: memo.held });
    if (!name) { sp.setVisible(false); gl.setVisible(false); return; }
    const key = `boss.${f.def.id}.${name}`;
    if (sp.anims.currentAnim?.key !== key) sp.play(key);
    // a flyer stays where it died in the sim: let its art drop to the floor (2400 px/s²) while the death anim plays
    const y = s.state === 'dead' && f.def.flying ? Math.min(f.arena.groundY, s.y + 0.0012 * (f.t - this.deadAt) ** 2) : s.y;
    sp.setPosition(s.x, y).setFlipX(s.facing < 0).setAlpha(alpha).setVisible(true);
    if (flash) sp.setTintFill(0xffffff);
    else sp.setTint(s.state === 'stagger' ? 0xa8a8b4 : PHASE_TINTS[f.def.id]?.[s.phase - 1] ?? 0xffffff);
    const gc = s.tele ? TELE_COLORS[s.tele] ?? TELE_COLORS.normal : s.state === 'transform' ? 0xffd890 : s.dmgMul > 1 ? 0x9ef0ff : null;
    if (gc === null || alpha < 1) { gl.setVisible(false); return; }
    const pulse = 0.5 + 0.5 * Math.sin(gt / 70);
    gl.setTexture(sp.texture.key, sp.frame.name).setOrigin(sp.originX, sp.originY).setPosition(s.x, s.y + 4)
      .setFlipX(sp.flipX).setScale(1.07).setTintFill(gc).setAlpha(0.45 + 0.35 * pulse).setVisible(true);
  }

  /** FX sprite for an entity (art.js entArt); false = no art for it, draw the greybox. */
  drawEntFx(e) {
    const spec = entArt(this.id, e);
    if (!spec) return false;
    const key = `boss.${this.id}.fx_${spec.fx}`, m = this.art.fx[spec.fx];
    if (spec.tile) return this.drawTiles(e, key, m);
    let sp = this.fxSprites.get(e);
    if (!sp) { sp = this.scene.add.sprite(0, 0, key).setDepth(DEPTH.ents); this.fxSprites.set(e, sp); }
    if (spec.frame !== undefined) { sp.anims.stop(); if (sp.texture.key !== key || sp.frame.name !== spec.frame) sp.setTexture(key, spec.frame); }
    else if (sp.anims.currentAnim?.key !== key) sp.play(key);
    sp.setOrigin(m.originX, m.originY).setPosition(e.x, fxY(e, m)).setFlipX(spec.flipX).setRotation(spec.rot ?? 0);
    sp.endFx = spec.endFx; sp.endAt = [e.x, e.y];
    return true;
  }

  /** A row of FX tiles across the entity (mud), each starting on another frame so they don't pulse together. */
  drawTiles(e, key, m) {
    let c = this.fxSprites.get(e);
    if (!c) {
      const n = Math.ceil(e.w / m.frameWidth), sx = e.w / (n * m.frameWidth);
      c = this.scene.add.container(0, 0).setDepth(DEPTH.ents);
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
  endEntFx(seen) {
    for (const [e, sp] of this.fxSprites) {
      if (seen.has(e)) continue;
      if (sp.endFx && e.dead) this.playOnce(sp.endFx, ...sp.endAt);
      sp.destroy();
      this.fxSprites.delete(e);
    }
  }

  /** A one-shot FX anim at (x, y), gone when it ends. */
  playOnce(name, x, y) {
    const m = this.art?.fx?.[name];
    if (!m) return;
    const sp = this.scene.add.sprite(x, y, `boss.${this.id}.fx_${name}`).setDepth(DEPTH.ents).setOrigin(m.originX, m.originY);
    this.oneShots.add(sp);
    sp.once('animationcomplete', () => { this.oneShots.delete(sp); sp.destroy(); });
    sp.play(`boss.${this.id}.fx_${name}`);
  }

  clearFx() {
    for (const sp of [...this.fxSprites.values(), ...this.oneShots]) sp.destroy();
    this.fxSprites.clear(); this.oneShots.clear();
  }

  /** Boss out of view: an arrow at that screen edge, at its height, in its telegraph colour while winding up. */
  drawOffscreen(s) {
    const cam = this.scene.cameras.main, W = this.scene.scale.width, h = this.hud;
    const side = s.x + s.w / 2 < cam.scrollX ? -1 : s.x - s.w / 2 > cam.scrollX + W ? 1 : 0;
    this.offscreen = s.state === 'dead' || s.hidden ? 0 : side;
    if (!this.offscreen) return;
    const x = side < 0 ? 26 : W - 26, y = Math.max(140, Math.min(560, s.y - s.h / 2 - cam.scrollY));
    const c = s.tele ? TELE_COLORS[s.tele] ?? TELE_COLORS.normal : 0xffd8a0;
    const pulse = s.tele ? 0.6 + 0.4 * Math.abs(Math.sin(this.scene.gt / 90)) : 0.85;
    h.fillStyle(0x0b0710, 0.6).fillCircle(x - side * 4, y, 24);
    h.fillStyle(c, pulse).fillTriangle(x + side * 16, y, x - side * 12, y - 16, x - side * 12, y + 16);
    h.lineStyle(2, 0xc79a63, 0.9).strokeCircle(x - side * 4, y, 24);
  }

  /** Greybox ronin (frog): straw hat, sheathed blade that glints 300 ms before the dash. */
  drawRonin(s, alpha) {
    const g = this.g, top = s.y - s.h;
    g.fillStyle(0xc8a860, alpha).fillTriangle(s.x - 95, top + 6, s.x + 95, top + 6, s.x, top - 46);
    g.fillStyle(0x8a6a30, alpha).fillRect(s.x - 95, top + 2, 190, 6);
    const hx = s.x - s.facing * 20, hy = s.y - s.h * 0.45;
    g.lineStyle(8, 0x2a2a30, alpha).lineBetween(hx, hy, hx - s.facing * 110, hy + 40);
    g.lineStyle(6, 0xb03a2a, alpha).lineBetween(hx, hy, hx + s.facing * 26, hy - 10);
    if (this.scene.gt < (this.glintUntil ?? 0)) {
      const gx = hx + s.facing * 30, gy = hy - 12;
      g.fillStyle(0xffffff, 1).fillTriangle(gx - 26, gy, gx + 26, gy, gx, gy - 5).fillTriangle(gx - 26, gy, gx + 26, gy, gx, gy + 5);
      g.fillTriangle(gx, gy - 26, gx, gy + 26, gx - 5, gy).fillTriangle(gx, gy - 26, gx, gy + 26, gx + 5, gy);
    }
  }

  /** Greybox wasp: wings, striped amber diamond, stinger; P4 the stripes glow. */
  drawWasp(g, x, bottom, w, h, facing, body, alpha, glow) {
    const cy = bottom - h / 2, flap = Math.sin(this.scene.gt / (glow ? 15 : 30)) * 0.5 + 0.5;
    g.fillStyle(0xdde8f0, 0.25 * alpha).fillEllipse(x - facing * 20, cy - h * 0.35 - flap * 12, w * 1.6, 40 + flap * 16);
    g.fillStyle(body, alpha).fillPoints([{ x, y: bottom - h }, { x: x + w / 2, y: cy }, { x, y: bottom }, { x: x - w / 2, y: cy }], true);
    for (const k of [0.15, 0.35]) g.fillStyle(glow ? 0xff5020 : 0x1a1a1a, alpha).fillRect(x - w * 0.3, cy + h * k - 6, w * 0.6, 10);
    g.fillStyle(0x1a1a1a, alpha).fillTriangle(x - 8, bottom - 4, x + 8, bottom - 4, x - facing * 6, bottom + 22);
    g.fillStyle(0xff5a3a, alpha).fillCircle(x + facing * w * 0.18, bottom - h * 0.8, 6);
  }

  /** Only the real body casts a steady shadow on the floor (wasp). */
  drawShadow(x, y, alpha) {
    const fy = this.fight.arena.groundY, k = Math.max(0.6, 1 - (fy - y) / 900);
    this.ge.fillStyle(0x000000, 0.55 * alpha).fillEllipse(x, fy - 2, 120 * k, 18 * k);
  }

  /** Faint diagonal line from the wasp to where it will dive, while the windup tracks the knight. */
  drawDiveLine(f) {
    const fr = f.run?.stack.at(-1), st = fr?.steps[fr.i];
    if (!(st?.t === 'telegraph' && st.line) || f.boss.hidden) return;
    const b = f.boss, x1 = f.player.x, y1 = f.arena.groundY, n = 12;
    this.ge.lineStyle(3, 0xffffff, 0.35);
    for (let i = 0; i < n; i += 2) {
      const a = i / n, c = (i + 1) / n;
      this.ge.lineBetween(b.x + (x1 - b.x) * a, b.y + (y1 - b.y) * a, b.x + (x1 - b.x) * c, b.y + (y1 - b.y) * c);
    }
  }

  /** Knight effects: blind (dark ring past 260 px), mark (orange glow), numb (blue ring), confusion (swirl above the head). */
  drawKnightFx() {
    const sc = this.scene, gb = this.gb, p = sc.player.body, fx = activeFx(sc.combat, sc.gt);
    gb.clear();
    if (this.art?.fx?.blood_drip && sc.gt >= this.dripAt && activeDots(sc.combat, sc.gt).includes('bleed')) { // horsefly S4
      this.dripAt = sc.gt + 380;
      this.playOnce('blood_drip', p.center.x + (Math.random() - 0.5) * 36, p.top + p.height * (0.3 + Math.random() * 0.2));
    }
    if (!fx.length || !this.fight) return;
    const x = p.center.x, y = p.center.y;
    if (fx.includes('mark')) gb.lineStyle(6, 0xff9a2e, 0.5 + 0.3 * Math.sin(sc.gt / 120)).strokeCircle(x, y, 70);
    if (fx.includes('numb')) gb.lineStyle(3, 0x9ad0ff, 0.7).strokeEllipse(x, p.bottom - 6, 100, 20);
    if (fx.includes('confuse')) {
      const a0 = sc.gt / 150;
      gb.lineStyle(4, 0xc080ff, 0.9);
      for (let i = 0; i < 3; i++) { const a = a0 + (i * Math.PI * 2) / 3; gb.lineBetween(x, p.top - 30, x + Math.cos(a) * 20, p.top - 30 + Math.sin(a) * 8); }
    }
    if (fx.includes('blind')) {
      const r = 260, wide = 3000;
      gb.lineStyle(wide, 0x000000, 0.92).strokeCircle(x, y, r + wide / 2);
      for (let i = 0; i < 4; i++) gb.lineStyle(30, 0x000000, 0.18 * (i + 1)).strokeCircle(x, y, r - 60 + i * 20);
    }
  }

  /** Light rain over the arena once the frog's sac fires (S6). */
  drawRain() {
    const ge = this.ge, a = this.fight.arena, t = this.scene.gt;
    ge.lineStyle(2, 0xa8c8f0, 0.35);
    for (let i = 0; i < 60; i++) {
      const x = a.minX + ((i * 97 + t * 0.15) % (a.maxX - a.minX)), y = a.ceilY + ((i * 53 + t * 0.9) % (a.groundY - a.ceilY));
      ge.lineBetween(x, y, x - 6, y + 22);
    }
  }

  /** Greybox flyer (horsefly): wings, ellipse body, compound eyes that flash on a lock, hammer unless thrown. */
  drawFlyer(s, look, body, alpha) {
    const g = this.g, sc = this.scene, top = s.y - s.h, cy = s.y - s.h / 2;
    const flap = Math.sin(sc.gt / 30) * 0.5 + 0.5;
    g.fillStyle(0xdde8f0, 0.25 * alpha).fillEllipse(s.x - s.facing * 30, top + 10 - flap * 20, 150, 50 + flap * 20);
    g.fillStyle(body, alpha).fillEllipse(s.x, cy, s.w, s.h);
    g.fillStyle(dark(body), alpha).fillEllipse(s.x - s.facing * 30, cy + 20, s.w * 0.55, s.h * 0.5);
    const lit = sc.gt < this.lockUntil, eye = lit ? 0xffffff : look.eyes ?? 0x40e0a0;
    for (const k of [0, 1]) g.fillStyle(eye, alpha).fillCircle(s.x + s.facing * (s.w / 2 - 34 - k * 30), top + 40, 22);
    if (!s.flags.unarmed) { // hammer: handle + rusty head under the body
      const hx = s.x + s.facing * 70;
      g.fillStyle(0x5a3a22, alpha).fillRect(hx - 5, cy - 20, 10, 110);
      g.fillStyle(look.accent ?? 0x8b2a1a, alpha).fillRect(hx - 45, cy + 60, 90, 70);
    }
  }

  /**
   * Boss HP bar: dark plate with pointed ends and gem caps, crimson gradient fill, a pale "chip" ghost
   * that holds then drains (hpbar.js), diamond notches at the mutation thresholds, ornaments by the name.
   */
  drawBar(s) {
    const h = this.hud, sc = this.scene, x0 = 720 - BAR.w / 2, x1 = x0 + BAR.w, y = BAR.y, bh = BAR.h, cy = y + bh / 2;
    const now = sc.hudT, frac = Math.max(0, s.hp / s.maxHp);
    this.bossBar = hpBarStep(this.bossBar, frac * 100, now, Math.max(0, now - (this.barT ?? now)));
    this.barT = now;
    const look = hpBarLook(this.bossBar, now, 100), ghost = this.bossBar.ghost / 100, fill = this.bossBar.fill / 100;
    h.clear();
    // Plate: pointed hexagon, bronze rim, inner dark line.
    const plate = (pad, tip) => [{ x: x0 - pad - tip, y: cy }, { x: x0 - pad, y: y - pad }, { x: x1 + pad, y: y - pad },
      { x: x1 + pad + tip, y: cy }, { x: x1 + pad, y: y + bh + pad }, { x: x0 - pad, y: y + bh + pad }];
    h.fillStyle(0x0b0710, 0.88).fillPoints(plate(6, 14), true);
    h.lineStyle(2, 0xc79a63, 1).strokePoints(plate(6, 14), true);
    h.lineStyle(1, 0x6e4a2c, 1).strokePoints(plate(3, 9), true);
    // Gem caps.
    for (const gx of [x0 - 34, x1 + 34]) {
      h.fillStyle(0x3a0d16, 1).fillPoints([{ x: gx, y: cy - 11 }, { x: gx + 9, y: cy }, { x: gx, y: cy + 11 }, { x: gx - 9, y: cy }], true);
      h.fillStyle(0xd8344c, 1).fillPoints([{ x: gx, y: cy - 6 }, { x: gx + 5, y: cy }, { x: gx, y: cy + 6 }, { x: gx - 5, y: cy }], true);
      h.lineStyle(1.5, 0xe0b878, 1).strokePoints([{ x: gx, y: cy - 11 }, { x: gx + 9, y: cy }, { x: gx, y: cy + 11 }, { x: gx - 9, y: cy }], true);
    }
    // Track, ghost (white on the hit, then pale), fill (crimson gradient), gloss, leading edge.
    h.fillStyle(0x1c0a10, 1).fillRect(x0, y, BAR.w, bh);
    const gw = BAR.w * ghost, fw = BAR.w * fill;
    if (gw > fw) h.fillStyle(look.flash > 0 ? 0xffffff : 0xe9d3b4, 0.55 + 0.4 * look.flash).fillRect(x0 + fw, y, gw - fw, bh);
    if (fw > 0) {
      h.fillGradientStyle(0xf0566a, 0xd23a50, 0x8a1428, 0x6e0c1e, 1).fillRect(x0, y, fw, bh);
      h.fillStyle(0xffffff, 0.22).fillRect(x0, y + 1, fw, bh / 3);
      if (look.low) h.fillStyle(0xff3048, 0.25 * look.pulse).fillRect(x0, y, fw, bh);
      if (fw < BAR.w - 1) h.fillStyle(0xffe0c8, 0.9).fillRect(x0 + fw - 1.5, y - 1, 3, bh + 2);
    }
    // Threshold notches: bright diamonds until the mutation has happened.
    for (const t of THRESHOLDS) {
      const mx = x0 + (BAR.w * t) / 100, done = s.done.includes(t);
      h.lineStyle(1, 0x0b0710, 0.7).lineBetween(mx, y, mx, y + bh);
      h.fillStyle(done ? 0x4a3a2c : 0xffd8a0, 1).fillPoints([{ x: mx, y: y - 10 }, { x: mx + 4, y: y - 5 }, { x: mx, y: y }, { x: mx - 4, y: y - 5 }], true);
    }
    // Name ornaments: bronze lines fading outward, with a small diamond.
    const nw = this.nameText.width / 2 + 14, ny = this.nameText.y - this.nameText.height / 2 + 2;
    for (const side of [-1, 1]) {
      const a = 720 + side * nw;
      for (let i = 0; i < 6; i++) h.lineStyle(1.5, 0xc79a63, 0.9 - i * 0.15).lineBetween(a + side * i * 22, ny, a + side * (i + 1) * 22, ny);
      h.fillStyle(0xe0b878, 1).fillPoints([{ x: a, y: ny - 4 }, { x: a + side * 5, y: ny }, { x: a, y: ny + 4 }, { x: a - side * 5, y: ny }], true);
    }
  }

  drawDebug(s) {
    const gd = this.gd;
    gd.clear();
    if (!this.debug) return;
    const sc = this.scene, b = sc.player.body;
    gd.lineStyle(2, 0x40ff80, 1).strokeRect(b.left, b.top, b.width, b.height);
    const sp = sc.spear();
    if (sp) gd.lineStyle(2, 0x40c0ff, 1).strokeRect(sp.left, sp.top, sp.right - sp.left, sp.bottom - sp.top);
    const br = bossRect(this.fight.boss);
    gd.lineStyle(2, 0xff4060, 1).strokeRect(br.left, br.top, br.right - br.left, br.bottom - br.top);
    for (const e of this.fight.ents) {
      const r = entRect(e);
      gd.lineStyle(1, e.dmg ? 0xff4060 : 0xffffff, 1).strokeRect(r.left, r.top, e.w, e.h);
    }
  }

  /** Dev tools (README §3), only with ?dev=1. */
  devKeys() {
    const kb = this.scene.input.keyboard;
    const keyIdx = ['ONE', 'TWO', 'THREE', 'FOUR', 'FIVE', 'SIX', 'SEVEN'];
    for (const r of ROSTER) kb.on(`keydown-${r.devKey}`, () => this.start(r.def.id, this.difficulty ?? 'hard'));
    keyIdx.forEach((k, i) => kb.on(`keydown-${k}`, ev => {
      if (!this.fight) return;
      if (ev.shiftKey) this.force(i);
      else if (i < 4) this.setPhase(i + 1);
    }));
    kb.on('keydown-G', () => { this.scene.god = !this.scene.god; });
    kb.on('keydown-H', () => { this.debug = !this.debug; });
    kb.on('keydown-OPEN_BRACKET', () => this.setTimescale(this.timescale / 2));
    kb.on('keydown-CLOSED_BRACKET', () => this.setTimescale(this.timescale * 2));
    kb.on('keydown-R', () => { if (this.fight) this.retry(); });
  }

  setTimescale(v) {
    this.timescale = Math.max(0.25, Math.min(2, v));
    this.scene.physics.world.timeScale = 1 / this.timescale;
    this.scene.anims.globalTimeScale = this.timescale;
  }

  /** Force the n-th skill (0-based, base skills then mutation skills). */
  force(i) {
    const f = this.fight;
    const ids = [...new Set([...Object.keys(f.def.skills), ...Object.keys(f.def.extraSkills ?? {})])];
    if (f.boss.state === 'intro') f.boss.state = 'idle';
    return ids[i] ? startSkill(f, ids[i]) : false;
  }

  /** Jump down to the start of phase n (thresholds fire as usual). */
  setPhase(n) {
    const f = this.fight, b = f.boss;
    const target = b.maxHp * [1, 0.75, 0.5, 0.25][n - 1] - (n > 1 ? 1 : 0);
    if (target >= b.hp) return;
    if (b.state === 'intro') b.state = 'idle';
    b.invulnUntil = 0;
    if (b.state === 'transform') b.state = 'idle';
    damageBoss(f, b.hp - target, { raw: true });
  }

  /** Test hook: damage the boss directly. */
  hurt(amount) { return this.fight ? damageBoss(this.fight, amount, { raw: true }) : 0; }

  snapshot() {
    return this.fight ? { ...snapshot(this.fight), offscreen: this.offscreen ?? 0, result: this.result, difficulty: this.difficulty, debug: this.debug, timescale: this.timescale } : null;
  }
}
