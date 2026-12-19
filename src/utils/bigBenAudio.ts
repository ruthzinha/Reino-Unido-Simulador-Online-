// Pure Web Audio API synthesizer for the Westminster Quarters & Big Ben midnight strikes.
// Zero external audio files — works on Safari iOS, Google Chrome, and Brave.

export type BigBenEventKind = 'chime' | 'strike';

export interface BigBenEvent {
  kind: BigBenEventKind;
  index: number;
  freq: number;
  delayMs: number;
  durationSec: number;
  gain: number;
}

// Traditional Westminster Quarters (Key of E major, transposed gracefully for phone speakers)
const G_SHARP_4 = 415.3;
const F_SHARP_4 = 369.99;
const E_4 = 329.63;
const B_3 = 246.94;
const E_2 = 82.41; // Big Ben fundamental strike note (deep resonant E)

export function buildWestminsterSchedule(strikeCount = 12): BigBenEvent[] {
  const events: BigBenEvent[] = [];
  let cursor = 250;

  const phrases: number[][] = [
    [G_SHARP_4, F_SHARP_4, E_4, B_3],
    [E_4, G_SHARP_4, F_SHARP_4, B_3],
    [E_4, F_SHARP_4, G_SHARP_4, E_4],
    [G_SHARP_4, E_4, F_SHARP_4, B_3],
    [B_3, F_SHARP_4, G_SHARP_4, E_4],
  ];

  phrases.forEach((phrase, pIdx) => {
    phrase.forEach((freq, nIdx) => {
      const isPhraseEnd = nIdx === phrase.length - 1;
      events.push({
        kind: 'chime',
        index: pIdx * 4 + nIdx,
        freq,
        delayMs: cursor,
        durationSec: isPhraseEnd ? 2.4 : 1.5,
        gain: isPhraseEnd ? 0.22 : 0.17,
      });
      cursor += isPhraseEnd ? 1150 : 620;
    });
    cursor += 120;
  });

  // Dramatic silence before midnight strike
  cursor += 1050;

  for (let i = 0; i < strikeCount; i++) {
    events.push({
      kind: 'strike',
      index: i,
      freq: E_2,
      delayMs: cursor,
      durationSec: 4.4,
      gain: 0.42,
    });
    cursor += 2350;
  }

  return events;
}

function playBellHarmonic(
  ctx: AudioContext,
  master: GainNode,
  freq: number,
  ratio: number,
  startTime: number,
  durationSec: number,
  amp: number,
  type: OscillatorType = 'sine'
) {
  const osc = ctx.createOscillator();
  const env = ctx.createGain();
  osc.type = type;
  osc.frequency.setValueAtTime(freq * ratio, startTime);
  // Subtle bronze detune shimmer on upper partials
  if (ratio > 1.5) {
    osc.detune.setValueAtTime((Math.random() - 0.5) * 4.5, startTime);
  }

  env.gain.setValueAtTime(0.0001, startTime);
  env.gain.exponentialRampToValueAtTime(Math.max(0.0002, amp), startTime + 0.014);
  env.gain.exponentialRampToValueAtTime(0.0001, startTime + durationSec);

  osc.connect(env);
  env.connect(master);
  osc.start(startTime);
  osc.stop(startTime + durationSec + 0.08);
}

export function synthesizeChimeNote(ctx: AudioContext, master: GainNode, freq: number, durationSec: number, gain: number) {
  const now = ctx.currentTime + 0.02;
  // Classic cast-bell overtone profile (hum, prime, minor third, fifth, nominal)
  playBellHarmonic(ctx, master, freq, 0.5, now, durationSec * 1.15, gain * 0.25, 'sine');
  playBellHarmonic(ctx, master, freq, 1.0, now, durationSec, gain * 0.55, 'sine');
  playBellHarmonic(ctx, master, freq, 1.2, now, durationSec * 0.8, gain * 0.28, 'sine');
  playBellHarmonic(ctx, master, freq, 1.5, now, durationSec * 0.65, gain * 0.22, 'triangle');
  playBellHarmonic(ctx, master, freq, 2.0, now, durationSec * 0.55, gain * 0.26, 'sine');
  playBellHarmonic(ctx, master, freq, 2.75, now, durationSec * 0.35, gain * 0.1, 'sine');
}

