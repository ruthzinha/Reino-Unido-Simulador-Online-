// High-fidelity Web Audio API synthesizer modeled on real laser-Doppler acoustic measurements
// of the Great Bell (Big Ben, Elizabeth Tower, cast 1858) and the 4 Westminster Quarter Bells,
// plus distant River Thames New Year's Eve fireworks acoustics (mixed noticeably quieter than Big Ben).
// Zero external audio files — works cleanly across Safari iOS, Chrome, and Brave.

export type BigBenEventKind = 'chime' | 'strike';

export interface BigBenEvent {
  kind: BigBenEventKind;
  index: number;
  freq: number;
  delayMs: number;
  durationSec: number;
  gain: number;
}

// Real Westminster Quarter Bells (E Major)
const G_SHARP_4 = 415.3; // 1st Quarter Bell (1.1 tonnes)
const F_SHARP_4 = 369.99; // 2nd Quarter Bell (1.3 tonnes)
const E_4 = 329.63; // 3rd Quarter Bell (1.7 tonnes)
const B_3 = 246.94; // 4th Bass Quarter Bell (4.0 tonnes)

// Real Great Bell (Big Ben) measured acoustic foundation (Hum pitch G3# ~200.26 Hz)
export const BIG_BEN_HUM_HZ = 200.26;

/**
 * Full authentic Westminster Quarters (all 5 changes / 20 notes, ~14.4s)
 * + 4.1s mechanical suspense pause
 * + 12 deep Great Bell midnight strikes paced across the full 60-second celebration window.
 */
export function buildWestminsterSchedule(strikeCount = 12): BigBenEvent[] {
  const events: BigBenEvent[] = [];
  let cursor = 300;

  const phrases: number[][] = [
    [G_SHARP_4, F_SHARP_4, E_4, B_3], // Change 1
    [E_4, G_SHARP_4, F_SHARP_4, B_3], // Change 2
    [E_4, F_SHARP_4, G_SHARP_4, E_4], // Change 3
    [G_SHARP_4, E_4, F_SHARP_4, B_3], // Change 4
    [B_3, F_SHARP_4, G_SHARP_4, E_4], // Change 5
  ];

  // Authentic measured tempo: 3 crotchets (~610 ms) + 1 minim (~1080 ms)
  phrases.forEach((phrase, pIdx) => {
    phrase.forEach((freq, nIdx) => {
      const isMinim = nIdx === phrase.length - 1;
      events.push({
        kind: 'chime',
        index: pIdx * 4 + nIdx,
        freq,
        delayMs: cursor,
        durationSec: isMinim ? 3.2 : 2.1,
        gain: isMinim ? 0.56 : 0.48,
      });
      cursor += isMinim ? 1080 : 610;
    });
    cursor += 120;
  });

  // Dramatic silence before the 1st Great Bell midnight strike (~4.1s real clockwork release)
  cursor += 4100;

  // 12 deep strikes paced cleanly at ~3.45s so Westminster + 12 strikes fits richly in ~60s
  for (let i = 0; i < strikeCount; i++) {
    events.push({
      kind: 'strike',
      index: i,
      freq: BIG_BEN_HUM_HZ,
      delayMs: cursor,
      durationSec: 7.2,
      gain: 0.95,
    });
    cursor += 3450;
  }

  return events;
}

// Generate procedural Westminster stone-belfry & River Thames impulse response (stereo 3.8s)
function createWestminsterReverbBuffer(ctx: AudioContext): AudioBuffer {
  const duration = 3.8;
  const length = Math.floor(ctx.sampleRate * duration);
  const buffer = ctx.createBuffer(2, length, ctx.sampleRate);

  const earlyTaps = [0.019, 0.041, 0.073, 0.118, 0.169, 0.235];

  for (let ch = 0; ch < 2; ch++) {
    const data = buffer.getChannelData(ch);
    let lp = 0;
    for (let i = 0; i < length; i++) {
      const t = i / ctx.sampleRate;
      const env = Math.pow(1 - t / duration, 2.35) * (t < 0.025 ? t / 0.025 : 1);
      // Warm filtered diffuse tail
      const white = Math.random() * 2 - 1;
      lp = lp * 0.72 + white * 0.28;
      let sample = lp * env * 0.65;

      // Subtle stone tower early reflections
      for (let k = 0; k < earlyTaps.length; k++) {
        const tapIdx = Math.floor((earlyTaps[k] + ch * 0.004) * ctx.sampleRate);
        if (i >= tapIdx && i < tapIdx + 18) {
          sample += (Math.random() * 2 - 1) * (0.28 / (k + 1));
        }
      }
      data[i] = sample;
    }
  }
  return buffer;
}

