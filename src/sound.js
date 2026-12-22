// All sound is made here with Web Audio: no files to download. Effects are small recipes; a fight has a drum and bass
// loop that gets faster and fuller with the boss's phase.

/* A recipe is a list of voices.
 * tone: { f: [from, to] Hz, ms, vol, type, at }   noise: { n: [from, to] filter Hz, ms, vol, filter, q, at }   at: ms after the start */
const RECIPES = {
  swing: [{ n: [700, 3200], ms: 90, vol: 0.8, filter: 'bandpass', q: 1.2 }],
  hit: [{ n: [2600, 300], ms: 90, vol: 0.64 }, { f: [230, 85], ms: 100, vol: 0.8, type: 'triangle' }],
  riposte: [{ n: [5200, 300], ms: 200, vol: 0.45 }, { f: [180, 42], ms: 340, vol: 0.7, type: 'sine' }, { f: [880, 1320], ms: 240, vol: 0.16, type: 'triangle' }],
  block: [{ n: [1500, 500], ms: 90, vol: 0.8, filter: 'bandpass', q: 2 }, { f: [330, 210], ms: 120, vol: 0.6, type: 'triangle' }],
  perfect: [{ f: [1760, 1750], ms: 620, vol: 0.2 }, { f: [2637, 2630], ms: 480, vol: 0.13 }, { f: [4186, 4180], ms: 260, vol: 0.06 }, { n: [6000, 2400], ms: 80, vol: 0.3, filter: 'highpass' }],
  hurt: [{ f: [210, 65], ms: 220, vol: 0.58, type: 'sawtooth' }, { n: [1300, 200], ms: 140, vol: 0.63 }],
  guardBreak: [{ n: [4200, 200], ms: 420, vol: 0.5 }, { f: [420, 60], ms: 420, vol: 0.35, type: 'square' }],
  jump: [{ f: [250, 430], ms: 100, vol: 0.2 }],
  land: [{ n: [420, 90], ms: 80, vol: 0.75 }],
  break: [{ n: [3400, 700], ms: 120, vol: 0.8, filter: 'bandpass', q: 1 }],
  slam: [{ n: [900, 60], ms: 320, vol: 0.55 }, { f: [95, 34], ms: 380, vol: 0.6 }],
  roar: [{ f: [95, 48], ms: 1000, vol: 0.3, type: 'sawtooth' }, { f: [101, 45], ms: 1000, vol: 0.25, type: 'sawtooth' }, { n: [800, 120], ms: 900, vol: 0.4 }],
  lamp: [{ f: [660, 990], ms: 700, vol: 0.25 }, { f: [990, 1320], ms: 700, vol: 0.18, at: 120 }],
  win: [0, 1, 2, 3].map(i => ({ f: Array(2).fill([440, 554, 659, 880][i]), ms: 700, vol: 0.22, type: 'triangle', at: i * 130 })),
  lose: [0, 1, 2].map(i => ({ f: Array(2).fill([330, 262, 220][i]), ms: 800, vol: 0.22, type: 'triangle', at: i * 240 })),
  // One cue per telegraph colour (documents/bosses/README.md §1.5), so a windup can be read by ear.
  tele_normal: [{ f: [620, 740], ms: 130, vol: 0.24, type: 'triangle' }],
  tele_unblockable: [{ f: [130, 104], ms: 380, vol: 0.29, type: 'sawtooth' }, { f: [138, 108], ms: 380, vol: 0.23, type: 'sawtooth' }],
  tele_zone: [0, 130].map(at => ({ f: [370, 360], ms: 90, vol: 0.12, type: 'triangle', at })),
  tele_grab: [{ f: [520, 240], ms: 320, vol: 0.31 }],
  tele_counter: [{ f: [1480, 1480], ms: 260, vol: 0.27 }],
};
export const SOUNDS = Object.keys(RECIPES);

const BASS = [55, 55, 65.41, 55, 82.41, 73.42, 65.41, 49]; // A minor, one note a beat pair
const KICK = [1, 0, 0, 1, 0, 0, 1, 0];

