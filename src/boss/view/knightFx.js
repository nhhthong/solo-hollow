// What boss effects look like on the knight: blind, mark, numb, confusion, blood drips.
import { activeFx, activeDots } from '../../logic.js';

export class KnightFx {
  constructor(scene, depth) {
    this.scene = scene;
    this.g = scene.add.graphics().setDepth(depth);
    this.dripAt = 0;
  }

  clear() { this.g.clear(); }

  /** Knight effects: blind (dark ring past 260 px), mark (orange glow), numb (blue ring), confusion (swirl above the head). */
  draw(knight, art) {
    const sc = this.scene, gb = this.g, p = knight.body, fx = activeFx(knight.combat, sc.gt);
    gb.clear();
    if (art.manifest?.fx?.blood_drip && sc.gt >= this.dripAt && activeDots(knight.combat, sc.gt).includes('bleed')) { // horsefly S4
      this.dripAt = sc.gt + 380;
      art.playOnce('blood_drip', p.center.x + (Math.random() - 0.5) * 36, p.top + p.height * (0.3 + Math.random() * 0.2));
    }
    if (!fx.length) return;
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
}
