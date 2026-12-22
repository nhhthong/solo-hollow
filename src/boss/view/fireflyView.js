// Phaser drawing for boss 05 (greybox): the body, the darkness layer with holes of light (D-12), and
// everything that glows, drawn above the darkness so telegraphs stay readable.
import { TELE_COLORS } from '../bossLogic.js';
import { CODES } from '../mechanics/firefly.js';

const DEPTH = { dark: 22.2, glow: 22.6 };
const KINDS = new Set(['beam', 'mote', 'lure', 'blast', 'larva', 'trail', 'safe', 'flare']);
const CORAL = 0xff7f50, MOTE = 0xd8ff60;
/** ▬ for a long flash (≥ 500 ms), ● for a short one, ◢ for a rise (reduceFlashes shows this instead of blinking). */
export const glyph = c => (c === 'rise' ? '◢' : c.filter((_, i) => i % 2 === 0).map(ms => (ms >= 500 ? '▬' : '●')).join(' '));
const GLYPHS = new Map(Object.values(CODES).map(c => [c, glyph(c)]));

export class FireflyView {
  constructor(arena) {
    this.arena = arena;
    const sc = arena.scene;
    if (!sc.textures.exists('lightBrush')) { // soft round light: white centre fading to clear at the edge
      const tex = sc.textures.createCanvas('lightBrush', 256, 256), ctx = tex.getContext();
      const grd = ctx.createRadialGradient(128, 128, 0, 128, 128, 128);
      grd.addColorStop(0, 'rgba(255,255,255,1)'); grd.addColorStop(0.55, 'rgba(255,255,255,0.8)'); grd.addColorStop(1, 'rgba(255,255,255,0)');
      ctx.fillStyle = grd; ctx.fillRect(0, 0, 256, 256);
      tex.refresh();
    }
    this.brush = sc.make.image({ key: 'lightBrush', add: false });
    this.rt = null;
    this.gl = sc.add.graphics().setDepth(DEPTH.glow);
    this.codeText = sc.add.text(0, 0, '', { fontFamily: 'Georgia, serif', fontSize: '30px', color: '#f4ffb0', stroke: '#1a1400', strokeThickness: 5 })
      .setOrigin(0.5, 1).setDepth(DEPTH.glow).setVisible(false);
  }

  /** Entities this view draws (the generic loop skips them). */
  owns(e) { return KINDS.has(e.kind); }

  destroy() {
    this.rt?.destroy(); this.gl.destroy(); this.codeText.destroy(); this.brush.destroy();
  }

  /** Greybox body: brown ellipse, pink-orange pronotum hood, antennae, segmented lamp (lamp core is drawn in glow()). */
  body(g, s, look, alpha) {
    const cy = s.y - s.h / 2, sc = this.arena.scene, flap = Math.sin(sc.gt / 40) * 0.5 + 0.5, back = -s.facing;
    g.fillStyle(0xdde8f0, 0.2 * alpha).fillEllipse(s.x + back * 20, cy - 40 - flap * 10, 180, 40 + flap * 14);
    g.fillStyle(s.state === 'stagger' ? 0x4a4a50 : look.color, alpha).fillEllipse(s.x, cy, s.w, s.h);
    const hx = s.x + s.facing * (s.w / 2 - 30);
    g.fillStyle(0x2a1a10, alpha).fillEllipse(hx, cy - 10, 70, 60);
    g.lineStyle(4, look.accent, alpha).strokeEllipse(hx, cy - 10, 70, 60);
    g.lineStyle(3, 0x5a4030, alpha);
    for (const k of [-1, 1]) g.lineBetween(hx + s.facing * 20, cy - 30, hx + s.facing * 70, cy - 70 + k * 10);
    const lx = s.x + back * (s.w / 2 - 40);
    for (let i = 0; i < 3; i++) g.lineStyle(2, 0x1a1008, alpha).lineBetween(lx - 30 + i * 22, cy + 6, lx - 30 + i * 22, cy + s.h / 2 - 4);
  }

  lampPos(s) { return { x: s.x - s.facing * (s.w / 2 - 40), y: s.y - s.h / 2 + 18 }; }

