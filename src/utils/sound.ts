import { MidiNoteEvent, ParsedMidiSequence, parseMidiBuffer } from './midi';

const RAW_BASE_URL = (import.meta as unknown as { env?: { BASE_URL?: string } }).env?.BASE_URL ?? '/';
const BASE_URL = RAW_BASE_URL.endsWith('/') ? RAW_BASE_URL : `${RAW_BASE_URL}/`;
const SFX_BASE = `${BASE_URL}assets/sfx/`;
const BGM_MIDI_URL = `${BASE_URL}assets/aistudio/midi2_81670fc5.mid`;

const PRELOAD_FILES = [
  // Core opening intro Kenney.nl samples prioritized first so they decode before click
  'pluck_002.mp3',
  'drop_003.mp3',
  'glass_001.mp3',
  'bong_001.mp3',
  'cloth1.mp3',
  'cloth4.mp3',
  'card-slide-3.mp3',
  'bookFlip1.mp3',
  'bookFlip2.mp3',
  'impactWood_light_000.mp3',
  'impactWood_light_001.mp3',
  'impactWood_medium_000.mp3',
  'select_002.mp3',
  'impactWood_medium_001.mp3',
  'impactGeneric_light_001.mp3',
  'footstep_wood_000.mp3',
  'footstep_wood_001.mp3',
  'footstep_wood_002.mp3',
  'footstep_wood_003.mp3',
  'footstep_wood_004.mp3',
  'rollover1.mp3',
  'rollover2.mp3',
  'ui_click2.mp3',
  'maximize_002.mp3',
  'minimize_002.mp3',
  'back_002.mp3',
  'back_003.mp3',
  'bookFlip3.mp3',
  'confirmation_001.mp3',
  'confirmation_002.mp3',
  'confirmation_003.mp3',
  'confirmation_004.mp3',
  'open_002.mp3',
  'switch_004.mp3',
  'switch_006.mp3',
  'drop_001.mp3',
  'drop_002.mp3',
  'drop_004.mp3',
  'glass_003.mp3',
  'glass_005.mp3',
  'glitch_001.mp3',
  'glitch_002.mp3',
  'glitch_003.mp3',
  'glitch_004.mp3',
  'tick_004.mp3',
  'pepSound2.mp3',
  'doorOpen_1.mp3',
  'doorClose_1.mp3',
  'metalLatch.mp3',
  'cloth2.mp3',
  'cloth3.mp3',
  'clothBelt2.mp3',
  'card-place-1.mp3',
  'card-place-2.mp3',
  'card-place-3.mp3',
  'scratch_001.mp3',
  'scratch_002.mp3',
  'question_001.mp3',
  'question_002.mp3',
  'error_002.mp3',
  'error_006.mp3',
  'maximize_006.mp3',
  'maximize_008.mp3',
  'minimize_004.mp3',
  'minimize_006.mp3',
  'select_005.mp3',
  'laser5.mp3',
  'lowDown.mp3',
  'phaserDown2.mp3',
  'threeTone2.mp3',
  'jingles_PIZZI00.mp3',
  'jingles_PIZZI10.mp3',
  'jingles_PIZZI16.mp3',
  'jingles_STEEL00.mp3',
  'jingles_STEEL02.mp3',
] as const;

interface PlaySampleOptions {
  volume?: number;
  rate?: number;
  delay?: number;
  maxDuration?: number;
}

function midiToFreq(midiNote: number): number {
  return 440 * Math.pow(2, (midiNote - 69) / 12);
}

// Exact fallback transcription of /assets/aistudio/midi2_81670fc5.mid (120 BPM, 4/4, 4 bars = 8s)
// used only if the binary .mid fetch is unavailable or still pending on first gesture.
const FALLBACK_BGM_SEQUENCE: ParsedMidiSequence = (() => {
  const bars: { held: number[]; accent: number }[] = [
    { held: [48, 53, 57, 72, 77], accent: 60 }, // C3, F3, A3, C5, F5 + C4
    { held: [50, 55, 59, 74, 79], accent: 62 }, // D3, G3, B3, D5, G5 + D4
    { held: [52, 57, 61, 76, 81], accent: 64 }, // E3, A3, C#4, E5, A5 + E4
    { held: [52, 57, 61, 76, 81], accent: 64 }, // E3, A3, C#4, E5, A5 + E4
  ];
  const vel = 100 / 127;
  const notes: MidiNoteEvent[] = [];
  bars.forEach((bar, barIdx) => {
    const barStart = barIdx * 2;
    for (const midiNote of bar.held) {
      notes.push({ startSec: barStart, durationSec: 2, midiNote, velocity: vel, channel: 1 });
    }
    notes.push({ startSec: barStart, durationSec: 0.25, midiNote: bar.accent, velocity: vel, channel: 1 });
    for (let i = 0; i < 8; i++) {
      notes.push({
        startSec: barStart + i * 0.25,
        durationSec: 0.25,
        midiNote: 69,
        velocity: vel,
        channel: 1,
      });
    }
  });
  notes.sort((a, b) => a.startSec - b.startSec || a.midiNote - b.midiNote);
  return { notes, totalDurationSec: 8, bpm: 120 };
})();

class SoundFX {
  private ctx: AudioContext | null = null;
  private masterGain: GainNode | null = null;
  private sfxGain: GainNode | null = null;
  private bgmGain: GainNode | null = null;
  private bgmFadeGain: GainNode | null = null;
  private pianoBus: GainNode | null = null;
  private introMusicBus: GainNode | null = null;
  private introMusicCtx: AudioContext | null = null;
  private introCueGain: GainNode | null = null;
  private introCueCtx: AudioContext | null = null;
  private bgmFadeStartTimer: number | null = null;
  private bgmFadeOutTimer: number | null = null;
  private pianoWave: PeriodicWave | null = null;
  private pianoWaveCtx: AudioContext | null = null;
  private noiseBuffer: AudioBuffer | null = null;
  private bgmHitStep = 0;

  private bufferCache = new Map<string, AudioBuffer>();
  private loadingMap = new Map<string, Promise<AudioBuffer | null>>();
  private preloadStarted = false;

  private bgmSequence: ParsedMidiSequence | null = null;
  private bgmMidiLoaded = false;
  private bgmLoadPromise: Promise<ParsedMidiSequence | null> | null = null;
  private bgmTimer: number | null = null;
  private bgmEventIndex = 0;
  private bgmLoopBaseTime = 0;
  private bgmScheduledReady = false;
  private bgmEnabled = true;
  private unlocked = false;
  private lastClickAt = 0;
  private lastHoverBtnAt = 0;
  private lastSliderTickAt = 0;
  private lastPlayerBumpAt = 0;
  private lastDragBumpAt = 0;
  private lastLandAt = 0;
  private lastSnapPreviewAt = 0;
  private lastWordChimeAt = 0;
  private lastTypeTickAt = 0;

  public muted = false;
  public volume = 1;
  public bgmVolume = 0.75;
  public sfxVolume = 1;
  public imSilent = false;
  private loveMomentTimer: number | null = null;
  private loveMomentActive = false;
  private loveMomentStep = 0;

  public isSoundActive(): boolean {
    return !this.muted && this.volume > 0 && (this.bgmVolume > 0 || this.sfxVolume > 0);
  }

  public setImSilence(silent: boolean) {
    if (this.imSilent === silent) return;
    this.imSilent = silent;
    if (silent) {
      this.stopFireBreathSound();
    }
    this.syncGains();
  }

  public isAudioRunning(): boolean {
    return Boolean(this.ctx && this.ctx.state === 'running');
  }

  public setVolume(percent: number) {
    const safePct = Number.isFinite(percent) ? percent : 100;
    const v = Math.max(0, Math.min(1, safePct / 100));
    this.volume = v;
    this.muted = this.volume <= 0 || (this.bgmVolume <= 0 && this.sfxVolume <= 0);
    this.syncGains();
    if (this.unlocked && this.bgmEnabled && this.bgmVolume > 0) {
      this.ensureBgmRunning();
      this.scheduleBgmAhead();
    }
  }

  public setBgmEnabled(
    enabled: boolean,
    opts?: { fadeInSec?: number; startDelaySec?: number }
  ) {
    this.bgmEnabled = enabled;
    if (this.bgmFadeStartTimer !== null && typeof window !== 'undefined') {
      window.clearTimeout(this.bgmFadeStartTimer);
      this.bgmFadeStartTimer = null;
    }
    if (this.bgmFadeOutTimer !== null && typeof window !== 'undefined') {
      window.clearTimeout(this.bgmFadeOutTimer);
      this.bgmFadeOutTimer = null;
    }

    if (!enabled) {
      this.bgmScheduledReady = false;
      this.stopBgmTimer();
      if (this.ctx && this.bgmFadeGain) {
        try {
          const now = this.ctx.currentTime;
          this.bgmFadeGain.gain.cancelScheduledValues(now);
          this.bgmFadeGain.gain.setValueAtTime(0.0001, now);
        } catch {
          // ignore
        }
      }
      return;
    }

    this.bgmEventIndex = 0;
    this.bgmHitStep = 0;
    this.bgmScheduledReady = false;

    const fadeInSec = Math.max(0, opts?.fadeInSec ?? 0);
    const startDelaySec = Math.max(0, opts?.startDelaySec ?? 0);

    const begin = () => {
      if (!this.bgmEnabled) return;
      const ctx = this.ctx;
      if (ctx) {
        const fadeNode = this.getBgmFadeNode(ctx);
        try {
          const now = ctx.currentTime;
          fadeNode.gain.cancelScheduledValues(now);
          if (fadeInSec > 0.05) {
            fadeNode.gain.setValueAtTime(0.0001, now);
            fadeNode.gain.linearRampToValueAtTime(0.36, now + fadeInSec * 0.42);
            fadeNode.gain.linearRampToValueAtTime(1.0, now + fadeInSec);
          } else {
            fadeNode.gain.setValueAtTime(1.0, now);
          }
        } catch {
          // ignore
        }
      }
      if (this.unlocked && this.bgmVolume > 0) {
        this.ensureBgmRunning();
        this.scheduleBgmAhead();
      }
    };

    if (startDelaySec > 0.02 && typeof window !== 'undefined') {
      if (this.ctx && this.bgmFadeGain) {
        try {
          const now = this.ctx.currentTime;
          this.bgmFadeGain.gain.cancelScheduledValues(now);
          this.bgmFadeGain.gain.setValueAtTime(0.0001, now);
        } catch {
          // ignore
        }
      }
      this.bgmFadeStartTimer = window.setTimeout(() => {
        this.bgmFadeStartTimer = null;
        begin();
      }, Math.round(startDelaySec * 1000));
    } else {
      begin();
    }
  }

