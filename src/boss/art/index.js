// Sprite art per boss (pure, no Phaser). Keys follow documents/bosses/README.md §2.2: textures `boss.<id>.<sheet>`,
// animations `boss.<id>.<anim>`, files in assets/bosses/<id>/ + manifest.json. A boss without an entry here keeps the
// greybox drawing (view/greybox.js); giving it art = one file like beetle.js and one line in ART.
import beetle from './beetle.js';
import horsefly from './horsefly.js';
import frog from './frog.js';
import firefly from './firefly.js';

/**
 * Each entry:
 * pickAnim(s, step, ctx): an anim name of the manifest, or null to hide. s: fight snapshot; step: the timeline step
 *   running now (or null); ctx: { moving, held, anim } (held: this skill has grabbed the knight; anim: the one playing now).
 * entArt(e): sprite for a fight entity, or null to keep the greybox (e.g. a warning marker), or { hide: true }: { fx: sheet name,
 *   frame?: fixed frame instead of playing the anim, flipX, rot?: radians, endFx?: one-shot where it ends, tile?,
 *   reel?: { fx, x, y } = a strip stretched to the sprite from this point of the boss (from its feet, facing right) }.
 *   The art faces right.
 * events: { fight event: one-shot FX played at the boss's feet, or { fx, body: true }: thrown from its body at the knight }. phaseTints: light tint per phase (diegetic HP).
 * glint?: { x, y } from its feet, facing right: where the blade flashes on the 'glint' event.
 */
const ART = { beetle, horsefly, frog, firefly };

export const BOSS_ART = Object.keys(ART);

export const artPath = (id, file) => `assets/bosses/${id}/${file}`;

/** Anim name for boss `id`, or undefined when that boss has no art (draw the greybox). */
export const pickAnim = (id, s, step, ctx = {}) => ART[id]?.pickAnim(s, step, { moving: false, held: false, ...ctx });

/** FX sprite spec for entity e of boss `id`, or null when it has none (draw the greybox). */
export const entArt = (id, e) => ART[id]?.entArt(e) ?? null;

/** One-shot FX for a fight event: { fx, body? } or null (contract above). */
export function eventFx(id, type) {
  const fx = ART[id]?.events[type];
  return typeof fx === 'string' ? { fx } : fx ?? null;
}

/** Where boss `id`'s blade glints, or undefined. */
export const glintAt = id => ART[id]?.glint;

/** Tint of boss `id`'s art in this phase. */
export const phaseTint = (id, phase) => ART[id]?.phaseTints[phase - 1] ?? 0xffffff;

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
  // horsefly
  hammer: { rate: 20, repeat: -1 },
  egg_idle: { rate: 4, repeat: -1 },
  egg_hatch: { rate: 10, repeat: 0 },
  maggot_crawl: { rate: 8, repeat: -1 },
  maggot_lunge: { rate: 10, repeat: -1 },
  mud: { rate: 5, repeat: -1 },
  snorkel: { rate: 5, repeat: -1 },
  blood_drip: { rate: 9, repeat: 0 },
  // frog
  splash: { rate: 12, repeat: 0 },
  sound: { rate: 12, repeat: -1 },
  glob: { rate: 8, repeat: -1 },
  puddle: { rate: 4, repeat: -1 },
  // firefly
  mote: { rate: 14, repeat: -1 },
  lure: { rate: 2, repeat: -1 },
  worm: { rate: 8, repeat: -1 },
  worm_latched: { rate: 5, repeat: -1 },
  lure_break: { rate: 5, repeat: 0 },
};

/** Phaser animation configs for a manifest's FX sheets, same shape as animConfigs. */
export function fxConfigs(id, manifest) {
  return Object.entries(manifest.fx ?? {}).map(([name, s]) => {
    const a = FX_ANIMS[name] ?? { rate: 10, repeat: 0 };
    return { key: `boss.${id}.fx_${name}`, texture: `boss.${id}.fx_${name}`, start: a.start ?? 0, end: s.frames - 1, rate: a.rate, repeat: a.repeat };
  });
}
