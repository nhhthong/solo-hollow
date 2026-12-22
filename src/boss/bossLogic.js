// Pure boss rules (README §1, ADR-0001): phases, mutations, skill choice, stagger, difficulty.
export const THRESHOLDS = Object.freeze([75, 50, 25]);
export const PLAYER_HIT = 10;
export const RANGE = Object.freeze({ near: 260, far: 600 });
export const MIN_WINDUP = Object.freeze({ fast: 350, heavy: 700 });
export const TRANSFORM_MS = 1200;
export const STAGGER_CAP = 0.08; // max share of maxHp lost during one stagger
/** Telegraph colours (README §1.5). */
export const TELE_COLORS = Object.freeze({ normal: 0xffd84a, unblockable: 0xff3b3b, zone: 0xff9a2e, grab: 0xb36bff, counter: 0xf4f4ff });
export const teleColor = kind => TELE_COLORS[kind] ?? TELE_COLORS.normal;
export const IDLE = Object.freeze({ 1: [500, 800], 2: [400, 650], 3: [300, 550], 4: [200, 450] });

/** speed: projectile/move speed and windup/recovery divisor; dmg: damage factor (radiant uses a flat value, D-4). */
export const DIFFICULTY = Object.freeze({
  normal: { speed: 0.85, dmg: 0.85 },
  hard: { speed: 1, dmg: 1 },
  radiant: { speed: 1.2, dmg: 1, flatDmg: 40 },
});

/** Phase 1..4 from the hp share: P1 100–75%, P2 75–50%, P3 50–25%, P4 25–0%. */
export function phaseOf(hp, maxHp) {
  const pct = (hp / maxHp) * 100;
  return pct > 75 ? 1 : pct > 50 ? 2 : pct > 25 ? 3 : 4;
}

/** Recovery shrinks 10% per phase from P2, at most −30%. */
export const recoveryMul = phase => 1 - 0.1 * Math.min(3, phase - 1);

/** Thresholds newly crossed going from hpBefore to hpAfter, highest first (each fires once). */
export function crossed(hpBefore, hpAfter, maxHp, done = []) {
  return THRESHOLDS.filter(t => !done.includes(t) && hpAfter <= (maxHp * t) / 100 && hpBefore > (maxHp * t) / 100);
}

export function scaleDmg(dmg, diff) {
  if (!dmg) return 0;
  return diff.flatDmg ?? Math.round(dmg * diff.dmg);
}

/** Windup after difficulty and extra multipliers, never under the README §1.5 floor. */
export function scaleWindup(ms, diff, mul = 1, floor = MIN_WINDUP.fast) {
  return Math.max(Math.min(ms, floor), (ms / diff.speed) * mul);
}

const deepMerge = (a, b) => {
  if (Array.isArray(b) || typeof b !== 'object' || b === null) return b;
  const out = { ...a };
  for (const [k, v] of Object.entries(b)) out[k] = k in (a ?? {}) ? deepMerge(a[k], v) : v;
  return out;
};

/**
 * Def after the mutation at a threshold (immutable). Mutation kinds:
 * { type: 'add', skill, plus } adds def.extraSkills[skill] to the active set;
 * { type: 'upgrade', skill, patch, plus } merges patch into that skill;
 * plus: shallow fields merged into def.mods (speedMul, enrage, flags…).
 */
export function applyMutation(def, threshold) {
  const m = def.mutations?.[threshold];
  if (!m) return def;
  const skills = { ...def.skills };
  if (m.type === 'add') skills[m.skill] = def.extraSkills[m.skill];
  if (m.type === 'upgrade') skills[m.skill] = deepMerge(skills[m.skill], m.patch);
  for (const [id, patch] of Object.entries(m.patches ?? {})) if (skills[id]) skills[id] = deepMerge(skills[id], patch);
  return { ...def, skills, mods: { ...def.mods, ...m.plus }, applied: [...(def.applied ?? []), threshold] };
}

export function rangeOf(dist) {
  return dist < RANGE.near ? 'near' : dist > RANGE.far ? 'far' : 'mid';
}

const rangeOk = (skill, dist) => {
  const r = skill.range ?? 'any';
  if (r === 'any') return true;
  return (Array.isArray(r) ? r : [r]).includes(rangeOf(dist));
};