export class Sound {
  /** makeContext: () => AudioContext (a test passes an offline one). */
  constructor(on = true, makeContext = () => new (window.AudioContext ?? window.webkitAudioContext)()) {
    this.on = on;
    this.makeContext = makeContext;
    this.ctx = null;
    this.phase = 0;   // of the music; 0: silent
    this.held = false;
  }

  /** Browsers allow sound only after a tap or a key: call this from one. */
  unlock() {
    try {
      this.ctx ??= this.open(this.makeContext());
      this.sync();
    } catch { this.on = false; } // no Web Audio: play silently
  }

  open(ctx) {
    this.out = ctx.createDynamicsCompressor();
    const gain = ctx.createGain();
    gain.gain.value = 1.6;
    this.out.connect(gain).connect(ctx.destination);
    const buf = this.noise = ctx.createBuffer(1, ctx.sampleRate, ctx.sampleRate), d = buf.getChannelData(0);
    for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
    return ctx;
  }

  setOn(on) { this.on = on; if (on) this.unlock(); else this.sync(); }
  /** Silence while the menu is open or the tab is hidden. */
  hold(held) { this.held = held; this.sync(); }
  sync() {
    if (!this.ctx) return;
    const run = this.on && !this.held;
    if (run && this.ctx.state !== 'running') this.ctx.resume();
    if (!run && this.ctx.state === 'running') this.ctx.suspend();
  }

  play(name) {
    if (!this.on || this.held || !this.ctx || this.ctx.state !== 'running') return;
    this.schedule(RECIPES[name], this.ctx.currentTime);
  }

  schedule(voices, t0) { for (const v of voices) this.voice(v, t0 + (v.at ?? 0) / 1000); }

  voice({ f, n, ms, vol, type = 'sine', filter = 'lowpass', q = 0.7 }, t) {
    const { ctx } = this, end = t + ms / 1000, gain = ctx.createGain();
    gain.gain.setValueAtTime(0.0001, t);
    gain.gain.linearRampToValueAtTime(vol, t + 0.006);
    gain.gain.exponentialRampToValueAtTime(0.0001, end);
    gain.connect(this.out);
    let src;
    if (f) {
      src = ctx.createOscillator(); src.type = type;
      src.frequency.setValueAtTime(f[0], t); src.frequency.exponentialRampToValueAtTime(f[1], end);
      src.connect(gain);
    } else {
      src = ctx.createBufferSource(); src.buffer = this.noise; src.loop = true;
      const bq = ctx.createBiquadFilter(); bq.type = filter; bq.Q.value = q;
      bq.frequency.setValueAtTime(n[0], t); bq.frequency.exponentialRampToValueAtTime(n[1], end);
      src.connect(bq).connect(gain);
    }
    src.start(t); src.stop(end + 0.02);
  }

  /** Fight music for boss phase 1–4; 0 stops it. */
  music(phase) {
    if (phase && !this.phase) { this.step = 0; this.nextAt = 0; }
    this.phase = phase;
  }

  /** Call every frame: queues the beats of the next 0.2 s. */
  update() {
    if (!this.phase || !this.on || this.held || this.ctx?.state !== 'running') return;
    const now = this.ctx.currentTime;
    if (this.nextAt < now) this.nextAt = now + 0.05; // just started, or the tab slept
    while (this.nextAt < now + 0.2) {
      this.beat(this.step++, this.nextAt);
      this.nextAt += 60 / (92 + this.phase * 10) / 2;
    }
  }

  beat(step, t) {
    const i = step % 8, note = BASS[Math.floor(step / 2) % 8];
    if (KICK[i]) this.voice({ f: [120, 40], ms: 170, vol: 0.12 }, t);
    if (i % 2 === 0) this.voice({ f: [note, note], ms: 300, vol: 0.12, type: 'triangle' }, t);
    if (this.phase >= 2 && i % 2) this.voice({ n: [7000, 5000], ms: 40, vol: 0.05, filter: 'highpass' }, t);
    if (this.phase >= 3 && i === 4) this.voice({ n: [2200, 700], ms: 130, vol: 0.14, filter: 'bandpass' }, t);
    if (this.phase >= 4) this.voice({ f: [note * 4, note * 4], ms: 110, vol: 0.05, type: 'square' }, t);
  }
}
