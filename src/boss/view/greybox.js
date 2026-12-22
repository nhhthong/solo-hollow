// Greybox drawing: shapes in place of sprites, for a boss or an entity without art. Strategy tables: BODIES by
// def.look.body, ENTS by entity kind. `p` is what a painter may read, built each frame by the arena:
// { gt, g (boss layer), ge (entity layer), fight, look, color, accent, overlay, lockUntil, glintUntil }.
import { TELE_COLORS, teleColor } from '../bossLogic.js';
import { entRect, isWaiting, currentStep } from '../sim.js';

const ENT_COLORS = { shot: 0xe8d6a0, rock: 0x8c7b6a, egg: 0xd8e8b0, minion: 0x9a8a6a, zone: 0xff9a2e, hitbox: 0xffffff, mud: 0x4a2c1c, maggot: 0xe8e0c0,
  line: 0xf4f8ff, sweep: 0xf4f8ff, puddle: 0x6ac020, glob: 0x8ae03a, ring: 0xc8e0ff, drop: 0x7ab8e0,
  needle: 0xd8d8d8, markNeedle: 0xff9a2e, mist: 0x9ad04a, smoke: 0xb8a890, soldier: 0xe0b020, nest: 0xc8b890, bee: 0xe0b020 };
const dark = (c, k = 0.55) => ((((c >> 16) & 255) * k) << 16) | ((((c >> 8) & 255) * k) << 8) | ((c & 255) * k);

/* ---- boss bodies ---- */

/** Greybox ronin (frog): straw hat, sheathed blade that glints 300 ms before the dash. */
function hatAndBlade(p, s, alpha) {
  const g = p.g, top = s.y - s.h;
  g.fillStyle(0xc8a860, alpha).fillTriangle(s.x - 95, top + 6, s.x + 95, top + 6, s.x, top - 46);
  g.fillStyle(0x8a6a30, alpha).fillRect(s.x - 95, top + 2, 190, 6);
  const hx = s.x - s.facing * 20, hy = s.y - s.h * 0.45;
  g.lineStyle(8, 0x2a2a30, alpha).lineBetween(hx, hy, hx - s.facing * 110, hy + 40);
  g.lineStyle(6, 0xb03a2a, alpha).lineBetween(hx, hy, hx + s.facing * 26, hy - 10);
  if (p.gt < p.glintUntil) drawGlint(g, hx + s.facing * 30, hy - 12);
}

/** A four-point flash: the blade shows 300 ms before the dash (also over sprite art). */
export function drawGlint(g, x, y) {
  g.fillStyle(0xffffff, 1).fillTriangle(x - 26, y, x + 26, y, x, y - 5).fillTriangle(x - 26, y, x + 26, y, x, y + 5);
  g.fillTriangle(x, y - 26, x, y + 26, x - 5, y).fillTriangle(x, y - 26, x, y + 26, x + 5, y);
}

/** Greybox wasp: wings, striped amber diamond, stinger; P4 the stripes glow. */
function waspBody(g, gt, { x, bottom, w, h, facing, body, alpha, glow }) {
  const cy = bottom - h / 2, flap = Math.sin(gt / (glow ? 15 : 30)) * 0.5 + 0.5;
  g.fillStyle(0xdde8f0, 0.25 * alpha).fillEllipse(x - facing * 20, cy - h * 0.35 - flap * 12, w * 1.6, 40 + flap * 16);
  g.fillStyle(body, alpha).fillPoints([{ x, y: bottom - h }, { x: x + w / 2, y: cy }, { x, y: bottom }, { x: x - w / 2, y: cy }], true);
  for (const k of [0.15, 0.35]) g.fillStyle(glow ? 0xff5020 : 0x1a1a1a, alpha).fillRect(x - w * 0.3, cy + h * k - 6, w * 0.6, 10);
  g.fillStyle(0x1a1a1a, alpha).fillTriangle(x - 8, bottom - 4, x + 8, bottom - 4, x - facing * 6, bottom + 22);
  g.fillStyle(0xff5a3a, alpha).fillCircle(x + facing * w * 0.18, bottom - h * 0.8, 6);
}

/** Greybox flyer (horsefly): wings, ellipse body, compound eyes that flash on a lock, hammer unless thrown. */
function flyerBody(p, s, body, alpha) {
  const g = p.g, look = p.look, top = s.y - s.h, cy = s.y - s.h / 2;
  const flap = Math.sin(p.gt / 30) * 0.5 + 0.5;
  g.fillStyle(0xdde8f0, 0.25 * alpha).fillEllipse(s.x - s.facing * 30, top + 10 - flap * 20, 150, 50 + flap * 20);
  g.fillStyle(body, alpha).fillEllipse(s.x, cy, s.w, s.h);
  g.fillStyle(dark(body), alpha).fillEllipse(s.x - s.facing * 30, cy + 20, s.w * 0.55, s.h * 0.5);
  const lit = p.gt < p.lockUntil, eye = lit ? 0xffffff : look.eyes ?? 0x40e0a0;
  for (const k of [0, 1]) g.fillStyle(eye, alpha).fillCircle(s.x + s.facing * (s.w / 2 - 34 - k * 30), top + 40, 22);
  if (!s.flags.unarmed) { // hammer: handle + rusty head under the body
    const hx = s.x + s.facing * 70;
    g.fillStyle(0x5a3a22, alpha).fillRect(hx - 5, cy - 20, 10, 110);
    g.fillStyle(look.accent ?? 0x8b2a1a, alpha).fillRect(hx - 45, cy + 60, 90, 70);
  }
}

