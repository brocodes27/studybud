/**
 * WebAudio real-sample studio engine for Salamander Grand Piano & Acoustic Drum Kit,
 * with crisp synthesized fallback while samples decode and pure Node-testable helpers.
 */

export interface PianoPartial {
  ratio: number;
  gain: number;
  decayMult: number;
  detuneCents: number;
}

export interface PianoSampleEntry {
  note: string;
  midi: number;
  url: string;
}

export const PIANO_SAMPLES: PianoSampleEntry[] = [
  { note: "C2", midi: 36, url: "/audio/studio/piano/C2.mp3" },
  { note: "Ds2", midi: 39, url: "/audio/studio/piano/Ds2.mp3" },
  { note: "Fs2", midi: 42, url: "/audio/studio/piano/Fs2.mp3" },
  { note: "A2", midi: 45, url: "/audio/studio/piano/A2.mp3" },
  { note: "C3", midi: 48, url: "/audio/studio/piano/C3.mp3" },
  { note: "Ds3", midi: 51, url: "/audio/studio/piano/Ds3.mp3" },
  { note: "Fs3", midi: 54, url: "/audio/studio/piano/Fs3.mp3" },
  { note: "A3", midi: 57, url: "/audio/studio/piano/A3.mp3" },
  { note: "C4", midi: 60, url: "/audio/studio/piano/C4.mp3" },
  { note: "Ds4", midi: 63, url: "/audio/studio/piano/Ds4.mp3" },
  { note: "Fs4", midi: 66, url: "/audio/studio/piano/Fs4.mp3" },
  { note: "A4", midi: 69, url: "/audio/studio/piano/A4.mp3" },
  { note: "C5", midi: 72, url: "/audio/studio/piano/C5.mp3" },
  { note: "Ds5", midi: 75, url: "/audio/studio/piano/Ds5.mp3" },
  { note: "Fs5", midi: 78, url: "/audio/studio/piano/Fs5.mp3" },
  { note: "A5", midi: 81, url: "/audio/studio/piano/A5.mp3" },
  { note: "C6", midi: 84, url: "/audio/studio/piano/C6.mp3" },
];

export const DRUM_SAMPLES = {
  kick: "/audio/studio/drums/kick.mp3",
  snare: "/audio/studio/drums/snare.mp3",
  hihat: "/audio/studio/drums/hihat.mp3",
  tom: "/audio/studio/drums/tom.mp3",
} as const;

/** Finds the closest Salamander Grand Piano recording (max +/-1.5 semitones across C2..C6). */
export function nearestPianoSample(midi: number): {
  note: string;
  sampleMidi: number;
  playbackRate: number;
  url: string;
} {
  let best = PIANO_SAMPLES[0];
  let bestDist = Math.abs(midi - best.midi);
  for (let i = 1; i < PIANO_SAMPLES.length; i++) {
    const entry = PIANO_SAMPLES[i];
    const dist = Math.abs(midi - entry.midi);
    if (dist < bestDist) {
      best = entry;
      bestDist = dist;
    }
  }
  return {
    note: best.note,
    sampleMidi: best.midi,
    playbackRate: 2 ** ((midi - best.midi) / 12),
    url: best.url,
  };
}

const rawSampleCache = new Map<string, Promise<ArrayBuffer>>();

function fetchRawSample(url: string): Promise<ArrayBuffer> {
  if (typeof fetch === "undefined") {
    return Promise.reject(new Error("Fetch unavailable"));
  }
  const cached = rawSampleCache.get(url);
  if (cached) return cached;
  const pending = fetch(url)
    .then((res) => {
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      return res.arrayBuffer();
    })
    .catch((err) => {
      rawSampleCache.delete(url);
      throw err;
    });
  rawSampleCache.set(url, pending);
  return pending;
}

export function midiToHz(midi: number): number {
  return 440 * 2 ** ((midi - 69) / 12);
}

/** Acoustic grand-piano decay scales down naturally from bass to treble. */
export function pianoDecaySeconds(midi: number): number {
  const sec = 2.45 - ((midi - 36) / 48) * 1.7;
  return Math.max(0.55, Math.min(2.8, sec));
}

/**
 * Slight string stiffness inharmonicity plus warm unison chorus and register-weighted
 * overtone taper so upper notes sing cleanly without metallic harshness.
 */
