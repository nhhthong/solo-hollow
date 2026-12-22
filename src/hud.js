// The knight's health bar on the screen: textures drawn once, then moved by the chip bar (hpbar.js).
import { CONFIG, hpFraction } from './logic.js';
import { newHpBar, hpBarStep, hpBarHit, hpBarShake, hpBarLook } from './hpbar.js';

const DEPTH = 30;
export const HUD = Object.freeze({ x: 26, y: 22, w: 470, h: 104, barX: 104, barY: 34, barW: 340, barH: 20 });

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

function makeTextures(scene) {
  const { w, h, barX, barY, barW, barH } = HUD;
  const bronze = '#c79a63', bronzeDark = '#6e4a2c';

  const tex = scene.textures.createCanvas('hudFrame', w, h);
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

  const rt = scene.textures.createCanvas('hudRune', 48, 48);
  rt.context.strokeStyle = '#ffb08a'; rt.context.lineWidth = 4; rt.context.lineCap = 'round';
  rt.context.shadowColor = '#ff7f50'; rt.context.shadowBlur = 8;
  drawRune(rt.context, 3, 10, 8, 28, 32); rt.refresh();

  // Fills: coral (healthy) and crimson (low HP, cross-faded in), etched runes, glossy top, dark bottom edge.
  const fill = (key, stops, rune) => {
    const ft = scene.textures.createCanvas(key, barW, barH), f = ft.context;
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
    const t = scene.textures.createCanvas(key, barW, barH);
    barPath(t.context, 0, 0, barW, barH); t.context.fillStyle = color; t.context.fill(); t.refresh();
  };
  solid('hudTrail', '#ffffff'); // the ghost: tinted white on the hit, then grey while it waits and drains
  solid('hudHeal', '#ffe9a6');  // heal preview: where the fill is climbing to
  // Notches every 10% over the fill, so a hit reads as "lost a tenth".
  const tk = scene.textures.createCanvas('hudTicks', barW, barH);
  for (let i = 1; i < 10; i++) {
    const x = Math.round((barW * i) / 10) + 0.5;
    tk.context.fillStyle = 'rgba(30,8,10,0.45)'; tk.context.fillRect(x - 1, 3, 2, barH - 6);
    tk.context.fillStyle = 'rgba(255,230,210,0.18)'; tk.context.fillRect(x + 1, 3, 1, barH - 6);
  }
  tk.refresh();
  // Sheen that sweeps along the fill, and a bright leading edge.
  const sh = scene.textures.createCanvas('hudSheen', 64, barH), sc2 = sh.context;
  grd = sc2.createLinearGradient(0, 0, 64, 0);
  grd.addColorStop(0, 'rgba(255,255,255,0)'); grd.addColorStop(0.5, 'rgba(255,255,255,0.55)'); grd.addColorStop(1, 'rgba(255,255,255,0)');
  sc2.fillStyle = grd; sc2.fillRect(0, 2, 64, barH - 4); sh.refresh();
  const ed = scene.textures.createCanvas('hudEdge', 14, barH + 10), ec = ed.context;
  grd = ec.createLinearGradient(0, 0, 14, 0);
  grd.addColorStop(0, 'rgba(255,220,190,0)'); grd.addColorStop(0.5, 'rgba(255,245,230,1)'); grd.addColorStop(1, 'rgba(255,220,190,0)');
  ec.fillStyle = grd; ec.fillRect(0, 0, 14, barH + 10); ed.refresh();
  // Red glow around the frame at low HP.
  const gw = scene.textures.createCanvas('hudGlow', barW + 60, barH + 60), gc = gw.context;
  gc.shadowColor = '#ff2a2a'; gc.shadowBlur = 18; gc.lineWidth = 6; gc.strokeStyle = 'rgba(255,60,50,0.9)';
  barPath(gc, 20, 22, barW + 20, barH + 16); gc.stroke(); gc.stroke(); gw.refresh();
}