function schedulePartial(
  ctx: AudioContext,
  dest: AudioNode,
  freq: number,
  startTime: number,
  durationSec: number,
  amp: number,
  attackSec = 0.012,
  type: OscillatorType = 'sine',
  detuneCents = 0
) {
  const osc = ctx.createOscillator();
  const env = ctx.createGain();
  osc.type = type;
  osc.frequency.setValueAtTime(freq, startTime);
  if (detuneCents !== 0) {
    osc.detune.setValueAtTime(detuneCents, startTime);
  }
  env.gain.setValueAtTime(0.0001, startTime);
  env.gain.linearRampToValueAtTime(Math.max(0.0002, amp), startTime + attackSec);
  env.gain.exponentialRampToValueAtTime(0.0001, startTime + durationSec);

  osc.connect(env);
  env.connect(dest);
  osc.start(startTime);
  osc.stop(startTime + durationSec + 0.12);
}

function scheduleNoiseBurst(
  ctx: AudioContext,
  dest: AudioNode,
  noiseBuffer: AudioBuffer,
  startTime: number,
  durationSec: number,
  filterType: BiquadFilterType,
  freqStart: number,
  freqEnd: number,
  q: number,
  peakGain: number
) {
  const src = ctx.createBufferSource();
  src.buffer = noiseBuffer;
  const filter = ctx.createBiquadFilter();
  filter.type = filterType;
  filter.Q.setValueAtTime(q, startTime);
  filter.frequency.setValueAtTime(Math.max(25, freqStart), startTime);
  if (freqEnd !== freqStart) {
    filter.frequency.exponentialRampToValueAtTime(Math.max(25, freqEnd), startTime + durationSec);
  }
  const env = ctx.createGain();
  env.gain.setValueAtTime(0.0001, startTime);
  env.gain.linearRampToValueAtTime(Math.max(0.0002, peakGain), startTime + Math.min(0.018, durationSec * 0.25));
  env.gain.exponentialRampToValueAtTime(0.0001, startTime + durationSec);

  src.connect(filter);
  filter.connect(env);
  env.connect(dest);
  src.start(startTime);
  src.stop(startTime + durationSec + 0.05);
}

/**
 * Synthesizes one of the 4 cast-bronze Westminster Quarter Bells (E major)
 * with realistic minor-third tierce, fifth quint, nominal octave, micro-doublet shimmer,
 * and wooden/iron hammer strike attack.
 */
function synthesizeQuarterBell(
  ctx: AudioContext,
  dryDest: AudioNode,
  wetDest: AudioNode,
  noiseBuffer: AudioBuffer,
  freq: number,
  durationSec: number,
  gain: number
) {
  const now = ctx.currentTime + 0.015;
  const bellBus = ctx.createGain();
  bellBus.gain.setValueAtTime(1, now);
  bellBus.connect(dryDest);
  bellBus.connect(wetDest);

  // Cast-bronze partial series (hum, prime, tierce, quint, nominal, superquint)
  // Real bells have slight casting asymmetry -> faint paired doublets
  schedulePartial(ctx, bellBus, freq * 0.5, now, durationSec * 1.45, gain * 0.34, 0.018, 'sine'); // Hum
  schedulePartial(ctx, bellBus, freq * 0.502, now, durationSec * 1.4, gain * 0.14, 0.02, 'sine');
  schedulePartial(ctx, bellBus, freq * 1.0, now, durationSec * 1.15, gain * 0.52, 0.01, 'sine'); // Prime
  schedulePartial(ctx, bellBus, freq * 1.003, now, durationSec * 1.08, gain * 0.24, 0.012, 'sine');
  schedulePartial(ctx, bellBus, freq * 1.189, now, durationSec * 0.85, gain * 0.28, 0.008, 'sine'); // Minor 3rd Tierce
  schedulePartial(ctx, bellBus, freq * 1.498, now, durationSec * 0.72, gain * 0.2, 0.008, 'triangle'); // Quint
  schedulePartial(ctx, bellBus, freq * 2.0, now, durationSec * 0.62, gain * 0.32, 0.006, 'sine'); // Nominal
  schedulePartial(ctx, bellBus, freq * 2.004, now, durationSec * 0.58, gain * 0.15, 0.006, 'sine');
  schedulePartial(ctx, bellBus, freq * 2.756, now, durationSec * 0.32, gain * 0.12, 0.004, 'sine');
  schedulePartial(ctx, bellBus, freq * 3.0, now, durationSec * 0.28, gain * 0.09, 0.004, 'sine');

  // Hammer strike metallic transient
  scheduleNoiseBurst(ctx, bellBus, noiseBuffer, now, 0.085, 'bandpass', freq * 3.4, freq * 1.6, 1.8, gain * 0.26);
  schedulePartial(ctx, bellBus, freq * 4.15, now, 0.14, gain * 0.12, 0.002, 'triangle');
}