export function pianoHarmonicProfile(midi: number): PianoPartial[] {
  const B = 0.00018;
  const register = Math.max(0, Math.min(1, (midi - 36) / 60));
  const stretch = (n: number) => n * Math.sqrt(1 + B * n * n);

  return [
    { ratio: stretch(1), gain: 0.48, decayMult: 1.0, detuneCents: -2.2 },
    { ratio: stretch(1), gain: 0.44, decayMult: 0.98, detuneCents: 2.2 },
    {
      ratio: stretch(2),
      gain: Math.max(0.08, 0.26 - 0.1 * register),
      decayMult: 0.78,
      detuneCents: -1.0,
    },
    {
      ratio: stretch(3),
      gain: Math.max(0.03, 0.15 - 0.08 * register),
      decayMult: 0.56,
      detuneCents: 1.4,
    },
    {
      ratio: stretch(4),
      gain: Math.max(0.015, 0.085 - 0.06 * register),
      decayMult: 0.4,
      detuneCents: 0,
    },
    {
      ratio: stretch(5),
      gain: Math.max(0.006, 0.04 - 0.032 * register),
      decayMult: 0.28,
      detuneCents: 0,
    },
  ];
}

/**
 * Returns a balanced left-hand bass note and right-hand triad for a progression bar,
 * folding the chord root into a natural piano range with smooth fifth inversion.
 */
export function voicingForChordBar(
  rootMidi: number,
  semitones: number,
  isMinor: boolean,
): { bass: number; tones: number[] } {
  let chordRoot = Math.round(rootMidi) + Math.round(semitones);
  while (chordRoot < 48) chordRoot += 12;
  while (chordRoot > 64) chordRoot -= 12;

  const third = isMinor ? 3 : 4;
  const fifth = chordRoot + 7 > 72 ? chordRoot - 5 : chordRoot + 7;
  const tones = [chordRoot, chordRoot + third, fifth].sort((a, b) => a - b);

  return {
    bass: Math.max(36, chordRoot - 12),
    tones,
  };
}

export class StudioAudioEngine {
  private ctx: AudioContext | null = null;
  private masterGain: GainNode | null = null;
  private compressor: DynamicsCompressorNode | null = null;
  private reverbSend: GainNode | null = null;
  private reverbFilter: BiquadFilterNode | null = null;
  private convolver: ConvolverNode | null = null;
  private noiseBuffer: AudioBuffer | null = null;
  private decodedBuffers = new Map<string, AudioBuffer>();
  private loadPromise: Promise<void> | null = null;
  private activeSources = new Set<AudioScheduledSourceNode>();

  /** Pre-fetches studio MP3 assets into RAM before a user gesture unlocks AudioContext. */
  static warmCache(): void {
    const urls = [
      ...Object.values(DRUM_SAMPLES),
      ...PIANO_SAMPLES.map((s) => s.url),
    ];
    for (const url of urls) {
      void fetchRawSample(url).catch(() => {});
    }
  }

  private ensureGraph(): AudioContext | null {
    if (typeof AudioContext === "undefined") return null;
    if (!this.ctx) {
      const ctx = new AudioContext();
      const master = ctx.createGain();
      master.gain.value = 0.95;

      const comp = ctx.createDynamicsCompressor();
      comp.threshold.value = -10;
      comp.knee.value = 14;
      comp.ratio.value = 3;
      comp.attack.value = 0.003;
      comp.release.value = 0.16;

      master.connect(comp);
      comp.connect(ctx.destination);

      const reverbSend = ctx.createGain();
      reverbSend.gain.value = 0.14;

      const reverbFilter = ctx.createBiquadFilter();
      reverbFilter.type = "lowpass";
      reverbFilter.frequency.value = 4800;

      const convolver = ctx.createConvolver();
      convolver.buffer = this.buildRoomImpulse(ctx);

      reverbSend.connect(reverbFilter);
      reverbFilter.connect(convolver);
      convolver.connect(master);

      this.ctx = ctx;
      this.masterGain = master;
      this.compressor = comp;
      this.reverbSend = reverbSend;
      this.reverbFilter = reverbFilter;
      this.convolver = convolver;
    }
    return this.ctx;
  }

