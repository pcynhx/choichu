import { MidiNoteEvent, ParsedMidiSequence, parseMidiBuffer } from './midi';

const RAW_BASE_URL = (import.meta as unknown as { env?: { BASE_URL?: string } }).env?.BASE_URL ?? '/';
const BASE_URL = RAW_BASE_URL.endsWith('/') ? RAW_BASE_URL : `${RAW_BASE_URL}/`;
const SFX_BASE = `${BASE_URL}assets/sfx/`;
const BGM_MIDI_URL = `${BASE_URL}assets/aistudio/no_name_08398608.mid`;

const PRELOAD_FILES = [
  'select_002.mp3',
  'drop_003.mp3',
  'impactWood_light_000.mp3',
  'impactWood_light_001.mp3',
  'impactWood_medium_000.mp3',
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
  'bookFlip1.mp3',
  'bookFlip2.mp3',
  'bookFlip3.mp3',
  'confirmation_001.mp3',
  'confirmation_002.mp3',
  'confirmation_003.mp3',
  'confirmation_004.mp3',
  'open_002.mp3',
  'pluck_002.mp3',
  'switch_004.mp3',
  'switch_006.mp3',
  'drop_001.mp3',
  'drop_002.mp3',
  'drop_004.mp3',
  'glass_001.mp3',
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
  'cloth1.mp3',
  'cloth2.mp3',
  'cloth3.mp3',
  'cloth4.mp3',
  'clothBelt2.mp3',
  'card-place-1.mp3',
  'card-place-2.mp3',
  'card-place-3.mp3',
  'card-slide-3.mp3',
  'scratch_001.mp3',
  'scratch_002.mp3',
  'question_001.mp3',
  'question_002.mp3',
  'bong_001.mp3',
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

// Exact fallback transcription of /assets/aistudio/no_name_08398608.mid (120 BPM, 4/4, 4 bars = 8s)
// used only if the binary .mid fetch is unavailable or still pending on first gesture.
const FALLBACK_BGM_SEQUENCE: ParsedMidiSequence = (() => {
  const bassBars: [number, number][] = [
    [48, 53], // C3 + F3
    [50, 55], // D3 + G3
    [52, 57], // E3 + A3
    [52, 57], // E3 + A3
  ];
  const barOffsets = [0, 0.25, 0.5, 0.75, 1.0, 1.25, 1.5, 1.625, 1.75, 1.875];
  const barDurs = [0.25, 0.25, 0.25, 0.25, 0.25, 0.25, 0.125, 0.125, 0.125, 0.125];
  const vel = 100 / 127;
  const notes: MidiNoteEvent[] = [];
  bassBars.forEach(([low, high], barIdx) => {
    const barStart = barIdx * 2;
    notes.push({ startSec: barStart, durationSec: 2, midiNote: low, velocity: vel, channel: 0 });
    notes.push({ startSec: barStart, durationSec: 2, midiNote: high, velocity: vel, channel: 0 });
    barOffsets.forEach((off, i) => {
      notes.push({
        startSec: barStart + off,
        durationSec: barDurs[i],
        midiNote: 69,
        velocity: vel,
        channel: 0,
      });
    });
  });
  notes.sort((a, b) => a.startSec - b.startSec || a.midiNote - b.midiNote);
  return { notes, totalDurationSec: 8, bpm: 120 };
})();

class SoundFX {
  private ctx: AudioContext | null = null;
  private masterGain: GainNode | null = null;
  private sfxGain: GainNode | null = null;
  private bgmGain: GainNode | null = null;
  private bambooBus: GainNode | null = null;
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

  public isAudioRunning(): boolean {
    return Boolean(this.ctx && this.ctx.state === 'running');
  }

  public setVolume(percent: number) {
    const safePct = Number.isFinite(percent) ? percent : 100;
    const v = Math.max(0, Math.min(1, safePct / 100));
    this.volume = v;
    this.muted = this.volume <= 0 || (this.bgmVolume <= 0 && this.sfxVolume <= 0);
    this.syncGains();
    if (this.unlocked && this.bgmVolume > 0) {
      this.ensureBgmRunning();
      this.scheduleBgmAhead();
    }
  }

  public setBgmVolume(percent: number) {
    const safePct = Number.isFinite(percent) ? percent : 75;
    this.bgmVolume = Math.max(0, Math.min(1, safePct / 100));
    this.muted = this.volume <= 0 || (this.bgmVolume <= 0 && this.sfxVolume <= 0);
    this.syncGains();
    if (this.unlocked && this.bgmVolume > 0) {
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
        this.masterGain.gain.setTargetAtTime(1, now, 0.02);
      }
      if (this.sfxGain) {
        this.sfxGain.gain.setTargetAtTime(this.sfxVolume, now, 0.02);
      }
      if (this.bgmGain) {
        this.bgmGain.gain.setTargetAtTime(this.bgmVolume, now, 0.03);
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
            if (ctx.state === 'running' && this.unlocked && this.bgmVolume > 0) {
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
              if (this.unlocked && this.bgmVolume > 0) {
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

  private getBambooBus(ctx: AudioContext): AudioNode {
    const bgmOut = this.getBgmOutput(ctx);
    if (this.bambooBus && this.bambooBus.context === ctx) {
      return this.bambooBus;
    }

    const input = ctx.createGain();
    input.gain.value = 1;

    // Gentle compressor keeps bamboo melody clear & warm across phone/laptop speakers without clipping
    let busOut: AudioNode = bgmOut;
    try {
      const comp = ctx.createDynamicsCompressor();
      comp.threshold.value = -14;
      comp.knee.value = 12;
      comp.ratio.value = 4;
      comp.attack.value = 0.005;
      comp.release.value = 0.14;
      comp.connect(bgmOut);
      busOut = comp;
    } catch {
      busOut = bgmOut;
    }

    // Direct dry bamboo tubes
    const dry = ctx.createGain();
    dry.gain.value = 0.96;
    input.connect(dry);
    dry.connect(busOut);

    // Warm rustic open-air courtyard / wooden stilt-house bamboo resonance
    try {
      const tap1 = ctx.createDelay(0.15);
      const tap2 = ctx.createDelay(0.15);
      tap1.delayTime.value = 0.023;
      tap2.delayTime.value = 0.047;

      const warmFilter = ctx.createBiquadFilter();
      warmFilter.type = 'lowpass';
      warmFilter.frequency.value = 1950;

      const wet = ctx.createGain();
      wet.gain.value = 0.3;

      const fb = ctx.createGain();
      fb.gain.value = 0.28;

      input.connect(tap1);
      input.connect(tap2);
      tap1.connect(warmFilter);
      tap2.connect(warmFilter);
      warmFilter.connect(wet);
      wet.connect(busOut);

      // Gentle hollow acoustic tail evoking mountain valley & bamboo body
      warmFilter.connect(fb);
      fb.connect(tap1);
    } catch {
      // fallback to dry path only if DelayNode unavailable
    }

    this.bambooBus = input;
    return input;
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
    this.ensureBgmRunning();
    if (ctx.state === 'running') {
      this.scheduleBgmAhead();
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
    this.ensureBgmRunning();
    if (ctx.state === 'running') {
      this.scheduleBgmAhead();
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
            if (this.unlocked && this.bgmVolume > 0) {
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
        if (this.unlocked && this.bgmVolume > 0) {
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
      } else if (this.unlocked && this.bgmVolume > 0) {
        this.ensureBgmRunning();
        this.scheduleBgmAhead();
      }
    });
  }

  private ensureBgmRunning() {
    if (typeof window === 'undefined') return;
    this.ensureVisibilityListener();
    if (typeof document !== 'undefined' && document.hidden) return;
    if (this.bgmVolume <= 0) {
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
    this.bgmTimer = window.setInterval(() => this.scheduleBgmAhead(), 60);
  }

  private scheduleBgmAhead() {
    const ctx = this.ctx;
    const seq = this.bgmSequence ?? FALLBACK_BGM_SEQUENCE;
    if (!ctx || ctx.state !== 'running' || !seq || seq.notes.length === 0) return;

    if (this.bgmVolume <= 0 || (typeof document !== 'undefined' && document.hidden)) {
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

    const scheduleUntil = ctx.currentTime + 0.26;
    let safety = 0;
    while (safety < 128) {
      safety++;
      const ev = seq.notes[this.bgmEventIndex];
      const absTime = this.bgmLoopBaseTime + ev.startSec;
      if (absTime >= scheduleUntil) break;

      if (absTime >= ctx.currentTime - 0.04) {
        this.scheduleMidiBambooNote(ctx, ev, Math.max(ctx.currentTime, absTime));
      }

      this.bgmEventIndex++;
      if (this.bgmEventIndex >= seq.notes.length) {
        this.bgmEventIndex = 0;
        this.bgmLoopBaseTime += seq.totalDurationSec;
      }
    }
  }

  private scheduleMidiBambooNote(ctx: AudioContext, ev: MidiNoteEvent, time: number) {
    const out = this.getBambooBus(ctx);
    const freq = midiToFreq(ev.midiNote);
    const vel = Math.max(0.25, Math.min(1, ev.velocity));
    const isBass = ev.midiNote < 62;
    const noiseBuf = this.getNoiseBuffer(ctx);

    try {
      if (isBass) {
        // Ống tre trầm / Đàn K'lông pút (hollow bass bamboo tubes with rich upper harmonics for small speakers)
        const holdDur = Math.max(0.28, ev.durationSec);
        const tailDur = Math.min(1.15, Math.max(0.7, holdDur * 0.45));
        const totalDur = holdDur + tailDur;
        const peak = 0.34 * vel;
        const tMid = Math.min(0.35, holdDur * 0.55);

        const fundamental = ctx.createOscillator();
        const pipeHarm2 = ctx.createOscillator();
        const pipeHarm3 = ctx.createOscillator();
        const h2Gain = ctx.createGain();
        const h3Gain = ctx.createGain();
        const bodyFilter = ctx.createBiquadFilter();
        const env = ctx.createGain();

        fundamental.type = 'sine';
        fundamental.frequency.setValueAtTime(freq * 1.012, time);
        fundamental.frequency.exponentialRampToValueAtTime(freq, time + 0.028);

        pipeHarm2.type = 'triangle';
        pipeHarm2.frequency.setValueAtTime(freq * 2, time);
        h2Gain.gain.setValueAtTime(0.46, time);
        h2Gain.gain.exponentialRampToValueAtTime(0.14, time + holdDur * 0.85);

        pipeHarm3.type = 'sine';
        pipeHarm3.frequency.setValueAtTime(freq * 2.98, time);
        h3Gain.gain.setValueAtTime(0.22, time);
        h3Gain.gain.exponentialRampToValueAtTime(0.025, time + Math.min(holdDur, 0.55));

        bodyFilter.type = 'lowpass';
        bodyFilter.frequency.setValueAtTime(Math.min(2000, freq * 9.0), time);
        bodyFilter.frequency.exponentialRampToValueAtTime(
          Math.max(480, freq * 4.2),
          time + Math.min(holdDur, 0.85)
        );
        bodyFilter.Q.value = 1.7;

        env.gain.setValueAtTime(0.0001, time);
        env.gain.linearRampToValueAtTime(peak, time + 0.016);
        env.gain.exponentialRampToValueAtTime(peak * 0.78, time + tMid);
        env.gain.exponentialRampToValueAtTime(peak * 0.48, time + holdDur);
        env.gain.exponentialRampToValueAtTime(0.0006, time + totalDur);

        fundamental.connect(bodyFilter);
        pipeHarm2.connect(h2Gain);
        h2Gain.connect(bodyFilter);
        pipeHarm3.connect(h3Gain);
        h3Gain.connect(bodyFilter);
        bodyFilter.connect(env);
        env.connect(out);

        const stopAt = time + totalDur + 0.03;
        fundamental.start(time);
        pipeHarm2.start(time);
        pipeHarm3.start(time);
        fundamental.stop(stopAt);
        pipeHarm2.stop(stopAt);
        pipeHarm3.stop(stopAt);

        // Soft K'lông pút breath/hand-clap hollow air whisper inside the bamboo pipe
        if (noiseBuf) {
          const breath = ctx.createBufferSource();
          breath.buffer = noiseBuf;
          breath.loop = true;
          const bp = ctx.createBiquadFilter();
          bp.type = 'bandpass';
          bp.frequency.setValueAtTime(Math.min(1150, freq * 2.1), time);
          bp.Q.value = 5.4;
          const bGain = ctx.createGain();
          bGain.gain.setValueAtTime(0.0001, time);
          bGain.gain.linearRampToValueAtTime(0.11 * vel, time + 0.014);
          bGain.gain.exponentialRampToValueAtTime(0.03 * vel, time + 0.24);
          bGain.gain.exponentialRampToValueAtTime(0.0005, time + Math.min(totalDur, 0.92));

          breath.connect(bp);
          bp.connect(bGain);
          bGain.connect(out);
          breath.start(time);
          breath.stop(time + Math.min(totalDur, 0.96));
        }

        // Earthy hollow bamboo downbeat thump (ống tre gõ trầm) on lower bass note only
        if (ev.midiNote <= 52) {
          const thumpOsc = ctx.createOscillator();
          const thumpGain = ctx.createGain();
          thumpOsc.type = 'sine';
          thumpOsc.frequency.setValueAtTime(freq * 1.85, time);
          thumpOsc.frequency.exponentialRampToValueAtTime(freq * 0.96, time + 0.055);
          thumpGain.gain.setValueAtTime(0.0001, time);
          thumpGain.gain.linearRampToValueAtTime(0.24 * vel, time + 0.004);
          thumpGain.gain.exponentialRampToValueAtTime(0.0006, time + 0.16);
          thumpOsc.connect(thumpGain);
          thumpGain.connect(out);
          thumpOsc.start(time);
          thumpOsc.stop(time + 0.18);
        }
        return;
      }

      // Đàn T'rưng (Vietnamese Central Highlands hollow bamboo tube xylophone)
      const hitIdx = this.bgmHitStep++;
      const isStrongBeat = hitIdx % 10 === 0;
      const isFastFlourish = ev.durationSec <= 0.14;
      const handVar = hitIdx % 2 === 0 ? 1 : -1;
      const accent = isStrongBeat
        ? 1.2
        : isFastFlourish
          ? handVar > 0
            ? 1.05
            : 0.88
          : handVar > 0
            ? 1.0
            : 0.9;
      const microDetune = handVar * 4.5 + (Math.random() - 0.5) * 3.5;

      const decayDur = isFastFlourish ? 0.52 : 0.78;
      const peak = 0.36 * vel * accent;

      const tubeFund = ctx.createOscillator();
      const tubeBody = ctx.createOscillator();
      const tubeOver = ctx.createOscillator();
      const bodyGain = ctx.createGain();
      const overGain = ctx.createGain();
      const tubeReson = ctx.createBiquadFilter();
      const env = ctx.createGain();

      // Natural mallet impact pitch-drop on hollow bamboo
      tubeFund.type = 'sine';
      tubeFund.frequency.setValueAtTime(freq * 1.016, time);
      tubeFund.frequency.exponentialRampToValueAtTime(freq, time + 0.015);
      tubeFund.detune.setValueAtTime(microDetune, time);

      // Warm hollow bamboo cavity harmonic (~2x)
      tubeBody.type = 'triangle';
      tubeBody.frequency.setValueAtTime(freq * 2.02, time);
      tubeBody.detune.setValueAtTime(-microDetune * 0.7, time);
      bodyGain.gain.setValueAtTime(0.32, time);
      bodyGain.gain.exponentialRampToValueAtTime(0.03, time + 0.14);

      // Characteristic hollow tube / marimba inharmonic partial (~2.76x)
      tubeOver.type = 'sine';
      tubeOver.frequency.setValueAtTime(freq * 2.76, time);
      overGain.gain.setValueAtTime(0.34 * (isStrongBeat ? 1.15 : 0.95), time);
      overGain.gain.exponentialRampToValueAtTime(0.008, time + 0.075);

      tubeReson.type = 'bandpass';
      tubeReson.frequency.setValueAtTime(freq * (isStrongBeat ? 1.42 : 1.28), time);
      tubeReson.Q.value = 1.2;

      const dryMix = ctx.createGain();
      dryMix.gain.value = 0.8;
      const resonMix = ctx.createGain();
      resonMix.gain.value = 0.58;

      // Crisp bamboo mallet attack -> warm hollow wooden ring
      env.gain.setValueAtTime(0.0001, time);
      env.gain.linearRampToValueAtTime(peak, time + 0.003);
      env.gain.exponentialRampToValueAtTime(peak * 0.46, time + 0.095);
      env.gain.exponentialRampToValueAtTime(0.0006, time + decayDur);

      tubeFund.connect(dryMix);
      tubeFund.connect(tubeReson);
      tubeBody.connect(bodyGain);
      bodyGain.connect(dryMix);
      tubeOver.connect(overGain);
      overGain.connect(dryMix);
      tubeReson.connect(resonMix);
      dryMix.connect(env);
      resonMix.connect(env);
      env.connect(out);

      const stopAt = time + decayDur + 0.03;
      tubeFund.start(time);
      tubeBody.start(time);
      tubeOver.start(time);
      tubeFund.stop(stopAt);
      tubeBody.stop(stopAt);
      tubeOver.stop(stopAt);

      // Tactile bamboo mallet knock ("tốc / cộc") & subtle phách tre transient
      if (noiseBuf) {
        const knock = ctx.createBufferSource();
        knock.buffer = noiseBuf;
        const knockFilter = ctx.createBiquadFilter();
        knockFilter.type = 'bandpass';
        knockFilter.frequency.setValueAtTime(
          Math.min(3500, freq * (isStrongBeat ? 2.55 : isFastFlourish ? 2.9 : 2.2)),
          time
        );
        knockFilter.Q.value = isFastFlourish ? 4.0 : 3.1;

        const knockGain = ctx.createGain();
        knockGain.gain.setValueAtTime(0.0001, time);
        knockGain.gain.linearRampToValueAtTime(
          (isStrongBeat ? 0.36 : 0.26) * vel * accent,
          time + 0.0018
        );
        knockGain.gain.exponentialRampToValueAtTime(0.0006, time + 0.032);

        knock.connect(knockFilter);
        knockFilter.connect(knockGain);
        knockGain.connect(out);
        knock.start(time, Math.random() * 0.25);
        knock.stop(time + 0.04);
      }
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
}

export const soundFX = new SoundFX();
