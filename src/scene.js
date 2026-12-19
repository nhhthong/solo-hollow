import { CONFIG, ANIMS, SHEETS, LAYERS, ARENA_LAYERS, layersFor, GUARD, COMBO, FLURRY_MS, nextCombo, flurryStabs, flurryBox, initialState, step, applyDamage, hpFraction, newCombat, resolveHit, guardStep, attackBox, dotDamage, activeDots, activeFx, confuseInput, knightSlow } from './logic.js';
import { BossArena } from './boss/view.js';
import { BOSS_ART, artPath } from './boss/art.js';
import { newHpBar, hpBarStep, hpBarHit, hpBarShake, hpBarLook } from './hpbar.js';

const W = CONFIG.width, H = CONFIG.height, WW = CONFIG.worldWidth, G = CONFIG.groundY;
const D = { fogFar: 1, fogNear: 4.5, player: 5, embers: 7, bokeh: 19, frame: 20, glow: 21, vignette: 22, hud: 30 };
const CORAL = 0xff7f50;

// Rune glyphs in a 0..1 box: [x1, y1, x2, y2] strokes (Futhark-like shapes).
const RUNES = [
  [[.3, 0, .3, 1], [.3, .15, .8, .35], [.3, .4, .8, .6]],
  [[.3, 0, .3, 1], [.3, 0, .75, .25], [.75, .25, .3, .5], [.3, .5, .8, 1]],
  [[.3, 0, .3, 1], [.3, .25, .75, .5], [.75, .5, .3, .75]],
  [[.5, 0, .5, 1], [.5, .45, .15, .1], [.5, .45, .85, .1]],
  [[.5, 0, .5, 1], [.5, 0, .15, .3], [.5, 0, .85, .3]],
  [[.2, 0, .2, 1], [.8, 0, .8, 1], [.2, 0, .8, .55], [.8, 0, .2, .55]],
  [[.5, 0, .85, .45], [.85, .45, .5, .7], [.5, .7, .15, .45], [.15, .45, .5, 0], [.5, .7, .1, 1], [.5, .7, .9, 1]],
  [[.2, 0, .2, 1], [.8, 0, .8, 1], [.2, 0, .8, 1], [.8, 0, .2, 1]],
  [[.25, 0, .75, .5], [.75, .5, .25, 1]],
  [[.5, 0, .5, 1], [.2, .3, .8, .7]],
];

function drawRune(ctx, idx, x, y, w, h) {
  ctx.beginPath();
  for (const [x1, y1, x2, y2] of RUNES[idx % RUNES.length]) {
    ctx.moveTo(x + x1 * w, y + y1 * h);
    ctx.lineTo(x + x2 * w, y + y2 * h);
  }
  ctx.stroke();
}

// Bar outline with pointed (hexagonal) ends.
function barPath(ctx, x, y, w, h) {
  const t = h / 2;
  ctx.beginPath();
  ctx.moveTo(x, y + t); ctx.lineTo(x + t, y); ctx.lineTo(x + w - t, y);
  ctx.lineTo(x + w, y + t); ctx.lineTo(x + w - t, y + h); ctx.lineTo(x + t, y + h);
  ctx.closePath();
}

export const HUD = Object.freeze({ x: 26, y: 22, w: 470, h: 104, barX: 104, barY: 34, barW: 340, barH: 20 });

export class MainScene extends Phaser.Scene {
  constructor(saved = {}, touch = {}, opts = {}) {
    super('main');
    this.saved = saved;
    this.touch = touch;
    this.opts = opts;
  }

  preload() {
    for (const n of SHEETS) {
      this.load.spritesheet(n, `assets/${n}.webp`, { frameWidth: CONFIG.frame.width, frameHeight: CONFIG.frame.height });
    }
    for (const l of LAYERS) this.load.image(l.key, l.file);
    for (const arena of Object.values(ARENA_LAYERS)) for (const l of Object.values(arena)) if (l.tex) this.load.image(l.tex, l.file);
    // Boss art (README §2.2): manifest first, then its sheets; bosses without art stay greybox.
    for (const id of BOSS_ART) {
      const key = `boss.${id}.manifest`;
      this.load.once(`filecomplete-json-${key}`, (k, type, m) => {
        for (const sheet of Object.keys(m.sheets)) {
          this.load.spritesheet(`boss.${id}.${sheet}`, artPath(id, `${sheet}.webp`), { frameWidth: m.frameWidth, frameHeight: m.frameHeight });
        }
        for (const [name, fx] of Object.entries(m.fx ?? {})) {
          this.load.spritesheet(`boss.${id}.fx_${name}`, artPath(id, `fx_${name}.webp`), { frameWidth: fx.frameWidth, frameHeight: fx.frameHeight });
        }
      });
      this.load.json(key, artPath(id, 'manifest.json'));
    }
  }