  private buildRoomImpulse(ctx: AudioContext): AudioBuffer {
    const duration = 1.35;
    const length = Math.max(1, Math.floor(ctx.sampleRate * duration));
    const ir = ctx.createBuffer(2, length, ctx.sampleRate);
    // Warm wooden studio reflections damped exponentially over time.
    const earlyTaps = [0.008, 0.015, 0.023, 0.034, 0.044];
    for (let ch = 0; ch < 2; ch++) {
      const data = ir.getChannelData(ch);
      let lp = 0;
      let seed = ch === 0 ? 0x2f6e2b1 : 0x517cc1b;
      for (let i = 0; i < length; i++) {
        seed = (seed * 1664525 + 1013904223) >>> 0;
        const white = (seed / 0xffffffff) * 2 - 1;
        const t = i / ctx.sampleRate;
        const decay = Math.exp(-t * 4.2);
        lp = lp * 0.62 + white * 0.38;
        data[i] = lp * decay * 0.35;
      }
      for (let k = 0; k < earlyTaps.length; k++) {
        const idx = Math.floor((earlyTaps[k] + ch * 0.0017) * ctx.sampleRate);
        if (idx < length) {
          data[idx] += (0.28 / (k + 1)) * (ch === 0 ? 1 : 0.92);
        }
      }
    }
    return ir;
  }

  private getNoiseBuffer(ctx: AudioContext): AudioBuffer {
    if (this.noiseBuffer && this.noiseBuffer.sampleRate === ctx.sampleRate) {
      return this.noiseBuffer;
    }
    const length = Math.floor(ctx.sampleRate * 1.5);
    const buffer = ctx.createBuffer(1, length, ctx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < length; i++) {
      data[i] = Math.random() * 2 - 1;
    }
    this.noiseBuffer = buffer;
    return buffer;
  }

  private trackSource(src: AudioScheduledSourceNode, disconnect: () => void) {
    this.activeSources.add(src);
    src.onended = () => {
      this.activeSources.delete(src);
      disconnect();
    };
  }

  get currentTime(): number {
    return this.ctx?.currentTime ?? 0;
  }

  get samplesReady(): boolean {
    return (
      this.decodedBuffers.has(DRUM_SAMPLES.kick) &&
      this.decodedBuffers.has(DRUM_SAMPLES.snare) &&
      this.decodedBuffers.has(DRUM_SAMPLES.hihat) &&
      this.decodedBuffers.has("/audio/studio/piano/C4.mp3") &&
      this.decodedBuffers.has("/audio/studio/piano/A4.mp3")
    );
  }

  async preload(): Promise<void> {
    if (this.loadPromise) return this.loadPromise;
    const ctx = this.ensureGraph();
    if (!ctx) return;
    const urls = [
      ...Object.values(DRUM_SAMPLES),
      ...PIANO_SAMPLES.map((s) => s.url),
    ];
    this.loadPromise = Promise.allSettled(
      urls.map(async (url) => {
        if (this.decodedBuffers.has(url)) return;
        const raw = await fetchRawSample(url);
        // Decode a copy so the shared raw buffer cache is never detached.
        const decoded = await ctx.decodeAudioData(raw.slice(0));
        this.decodedBuffers.set(url, decoded);
      }),
    ).then(() => {});
    return this.loadPromise;
  }

  async ensureReady(): Promise<void> {
    const ctx = this.ensureGraph();
    if (!ctx) return;
    if (ctx.state === "suspended") {
      await ctx.resume();
    }
  }

  stopAll(): void {
    for (const src of this.activeSources) {
      try {
        src.stop();
      } catch {
        /* Source already completed. */
      }
    }
    this.activeSources.clear();
  }

  async close(): Promise<void> {
    this.stopAll();
    const ctx = this.ctx;
    this.ctx = null;
    this.masterGain = null;
    this.compressor = null;
    this.reverbSend = null;
    this.reverbFilter = null;
    this.convolver = null;
    this.noiseBuffer = null;
    this.decodedBuffers.clear();
    this.loadPromise = null;
    if (ctx) {
      await ctx.close().catch(() => {});
    }
  }

