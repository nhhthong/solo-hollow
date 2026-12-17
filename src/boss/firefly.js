// Boss 05 firefly mechanics (documents/bosses/05-firefly-matriarch.md): flash codes, light, motes, lures,
// larvae, blackout, toxic blood, waning lamp and the last flare. Pure: registers into STEPS / PASSIVES.
import { spawn, kill, emit, spd, dmgOf, hitPlayer, damageBoss, minionCount } from './fight.js';
import { STEPS, PASSIVES, aimAt } from './steps.js';

/** Flash codes (ms on/off, starting lit) or 'rise' (fades in over 800 ms). Each skill has its own. */
export const CODES = Object.freeze({
  coldBeams: [600],
  syncSwarm: [150, 250, 150],
  lanternDash: [150, 300, 150, 300, 150],
  lureLights: [500, 250, 150],
  glowworms: 'rise',
  blackout: [500, 500, 500, 500, 500], // 3 slow blinks (1 Hz)
  finalFlare: [600, 400, 600, 400, 600],
});
export const codeMs = c => (c === 'rise' ? 800 : c.reduce((a, b) => a + b, 0));
/** Lamp level 0..1 at ms into a code. */
export function codeLevel(c, ms) {
  if (c === 'rise') return Math.max(0, Math.min(1, ms / 800));
  let t = 0;
  for (let i = 0; i < c.length; i++) { t += c[i]; if (ms < t) return i % 2 ? 0 : 1; }
  return 0;
}
/** Times (ms) at which the lamp lights up: two flashes are never closer than 1/3 s (≤ 3 flashes per second). */
export function flashStarts(c) {
  if (c === 'rise') return [0];
  const out = [];
  let t = 0;
  c.forEach((ms, i) => { if (i % 2 === 0) out.push(t); t += ms; });
  return out;
}
/** A telegraph step that plays a code (raw: the pattern is not scaled by difficulty). */
export const code = id => ({ t: 'telegraph', kind: 'normal', ms: codeMs(CODES[id]), code: CODES[id], raw: true });

const LAMP = [1, 0.82, 0.64, 0.45]; // lamp dims by phase (diegetic HP, §2)
const AMBIENT = 0.6, DARK = 0.15;

/* Light, every frame: ambient (1 = fully lit) and the lamp (0..1, red when toxic, eyes only when out). */
PASSIVES.lantern = {
  tick(f) {
    const b = f.boss, P = f.phase;
    let lamp = LAMP[P - 1];
    if (P === 4) lamp *= Math.max(0.35, b.hp / (b.maxHp * 0.25)); // the lamp burns out (Đèn Tàn)
    const bo = f.blackout, dark = !!(bo && f.t >= bo.darkAt && f.t < bo.darkAt + bo.darkMs) || b.state === 'stagger';
    if (bo && f.t >= bo.darkAt - codeMs(CODES.blackout) && f.t < bo.darkAt) lamp *= codeLevel(CODES.blackout, f.t - (bo.darkAt - codeMs(CODES.blackout)));
    if (dark) lamp = 0;
    if (b.code) { // codes always read, even in the dark
      const k = codeLevel(b.code.p, f.t - b.code.at);
      lamp = k > 0 ? Math.max(lamp, k) : lamp * 0.15;
    }
    if (b.state === 'dead') lamp = 0;
    f.light = { ambient: dark ? DARK : AMBIENT, lamp, red: !!f.toxic?.red, dark, eyes: dark && b.state !== 'dead' };
  },
};

/** S1: n beams fanned evenly across the lower half circle from the lamp; warn ms orange preview, then activeMs. */
STEPS.beams = {
  start(f, s) {
    const b = f.boss, a = f.arena, x0 = b.x, y0 = b.y - b.h / 2;
    for (let i = 0; i < s.n; i++) {
      const ang = (Math.PI * (i + 0.5)) / s.n, dx = Math.cos(ang), dy = Math.sin(ang);
      let len = (a.groundY - y0) / dy; // to the floor, or a wall first
      if (dx > 1e-6) len = Math.min(len, (a.maxX - x0) / dx);
      if (dx < -1e-6) len = Math.min(len, (a.minX - x0) / dx);
      const x1 = x0 + dx * len, y1 = y0 + dy * len;
      spawn(f, { kind: 'beam', seg: { x0, y0, x1, y1, w: s.w }, x: (x0 + x1) / 2, y: (y0 + y1) / 2, w: Math.abs(x1 - x0) + s.w, h: Math.abs(y1 - y0) + s.w,
        dmg: s.dmg, warn: s.warn, life: s.warn + s.activeMs, skillOnly: true, glow: 40 });
    }
    emit(f, 'beams', { n: s.n });
  },
};

