// Lights over the fight: slashes, impacts, rings. Each is one additive sprite from assets/fx.webp (tools/slash_fx.py),
// taken from a pool. They run on the game clock, so a freeze holds an impact at its brightest.
const FX = { crescent: 0, edge: 1, streaks: 2, ray: 3, cross: 4, star: 5, burst: 6, ring: 7 };
const POOL = 32;

export class Lights {
  static preload(scene) { scene.load.spritesheet('fx', 'assets/fx.webp', { frameWidth: 256 }); }

  constructor(scene, depth) {
    this.free = Array.from({ length: POOL }, () => scene.add.image(0, 0, 'fx', 0).setBlendMode('ADD').setDepth(depth).setVisible(false));
    this.lit = [];
  }

  /**
   * Light one. x, y: centre, or an offset from `on` ({ x, y }), which it then follows. w, h: size at its largest, px.
   * from: [x, y] share of that size it starts at. to: share it ends at.
   */
  add(name, { x, y, w, h = w, angle = 0, flipX = false, flipY = false, color = 0xffffff, alpha = 1, ms = 180, from = [0.6, 0.6], to = [1, 1], on = null }) {
    const img = this.free.pop() ?? this.lit.shift().img; // all in use: take the oldest
    img.setFrame(FX[name]).setAngle(angle).setFlip(flipX, flipY).setTint(color).setVisible(true);
    this.lit.push({ img, x, y, w: w / 256, h: h / 256, alpha, ms, from, to, on, t: 0 });
    this.place(this.lit.at(-1));
  }

  place(l) {
    const k = l.t / l.ms, out = 1 - (1 - k) ** 3; // grows fast, then settles
    l.img.setPosition(l.x + (l.on?.x ?? 0), l.y + (l.on?.y ?? 0))
      .setScale(l.w * (l.from[0] + (l.to[0] - l.from[0]) * out), l.h * (l.from[1] + (l.to[1] - l.from[1]) * out))
      .setAlpha(l.alpha * Math.min(1, (1 - k) / 0.6)); // full for the first 40%
  }

  update(ms) {
    this.lit = this.lit.filter(l => {
      l.t += ms;
      if (l.t < l.ms) { this.place(l); return true; }
      this.free.push(l.img.setVisible(false));
      return false;
    });
  }
}