  playPiano(
    midi: number,
    when?: number,
    velocity = 0.78,
    maxDurationSec?: number,
  ): void {
    const vel = Math.max(0, Math.min(1, velocity));
    if (vel <= 0.005) return;
    const ctx = this.ensureGraph();
    if (!ctx || !this.masterGain || !this.reverbSend || ctx.state !== "running") {
      return;
    }

    const t0 = Math.max(ctx.currentTime, when ?? ctx.currentTime);
    const sample = nearestPianoSample(midi);
    const buffer = this.decodedBuffers.get(sample.url);
    if (buffer) {
      const source = ctx.createBufferSource();
      source.buffer = buffer;
      source.playbackRate.setValueAtTime(sample.playbackRate, t0);
      const dur = Math.max(
        0.25,
        Math.min(maxDurationSec ?? 2.8, buffer.duration / sample.playbackRate - 0.02),
      );
      const level = Math.max(0.01, Math.min(1.15, vel * 0.96));
      const noteGain = ctx.createGain();
      // Preserve the crisp recorded hammer transient with zero dulling attack ramp.
      noteGain.gain.setValueAtTime(level, t0);
      const fadeStart = Math.max(t0 + 0.08, t0 + dur - 0.18);
      noteGain.gain.setValueAtTime(level, fadeStart);
      noteGain.gain.exponentialRampToValueAtTime(0.0008, t0 + dur);

      source.connect(noteGain);
      noteGain.connect(this.masterGain);
      noteGain.connect(this.reverbSend);
      source.start(t0);
      source.stop(t0 + dur + 0.02);
      this.trackSource(source, () => {
        source.disconnect();
        noteGain.disconnect();
      });
      return;
    }

    if (!this.loadPromise) {
      void this.preload();
    }

    const dur = Math.min(maxDurationSec ?? 2.8, pianoDecaySeconds(midi));
    const stopAt = t0 + dur + 0.06;
    const f0 = midiToHz(midi);
    const partials = pianoHarmonicProfile(midi);

    const filter = ctx.createBiquadFilter();
    filter.type = "lowpass";
    filter.Q.value = 0.65;
    const brightStart = Math.max(400, Math.min(14000, f0 * 8));
    const brightEnd = Math.max(280, Math.min(5200, f0 * 3.8));
    filter.frequency.setValueAtTime(brightStart, t0);
    filter.frequency.exponentialRampToValueAtTime(brightEnd, t0 + dur * 0.55);

    const noteGain = ctx.createGain();
    const peak = Math.max(0.001, 0.34 * vel);
    noteGain.gain.setValueAtTime(0.0001, t0);
    noteGain.gain.linearRampToValueAtTime(peak, t0 + 0.004);
    noteGain.gain.exponentialRampToValueAtTime(peak * 0.68, t0 + Math.min(0.14, dur * 0.25));
    noteGain.gain.exponentialRampToValueAtTime(0.0006, t0 + dur);

    filter.connect(noteGain);
    noteGain.connect(this.masterGain);
    noteGain.connect(this.reverbSend);

    for (const p of partials) {
      const osc = ctx.createOscillator();
      const pGain = ctx.createGain();
      osc.type = "sine";
      osc.frequency.setValueAtTime(f0 * p.ratio, t0);
      if (p.detuneCents !== 0) {
        osc.detune.setValueAtTime(p.detuneCents, t0);
      }
      const pDur = Math.max(0.12, dur * p.decayMult);
      pGain.gain.setValueAtTime(p.gain, t0);
      pGain.gain.exponentialRampToValueAtTime(0.001, t0 + pDur);

      osc.connect(pGain);
      pGain.connect(filter);
      osc.start(t0);
      osc.stop(stopAt);
      this.trackSource(osc, () => {
        osc.disconnect();
        pGain.disconnect();
      });
    }

    const hammerNoise = ctx.createBufferSource();
    hammerNoise.buffer = this.getNoiseBuffer(ctx);
    const hammerFilter = ctx.createBiquadFilter();
    hammerFilter.type = "bandpass";
    hammerFilter.frequency.setValueAtTime(Math.min(4800, Math.max(520, f0 * 3.4)), t0);
    hammerFilter.Q.value = 1.2;
    const hammerGain = ctx.createGain();
    hammerGain.gain.setValueAtTime(0.0001, t0);
    hammerGain.gain.linearRampToValueAtTime(0.09 * vel, t0 + 0.002);
    hammerGain.gain.exponentialRampToValueAtTime(0.0001, t0 + 0.015);

    hammerNoise.connect(hammerFilter);
    hammerFilter.connect(hammerGain);
    hammerGain.connect(filter);
    const offset = Math.random() * 0.5;
    hammerNoise.start(t0, offset, 0.02);
    hammerNoise.stop(t0 + 0.02);
    this.trackSource(hammerNoise, () => {
      hammerNoise.disconnect();
      hammerFilter.disconnect();
      hammerGain.disconnect();
      filter.disconnect();
      noteGain.disconnect();
    });
  }

  playPianoChord(
    midis: number[],
    when?: number,
    velocity = 0.72,
    maxDurationSec = 1.65,
    strumSec = 0.012,
  ): void {
    const base = when ?? this.currentTime;
    const scaled = Math.min(
      0.96,
      (velocity * 1.1) / Math.sqrt(Math.max(1, midis.length) * 0.65),
    );
    midis.forEach((midi, idx) => {
      this.playPiano(midi, base + idx * strumSec, scaled, maxDurationSec);
    });
  }

