// Boss 03 frog: which sprite shows what (contract in index.js).
import { ARENA } from '../sim.js';

/** ctx.anim (the anim playing now) tells apart steps of one kind: which cut of the combo, which attack a recovery ends. */
function pickAnim(s, step, ctx) {
  if (s.hidden) return null;
  if (s.state === 'dead') return 'death';
  if (s.state === 'intro' || s.state === 'transform') return 'transform';
  if (s.state === 'stagger') return 'stagger';
  if (s.state !== 'skill') return ctx.moving ? 'hop' : 'idle';
  const t = step?.t, was = ctx.anim;
  switch (s.skill) {
    case 'iaidoFlash':
      if (t === 'recover') return 'resheathe';
      if (s.y < ARENA.groundY - 10) return 'wall_cling';
      if (t === 'telegraph') return step.raw ? 'blade_glint' : 'sheathe_crouch'; // raw: the 300 ms after the glint
      return t === 'face' && was !== 'iaido_dash' ? 'sheathe_crouch' : 'iaido_dash';
    case 'tongueLash':
      if (s.hold || t === 'holdWait') return 'tongue_pull';
      if (t === 'recover') return 'idle';
      return t === 'face' || t === 'telegraph' ? 'tongue_windup' : 'tongue_out';
    case 'stillStance':
      if (t === 'warpBehind' || t === 'hitbox') return 'counter_slash';
      if (t === 'dash') return 'ambush_bite';
      if (t === 'recover') return was === 'counter_slash' || was === 'ambush_bite' ? was : 'idle';
      return 'still_stance';
    case 'tripleCombo':
      if (s.flags.stuck || t === 'recover') return 'sword_stuck';
      if (t === 'hitbox') return 'combo_3';
      if (t === 'telegraph') return step.kind === 'unblockable' ? 'combo_3_windup' : step.raw ? 'combo_2_windup' : 'combo_1_windup';
      if (t === 'dash') return was === 'combo_2_windup' || was === 'combo_2' ? 'combo_2' : 'combo_1';
      return 'combo_1_windup';
    case 'croakWave':
      if (s.flags.stunned) return 'sac_pop_stun';
      if (t === 'charge') return 'croak_inflate';
      return t === 'recover' ? 'idle' : 'croak_burst';
    case 'leapPlunge':
    case 'poisonRain':
      if (t === 'face' || t === 'leapCharge' || t === 'telegraph') return 'leap_crouch';
      if (t === 'fly') return step.to === 'ground' ? 'plunge' : 'leap_air';
      if (s.y >= ARENA.groundY) return 'land';
      return s.skill === 'poisonRain' ? 'spit' : 'leap_air';
    default:
      return ctx.moving ? 'hop' : 'idle';
  }
}

/** The tongue stretches from the frog's mouth to its tip; a glob turns the way it flies and leaves a puddle. */
function entArt(e) {
  if (e.kind === 'tongue') return { fx: 'tongue', flipX: e.vx < 0, reel: { fx: 'tongue_body', x: 46, y: -166 } };
  if (e.kind === 'drop') return { fx: 'drop', flipX: e.vx < 0, endFx: 'splash' };
  if (e.kind === 'sweep') return { hide: true }; // the dash's light shows it (juice.js, 'blink')
  if (e.kind === 'ring') return { fx: 'sound', flipX: e.vx < 0 };
  if (e.kind === 'glob') return { fx: 'glob', flipX: false, rot: Math.atan2(e.vy, e.vx) };
  if (e.kind === 'puddle') return { fx: 'puddle', flipX: false };
  return null;
}

export default {
  pickAnim, entArt,
  events: {},
  phaseTints: [0xffffff, 0xffffff, 0xffffff, 0xffa878], // P4: warning colours, its skin is poison
  glint: { x: 24, y: -78 }, // the bared strip of blade, from its feet
};