  /** Darkness layer, then lights and glowing things on top. */
  draw(f, s) {
    const sc = this.arena.scene, L = s.light, gl = this.gl;
    gl.clear();
    if (!L) return;
    const a = f.arena;
    if (!this.rt) this.rt = sc.add.renderTexture(a.minX, 0, a.maxX - a.minX, sc.scale.height).setOrigin(0, 0).setDepth(DEPTH.dark);
    const rt = this.rt, reduce = !!this.arena.reduceFlashes, coding = !!f.boss.code;
    const lampK = reduce && coding ? 0.8 : L.lamp; // steady lamp in place of flashes
    rt.clear().fill(0x000000, 1 - L.ambient);
    const light = (x, y, r, k = 1) => {
      if (k <= 0.01 || r <= 0) return;
      this.brush.setScale((r * 2) / 256).setAlpha(Math.min(1, k));
      rt.erase(this.brush, x - rt.x, y - rt.y);
    };
    const lp = this.lampPos(s), p = this.arena.knight.body;
    if (s.state !== 'dead') light(lp.x, lp.y, 400, lampK);
    light(p.center.x, p.center.y, 180, 1);
    for (const e of f.ents) {
      if (!e.glow || (e.warn !== undefined && !e.armed && e.kind !== 'beam')) continue;
      if (e.seg) { // a lit beam
        if (!e.armed) continue;
        const sg = e.seg, n = 8;
        for (let i = 0; i <= n; i++) light(sg.x0 + ((sg.x1 - sg.x0) * i) / n, sg.y0 + ((sg.y1 - sg.y0) * i) / n, 90, 0.9);
      } else light(e.x, e.y, e.glow * 2.5, 0.9);
    }
    // Glowing things above the dark.
    for (const e of f.ents) this.ent(gl, e, sc.gt, s);
    if (s.state !== 'dead') {
      const col = L.red ? f.def.look.red : f.def.look.lamp;
      gl.fillStyle(col, 0.25 + 0.75 * lampK).fillEllipse(lp.x, lp.y, 64, 50);
      if (lampK > 0.6) gl.fillStyle(0xffffff, 0.5 * lampK).fillEllipse(lp.x, lp.y, 30, 22);
      if (L.eyes) for (const k of [-1, 1]) gl.fillStyle(0xf8f4e0, 1).fillCircle(s.x + s.facing * (s.w / 2 - 22) + k * 9, s.y - s.h / 2 - 16, 5);
      if (f.boss.flags.exhausted) gl.lineStyle(3, 0x9ef0ff, 0.8).strokeEllipse(s.x, s.y - s.h / 2, s.w + 20, s.h + 20);
    }
    const g = reduce && coding ? GLYPHS.get(f.boss.code.p) ?? glyph(f.boss.code.p) : '';
    this.codeText.setText(g).setPosition(s.x, s.y - s.h - 24).setVisible(!!g);
  }

  ent(gl, e, gt, s) {
    if (!KINDS.has(e.kind)) return;
    const a = this.arena.fight.arena;
    if (e.kind === 'beam') {
      const sg = e.seg;
      if (!e.armed) gl.lineStyle(3, TELE_COLORS.zone, 0.9).lineBetween(sg.x0, sg.y0, sg.x1, sg.y1); // 500 ms preview
      else {
        gl.lineStyle(sg.w, 0xeaffc0, 0.75).lineBetween(sg.x0, sg.y0, sg.x1, sg.y1);
        gl.lineStyle(sg.w * 0.35, 0xffffff, 0.9).lineBetween(sg.x0, sg.y0, sg.x1, sg.y1);
      }
    } else if (e.kind === 'mote') {
      const k = Math.min(1, e.glow / 70);
      gl.fillStyle(MOTE, 0.12 + 0.35 * k).fillCircle(e.x, e.y, 12 + 28 * k);
      gl.fillStyle(MOTE, 0.6 + 0.4 * k).fillCircle(e.x, e.y, 6 + 4 * k);
      if (!e.harmless) gl.lineStyle(3, 0xffffff, 0.9).strokeCircle(e.x, e.y, e.w / 2);
    } else if (e.kind === 'lure') { // coral like the knight's health bar
      gl.fillStyle(CORAL, 0.3).fillCircle(e.x, e.y, 34);
      gl.fillStyle(CORAL, 1).fillCircle(e.x, e.y, 16);
      const d = e.data;
      if (d.armAt !== undefined) {
        const left = Math.max(0, 1 - (this.arena.fight.t - d.armAt) / d.armMs);
        gl.lineStyle(4, 0xff3b3b, 0.9).strokeCircle(e.x, e.y, 20 + d.blast.r * left);
      }
    } else if (e.kind === 'blast') {
      gl.fillStyle(CORAL, 0.55).fillCircle(e.x, e.y, e.w / 2);
    } else if (e.kind === 'larva') {
      const stunned = e.data.stunUntil && this.arena.fight.t < e.data.stunUntil;
      gl.fillStyle(0x8a7a40, 1).fillEllipse(e.x, e.y, e.w, e.h);
      gl.fillStyle(MOTE, stunned ? 0.3 : 0.9).fillCircle(e.x - (e.vx > 0 ? 18 : -18), e.y, 7);
    } else if (e.kind === 'trail') {
      gl.fillStyle(0xeaffa0, 0.45 * Math.max(0, 1 - e.age / e.life)).fillRect(e.x - e.w / 2, e.y - e.h / 2, e.w, e.h);
    } else if (e.kind === 'safe') { // the dark behind her back stays safe
      gl.lineStyle(4, 0x9ef0ff, 0.6 + 0.3 * Math.sin(gt / 120)).strokeRect(e.x - e.w / 2, a.groundY - 30, e.w, 30);
      const [l, r] = s.facing > 0 ? [s.x, a.maxX] : [a.minX, s.x]; // in front of her: the light will fill it
      gl.fillStyle(TELE_COLORS.unblockable, 0.12).fillRect(l, a.ceilY, r - l, a.groundY - a.ceilY);
    } else if (e.kind === 'flare') {
      gl.fillStyle(0xfff8d0, 0.6).fillRect(e.x - e.w / 2, a.ceilY, e.w, a.groundY - a.ceilY);
    }
  }
}