  playKick(when?: number, velocity = 0.85): void {
    const vel = Math.max(0, Math.min(1, velocity));
    if (vel <= 0.005) return;
    const ctx = this.ensureGraph();
    if (!ctx || !this.masterGain || ctx.state !== "running") return;

    const t0 = Math.max(ctx.currentTime, when ?? ctx.currentTime);
    const kickBuf = this.decodedBuffers.get(DRUM_SAMPLES.kick);
    if (kickBuf) {
      const source = ctx.createBufferSource();
      source.buffer = kickBuf;
      const gain = ctx.createGain();
      gain.gain.setValueAtTime(Math.min(1.15, vel * 1.05), t0);
      source.connect(gain);
      gain.connect(this.masterGain);
      source.start(t0);
      this.trackSource(source, () => {
        source.disconnect();
        gain.disconnect();
      });
      return;
    }

    const osc = ctx.createOscillator();
    osc.type = "sine";
    osc.frequency.setValueAtTime(132, t0);
    osc.frequency.exponentialRampToValueAtTime(54, t0 + 0.045);
    osc.frequency.exponentialRampToValueAtTime(42, t0 + 0.22);

    const lowpass = ctx.createBiquadFilter();
    lowpass.type = "lowpass";
    lowpass.frequency.setValueAtTime(280, t0);

    const bodyGain = ctx.createGain();
    bodyGain.gain.setValueAtTime(0.0001, t0);
    bodyGain.gain.linearRampToValueAtTime(0.46 * vel, t0 + 0.004);
    bodyGain.gain.exponentialRampToValueAtTime(0.001, t0 + 0.24);

    osc.connect(lowpass);
    lowpass.connect(bodyGain);
    bodyGain.connect(this.masterGain);
    osc.start(t0);
    osc.stop(t0 + 0.26);
    this.trackSource(osc, () => {
      osc.disconnect();
      lowpass.disconnect();
      bodyGain.disconnect();
    });

    // Subtle leather beater attack click.
    const beater = ctx.createBufferSource();
    beater.buffer = this.getNoiseBuffer(ctx);
    const beaterFilter = ctx.createBiquadFilter();
    beaterFilter.type = "bandpass";
    beaterFilter.frequency.setValueAtTime(1600, t0);
    beaterFilter.Q.value = 1.2;
    const beaterGain = ctx.createGain();
    beaterGain.gain.setValueAtTime(0.0001, t0);
    beaterGain.gain.linearRampToValueAtTime(0.11 * vel, t0 + 0.0015);
    beaterGain.gain.exponentialRampToValueAtTime(0.0001, t0 + 0.013);

    beater.connect(beaterFilter);
    beaterFilter.connect(beaterGain);
    beaterGain.connect(this.masterGain);
    beater.start(t0, Math.random() * 0.4, 0.016);
    beater.stop(t0 + 0.016);
    this.trackSource(beater, () => {
      beater.disconnect();
      beaterFilter.disconnect();
      beaterGain.disconnect();
    });
  }

