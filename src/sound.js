// Effects are short recordings from assets/sfx; the warnings before an attack and the fight music are made here with
// Web Audio. The music, a drum and bass loop, gets faster and fuller with the boss's phase.

/* cue: [number of takes (a random one plays), volume]. Files: assets/sfx/<cue><1..n>.mp3, cut by tools/sfx.py. */
export const SAMPLES = {
  swing: [3, 0.1], hit: [2, 0.5], riposte: [1, 0.55], block: [1, 0.5], perfect: [1, 0.45], hurt: [1, 0.4], guardBreak: [1, 0.65],
  jump: [1, 0.15], land: [1, 0.15], break: [1, 0.25], slam: [1, 0.6], roar: [1, 0.35], lamp: [1, 0.8], win: [1, 0.7], lose: [1, 0.5],
};

/* A recipe is a list of voices.
 * tone: { f: [from, to] Hz, ms, vol, type, at }   noise: { n: [from, to] filter Hz, ms, vol, filter, q, at }   at: ms after the start */
const RECIPES = {
  // One cue per telegraph colour (documents/bosses/README.md §1.5), so a windup can be read by ear.
  tele_normal: [{ f: [620, 740], ms: 130, vol: 0.24, type: 'triangle' }],
  tele_unblockable: [{ f: [130, 104], ms: 380, vol: 0.29, type: 'sawtooth' }, { f: [138, 108], ms: 380, vol: 0.23, type: 'sawtooth' }],
  tele_zone: [0, 130].map(at => ({ f: [370, 360], ms: 90, vol: 0.12, type: 'triangle', at })),
  tele_grab: [{ f: [520, 240], ms: 320, vol: 0.31 }],
  tele_counter: [{ f: [1480, 1480], ms: 260, vol: 0.27 }],
};
export const SOUNDS = [...Object.keys(SAMPLES), ...Object.keys(RECIPES)];

const BASS = [55, 55, 65.41, 55, 82.41, 73.42, 65.41, 49]; // A minor, one note a beat pair
const KICK = [1, 0, 0, 1, 0, 0, 1, 0];

export class Sound {
  /** makeContext: () => AudioContext (a test passes an offline one). */
  constructor(on = true, makeContext = () => new (window.AudioContext ?? window.webkitAudioContext)()) {
    this.on = on;
    this.makeContext = makeContext;
    this.ctx = null;
    this.clips = {};  // cue -> decoded takes
    this.phase = 0;   // of the music; 0: silent
    this.held = false;
  }

  /** Browsers allow sound only after a tap or a key: call this from one. */
  unlock() {
    try {
      if (!this.ctx) { this.ctx = this.open(this.makeContext()); this.load(); }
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

  /** A take that fails to load is left out: the cue plays another or stays silent. */
  load() {
    for (const [name, [takes]] of Object.entries(SAMPLES)) {
      const clips = this.clips[name] = [];
      for (let i = 1; i <= takes; i++) {
        fetch(`assets/sfx/${name}${i}.mp3`).then(r => r.arrayBuffer()).then(b => this.ctx.decodeAudioData(b)).then(c => clips.push(c)).catch(() => {});
      }
    }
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
    if (SAMPLES[name]) this.clip(name); else this.schedule(RECIPES[name], this.ctx.currentTime);
  }

  clip(name) {
    const clips = this.clips[name];
    if (!clips.length) return; // still loading
    const src = this.ctx.createBufferSource(), gain = this.ctx.createGain();
    src.buffer = clips[Math.floor(Math.random() * clips.length)];
    gain.gain.value = SAMPLES[name][1];
    src.connect(gain).connect(this.out);
    src.start();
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
