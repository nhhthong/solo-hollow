// Everything around the fight: parallax layers (a boss may bring its own arena art), fog, embers, wind, glows, vignette.
import { CONFIG, LAYERS, ARENA_LAYERS, layersFor } from './logic.js';

const W = CONFIG.width, H = CONFIG.height;
const D = { fogFar: 1, fogNear: 4.5, embers: 7, bokeh: 19, glow: 21 }; // the layers' own depths: LAYERS
const CORAL = 0xff7f50;

export class Backdrop {
  static preload(scene) {
    for (const l of LAYERS) scene.load.image(l.key, l.file);
  }

  /** Queue boss `id`'s own arena art, unless it is there already. */
  static queue(scene, id) {
    for (const l of Object.values(ARENA_LAYERS[id] ?? {})) if (!scene.textures.exists(l.tex)) scene.load.image(l.tex, l.file);
  }

  constructor(scene) {
    this.scene = scene;
    this.makeTextures();
    this.buildParallax();
    this.buildAtmosphere();
  }

  makeTextures() {
    const g = this.scene.make.graphics({ x: 0, y: 0 }, false);
    for (let r = 8; r > 0; r--) g.fillStyle(0xffffff, 0.12).fillCircle(8, 8, r);
    g.generateTexture('soft', 16, 16);
    g.clear();
    const fw = 512, fh = 160;
    const rnd = new Phaser.Math.RandomDataGenerator(['fog']);
    for (let i = 0; i < 60; i++) {
      const x = rnd.between(0, fw), y = rnd.between(50, fh - 30), r = rnd.between(30, 70);
      for (const dx of [-fw, 0, fw]) {
        for (let k = r; k > 0; k -= 6) g.fillStyle(0xb8b4e8, 0.018).fillCircle(x + dx, y, k);
      }
    }
    g.generateTexture('fog', fw, fh);
    g.destroy();

    // Hot ember core with a glow halo.
    const ember = this.scene.textures.createCanvas('ember', 24, 24);
    let c = ember.context, grd = c.createRadialGradient(12, 12, 0, 12, 12, 12);
    grd.addColorStop(0, 'rgba(255,255,240,1)');
    grd.addColorStop(0.25, 'rgba(255,200,120,0.9)');
    grd.addColorStop(1, 'rgba(255,110,60,0)');
    c.fillStyle = grd; c.fillRect(0, 0, 24, 24); ember.refresh();

    // Out-of-focus foreground ember (bokeh): wide, soft, faint rim.
    const bokeh = this.scene.textures.createCanvas('bokeh', 96, 96);
    c = bokeh.context; grd = c.createRadialGradient(48, 48, 0, 48, 48, 48);
    grd.addColorStop(0, 'rgba(255,190,140,0.55)');
    grd.addColorStop(0.7, 'rgba(255,150,100,0.35)');
    grd.addColorStop(0.85, 'rgba(255,170,120,0.45)');
    grd.addColorStop(1, 'rgba(255,140,90,0)');
    c.fillStyle = grd; c.fillRect(0, 0, 96, 96); bokeh.refresh();
  }

  /** Paint the vignette (darker corners pull the eye to the knight) into a frame texture: a layer of its own costs a full-screen pass. */
  bakeVignette(key) {
    const { textures } = this.scene, cv = document.createElement('canvas'), c = cv.getContext('2d');
    cv.width = W; cv.height = H;
    c.drawImage(textures.get(key).getSourceImage(), 0, 0, W, H);
    const grd = c.createRadialGradient(W / 2, H / 2 + 24, H / 3, W / 2, H / 2, W * 0.62);
    grd.addColorStop(0, 'rgba(8,5,20,0)');
    grd.addColorStop(1, 'rgba(8,5,20,0.6)');
    c.fillStyle = grd; c.fillRect(0, 0, W, H);
    textures.remove(key);
    textures.addCanvas(key, cv);
    this.baked.add(key);
  }

  buildParallax() {
    this.layers = {};
    this.baked = new Set(); // frame textures with the vignette in them
    this.bakeVignette('frame');
    for (const l of LAYERS) {
      const parts = [];
      for (let i = 0; i < l.copies; i++) {
        parts.push(this.scene.add.image(i * l.width, l.y, l.key).setOrigin(0)
          .setDisplaySize(l.width, l.height)
          .setScrollFactor(l.factor, 0)
          .setDepth(l.depth)
          .setTint(l.tint));
      }
      this.layers[l.key] = parts;
    }
    this.arena = null;
    this.scene.events.on('bossStart', ({ id }) => this.setArena(id));
    this.scene.events.on('bossResult', r => { if (!r) this.setArena(null); }); // null: left the fight
  }