  playSnare(when?: number, velocity = 0.72): void {
    const vel = Math.max(0, Math.min(1, velocity));
    if (vel <= 0.005) return;
    const ctx = this.ensureGraph();
    if (!ctx || !this.masterGain || !this.reverbSend || ctx.state !== "running") {
      return;
    }

    const t0 = Math.max(ctx.currentTime, when ?? ctx.currentTime);
    const snareBuf = this.decodedBuffers.get(DRUM_SAMPLES.snare);
    if (snareBuf) {
      const source = ctx.createBufferSource();
      source.buffer = snareBuf;
      const gain = ctx.createGain();
      gain.gain.setValueAtTime(Math.min(1.1, vel * 0.92), t0);
      const wet = ctx.createGain();
      wet.gain.value = 0.25;
      source.connect(gain);
      gain.connect(this.masterGain);
      gain.connect(wet);
      wet.connect(this.reverbSend);
      source.start(t0);
      this.trackSource(source, () => {
        source.disconnect();
        gain.disconnect();
        wet.disconnect();
      });
      return;
    }

    // Snare wires fallback when samples are still downloading.
    const noise = ctx.createBufferSource();
    noise.buffer = this.getNoiseBuffer(ctx);
    const hp = ctx.createBiquadFilter();
    hp.type = "highpass";
    hp.frequency.setValueAtTime(1100, t0);
    const bp = ctx.createBiquadFilter();
    bp.type = "bandpass";
    bp.frequency.setValueAtTime(2800, t0);
    bp.Q.value = 0.85;

    const wireGain = ctx.createGain();
    wireGain.gain.setValueAtTime(0.0001, t0);
    wireGain.gain.linearRampToValueAtTime(0.28 * vel, t0 + 0.003);
    wireGain.gain.exponentialRampToValueAtTime(0.001, t0 + 0.16);

    const snareWet = ctx.createGain();
    snareWet.gain.value = 0.45;

    noise.connect(hp);
    hp.connect(bp);
    bp.connect(wireGain);
    wireGain.connect(this.masterGain);
    wireGain.connect(snareWet);
    snareWet.connect(this.reverbSend);
    noise.start(t0, Math.random() * 0.6, 0.18);
    noise.stop(t0 + 0.18);
    this.trackSource(noise, () => {
      noise.disconnect();
      hp.disconnect();
      bp.disconnect();
      wireGain.disconnect();
      snareWet.disconnect();
    });

    // Drum shell resonance body (warm pitch drop sine).
    const body = ctx.createOscillator();
    body.type = "sine";
    body.frequency.setValueAtTime(195, t0);
    body.frequency.exponentialRampToValueAtTime(138, t0 + 0.065);
    const bodyGain = ctx.createGain();
    bodyGain.gain.setValueAtTime(0.0001, t0);
    bodyGain.gain.linearRampToValueAtTime(0.22 * vel, t0 + 0.003);
    bodyGain.gain.exponentialRampToValueAtTime(0.001, t0 + 0.095);

    body.connect(bodyGain);
    bodyGain.connect(this.masterGain);
    body.start(t0);
    body.stop(t0 + 0.11);
    this.trackSource(body, () => {
      body.disconnect();
      bodyGain.disconnect();
    });
  }

  playHiHat(when?: number, velocity = 0.52, open = false): void {
    const vel = Math.max(0, Math.min(1, velocity));
    if (vel <= 0.005) return;
    const ctx = this.ensureGraph();
    if (!ctx || !this.masterGain || ctx.state !== "running") return;

    const t0 = Math.max(ctx.currentTime, when ?? ctx.currentTime);
    const hatBuf = this.decodedBuffers.get(DRUM_SAMPLES.hihat);
    if (hatBuf) {
      const source = ctx.createBufferSource();
      source.buffer = hatBuf;
      const gain = ctx.createGain();
      const level = Math.min(0.95, vel * 0.78);
      gain.gain.setValueAtTime(level, t0);
      source.connect(gain);
      gain.connect(this.masterGain);
      if (open) {
        const openDur = Math.max(0.16, Math.min(0.32, hatBuf.duration));
        gain.gain.setValueAtTime(level, t0 + Math.min(0.14, openDur * 0.6));
        gain.gain.exponentialRampToValueAtTime(0.001, t0 + openDur);
        source.start(t0);
        source.stop(t0 + openDur + 0.01);
      } else {
        gain.gain.setValueAtTime(level, t0 + 0.07);
        gain.gain.exponentialRampToValueAtTime(0.001, t0 + 0.11);
        source.start(t0);
        source.stop(t0 + 0.12);
      }
      this.trackSource(source, () => {
        source.disconnect();
        gain.disconnect();
      });
      return;
    }
    const dur = open ? 0.16 : 0.048;

    const noise = ctx.createBufferSource();
    noise.buffer = this.getNoiseBuffer(ctx);
    const hp = ctx.createBiquadFilter();
    hp.type = "highpass";
    hp.frequency.setValueAtTime(6800, t0);
    const bp = ctx.createBiquadFilter();
    bp.type = "bandpass";
    bp.frequency.setValueAtTime(10200, t0);
    bp.Q.value = 1.2;

    const hatGain = ctx.createGain();
    hatGain.gain.setValueAtTime(0.0001, t0);
    hatGain.gain.linearRampToValueAtTime(0.18 * vel, t0 + 0.002);
    hatGain.gain.exponentialRampToValueAtTime(0.001, t0 + dur);

    noise.connect(hp);
    hp.connect(bp);
    bp.connect(hatGain);
    hatGain.connect(this.masterGain);
    noise.start(t0, Math.random() * 0.7, dur + 0.01);
    noise.stop(t0 + dur + 0.01);
    this.trackSource(noise, () => {
      noise.disconnect();
      hp.disconnect();
      bp.disconnect();
      hatGain.disconnect();
    });
  }
}
