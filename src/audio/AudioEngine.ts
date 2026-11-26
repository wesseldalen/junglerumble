/**
 * Fully procedural audio: every sound effect and the music are synthesised at runtime with the
 * Web Audio API, so the game ships with zero audio assets and all audio is original.
 */

export type SfxName =
  | 'jump'
  | 'land'
  | 'bigLand'
  | 'step'
  | 'stomp'
  | 'bounce'
  | 'eliminated'
  | 'victory'
  | 'click'
  | 'hover'
  | 'crumble'
  | 'creak'
  | 'shatter'
  | 'slam'
  | 'dart'
  | 'alert'
  | 'puff'
  | 'splash'
  | 'rumble'
  | 'section';

type MusicMode = 'menu' | 'game' | 'off';

const midi = (n: number) => 440 * Math.pow(2, (n - 69) / 12);

// A minor pentatonic-flavoured progression: Am – F – C – G
const CHORDS = [
  [57, 60, 64],
  [53, 57, 60],
  [48, 52, 55],
  [55, 59, 62],
];
const SCALE = [57, 60, 62, 64, 67, 69, 72, 74, 76, 79];

class AudioEngine {
  private ctx: AudioContext | null = null;
  private master!: GainNode;
  private musicBus!: GainNode;
  private sfxBus!: GainNode;
  private reverbSend!: GainNode;
  private noise!: AudioBuffer;
  private dangerOsc: OscillatorNode | null = null;
  private dangerGain!: GainNode;

  private musicVolume = 0.6;
  private sfxVolume = 0.8;
  private muted = false;

  private mode: MusicMode = 'off';
  private intensity = 0;
  private schedulerTimer: number | null = null;
  private nextNoteTime = 0;
  private step = 0;
  private melody: (number | null)[] = [];
  private ambienceTimer = 0;
  private lastStepSound = 0;

  /** Must be called from a user gesture (browser autoplay policy). */
  unlock() {
    if (!this.ctx) this.init();
    if (this.ctx && this.ctx.state === 'suspended') void this.ctx.resume();
  }