/** A block with a darker belly, a horn and an eye. */
function boxBody(p, s, body, alpha) {
  const g = p.g, left = s.x - s.w / 2, top = s.y - s.h;
  g.fillStyle(body, alpha).fillRoundedRect(left, top, s.w, s.h, 16);
  g.fillStyle(dark(p.color), alpha).fillRoundedRect(left + 10, top + s.h * 0.55, s.w - 20, s.h * 0.4, 12);
  const ex = s.x + s.facing * (s.w / 2 - 26), ey = top + s.h * 0.22;
  g.fillStyle(p.accent, alpha).fillTriangle(ex, ey - 14, ex, ey + 14, ex + s.facing * 34, ey);
  g.fillStyle(s.state === 'stagger' ? 0x888888 : 0xff5a3a, alpha).fillCircle(s.x + s.facing * (s.w / 2 - 44), ey, 7);
}

/** def.look.body -> (p, s, body colour, alpha). */
const BODIES = {
  box: boxBody,
  ronin(p, s, body, alpha) { boxBody(p, s, body, alpha); hatAndBlade(p, s, alpha); },
  flyer: flyerBody,
  wasp: (p, s, body, alpha) => waspBody(p.g, p.gt, { x: s.x, bottom: s.y, w: s.w, h: s.h, facing: s.facing, body, alpha, glow: s.phase === 4 }),
  firefly: (p, s, body, alpha) => p.overlay.body(p.g, s, p.look, alpha),
};

/** The boss with its telegraph frame; flash = white (a hit, the transform). */
export function drawBody(p, s, alpha, flash) {
  const g = p.g, left = s.x - s.w / 2, top = s.y - s.h;
  if (s.tele) g.lineStyle(8, teleColor(s.tele), 0.9).strokeRoundedRect(left - 6, top - 6, s.w + 12, s.h + 12, 18);
  BODIES[p.look.body ?? 'box'](p, s, flash ? 0xffffff : s.state === 'stagger' ? 0x6a6a72 : p.color, alpha);
  if (s.dmgMul > 1) g.lineStyle(3, 0x9ef0ff, 0.8).strokeRoundedRect(left, top, s.w, s.h, 16);
}

/** Dizzy stars over a staggered or stunned boss (also over sprite art). */
export function drawStars(p, s) {
  for (let i = 0; i < 3; i++) {
    const a = p.gt / 300 + (i * Math.PI * 2) / 3;
    p.g.fillStyle(0xfff3a0, 1).fillCircle(s.x + Math.cos(a) * 40, s.y - s.h - 20 + Math.sin(a) * 8, 6);
  }
}

/** Only the real body casts a steady shadow on the floor (wasp). */
export function drawShadow(p, x, y, alpha) {
  const fy = p.fight.arena.groundY, k = Math.max(0.6, 1 - (fy - y) / 900);
  p.ge.fillStyle(0x000000, 0.55 * alpha).fillEllipse(x, fy - 2, 120 * k, 18 * k);
}

/* ---- entities ---- */

function cloud(alpha) {
  return (p, e, c) => {
    const n = 6;
    for (let i = 0; i < n; i++) {
      const ox = (i / (n - 1) - 0.5) * e.w * 0.8, oy = Math.sin(p.gt / 300 + i) * 10;
      p.ge.fillStyle(c, alpha * 0.5).fillCircle(e.x + ox, e.y + oy, Math.min(e.w, e.h) * 0.4);
    }
  };
}

