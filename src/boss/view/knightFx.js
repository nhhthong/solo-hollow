// What boss effects look like on the knight: blood drips while bleeding (horsefly S4).
import { activeDots } from '../../logic.js';

export class KnightFx {
  constructor(scene) {
    this.scene = scene;
    this.dripAt = 0;
  }

  draw(knight, art) {
    const { gt } = this.scene, p = knight.body;
    if (!art.manifest?.fx?.blood_drip || gt < this.dripAt || !activeDots(knight.combat, gt).includes('bleed')) return;
    this.dripAt = gt + 380;
    art.playOnce('blood_drip', p.center.x + (Math.random() - 0.5) * 36, p.top + p.height * (0.3 + Math.random() * 0.2));
  }
}