  /** Start the user's MIDI BGM smoothly during the intro without restarting if already playing */
  public ensureIntroBgmStarted(fadeInSec = 0.7) {
    if (this.bgmFadeOutTimer !== null && typeof window !== 'undefined') {
      window.clearTimeout(this.bgmFadeOutTimer);
      this.bgmFadeOutTimer = null;
    }
    if (this.bgmFadeStartTimer !== null && typeof window !== 'undefined') {
      window.clearTimeout(this.bgmFadeStartTimer);
      this.bgmFadeStartTimer = null;
    }
    this.bgmEnabled = true;
    const ctx = this.ensureContext(true);
    if (ctx) {
      const cue = this.getIntroCueGain(ctx);
      try {
        const now = ctx.currentTime;
        cue.gain.cancelScheduledValues(now);
        cue.gain.setValueAtTime(1.0, now);
      } catch {
        // ignore
      }
      if (!this.bgmScheduledReady || this.bgmTimer === null) {
        const fadeNode = this.getBgmFadeNode(ctx);
        try {
          const now = ctx.currentTime;
          fadeNode.gain.cancelScheduledValues(now);
          if (fadeInSec > 0.05) {
            fadeNode.gain.setValueAtTime(0.0001, now);
            fadeNode.gain.linearRampToValueAtTime(1.0, now + fadeInSec);
          } else {
            fadeNode.gain.setValueAtTime(1.0, now);
          }
        } catch {
          // ignore
        }
      }
    }
    if (this.unlocked && this.bgmVolume > 0) {
      this.ensureBgmRunning();
      this.scheduleBgmAhead();
    }
  }

  /** Smoothly fade the MIDI BGM (and any lingering intro cue tail) down to silence */
  public fadeOutBgm(durationSec = 0.88) {
    if (this.bgmFadeStartTimer !== null && typeof window !== 'undefined') {
      window.clearTimeout(this.bgmFadeStartTimer);
      this.bgmFadeStartTimer = null;
    }
    if (this.bgmFadeOutTimer !== null && typeof window !== 'undefined') {
      window.clearTimeout(this.bgmFadeOutTimer);
      this.bgmFadeOutTimer = null;
    }
    const dur = Math.max(0.08, durationSec);
    const ctx = this.ctx;
    if (ctx) {
      try {
        const now = ctx.currentTime;
        if (this.bgmFadeGain) {
          const cur = Math.max(0.0001, this.bgmFadeGain.gain.value || 1);
          this.bgmFadeGain.gain.cancelScheduledValues(now);
          this.bgmFadeGain.gain.setValueAtTime(cur, now);
          this.bgmFadeGain.gain.linearRampToValueAtTime(0.0001, now + dur);
        }
        if (this.introCueGain) {
          const curCue = Math.max(0.0001, this.introCueGain.gain.value || 1);
          this.introCueGain.gain.cancelScheduledValues(now);
          this.introCueGain.gain.setValueAtTime(curCue, now);
          this.introCueGain.gain.linearRampToValueAtTime(0.0001, now + dur);
        }
      } catch {
        // ignore
      }
    }
    if (typeof window !== 'undefined') {
      this.bgmFadeOutTimer = window.setTimeout(() => {
        this.bgmFadeOutTimer = null;
        this.bgmScheduledReady = false;
        this.stopBgmTimer();
      }, Math.round(dur * 1000) + 40);
    }
  }

  public setBgmVolume(percent: number) {
    const safePct = Number.isFinite(percent) ? percent : 75;
    this.bgmVolume = Math.max(0, Math.min(1, safePct / 100));
    this.muted = this.volume <= 0 || (this.bgmVolume <= 0 && this.sfxVolume <= 0);
    this.syncGains();
    if (this.unlocked && this.bgmEnabled && this.bgmVolume > 0) {
      this.ensureBgmRunning();
      this.scheduleBgmAhead();
    }
  }

  public setSfxVolume(percent: number) {
    const safePct = Number.isFinite(percent) ? percent : 100;
    this.sfxVolume = Math.max(0, Math.min(1, safePct / 100));
    this.muted = this.volume <= 0 || (this.bgmVolume <= 0 && this.sfxVolume <= 0);
    this.syncGains();
  }

  private syncGains() {
    if (!this.ctx) return;
    try {
      const now = this.ctx.currentTime;
      if (this.masterGain) {
        this.masterGain.gain.setTargetAtTime(this.imSilent ? 0.0001 : 1, now, 0.025);
      }
      if (this.sfxGain) {
        this.sfxGain.gain.setTargetAtTime(this.sfxVolume, now, 0.02);
      }
      if (this.bgmGain) {
        const duck = this.loveMomentActive ? 0.05 : 1;
        this.bgmGain.gain.setTargetAtTime(this.bgmVolume * duck, now, 0.06);
      }
    } catch {
      // ignore WebAudio parameter automation errors
    }
  }