/** S2: motes drift (or sit in rows for the relay wave) and flash together every cycle ms; preview ms brighter first.
 *  wave: the flash runs from one wall to the other at wave px/s. 1 hit breaks one. */
STEPS.motes = {
  start(f, s) {
    const a = f.arena, rows = s.rows ?? 0, from = f.rng() < 0.5 ? a.minX : a.maxX;
    for (let i = 0; i < s.n; i++) {
      let x, y;
      if (rows) { // 3 rows; the lowest can be jumped
        const per = Math.ceil(s.n / rows), r = Math.floor(i / per), c = i % per;
        x = a.minX + ((c + 0.5) * (a.maxX - a.minX)) / per; y = a.groundY - 40 - r * 150;
      } else { x = f.rng.range(a.minX + 60, a.maxX - 60); y = f.rng.range(a.ceilY + 140, a.groundY - 60); }
      const delay = s.wave ? (Math.abs(x - from) / s.wave) * 1000 : 0;
      const ang = f.rng() * Math.PI * 2, v = rows ? 0 : spd(f, s.drift ?? 40);
      spawn(f, { kind: 'mote', tag: 'mote', minion: true, ai: 'motes', harmless: true, hp: 1, w: 80, h: 80, x, y,
        vx: Math.cos(ang) * v, vy: Math.sin(ang) * v, dmg: s.dmg, life: s.ms + delay, glow: 20,
        data: { delay, cycle: s.cycle, preview: s.preview, flash: s.flash } });
    }
    emit(f, 'motes', { n: s.n, wave: !!s.wave, from });
  },
  ent(f, e) {
    const d = e.data, a = f.arena, t = e.age - d.delay, k = t > 0 ? t % d.cycle : -1;
    const flashing = t >= d.cycle && k < d.flash, preview = k >= d.cycle - d.preview;
    e.harmless = !flashing;
    e.glow = flashing ? 70 : preview ? 20 + 40 * ((k - (d.cycle - d.preview)) / d.preview) : 20;
    if (e.x < a.minX + 50 || e.x > a.maxX - 50) e.vx = -Math.sign(e.x - (a.minX + a.maxX) / 2) * Math.abs(e.vx);
    if (e.y < a.ceilY + 120 || e.y > a.groundY - 50) e.vy = -Math.sign(e.y - (a.ceilY + a.groundY) / 2) * Math.abs(e.vy);
  },
};

/** S4: coral lure orbs (the knight's HP colour) drift in; within armR they arm, explode after armMs (unblockable).
 *  One spear hit breaks one safely and heals the knight. */
STEPS.lures = {
  start(f, s) {
    const b = f.boss;
    for (let i = 0; i < s.n; i++) {
      spawn(f, { kind: 'lure', tag: 'lure', ai: 'lures', harmless: true, hp: 1, onBreak: 'lureBreak', w: 44, h: 44,
        x: b.x + (i - (s.n - 1) / 2) * 90, y: b.y - b.h - 30 - (i % 2) * 40, life: s.lifeMs, onExpire: 'lureBlast', glow: 40,
        data: { speed: spd(f, s.speed), armR: s.armR, armMs: s.armMs, blast: s.blast } });
    }
    emit(f, 'lures', { n: s.n });
  },
  ent(f, e) {
    const d = e.data, p = f.player, py = (p.top + p.bottom) / 2;
    if (d.armAt !== undefined) {
      if (f.t - d.armAt >= d.armMs) { kill(f, e); STEPS.lureBlast.expire(f, e); }
      return;
    }
    if (Math.hypot(p.x - e.x, py - e.y) <= d.armR) { d.armAt = f.t; e.vx = 0; e.vy = 0; emit(f, 'lureArm'); return; }
    aimAt(f, e, 0, d.speed);
  },
};
STEPS.lureBlast = {
  expire(f, e) {
    const bl = e.data.blast;
    spawn(f, { kind: 'blast', x: e.x, y: e.y, w: bl.r * 2, h: bl.r * 2, dmg: bl.dmg, unblockable: true, life: 150, glow: bl.r });
    emit(f, 'lureBlast', { x: e.x });
  },
};
STEPS.lureBreak = { brk(f) { emit(f, 'healPlayer', { amt: 3 }); } };