/**
 * Next skill id. ai: { history: [ids], cdUntil: {id: t}, since: {id: n picks since used} }
 * ctx: { t, phase, dist, minions: {tag: n}, exclude: [ids] }
 * Rules (README §1.4): weight per phase, cooldown, no skill 3 times in a row, range, minion cap, pity.
 */
export function pickSkill(def, ai, ctx, rng) {
  const P = `P${ctx.phase}`;
  const ids = Object.keys(def.skills).filter(id => {
    const s = def.skills[id];
    return (s.weight?.[P] ?? 0) > 0 && !(ctx.exclude ?? []).includes(id) && !(s.only && !ctx.only?.includes(id));
  });
  const [a, b] = ai.history.slice(-2);
  const ok = ids.filter(id => {
    const s = def.skills[id];
    if ((ai.cdUntil[id] ?? -Infinity) > ctx.t) return false;
    if (a === id && b === id) return false;
    if (!rangeOk(s, ctx.dist)) return false;
    if (s.minionCap && (ctx.minions?.[s.minionTag ?? id] ?? 0) >= s.minionCap) return false;
    return true;
  });
  const pity = ok.find(id => def.skills[id].pity && (ai.since[id] ?? 0) >= def.skills[id].pity);
  if (pity) return pity;
  const pool = ok.length ? ok : ids.filter(id => !(a === id && b === id));
  if (!pool.length) return ids[0];
  const total = pool.reduce((n, id) => n + def.skills[id].weight[P], 0);
  let roll = rng() * total;
  for (const id of pool) {
    roll -= def.skills[id].weight[P];
    if (roll < 0) return id;
  }
  return pool[pool.length - 1];
}

/** Book-keeping after a skill starts. */
export function noteUsed(def, ai, id, t) {
  const since = {};
  for (const k of Object.keys(def.skills)) since[k] = k === id ? 0 : (ai.since[k] ?? 0) + 1;
  return {
    history: [...ai.history, id].slice(-6),
    cdUntil: { ...ai.cdUntil, [id]: t + (def.skills[id].cooldownMs ?? 0) },
    since,
  };
}

/** Hit times kept for the stagger window; returns { hits, stagger }. */
export function staggerHit(hits, t, cfg) {
  const kept = [...hits.filter(h => t - h < cfg.windowMs), t];
  return kept.length >= cfg.hits ? { hits: [], stagger: true } : { hits: kept, stagger: false };
}

/** Schema check used by the unit tests for every def. Returns a list of problems. */
export function validateDef(def, { boss = true } = {}) {
  const errs = [];
  const need = ['id', 'name', 'hpHits', 'size', 'skills', 'opener', 'stagger'];
  for (const k of need) if (def[k] === undefined) errs.push(`missing ${k}`);
  const all = { ...def.skills, ...def.extraSkills };
  for (const [id, s] of Object.entries(all)) {
    if (!Array.isArray(s.timeline) || !s.timeline.length) errs.push(`${id}: no timeline`);
    if (!s.weight) errs.push(`${id}: no weight`);
  }
  if (def.opener && !all[def.opener]) errs.push(`opener ${def.opener} unknown`);
  if (def.afterStagger && !all[def.afterStagger]) errs.push(`afterStagger ${def.afterStagger} unknown`);
  if (boss) {
    if (Object.keys(def.skills ?? {}).length !== 5) errs.push('needs 5 base skills');
    for (const t of THRESHOLDS) if (!def.mutations?.[t]) errs.push(`no mutation at ${t}`);
  }
  for (const m of Object.values(def.mutations ?? {})) {
    if (m.type === 'add' && !def.extraSkills?.[m.skill]) errs.push(`mutation adds unknown ${m.skill}`);
    if (m.type === 'upgrade' && !def.skills?.[m.skill]) errs.push(`mutation upgrades unknown ${m.skill}`);
  }
  return errs;
}

/** Every telegraph step in a timeline (recursively), for windup checks. */
export function telegraphs(timeline) {
  const out = [];
  const walk = steps => {
    for (const s of steps ?? []) {
      if (s.t === 'telegraph') out.push(s);
      walk(s.steps); walk(s.then); walk(s.else);
    }
  };
  walk(timeline);
  return out;
}
