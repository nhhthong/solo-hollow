// Which sprite animation a boss shows (pure, no Phaser). Keys follow documents/bosses/README.md §2.2:
// textures `boss.<id>.<sheet>`, animations `boss.<id>.<anim>`, files in assets/bosses/<id>/ + manifest.json.
// Bosses without art keep the greybox drawing.

export const BOSS_ART = ['beetle'];

export const artPath = (id, file) => `assets/bosses/${id}/${file}`;

/**
 * Boss 01 (beetle). s: fight snapshot; step: the timeline step running now (or null);
 * ctx: { moving, held } (held: this skill has grabbed the knight). Returns an anim name of the manifest, or null to hide.
 */
function beetle(s, step, ctx) {
  if (s.hidden) return null;
  if (s.state === 'dead') return 'death';
  if (s.state === 'intro') return 'hiss';
  if (s.state === 'stagger') return 'stagger';
  if (s.state === 'transform') return 'transform';
  if (s.state !== 'skill') return ctx.moving ? 'walk' : 'idle';
  const t = step?.t;
  switch (s.skill) {
    case 'hornCharge':
      if (t === 'dash') return 'charge_run';
      if (s.flags.stuck || t === 'spawn' || t === 'recover') return 'wall_stuck';
      return 'charge_windup';
    case 'hornScoop':
      if (t === 'dash') return 'scoop';
      return t === 'recover' ? 'idle' : 'charge_windup';
    case 'stomp':
      return t === 'face' || t === 'telegraph' ? 'stomp_raise' : 'stomp_slam';
    case 'elytraDive':
      if (s.flags.bellyUp || t === 'recover') return 'land_exposed';
      if (t === 'fall' || t === 'spawn') return 'fly_down';
      return 'fly_up';
    case 'stridulate':
      return t === 'recover' || t === 'next' ? 'idle' : 'hiss';
    case 'pincerGrab':
      if (s.hold || t === 'holdWait') return 'pincer_hold';
      if (t === 'recover') return ctx.held ? 'throw' : 'idle';
      return 'pincer_windup';
    case 'grubBurst':
      return t === 'recover' ? 'idle' : 'burrow_stomp';
    default:
      return ctx.moving ? 'walk' : 'idle';
  }
}

const PICKERS = { beetle };

/** Anim name for boss `id`, or undefined when that boss has no art (draw the greybox). */
export function pickAnim(id, s, step, ctx = {}) {
  const pick = PICKERS[id];
  return pick ? pick(s, step, { moving: false, held: false, ...ctx }) : undefined;
}

/** Phaser animation configs from a manifest: [{ key, texture, start, end, rate, repeat }]. */
export function animConfigs(id, manifest) {
  return Object.entries(manifest.anims).map(([name, a]) => ({
    key: `boss.${id}.${name}`, texture: `boss.${id}.${a.sheet}`,
    start: a.start ?? 0, end: a.end ?? manifest.sheets[a.sheet] - 1, rate: a.rate, repeat: a.repeat,
  }));
}

// FX sheets (manifest.fx, textures `boss.<id>.fx_<name>`): how each one plays, as animation `boss.<id>.fx_<name>`.
// bark starts at frame 1: frame 0 is the whole chunk, drawn while it falls; 1-3 are its burst on landing.
const FX_ANIMS = {
  shockwave: { rate: 12, repeat: 0 },
  wave: { rate: 9, repeat: -1 },
  bark: { start: 1, rate: 14, repeat: 0 },
  grub_idle: { rate: 5, repeat: -1 },
  grub_crawl: { rate: 8, repeat: -1 },
  grub_erupt: { rate: 20, repeat: 0 }, // the mound is live for 200 ms (warn 600 of life 800)
};

/** Phaser animation configs for a manifest's FX sheets, same shape as animConfigs. */
export function fxConfigs(id, manifest) {
  return Object.entries(manifest.fx ?? {}).map(([name, s]) => {
    const a = FX_ANIMS[name] ?? { rate: 10, repeat: 0 };
    return { key: `boss.${id}.fx_${name}`, texture: `boss.${id}.fx_${name}`, start: a.start ?? 0, end: s.frames - 1, rate: a.rate, repeat: a.repeat };
  });
}

/**
 * Sprite for a beetle entity (fight.js ent), or null to keep the greybox (e.g. a warning marker).
 * { fx: sheet name, frame?: fixed frame instead of playing the anim, flipX, rot?: radians, endFx?: one-shot where it ends }.
 * The art faces right.
 */
function beetleEnt(e) {
  const waiting = e.warn !== undefined && !e.armed;
  if (e.kind === 'rock' && e.tag === 'bark') return waiting ? null : { fx: 'bark', frame: 0, flipX: false, rot: (e.age ?? 0) / 160, endFx: 'bark' };
  if (e.kind === 'wave') return { fx: 'wave', flipX: e.vx < 0 };
  if (e.kind === 'erupt') return waiting ? null : { fx: 'grub_erupt', flipX: false };
  if (e.kind === 'grub') return { fx: e.vx ? 'grub_crawl' : 'grub_idle', flipX: (e.dir ?? 1) < 0 };
  return null;
}

const ENT_PICKERS = { beetle: beetleEnt };

/** FX sprite spec for entity e of boss `id`, or null when it has none (draw the greybox). */
export function entArt(id, e) {
  return ENT_PICKERS[id]?.(e) ?? null;
}

/** One-shot FX for a fight event: { fx, at: 'boss' } or null. Shockwave when the beetle slams the floor. */
export function eventFx(id, type) {
  return id === 'beetle' && (type === 'stomp' || type === 'land') ? { fx: 'shockwave' } : null;
}