/** S5: glowworms crawl to the knight and latch on: dps + slow until 2 jumps or 2 swings, then drop off stunned 1 s. */
STEPS.glowworms = {
  start(f, s) {
    const b = f.boss;
    for (let i = 0; i < s.n && minionCount(f, 'larva') < s.cap; i++) {
      spawn(f, { kind: 'larva', tag: 'larva', minion: true, ai: 'larva', onTouch: 'latch', hp: 2, w: 50, h: 26,
        x: b.x + (i - 1) * 60, y: f.arena.groundY - 13, glow: 30, data: { speed: s.speed, dps: s.dps, slow: s.slow } });
    }
    emit(f, 'larvae');
  },
};
STEPS.larva = {
  ent(f, e, dt) {
    const d = e.data, p = f.player, a = f.arena;
    if (d.latched) {
      e.x = p.x - (p.facing ?? 1) * 20; e.y = p.top + 40; e.vx = 0; e.vy = 0;
      f.slow = { speed: (f.slow?.speed ?? 1) * (1 - d.slow), jump: f.slow?.jump ?? 1 };
      d.tick -= dt;
      if (d.tick <= 0) {
        d.tick += 1000;
        hitPlayer(f, { dmg: dmgOf(f, d.dps), sourceX: e.x, unblockable: true, ignoreIframes: true, noIframes: true });
      }
      if ((f.jumps ?? 0) - d.j0 >= 2 || (f.swings ?? 0) - d.s0 >= 2) { // shaken off
        Object.assign(d, { latched: false, stunUntil: f.t + 1000 });
        e.y = a.groundY - e.h / 2; e.harmless = true;
        emit(f, 'larvaOff');
      }
      return;
    }
    if (d.stunUntil && f.t < d.stunUntil) { e.vx = 0; return; }
    if (d.stunUntil) { d.stunUntil = 0; e.harmless = false; }
    e.vx = Math.sign(p.x - e.x) * spd(f, d.speed);
  },
};
STEPS.latch = {
  touch(f, e) {
    const d = e.data;
    if (d.latched) return;
    Object.assign(d, { latched: true, tick: 1000, j0: f.jumps ?? 0, s0: f.swings ?? 0 });
    e.harmless = true;
    emit(f, 'latch');
  },
};

/* S6 (75%): every cycleMs, 3 slow blinks then darkness for darkMs; meanwhile only the listed skills are used. */
PASSIVES.blackout = {
  start(f, p) { f.blackout = { darkAt: f.t + codeMs(CODES.blackout), darkMs: 5000, cycleMs: 15000, only: ['lanternDash', 'lureLights'] }; },
  tick(f) {
    const bo = f.blackout;
    if (!bo) return;
    const dark = f.t >= bo.darkAt && f.t < bo.darkAt + bo.darkMs;
    if (dark !== !!bo.on) {
      bo.on = dark;
      f.exclude = dark ? Object.keys(f.def.skills).filter(id => !bo.only.includes(id)) : [];
      emit(f, dark ? 'lightsOut' : 'lightsOn');
    }
    if (f.t >= bo.darkAt + bo.darkMs) bo.darkAt += bo.cycleMs;
  },
};
/** Start (or restart now) the blackout cycle. */
STEPS.blackout = { start(f) { (f.passives ??= {}).blackout = { on: true }; PASSIVES.blackout.start(f); } };