  /** Draw boss `id`'s own arena art (logic.js ARENA_LAYERS), or the room's for null / a boss without one. */
  setArena(id) {
    const key = ARENA_LAYERS[id] ? id : null;
    if (key === this.arena) return;
    this.arena = key;
    for (const l of layersFor(key)) {
      if (l.key === 'frame' && !this.baked.has(l.tex)) this.bakeVignette(l.tex);
      if (l.key === 'frame') for (const glow of this.lanterns) glow.setVisible(l.lanterns !== false);
      for (const img of this.layers[l.key]) {
        img.setTexture(l.tex).setPosition(img.x, l.y).setDisplaySize(l.width, l.height).setTint(l.tint);
      }
    }
  }

  buildAtmosphere() {
    this.fogFar = this.scene.add.tileSprite(0, 430, W, 220, 'fog').setOrigin(0).setScrollFactor(0)
      .setDepth(D.fogFar).setAlpha(0.55);
    this.fogNear = this.scene.add.tileSprite(0, 560, W, 200, 'fog').setOrigin(0).setScrollFactor(0)
      .setDepth(D.fogNear).setAlpha(0.35).setBlendMode(Phaser.BlendModes.SCREEN);

    // Embers: random spawn, size, speed and drift; a changing wind pushes them around.
    this.embers = this.scene.add.particles(0, 0, 'ember', {
      x: { min: -40, max: W + 40 }, y: { min: 120, max: H + 20 },
      lifespan: { min: 2500, max: 7500 },
      speedY: { min: -90, max: -15 }, speedX: { min: -35, max: 35 },
      accelerationX: { min: -14, max: 14 }, accelerationY: { min: -12, max: 4 },
      scale: { start: 0.6, end: 0, random: true },
      alpha: { values: [0, 1, 0.55, 0.95, 0.4, 0] },
      tint: [0xffb36b, 0xff7a59, 0xffe3b0, CORAL], frequency: 70, quantity: 1,
      blendMode: 'ADD',
    }).setScrollFactor(0).setDepth(D.embers);

    // Big blurry embers drifting in front of everything (camera depth of field).
    this.bokeh = this.scene.add.particles(0, 0, 'bokeh', {
      x: { min: 0, max: W }, y: { min: 200, max: H },
      lifespan: { min: 5000, max: 9000 },
      speedY: { min: -40, max: -10 }, speedX: { min: -25, max: 25 },
      scale: { min: 0.35, max: 1.1 },
      alpha: { values: [0, 0.32, 0.22, 0] },
      tint: [0xffa070, CORAL, 0xffc890], frequency: 650, blendMode: 'ADD',
    }).setScrollFactor(0).setDepth(D.bokeh);

    this.slowFor = 0;    // ms the game has run under 40 fps
    this.calm = false;   // fewer effects, for a slow device
    this.wind = 0;
    this.windSeed = Math.random() * 1000;

    this.lanterns = [[92, 320], [1391, 318]].map(([x, y], i) => {
      const glow = this.scene.add.image(x, y, 'soft').setScale(14).setTint(0xffa860)
        .setAlpha(0.35).setBlendMode('ADD').setScrollFactor(0).setDepth(D.glow);
      this.scene.tweens.add({ targets: glow, alpha: 0.18, scale: 12.5, duration: 900 + i * 230,
        yoyo: true, repeat: -1, ease: 'Sine.inOut' });
      return glow;
    });
  }

  /** A device that stays under 40 fps for 3 s loses the effects that cost the most: near fog, bokeh, most embers. */
  watchSpeed(delta) {
    if (this.calm) return;
    this.slowFor = this.scene.game.loop.actualFps < 40 ? this.slowFor + delta : 0;
    if (this.slowFor < 3000) return;
    this.calm = true;
    this.fogNear.setVisible(false);
    this.bokeh.stop();
    this.embers.setFrequency(250);
  }

  update(time, delta) {
    this.watchSpeed(delta);
    const cam = this.scene.cameras.main;
    this.fogFar.tilePositionX = cam.scrollX * 0.35 + time * 0.006;
    this.fogNear.tilePositionX = cam.scrollX * 0.9 + time * 0.015;

    // Gusty wind from summed sines: never quite repeats, nudges every ember.
    const s = this.windSeed + time / 1000;
    this.wind = Math.sin(s * 0.7) * 22 + Math.sin(s * 1.9 + 1.3) * 12 + Math.sin(s * 4.3) * 5;
    const dt = delta / 1000, wind = this.wind;
    this.embers.forEachAlive(p => { p.velocityX += (wind - p.velocityX * 0.15) * dt; });
    this.bokeh.forEachAlive(p => { p.velocityX += (wind * 0.5 - p.velocityX * 0.1) * dt; });
  }

  snapshot() {
    return {
      embers: this.embers.getAliveParticleCount(), bokeh: this.bokeh.getAliveParticleCount(),
      wind: this.wind,
      arena: this.arena,
      layers: Object.fromEntries(Object.entries(this.layers).map(([k, parts]) =>
        [k, parts.map(i => ({ x: i.x, y: i.y, factor: i.scrollFactorX, depth: i.depth, flipX: i.flipX, w: i.displayWidth, tex: i.texture.key }))])),
    };
  }
}