  private ensureContext(allowSilent = false): AudioContext | null {
    if (typeof window === 'undefined') return null;
    if (!allowSilent && this.bgmVolume <= 0 && this.sfxVolume <= 0) return null;
    try {
      if (!this.ctx) {
        const AudioCtx =
          window.AudioContext ||
          (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
        if (!AudioCtx) return null;
        const ctx = new AudioCtx();
        const master = ctx.createGain();
        master.gain.value = 1;
        master.connect(ctx.destination);

        const sfx = ctx.createGain();
        sfx.gain.value = this.sfxVolume;
        sfx.connect(master);

        const bgm = ctx.createGain();
        bgm.gain.value = this.bgmVolume;
        bgm.connect(master);

        this.ctx = ctx;
        this.masterGain = master;
        this.sfxGain = sfx;
        this.bgmGain = bgm;
        try {
          ctx.addEventListener('statechange', () => {
            if (ctx.state === 'running' && this.unlocked && this.bgmEnabled && this.bgmVolume > 0) {
              this.ensureBgmRunning();
              this.scheduleBgmAhead();
            }
          });
        } catch {
          // ignore if statechange listener unavailable
        }
      }
      const ctxState = this.ctx.state as string;
      if (ctxState === 'suspended' || ctxState === 'interrupted') {
        const res = this.ctx.resume();
        if (res && typeof res.then === 'function') {
          res
            .then(() => {
              if (this.unlocked && this.bgmEnabled && this.bgmVolume > 0) {
                this.ensureBgmRunning();
                this.scheduleBgmAhead();
              }
            })
            .catch(() => {});
        }
      }
      if (!this.preloadStarted) {
        this.preloadStarted = true;
        this.preloadCoreBuffers();
        void this.loadBgmMidi();
      }
      return this.ctx;
    } catch {
      return null;
    }
  }

  private getSfxOutput(ctx: AudioContext): AudioNode {
    if (!this.masterGain || this.masterGain.context !== ctx) {
      const master = ctx.createGain();
      master.gain.value = 1;
      master.connect(ctx.destination);
      this.masterGain = master;
    }
    if (!this.sfxGain || this.sfxGain.context !== ctx) {
      const sfx = ctx.createGain();
      sfx.gain.value = this.sfxVolume;
      sfx.connect(this.masterGain);
      this.sfxGain = sfx;
    }
    return this.sfxGain;
  }

  private getBgmOutput(ctx: AudioContext): AudioNode {
    if (!this.masterGain || this.masterGain.context !== ctx) {
      const master = ctx.createGain();
      master.gain.value = 1;
      master.connect(ctx.destination);
      this.masterGain = master;
    }
    if (!this.bgmGain || this.bgmGain.context !== ctx) {
      const bgm = ctx.createGain();
      bgm.gain.value = this.bgmVolume;
      bgm.connect(this.masterGain);
      this.bgmGain = bgm;
    }
    return this.bgmGain;
  }

  private getBgmFadeNode(ctx: AudioContext): GainNode {
    const bgmOut = this.getBgmOutput(ctx);
    if (this.bgmFadeGain && this.bgmFadeGain.context === ctx) {
      return this.bgmFadeGain;
    }
    const fade = ctx.createGain();
    fade.gain.value = 1;
    fade.connect(bgmOut);
    this.bgmFadeGain = fade;
    return fade;
  }

  private getPianoBus(ctx: AudioContext): AudioNode {
    const bgmFadeOut = this.getBgmFadeNode(ctx);
    if (this.pianoBus && this.pianoBus.context === ctx) {
      return this.pianoBus;
    }

    const input = ctx.createGain();
    input.gain.value = 1;

    // Gentle compressor keeps rich 7-note Acoustic Grand Piano chords warm & balanced without clipping
    let busOut: AudioNode = bgmFadeOut;
    try {
      const comp = ctx.createDynamicsCompressor();
      comp.threshold.value = -12;
      comp.knee.value = 16;
      comp.ratio.value = 2.6;
      comp.attack.value = 0.008;
      comp.release.value = 0.18;
      comp.connect(bgmFadeOut);
      busOut = comp;
    } catch {
      busOut = bgmFadeOut;
    }

    // Direct dry piano strings
    const dry = ctx.createGain();
    dry.gain.value = 0.9;
    input.connect(dry);
    dry.connect(busOut);

    // Warm wooden soundboard & intimate concert-hall ambience
    try {
      const tap1 = ctx.createDelay(0.2);
      const tap2 = ctx.createDelay(0.2);
      const tap3 = ctx.createDelay(0.2);
      tap1.delayTime.value = 0.029;
      tap2.delayTime.value = 0.061;
      tap3.delayTime.value = 0.107;

      const dampFilter = ctx.createBiquadFilter();
      dampFilter.type = 'lowpass';
      dampFilter.frequency.value = 2600;

      const wet = ctx.createGain();
      wet.gain.value = 0.28;

      const fb = ctx.createGain();
      fb.gain.value = 0.26;

      input.connect(tap1);
      input.connect(tap2);
      input.connect(tap3);
      tap1.connect(dampFilter);
      tap2.connect(dampFilter);
      tap3.connect(dampFilter);
      dampFilter.connect(wet);
      wet.connect(busOut);

      dampFilter.connect(fb);
      fb.connect(tap2);
    } catch {
      // fallback to dry path only if DelayNode unavailable
    }

    this.pianoBus = input;
    return input;
  }

  private getPianoWave(ctx: AudioContext): PeriodicWave | null {
    if (this.pianoWave && this.pianoWaveCtx === ctx) {
      return this.pianoWave;
    }
    try {
      // Warm Acoustic Grand Piano harmonic spectrum baked into a single wavetable
      const real = new Float32Array([0, 0, 0, 0, 0, 0, 0, 0, 0]);
      const imag = new Float32Array([0, 1.0, 0.34, 0.19, 0.11, 0.06, 0.032, 0.016, 0.008]);
      this.pianoWave = ctx.createPeriodicWave(real, imag, { disableNormalization: false });
      this.pianoWaveCtx = ctx;
      return this.pianoWave;
    } catch {
      return null;
    }
  }

  private getNoiseBuffer(ctx: AudioContext): AudioBuffer | null {
    if (this.noiseBuffer && this.noiseBuffer.sampleRate === ctx.sampleRate) {
      return this.noiseBuffer;
    }
    try {
      const len = Math.floor(ctx.sampleRate * 0.45);
      const buf = ctx.createBuffer(1, len, ctx.sampleRate);
      const data = buf.getChannelData(0);
      for (let i = 0; i < len; i++) {
        data[i] = Math.random() * 2 - 1;
      }
      this.noiseBuffer = buf;
      return buf;
    } catch {
      return null;
    }
  }

  public tryAutoStart() {
    if (typeof window === 'undefined') return;
    if (!this.bgmSequence) {
      this.bgmSequence = FALLBACK_BGM_SEQUENCE;
      void this.loadBgmMidi();
    }
    const ctx = this.ensureContext(true);
    if (!ctx) return;
    this.unlocked = true;
    if (this.bgmEnabled) {
      this.ensureBgmRunning();
      if (ctx.state === 'running') {
        this.scheduleBgmAhead();
      }
    }
  }

  public unlock() {
    this.unlocked = true;
    const ctx = this.ensureContext(true);
    if (!ctx) return;
    try {
      const ctxState = ctx.state as string;
      if (ctxState === 'suspended' || ctxState === 'interrupted') {
        const res = ctx.resume();
        if (res && typeof res.then === 'function') {
          res
            .then(() => {
              if (!this.bgmEnabled) return;
              this.ensureBgmRunning();
              if (!this.bgmScheduledReady && this.ctx) {
                this.bgmEventIndex = 0;
                this.bgmHitStep = 0;
                this.bgmLoopBaseTime = this.ctx.currentTime;
                this.bgmScheduledReady = true;
              }
              this.scheduleBgmAhead();
            })
            .catch(() => {});
        }
      }
      const buf = ctx.createBuffer(1, 1, ctx.sampleRate);
      const src = ctx.createBufferSource();
      src.buffer = buf;
      src.connect(ctx.destination);
      src.start(0);
    } catch {
      // ignore iOS WebAudio unlock errors
    }
    if (this.bgmEnabled) {
      this.ensureBgmRunning();
      if (ctx.state === 'running') {
        this.scheduleBgmAhead();
      }
    }
  }

  private loadBuffer(file: string): Promise<AudioBuffer | null> {
    const cached = this.bufferCache.get(file);
    if (cached) return Promise.resolve(cached);

    const existing = this.loadingMap.get(file);
    if (existing) return existing;

    const promise = (async () => {
      try {
        const ctx = this.ctx ?? this.ensureContext(true);
        if (!ctx) return null;
        const res = await fetch(`${SFX_BASE}${file}`);
        if (!res.ok) return null;
        const arr = await res.arrayBuffer();
        const decoded = await ctx.decodeAudioData(arr);
        this.bufferCache.set(file, decoded);
        return decoded;
      } catch {
        return null;
      } finally {
        this.loadingMap.delete(file);
      }
    })();

    this.loadingMap.set(file, promise);
    return promise;
  }

  private preloadCoreBuffers() {
    // Stagger preload gently across idle frames so startup stays responsive
    let idx = 0;
    const batchSize = 10;
    const pump = () => {
      const slice = PRELOAD_FILES.slice(idx, idx + batchSize);
      idx += batchSize;
      for (const file of slice) {
        void this.loadBuffer(file);
      }
      if (idx < PRELOAD_FILES.length) {
        window.setTimeout(pump, 45);
      }
    };
    pump();
  }

  private triggerBuffer(
    ctx: AudioContext,
    buffer: AudioBuffer,
    opts: PlaySampleOptions = {}
  ) {
    try {
      const delay = Math.max(0, opts.delay ?? 0);
      const startAt = ctx.currentTime + delay;
      const src = ctx.createBufferSource();
      src.buffer = buffer;
      if (opts.rate && Number.isFinite(opts.rate) && opts.rate > 0) {
        src.playbackRate.value = opts.rate;
      }
      const gain = ctx.createGain();
      const vol = Number.isFinite(opts.volume) ? Math.max(0, Math.min(2, opts.volume!)) : 0.45;
      gain.gain.setValueAtTime(vol, startAt);

      if (opts.maxDuration && opts.maxDuration > 0.04) {
        const stopAt = startAt + opts.maxDuration;
        gain.gain.setValueAtTime(vol, Math.max(startAt, stopAt - 0.035));
        gain.gain.exponentialRampToValueAtTime(0.001, stopAt);
        src.connect(gain);
        gain.connect(this.getSfxOutput(ctx));
        src.start(startAt);
        src.stop(stopAt + 0.01);
      } else {
        src.connect(gain);
        gain.connect(this.getSfxOutput(ctx));
        src.start(startAt);
      }
    } catch {
      // ignore transient WebAudio scheduling errors
    }
  }

  private playSample(file: string, opts: PlaySampleOptions = {}) {
    if (this.sfxVolume <= 0) return;
    const ctx = this.ensureContext();
    if (!ctx) return;

    const cached = this.bufferCache.get(file);
    if (cached) {
      this.triggerBuffer(ctx, cached, opts);
      return;
    }

    const requestedAt = performance.now();
    void this.loadBuffer(file).then((buf) => {
      if (!buf || this.sfxVolume <= 0) return;
      if (performance.now() - requestedAt > 250) return;
      const c = this.ensureContext();
      if (c) this.triggerBuffer(c, buf, opts);
    });
  }

  private pickVariant<T>(items: readonly T[]): T {
    return items[Math.floor(Math.random() * items.length)];
  }

  // -------------------- Continuous Looping MIDI BGM --------------------

  private loadBgmMidi(): Promise<ParsedMidiSequence | null> {
    if (this.bgmMidiLoaded && this.bgmSequence) return Promise.resolve(this.bgmSequence);
    if (this.bgmLoadPromise) return this.bgmLoadPromise;

    this.bgmLoadPromise = (async () => {
      try {
        const res = await fetch(BGM_MIDI_URL);
        if (res.ok) {
          const buf = await res.arrayBuffer();
          const parsed = parseMidiBuffer(buf);
          if (parsed && parsed.notes.length > 0) {
            this.bgmSequence = parsed;
            this.bgmMidiLoaded = true;
            if (this.unlocked && this.bgmEnabled && this.bgmVolume > 0) {
              this.scheduleBgmAhead();
            }
            return parsed;
          }
        }
      } catch {
        // fallback handled below
      } finally {
        this.bgmLoadPromise = null;
      }
      if (!this.bgmSequence) {
        this.bgmSequence = FALLBACK_BGM_SEQUENCE;
        if (this.unlocked && this.bgmEnabled && this.bgmVolume > 0) {
          this.scheduleBgmAhead();
        }
      }
      return this.bgmSequence;
    })();

    return this.bgmLoadPromise;
  }

  private stopBgmTimer() {
    if (this.bgmTimer !== null && typeof window !== 'undefined') {
      window.clearInterval(this.bgmTimer);
      this.bgmTimer = null;
    }
  }

  private visibilityListenerAttached = false;

  private ensureVisibilityListener() {
    if (this.visibilityListenerAttached || typeof document === 'undefined') return;
    this.visibilityListenerAttached = true;
    document.addEventListener('visibilitychange', () => {
      if (document.hidden) {
        this.stopBgmTimer();
        this.bgmScheduledReady = false;
      } else if (this.unlocked && this.bgmEnabled && this.bgmVolume > 0) {
        this.ensureBgmRunning();
        this.scheduleBgmAhead();
      }
    });
  }

  private ensureBgmRunning() {
    if (typeof window === 'undefined') return;
    this.ensureVisibilityListener();
    if (typeof document !== 'undefined' && document.hidden) return;
    if (!this.bgmEnabled || this.bgmVolume <= 0) {
      this.stopBgmTimer();
      this.bgmScheduledReady = false;
      return;
    }
    const ctx = this.ensureContext(true);
    if (!ctx) return;
    if (!this.bgmSequence) {
      this.bgmSequence = FALLBACK_BGM_SEQUENCE;
      void this.loadBgmMidi();
    }
    if (this.bgmTimer !== null) return;
    this.bgmEventIndex = 0;
    this.bgmLoopBaseTime = ctx.currentTime;
    this.bgmScheduledReady = false;
    this.bgmTimer = window.setInterval(() => this.scheduleBgmAhead(), 90);
  }

  private scheduleBgmAhead() {
    const ctx = this.ctx;
    const seq = this.bgmSequence ?? FALLBACK_BGM_SEQUENCE;
    if (!ctx || ctx.state !== 'running' || !seq || seq.notes.length === 0) return;

    if (!this.bgmEnabled || this.bgmVolume <= 0 || (typeof document !== 'undefined' && document.hidden)) {
      this.bgmScheduledReady = false;
      this.stopBgmTimer();
      return;
    }

    if (!this.bgmScheduledReady) {
      this.bgmEventIndex = 0;
      this.bgmHitStep = 0;
      this.bgmLoopBaseTime = ctx.currentTime;
      this.bgmScheduledReady = true;
    }

    // Prevent catch-up bursts after tab switch / browser throttling
    const nextEvent = seq.notes[this.bgmEventIndex];
    const nextTime = this.bgmLoopBaseTime + nextEvent.startSec;
    if (ctx.currentTime - nextTime > 0.45) {
      this.bgmLoopBaseTime = ctx.currentTime - nextEvent.startSec;
    }

    const scheduleUntil = ctx.currentTime + 0.32;
    let safety = 0;
    while (safety < 128) {
      safety++;
      const ev = seq.notes[this.bgmEventIndex];
      const absTime = this.bgmLoopBaseTime + ev.startSec;
      if (absTime >= scheduleUntil) break;

      if (absTime >= ctx.currentTime - 0.04) {
        this.scheduleMidiPianoNote(ctx, ev, Math.max(ctx.currentTime, absTime));
      }

      this.bgmEventIndex++;
      if (this.bgmEventIndex >= seq.notes.length) {
        this.bgmEventIndex = 0;
        this.bgmLoopBaseTime += seq.totalDurationSec;
      }
    }
  }

  private scheduleMidiPianoNote(ctx: AudioContext, ev: MidiNoteEvent, time: number) {
    const out = this.getPianoBus(ctx);
    const freq = midiToFreq(ev.midiNote);
    const vel = Math.max(0.2, Math.min(1, ev.velocity));
    const isHeld = ev.durationSec >= 1.0;
    const isMelody = ev.midiNote === 69 && !isHeld;
    const isBass = ev.midiNote < 58;
    const isHigh = ev.midiNote >= 72;
    const wave = this.getPianoWave(ctx);

    try {
      // Gentle musical velocity shading so repeated A4 melody notes feel played by a real pianist
      const stepIdx = isMelody ? this.bgmHitStep++ : 0;
      const humanAccent = isMelody ? (stepIdx % 2 === 0 ? 1.0 : 0.92) : 1.0;
      const registerGain = isMelody
        ? 0.27
        : isBass
          ? 0.068
          : isHigh
            ? 0.048
            : 0.056;
      const peak = registerGain * vel * humanAccent;

      // Balanced sustain & shorter release tail prevents chord voices piling up across bars
      const holdDur = Math.max(0.18, ev.durationSec);
      const releaseTail = isMelody
        ? 0.38
        : isBass
          ? isHeld
            ? 0.52
            : 0.34
          : isHigh
            ? isHeld
              ? 0.38
              : 0.26
            : isHeld
              ? 0.44
              : 0.3;
      const totalDur = holdDur + releaseTail;
      const tAttack = isHigh ? 0.003 : 0.005;
      const tPunch = Math.min(0.12, holdDur * 0.42);
      const tHoldEnd = time + holdDur;

      const oscMain = ctx.createOscillator();
      if (wave) {
        oscMain.setPeriodicWave(wave);
      } else {
        oscMain.type = 'triangle';
      }
      oscMain.frequency.setValueAtTime(freq, time);

      const filter = ctx.createBiquadFilter();
      const env = ctx.createGain();

      // Dynamic felt-hammer brightness filter: clearer on A4 lead, warmer/softer on backing chords
      filter.type = 'lowpass';
      const brightCutoff = isMelody
        ? Math.min(4800, freq * 11.2)
        : Math.min(isHigh ? 4000 : 2800, freq * (isBass ? 6.8 : isHigh ? 6.0 : 7.4));
      const warmCutoff = isMelody
        ? Math.max(920, Math.min(2800, freq * 3.4))
        : Math.max(460, Math.min(2000, freq * (isBass ? 2.5 : 2.1)));
      filter.frequency.setValueAtTime(brightCutoff, time);
      filter.frequency.exponentialRampToValueAtTime(warmCutoff, time + Math.min(0.6, totalDur * 0.6));
      filter.Q.value = isMelody ? 0.95 : 0.72;

      // Two-stage grand piano amplitude envelope: crisp hammer attack -> singing sustain -> damper release
      env.gain.setValueAtTime(0.0001, time);
      env.gain.linearRampToValueAtTime(peak, time + tAttack);
      env.gain.exponentialRampToValueAtTime(peak * (isHeld ? 0.6 : 0.5), time + tPunch);
      if (holdDur > tPunch + 0.05) {
        env.gain.exponentialRampToValueAtTime(peak * (isHeld ? 0.34 : 0.3), tHoldEnd);
      }
      env.gain.exponentialRampToValueAtTime(0.0005, time + totalDur);

      oscMain.connect(filter);

      const stopAt = time + totalDur + 0.03;
      oscMain.start(time);
      oscMain.stop(stopAt);

      // Extra singing unison string & soft felt-hammer transient reserved for the A4 main melody
      if (isMelody) {
        const oscUnison = ctx.createOscillator();
        const unisonGain = ctx.createGain();
        oscUnison.type = 'triangle';
        oscUnison.frequency.setValueAtTime(freq, time);
        oscUnison.detune.setValueAtTime(2.0, time);
        unisonGain.gain.setValueAtTime(0.28, time);
        oscUnison.connect(unisonGain);
        unisonGain.connect(filter);
        oscUnison.start(time);
        oscUnison.stop(stopAt);

        const noiseBuf = this.getNoiseBuffer(ctx);
        if (noiseBuf) {
          const hammer = ctx.createBufferSource();
          hammer.buffer = noiseBuf;
          const hFilter = ctx.createBiquadFilter();
          hFilter.type = 'bandpass';
          hFilter.frequency.setValueAtTime(Math.min(3200, freq * 2.4), time);
          hFilter.Q.value = 1.6;

          const hGain = ctx.createGain();
          hGain.gain.setValueAtTime(0.0001, time);
          hGain.gain.linearRampToValueAtTime(0.068 * vel * humanAccent, time + 0.002);
          hGain.gain.exponentialRampToValueAtTime(0.0005, time + 0.022);

          hammer.connect(hFilter);
          hFilter.connect(hGain);
          hGain.connect(out);
          hammer.start(time, Math.random() * 0.25);
          hammer.stop(time + 0.03);
        }
      }

      filter.connect(env);
      env.connect(out);
    } catch {
      // ignore transient WebAudio scheduling issues
    }
  }

  // -------------------- Kenney.nl CC0 Game Sound Effects --------------------

  public playPickup() {
    this.playSample('select_002.mp3', { volume: 0.32, rate: 1.05 });
  }

  public playMenuTick(pitchShift = 0) {
    const rate = Math.max(0.82, Math.min(1.32, 0.96 + (pitchShift % 6) * 0.055));
    this.playSample('rollover2.mp3', { volume: 0.25, rate });
  }

  public playDrop(snapped: boolean) {
    if (snapped) {
      this.playSample('drop_003.mp3', { volume: 0.36, rate: 1.06 });
    } else {
      const f = this.pickVariant(['impactWood_light_000.mp3', 'impactWood_light_001.mp3'] as const);
      this.playSample(f, { volume: 0.34, rate: 0.96 + Math.random() * 0.08 });
    }
  }

  public playStep() {
    const f = this.pickVariant([
      'footstep_wood_000.mp3',
      'footstep_wood_001.mp3',
      'footstep_wood_002.mp3',
      'footstep_wood_003.mp3',
      'footstep_wood_004.mp3',
    ] as const);
    this.playSample(f, { volume: 0.2, rate: 0.98 + Math.random() * 0.14 });
  }

  public playQuaGlow() {
    this.playSample('confirmation_002.mp3', { volume: 0.34, rate: 1.04 });
  }

  public playSecretOpen() {
    this.playSample('jingles_PIZZI10.mp3', { volume: 0.34, rate: 1.0 });
  }

  public playTauDialogue() {
    this.playSample('question_002.mp3', { volume: 0.3, rate: 1.0 });
  }

  public playAuEasterEgg() {
    this.playSample('confirmation_001.mp3', { volume: 0.32, rate: 1.08 });
  }

  public playTuDialogue() {
    this.playSample('bong_001.mp3', { volume: 0.28, rate: 0.95 });
  }

  public playBilliardHit(impactSpeed = 300) {
    const safeSpeed = Number.isFinite(impactSpeed) ? impactSpeed : 300;
    const norm = Math.max(0.08, Math.min(1, safeSpeed / 680));
    const f =
      safeSpeed < 95
        ? this.pickVariant(['impactWood_light_000.mp3', 'impactWood_light_001.mp3'] as const)
        : this.pickVariant(['impactWood_medium_000.mp3', 'impactWood_medium_001.mp3'] as const);
    this.playSample(f, {
      volume: 0.1 + 0.3 * norm,
      rate: 0.9 + norm * 0.24,
    });
  }

  public playPlayerWallBump(speed = 200) {
    const now = typeof performance !== 'undefined' ? performance.now() : Date.now();
    if (now - this.lastPlayerBumpAt < 210) return;
    this.lastPlayerBumpAt = now;
    const safeSpeed = Number.isFinite(speed) ? speed : 200;
    const norm = Math.max(0.2, Math.min(1, safeSpeed / 360));
    this.playSample('impactGeneric_light_001.mp3', {
      volume: 0.12 + 0.18 * norm,
      rate: 0.78 + norm * 0.16,
    });
  }

  public playDragCollision(speed = 180, isWall = false) {
    const now = typeof performance !== 'undefined' ? performance.now() : Date.now();
    if (now - this.lastDragBumpAt < (isWall ? 135 : 85)) return;
    this.lastDragBumpAt = now;
    const safeSpeed = Number.isFinite(speed) ? speed : 180;
    const norm = Math.max(0.14, Math.min(1, safeSpeed / 650));
    const f = isWall
      ? 'impactGeneric_light_001.mp3'
      : this.pickVariant(['impactWood_light_000.mp3', 'impactWood_light_001.mp3'] as const);
    this.playSample(f, {
      volume: 0.11 + 0.22 * norm,
      rate: 0.88 + norm * 0.22,
    });
  }

  public playTileLand(height = 8) {
    const now = typeof performance !== 'undefined' ? performance.now() : Date.now();
    if (now - this.lastLandAt < 65) return;
    this.lastLandAt = now;
    const safeH = Number.isFinite(height) ? height : 8;
    const norm = Math.max(0.2, Math.min(1, safeH / 18));
    const f = this.pickVariant(['impactWood_light_000.mp3', 'impactWood_light_001.mp3'] as const);
    this.playSample(f, {
      volume: 0.1 + 0.14 * norm,
      rate: 0.94 + Math.random() * 0.1,
    });
  }

  public playRewind() {
    this.playSample('phaserDown2.mp3', { volume: 0.36, rate: 0.72 });
  }

  public playShout(volume = 0.04) {
    const safeVol = Number.isFinite(volume) ? Math.max(0.01, Math.min(0.25, volume)) : 0.04;
    const mappedVol = Math.max(0.08, Math.min(0.45, safeVol * 4.5));
    this.playSample('error_002.mp3', { volume: mappedVol, rate: 1.12 });
  }

  public playQuestion() {
    this.playSample('question_001.mp3', { volume: 0.3, rate: 1.0 });
  }

  public playCardDeal() {
    const f = this.pickVariant(['card-place-1.mp3', 'card-place-2.mp3', 'card-place-3.mp3'] as const);
    this.playSample(f, { volume: 0.38, rate: 0.96 + Math.random() * 0.1 });
  }

  public playChiliHot() {
    this.playSample('threeTone2.mp3', { volume: 0.3, rate: 1.1 });
    this.playSample('scratch_002.mp3', { volume: 0.22, rate: 1.25 });
  }

  public playHoverTile() {
    this.playSample('rollover1.mp3', { volume: 0.14, rate: 1.08 });
  }

  public playHoverButton() {
    const now = typeof performance !== 'undefined' ? performance.now() : Date.now();
    if (now - this.lastHoverBtnAt < 55) return;
    this.lastHoverBtnAt = now;
    this.playSample('rollover1.mp3', { volume: 0.09, rate: 1.16 });
  }

  public playSliderTick(value = 50) {
    const now = typeof performance !== 'undefined' ? performance.now() : Date.now();
    if (now - this.lastSliderTickAt < 45) return;
    this.lastSliderTickAt = now;
    const norm = Math.max(0, Math.min(1, value / 100));
    this.playSample('tick_004.mp3', { volume: 0.14, rate: 0.9 + norm * 0.28 });
  }

  public playFloorTap() {
    this.playSample('ui_click2.mp3', { volume: 0.22, rate: 0.92 });
  }

  public playMouseClick() {
    const now = typeof performance !== 'undefined' ? performance.now() : Date.now();
    if (now - this.lastClickAt < 35) return;
    this.lastClickAt = now;
    this.playSample('ui_click2.mp3', {
      volume: 0.24,
      rate: 0.98 + Math.random() * 0.08,
    });
  }

  public playThrow(speed = 350) {
    const safeSpeed = Number.isFinite(speed) ? speed : 350;
    const norm = Math.max(0.25, Math.min(1, safeSpeed / 900));
    this.playSample('cloth2.mp3', { volume: 0.18 + 0.22 * norm, rate: 1.05 + norm * 0.25 });
  }

  public playWallBounce(speed = 250) {
    const safeSpeed = Number.isFinite(speed) ? speed : 250;
    const norm = Math.max(0.1, Math.min(1, safeSpeed / 720));
    this.playSample('impactGeneric_light_001.mp3', {
      volume: 0.1 + 0.26 * norm,
      rate: 0.88 + norm * 0.22,
    });
  }

  public playSnapInsert() {
    this.playSample('confirmation_003.mp3', { volume: 0.3, rate: 1.12 });
  }

  public playSnapReplace() {
    this.playSample('switch_004.mp3', { volume: 0.32, rate: 1.06 });
  }

  public playSnapTone() {
    this.playSample('pluck_002.mp3', { volume: 0.32, rate: 1.12 });
  }

  public playSplitPlayer() {
    this.playSample('minimize_004.mp3', { volume: 0.34, rate: 1.05 });
  }

  public playWordBreak() {
    this.playSample('back_002.mp3', { volume: 0.22, rate: 1.02 });
  }

  public playTaSacCalc() {
    this.playSample('select_005.mp3', { volume: 0.28, rate: 1.04 });
  }

  public playHintPop() {
    this.playSample('open_002.mp3', { volume: 0.3, rate: 1.06 });
  }

  public playModalToggle(open: boolean) {
    this.playSample(open ? 'maximize_002.mp3' : 'minimize_002.mp3', {
      volume: 0.28,
      rate: 1.04,
    });
  }

  public playBackToMenu() {
    this.playSample('back_003.mp3', { volume: 0.3, rate: 1.0 });
  }

  public playPopBig() {
    this.playSample('maximize_008.mp3', { volume: 0.36, rate: 0.96 });
  }

  public playWebShoot() {
    this.playSample('laser5.mp3', { volume: 0.26, rate: 1.25 });
  }

  public playWilt() {
    this.playSample('lowDown.mp3', { volume: 0.28, rate: 0.9 });
  }

  public playShrink() {
    this.playSample('minimize_006.mp3', { volume: 0.32, rate: 1.0 });
  }

  public playWin() {
    this.playSample('jingles_PIZZI16.mp3', { volume: 0.4, rate: 1.0 });
  }

  public playDoorSlide(opening: boolean) {
    this.playSample(opening ? 'doorOpen_1.mp3' : 'doorClose_1.mp3', {
      volume: 0.34,
      rate: 1.06,
    });
  }

  public playRoomEnter() {
    this.playSample('confirmation_004.mp3', { volume: 0.32, rate: 1.02 });
  }

  public playReplayReset() {
    this.playSample('switch_006.mp3', { volume: 0.32, rate: 1.0 });
  }

  public playFireCrackle() {
    const f = this.pickVariant(['scratch_001.mp3', 'scratch_002.mp3'] as const);
    this.playSample(f, {
      volume: 0.14 + Math.random() * 0.08,
      rate: 1.25 + Math.random() * 0.45,
      maxDuration: 0.09,
    });
  }

  public playDoorLock() {
    this.playSample('metalLatch.mp3', { volume: 0.36, rate: 1.0 });
  }

  public playSpotlightSummon() {
    this.playSample('jingles_STEEL02.mp3', { volume: 0.34, rate: 1.0 });
  }

  public playDialoguePage(step = 0) {
    const variants = ['bookFlip1.mp3', 'bookFlip2.mp3', 'bookFlip3.mp3'] as const;
    const f = variants[Math.abs(step) % variants.length];
    this.playSample(f, { volume: 0.3, rate: 1.05 + (step % 4) * 0.04 });
  }

  public playDevilLaugh() {
    this.playSample('error_006.mp3', { volume: 0.36, rate: 0.85 });
  }

  public playAchievement() {
    this.playSample('jingles_PIZZI00.mp3', { volume: 0.38, rate: 1.0 });
  }

  public playCandyCollect() {
    this.playSample('glass_001.mp3', { volume: 0.32, rate: 1.12 });
  }

  public playFishCollect() {
    this.playSample('confirmation_001.mp3', { volume: 0.32, rate: 1.16 });
  }

  public playSandRustle() {
    this.playSample('cloth4.mp3', {
      volume: 0.16,
      rate: 1.25 + Math.random() * 0.25,
      maxDuration: 0.11,
    });
  }

  public playIntroChime(step = 0) {
    const rates = [0.89, 1.0, 1.12, 1.25, 1.33];
    this.playSample('glass_005.mp3', {
      volume: 0.26,
      rate: rates[Math.abs(step) % rates.length],
    });
  }

  public playStickerPeel() {
    this.playSample('clothBelt2.mp3', { volume: 0.38, rate: 1.15 });
    this.playSample('card-slide-3.mp3', { volume: 0.32, rate: 1.0, delay: 0.12 });
  }

  public playWindWhoosh() {
    this.playSample('cloth1.mp3', { volume: 0.42, rate: 0.58 });
  }

  public playWaterSplash(intensity = 1) {
    const k = Math.max(0.3, Math.min(1.2, intensity));
    const drop = this.pickVariant(['drop_001.mp3', 'drop_002.mp3', 'drop_004.mp3'] as const);
    this.playSample('cloth3.mp3', { volume: 0.24 * k, rate: 1.15, maxDuration: 0.22 });
    this.playSample(drop, { volume: 0.28 * k, rate: 0.94 + Math.random() * 0.18, delay: 0.02 });
  }

  public playSingingMelody() {
    this.playSample('jingles_STEEL00.mp3', { volume: 0.3, rate: 1.05 });
  }

  public playHardcoreGlitch(intensity = 1) {
    const k = Math.max(0.25, Math.min(1.5, intensity));
    const f = this.pickVariant([
      'glitch_001.mp3',
      'glitch_002.mp3',
      'glitch_003.mp3',
      'glitch_004.mp3',
    ] as const);
    this.playSample(f, { volume: Math.min(0.55, 0.3 * k), rate: 0.92 + Math.random() * 0.2 });
  }

  public playHardcoreTextTick() {
    this.playSample('tick_004.mp3', { volume: 0.26, rate: 0.85 + Math.random() * 0.3 });
  }

  public playSoftPew() {
    this.playSample('pepSound2.mp3', { volume: 0.32, rate: 1.08 });
  }

  public playSnapPreview() {
    const now = typeof performance !== 'undefined' ? performance.now() : Date.now();
    if (now - this.lastSnapPreviewAt < 95) return;
    this.lastSnapPreviewAt = now;
    this.playSample('select_005.mp3', { volume: 0.12, rate: 1.24 });
  }

  public playWordDiscovered() {
    const now = typeof performance !== 'undefined' ? performance.now() : Date.now();
    if (now - this.lastWordChimeAt < 140) return;
    this.lastWordChimeAt = now;
    this.playSample('glass_003.mp3', { volume: 0.24, rate: 1.08 });
  }

  public playBookFlip(forward = true) {
    const f = this.pickVariant(['bookFlip1.mp3', 'bookFlip2.mp3', 'bookFlip3.mp3'] as const);
    this.playSample(f, { volume: 0.32, rate: forward ? 1.08 : 0.92 });
  }

  public playDialogueTypeTick(pitchSeed = 0, emphasized = false) {
    const now = typeof performance !== 'undefined' ? performance.now() : Date.now();
    if (now - this.lastTypeTickAt < 48) return;
    this.lastTypeTickAt = now;
    const baseShift = ((Math.abs(Math.round(pitchSeed)) % 9) - 4) * 0.032;
    const jitter = (Math.random() - 0.5) * 0.07;
    const empBoost = emphasized ? 0.08 : 0;
    const rate = Math.max(0.8, Math.min(1.42, 1.06 + baseShift + jitter + empBoost));
    this.playSample('tick_004.mp3', {
      volume: emphasized ? 0.145 : 0.105,
      rate,
      maxDuration: 0.075,
    });
  }

  // -------------------- Kenney.nl CC0 Cinematic Opening Intro --------------------

  // Measured fundamental pitches of pure single-tone Kenney.nl samples (MIDI note numbers)
  private static readonly INTRO_BASE_MIDI = {
    bong: 58.0,   // bong_001.mp3 (~A#3, warm felt bass tap)
    drop: 77.85,  // drop_003.mp3 (~F#5, smooth celesta/marimba tone)
    pluck: 87.0,  // pluck_002.mp3 (D#6, pure acoustic pluck)
    glass: 94.4,  // glass_001.mp3 (~A#6, singing crystal harmonic)
  } as const;

  private getIntroMusicBus(ctx: AudioContext): AudioNode {
    if (this.introMusicBus && this.introMusicCtx === ctx) {
      return this.introMusicBus;
    }

    const bgmOut = this.getBgmOutput(ctx);
    const input = ctx.createGain();
    input.gain.value = 1;

    // Gentle master smoothing so layered chimes/bells stay silky and never clip
    let dest: AudioNode = bgmOut;
    try {
      const comp = ctx.createDynamicsCompressor();
      comp.threshold.value = -14;
      comp.knee.value = 18;
      comp.ratio.value = 2.5;
      comp.attack.value = 0.01;
      comp.release.value = 0.22;
      comp.connect(bgmOut);
      dest = comp;
    } catch {
      dest = bgmOut;
    }

    // Dry intimacy path kept strong so every chime & foley cue reads cleanly
    const dry = ctx.createGain();
    dry.gain.value = 0.92;
    input.connect(dry);
    dry.connect(dest);

    // Compact warm concert-hall reverb (1.35s) adds depth without burying transient clarity
    try {
      const duration = 1.35;
      const sampleRate = ctx.sampleRate;
      const length = Math.floor(sampleRate * duration);
      const ir = ctx.createBuffer(2, length, sampleRate);
      for (let ch = 0; ch < 2; ch++) {
        const data = ir.getChannelData(ch);
        let lp = 0;
        for (let i = 0; i < length; i++) {
          const t = i / length;
          const attack = Math.min(1, i / (sampleRate * 0.012));
          const decay = Math.pow(1 - t, 3.0);
          const raw = Math.random() * 2 - 1;
          const alpha = 0.42 - 0.24 * t;
          lp += alpha * (raw - lp);
          data[i] = lp * attack * decay;
        }
      }

      const convolver = ctx.createConvolver();
      convolver.buffer = ir;

      const wetFilter = ctx.createBiquadFilter();
      wetFilter.type = 'lowpass';
      wetFilter.frequency.value = 3200;

      const wet = ctx.createGain();
      wet.gain.value = 0.36;

      input.connect(convolver);
      convolver.connect(wetFilter);
      wetFilter.connect(wet);
      wet.connect(dest);
    } catch {
      // fallback to dry path if ConvolverNode unavailable
    }

    this.introMusicBus = input;
    this.introMusicCtx = ctx;
    return input;
  }

  private getIntroCueGain(ctx: AudioContext): GainNode {
    const musicBus = this.getIntroMusicBus(ctx);
    if (this.introCueGain && this.introCueCtx === ctx) {
      return this.introCueGain;
    }
    const cue = ctx.createGain();
    cue.gain.value = 1;
    cue.connect(musicBus);
    this.introCueGain = cue;
    this.introCueCtx = ctx;
    return cue;
  }

  private playIntroNote(
    file: string,
    baseMidi: number,
    targetMidi: number,
    opts: {
      volume: number;
      delay?: number;
      cutoff?: number;
      attack?: number;
      pan?: number;
      maxDuration?: number;
      bed?: boolean;
    }
  ) {
    if (this.bgmVolume <= 0) return;
    const ctx = this.ensureContext(true);
    if (!ctx) return;

    const rate = Math.max(0.18, Math.min(1.5, Math.pow(2, (targetMidi - baseMidi) / 12)));
    const fire = (buffer: AudioBuffer) => {
      try {
        const delay = Math.max(0, opts.delay ?? 0);
        const startAt = ctx.currentTime + delay;
        const src = ctx.createBufferSource();
        src.buffer = buffer;
        src.playbackRate.value = rate;

        const filter = ctx.createBiquadFilter();
        filter.type = 'lowpass';
        filter.frequency.value = opts.cutoff ?? 3400;
        filter.Q.value = 0.65;

        const gain = ctx.createGain();
        const peak = Math.max(0.001, Math.min(1.6, opts.volume));
        const attack = Math.max(0.004, opts.attack ?? 0.01);
        const natDur = buffer.duration / rate;
        const totalDur = opts.maxDuration ? Math.min(natDur, opts.maxDuration) : natDur;

        gain.gain.setValueAtTime(0.0001, startAt);
        gain.gain.linearRampToValueAtTime(peak, startAt + Math.min(attack, totalDur * 0.35));
        if (opts.maxDuration && totalDur < natDur) {
          gain.gain.exponentialRampToValueAtTime(0.0008, startAt + totalDur);
        }

        const out = this.getIntroCueGain(ctx);
        src.connect(filter);
        filter.connect(gain);

        if (typeof ctx.createStereoPanner === 'function' && opts.pan) {
          const panner = ctx.createStereoPanner();
          panner.pan.value = Math.max(-0.85, Math.min(0.85, opts.pan));
          gain.connect(panner);
          panner.connect(out);
        } else {
          gain.connect(out);
        }

        src.start(startAt);
        src.stop(startAt + totalDur + 0.03);
      } catch {
        // ignore transient WebAudio scheduling errors
      }
    };

    const cached = this.bufferCache.get(file);
    if (cached) {
      fire(cached);
      return;
    }
    const requestedAt = performance.now();
    void this.loadBuffer(file).then((buf) => {
      if (!buf || this.bgmVolume <= 0 || performance.now() - requestedAt > 600) return;
      fire(buf);
    });
  }

  private playIntroFoley(
    file: string,
    opts: {
      volume: number;
      rate?: number;
      delay?: number;
      cutoff?: number;
      pan?: number;
      maxDuration?: number;
    }
  ) {
    if (this.sfxVolume <= 0) return;
    const ctx = this.ensureContext();
    if (!ctx) return;

    const fire = (buffer: AudioBuffer) => {
      try {
        const delay = Math.max(0, opts.delay ?? 0);
        const startAt = ctx.currentTime + delay;
        const src = ctx.createBufferSource();
        src.buffer = buffer;
        src.playbackRate.value = Math.max(0.35, Math.min(1.6, opts.rate ?? 1));

        const filter = ctx.createBiquadFilter();
        filter.type = 'lowpass';
        filter.frequency.value = opts.cutoff ?? 2400;
        filter.Q.value = 0.5;

        const gain = ctx.createGain();
        const peak = Math.max(0.001, Math.min(1.4, opts.volume));
        const natDur = buffer.duration / src.playbackRate.value;
        const totalDur = opts.maxDuration ? Math.min(natDur, opts.maxDuration) : natDur;

        gain.gain.setValueAtTime(0.0001, startAt);
        gain.gain.linearRampToValueAtTime(peak, startAt + Math.min(0.028, totalDur * 0.25));
        gain.gain.exponentialRampToValueAtTime(0.0008, startAt + Math.max(0.05, totalDur));

        src.connect(filter);
        filter.connect(gain);

        const out = this.getSfxOutput(ctx);
        if (typeof ctx.createStereoPanner === 'function' && opts.pan) {
          const panner = ctx.createStereoPanner();
          panner.pan.value = Math.max(-0.85, Math.min(0.85, opts.pan));
          gain.connect(panner);
          panner.connect(out);
        } else {
          gain.connect(out);
        }

        src.start(startAt);
        src.stop(startAt + totalDur + 0.03);
      } catch {
        // ignore transient WebAudio scheduling errors
      }
    };

    const cached = this.bufferCache.get(file);
    if (cached) {
      fire(cached);
      return;
    }
    const requestedAt = performance.now();
    void this.loadBuffer(file).then((buf) => {
      if (!buf || this.sfxVolume <= 0 || performance.now() - requestedAt > 400) return;
      fire(buf);
    });
  }

  /** Subtle shimmer when "pcynhx" fades in (plays only if browser audio is already running) */
  public playOpeningBrandReveal() {
    if (!this.isAudioRunning()) return;
    const M = SoundFX.INTRO_BASE_MIDI;
    this.playIntroNote('glass_001.mp3', M.glass, 72, {
      volume: 0.28,
      cutoff: 3000,
      attack: 0.04,
    });
  }

  /** Clicking "pcynhx": clear literary two-note chime (G4 -> C5) + soft paper breath */
  public playOpeningClick() {
    const M = SoundFX.INTRO_BASE_MIDI;
    this.playIntroFoley('bookFlip1.mp3', {
      volume: 0.3,
      rate: 0.92,
      cutoff: 2200,
      maxDuration: 0.45,
    });
    this.playIntroNote('pluck_002.mp3', M.pluck, 67, {
      volume: 0.52,
      cutoff: 3200,
      attack: 0.01,
      pan: -0.18,
    });
    this.playIntroNote('glass_001.mp3', M.glass, 72, {
      volume: 0.42,
      delay: 0.11,
      cutoff: 3400,
      attack: 0.015,
      pan: 0.18,
    });
  }

  /** Screen gently fades from pure white to deep black: deep warm felt-bass bloom */
  public playOpeningDarkFade() {
    const M = SoundFX.INTRO_BASE_MIDI;
    this.playIntroNote('bong_001.mp3', M.bong, 45, {
      volume: 0.58,
      cutoff: 720,
      attack: 0.025,
    });
    this.playIntroNote('drop_003.mp3', M.drop, 57, {
      volume: 0.38,
      delay: 0.08,
      cutoff: 1650,
      attack: 0.02,
    });
    this.playIntroFoley('cloth1.mp3', {
      volume: 0.22,
      rate: 0.55,
      cutoff: 1100,
      maxDuration: 0.78,
    });
  }

  /** "trời cho" appears on black: clear rolled Dm9 chord (D4 - A4 - C5 - E5) */
  public playOpeningWordAppear() {
    const M = SoundFX.INTRO_BASE_MIDI;
    this.playIntroNote('bong_001.mp3', M.bong, 50, {
      volume: 0.48,
      cutoff: 920,
      attack: 0.016,
      pan: -0.25,
    });
    const chord = [
      { file: 'drop_003.mp3', base: M.drop, midi: 62, vol: 0.46, delay: 0.0, pan: -0.28 },   // D4
      { file: 'drop_003.mp3', base: M.drop, midi: 69, vol: 0.44, delay: 0.12, pan: -0.08 },  // A4
      { file: 'pluck_002.mp3', base: M.pluck, midi: 72, vol: 0.46, delay: 0.24, pan: 0.14 }, // C5
      { file: 'glass_001.mp3', base: M.glass, midi: 76, vol: 0.36, delay: 0.36, pan: 0.3 },  // E5
    ];
    for (const n of chord) {
      this.playIntroNote(n.file, n.base, n.midi, {
        volume: n.vol,
        delay: n.delay,
        cutoff: n.file === 'glass_001.mp3' ? 3600 : 3200,
        attack: 0.01,
        pan: n.pan,
      });
    }
  }

  /** "ơi" & "o" drop downward off the baseline: tactile wood lift + descending celesta motif */
  public playOpeningSwapLift() {
    const M = SoundFX.INTRO_BASE_MIDI;
    this.playIntroFoley('impactWood_light_000.mp3', {
      volume: 0.28,
      rate: 0.92,
      cutoff: 1800,
      pan: -0.18,
    });
    this.playIntroNote('drop_003.mp3', M.drop, 69, {
      volume: 0.46,
      cutoff: 3000,
      attack: 0.008,
      pan: -0.22,
    });
    this.playIntroNote('drop_003.mp3', M.drop, 67, {
      volume: 0.42,
      delay: 0.18,
      cutoff: 2800,
      attack: 0.008,
      pan: 0.22,
    });
    this.playIntroFoley('cloth4.mp3', {
      volume: 0.24,
      rate: 0.85,
      cutoff: 1700,
      maxDuration: 0.35,
    });
  }

  /** Horizontal crossing leg: clear papery glide + rising harp drift left-to-right */
  public playOpeningSwapSlide() {
    const M = SoundFX.INTRO_BASE_MIDI;
    this.playIntroFoley('card-slide-3.mp3', {
      volume: 0.34,
      rate: 0.72,
      cutoff: 2100,
      pan: -0.12,
      maxDuration: 0.78,
    });
    const drift = [
      { midi: 67, delay: 0.02, pan: -0.34, vol: 0.4 }, // G4
      { midi: 71, delay: 0.26, pan: -0.04, vol: 0.44 }, // B4
      { midi: 74, delay: 0.5, pan: 0.28, vol: 0.48 },   // D5
    ];
    for (const n of drift) {
      this.playIntroNote('pluck_002.mp3', M.pluck, n.midi, {
        volume: n.vol,
        delay: n.delay,
        cutoff: 3300,
        attack: 0.009,
        pan: n.pan,
      });
    }
  }

  /** "trò chơi" locks into place: satisfying wooden snap + bright Cadd9 chord */
  public playOpeningSwapLand() {
    const M = SoundFX.INTRO_BASE_MIDI;
    this.playIntroFoley('impactWood_medium_000.mp3', {
      volume: 0.32,
      rate: 0.96,
      cutoff: 1700,
    });
    this.playIntroNote('bong_001.mp3', M.bong, 48, {
      volume: 0.5,
      cutoff: 900,
      attack: 0.012,
    });
    const chord = [
      { file: 'drop_003.mp3', base: M.drop, midi: 60, vol: 0.44, delay: 0.0, pan: -0.25 },   // C4
      { file: 'drop_003.mp3', base: M.drop, midi: 67, vol: 0.46, delay: 0.07, pan: -0.05 },  // G4
      { file: 'pluck_002.mp3', base: M.pluck, midi: 74, vol: 0.48, delay: 0.14, pan: 0.15 }, // D5
      { file: 'glass_001.mp3', base: M.glass, midi: 76, vol: 0.42, delay: 0.22, pan: 0.3 },  // E5
    ];
    for (const n of chord) {
      this.playIntroNote(n.file, n.base, n.midi, {
        volume: n.vol,
        delay: n.delay,
        cutoff: n.file === 'glass_001.mp3' ? 3700 : 3300,
        attack: 0.01,
        pan: n.pan,
      });
    }
  }

  /** Camera smoothly pans & zooms to frame "chơi": airy camera sweep + ascending E4-A4-C5 lift */
  public playOpeningCameraMove() {
    const M = SoundFX.INTRO_BASE_MIDI;
    this.playIntroFoley('cloth1.mp3', {
      volume: 0.3,
      rate: 0.48,
      cutoff: 1350,
      pan: -0.1,
      maxDuration: 1.25,
    });
    this.playIntroNote('drop_003.mp3', M.drop, 64, {
      volume: 0.4,
      delay: 0.08,
      cutoff: 2700,
      attack: 0.024,
      pan: -0.22,
    });
    this.playIntroNote('pluck_002.mp3', M.pluck, 69, {
      volume: 0.44,
      delay: 0.48,
      cutoff: 3100,
      attack: 0.02,
      pan: 0.05,
    });
    this.playIntroNote('glass_001.mp3', M.glass, 72, {
      volume: 0.34,
      delay: 0.92,
      cutoff: 3400,
      attack: 0.022,
      pan: 0.25,
    });
  }

  /** Each letter in "chơi" morphs into its wooden block: crisp wood tap + rising Fmaj9 harp note */
  public playOpeningBlockTap(index: number) {
    const M = SoundFX.INTRO_BASE_MIDI;
    const notes = [64, 67, 69, 72]; // E4, G4, A4, C5 (melts directly into menu's Fmaj + A4!)
    const pans = [-0.32, -0.1, 0.12, 0.32];
    const i = Math.max(0, Math.min(notes.length - 1, index));

    const woodFile = i % 2 === 0 ? 'impactWood_light_000.mp3' : 'impactWood_light_001.mp3';
    this.playIntroFoley(woodFile, {
      volume: 0.32,
      rate: 0.94 + i * 0.06,
      cutoff: 2100,
      pan: pans[i],
    });
    this.playIntroNote('pluck_002.mp3', M.pluck, notes[i], {
      volume: 0.46,
      cutoff: 3300,
      attack: 0.008,
      pan: pans[i],
    });
  }

  /** Black screen transitions into Main Menu: soft page-turn sweep + luminous F-A-F halo */
  public playOpeningMenuReveal() {
    const M = SoundFX.INTRO_BASE_MIDI;
    this.playIntroFoley('bookFlip2.mp3', {
      volume: 0.24,
      rate: 0.85,
      cutoff: 2000,
      maxDuration: 0.55,
    });
    this.playIntroNote('bong_001.mp3', M.bong, 41, {
      volume: 0.34,
      cutoff: 720,
      attack: 0.022,
    });
    this.playIntroNote('drop_003.mp3', M.drop, 65, {
      volume: 0.28,
      delay: 0.04,
      cutoff: 2800,
      attack: 0.015,
      pan: -0.22,
    });
    this.playIntroNote('glass_001.mp3', M.glass, 69, {
      volume: 0.26,
      delay: 0.12,
      cutoff: 3200,
      attack: 0.018,
      pan: 0.05,
    });
  }

  /** Crisp electronic beep-beep for "tít" */
  public playTitElectronicBeep() {
    if (this.imSilent || !this.isSoundActive()) return;
    const ctx = this.ensureContext();
    if (!ctx || !this.sfxGain) return;
    const now = ctx.currentTime;
    const playOne = (offset: number, freq: number, dur: number) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'square';
      osc.frequency.setValueAtTime(freq, now + offset);
      gain.gain.setValueAtTime(0.0001, now + offset);
      gain.gain.linearRampToValueAtTime(0.11, now + offset + 0.008);
      gain.gain.setValueAtTime(0.1, now + offset + dur - 0.012);
      gain.gain.exponentialRampToValueAtTime(0.0001, now + offset + dur);
      const lp = ctx.createBiquadFilter();
      lp.type = 'lowpass';
      lp.frequency.value = 3200;
      osc.connect(lp);
      lp.connect(gain);
      gain.connect(this.sfxGain!);
      osc.start(now + offset);
      osc.stop(now + offset + dur + 0.02);
    };
    playOne(0, 1480, 0.095);
    playOne(0.145, 1480, 0.095);
  }