/** Entity kind -> (p, e, colour, rect, s). */
const ENTS = {
  mud(p, e, c, r) { // flooded half of the floor (horsefly S7)
    const fy = p.fight.arena.groundY, ripple = Math.sin(p.gt / 220) * 3;
    p.ge.fillStyle(c, 0.85).fillRect(r.left, fy - 22 + ripple, e.w, 50);
    p.ge.fillStyle(0x8a5a2a, 0.9).fillRect(r.left, fy - 24 + ripple, e.w, 4);
  },
  clone(p, e, c, r) { // wasp S4: same body, no shadow (a fake one flickers at 3 Hz from 50%)
    if (e.data.fakeShadow && Math.floor(p.gt / 167) % 2 === 0) drawShadow(p, e.x, e.y + e.h / 2, 0.8);
    waspBody(p.ge, p.gt, { x: e.x, bottom: e.y + e.h / 2, w: e.w, h: e.h, facing: Math.sign(p.fight.player.x - e.x) || 1, body: p.color, alpha: 0.95, glow: false });
    if (e.tele) p.ge.lineStyle(6, TELE_COLORS.normal, 0.9).strokeRoundedRect(r.left - 6, r.top - 6, e.w + 12, e.h + 12, 16);
  },
  bee(p, e, c) { // stagger swarm: the real one has a red edge
    p.ge.fillStyle(c, 1).fillEllipse(e.x, e.y, e.w, e.h * 0.7);
    p.ge.fillStyle(0x1a1a1a, 1).fillRect(e.x - 3, e.y - e.h * 0.35, 6, e.h * 0.7);
    if (e.proxy) p.ge.lineStyle(3, 0xff3b3b, 1).strokeEllipse(e.x, e.y, e.w + 6, e.h * 0.7 + 6);
  },
  soldier(p, e, c) {
    p.ge.fillStyle(0xdde8f0, 0.3).fillEllipse(e.x, e.y - 14, 50, 20);
    p.ge.fillStyle(c, 1).fillEllipse(e.x, e.y, e.w, e.h);
    p.ge.fillStyle(0x1a1a1a, 1).fillRect(e.x - 4, e.y - e.h / 2, 8, e.h);
  },
  mist: cloud(0.4),
  smoke: cloud(0.75),
  puddle(p, e, c) { p.ge.fillStyle(c, 0.7).fillEllipse(e.x, p.fight.arena.groundY - 6, e.w, 22); },
  line(p, e, c, r) { p.ge.fillStyle(c, 0.35 + 0.3 * Math.sin(p.gt / 40)).fillRect(r.left, e.y - 3, e.w, 6); }, // the slash still to cut
  zone(p, e, c, r, s) { // ground marker; takes the boss's telegraph colour while it winds up off screen
    p.ge.fillStyle(s.tele ? teleColor(s.tele) : TELE_COLORS.zone, s.tele ? 0.75 : 0.4).fillEllipse(e.x, e.y, e.w, e.h);
  },
};

/** Any other kind: a rounded box, or its orange warning zone until it arms. */
function boxEnt(p, e, c, r) {
  const ge = p.ge, fy = p.fight.arena.groundY;
  const box = () => ge.fillStyle(c, e.harmless ? 0.45 : 1).fillRoundedRect(r.left, r.top, e.w, e.h, Math.min(10, e.w / 3, e.h / 3));
  if (!isWaiting(e)) box();
  else if (e.marker === 'floor') { // about to fall: the column under it and the entity itself
    ge.fillStyle(TELE_COLORS.zone, 0.12).fillRect(r.left, r.top, e.w, fy - r.top);
    ge.fillStyle(TELE_COLORS.zone, 0.5).fillRect(r.left, fy - 10, e.w, 10);
    box();
  } else {
    ge.fillStyle(TELE_COLORS.zone, 0.22).fillRect(r.left, r.top, e.w, e.h);
    ge.lineStyle(2, TELE_COLORS.zone, 0.8).strokeRect(r.left, r.top, e.w, e.h);
  }
}

/** Draw entity e; s: fight snapshot. */
export function drawEnt(p, e, s) {
  const c = e.look?.color ?? ENT_COLORS[e.kind] ?? 0xcccccc, r = entRect(e);
  if (e.attached) p.ge.fillStyle(c, 0.18).fillRect(r.left, r.top, e.w, e.h); // effect area (e.g. a sound cone)
  else if (e.submerged) p.ge.fillStyle(c, 1).fillRect(e.x - 4, p.fight.arena.groundY - 34, 8, 26); // only the snorkel shows in mud
  else (ENTS[e.kind] ?? boxEnt)(p, e, c, r, s);
}

/* ---- arena effects ---- */

/** Light rain over the arena once the frog's sac fires (S6). */
export function drawRain(p) {
  const ge = p.ge, a = p.fight.arena, t = p.gt;
  ge.lineStyle(2, 0xa8c8f0, 0.35);
  for (let i = 0; i < 60; i++) {
    const x = a.minX + ((i * 97 + t * 0.15) % (a.maxX - a.minX)), y = a.ceilY + ((i * 53 + t * 0.9) % (a.groundY - a.ceilY));
    ge.lineBetween(x, y, x - 6, y + 22);
  }
}

/** Faint diagonal line from the wasp to where it will dive, while the windup tracks the knight. */
export function drawDiveLine(p) {
  const f = p.fight, st = currentStep(f);
  if (!(st?.t === 'telegraph' && st.line) || f.boss.hidden) return;
  const b = f.boss, x1 = f.player.x, y1 = f.arena.groundY, n = 12;
  p.ge.lineStyle(3, 0xffffff, 0.35);
  for (let i = 0; i < n; i += 2) {
    const a = i / n, c = (i + 1) / n;
    p.ge.lineBetween(b.x + (x1 - b.x) * a, b.y + (y1 - b.y) * a, b.x + (x1 - b.x) * c, b.y + (y1 - b.y) * c);
  }
}
