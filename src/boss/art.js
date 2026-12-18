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