/**
 * Synthesizes Big Ben (the 13.7-tonne Great Bell) using real laser-Doppler measured doublets:
 * - Hum foundation: 200.26 Hz (with deep 100.13 Hz sub-tower body for weight)
 * - Cracked E-natural Strike/Nominal Doublet: 332.74 Hz & 335.44 Hz (iconic 0.37s pulsing warble!)
 * - Upper Quint Doublet: 494.83 Hz & 499.67 Hz
 * - Heavy cast-iron hammer strike impact transient
 */
function synthesizeBigBenGreatBell(
  ctx: AudioContext,
  dryDest: AudioNode,
  wetDest: AudioNode,
  noiseBuffer: AudioBuffer,
  durationSec: number,
  gain: number
) {
  const now = ctx.currentTime + 0.015;
  const bellBus = ctx.createGain();
  bellBus.gain.setValueAtTime(1, now);
  bellBus.connect(dryDest);
  bellBus.connect(wetDest);

  // Deep tower sub-resonance (felt in chest & across Westminster)
  schedulePartial(ctx, bellBus, 100.13, now, durationSec * 1.15, gain * 0.44, 0.035, 'sine');
  schedulePartial(ctx, bellBus, 166.37, now, durationSec * 1.0, gain * 0.18, 0.025, 'sine');

  // Measured real Hum pitch (200.26 Hz — famously long decay T60 ~ 29s)
  schedulePartial(ctx, bellBus, 200.26, now, durationSec * 1.45, gain * 0.56, 0.022, 'sine');
  schedulePartial(ctx, bellBus, 200.62, now, durationSec * 1.38, gain * 0.24, 0.026, 'sine');

  // Measured iconic Cracked Strike/Nominal Doublet (Δf = 2.70 Hz -> 0.37s warble beat!)
  schedulePartial(ctx, bellBus, 332.74, now, durationSec * 0.98, gain * 0.62, 0.008, 'sine');
  schedulePartial(ctx, bellBus, 335.44, now, durationSec * 0.95, gain * 0.54, 0.009, 'sine');

  // Measured Minor-3rd body & Upper Quint Doublet (Δf = 4.84 Hz)
  schedulePartial(ctx, bellBus, 396.5, now, durationSec * 0.72, gain * 0.24, 0.008, 'sine');
  schedulePartial(ctx, bellBus, 494.83, now, durationSec * 0.68, gain * 0.34, 0.006, 'triangle');
  schedulePartial(ctx, bellBus, 499.67, now, durationSec * 0.64, gain * 0.28, 0.006, 'sine');

  // Higher bronze clang & shimmering overtones (decay quickly leaving the massive bong)
  schedulePartial(ctx, bellBus, 665.48, now, durationSec * 0.42, gain * 0.24, 0.004, 'sine');
  schedulePartial(ctx, bellBus, 670.9, now, durationSec * 0.38, gain * 0.16, 0.004, 'sine');
  schedulePartial(ctx, bellBus, 830.6, now, durationSec * 0.26, gain * 0.14, 0.003, 'triangle');
  schedulePartial(ctx, bellBus, 998.0, now, durationSec * 0.18, gain * 0.1, 0.002, 'sine');
  schedulePartial(ctx, bellBus, 1332.0, now, 0.28, gain * 0.11, 0.002, 'sine');
  schedulePartial(ctx, bellBus, 1680.0, now, 0.16, gain * 0.07, 0.002, 'triangle');

  // Massive 200-kg cast-iron hammer impact transient (clank + low iron thud)
  scheduleNoiseBurst(ctx, bellBus, noiseBuffer, now, 0.075, 'bandpass', 2400, 780, 1.4, gain * 0.38);
  scheduleNoiseBurst(ctx, bellBus, noiseBuffer, now, 0.16, 'lowpass', 520, 110, 0.9, gain * 0.52);
  schedulePartial(ctx, bellBus, 148, now, 0.19, gain * 0.38, 0.003, 'triangle');
}