  private fireBreathNodes: { gain: GainNode; src: AudioBufferSourceNode; crackleTimer: number } | null = null;

  /** Iconic lush smooth-jazz saxophone "LOVE MOMENT" riff loop for "tim" */
  public startLoveMomentMusic() {
    if (this.loveMomentActive) return;
    this.loveMomentActive = true;
    this.loveMomentStep = 0;
    this.syncGains();
    if (typeof window === 'undefined') return;

    // Recognizable romantic saxophone ballad progression (Dm7 -> Gm7 -> Bbmaj7 -> A7sus4/Am)
    const saxSeq: Array<{
      sax?: number;
      slideFrom?: number;
      pad?: number[];
      bass?: number;
      rim?: boolean;
      dur: number;
    }> = [
      // Bar 1: iconic soaring sax opening lick (E5 -> D5 -> A4 -> F4)
      { sax: 76, slideFrom: 74, pad: [62, 65, 69, 72], bass: 38, rim: true, dur: 0.42 },
      { sax: 74, dur: 0.4 },
      { sax: 69, dur: 0.38 },
      { sax: 65, dur: 0.56 },
      { sax: 76, slideFrom: 74, rim: true, dur: 0.38 },
      { sax: 74, dur: 0.38 },
      { sax: 69, dur: 0.38 },
      { sax: 65, dur: 0.62 },
      // Bar 2: Gm7 warm descent (C5 -> Bb4 -> G4 -> D4)
      { sax: 72, slideFrom: 70, pad: [55, 62, 65, 70], bass: 43, rim: true, dur: 0.42 },
      { sax: 70, dur: 0.4 },
      { sax: 67, dur: 0.38 },
      { sax: 62, dur: 0.56 },
      { sax: 72, slideFrom: 70, rim: true, dur: 0.38 },
      { sax: 70, dur: 0.38 },
      { sax: 67, dur: 0.38 },
      { sax: 62, dur: 0.62 },
      // Bar 3: Bbmaj7 romantic lift (Bb4 -> A4 -> F4 -> D4)
      { sax: 70, slideFrom: 68, pad: [58, 62, 65, 69], bass: 46, rim: true, dur: 0.44 },
      { sax: 69, dur: 0.42 },
      { sax: 65, dur: 0.4 },
      { sax: 62, dur: 0.72 },
      // Bar 4: A7 resolving sigh (A4 -> G4 -> F4 -> E4 -> D4)
      { sax: 69, pad: [57, 61, 64, 67], bass: 45, rim: true, dur: 0.36 },
      { sax: 67, dur: 0.36 },
      { sax: 65, dur: 0.36 },
      { sax: 64, dur: 0.45 },
      { sax: 62, pad: [62, 65, 69, 72], bass: 38, dur: 0.9 },
    ];

    const playSaxNote = (ctx: AudioContext, midi: number, dur: number, now: number, slideFrom?: number) => {
      if (!this.sfxGain) return;
      const targetFreq = midiToFreq(midi);
      const startFreq = slideFrom ? midiToFreq(slideFrom) : targetFreq * 0.975;

      const saw = ctx.createOscillator();
      const tri = ctx.createOscillator();
      saw.type = 'sawtooth';
      tri.type = 'triangle';
      saw.frequency.setValueAtTime(startFreq, now);
      saw.frequency.exponentialRampToValueAtTime(targetFreq, now + 0.065);
      tri.frequency.setValueAtTime(startFreq, now);
      tri.frequency.exponentialRampToValueAtTime(targetFreq, now + 0.065);

      // Expressive delayed saxophone vibrato
      const lfo = ctx.createOscillator();
      const lfoG = ctx.createGain();
      lfo.frequency.value = 5.6;
      lfoG.gain.setValueAtTime(0.0, now);
      lfoG.gain.linearRampToValueAtTime(targetFreq * 0.011, now + Math.min(0.18, dur * 0.4));
      lfo.connect(lfoG);
      lfoG.connect(saw.frequency);
      lfoG.connect(tri.frequency);

      const filter = ctx.createBiquadFilter();
      filter.type = 'lowpass';
      filter.frequency.setValueAtTime(targetFreq * 2.1, now);
      filter.frequency.linearRampToValueAtTime(targetFreq * 4.4, now + 0.09);
      filter.frequency.exponentialRampToValueAtTime(targetFreq * 2.4, now + dur);
      filter.Q.value = 2.6;

      const gain = ctx.createGain();
      gain.gain.setValueAtTime(0.0001, now);
      gain.gain.linearRampToValueAtTime(0.135, now + 0.055);
      gain.gain.setValueAtTime(0.115, now + Math.max(0.06, dur - 0.06));
      gain.gain.exponentialRampToValueAtTime(0.0001, now + dur + 0.14);

      const triG = ctx.createGain();
      triG.gain.value = 0.55;

      saw.connect(filter);
      tri.connect(triG);
      triG.connect(filter);
      filter.connect(gain);
      gain.connect(this.sfxGain);

      lfo.start(now);
      saw.start(now);
      tri.start(now);
      lfo.stop(now + dur + 0.16);
      saw.stop(now + dur + 0.16);
      tri.stop(now + dur + 0.16);
    };

    const playStep = () => {
      if (!this.loveMomentActive) return;
      const item = saxSeq[this.loveMomentStep % saxSeq.length];
      if (!this.imSilent && this.isSoundActive()) {
        const ctx = this.ensureContext();
        if (ctx && this.sfxGain) {
          const now = ctx.currentTime;
          if (item.sax) {
            playSaxNote(ctx, item.sax, item.dur, now, item.slideFrom);
          }
          if (item.pad) {
            for (const midi of item.pad) {
              const osc = ctx.createOscillator();
              const g = ctx.createGain();
              const lp = ctx.createBiquadFilter();
              osc.type = 'triangle';
              osc.frequency.setValueAtTime(midiToFreq(midi), now);
              lp.type = 'lowpass';
              lp.frequency.value = 950;
              g.gain.setValueAtTime(0.0001, now);
              g.gain.linearRampToValueAtTime(0.026, now + 0.09);
              g.gain.exponentialRampToValueAtTime(0.0001, now + 1.85);
              osc.connect(lp);
              lp.connect(g);
              g.connect(this.sfxGain);
              osc.start(now);
              osc.stop(now + 1.9);
            }
          }
          if (item.bass) {
            const bOsc = ctx.createOscillator();
            const bG = ctx.createGain();
            bOsc.type = 'sine';
            bOsc.frequency.setValueAtTime(midiToFreq(item.bass), now);
            bG.gain.setValueAtTime(0.0001, now);
            bG.gain.linearRampToValueAtTime(0.11, now + 0.04);
            bG.gain.exponentialRampToValueAtTime(0.0001, now + 1.4);
            bOsc.connect(bG);
            bG.connect(this.sfxGain);
            bOsc.start(now);
            bOsc.stop(now + 1.45);
          }
          if (item.rim) {
            const rOsc = ctx.createOscillator();
            const rG = ctx.createGain();
            rOsc.type = 'triangle';
            rOsc.frequency.setValueAtTime(920, now);
            rOsc.frequency.exponentialRampToValueAtTime(280, now + 0.035);
            rG.gain.setValueAtTime(0.042, now);
            rG.gain.exponentialRampToValueAtTime(0.0001, now + 0.045);
            rOsc.connect(rG);
            rG.connect(this.sfxGain);
            rOsc.start(now);
            rOsc.stop(now + 0.05);
          }
        }
      }
      const delayMs = Math.round(item.dur * 1000);
      this.loveMomentStep++;
      this.loveMomentTimer = window.setTimeout(playStep, delayMs);
    };
    playStep();
  }