/** S7 (25%): fly to and eat every mote and larva (each +1 s of red), then the lamp turns red. */
STEPS.devour = {
  start(f, s, st) {
    st.ms = 0; st.n = 0;
    for (const e of f.ents) if (e.tag === 'larva' && e.data.latched) { kill(f, e); st.n++; }
    f.boss.air = true; f.boss.kin = true;
  },
  update(f, s, st, dt) {
    const b = f.boss;
    st.ms += dt;
    const prey = f.ents.filter(e => !e.dead && (e.tag === 'mote' || e.tag === 'larva'));
    if (!prey.length || st.ms >= s.maxMs) { f.run.vars.eaten = st.n; return true; }
    const e = prey.reduce((m, x) => (Math.hypot(x.x - b.x, x.y - b.y) < Math.hypot(m.x - b.x, m.y - b.y) ? x : m));
    const ty = Math.min(f.arena.groundY, e.y + b.h / 2), v = spd(f, s.speed) * dt / 1000, dx = e.x - b.x, dy = ty - b.y, d = Math.hypot(dx, dy);
    if (Math.abs(dx) > 4) b.facing = Math.sign(dx);
    if (d <= v + 30) { kill(f, e); st.n++; emit(f, 'devour'); } else { b.x += (dx / d) * v; b.y += (dy / d) * v; }
    return false;
  },
  end(f) { f.boss.kin = false; },
};
/* Toxic blood: red redMs (+1 s per prey) / yellow yellowMs in turn; a spear hit while red sprays 6 back (unblockable). */
PASSIVES.toxic = {
  start(f) { f.toxic = { at: f.t, redMs: 2500 + (f.run?.vars.eaten ?? 0) * 1000, yellowMs: 3000, red: true }; emit(f, 'toxic'); },
  tick(f) {
    const tx = f.toxic;
    if (!tx) return;
    tx.red = (f.t - tx.at) % (tx.redMs + tx.yellowMs) < tx.redMs;
  },
  spear(f) {
    if (!f.toxic?.red || f.boss.state === 'dead') return;
    hitPlayer(f, { dmg: dmgOf(f, 6), sourceX: f.boss.x, unblockable: true });
    emit(f, 'toxicSplash');
  },
};

/* Đèn Tàn (25%): the boss loses 0.4% maxHP/s; at ≤ 5% she casts the last flare once. */
PASSIVES.wane = {
  tick(f, p, dt) {
    const b = f.boss;
    if (b.state === 'dead') return;
    damageBoss(f, b.maxHp * (p.perSec ?? 0.004) * dt / 1000, { raw: true, quiet: true });
    if (!f.flared && b.hp > 0 && b.hp <= b.maxHp * 0.05) { f.flared = true; f.forced = 'finalFlare'; }
  },
};

/** Last flare: the safe zone behind her shows for ms, then light fills everything in front of her back (unblockable). */
STEPS.finalFlare = {
  start(f, s, st) {
    const b = f.boss, a = f.arena, back = b.x - b.facing * s.margin, wall = b.facing > 0 ? a.minX : a.maxX;
    st.left = s.ms;
    st.back = back;
    b.tele = { kind: 'unblockable', ms: s.ms };
    spawn(f, { kind: 'safe', harmless: true, skillOnly: true, x: (back + wall) / 2, y: (a.ceilY + a.groundY) / 2, w: Math.abs(back - wall), h: a.groundY - a.ceilY, life: s.ms });
    emit(f, 'telegraph', { kind: 'unblockable', ms: s.ms });
  },
  update(f, s, st, dt) {
    st.left -= dt;
    if (st.left > 0) return false;
    const b = f.boss, a = f.arena, far = b.facing > 0 ? a.maxX : a.minX;
    spawn(f, { kind: 'flare', x: (st.back + far) / 2, y: (a.ceilY + a.groundY) / 2, w: Math.abs(far - st.back), h: a.groundY - a.ceilY + 200,
      dmg: s.dmg, unblockable: true, life: 150, sourceX: b.x });
    b.tele = null;
    emit(f, 'flare');
    return true;
  },
};

