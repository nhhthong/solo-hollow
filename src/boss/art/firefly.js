// Boss 05 firefly: which sprite shows what (contract in index.js). Her lamp, the dark and all light are drawn by view/fireflyView.js.
import { ARENA } from '../sim.js';

function pickAnim(s, step, ctx) {
  if (s.hidden) return null;
  if (s.state === 'dead') return 'death';
  if (s.state === 'intro' || s.state === 'transform') return 'transform';
  if (s.state === 'stagger') return s.y < ARENA.groundY ? 'stagger_fall' : 'stagger_land';
  const drift = ctx.moving ? 'fly' : 'hover', t = step?.t;
  if (s.state !== 'skill') return drift;
  switch (s.skill) {
    case 'coldBeams':
    case 'syncSwarm':
      if (t === 'fly') return 'fly';
      if (t === 'face' || t === 'telegraph') return 'cast_windup';
      return t === 'recover' && s.skill === 'coldBeams' ? drift : 'cast';
    case 'lanternDash':
      if (t === 'recover') return drift;
      return t === 'lunge' ? 'dash' : 'dash_windup';
    case 'lureLights':
    case 'glowworms':
      return 'release';
    case 'toxicBlood':
      if (t === 'telegraph') return 'cast_windup';
      return t === 'devour' ? 'devour' : drift;
    case 'finalFlare': // it goes off, she drops and lies there
      if (t === 'fly') return step.to === 'ground' ? 'flare' : 'fly';
      return s.flags.exhausted ? 'exhausted' : 'flare_curl';
    default:
      return drift;
  }
}

/** Motes, lures (cracked once armed) and glowworms (lying still while stunned); beams, trails and blasts are light. */
function entArt(e) {
  const flipX = e.vx < 0;
  if (e.kind === 'mote') return { fx: 'mote', flipX };
  if (e.kind === 'lure') return { fx: e.data.armAt === undefined ? 'lure' : 'lure_armed', flipX: false, endFx: 'lure_break' };
  if (e.kind === 'larva') return e.data.latched ? { fx: 'worm_latched', flipX: false } : { fx: 'worm', flipX, ...(e.vx === 0 && { frame: 0 }) };
  return null;
}

export default {
  pickAnim, entArt,
  events: { toxicSplash: { fx: 'blood', body: true } },
  phaseTints: [0xffffff, 0xffffff, 0xffffff, 0xffffff], // the lamp shows her health
};