  public stopLoveMomentMusic() {
    if (!this.loveMomentActive && this.loveMomentTimer === null) return;
    this.loveMomentActive = false;
    if (this.loveMomentTimer !== null && typeof window !== 'undefined') {
      window.clearTimeout(this.loveMomentTimer);
      this.loveMomentTimer = null;
    }
    this.syncGains();
  }

  /** Roaring & crackling fire breath loop for "ớt" */
  public startFireBreathSound() {
    if (this.fireBreathNodes || this.imSilent || !this.isSoundActive()) return;
    const ctx = this.ensureContext();
    if (!ctx || !this.sfxGain) return;
    const len = ctx.sampleRate * 2;
    const buf = ctx.createBuffer(1, len, ctx.sampleRate);
    const data = buf.getChannelData(0);
    let last = 0;
    for (let i = 0; i < len; i++) {
      const white = Math.random() * 2 - 1;
      last = (last + 0.045 * white) / 1.045;
      data[i] = last * 3.1 + (Math.random() > 0.996 ? white * 1.4 : 0);
    }
    const src = ctx.createBufferSource();
    src.buffer = buf;
    src.loop = true;

    const bp = ctx.createBiquadFilter();
    bp.type = 'bandpass';
    bp.frequency.value = 480;
    bp.Q.value = 0.65;

    const gain = ctx.createGain();
    gain.gain.setValueAtTime(0.0001, ctx.currentTime);
    gain.gain.linearRampToValueAtTime(0.28, ctx.currentTime + 0.08);

    src.connect(bp);
    bp.connect(gain);
    gain.connect(this.sfxGain);
    src.start();

    const crackleTimer = window.setInterval(() => {
      if (!this.fireBreathNodes || this.imSilent || !this.isSoundActive()) return;
      const c = this.ensureContext();
      if (!c || !this.sfxGain) return;
      const pop = c.createOscillator();
      const pg = c.createGain();
      pop.type = 'sawtooth';
      pop.frequency.setValueAtTime(900 + Math.random() * 1400, c.currentTime);
      pop.frequency.exponentialRampToValueAtTime(160, c.currentTime + 0.032);
      pg.gain.setValueAtTime(0.055 * (0.5 + Math.random() * 0.7), c.currentTime);
      pg.gain.exponentialRampToValueAtTime(0.0001, c.currentTime + 0.038);
      pop.connect(pg);
      pg.connect(this.sfxGain);
      pop.start();
      pop.stop(c.currentTime + 0.042);
    }, 95);

    this.fireBreathNodes = { gain, src, crackleTimer };
  }