  private init() {
    const Ctor = window.AudioContext ?? (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    if (!Ctor) return;
    const ctx = new Ctor();
    this.ctx = ctx;

    this.master = ctx.createGain();
    const comp = ctx.createDynamicsCompressor();
    comp.threshold.value = -14;
    comp.ratio.value = 4;
    this.master.connect(comp).connect(ctx.destination);

    this.musicBus = ctx.createGain();
    this.sfxBus = ctx.createGain();
    this.musicBus.connect(this.master);
    this.sfxBus.connect(this.master);

    // Cheap "jungle air" reverb: a feedback delay network.
    this.reverbSend = ctx.createGain();
    this.reverbSend.gain.value = 0.25;
    const d1 = ctx.createDelay(1);
    const d2 = ctx.createDelay(1);
    d1.delayTime.value = 0.137;
    d2.delayTime.value = 0.211;
    const fb = ctx.createGain();
    fb.gain.value = 0.42;
    const lp = ctx.createBiquadFilter();
    lp.type = 'lowpass';
    lp.frequency.value = 2600;
    this.reverbSend.connect(d1);
    this.reverbSend.connect(d2);
    d1.connect(lp);
    d2.connect(lp);
    lp.connect(fb).connect(d1);
    lp.connect(this.master);

    const len = ctx.sampleRate * 1.5;
    this.noise = ctx.createBuffer(1, len, ctx.sampleRate);
    const data = this.noise.getChannelData(0);
    for (let i = 0; i < len; i++) data[i] = Math.random() * 2 - 1;

    this.dangerGain = ctx.createGain();
    this.dangerGain.gain.value = 0;
    this.dangerGain.connect(this.musicBus);

    this.generateMelody();
    this.applyVolumes();
    if (this.mode !== 'off') this.startScheduler();
  }

  setVolumes(music: number, sfx: number, muted: boolean) {
    this.musicVolume = music;
    this.sfxVolume = sfx;
    this.muted = muted;
    this.applyVolumes();
  }

  private applyVolumes() {
    if (!this.ctx) return;
    const t = this.ctx.currentTime;
    this.master.gain.setTargetAtTime(this.muted ? 0 : 1, t, 0.05);
    this.musicBus.gain.setTargetAtTime(this.musicVolume * 0.55, t, 0.05);
    this.sfxBus.gain.setTargetAtTime(this.sfxVolume * 0.9, t, 0.02);
  }

  // ───────────────────────── synthesis helpers ─────────────────────────

  private tone(opts: {
    freq: number;
    to?: number;
    type?: OscillatorType;
    dur: number;
    gain: number;
    attack?: number;
    when?: number;
    bus?: AudioNode;
    reverb?: number;
    detune?: number;
  }) {
    const ctx = this.ctx!;
    const t = opts.when ?? ctx.currentTime;
    const osc = ctx.createOscillator();
    const g = ctx.createGain();
    osc.type = opts.type ?? 'sine';
    osc.frequency.setValueAtTime(opts.freq, t);
    if (opts.detune) osc.detune.value = opts.detune;
    if (opts.to) osc.frequency.exponentialRampToValueAtTime(Math.max(20, opts.to), t + opts.dur);
    const a = opts.attack ?? 0.005;
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(opts.gain, t + a);
    g.gain.exponentialRampToValueAtTime(0.0001, t + opts.dur);
    osc.connect(g).connect(opts.bus ?? this.sfxBus);
    if (opts.reverb) {
      const s = ctx.createGain();
      s.gain.value = opts.reverb;
      g.connect(s).connect(this.reverbSend);
    }
    osc.start(t);
    osc.stop(t + opts.dur + 0.05);
  }

  private noiseBurst(opts: {
    dur: number;
    gain: number;
    type?: BiquadFilterType;
    freq: number;
    to?: number;
    q?: number;
    when?: number;
    bus?: AudioNode;
    attack?: number;
  }) {
    const ctx = this.ctx!;
    const t = opts.when ?? ctx.currentTime;
    const src = ctx.createBufferSource();
    src.buffer = this.noise;
    src.playbackRate.value = 0.8 + Math.random() * 0.4;
    const f = ctx.createBiquadFilter();
    f.type = opts.type ?? 'bandpass';
    f.frequency.setValueAtTime(opts.freq, t);
    if (opts.to) f.frequency.exponentialRampToValueAtTime(opts.to, t + opts.dur);
    f.Q.value = opts.q ?? 1;
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(opts.gain, t + (opts.attack ?? 0.004));
    g.gain.exponentialRampToValueAtTime(0.0001, t + opts.dur);
    src.connect(f).connect(g).connect(opts.bus ?? this.sfxBus);
    src.start(t, Math.random() * 0.5);
    src.stop(t + opts.dur + 0.05);
  }

  // ───────────────────────── sound effects ─────────────────────────

  play(name: SfxName, intensity = 1) {
    const ctx = this.ctx;
    if (!ctx || this.muted) return;
    const now = ctx.currentTime;
    const r = (a: number, b: number) => a + Math.random() * (b - a);
    switch (name) {
      case 'jump':
        this.tone({ freq: r(330, 360), to: 720, type: 'triangle', dur: 0.16, gain: 0.22 });
        this.noiseBurst({ dur: 0.08, gain: 0.08, freq: 1800, q: 0.7 });
        break;
      case 'land':
        this.noiseBurst({ dur: 0.09, gain: 0.18 * intensity, type: 'lowpass', freq: 700 });
        this.tone({ freq: 120, to: 60, dur: 0.08, gain: 0.18 * intensity });
        break;
      case 'bigLand':
        this.noiseBurst({ dur: 0.22, gain: 0.32, type: 'lowpass', freq: 900, to: 200 });
        this.tone({ freq: 110, to: 40, dur: 0.2, gain: 0.35 });
        break;
      case 'step': {
        if (now - this.lastStepSound < 0.08) return;
        this.lastStepSound = now;
        this.noiseBurst({ dur: 0.05, gain: 0.05 + 0.03 * intensity, type: 'bandpass', freq: r(900, 1500), q: 2 });
        this.tone({ freq: r(140, 170), to: 90, dur: 0.05, gain: 0.05 });
        break;
      }
      case 'stomp':
        this.tone({ freq: 420, to: 110, type: 'square', dur: 0.12, gain: 0.12 });
        this.noiseBurst({ dur: 0.1, gain: 0.2, type: 'lowpass', freq: 1200 });
        this.tone({ freq: 660, to: 990, type: 'triangle', dur: 0.12, gain: 0.1, when: now + 0.07 });
        break;
      case 'bounce':
        this.tone({ freq: 160, to: 640, type: 'sine', dur: 0.28, gain: 0.3 });
        this.tone({ freq: 320, to: 1280, type: 'triangle', dur: 0.2, gain: 0.08 });
        break;
      case 'eliminated':
        this.tone({ freq: 520, to: 70, type: 'sawtooth', dur: 0.9, gain: 0.12 });
        this.tone({ freq: 780, to: 100, type: 'square', dur: 0.7, gain: 0.05 });
        [64, 60, 57, 52].forEach((n, i) => this.tone({ freq: midi(n), type: 'triangle', dur: 0.35, gain: 0.12, when: now + 0.5 + i * 0.18, reverb: 0.4 }));
        break;
      case 'victory':
        [60, 64, 67, 72, 67, 72, 76, 79, 84].forEach((n, i) =>
          this.tone({ freq: midi(n), type: 'triangle', dur: 0.35, gain: 0.13, when: now + i * 0.11, reverb: 0.5 }),
        );
        [48, 55, 60].forEach((n) => this.tone({ freq: midi(n), type: 'sine', dur: 1.6, gain: 0.12, when: now + 0.99, attack: 0.05 }));
        break;
      case 'click':
        this.tone({ freq: 620, to: 380, type: 'sine', dur: 0.07, gain: 0.2 });
        this.noiseBurst({ dur: 0.03, gain: 0.08, freq: 3000, q: 2 });
        break;
      case 'hover':
        this.tone({ freq: 900, to: 1000, type: 'sine', dur: 0.04, gain: 0.04 });
        break;
      case 'crumble':
        for (let i = 0; i < 5; i++) this.noiseBurst({ dur: 0.1, gain: 0.12, type: 'lowpass', freq: r(400, 900), when: now + i * 0.04 });
        break;
      case 'creak':
        this.tone({ freq: r(90, 110), to: 70, type: 'sawtooth', dur: 0.25, gain: 0.05 });
        this.noiseBurst({ dur: 0.18, gain: 0.05, freq: 600, q: 8 });
        break;
      case 'shatter':
        this.noiseBurst({ dur: 0.35, gain: 0.35, type: 'lowpass', freq: 1400, to: 200 });
        this.tone({ freq: 90, to: 35, dur: 0.3, gain: 0.3 });
        break;
      case 'slam':
        this.noiseBurst({ dur: 0.4, gain: 0.4, type: 'lowpass', freq: 700, to: 120 });
        this.tone({ freq: 70, to: 30, dur: 0.4, gain: 0.45 });
        break;
      case 'dart':
        this.noiseBurst({ dur: 0.12, gain: 0.12, type: 'bandpass', freq: 2500, to: 900, q: 3 });
        this.tone({ freq: 1400, to: 600, dur: 0.08, gain: 0.04 });
        break;
      case 'alert':
        this.tone({ freq: 700, to: 1100, type: 'square', dur: 0.08, gain: 0.05 });
        this.tone({ freq: 1100, to: 800, type: 'square', dur: 0.08, gain: 0.05, when: now + 0.09 });
        break;
      case 'puff':
        this.noiseBurst({ dur: 0.5, gain: 0.18, type: 'lowpass', freq: 2200, to: 400, attack: 0.05 });
        break;
      case 'splash':
        this.noiseBurst({ dur: 0.45, gain: 0.3, type: 'bandpass', freq: 1200, to: 300, q: 0.8 });
        this.tone({ freq: 300, to: 80, dur: 0.25, gain: 0.12 });
        break;
      case 'rumble':
        this.noiseBurst({ dur: 0.6, gain: 0.12, type: 'lowpass', freq: 220, attack: 0.1 });
        break;
      case 'section':
        [69, 72, 76].forEach((n, i) => this.tone({ freq: midi(n), type: 'triangle', dur: 0.5, gain: 0.08, when: now + i * 0.12, reverb: 0.6 }));
        break;
    }
  }

  // ───────────────────────── music ─────────────────────────

  setMusic(mode: MusicMode) {
    if (this.mode === mode) return;
    this.mode = mode;
    if (!this.ctx) return;
    if (mode === 'off') this.stopScheduler();
    else this.startScheduler();
  }

  /** 0 = calm intro … 4 = final section. */
  setIntensity(level: number) {
    this.intensity = level;
  }

  /** 0..1 — how close the bramble is. Drives a low, uneasy drone. */
  setDanger(amount: number) {
    if (!this.ctx) return;
    if (!this.dangerOsc && amount > 0) {
      const osc = this.ctx.createOscillator();
      osc.type = 'sawtooth';
      osc.frequency.value = 55;
      const lp = this.ctx.createBiquadFilter();
      lp.type = 'lowpass';
      lp.frequency.value = 180;
      osc.connect(lp).connect(this.dangerGain);
      osc.start();
      this.dangerOsc = osc;
    }
    this.dangerGain.gain.setTargetAtTime(amount * 0.22, this.ctx.currentTime, 0.3);
  }

  private generateMelody() {
    // Two 8-step phrases repeated with variation: memorable but not repetitive.
    const steps = 64;
    const out: (number | null)[] = [];
    let idx = 4;
    for (let i = 0; i < steps; i++) {
      const strong = i % 4 === 0;
      const play = strong ? Math.random() < 0.85 : Math.random() < (i % 2 === 0 ? 0.45 : 0.18);
      if (!play) {
        out.push(null);
        continue;
      }
      idx = Math.max(0, Math.min(SCALE.length - 1, idx + Math.floor(Math.random() * 5) - 2));
      out.push(SCALE[idx]);
    }
    // Make bars 3–4 echo bars 1–2 for structure.
    for (let i = 32; i < 48; i++) out[i] = out[i - 32];
    this.melody = out;
  }

  private startScheduler() {
    if (!this.ctx || this.schedulerTimer !== null) return;
    this.nextNoteTime = this.ctx.currentTime + 0.1;
    this.schedulerTimer = window.setInterval(() => this.schedule(), 50);
  }

  private stopScheduler() {
    if (this.schedulerTimer !== null) window.clearInterval(this.schedulerTimer);
    this.schedulerTimer = null;
    this.setDanger(0);
  }

  private schedule() {
    const ctx = this.ctx;
    if (!ctx) return;
    const tempo = this.mode === 'menu' ? 92 : 104 + this.intensity * 3;
    const sixteenth = 60 / tempo / 4;
    while (this.nextNoteTime < ctx.currentTime + 0.25) {
      this.playStep(this.step, this.nextNoteTime, sixteenth);
      this.nextNoteTime += sixteenth;
      this.step = (this.step + 1) % 64;
    }
    // Ambient jungle life
    this.ambienceTimer -= 0.05;
    if (this.ambienceTimer <= 0) {
      this.ambienceTimer = 1.5 + Math.random() * 4;
      if (Math.random() < 0.7) this.bird(ctx.currentTime + 0.05);
      else this.frog(ctx.currentTime + 0.05);
    }
  }

  private playStep(step: number, t: number, len: number) {
    const bar = Math.floor(step / 16) % 4;
    const s = step % 16;
    const chord = CHORDS[bar];
    const bus = this.musicBus;
    const menu = this.mode === 'menu';
    const lvl = menu ? 0 : this.intensity;

    // Soft pad at the start of each bar
    if (s === 0) {
      for (const n of chord) {
        this.tone({ freq: midi(n), type: 'triangle', dur: len * 15, gain: menu ? 0.05 : 0.035, attack: 0.4, when: t, bus, reverb: 0.5, detune: Math.random() * 8 - 4 });
      }
    }
    // Bass
    if (s === 0 || s === 6 || (s === 10 && lvl >= 1) || (s === 12 && !menu)) {
      const root = chord[0] - 12 - (s === 10 ? -7 : 0);
      this.tone({ freq: midi(root), type: 'triangle', dur: len * 3, gain: menu ? 0.12 : 0.18, when: t, bus });
    }
    // Marimba melody (sine + 4th partial gives the woody attack)
    const m = this.melody[step];
    if (m !== null && m !== undefined && (!menu || s % 2 === 0)) {
      const vel = s % 4 === 0 ? 0.12 : 0.08;
      this.tone({ freq: midi(m), type: 'sine', dur: 0.45, gain: vel, when: t, bus, reverb: 0.35 });
      this.tone({ freq: midi(m) * 3.98, type: 'sine', dur: 0.06, gain: vel * 0.35, when: t, bus });
    }
    // Arpeggiated kalimba counter line in later sections and in the menu
    if ((menu || lvl >= 2) && s % 4 === 2) {
      const n = chord[(s / 2) % 3 | 0] + 12;
      this.tone({ freq: midi(n), type: 'sine', dur: 0.3, gain: 0.04, when: t, bus, reverb: 0.6 });
    }
    if (menu) return;
    // Percussion: shaker, log drum, conga
    if (lvl >= 0) {
      const accent = s % 4 === 2;
      this.noiseBurst({ dur: 0.04, gain: accent ? 0.05 : 0.025, type: 'highpass', freq: 6000, when: t, bus });
    }
    if (s === 0 || s === 8 || (lvl >= 3 && s === 11)) {
      this.tone({ freq: 150, to: 70, dur: 0.18, gain: 0.22, when: t, bus });
    }
    if (lvl >= 1 && (s === 4 || s === 12)) {
      this.noiseBurst({ dur: 0.08, gain: 0.08, type: 'bandpass', freq: 1800, q: 1.5, when: t, bus });
      this.tone({ freq: 240, to: 180, dur: 0.07, gain: 0.08, when: t, bus });
    }
    if (lvl >= 2 && (s === 3 || s === 7 || s === 14)) {
      this.tone({ freq: s === 14 ? 330 : 280, to: 220, dur: 0.1, gain: 0.07, when: t, bus });
    }
    if (lvl >= 4 && s % 2 === 1) {
      this.noiseBurst({ dur: 0.03, gain: 0.025, type: 'highpass', freq: 8000, when: t, bus });
    }
  }

  private bird(t: number) {
    const base = 1800 + Math.random() * 1600;
    const chirps = 2 + Math.floor(Math.random() * 4);
    for (let i = 0; i < chirps; i++) {
      const tt = t + i * (0.09 + Math.random() * 0.05);
      this.tone({ freq: base, to: base * (1.3 + Math.random() * 0.5), dur: 0.07, gain: 0.025, when: tt, bus: this.musicBus, reverb: 0.8 });
    }
  }

  private frog(t: number) {
    const f = 140 + Math.random() * 60;
    for (let i = 0; i < 2; i++) {
      this.tone({ freq: f, to: f * 0.8, type: 'square', dur: 0.09, gain: 0.02, when: t + i * 0.14, bus: this.musicBus });
    }
  }
}

export const audio = new AudioEngine();
