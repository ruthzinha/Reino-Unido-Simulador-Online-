// Real-recording Web Audio API engine for Big Ben (1993 midnight recording)
// and binaural/street New Year's Eve fireworks — zero synthetic bells or explosions.

export const BIG_BEN_AUDIO_URLS = {
  full: '/audio/bigben_full.mp3',
  quarters: '/audio/bigben_quarters.mp3',
  bong: '/audio/bigben_bong.mp3',
  fireworksBed: '/audio/fireworks_bed.mp3',
  burst1: '/audio/firework_burst_1.mp3',
  burst2: '/audio/firework_burst_2.mp3',
  burst3: '/audio/firework_burst_3.mp3',
} as const;

// Exact synchronization timestamps inside /audio/bigben_full.mp3 (in seconds)
export const BIG_BEN_QUARTERS_TIMESTAMPS = [
  0.35, 1.0, 1.65, 2.4, 3.65, 4.5, 5.2, 6.0, 7.2, 7.85, 8.5, 9.25, 10.5, 11.25, 12.0, 12.8,
];

export const BIG_BEN_MIDNIGHT_OFFSET_SEC = 19.15;

export const BIG_BEN_STRIKES_TIMESTAMPS = [
  19.5, 24.1, 28.5, 32.95, 37.1, 41.3, 45.45, 49.6, 53.85, 58.05, 62.3, 66.6,
];

export type BigBenEventKind = 'chime' | 'strike';

// Subtle stone-belfry/Thames reverb impulse response (light wet mix so original recording stays crisp)
function createSubtleReverbImpulse(ctx: AudioContext): AudioBuffer {
  const duration = 1.9;
  const length = Math.floor(ctx.sampleRate * duration);
  const buffer = ctx.createBuffer(2, length, ctx.sampleRate);
  for (let ch = 0; ch < 2; ch++) {
    const data = buffer.getChannelData(ch);
    let lp = 0;
    for (let i = 0; i < length; i++) {
      const t = i / ctx.sampleRate;
      const env = Math.pow(1 - t / duration, 2.9) * (t < 0.015 ? t / 0.015 : 1);
      const w = Math.random() * 2 - 1;
      lp = lp * 0.68 + w * 0.32;
      data[i] = lp * env * 0.35;
    }
  }
  return buffer;
}

function detectIOS(): boolean {
  if (typeof navigator === 'undefined') return false;
  return (
    /iPad|iPhone|iPod/.test(navigator.userAgent) ||
    (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1)
  );
}

function ensurePlaybackAudioSession() {
  try {
    const nav = navigator as unknown as { audioSession?: { type: string } };
    if (nav?.audioSession && nav.audioSession.type !== 'playback') {
      nav.audioSession.type = 'playback';
    }
  } catch {
    // ignore on browsers without navigator.audioSession
  }
}