  create() {
    this.playBounds = { min: CONFIG.playMinX, max: CONFIG.playMaxX };
    this.physics.world.setBounds(CONFIG.playMinX, 0, CONFIG.playMaxX - CONFIG.playMinX, H);
    this.makeTextures();
    this.buildParallax();
    this.buildAtmosphere();

    const ground = this.physics.add.staticGroup();
    ground.add(this.add.rectangle(WW / 2, G + 40, WW, 80).setVisible(false));

    for (const [key, a] of Object.entries(ANIMS)) {
      this.anims.create({
        key,
        frames: this.anims.generateFrameNumbers(a.sheet, { start: a.start, end: a.end }),
        frameRate: a.rate,
        repeat: a.repeat,
      });
    }

    const x0 = Phaser.Math.Clamp(this.saved.x ?? 420, CONFIG.playMinX + 40, CONFIG.playMaxX - 40);
    const p = this.player = this.physics.add.sprite(x0, 400, 'idle', 0)
      .setScale(CONFIG.scale).setDepth(D.player);
    const b = CONFIG.body;
    p.body.setSize(b.width, b.height).setOffset(b.offsetX, b.offsetY);
    p.setCollideWorldBounds(true);
    this.physics.add.collider(p, ground);

    this.shadow = this.add.ellipse(p.x, G, 90, 14, 0x000000, 0.4).setDepth(D.player - 0.1);
    this.guardG = this.add.graphics().setDepth(D.player + 0.2);
    this.stabG = this.add.graphics().setDepth(D.player + 0.1); // flurry streaks
    this.guardAlpha = 0;

    const cam = this.cameras.main;
    cam.setBounds(0, 0, WW, H);
    cam.startFollow(p, true, 0.09, 0.09);
    cam.setDeadzone(220, 160);
    cam.setRoundPixels(true);

    this.state = initialState();
    this.animDone = false;
    p.on('animationcomplete', () => { this.animDone = true; });
    p.play('idle');

    this.hp = this.saved.hp ?? CONFIG.maxHp;
    this.hpShown = this.hp;      // the ghost of the chip bar (recent damage)
    this.hudT = 0;               // HUD clock: real ms, so the bar animates at the same speed whatever the dev timescale
    this.bar = newHpBar(this.hp);
    this.gt = 0;                 // game clock: sum of the (smoothed) frame deltas, the clock physics and anims run on
    this.combat = newCombat();   // i-frames and the "bị khống chế" lock; hp lives in this.hp
    this.swingId = 0;
    this.swingStart = 0;
    this.swingPrevMs = 0;
    this.combo = 0;              // swings chained so far (COMBO): the 3rd becomes the flurry
    this.swingEnd = -1e9;        // game time the last swing was still running
    this.attackBuf = 0;          // game time of a J press kept during a swing (0 = none)
    this.frameSpears = [];
    this.buildHud();

    this.boss = new BossArena(this, { dev: !!this.opts.dev });

    this.keys = this.input.keyboard.addKeys('LEFT,RIGHT,UP,SPACE,A,D,W,J,K');
    // Latch J taps: Phaser clears justDown on keyup, so a tap whose down and up
    // land in the same (slow) frame would never reach readInput.
    this.attackTapped = false;
    this.keys.J.on('down', () => { this.attackTapped = true; });
    this.input.keyboard.addCapture('LEFT,RIGHT,UP,SPACE');
    this.touchAttackWas = false;
    this.opts.onReady?.(this);
  }

