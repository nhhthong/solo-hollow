// Boss 03 frog: iaido lines, wall cling, charged leap, counter stance, breakable charge, poison puddles.
import { emit, dmgOf, windupMs, damageBoss, clampX, startTele } from '../sim.js';
import { PLAYER_HIT } from '../bossLogic.js';
import { segBoxes } from './spawning.js';
import { register } from './registry.js';

register({ steps: {
  /** Iaido (frog): teleport dist px along facing (to the floor if toFloor), leaving a sweep hitbox along the path for
   *  ~80 ms and a slash line (harmless until a 'cut' step) 70 px above it. */
  blink: {
    start(f, s) {
      const b = f.boss, a = f.arena;
      const x0 = b.x, y0 = b.y, dist = s.dist ?? 900;
      const y1 = s.toFloor ? a.groundY : y0;
      const dx = Math.sqrt(Math.max(0, dist * dist - (y1 - y0) ** 2));
      const x1 = clampX(f, x0 + b.facing * dx, b.w);
      segBoxes(f, x0, y0, x1, y1, s.h ?? 140, 0, { dmg: s.dmg ?? 20, life: 80, kind: 'sweep', knock: s.knock, skillOnly: true });
      segBoxes(f, x0, y0, x1, y1, 40, 70 - 20, { dmg: s.lineDmg ?? 10, harmless: true, kind: 'line', tag: 'slash', skillOnly: true });
      b.x = x1; b.y = y1;
      if (y1 >= a.groundY) { b.kin = false; b.air = false; }
      emit(f, 'blink', { x0, y0, x1, y1 });
    },
  },
  /** Every slash line cuts once (10 dmg) and fades. */
  cut: {
    start(f, s) {
      for (const e of f.ents) if (e.tag === (s.tag ?? 'slash') && !e.dead) { e.harmless = false; e.life = e.age + (s.ms ?? 100); }
      emit(f, 'cut');
    },
  },
  /** Cling to the nearest wall at height px (frog: sticky toe pads), facing the arena. */
  cling: {
    start(f, s) {
      const b = f.boss, a = f.arena, left = b.x - a.minX < a.maxX - b.x;
      b.x = left ? a.minX + b.w / 2 : a.maxX - b.w / 2; b.y = a.groundY - (s.height ?? 250);
      b.facing = left ? 1 : -1; b.kin = true; b.air = true; b.vy = 0;
      emit(f, 'cling');
    },
  },
  /** Crouch for a random min–max ms; the longer the crouch, the farther the leap lands (near–far px). */
  leapCharge: {
    start(f, s, st) {
      const b = f.boss, ms = f.rng.range(s.min, s.max);
      const dist = s.near + ((ms - s.min) / (s.max - s.min)) * (s.far - s.near);
      const x = clampX(f, b.x + b.facing * dist, b.w);
      f.run.vars.aim = { x };
      st.left = windupMs(f, ms);
      b.tele = { kind: 'normal', ms: st.left };
      if (s.pose) b.pose = s.pose;
      emit(f, 'crouch', { ms, dist, x });
    },
    update(f, s, st, dt) { st.left -= dt; return st.left <= 0; },
    end(f) { f.boss.tele = null; f.boss.pose = null; },
  },
  /** Counter stance (frog S4): a spear hit runs s.counter; at the end a knight within s.range runs s.bite, else s.miss. */
  stance: {
    start(f, s, st) {
      st.left = s.ms; f.run.onSpear = 'stance'; f.run.vars.countered = false;
      if (s.pose) f.boss.pose = s.pose;
      startTele(f, 'counter', s.ms);
    },
    spear(f) { f.run.vars.countered = true; emit(f, 'countered'); },
    update(f, s, st, dt) {
      if (st.did) return true;
      st.left -= dt;
      const countered = f.run.vars.countered;
      if (!countered && st.left > 0) return false;
      st.did = true; f.run.onSpear = null; f.boss.tele = null; f.boss.pose = null;
      if (countered) return { push: s.counter };
      return { push: Math.abs(f.player.x - f.boss.x) <= s.range ? s.bite : s.miss ?? [] };
    },
    end(f) { if (f.run) f.run.onSpear = null; f.boss.tele = null; },
  },
  /** Interruptible windup (frog S6): breakHits spear hits during it run s.onBreak instead of continuing. Hits still hurt. */
  charge: {
    start(f, s, st) {
      st.left = windupMs(f, s.ms); f.run.onSpear = 'charge'; f.run.vars.taken = 0;
      startTele(f, s.kind ?? 'normal', st.left);
    },
    spear(f) { const n = ++f.run.vars.taken; damageBoss(f, PLAYER_HIT); emit(f, 'chargeHit', { n }); },
    update(f, s, st, dt) {
      if (st.did) return true;
      st.left -= dt;
      if (f.run.vars.taken >= s.breakHits) { st.did = true; f.run.vars.broken = true; f.run.onSpear = null; f.boss.tele = null; emit(f, 'chargeBroken'); return { push: s.onBreak }; }
      return st.left <= 0;
    },
    end(f) { if (f.run) f.run.onSpear = null; f.boss.tele = null; },
  },
  /** Merge fields into def.mods for the rest of the fight (frog rain: windups −10%); once. */
  mod: {
    start(f, s) {
      if (f.boss.flags[s.flag]) return;
      f.boss.flags[s.flag] = true;
      f.def = { ...f.def, mods: { ...f.def.mods, ...s.mods } };
      emit(f, s.flag);
    },
  },
}, behaviours: {
  /** Landing hook: a poison glob becomes a lingering puddle. */
  puddle: {
    land(f, e) {
      const d = e.data.puddle;
      Object.assign(e, { kind: 'puddle', w: d.w, h: d.h, y: f.arena.groundY - d.h / 2, vx: 0, vy: 0, ay: 0, dmg: dmgOf(f, d.dmg),
        tickMs: d.tickMs, noIframes: true, dieOnHit: false, status: d.status, life: e.age + d.ms, onLand: null, floor: null });
    },
  },
} });
