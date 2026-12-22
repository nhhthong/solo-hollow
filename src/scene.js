// The one Phaser scene: loads, builds and steps its parts in order. The parts hold the rules and the drawing.
import { CONFIG } from './logic.js';
import { Backdrop } from './backdrop.js';
import { Knight } from './knight.js';
import { KnightHud } from './hud.js';
import { KnightInput } from './input.js';
import { Juice } from './juice.js';
import { Lights } from './fx.js';
import { Sound } from './sound.js';
import { BossArt } from './boss/view/bossArt.js';
import { BossArena } from './boss/view/arena.js';

const WW = CONFIG.worldWidth, H = CONFIG.height, G = CONFIG.groundY;

export class MainScene extends Phaser.Scene {
  constructor(saved = {}, touch = {}, opts = {}) {
    super('main');
    this.saved = saved;
    this.touch = touch;
    this.opts = opts;
  }

  preload() {
    this.load.on('progress', p => this.opts.onProgress?.(p)); // also while a boss's art loads (arena.js)
    this.load.on('complete', () => this.opts.onProgress?.(1));
    Knight.preload(this);
    Lights.preload(this);
    Backdrop.preload(this);
    BossArt.preload(this);
  }

  create() {
    this.gt = 0;   // game clock: sum of the (smoothed) frame deltas, the clock physics and anims run on
    this.hudT = 0; // HUD clock: real ms, so the bars animate at the same speed whatever the dev timescale
    this.physics.world.setBounds(CONFIG.playMinX, 0, CONFIG.playMaxX - CONFIG.playMinX, H);
    this.backdrop = new Backdrop(this);
    const ground = this.physics.add.staticGroup();
    ground.add(this.add.rectangle(WW / 2, G + 40, WW, 80).setVisible(false));

    const hp = this.saved.hp ?? CONFIG.maxHp;
    this.hud = new KnightHud(this, hp);
    this.knight = new Knight(this, this.hud, { x: Phaser.Math.Clamp(this.saved.x ?? 420, CONFIG.playMinX + 40, CONFIG.playMaxX - 40), hp });
    this.physics.add.collider(this.knight.sprite, ground);

    const cam = this.cameras.main;
    cam.setBounds(0, 0, WW, H);
    this.followKnight();
    cam.setDeadzone(220, 160);
    cam.setRoundPixels(true);

    this.boss = new BossArena(this, this.knight, { dev: !!this.opts.dev });
    this.juice = new Juice(this, this.opts.sound ?? new Sound(false));
    this.controls = new KnightInput(this, this.touch);
    this.opts.onReady?.(this);
  }

  /** Follow the knight; the camera jumps to them at once (e.g. after a fight moved them). */
  followKnight() { this.cameras.main.startFollow(this.knight.sprite, true, 0.09, 0.09); }

  update(time, delta) {
    this.backdrop.update(time, delta);
    this.hudT += delta;
    this.hud.update(this.knight.hp, delta); // chip bar: ghost hold/drain, heal climb, shake, low-HP pulse
    const ms = delta * this.boss.timescale * this.juice.rate; // dev timescale ([ ]) also scales physics and anims
    this.gt += ms;
    this.knight.update(this.controls.read(), ms, { held: this.boss.holding, slow: this.boss.slow });
    this.boss.update(ms);
    this.knight.lateUpdate(ms);
    this.juice.update(ms);
  }

  /** Plain data for the e2e tests. */
  snapshot() {
    const { hud, backdrop } = this, bounds = this.physics.world.bounds;
    return {
      ...this.knight.snapshot(),
      cameraX: this.cameras.main.scrollX,
      bounds: { min: bounds.left, max: bounds.right },
      hpShown: hud.bar.ghost, hpFillW: hud.fillW,
      hud: { x: hud.box.x, y: hud.box.y, depth: hud.box.depth, scroll: hud.box.scrollFactorX },
      ...backdrop.snapshot(),
      boss: this.boss.snapshot(),
    };
  }
}