  public stopFireBreathSound() {
    const nodes = this.fireBreathNodes;
    if (!nodes) return;
    this.fireBreathNodes = null;
    window.clearInterval(nodes.crackleTimer);
    try {
      const ctx = this.ctx;
      if (ctx) {
        const now = ctx.currentTime;
        nodes.gain.gain.cancelScheduledValues(now);
        nodes.gain.gain.setValueAtTime(Math.max(0.0001, nodes.gain.gain.value), now);
        nodes.gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.14);
        window.setTimeout(() => {
          try {
            nodes.src.stop();
            nodes.src.disconnect();
            nodes.gain.disconnect();
          } catch {
            // ignore
          }
        }, 160);
      } else {
        nodes.src.stop();
      }
    } catch {
      // ignore
    }
  }

  /** Crisp bird peck tap for "mổ" */
  public playBirdPeck() {
    if (this.imSilent || !this.isSoundActive()) return;
    this.playSample('impactWood_light_001.mp3', { volume: 0.42, rate: 1.55 + Math.random() * 0.22 });
  }

  /** Startled jump pop for "ối" */
  public playOiStartle() {
    if (this.imSilent || !this.isSoundActive()) return;
    this.playSample('pepSound2.mp3', { volume: 0.45, rate: 1.25 });
  }

  /** Glass/tile shatter SFX for "tơi" */
  public playShatter() {
    if (this.imSilent || !this.isSoundActive()) return;
    this.playSample('glass_005.mp3', { volume: 0.48, rate: 0.95 });
    this.playSample('impactWood_light_000.mp3', { volume: 0.3, rate: 1.35, delay: 0.04 });
  }

  /** Bright chime when "tơi" reassembles */
  public playReform() {
    if (this.imSilent || !this.isSoundActive()) return;
    this.playSample('confirmation_002.mp3', { volume: 0.35, rate: 1.15 });
  }

  /** Squelchy disgust wobble for "tởm" */
  public playDisgust() {
    if (this.imSilent || !this.isSoundActive()) return;
    this.playSample('lowDown.mp3', { volume: 0.38, rate: 0.85 });
  }
}

export const soundFX = new SoundFX();