export function createBigBenAudioEngine() {
  const isIOS = detectIOS();
  let ctx: AudioContext | null = null;
  let compressor: DynamicsCompressorNode | null = null;
  let reverbNode: ConvolverNode | null = null;
  let bigBenDry: GainNode | null = null;
  let bigBenWet: GainNode | null = null;
  let fireworksBedGain: GainNode | null = null;
  let fireworksBurstGain: GainNode | null = null;

  const rawBuffers: Partial<Record<keyof typeof BIG_BEN_AUDIO_URLS, ArrayBuffer>> = {};
  const buffers: Partial<Record<keyof typeof BIG_BEN_AUDIO_URLS, AudioBuffer>> = {};
  let prefetchPromise: Promise<void> | null = null;
  let decodePromise: Promise<void> | null = null;
  let muted = false;
  let disposed = false;

  let bigBenSource: AudioBufferSourceNode | null = null;
  let fireworksBedSource: AudioBufferSourceNode | null = null;
  let bigBenStartedAtCtxTime: number | null = null;
  let bigBenStartOffsetSec = 0;
  let isBigBenPlaying = false;
  let isBedPlaying = false;

  // Native HTMLAudioElements (critical for iOS silent-switch bypass & instant synchronous gesture start)
  let bigBenHtmlEl: HTMLAudioElement | null = null;
  let fireworksBedHtmlEl: HTMLAudioElement | null = null;
  let isBigBenHtmlPlaying = false;
  let isBedHtmlPlaying = false;
  let htmlBedPrimed = false;
  let htmlPlayInFlight: Promise<boolean> | null = null;

  const ensureHtmlElements = () => {
    if (typeof window === 'undefined' || typeof Audio === 'undefined' || disposed) return;
    if (!bigBenHtmlEl) {
      const el = new Audio(BIG_BEN_AUDIO_URLS.full);
      el.preload = 'auto';
      el.loop = false;
      el.setAttribute('playsinline', '');
      el.setAttribute('webkit-playsinline', '');
      el.muted = muted;
      el.addEventListener('ended', () => {
        if (bigBenHtmlEl === el) {
          isBigBenHtmlPlaying = false;
        }
      });
      el.addEventListener('pause', () => {
        if (bigBenHtmlEl === el && el.ended) {
          isBigBenHtmlPlaying = false;
        }
      });
      try {
        el.load();
      } catch {
        // ignore preload error
      }
      bigBenHtmlEl = el;
    }
    if (!fireworksBedHtmlEl) {
      const bed = new Audio(BIG_BEN_AUDIO_URLS.fireworksBed);
      bed.preload = 'auto';
      bed.loop = true;
      bed.setAttribute('playsinline', '');
      bed.setAttribute('webkit-playsinline', '');
      bed.muted = muted;
      try {
        bed.load();
      } catch {
        // ignore preload error
      }
      fireworksBedHtmlEl = bed;
    }
  };

  const ensureContext = (): AudioContext | null => {
    if (typeof window === 'undefined' || disposed) return null;
    if (!ctx) {
      const AudioCtx =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
      if (!AudioCtx) return null;
      try {
        ctx = new AudioCtx();

        compressor = ctx.createDynamicsCompressor();
        compressor.threshold.setValueAtTime(-3, ctx.currentTime);
        compressor.knee.setValueAtTime(12, ctx.currentTime);
        compressor.ratio.setValueAtTime(4.0, ctx.currentTime);
        compressor.attack.setValueAtTime(0.004, ctx.currentTime);
        compressor.release.setValueAtTime(0.2, ctx.currentTime);
        compressor.connect(ctx.destination);

        reverbNode = ctx.createConvolver();
        reverbNode.buffer = createSubtleReverbImpulse(ctx);
        const revLp = ctx.createBiquadFilter();
        revLp.type = 'lowpass';
        revLp.frequency.setValueAtTime(2400, ctx.currentTime);
        reverbNode.connect(revLp);
        revLp.connect(compressor);

        // Big Ben Bus — foreground hero (clear & resonant)
        bigBenDry = ctx.createGain();
        bigBenDry.gain.setValueAtTime(muted ? 0 : 1.45, ctx.currentTime);
        bigBenDry.connect(compressor);

        bigBenWet = ctx.createGain();
        bigBenWet.gain.setValueAtTime(muted ? 0 : 0.24, ctx.currentTime);
        bigBenWet.connect(reverbNode);

        // Fireworks Bed Bus — warm New Year's crowd & fireworks ambience underneath Big Ben
        fireworksBedGain = ctx.createGain();
        fireworksBedGain.gain.setValueAtTime(muted ? 0 : 0.48, ctx.currentTime);
        fireworksBedGain.connect(compressor);

        // Fireworks Bursts Bus — boosted to compensate for quiet -14dB..-41dB burst MP3 recordings
        fireworksBurstGain = ctx.createGain();
        fireworksBurstGain.gain.setValueAtTime(muted ? 0 : 1.35, ctx.currentTime);
        fireworksBurstGain.connect(compressor);
      } catch {
        return null;
      }
    }
    return ctx;
  };

  const kickSilentWebAudioBuffer = (c: AudioContext) => {
    try {
      const silentBuf = c.createBuffer(1, 1, 22050);
      const src = c.createBufferSource();
      src.buffer = silentBuf;
      src.connect(c.destination);
      src.start(0);
    } catch {
      // ignore
    }
  };

  const fetchRawBuffer = async (key: keyof typeof BIG_BEN_AUDIO_URLS) => {
    if (rawBuffers[key] || buffers[key] || disposed) return;
    try {
      const res = await fetch(BIG_BEN_AUDIO_URLS[key]);
      if (!res.ok) return;
      const ab = await res.arrayBuffer();
      if (!disposed) {
        rawBuffers[key] = ab;
      }
    } catch {
      // silently ignore fetch failures
    }
  };

  const prefetchAll = (): Promise<void> => {
    if (!prefetchPromise) {
      prefetchPromise = Promise.all([
        fetchRawBuffer('full'),
        fetchRawBuffer('bong'),
        fetchRawBuffer('fireworksBed'),
        fetchRawBuffer('burst1'),
        fetchRawBuffer('burst2'),
        fetchRawBuffer('burst3'),
      ]).then(() => undefined);
    }
    return prefetchPromise;
  };

  const decodeUrl = async (c: AudioContext, key: keyof typeof BIG_BEN_AUDIO_URLS) => {
    if (buffers[key] || disposed) return;
    try {
      if (!rawBuffers[key]) {
        await fetchRawBuffer(key);
      }
      const ab = rawBuffers[key];
      if (!ab || disposed) return;
      // Slice a copy so rawBuffers remains reusable if decode retries
      const copy = ab.slice(0);
      const decoded = await new Promise<AudioBuffer>((resolve, reject) => {
        const p = c.decodeAudioData(copy, resolve, reject);
        if (p && typeof (p as Promise<AudioBuffer>).then === 'function') {
          (p as Promise<AudioBuffer>).catch(reject);
        }
      });
      buffers[key] = decoded;
    } catch {
      // silently ignore individual decode failures
    }
  };

  const preloadAll = async (): Promise<void> => {
    ensureHtmlElements();
    await prefetchAll();
    const c = ensureContext();
    if (!c) return;
    if (!decodePromise) {
      decodePromise = Promise.all([
        decodeUrl(c, 'full'),
        decodeUrl(c, 'bong'),
        decodeUrl(c, 'fireworksBed'),
        decodeUrl(c, 'burst1'),
        decodeUrl(c, 'burst2'),
        decodeUrl(c, 'burst3'),
      ]).then(() => undefined);
    }
    await decodePromise;
    // Retry any buffer that might have finished fetching later
    if (!buffers.full || !buffers.fireworksBed) {
      decodePromise = null;
    }
  };

  const stopBigBenSource = () => {
    if (bigBenSource) {
      try {
        bigBenSource.onended = null;
        bigBenSource.stop();
        bigBenSource.disconnect();
      } catch {
        // already stopped
      }
      bigBenSource = null;
    }
    isBigBenPlaying = false;
    bigBenStartedAtCtxTime = null;
  };

  const stopBigBenHtml = () => {
    if (bigBenHtmlEl) {
      try {
        bigBenHtmlEl.pause();
      } catch {
        // ignore
      }
    }
    isBigBenHtmlPlaying = false;
  };

  const stopFireworksBed = () => {
    if (fireworksBedSource) {
      try {
        fireworksBedSource.stop();
        fireworksBedSource.disconnect();
      } catch {
        // already stopped
      }
      fireworksBedSource = null;
    }
    if (fireworksBedHtmlEl) {
      try {
        fireworksBedHtmlEl.pause();
      } catch {
        // ignore
      }
    }
    isBedPlaying = false;
    isBedHtmlPlaying = false;
  };

  const seekHtmlAudioSafely = (el: HTMLAudioElement, offsetSec: number) => {
    if (offsetSec <= 0.1) return;
    const applySeek = () => {
      try {
        const dur = Number.isFinite(el.duration) && el.duration > 0 ? el.duration : 75;
        el.currentTime = Math.max(0, Math.min(offsetSec, Math.max(0, dur - 0.25)));
      } catch {
        // ignore seek error before metadata
      }
    };
    if (el.readyState >= 1) {
      applySeek();
    } else {
      el.addEventListener('loadedmetadata', applySeek, { once: true });
    }
  };

  const startBigBenHtmlFromGesture = (offsetSec = 0): Promise<boolean> => {
    ensureHtmlElements();
    const el = bigBenHtmlEl;
    if (!el || disposed) return Promise.resolve(false);
    if (isBigBenHtmlPlaying && !el.paused && !el.ended) {
      return Promise.resolve(true);
    }
    if (htmlPlayInFlight) {
      return htmlPlayInFlight;
    }
    el.muted = muted;
    seekHtmlAudioSafely(el, offsetSec);
    try {
      const p = el.play();
      if (p && typeof p.then === 'function') {
        htmlPlayInFlight = p
          .then(() => {
            if (!disposed) {
              isBigBenHtmlPlaying = true;
              return true;
            }
            return false;
          })
          .catch(() => {
            isBigBenHtmlPlaying = false;
            return false;
          })
          .finally(() => {
            htmlPlayInFlight = null;
          });
        return htmlPlayInFlight;
      }
      isBigBenHtmlPlaying = !el.paused;
      return Promise.resolve(isBigBenHtmlPlaying);
    } catch {
      isBigBenHtmlPlaying = false;
      return Promise.resolve(false);
    }
  };

  const primeFireworksBedHtmlFromGesture = () => {
    ensureHtmlElements();
    const bed = fireworksBedHtmlEl;
    if (!bed || htmlBedPrimed || disposed) return;
    const prevMuted = bed.muted;
    bed.muted = true;
    try {
      const p = bed.play();
      if (p && typeof p.then === 'function') {
        p.then(() => {
          htmlBedPrimed = true;
          if (!isBedHtmlPlaying) {
            try {
              bed.pause();
              bed.currentTime = 0;
            } catch {
              // ignore
            }
            bed.muted = prevMuted;
          }
        }).catch(() => {
          bed.muted = prevMuted;
        });
      }
    } catch {
      bed.muted = prevMuted;
    }
  };

  const startBigBenInternal = (offsetSec = 0) => {
    const c = ensureContext();
    const buf = buffers.full;
    if (!c || !buf || !bigBenDry || !bigBenWet || c.state !== 'running' || disposed) return false;

    stopBigBenSource();
    const clampedOffset = Math.max(0, Math.min(offsetSec, Math.max(0, buf.duration - 0.1)));
    const src = c.createBufferSource();
    src.buffer = buf;
    src.loop = false;
    src.connect(bigBenDry);
    src.connect(bigBenWet);
    src.onended = () => {
      if (bigBenSource === src) {
        isBigBenPlaying = false;
        bigBenStartedAtCtxTime = null;
      }
    };
    bigBenSource = src;
    bigBenStartOffsetSec = clampedOffset;
    bigBenStartedAtCtxTime = c.currentTime;
    isBigBenPlaying = true;
    src.start(0, clampedOffset);
    return true;
  };

  return {
    preload() {
      ensureHtmlElements();
      return prefetchAll();
    },

    async unlock(startOffsetSec = 0, fromGesture = true): Promise<boolean> {
      if (disposed) return false;

      if (fromGesture) {
        ensurePlaybackAudioSession();
      }

      // On mount autoplay check (not a user gesture), never instantiate or hang on iOS
      if (!fromGesture && isIOS) {
        ensureHtmlElements();
        void prefetchAll();
        return false;
      }

      const c = ensureContext();
      let resumePromise: Promise<void> | null = null;

      // CRITICAL FOR iOS: call resume(), kick silent WebAudio buffer, AND start HTMLAudio SYNCHRONOUSLY before any await!
      if (c && c.state !== 'running') {
        try {
          resumePromise = c.resume();
        } catch {
          resumePromise = null;
        }
      }
      if (c && fromGesture) {
        kickSilentWebAudioBuffer(c);
      }

      let htmlPlayPromise: Promise<boolean> | null = null;
      if (fromGesture && isIOS) {
        // On iOS, play bigben_full via HTMLAudioElement so hardware mute switch never silences it
        // and playback begins immediately without waiting for full MP3 fetch+decode.
        if (startOffsetSec < 70) {
          htmlPlayPromise = startBigBenHtmlFromGesture(startOffsetSec);
        }
        primeFireworksBedHtmlFromGesture();
      }

      if (resumePromise) {
        const timeoutMs = fromGesture ? 1200 : 220;
        await Promise.race([
          resumePromise.catch(() => undefined),
          new Promise<void>((resolve) => setTimeout(resolve, timeoutMs)),
        ]);
      }

      const htmlStarted = htmlPlayPromise ? await htmlPlayPromise : isBigBenHtmlPlaying;

      // Decode buffers in background / wait for WebAudio bursts & bed
      await preloadAll();

      const ctxRunning = Boolean(c && c.state === 'running');

      // On non-iOS (or if HTMLAudio didn't start on desktop/Android), use rich WebAudio Big Ben
      if (!htmlStarted && !isBigBenHtmlPlaying && !isBigBenPlaying && !disposed) {
        if (ctxRunning && startBigBenInternal(startOffsetSec)) {
          return true;
        }
        // Fallback to HTMLAudio if WebAudio decode/start failed
        if (fromGesture && startOffsetSec < 70) {
          const fallbackStarted = await startBigBenHtmlFromGesture(startOffsetSec);
          if (fallbackStarted) return true;
        }
      }

      return htmlStarted || isBigBenHtmlPlaying || isBigBenPlaying || (fromGesture && ctxRunning && startOffsetSec >= 70);
    },

    /** Start or restart bigben_full.mp3 from a specific offset (e.g. 0s or 19.15s for direct midnight). */
    async startBigBen(offsetSec = 0): Promise<boolean> {
      ensurePlaybackAudioSession();
      if (isIOS) {
        return startBigBenHtmlFromGesture(offsetSec);
      }
      const c = ensureContext();
      if (!c) return false;
      if (c.state !== 'running') {
        try {
          await c.resume();
        } catch {
          return false;
        }
      }
      await preloadAll();
      return startBigBenInternal(offsetSec);
    },

    /** Starts looping public/audio/fireworks_bed.mp3 smoothly (triggered at the 1st midnight strike: 19.5s). */
    startFireworksBed() {
      if (isBedPlaying || isBedHtmlPlaying || disposed) return;
      const c = ensureContext();
      const buf = buffers.fireworksBed;

      if (c && c.state !== 'running') {
        c.resume().catch(() => {});
      }

      if (c && buf && fireworksBedGain && c.state === 'running') {
        try {
          const src = c.createBufferSource();
          src.buffer = buf;
          src.loop = true;
          src.connect(fireworksBedGain);
          fireworksBedSource = src;
          isBedPlaying = true;
          src.start(0);
          return;
        } catch {
          isBedPlaying = false;
        }
      }

      // Fallback to primed HTMLAudio bed if Web Audio buffer/context isn't running (e.g. strict iOS)
      if (fireworksBedHtmlEl && htmlBedPrimed) {
        try {
          fireworksBedHtmlEl.muted = muted;
          fireworksBedHtmlEl.loop = true;
          fireworksBedHtmlEl
            .play()
            .then(() => {
              if (!disposed) isBedHtmlPlaying = true;
            })
            .catch(() => {});
        } catch {
          // ignore
        }
      }
    },

    /** Plays one of firework_burst_1/2/3.mp3 with pitch variation (0.91–1.07) and stereo pan matched to canvas X. */
    playFireworkBurst(normalizedX = 0.5, grand = false) {
      if (muted || disposed) return;
      const c = ensureContext();
      if (!c || !fireworksBurstGain) return;
      if (c.state !== 'running') {
        c.resume().catch(() => {});
        return;
      }
      const available = [buffers.burst1, buffers.burst2, buffers.burst3].filter(
        (b): b is AudioBuffer => Boolean(b)
      );
      if (available.length === 0) return;

      const chosen = available[Math.floor(Math.random() * available.length)];
      try {
        const src = c.createBufferSource();
        src.buffer = chosen;
        // Requested pitch variation between 0.91 and 1.07
        src.playbackRate.setValueAtTime(0.91 + Math.random() * 0.16, c.currentTime);

        const gainNode = c.createGain();
        gainNode.gain.setValueAtTime(grand ? 1.45 : 1.05, c.currentTime);

        src.connect(gainNode);

        if (typeof c.createStereoPanner === 'function') {
          const panner = c.createStereoPanner();
          const pan = Math.max(-0.85, Math.min(0.85, (normalizedX - 0.5) * 1.7));
          panner.pan.setValueAtTime(pan, c.currentTime);
          gainNode.connect(panner);
          panner.connect(fireworksBurstGain);
        } else {
          gainNode.connect(fireworksBurstGain);
        }

        if (reverbNode) {
          const wetSend = c.createGain();
          wetSend.gain.setValueAtTime(0.22, c.currentTime);
          gainNode.connect(wetSend);
          wetSend.connect(reverbNode);
        }

        src.start(0);
      } catch {
        // ignore transient node error
      }
    },

    /** Plays the isolated single Big Ben strike recording (/audio/bigben_bong.mp3) if full buffer isn't ready yet. */
    playSingleBong() {
      if (muted || disposed) return;
      const c = ensureContext();
      const buf = buffers.bong;
      if (c && buf && bigBenDry && bigBenWet && c.state === 'running') {
        try {
          const src = c.createBufferSource();
          src.buffer = buf;
          src.connect(bigBenDry);
          src.connect(bigBenWet);
          src.start(0);
          return;
        } catch {
          // fallback below
        }
      }
      try {
        const el = new Audio(BIG_BEN_AUDIO_URLS.bong);
        el.setAttribute('playsinline', '');
        el.muted = muted;
        el.play().catch(() => {});
      } catch {
        // ignore
      }
    },

    /** Returns exact playback offset inside bigben_full.mp3 in seconds, or null if not playing. */
    getPlaybackTimeSec(): number | null {
      if (isBigBenHtmlPlaying && bigBenHtmlEl) {
        if (bigBenHtmlEl.ended) return null;
        return Math.max(0, bigBenHtmlEl.currentTime || 0);
      }
      if (!ctx || !isBigBenPlaying || bigBenStartedAtCtxTime === null) return null;
      return Math.max(0, bigBenStartOffsetSec + (ctx.currentTime - bigBenStartedAtCtxTime));
    },

    setMuted(nextMuted: boolean) {
      muted = nextMuted;
      if (bigBenHtmlEl) {
        bigBenHtmlEl.muted = nextMuted;
      }
      if (fireworksBedHtmlEl) {
        fireworksBedHtmlEl.muted = nextMuted;
      }
      if (!ctx) return;
      const t = ctx.currentTime;
      bigBenDry?.gain.setTargetAtTime(muted ? 0 : 1.45, t, 0.04);
      bigBenWet?.gain.setTargetAtTime(muted ? 0 : 0.24, t, 0.04);
      fireworksBedGain?.gain.setTargetAtTime(muted ? 0 : 0.48, t, 0.05);
      fireworksBurstGain?.gain.setTargetAtTime(muted ? 0 : 1.35, t, 0.04);
    },

    isRunning(): boolean {
      return Boolean(
        isBigBenHtmlPlaying ||
          isBigBenPlaying ||
          isBedPlaying ||
          isBedHtmlPlaying ||
          (ctx && ctx.state === 'running')
      );
    },

    hasActivePlayback(): boolean {
      return Boolean(
        (isBigBenHtmlPlaying && bigBenHtmlEl && !bigBenHtmlEl.paused && !bigBenHtmlEl.ended) ||
          isBigBenPlaying ||
          isBedPlaying ||
          isBedHtmlPlaying
      );
    },

    dispose() {
      disposed = true;
      stopBigBenSource();
      stopBigBenHtml();
      stopFireworksBed();
      bigBenHtmlEl = null;
      fireworksBedHtmlEl = null;
      if (ctx) {
        ctx.close().catch(() => {});
        ctx = null;
      }
      compressor = null;
      reverbNode = null;
      bigBenDry = null;
      bigBenWet = null;
      fireworksBedGain = null;
      fireworksBurstGain = null;
    },
  };
}