export function createBigBenAudioEngine() {
  let ctx: AudioContext | null = null;
  let compressor: DynamicsCompressorNode | null = null;
  let bigBenDry: GainNode | null = null;
  let bigBenWet: GainNode | null = null;
  let fireworksBus: GainNode | null = null;
  let fireworksWet: GainNode | null = null;
  let reverb: ConvolverNode | null = null;
  let noiseBuffer: AudioBuffer | null = null;
  let muted = false;

  const ensureContext = (): AudioContext | null => {
    if (typeof window === 'undefined') return null;
    if (!ctx) {
      const AudioCtx =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
      if (!AudioCtx) return null;
      try {
        ctx = new AudioCtx();

        // Shared limiter/compressor so Big Ben rings HUGE and clear without clipping
        compressor = ctx.createDynamicsCompressor();
        compressor.threshold.setValueAtTime(-10, ctx.currentTime);
        compressor.knee.setValueAtTime(16, ctx.currentTime);
        compressor.ratio.setValueAtTime(4, ctx.currentTime);
        compressor.attack.setValueAtTime(0.005, ctx.currentTime);
        compressor.release.setValueAtTime(0.22, ctx.currentTime);
        compressor.connect(ctx.destination);

        // Shared Westminster & River Thames Reverb
        reverb = ctx.createConvolver();
        reverb.buffer = createWestminsterReverbBuffer(ctx);
        const reverbLp = ctx.createBiquadFilter();
        reverbLp.type = 'lowpass';
        reverbLp.frequency.setValueAtTime(2600, ctx.currentTime);
        reverb.connect(reverbLp);
        reverbLp.connect(compressor);

        // Big Ben Bus — foreground hero (MUCH louder than fireworks)
        bigBenDry = ctx.createGain();
        bigBenDry.gain.setValueAtTime(muted ? 0 : 0.92, ctx.currentTime);
        bigBenDry.connect(compressor);

        bigBenWet = ctx.createGain();
        bigBenWet.gain.setValueAtTime(muted ? 0 : 0.62, ctx.currentTime);
        bigBenWet.connect(reverb);

        // Fireworks Bus — authentic distant London NYE ambience (quiet beneath Big Ben)
        fireworksBus = ctx.createGain();
        fireworksBus.gain.setValueAtTime(muted ? 0 : 0.25, ctx.currentTime);
        fireworksBus.connect(compressor);

        fireworksWet = ctx.createGain();
        fireworksWet.gain.setValueAtTime(muted ? 0 : 0.22, ctx.currentTime);
        fireworksWet.connect(reverb);

        // Reusable 2.2s white noise buffer for hammer strikes, booms, whooshes, and crackles
        const nLen = Math.floor(ctx.sampleRate * 2.2);
        noiseBuffer = ctx.createBuffer(1, nLen, ctx.sampleRate);
        const data = noiseBuffer.getChannelData(0);
        for (let i = 0; i < nLen; i++) {
          data[i] = Math.random() * 2 - 1;
        }
      } catch {
        return null;
      }
    }
    return ctx;
  };

  return {
    async unlock(): Promise<boolean> {
      const c = ensureContext();
      if (!c) return false;
      try {
        if (c.state === 'suspended') {
          await c.resume();
        }
        return c.state === 'running';
      } catch {
        return false;
      }
    },
    setMuted(nextMuted: boolean) {
      muted = nextMuted;
      if (!ctx) return;
      const t = ctx.currentTime;
      bigBenDry?.gain.setTargetAtTime(muted ? 0 : 0.92, t, 0.04);
      bigBenWet?.gain.setTargetAtTime(muted ? 0 : 0.62, t, 0.04);
      fireworksBus?.gain.setTargetAtTime(muted ? 0 : 0.25, t, 0.04);
      fireworksWet?.gain.setTargetAtTime(muted ? 0 : 0.22, t, 0.04);
    },
    isRunning(): boolean {
      return Boolean(ctx && ctx.state === 'running');
    },
    playEvent(ev: BigBenEvent) {
      if (muted) return;
      const c = ensureContext();
      if (!c || !bigBenDry || !bigBenWet || !noiseBuffer || c.state !== 'running') return;
      if (ev.kind === 'chime') {
        synthesizeQuarterBell(c, bigBenDry, bigBenWet, noiseBuffer, ev.freq, ev.durationSec, ev.gain);
      } else {
        synthesizeBigBenGreatBell(c, bigBenDry, bigBenWet, noiseBuffer, ev.durationSec, ev.gain);
      }
    },
    /** Subtle mortar tube thump & ascending air hiss */
    playFireworkLaunch() {
      if (muted) return;
      const c = ensureContext();
      if (!c || !fireworksBus || !noiseBuffer || c.state !== 'running') return;
      const now = c.currentTime + 0.01;
      // Distant mortar tube pop
      const thump = c.createOscillator();
      const thEnv = c.createGain();
      thump.type = 'sine';
      thump.frequency.setValueAtTime(125, now);
      thump.frequency.exponentialRampToValueAtTime(42, now + 0.14);
      thEnv.gain.setValueAtTime(0.0001, now);
      thEnv.gain.linearRampToValueAtTime(0.18, now + 0.01);
      thEnv.gain.exponentialRampToValueAtTime(0.0001, now + 0.18);
      thump.connect(thEnv);
      thEnv.connect(fireworksBus);
      thump.start(now);
      thump.stop(now + 0.2);

      // Gentle upward fizz/whoosh
      scheduleNoiseBurst(c, fireworksBus, noiseBuffer, now + 0.02, 0.55, 'bandpass', 950, 2600, 1.5, 0.11);
    },
    /** Realistic aerial shell detonation boom + trailing sparkle crackles across the Thames */
    playFireworkBurst(grand = false, hasCrackle = false) {
      if (muted) return;
      const c = ensureContext();
      if (!c || !fireworksBus || !fireworksWet || !noiseBuffer || c.state !== 'running') return;
      const now = c.currentTime + 0.01;
      const scale = grand ? 1.0 : 0.68;

      // Low shockwave punch (distant detonation felt across the river)
      const boom = c.createOscillator();
      const bEnv = c.createGain();
      boom.type = 'sine';
      boom.frequency.setValueAtTime(grand ? 105 : 120, now);
      boom.frequency.exponentialRampToValueAtTime(28, now + (grand ? 0.55 : 0.36));
      bEnv.gain.setValueAtTime(0.0001, now);
      bEnv.gain.linearRampToValueAtTime(0.45 * scale, now + 0.014);
      bEnv.gain.exponentialRampToValueAtTime(0.0001, now + (grand ? 0.62 : 0.42));
      boom.connect(bEnv);
      bEnv.connect(fireworksBus);
      boom.start(now);
      boom.stop(now + 0.68);

      // Broad roaring burst echoing softly off Westminster
      scheduleNoiseBurst(c, fireworksBus, noiseBuffer, now, grand ? 0.95 : 0.62, 'lowpass', 920, 160, 0.85, 0.52 * scale);
      scheduleNoiseBurst(c, fireworksWet, noiseBuffer, now + 0.04, grand ? 1.35 : 0.85, 'bandpass', 480, 140, 0.7, 0.36 * scale);

      // Crisp crackling stars for willow/brocade & strobe shells
      if (hasCrackle || grand) {
        const crackles = grand ? 11 : 6;
        for (let i = 0; i < crackles; i++) {
          const dt = 0.14 + Math.random() * 0.88;
          const fc = 2400 + Math.random() * 3400;
          scheduleNoiseBurst(
            c,
            fireworksBus,
            noiseBuffer,
            now + dt,
            0.025 + Math.random() * 0.028,
            'bandpass',
            fc,
            fc * 0.7,
            2.4,
            (0.14 + Math.random() * 0.12) * scale
          );
        }
      }
    },
    dispose() {
      if (ctx) {
        ctx.close().catch(() => {});
        ctx = null;
        compressor = null;
        bigBenDry = null;
        bigBenWet = null;
        fireworksBus = null;
        fireworksWet = null;
        reverb = null;
        noiseBuffer = null;
      }
    },
  };
}