  makeTextures() {
    const g = this.make.graphics({ x: 0, y: 0 }, false);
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
    const ember = this.textures.createCanvas('ember', 24, 24);
    let c = ember.context, grd = c.createRadialGradient(12, 12, 0, 12, 12, 12);
    grd.addColorStop(0, 'rgba(255,255,240,1)');
    grd.addColorStop(0.25, 'rgba(255,200,120,0.9)');
    grd.addColorStop(1, 'rgba(255,110,60,0)');
    c.fillStyle = grd; c.fillRect(0, 0, 24, 24); ember.refresh();

    // Out-of-focus foreground ember (bokeh): wide, soft, faint rim.
    const bokeh = this.textures.createCanvas('bokeh', 96, 96);
    c = bokeh.context; grd = c.createRadialGradient(48, 48, 0, 48, 48, 48);
    grd.addColorStop(0, 'rgba(255,190,140,0.55)');
    grd.addColorStop(0.7, 'rgba(255,150,100,0.35)');
    grd.addColorStop(0.85, 'rgba(255,170,120,0.45)');
    grd.addColorStop(1, 'rgba(255,140,90,0)');
    c.fillStyle = grd; c.fillRect(0, 0, 96, 96); bokeh.refresh();

    // Vignette: darkens the corners to pull the eye to the knight.
    const vw = W / 4, vh = H / 4;
    const vig = this.textures.createCanvas('vignette', vw, vh);
    c = vig.context; grd = c.createRadialGradient(vw / 2, vh / 2 + 6, vh / 3, vw / 2, vh / 2, vw * 0.62);
    grd.addColorStop(0, 'rgba(8,5,20,0)');
    grd.addColorStop(1, 'rgba(8,5,20,0.6)');
    c.fillStyle = grd; c.fillRect(0, 0, vw, vh); vig.refresh();
  }

  buildParallax() {
    this.layers = {};
    for (const l of LAYERS) {
      const parts = [];
      for (let i = 0; i < l.copies; i++) {
        parts.push(this.add.image(i * l.width, l.y, l.key).setOrigin(0)
          .setDisplaySize(l.width, l.height)
          .setScrollFactor(l.factor, 0)
          .setDepth(l.depth)
          .setTint(l.tint));
      }
      this.layers[l.key] = parts;
    }
    this.arena = null;
    this.events.on('bossStart', ({ id }) => this.setArena(id));
    this.events.on('bossResult', r => { if (!r) this.setArena(null); }); // null: left the fight
  }

  /** Draw boss `id`'s own arena art (logic.js ARENA_LAYERS), or the room's for null / a boss without one. */
  setArena(id) {
    const key = ARENA_LAYERS[id] ? id : null;
    if (key === this.arena) return;
    this.arena = key;
    for (const l of layersFor(key)) {
      for (const img of this.layers[l.key]) {
        img.setTexture(l.tex).setPosition(img.x, l.y).setDisplaySize(l.width, l.height).setTint(l.tint);
      }
    }
  }