export function synthesizeBigBenStrike(ctx: AudioContext, master: GainNode, freq: number, durationSec: number, gain: number) {
  const now = ctx.currentTime + 0.02;

  // Deep tower warmth sub-hum
  const sub = ctx.createOscillator();
  const subEnv = ctx.createGain();
  sub.type = 'sine';
  sub.frequency.setValueAtTime(freq, now);
  sub.frequency.exponentialRampToValueAtTime(freq * 0.992, now + durationSec);
  subEnv.gain.setValueAtTime(0.0001, now);
  subEnv.gain.exponentialRampToValueAtTime(gain * 0.55, now + 0.03);
  subEnv.gain.exponentialRampToValueAtTime(0.0001, now + durationSec * 1.25);
  sub.connect(subEnv);
  subEnv.connect(master);
  sub.start(now);
  sub.stop(now + durationSec * 1.3);

  // Bronze cast-bell partials audible cleanly even on mobile speakers
  playBellHarmonic(ctx, master, freq, 2.0, now, durationSec * 0.98, gain * 0.52, 'sine'); // E3
  playBellHarmonic(ctx, master, freq, 2.4, now, durationSec * 0.78, gain * 0.3, 'sine'); // G3
  playBellHarmonic(ctx, master, freq, 3.0, now, durationSec * 0.68, gain * 0.26, 'triangle'); // B3
  playBellHarmonic(ctx, master, freq, 4.0, now, durationSec * 0.55, gain * 0.22, 'sine'); // E4
  playBellHarmonic(ctx, master, freq, 5.2, now, durationSec * 0.36, gain * 0.11, 'sine'); // Metallic shimmer
  playBellHarmonic(ctx, master, freq, 6.8, now, durationSec * 0.2, gain * 0.06, 'triangle'); // Strike transient

  // Subtle hammer strike thump (short filtered noise burst)
  try {
    const bufferSize = Math.floor(ctx.sampleRate * 0.07);
    const noiseBuffer = ctx.createBuffer(1, bufferSize, ctx.sampleRate);
    const data = noiseBuffer.getChannelData(0);
    for (let i = 0; i < bufferSize; i++) {
      data[i] = (Math.random() * 2 - 1) * Math.exp(-i / (bufferSize * 0.22));
    }
    const noise = ctx.createBufferSource();
    noise.buffer = noiseBuffer;
    const filter = ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.setValueAtTime(420, now);
    filter.Q.setValueAtTime(1.4, now);
    const nGain = ctx.createGain();
    nGain.gain.setValueAtTime(gain * 0.35, now);
    nGain.gain.exponentialRampToValueAtTime(0.0001, now + 0.09);
    noise.connect(filter);
    filter.connect(nGain);
    nGain.connect(master);
    noise.start(now);
  } catch {
    // ignore noise creation failure on restricted contexts
  }
}

export function createBigBenAudioEngine() {
  let ctx: AudioContext | null = null;
  let master: GainNode | null = null;
  let muted = false;

  const ensureContext = (): AudioContext | null => {
    if (typeof window === 'undefined') return null;
    if (!ctx) {
      const AudioCtx =
        window.AudioContext || (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
      if (!AudioCtx) return null;
      try {
        ctx = new AudioCtx();
        master = ctx.createGain();
        // Gentle low-pass to prevent harsh highs on mobile speakers
        const lp = ctx.createBiquadFilter();
        lp.type = 'lowpass';
        lp.frequency.setValueAtTime(3200, ctx.currentTime);
        master.gain.setValueAtTime(muted ? 0 : 0.72, ctx.currentTime);
        master.connect(lp);
        lp.connect(ctx.destination);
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
      if (master && ctx) {
        master.gain.setTargetAtTime(muted ? 0 : 0.72, ctx.currentTime, 0.04);
      }
    },
    isRunning(): boolean {
      return Boolean(ctx && ctx.state === 'running');
    },
    playEvent(ev: BigBenEvent) {
      if (muted) return;
      const c = ensureContext();
      if (!c || !master || c.state !== 'running') return;
      if (ev.kind === 'chime') {
        synthesizeChimeNote(c, master, ev.freq, ev.durationSec, ev.gain);
      } else {
        synthesizeBigBenStrike(c, master, ev.freq, ev.durationSec, ev.gain);
      }
    },
    dispose() {
      if (ctx) {
        ctx.close().catch(() => {});
        ctx = null;
        master = null;
      }
    },
  };
}
