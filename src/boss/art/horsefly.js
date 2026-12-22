// Boss 02 horsefly: which sprite shows what (contract in index.js).
import { isWaiting } from '../sim.js';

/**
 * It hovers with its hammer; without it (thrown) it hovers bare.
 * fly steps: 'above' = tracking over the knight (hammer raised), 'ground' = the drop, 'hover'/'ceil' = flying off.
 */
function pickAnim(s, step, ctx) {
  if (s.hidden) return null;
  if (s.state === 'dead') return 'death';
  if (s.state === 'intro' || s.state === 'transform') return 'roar';
  if (s.state === 'stagger') return 'stagger_ground';
  const hover = s.flags.unarmed ? 'unarmed_hover' : 'idle_hover';
  if (s.state !== 'skill') return ctx.moving ? (s.flags.unarmed ? 'unarmed_hover' : 'fly') : hover;
  const t = step?.t, to = step?.to;
  if (t === 'fly' && (to === 'hover' || to === 'ceil')) return s.skill === 'eggCeiling' ? 'lay_eggs' : s.flags.unarmed ? 'unarmed_hover' : 'fly';
  switch (s.skill) {
    case 'hammerSlam':
      if (t === 'fly' && to === 'ground') return 'slam_drop';
      if (s.flags.stuck || t === 'recover' || t === 'killTag' || t === 'spawn' && step.kind === 'wave' || t === 'wait') return 'hammer_stuck';
      return 'slam_windup';
    case 'hammerSpin':
      return t === 'face' || t === 'recover' ? hover : 'spin';
    case 'hammerThrow':
    case 'bloodLance':
      if (t === 'lunge') return 'lance_dash';
      if (s.hold || t === 'holdWait') return 'drain';
      if (step?.kind === 'grab' || t === 'lock') return 'lance_windup';
      if (s.skill === 'bloodLance' || s.flags.unarmed) return hover; // unarmed: waiting for the hammer to fly back
      if (t === 'face' || t === 'telegraph') return 'throw_windup';
      if (t === 'spawn') return 'throw_release';
      return t === 'recover' ? 'catch' : hover;
    case 'zigzagDash':
      return t === 'lunge' ? 'zigzag' : 'fly';
    case 'eggCeiling':
      return 'lay_eggs';
    case 'mudFlood':
      return 'roar';
    default:
      return ctx.moving ? 'fly' : hover;
  }
}

/**
 * The hammer spins wherever it flies; an egg cluster hangs from the ceiling and hatches where it
 * ends; a maggot falls curled up, crawls on the floor and shows only its snorkel in the mud; mud is a row of tiles.
 */
function entArt(e) {
  const waiting = isWaiting(e);
  if (e.kind === 'hammer') return { fx: 'hammer', flipX: (e.vx ?? 0) < 0 };
  if (e.kind === 'wave') return { fx: 'wave', flipX: e.vx < 0 };
  if (e.kind === 'egg') return { fx: 'egg_idle', flipX: false, endFx: 'egg_hatch' };
  if (e.kind === 'maggot') {
    if (waiting) return null;
    if (e.submerged) return { fx: 'snorkel', flipX: (e.dir ?? 1) < 0 };
    if (!e.onFloor) return { fx: 'maggot_lunge', frame: 0, flipX: (e.dir ?? 1) < 0 };
    return { fx: 'maggot_crawl', flipX: (e.dir ?? 1) < 0 };
  }
  if (e.kind === 'mud') return { fx: 'mud', flipX: false, tile: true };
  return null;
}

export default {
  pickAnim, entArt,
  events: { slam: 'shockwave' }, // the hammer hits the floor
  phaseTints: [0xffffff, 0xfbecea, 0xf6dcd8, 0xf0c8c0], // it reddens
};
