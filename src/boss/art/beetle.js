// Boss 01 beetle: which sprite shows what (contract in index.js).
import { isWaiting } from '../sim.js';

function pickAnim(s, step, ctx) {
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
      if (s.flags.stuck || t === 'spawn') return 'wall_stuck';
      if (s.flags.toppled || t === 'recover') return 'land_exposed'; // topples onto its back, stunned (D-44)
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

function entArt(e) {
  const waiting = isWaiting(e);
  if (e.kind === 'rock' && e.tag === 'bark') return waiting ? null : { fx: 'bark', frame: 0, flipX: false, rot: (e.age ?? 0) / 160, endFx: 'bark' };
  if (e.kind === 'wave') return { fx: 'wave', flipX: e.vx < 0 };
  if (e.kind === 'erupt') return waiting ? null : { fx: 'grub_erupt', flipX: false };
  if (e.kind === 'grub') return { fx: e.vx ? 'grub_crawl' : 'grub_idle', flipX: (e.dir ?? 1) < 0 };
  return null;
}

export default {
  pickAnim, entArt,
  events: { stomp: 'shockwave', land: 'shockwave' },
  phaseTints: [0xffffff, 0xf2eee0, 0xe6e2c0, 0xdad6a4], // the elytra dry to olive
};
