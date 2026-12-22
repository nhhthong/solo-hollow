// Effects are short recordings from assets/sfx, the fight music is one loop that opens up with the boss's phase, and the
// warnings before an attack are made here with Web Audio.

/* cue: [number of takes (a random one plays), volume]. Files: assets/sfx/<cue><1..n>.mp3, cut by tools/sfx.py. */
export const SAMPLES = {
  swing: [3, 0.1], hit: [2, 0.5], riposte: [1, 0.55], block: [1, 0.5], perfect: [1, 0.45], hurt: [1, 0.4], guardBreak: [1, 0.65],
  jump: [1, 0.15], land: [1, 0.15], break: [1, 0.25], slam: [1, 0.6], roar: [1, 0.35], lamp: [1, 0.8], win: [1, 0.7], lose: [1, 0.5],
};

/* A recipe is a list of tones: { f: [from, to] Hz, ms, vol, type, at: ms after the start } */
const RECIPES = {
  // One cue per telegraph colour (documents/bosses/README.md §1.5), so a windup can be read by ear.
  tele_normal: [{ f: [620, 740], ms: 130, vol: 0.24, type: 'triangle' }],
  tele_unblockable: [{ f: [130, 104], ms: 380, vol: 0.29, type: 'sawtooth' }, { f: [138, 108], ms: 380, vol: 0.23, type: 'sawtooth' }],
  tele_zone: [0, 130].map(at => ({ f: [370, 360], ms: 90, vol: 0.12, type: 'triangle', at })),
  tele_grab: [{ f: [520, 240], ms: 320, vol: 0.31 }],
  tele_counter: [{ f: [1480, 1480], ms: 260, vol: 0.27 }],
};
export const SOUNDS = [...Object.keys(SAMPLES), ...Object.keys(RECIPES)];

/* tools/music.py puts half a second of the loop's other end on both sides, so any stretch of this length is seamless. */
const SONG = { file: 'music/boss.mp3', from: 0.25, length: 123.428625 };
/* Phase 1–4: a low-pass filter keeps the music dark and low, then lets it out. */
const OPEN_HZ = [700, 1400, 3500, 14000], SONG_VOL = [0.055, 0.065, 0.077, 0.09];

export class Sound {
  /** makeContext: () => AudioContext (a test passes an offline one). */
  constructor(on = true, makeContext = () => new (window.AudioContext ?? window.webkitAudioContext)()) {
    this.on = on;
    this.makeContext = makeContext;
    this.ctx = null;
    this.clips = {};  // cue -> decoded takes
    this.song = null; // decoded music, fetched at the first fight
    this.track = null; // the music playing: { src, filter, gain }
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
    return ctx;
  }

  /** A take that fails to load is left out: the cue plays another or stays silent. */
  load() {
    for (const [name, [takes]] of Object.entries(SAMPLES)) {
      const clips = this.clips[name] = [];
      for (let i = 1; i <= takes; i++) this.fetch(`sfx/${name}${i}.mp3`).then(c => clips.push(c)).catch(() => {});
    }
  }

  async fetch(file) { return this.ctx.decodeAudioData(await (await fetch(`assets/${file}`)).arrayBuffer()); }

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

  voice({ f, ms, vol, type = 'sine' }, t) {
    const { ctx } = this, end = t + ms / 1000, gain = ctx.createGain(), src = ctx.createOscillator();
    gain.gain.setValueAtTime(0.0001, t);
    gain.gain.linearRampToValueAtTime(vol, t + 0.006);
    gain.gain.exponentialRampToValueAtTime(0.0001, end);
    src.type = type;
    src.frequency.setValueAtTime(f[0], t); src.frequency.exponentialRampToValueAtTime(f[1], end);
    src.connect(gain).connect(this.out);
    src.start(t); src.stop(end + 0.02);
  }

  /** Fight music for boss phase 1–4; 0 fades it out. */
  music(phase) {
    this.phase = phase;
    if (!this.track) return;
    const { src, filter, gain } = this.track, now = this.ctx.currentTime;
    if (phase) {
      filter.frequency.setTargetAtTime(OPEN_HZ[phase - 1], now, 0.6);
      gain.gain.setTargetAtTime(SONG_VOL[phase - 1], now, 0.6);
    } else {
      gain.gain.setTargetAtTime(0, now, 0.3);
      src.stop(now + 2);
      this.track = null;
    }
  }

  /** Call every frame: starts the music once there is a fight, a running context and the file. */
  update() {
    if (!this.phase || this.track || !this.on || this.held || this.ctx?.state !== 'running') return;
    this.songAsked ??= this.fetch(SONG.file).then(c => { this.song = c; }).catch(() => {});
    if (!this.song) return;
    const { ctx } = this, src = ctx.createBufferSource(), filter = ctx.createBiquadFilter(), gain = ctx.createGain();
    Object.assign(src, { buffer: this.song, loop: true, loopStart: SONG.from, loopEnd: SONG.from + SONG.length });
    filter.frequency.value = OPEN_HZ[0];
    gain.gain.value = 0;
    src.connect(filter).connect(gain).connect(this.out);
    src.start(0, SONG.from);
    this.track = { src, filter, gain };
    this.music(this.phase);
  }
}
