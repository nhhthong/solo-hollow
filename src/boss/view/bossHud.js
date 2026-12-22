// Boss HUD, fixed to the screen: HP bar with the name, the fight's title banner, the arrow to a boss out of view.
import { THRESHOLDS, teleColor } from '../bossLogic.js';
import { newHpBar, hpBarStep, hpBarHit, hpBarLook } from '../../hpbar.js';

const DEPTH = 30;
const BAR = { w: 860, h: 12, y: 680 };
const diamond = (x, y, rx, ry) => [{ x, y: y - ry }, { x: x + rx, y }, { x, y: y + ry }, { x: x - rx, y }];

export class BossHud {
  constructor(scene) {
    this.scene = scene;
    this.g = scene.add.graphics().setScrollFactor(0).setDepth(DEPTH).setVisible(false);
    const font = { fontFamily: 'Georgia, "Times New Roman", serif', color: '#fff4ea', stroke: '#2a1010', strokeThickness: 5 };
    this.name = scene.add.text(720, BAR.y - 16, '', { ...font, fontSize: '19px' })
      .setOrigin(0.5, 1).setScrollFactor(0).setDepth(DEPTH).setVisible(false);
    this.banner = scene.add.text(720, 250, '', { ...font, fontSize: '54px', strokeThickness: 8 })
      .setOrigin(0.5).setScrollFactor(0).setDepth(DEPTH).setAlpha(0);
    this.offscreen = 0; // side the boss is out of view on: -1, 0, 1
  }

  /** A fight starts: full bar, the boss's name as a title that fades. */
  show(name) {
    this.bar = newHpBar(100);
    this.barT = this.scene.hudT;
    this.g.setVisible(true);
    this.name.setText(name).setVisible(true);
    this.banner.setText(name).setAlpha(1);
    this.scene.tweens.add({ targets: this.banner, alpha: 0, delay: 900, duration: 700 });
  }

  hide() {
    this.g.clear().setVisible(false);
    this.name.setVisible(false); this.banner.setAlpha(0);
  }

  /** The boss lost pct % of its HP in one hit. */
  hit(pct) { this.bar = hpBarHit(this.bar, pct, this.scene.hudT); }

  /** s: fight snapshot. */
  draw(s) {
    this.drawBar(s, this.scene.hudT);
    this.drawOffscreen(s);
  }

  /**
   * Boss HP bar: dark plate with pointed ends and gem caps, crimson gradient fill, a pale "chip" ghost
   * that holds then drains (hpbar.js), diamond notches at the mutation thresholds, ornaments by the name.
   */
  drawBar(s, now) {
    const h = this.g, x0 = 720 - BAR.w / 2, x1 = x0 + BAR.w, y = BAR.y, bh = BAR.h, cy = y + bh / 2;
    const frac = Math.max(0, s.hp / s.maxHp);
    this.bar = hpBarStep(this.bar, frac * 100, now, Math.max(0, now - (this.barT ?? now)));
    this.barT = now;
    const look = hpBarLook(this.bar, now, 100), ghost = this.bar.ghost / 100, fill = this.bar.fill / 100;
    h.clear();
    // Plate: pointed hexagon, bronze rim, inner dark line.
    const plate = (pad, tip) => [{ x: x0 - pad - tip, y: cy }, { x: x0 - pad, y: y - pad }, { x: x1 + pad, y: y - pad },
      { x: x1 + pad + tip, y: cy }, { x: x1 + pad, y: y + bh + pad }, { x: x0 - pad, y: y + bh + pad }];
    h.fillStyle(0x0b0710, 0.88).fillPoints(plate(6, 14), true);
    h.lineStyle(2, 0xc79a63, 1).strokePoints(plate(6, 14), true);
    h.lineStyle(1, 0x6e4a2c, 1).strokePoints(plate(3, 9), true);
    // Gem caps.
    for (const gx of [x0 - 34, x1 + 34]) {
      h.fillStyle(0x3a0d16, 1).fillPoints(diamond(gx, cy, 9, 11), true);
      h.fillStyle(0xd8344c, 1).fillPoints(diamond(gx, cy, 5, 6), true);
      h.lineStyle(1.5, 0xe0b878, 1).strokePoints(diamond(gx, cy, 9, 11), true);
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
      h.fillStyle(done ? 0x4a3a2c : 0xffd8a0, 1).fillPoints(diamond(mx, y - 5, 4, 5), true);
    }
    // Name ornaments: bronze lines fading outward, with a small diamond.
    const nw = this.name.width / 2 + 14, ny = this.name.y - this.name.height / 2 + 2;
    for (const side of [-1, 1]) {
      const a = 720 + side * nw;
      for (let i = 0; i < 6; i++) h.lineStyle(1.5, 0xc79a63, 0.9 - i * 0.15).lineBetween(a + side * i * 22, ny, a + side * (i + 1) * 22, ny);
      h.fillStyle(0xe0b878, 1).fillPoints(diamond(a, ny, side * 5, 4), true);
    }
  }

  /** Boss out of view: an arrow at that screen edge, at its height, in its telegraph colour while winding up. */
  drawOffscreen(s) {
    const cam = this.scene.cameras.main, W = this.scene.scale.width, h = this.g;
    const side = s.x + s.w / 2 < cam.scrollX ? -1 : s.x - s.w / 2 > cam.scrollX + W ? 1 : 0;
    this.offscreen = s.state === 'dead' || s.hidden ? 0 : side;
    if (!this.offscreen) return;
    const x = side < 0 ? 26 : W - 26, y = Math.max(140, Math.min(560, s.y - s.h / 2 - cam.scrollY));
    const c = s.tele ? teleColor(s.tele) : 0xffd8a0;
    const pulse = s.tele ? 0.6 + 0.4 * Math.abs(Math.sin(this.scene.gt / 90)) : 0.85;
    h.fillStyle(0x0b0710, 0.6).fillCircle(x - side * 4, y, 24);
    h.fillStyle(c, pulse).fillTriangle(x + side * 16, y, x - side * 12, y - 16, x - side * 12, y + 16);
    h.lineStyle(2, 0xc79a63, 0.9).strokeCircle(x - side * 4, y, 24);
  }
}