  buildAtmosphere() {
    this.fogFar = this.add.tileSprite(0, 430, W, 220, 'fog').setOrigin(0).setScrollFactor(0)
      .setDepth(D.fogFar).setAlpha(0.55);
    this.fogNear = this.add.tileSprite(0, 560, W, 200, 'fog').setOrigin(0).setScrollFactor(0)
      .setDepth(D.fogNear).setAlpha(0.35).setBlendMode(Phaser.BlendModes.SCREEN);

    // Embers: random spawn, size, speed and drift; a changing wind pushes them around.
    this.embers = this.add.particles(0, 0, 'ember', {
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
    this.bokeh = this.add.particles(0, 0, 'bokeh', {
      x: { min: 0, max: W }, y: { min: 200, max: H },
      lifespan: { min: 5000, max: 9000 },
      speedY: { min: -40, max: -10 }, speedX: { min: -25, max: 25 },
      scale: { min: 0.35, max: 1.1 },
      alpha: { values: [0, 0.32, 0.22, 0] },
      tint: [0xffa070, CORAL, 0xffc890], frequency: 650, blendMode: 'ADD',
    }).setScrollFactor(0).setDepth(D.bokeh);

    this.wind = 0;
    this.windSeed = Math.random() * 1000;

    this.glows = [[92, 320], [1391, 318]].map(([x, y], i) => {
      const glow = this.add.image(x, y, 'soft').setScale(14).setTint(0xffa860)
        .setAlpha(0.35).setBlendMode('ADD').setScrollFactor(0).setDepth(D.glow);
      this.tweens.add({ targets: glow, alpha: 0.18, scale: 12.5, duration: 900 + i * 230,
        yoyo: true, repeat: -1, ease: 'Sine.inOut' });
      return glow;
    });

    this.vignette = this.add.image(0, 0, 'vignette').setOrigin(0).setDisplaySize(W, H)
      .setScrollFactor(0).setDepth(D.vignette);
  }

  buildHud() {
    const { w, h, barX, barY, barW, barH } = HUD;
    const bronze = '#c79a63', bronzeDark = '#6e4a2c';

    const tex = this.textures.createCanvas('hudFrame', w, h);
    const c = tex.context;
    barPath(c, barX - 10, barY - 8, barW + 20, barH + 16);
    let grd = c.createLinearGradient(0, barY - 8, 0, barY + barH + 8);
    grd.addColorStop(0, '#2b2236'); grd.addColorStop(1, '#130e1c');
    c.fillStyle = grd; c.fill();
    c.lineWidth = 3; c.strokeStyle = bronze; c.stroke();
    barPath(c, barX, barY, barW, barH);
    c.fillStyle = '#0b0710'; c.fill();
    c.lineWidth = 1.5; c.strokeStyle = bronzeDark; c.stroke();
    // Engraved rune band under the bar.
    const bandY = barY + barH + 12;
    c.fillStyle = 'rgba(20,14,28,0.85)';
    c.fillRect(barX + 6, bandY, barW - 12, 18);
    c.strokeStyle = bronzeDark; c.lineWidth = 1; c.strokeRect(barX + 6, bandY, barW - 12, 18);
    c.strokeStyle = bronze; c.lineWidth = 1.4; c.lineCap = 'round';
    for (let i = 0, x = barX + 14; x < barX + barW - 18; i++, x += 15) drawRune(c, i * 7 + 3, x, bandY + 3, 8, 12);
    // Emblem: bronze ring, dark disc, ring of tiny runes.
    const ex = 54, ey = 52, er = 44;
    grd = c.createRadialGradient(ex, ey, er * 0.6, ex, ey, er);
    grd.addColorStop(0, '#e2b77d'); grd.addColorStop(1, '#5a3a22');
    c.fillStyle = grd; c.beginPath(); c.arc(ex, ey, er, 0, Math.PI * 2); c.fill();
    grd = c.createRadialGradient(ex, ey - 6, 4, ex, ey, er - 6);
    grd.addColorStop(0, '#3a2647'); grd.addColorStop(1, '#120b1a');
    c.fillStyle = grd; c.beginPath(); c.arc(ex, ey, er - 6, 0, Math.PI * 2); c.fill();
    c.strokeStyle = 'rgba(255,160,120,0.55)'; c.lineWidth = 1;
    for (let i = 0; i < 12; i++) {
      const a = (i / 12) * Math.PI * 2, rx = ex + Math.cos(a) * (er - 13), ry = ey + Math.sin(a) * (er - 13);
      drawRune(c, i, rx - 3, ry - 4, 6, 8);
    }
    tex.refresh();

    const rt = this.textures.createCanvas('hudRune', 48, 48);
    rt.context.strokeStyle = '#ffb08a'; rt.context.lineWidth = 4; rt.context.lineCap = 'round';
    rt.context.shadowColor = '#ff7f50'; rt.context.shadowBlur = 8;
    drawRune(rt.context, 3, 10, 8, 28, 32); rt.refresh();

    // Fills: coral (healthy) and crimson (low HP, cross-faded in), etched runes, glossy top, dark bottom edge.
    const fill = (key, stops, rune) => {
      const ft = this.textures.createCanvas(key, barW, barH), f = ft.context;
      barPath(f, 0, 0, barW, barH); f.save(); f.clip();
      let g2 = f.createLinearGradient(0, 0, 0, barH);
      stops.forEach(([at, col]) => g2.addColorStop(at, col));
      f.fillStyle = g2; f.fillRect(0, 0, barW, barH);
      f.strokeStyle = rune; f.lineWidth = 1.6; f.lineCap = 'round';
      for (let i = 0, x = 12; x < barW - 12; i++, x += 17) drawRune(f, i * 3 + 1, x, 4, 7, barH - 8);
      g2 = f.createLinearGradient(0, 0, 0, barH / 2);
      g2.addColorStop(0, 'rgba(255,255,255,0.5)'); g2.addColorStop(1, 'rgba(255,255,255,0)');
      f.fillStyle = g2; f.fillRect(0, 0, barW, barH / 2);
      f.fillStyle = 'rgba(40,6,4,0.35)'; f.fillRect(0, barH - 4, barW, 4);
      f.restore(); ft.refresh();
    };
    fill('hudFill', [[0, '#ffb399'], [0.45, '#ff7f50'], [1, '#c8492e']], 'rgba(110,30,20,0.35)');
    fill('hudLow', [[0, '#ff7a6e'], [0.45, '#d8202e'], [1, '#7a0c18']], 'rgba(60,0,8,0.45)');
    const solid = (key, color) => {
      const t = this.textures.createCanvas(key, barW, barH);
      barPath(t.context, 0, 0, barW, barH); t.context.fillStyle = color; t.context.fill(); t.refresh();
    };
    solid('hudTrail', '#ffffff'); // the ghost: tinted white on the hit, then grey while it waits and drains
    solid('hudHeal', '#ffe9a6');  // heal preview: where the fill is climbing to
    // Notches every 10% over the fill, so a hit reads as "lost a tenth".
    const tk = this.textures.createCanvas('hudTicks', barW, barH);
    for (let i = 1; i < 10; i++) {
      const x = Math.round((barW * i) / 10) + 0.5;
      tk.context.fillStyle = 'rgba(30,8,10,0.45)'; tk.context.fillRect(x - 1, 3, 2, barH - 6);
      tk.context.fillStyle = 'rgba(255,230,210,0.18)'; tk.context.fillRect(x + 1, 3, 1, barH - 6);
    }
    tk.refresh();
    // Sheen that sweeps along the fill, and a bright leading edge.
    const sh = this.textures.createCanvas('hudSheen', 64, barH), sc2 = sh.context;
    grd = sc2.createLinearGradient(0, 0, 64, 0);
    grd.addColorStop(0, 'rgba(255,255,255,0)'); grd.addColorStop(0.5, 'rgba(255,255,255,0.55)'); grd.addColorStop(1, 'rgba(255,255,255,0)');
    sc2.fillStyle = grd; sc2.fillRect(0, 2, 64, barH - 4); sh.refresh();
    const ed = this.textures.createCanvas('hudEdge', 14, barH + 10), ec = ed.context;
    grd = ec.createLinearGradient(0, 0, 14, 0);
    grd.addColorStop(0, 'rgba(255,220,190,0)'); grd.addColorStop(0.5, 'rgba(255,245,230,1)'); grd.addColorStop(1, 'rgba(255,220,190,0)');
    ec.fillStyle = grd; ec.fillRect(0, 0, 14, barH + 10); ed.refresh();
    // Red glow around the frame at low HP.
    const gw = this.textures.createCanvas('hudGlow', barW + 60, barH + 60), gc = gw.context;
    gc.shadowColor = '#ff2a2a'; gc.shadowBlur = 18; gc.lineWidth = 6; gc.strokeStyle = 'rgba(255,60,50,0.9)';
    barPath(gc, 20, 22, barW + 20, barH + 16); gc.stroke(); gc.stroke(); gw.refresh();

    const hud = this.hud = this.add.container(HUD.x, HUD.y).setScrollFactor(0).setDepth(D.hud);
    this.hudGlow = this.add.image(barX - 30, barY - 30, 'hudGlow').setOrigin(0).setAlpha(0).setBlendMode('ADD');
    this.hudTrail = this.add.image(barX, barY, 'hudTrail').setOrigin(0);
    this.hudHeal = this.add.image(barX, barY, 'hudHeal').setOrigin(0).setAlpha(0.85);
    this.hudFill = this.add.image(barX, barY, 'hudFill').setOrigin(0);
    this.hudLow = this.add.image(barX, barY, 'hudLow').setOrigin(0).setAlpha(0);
    this.hudSheen = this.add.image(barX, barY, 'hudSheen').setOrigin(0).setBlendMode('ADD').setAlpha(0.5);
    this.hudTicks = this.add.image(barX, barY, 'hudTicks').setOrigin(0);
    this.hudEdge = this.add.image(barX, barY - 5, 'hudEdge').setOrigin(0.5, 0).setBlendMode('ADD');
    this.hudRune = this.add.image(54, 52, 'hudRune').setBlendMode('ADD');
    this.hudText = this.add.text(barX + barW - 22, barY + barH / 2, '', {
      fontFamily: 'Georgia, "Times New Roman", serif', fontSize: '14px', fontStyle: 'bold',
      color: '#fff4ea', stroke: '#4a1c14', strokeThickness: 4,
    }).setOrigin(1, 0.5);
    hud.add([this.hudGlow, this.add.image(0, 0, 'hudFrame').setOrigin(0), this.hudTrail, this.hudHeal, this.hudFill, this.hudLow,
      this.hudSheen, this.hudTicks, this.hudEdge, this.hudRune, this.hudText]);
    this.tweens.add({ targets: this.hudRune, alpha: 0.55, duration: 1400, yoyo: true, repeat: -1, ease: 'Sine.inOut' });
    this.drawHp();
  }

  /** Follow this.hp with the chip bar (hpbar.js) and draw it; dtMs 0 just syncs after a change. */
  drawHp(dtMs = 0) {
    const { barX, barW, barH } = HUD, now = this.hudT, max = CONFIG.maxHp;
    const bar = this.bar = hpBarStep(this.bar, this.hp, now, dtMs);
    this.hpShown = bar.ghost;
    const px = hp => Math.round(barW * hpFraction(hp));
    this.hpFillW = px(bar.fill);
    const look = hpBarLook(bar, now, max), shake = hpBarShake(bar, now);
    this.hud.setPosition(HUD.x + shake.x, HUD.y + shake.y);
    this.hudFill.setCrop(0, 0, this.hpFillW, barH);
    this.hudLow.setCrop(0, 0, this.hpFillW, barH);
    this.hudHeal.setCrop(0, 0, px(this.hp), barH).setVisible(this.hp > bar.fill + 0.01);
    // Ghost: white flash right after the hit, then grey.
    const grey = Math.round(0xb4 + (0xff - 0xb4) * look.flash), greyB = Math.round(0xbc + (0xff - 0xbc) * look.flash);
    this.hudTrail.setCrop(0, 0, px(bar.ghost), barH).setTint((grey << 16) | (grey << 8) | greyB).setAlpha(0.9);
    // Low HP: cross-fade to crimson, pulse it and the frame glow.
    const lowK = look.low ? 0.55 + 0.45 * look.pulse : 0;
    this.hudLow.setAlpha(lowK);
    this.hudGlow.setAlpha(look.low ? 0.25 + 0.6 * look.pulse : 0);
    // Sheen sweeps every 3.2 s, only over the fill; bright edge sits on the fill end.
    const band = 64, span = barW - barH - band, sx = barH / 2 + ((now % 3200) / 3200) * (span + band * 2) - band;
    const cx = Math.max(0, barH / 2 - sx);
    this.hudSheen.setX(barX + sx).setCrop(cx, 0, Math.max(0, Math.min(band, this.hpFillW - sx) - cx), barH);
    this.hudEdge.setX(barX + this.hpFillW).setVisible(this.hpFillW > 2 && this.hpFillW < barW - 2).setAlpha(0.55 + 0.45 * look.flash);
    this.hudText.setText(`${Math.ceil(this.hp)} / ${max}`).setScale(look.pop)
      .setColor(look.low ? '#ffd2c8' : '#fff4ea');
  }

  /** Take a hit (test hook now, enemies later). */
  damage(amount) {
    const before = this.hp;
    this.hp = applyDamage(this.hp, amount, this.state.mode);
    if (this.hp < before) {
      this.player.setTintFill(0xffffff);
      this.time.delayedCall(70, () => this.player.clearTint());
      this.cameras.main.shake(120, 0.004);
      this.bar = hpBarHit(this.bar, before - this.hp, this.hudT, this.state.mode === 'blockHold');
    }
    this.drawHp();
    return this.hp;
  }

  /** A boss hit (see resolveHit in logic.js). Returns true when it landed. */
  hit(hit) { return this.hitResult(hit).applied; }

  /** Same as hit(), but returns resolveHit's { applied, blocked, dmg, pc }. */
  hitResult(hit) {
    const p = this.player, now = this.gt;
    const pc = { ...this.combat, hp: this.hp, x: p.x, facing: this.state.facing, mode: this.state.mode, god: !!this.god };
    const r = resolveHit(pc, hit, now);
    if (!r.applied) return r;
    const { hp, ...combat } = r.pc;
    this.combat = combat;
    if (r.dmg > 0) {
      this.hp = hp;
      p.setTintFill(r.blocked ? 0xffe9a0 : 0xffffff);
      this.time.delayedCall(70, () => p.clearTint());
      this.cameras.main.shake(120, r.blocked ? 0.002 : 0.005);
      this.bar = hpBarHit(this.bar, r.dmg, this.hudT, r.blocked);
      this.drawHp();
    }
    if (r.guardBreak) { // guard broken: red flash, harder shake
      p.setTintFill(0xff4040);
      this.time.delayedCall(140, () => p.clearTint());
      this.cameras.main.shake(220, 0.008);
      this.events.emit('guardBreak');
    }
    if (this.hp <= 0) this.events.emit('playerDead');
    return r;
  }

  /** Spear rect this frame, or null (prev swing time makes slow frames still count). */
  spear() { return this.spears()[0]?.box ?? null; }

  /** Every spear hit this frame as { box, id }: one for a swing, one per stab of the flurry (ids are unique per stab). */
  spears() {
    const p = this.player, ms = this.gt - this.swingStart, mode = this.state.mode;
    if (mode === 'attack') {
      const box = attackBox(p.x, p.body.bottom, this.state.facing, ms, this.swingPrevMs);
      return box ? [{ box, id: this.swingId }] : [];
    }
    if (mode !== 'flurry') return [];
    return flurryStabs(ms, this.swingPrevMs).map(i => {
      const { line, ...box } = flurryBox(p.x, p.body.bottom, this.state.facing, i);
      return { box, id: `${this.swingId}.${i}` };
    });
  }

  /** Flurry streaks: a white line along each stab's fan angle, fading out after it. */
  drawStabs() {
    const g = this.stabG; g.clear();
    if (this.state.mode !== 'flurry') return;
    const p = this.player, ms = this.gt - this.swingStart, fl = COMBO.flurry;
    for (let i = 0; i < fl.stabs; i++) {
      const t0 = fl.startMs + i * fl.stabMs, k = 1 - (ms - t0) / (fl.stabMs * 1.6);
      if (ms < t0 || k <= 0) continue;
      const { x0, y0, x1, y1 } = flurryBox(p.x, p.body.bottom, this.state.facing, i).line;
      g.lineStyle(9, 0xfff4d8, 0.25 * k).lineBetween(x0, y0, x1, y1);
      g.lineStyle(3, 0xffffff, 0.9 * k).lineBetween(x0, y0, x1, y1);
    }
  }

  /** Full HP, no i-frames, standing at x (fight start and retry). */
  resetKnight(x) {
    const p = this.player;
    this.hp = this.hpShown = CONFIG.maxHp;
    this.bar = newHpBar(this.hp);
    this.combat = newCombat();
    this.guardAlpha = 0;
    this.state = initialState();
    this.combo = 0; this.attackBuf = 0;
    p.body.reset(x, p.y);
    p.setAngle(0).setAlpha(1).clearTint().setFlipX(false);
    this.animDone = false;
    p.play('idle');
    this.drawHp();
  }

  heal(amount) {
    this.hp = Math.min(CONFIG.maxHp, this.hp + amount);
    this.drawHp();
  }

  readInput() {
    const k = this.keys, t = this.touch;
    const attack = this.attackTapped || (t.J && !this.touchAttackWas);
    this.attackTapped = false;
    this.touchAttackWas = !!t.J;
    return {
      left: k.LEFT.isDown || k.A.isDown || !!t.L,
      right: k.RIGHT.isDown || k.D.isDown || !!t.R,
      jump: k.UP.isDown || k.W.isDown || k.SPACE.isDown || !!t.U || !!t.SU,
      attack,
      block: k.K.isDown || !!t.K,
    };
  }

  update(time, delta) {
    const cam = this.cameras.main;
    this.fogFar.tilePositionX = cam.scrollX * 0.35 + time * 0.006;
    this.fogNear.tilePositionX = cam.scrollX * 0.9 + time * 0.015;

    // Gusty wind from summed sines: never quite repeats, nudges every ember.
    const s = this.windSeed + time / 1000;
    this.wind = Math.sin(s * 0.7) * 22 + Math.sin(s * 1.9 + 1.3) * 12 + Math.sin(s * 4.3) * 5;
    const dt = delta / 1000, wind = this.wind;
    this.embers.forEachAlive(p => { p.velocityX += (wind - p.velocityX * 0.15) * dt; });
    this.bokeh.forEachAlive(p => { p.velocityX += (wind * 0.5 - p.velocityX * 0.1) * dt; });

    this.hudT += delta;
    this.drawHp(delta); // chip bar: ghost hold/drain, heal climb, shake, low-HP pulse

    const p = this.player;
    const prev = this.state;
    const c = this.combat;
    const ms = delta * this.boss.timescale; // dev timescale ([ ]) also scales physics and anims
    const gt = this.gt += ms;
    const hurt = this.boss.holding ? { vx: 0, vy: null } : gt < c.hurtUntil ? c.hurt : null;
    const fx = activeFx(this.combat, gt);
    this.combat = guardStep(this.combat, gt, ms); // shield stamina refills
    const swinging = prev.mode === 'attack' || prev.mode === 'flurry';
    if (prev.mode === 'flurry' && gt - this.swingStart >= FLURRY_MS) this.animDone = true; // its anim loops: timed
    if (swinging) this.swingEnd = gt;
    const input = this.readInput();
    if (input.attack && swinging && !this.animDone) { this.attackBuf = gt; input.attack = false; } // keep it for the end of the swing
    else if (this.attackBuf && (!swinging || this.animDone)) { input.attack ||= gt - this.attackBuf <= COMBO.bufferMs; this.attackBuf = 0; }
    const combo = nextCombo(this.combo, swinging && this.animDone ? 0 : gt - this.swingEnd);
    const next = step(prev, confuseInput(input, fx.includes('confuse')), {
      onGround: p.body.blocked.down,
      vy: p.body.velocity.y,
      animDone: this.animDone,
      flurry: combo === COMBO.hits,
      hurt,
      grabbed: this.boss.holding,
      stunned: gt < this.combat.stunUntil,
      guardBroken: this.combat.guardBroken,
      dead: this.hp <= 0,
      slow: knightSlow(this.boss.fight?.slow, fx), // mud (horsefly S7), numb (wasp S7)
    });
    if (hurt && hurt.vy !== null) this.combat.hurt = { ...hurt, vy: null }; // launch once, then gravity
    p.setVelocityX(next.vx);
    if (next.vy !== null) p.setVelocityY(next.vy);
    p.setFlipX(next.facing < 0);

    const nextSwing = next.mode === 'attack' || next.mode === 'flurry';
    const restart = nextSwing && swinging && this.animDone;
    if (next.mode !== prev.mode || restart) {
      this.animDone = false;
      p.play(next.mode);
    }
    if (nextSwing && (!swinging || restart || next.mode !== prev.mode)) {
      this.swingId++;
      this.swingStart = gt;
      this.swingPrevMs = -1;
      this.combo = next.mode === 'flurry' ? 0 : combo;
    }
    this.state = next;
    p.setAlpha(gt < c.iUntil && next.mode !== 'dead' ? (Math.floor(gt / 80) % 2 ? 0.35 : 1) : 1);

    this.boss.update(ms);
    const bleed = this.hp > 0 ? dotDamage({ ...this.combat, god: !!this.god }, gt, ms) : 0; // D-7 bleed / poison
    if (bleed > 0) {
      this.hp = Math.max(0, this.hp - bleed);
      this.drawHp();
      if (this.hp <= 0) this.events.emit('playerDead');
    }
    this.shadow.setPosition(p.x, p.body.bottom).setAlpha(p.body.blocked.down ? 0.4 : 0);
    this.drawGuard(ms);
    this.drawStabs();
    this.frameSpears = this.spears(); // what hit this frame (read after the frame, e.g. by tests)
    this.endFrame(gt);
  }

  /**
   * Guard bar: thin, tapered at both ends, over the knight's head, shrinking to its centre as the guard drains.
   * White while the shield still holds; red while broken (refilling, no blocking). Fades out once full.
   */
  drawGuard(ms) {
    const g = this.guardG, c = this.combat, p = this.player;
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
    const hitK = Math.max(0, 1 - (this.gt - c.guardAt) / 160); // a blocked hit flashes the bar
    shape(full * frac + 6, 9, color, (0.18 + 0.3 * hitK) * a); // soft glow
    shape(full * frac, 5, color, a);
  }

  /** Remember this frame's swing time; call after everything that read spear() this frame. */
  endFrame(time) {
    if (this.state.mode === 'attack' || this.state.mode === 'flurry') this.swingPrevMs = time - this.swingStart;
  }

  snapshot() {
    const p = this.player, cam = this.cameras.main;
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
      cameraX: cam.scrollX,
      bounds: { min: this.physics.world.bounds.left, max: this.physics.world.bounds.right },
      hp: this.hp, hpShown: this.hpShown, hpFillW: this.hpFillW,
      guard: this.combat.guard, guardBroken: this.combat.guardBroken, stunned: this.gt < this.combat.stunUntil,
      iframes: this.gt < this.combat.iUntil, dots: activeDots(this.combat, this.gt), fx: activeFx(this.combat, this.gt), hurt: this.state.mode === 'hurt', alpha: p.alpha,
      swingId: this.swingId, combo: this.combo, spear: this.spear(), spears: this.spears().length, god: !!this.god, boss: this.boss.snapshot(),
      hud: { x: this.hud.x, y: this.hud.y, depth: this.hud.depth, scroll: this.hud.scrollFactorX },
      embers: this.embers.getAliveParticleCount(), bokeh: this.bokeh.getAliveParticleCount(),
      wind: this.wind,
      arena: this.arena,
      layers: Object.fromEntries(Object.entries(this.layers).map(([k, parts]) =>
        [k, parts.map(i => ({ x: i.x, y: i.y, factor: i.scrollFactorX, depth: i.depth, flipX: i.flipX, w: i.displayWidth, tex: i.texture.key }))])),
    };
  }
}