export class KnightHud {
  constructor(scene, hp) {
    this.scene = scene;
    this.reset(hp);
    makeTextures(scene);
    const { barX, barY, barW, barH } = HUD;
    const box = this.box = scene.add.container(HUD.x, HUD.y).setScrollFactor(0).setDepth(DEPTH);
    this.glow = scene.add.image(barX - 30, barY - 30, 'hudGlow').setOrigin(0).setAlpha(0).setBlendMode('ADD');
    this.trail = scene.add.image(barX, barY, 'hudTrail').setOrigin(0);
    this.heal = scene.add.image(barX, barY, 'hudHeal').setOrigin(0).setAlpha(0.85);
    this.fill = scene.add.image(barX, barY, 'hudFill').setOrigin(0);
    this.low = scene.add.image(barX, barY, 'hudLow').setOrigin(0).setAlpha(0);
    this.sheen = scene.add.image(barX, barY, 'hudSheen').setOrigin(0).setBlendMode('ADD').setAlpha(0.5);
    this.ticks = scene.add.image(barX, barY, 'hudTicks').setOrigin(0);
    this.edge = scene.add.image(barX, barY - 5, 'hudEdge').setOrigin(0.5, 0).setBlendMode('ADD');
    this.rune = scene.add.image(54, 52, 'hudRune').setBlendMode('ADD');
    this.text = scene.add.text(barX + barW - 22, barY + barH / 2, '', {
      fontFamily: 'Georgia, "Times New Roman", serif', fontSize: '14px', fontStyle: 'bold',
      color: '#fff4ea', stroke: '#4a1c14', strokeThickness: 4,
    }).setOrigin(1, 0.5);
    box.add([this.glow, scene.add.image(0, 0, 'hudFrame').setOrigin(0), this.trail, this.heal, this.fill, this.low,
      this.sheen, this.ticks, this.edge, this.rune, this.text]);
    scene.tweens.add({ targets: this.rune, alpha: 0.55, duration: 1400, yoyo: true, repeat: -1, ease: 'Sine.inOut' });
    this.update(hp);
  }

  /** Start over at hp, without animating to it. */
  reset(hp) { this.bar = newHpBar(hp); }

  /** The knight lost dmg HP in one hit: shake, flash, pop. */
  hit(dmg, blocked) { this.bar = hpBarHit(this.bar, dmg, this.scene.hudT, blocked); }

  /** Follow hp with the chip bar (hpbar.js) and draw it; dtMs 0 just syncs after a change. */
  update(hp, dtMs = 0) {
    const { barX, barW, barH } = HUD, now = this.scene.hudT, max = CONFIG.maxHp;
    const bar = this.bar = hpBarStep(this.bar, hp, now, dtMs);
    const px = v => Math.round(barW * hpFraction(v));
    this.fillW = px(bar.fill);
    const look = hpBarLook(bar, now, max), shake = hpBarShake(bar, now);
    this.box.setPosition(HUD.x + shake.x, HUD.y + shake.y);
    this.fill.setCrop(0, 0, this.fillW, barH);
    this.low.setCrop(0, 0, this.fillW, barH);
    this.heal.setCrop(0, 0, px(hp), barH).setVisible(hp > bar.fill + 0.01);
    // Ghost: white flash right after the hit, then grey.
    const grey = Math.round(0xb4 + (0xff - 0xb4) * look.flash), greyB = Math.round(0xbc + (0xff - 0xbc) * look.flash);
    this.trail.setCrop(0, 0, px(bar.ghost), barH).setTint((grey << 16) | (grey << 8) | greyB).setAlpha(0.9);
    // Low HP: cross-fade to crimson, pulse it and the frame glow.
    const lowK = look.low ? 0.55 + 0.45 * look.pulse : 0;
    this.low.setAlpha(lowK);
    this.glow.setAlpha(look.low ? 0.25 + 0.6 * look.pulse : 0);
    // Sheen sweeps every 3.2 s, only over the fill; bright edge sits on the fill end.
    const band = 64, span = barW - barH - band, sx = barH / 2 + ((now % 3200) / 3200) * (span + band * 2) - band;
    const cx = Math.max(0, barH / 2 - sx);
    this.sheen.setX(barX + sx).setCrop(cx, 0, Math.max(0, Math.min(band, this.fillW - sx) - cx), barH);
    this.edge.setX(barX + this.fillW).setVisible(this.fillW > 2 && this.fillW < barW - 2).setAlpha(0.55 + 0.45 * look.flash);
    this.text.setText(`${Math.ceil(hp)} / ${max}`).setScale(look.pop);
    const color = look.low ? '#ffd2c8' : '#fff4ea';
    if (this.text.style.color !== color) this.text.setColor(color); // setColor redraws and uploads the text every call
  }
}
