import React, { useCallback, useEffect, useRef, useState } from 'react';
import { Info, Volume2, VolumeX } from 'lucide-react';
import { UK_TRIVIA } from '../data/ukData';
import {
  buildWestminsterSchedule,
  createBigBenAudioEngine,
  type BigBenEventKind,
} from '../utils/bigBenAudio';

interface ChristmasLoadingScreenProps {
  stepIndex: number; // 0..4
  ready: boolean;
  christmasMode?: boolean;
}

interface SoundRing {
  id: number;
  strong: boolean;
}

interface Rocket {
  x: number;
  y: number;
  vx: number;
  vy: number;
  targetY: number;
  color: string;
  trail: { x: number; y: number }[];
}

interface Particle {
  x: number;
  y: number;
  vx: number;
  vy: number;
  alpha: number;
  decay: number;
  size: number;
  color: string;
  twinkle: number;
  gravity: number;
  drag: number;
}

interface WaterReflection {
  x: number;
  color: string;
  width: number;
  alpha: number;
  decay: number;
}

const STEPS = [
  { key: 'servidor', label: 'Servidor' },
  { key: 'coroa', label: 'Coroa' },
  { key: 'parlamento', label: 'Parlamento' },
  { key: 'cidadaos', label: 'Cidadãos' },
  { key: 'pronto', label: 'Pronto' },
];

// Exact user-attached starry London night skyline (864x1152, 3:4 portrait)
const LONDON_SKYLINE_SRC = '/assets/aistudio/image_57f72b53_6c79dedf.jpg';

// Exact coordinates of Big Ben's illuminated clock dials on the 3:4 attached image
const BIG_BEN_FRONT_DIAL = { leftPct: 17.55, topPct: 34.7 };
const BIG_BEN_SIDE_DIAL = { leftPct: 21.05, topPct: 34.7 };

const PRIMARY_FACT =
  'Cada Poder do Reino Unido publica seus atos, convocações e atas oficiais na Gazeta Oficial do Reino Unido.';

const FIREWORK_PALETTE = [
  '#D4AF37', // Royal Gold
  '#FFE58F', // Champagne Gold
  '#FFF6D6', // Starlight Gold
  '#E2E8F0', // Silver
  '#FFFFFF', // Bright White Silver
  '#60A5FA', // British Royal Sky Blue
  '#3B82F6', // Royal Blue
  '#93C5FD', // Ice Blue
];

export function ChristmasLoadingScreen({ stepIndex, ready }: ChristmasLoadingScreenProps) {
  const [progress, setProgress] = useState(4);
  const [triviaIndex, setTriviaIndex] = useState(-1); // -1 shows the requested primary fact first
  const [soundEnabled, setSoundEnabled] = useState(false);
  const [soundMuted, setSoundMuted] = useState(false);
  const [dialPulseTick, setDialPulseTick] = useState<{ id: number; strong: boolean } | null>(null);
  const [rings, setRings] = useState<SoundRing[]>([]);

  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const audioRef = useRef<ReturnType<typeof createBigBenAudioEngine> | null>(null);
  const timersRef = useRef<number[]>([]);
  const ringSeqRef = useRef(0);
  const barrageFnRef = useRef<(count?: number) => void>(() => {});
  const sequenceStartedRef = useRef(false);

  const statusMessages = [
    'Acendendo as luzes de Westminster…',
    'Conectando aos registros da Família Real…',
    'Preparando o Parlamento e as Regiões do Reino…',
    'Sincronizando Cidadãos, Corte Suprema e Gazeta…',
    'Reino Unido pronto para começar!',
  ];

  useEffect(() => {
    const target = ready ? 100 : Math.min(96, 18 + stepIndex * 20);
    const timer = window.setInterval(() => {
      setProgress((prev) => {
        if (prev >= target) return prev;
        return Math.min(target, prev + 2);
      });
    }, 95);
    return () => window.clearInterval(timer);
  }, [stepIndex, ready]);

  useEffect(() => {
    const id = window.setInterval(() => {
      setTriviaIndex((prev) => (prev + 1) % UK_TRIVIA.length);
    }, 6500);
    return () => window.clearInterval(id);
  }, []);

  const triggerVisualPulse = useCallback((kind: BigBenEventKind) => {
    const strong = kind === 'strike';
    const nextId = ++ringSeqRef.current;
    setDialPulseTick({ id: nextId, strong });
    setRings((prev) => [...prev.slice(-6), { id: nextId, strong }]);

    const rmTimer = window.setTimeout(() => {
      setRings((prev) => prev.filter((r) => r.id !== nextId));
    }, strong ? 2200 : 1400);
    timersRef.current.push(rmTimer);

    if (strong) {
      barrageFnRef.current(3);
    } else if (nextId % 4 === 0) {
      barrageFnRef.current(1);
    }
  }, []);

  const startChimeSequence = useCallback(() => {
    if (sequenceStartedRef.current) return;
    sequenceStartedRef.current = true;
    const schedule = buildWestminsterSchedule(12);

    const runCycle = () => {
      schedule.forEach((ev) => {
        const t = window.setTimeout(() => {
          triggerVisualPulse(ev.kind);
          audioRef.current?.playEvent(ev);
        }, ev.delayMs);
        timersRef.current.push(t);
      });
    };

    runCycle();
    const totalMs = (schedule[schedule.length - 1]?.delayMs || 30000) + 4500;
    const loopTimer = window.setInterval(runCycle, totalMs);
    timersRef.current.push(loopTimer as unknown as number);
  }, [triggerVisualPulse]);

  // Web Audio API Westminster Quarters & Big Ben chimes + auto-unlock on Safari iOS, Chrome, Brave
  useEffect(() => {
    const engine = createBigBenAudioEngine();
    audioRef.current = engine;
    startChimeSequence();

    engine.unlock().then((ok) => {
      if (ok) {
        setSoundEnabled(true);
        setSoundMuted(false);
      }
    });

    const handleFirstGesture = () => {
      engine.unlock().then((ok) => {
        if (ok) setSoundEnabled(true);
      });
    };

    window.addEventListener('pointerdown', handleFirstGesture, { once: true, passive: true });
    window.addEventListener('touchstart', handleFirstGesture, { once: true, passive: true });

    return () => {
      window.removeEventListener('pointerdown', handleFirstGesture);
      window.removeEventListener('touchstart', handleFirstGesture);
      timersRef.current.forEach((id) => {
        window.clearTimeout(id);
        window.clearInterval(id);
      });
      timersRef.current = [];
      engine.dispose();
      audioRef.current = null;
    };
  }, [startChimeSequence]);

  const handleToggleSound = async (e: React.MouseEvent) => {
    e.stopPropagation();
    const engine = audioRef.current;
    if (!engine) return;
    if (!soundEnabled || !engine.isRunning()) {
      const ok = await engine.unlock();
      engine.setMuted(false);
      setSoundEnabled(ok);
      setSoundMuted(false);
      triggerVisualPulse('strike');
      engine.playEvent({
        kind: 'strike',
        index: 0,
        freq: 82.41,
        delayMs: 0,
        durationSec: 3.8,
        gain: 0.42,
      });
      return;
    }
    const nextMuted = !soundMuted;
    setSoundMuted(nextMuted);
    engine.setMuted(nextMuted);
  };

  // Live HTML5 Canvas Fireworks tailored for the 3:4 starry sky above Big Ben & London Eye
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const prefersReduced =
      typeof window !== 'undefined' &&
      window.matchMedia &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    if (prefersReduced) return;

    let rafId = 0;
    let width = 0;
    let height = 0;
    const rockets: Rocket[] = [];
    const particles: Particle[] = [];
    const reflections: WaterReflection[] = [];

    const resize = () => {
      const rect = canvas.parentElement?.getBoundingClientRect();
      if (!rect) return;
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      width = rect.width;
      height = rect.height;
      canvas.width = Math.max(1, Math.floor(width * dpr));
      canvas.height = Math.max(1, Math.floor(height * dpr));
      canvas.style.width = `${width}px`;
      canvas.style.height = `${height}px`;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    };

    resize();
    window.addEventListener('resize', resize);

    const pickColor = () => FIREWORK_PALETTE[Math.floor(Math.random() * FIREWORK_PALETTE.length)];

    const spawnRocket = (preferredX?: number) => {
      const x =
        preferredX !== undefined
          ? preferredX
          : width * (0.24 + Math.random() * 0.56);
      const targetY = height * (0.08 + Math.random() * 0.16);
      rockets.push({
        x,
        y: height * 0.48,
        vx: (Math.random() - 0.5) * 0.85,
        vy: -(4.6 + Math.random() * 1.9),
        targetY,
        color: pickColor(),
        trail: [],
      });
    };

    const explode = (x: number, y: number, baseColor: string, grand = false) => {
      const count = grand ? 64 : 40;
      const secondaryColor =
        Math.random() > 0.45 ? '#FFF3C4' : Math.random() > 0.5 ? '#60A5FA' : '#FFFFFF';
      for (let i = 0; i < count; i++) {
        const angle = (Math.PI * 2 * i) / count + (Math.random() - 0.5) * 0.14;
        const speed = (grand ? 2.1 : 1.55) + Math.random() * (grand ? 2.9 : 2.1);
        const col = i % 3 === 0 ? secondaryColor : baseColor;
        particles.push({
          x,
          y,
          vx: Math.cos(angle) * speed,
          vy: Math.sin(angle) * speed,
          alpha: 1,
          decay: 0.009 + Math.random() * 0.009,
          size: (grand ? 2.1 : 1.6) + Math.random() * 1.3,
          color: col,
          twinkle: Math.random() * Math.PI * 2,
          gravity: 0.032 + Math.random() * 0.016,
          drag: 0.968,
        });
      }
      for (let j = 0; j < 8; j++) {
        particles.push({
          x,
          y,
          vx: (Math.random() - 0.5) * 1.4,
          vy: (Math.random() - 0.5) * 1.4,
          alpha: 1,
          decay: 0.025,
          size: 2.3 + Math.random() * 1.6,
          color: '#FFFBEB',
          twinkle: 0,
          gravity: 0.014,
          drag: 0.94,
        });
      }
      // Subtle reflection over the River Thames band (~52% to 66% of the 3:4 image)
      reflections.push({
        x,
        color: baseColor,
        width: grand ? 72 : 48,
        alpha: grand ? 0.24 : 0.16,
        decay: 0.0045,
      });
    };

    barrageFnRef.current = (count = 2) => {
      for (let i = 0; i < count; i++) {
        const slot =
          count === 1
            ? width * (0.28 + Math.random() * 0.44)
            : width * (0.28 + (i / Math.max(1, count - 1)) * 0.44 + (Math.random() - 0.5) * 0.07);
        window.setTimeout(() => spawnRocket(slot), i * 170);
      }
    };

    // Opening salvo across Westminster & London Eye sky
    spawnRocket(width * 0.36);
    window.setTimeout(() => spawnRocket(width * 0.64), 260);
    window.setTimeout(() => spawnRocket(width * 0.5), 540);

    let lastAutoLaunch = performance.now();

    const frame = (now: number) => {
      ctx.clearRect(0, 0, width, height);

      if (now - lastAutoLaunch > 1500 + Math.random() * 1100) {
        lastAutoLaunch = now;
        spawnRocket();
      }

      // Thames River shimmering reflections
      const riverTop = height * 0.52;
      const riverHeight = height * 0.14;
      for (let i = reflections.length - 1; i >= 0; i--) {
        const r = reflections[i];
        r.alpha -= r.decay;
        if (r.alpha <= 0) {
          reflections.splice(i, 1);
          continue;
        }
        const grad = ctx.createRadialGradient(
          r.x,
          riverTop + riverHeight * 0.45,
          2,
          r.x,
          riverTop + riverHeight * 0.48,
          r.width
        );
        grad.addColorStop(0, r.color);
        grad.addColorStop(1, 'transparent');
        ctx.save();
        ctx.globalAlpha = r.alpha * (0.72 + Math.sin(now * 0.012 + i) * 0.28);
        ctx.fillStyle = grad;
        ctx.fillRect(r.x - r.width, riverTop, r.width * 2, riverHeight);
        ctx.restore();
      }

      // Rockets with rising golden trail
      for (let i = rockets.length - 1; i >= 0; i--) {
        const rk = rockets[i];
        rk.trail.push({ x: rk.x, y: rk.y });
        if (rk.trail.length > 9) rk.trail.shift();

        rk.x += rk.vx;
        rk.y += rk.vy;
        rk.vy += 0.045;

        if (rk.trail.length > 1) {
          ctx.save();
          ctx.beginPath();
          ctx.moveTo(rk.trail[0].x, rk.trail[0].y);
          for (let t = 1; t < rk.trail.length; t++) {
            ctx.lineTo(rk.trail[t].x, rk.trail[t].y);
          }
          ctx.strokeStyle = 'rgba(255, 226, 138, 0.75)';
          ctx.lineWidth = 1.8;
          ctx.stroke();
          ctx.restore();
        }

        ctx.save();
        ctx.beginPath();
        ctx.arc(rk.x, rk.y, 2, 0, Math.PI * 2);
        ctx.fillStyle = '#FFF8DC';
        ctx.shadowColor = '#D4AF37';
        ctx.shadowBlur = 9;
        ctx.fill();
        ctx.restore();

        if (rk.y <= rk.targetY || rk.vy >= -0.3) {
          explode(rk.x, rk.y, rk.color, Math.random() > 0.55);
          rockets.splice(i, 1);
        }
      }

      // Burst particles falling under gentle gravity
      for (let i = particles.length - 1; i >= 0; i--) {
        const p = particles[i];
        p.vx *= p.drag;
        p.vy *= p.drag;
        p.vy += p.gravity;
        p.x += p.vx;
        p.y += p.vy;
        p.alpha -= p.decay;
        if (p.alpha <= 0) {
          particles.splice(i, 1);
          continue;
        }
        const flicker = 0.72 + Math.sin(now * 0.02 + p.twinkle) * 0.28;
        ctx.save();
        ctx.globalAlpha = Math.max(0, p.alpha * flicker);
        ctx.beginPath();
        ctx.arc(p.x, p.y, p.size, 0, Math.PI * 2);
        ctx.fillStyle = p.color;
        ctx.shadowColor = p.color;
        ctx.shadowBlur = 7;
        ctx.fill();
        ctx.restore();
      }

      rafId = window.requestAnimationFrame(frame);
    };

    rafId = window.requestAnimationFrame(frame);

    return () => {
      window.cancelAnimationFrame(rafId);
      window.removeEventListener('resize', resize);
    };
  }, []);

  const currentTrivia = triviaIndex < 0 ? PRIMARY_FACT : UK_TRIVIA[triviaIndex];

  return (
    <div
      className="fixed inset-0 z-50 bg-[#0B132B] text-[#F4F7FC] overflow-y-auto overflow-x-hidden select-none"
      style={{ backgroundColor: '#0B132B' }}
    >
      {/* Top Discreet Header */}
      <header className="fixed top-0 inset-x-0 z-30 flex items-center justify-between px-4 sm:px-6 pt-[max(1rem,env(safe-area-inset-top))] pb-3 pointer-events-none">
        <span className="text-[10px] sm:text-xs font-semibold tracking-[0.22em] text-slate-200/95 uppercase drop-shadow-[0_2px_8px_rgba(0,0,0,0.85)]">
          LONDRES · REINO UNIDO
        </span>
        <div className="flex items-center gap-2.5 pointer-events-auto">
          <span className="text-[10px] sm:text-xs font-semibold tracking-[0.2em] text-[#F2C96B] uppercase drop-shadow-[0_2px_8px_rgba(0,0,0,0.85)] hidden sm:inline">
            EDIÇÃO DE ANO NOVO 2027
          </span>
          <span className="text-[10px] font-semibold tracking-[0.15em] text-[#F2C96B] uppercase drop-shadow-[0_2px_8px_rgba(0,0,0,0.85)] sm:hidden">
            ANO NOVO 2027
          </span>
          <button
            type="button"
            onClick={handleToggleSound}
            aria-label={soundEnabled && !soundMuted ? 'Silenciar badaladas do Big Ben' : 'Ativar som do Big Ben'}
            title={soundEnabled && !soundMuted ? 'Silenciar Big Ben' : 'Ativar badaladas do Big Ben'}
            className="w-8 h-8 rounded-full bg-[#0B132B]/75 border border-[#D4AF37]/50 hover:border-[#D4AF37] text-[#F2C96B] flex items-center justify-center backdrop-blur-xs transition-colors shadow-lg"
          >
            {soundEnabled && !soundMuted ? (
              <Volume2 className="w-4 h-4" strokeWidth={1.8} />
            ) : (
              <VolumeX className="w-4 h-4 text-slate-300" strokeWidth={1.8} />
            )}
          </button>
        </div>
      </header>

      {/* Full-width 3:4 Starry London Background + Coordinate-Locked Big Ben Pulses + Fireworks Canvas */}
      <div className="relative min-h-[100dvh] w-full flex flex-col items-center bg-[#0B132B]">
        {/* Attached 3:4 Image locked edge-to-edge on mobile, feathered softly on wide desktop */}
        <div className="relative w-full max-w-[780px] aspect-[3/4] shrink-0 overflow-hidden bg-[#0B132B]">
          <img
            src={LONDON_SKYLINE_SRC}
            alt="Céu noturno estrelado de Londres com Big Ben, Palácio de Westminster, bandeira do Reino Unido, Coroa Real e London Eye"
            className="w-full h-full object-fill block"
            draggable={false}
          />

          {/* Subtle luminous vertical shimmer on Elizabeth Tower triggered on chimes/strikes */}
          {dialPulseTick && (
            <div
              key={`tower-${dialPulseTick.id}`}
              aria-hidden="true"
              className="pointer-events-none absolute top-[21%] h-[29%] w-[9%]"
              style={{
                left: '19.2%',
                background:
                  'linear-gradient(180deg, rgba(255,229,143,0) 0%, rgba(212,175,55,0.46) 44%, rgba(255,215,90,0.22) 78%, rgba(212,175,55,0) 100%)',
                filter: 'blur(7px)',
                animation: `bigBenTowerShimmer ${dialPulseTick.strong ? '1.35s' : '0.85s'} ease-out forwards`,
              }}
            />
          )}

          {/* Live HTML5 Canvas Fireworks over the starry sky & Thames reflections */}
          <canvas
            ref={canvasRef}
            aria-hidden="true"
            className="pointer-events-none absolute inset-0 w-full h-full"
          />

          {/* Ambient warm glow locked over Big Ben front & side clock dials */}
          <div
            aria-hidden="true"
            className="pointer-events-none absolute w-[4.4%] aspect-square rounded-full"
            style={{
              left: `${BIG_BEN_FRONT_DIAL.leftPct}%`,
              top: `${BIG_BEN_FRONT_DIAL.topPct}%`,
              transform: 'translate(-50%, -50%)',
              background:
                'radial-gradient(circle, rgba(255,238,168,0.62) 0%, rgba(212,175,55,0.25) 45%, transparent 75%)',
              boxShadow: '0 0 18px rgba(212,175,55,0.4)',
            }}
          />
          <div
            aria-hidden="true"
            className="pointer-events-none absolute w-[3.4%] aspect-square rounded-full"
            style={{
              left: `${BIG_BEN_SIDE_DIAL.leftPct}%`,
              top: `${BIG_BEN_SIDE_DIAL.topPct}%`,
              transform: 'translate(-50%, -50%)',
              background:
                'radial-gradient(circle, rgba(255,238,168,0.42) 0%, rgba(212,175,55,0.18) 50%, transparent 78%)',
            }}
          />

          {/* Synchronized Golden Light Pulse on Big Ben Clock Face */}
          {dialPulseTick && (
            <div
              key={`pulse-${dialPulseTick.id}`}
              aria-hidden="true"
              className="pointer-events-none absolute rounded-full"
              style={{
                left: `${BIG_BEN_FRONT_DIAL.leftPct}%`,
                top: `${BIG_BEN_FRONT_DIAL.topPct}%`,
                width: dialPulseTick.strong ? '9.8%' : '6.9%',
                aspectRatio: '1 / 1',
                background:
                  'radial-gradient(circle, rgba(255,246,196,0.95) 0%, rgba(212,175,55,0.68) 38%, rgba(212,175,55,0) 72%)',
                animation: `bigBenDialPulse ${dialPulseTick.strong ? '1.3s' : '0.85s'} ease-out forwards`,
              }}
            />
          )}

          {/* Expanding Translucent Golden Soundwave Rings */}
          {rings.map((ring) => (
            <React.Fragment key={ring.id}>
              <span
                aria-hidden="true"
                className="pointer-events-none absolute rounded-full"
                style={{
                  left: `${BIG_BEN_FRONT_DIAL.leftPct}%`,
                  top: `${BIG_BEN_FRONT_DIAL.topPct}%`,
                  width: '4.6%',
                  aspectRatio: '1 / 1',
                  border: ring.strong
                    ? '2px solid rgba(255, 224, 122, 0.88)'
                    : '1.5px solid rgba(212, 175, 55, 0.72)',
                  boxShadow: ring.strong
                    ? '0 0 18px rgba(212,175,55,0.48)'
                    : '0 0 10px rgba(212,175,55,0.28)',
                  animation: `${ring.strong ? 'bigBenSoundWaveStrong 2.1s' : 'bigBenSoundWave 1.35s'} cubic-bezier(0.16, 1, 0.3, 1) forwards`,
                }}
              />
              {ring.strong && (
                <span
                  aria-hidden="true"
                  className="pointer-events-none absolute rounded-full"
                  style={{
                    left: `${BIG_BEN_FRONT_DIAL.leftPct}%`,
                    top: `${BIG_BEN_FRONT_DIAL.topPct}%`,
                    width: '4.6%',
                    aspectRatio: '1 / 1',
                    border: '1px solid rgba(255, 240, 178, 0.58)',
                    animation: 'bigBenSoundWaveStrong 2.1s cubic-bezier(0.16, 1, 0.3, 1) 0.18s forwards',
                  }}
                />
              )}
            </React.Fragment>
          ))}

          {/* Top & bottom seamless blend into #0B132B */}
          <div
            aria-hidden="true"
            className="pointer-events-none absolute inset-x-0 top-0 h-[16%]"
            style={{
              background: 'linear-gradient(180deg, rgba(11,19,43,0.68) 0%, rgba(11,19,43,0) 100%)',
            }}
          />
          <div
            aria-hidden="true"
            className="pointer-events-none absolute inset-x-0 bottom-0 h-[32%]"
            style={{
              background:
                'linear-gradient(180deg, rgba(11,19,43,0) 0%, rgba(11,19,43,0.72) 55%, #0B132B 100%)',
            }}
          />
          {/* Subtle side feathering on wide desktop monitors */}
          <div
            aria-hidden="true"
            className="pointer-events-none hidden sm:block absolute inset-y-0 left-0 w-[10%]"
            style={{
              background: 'linear-gradient(90deg, #0B132B 0%, rgba(11,19,43,0) 100%)',
            }}
          />
          <div
            aria-hidden="true"
            className="pointer-events-none hidden sm:block absolute inset-y-0 right-0 w-[10%]"
            style={{
              background: 'linear-gradient(270deg, #0B132B 0%, rgba(11,19,43,0) 100%)',
            }}
          />
        </div>

        {/* Lower Half Content placed cleanly over the smooth #0B132B fade below the bridge & crown */}
        <main className="relative z-20 flex-1 w-full max-w-md mx-auto px-5 -mt-36 sm:-mt-56 pb-[max(1.5rem,env(safe-area-inset-bottom))] flex flex-col items-center justify-end text-center space-y-5">
          {/* Metallic Golden Serif Title */}
          <div className="space-y-1">
            <h1
              className="font-display font-bold tracking-[0.06em] text-5xl sm:text-6xl leading-none bg-clip-text text-transparent drop-shadow-[0_6px_22px_rgba(0,0,0,0.65)]"
              style={{
                backgroundImage:
                  'linear-gradient(180deg, #FFF5CC 0%, #E8C966 40%, #D4AF37 72%, #9B771E 100%)',
              }}
            >
              FELIZ 2027
            </h1>
            <div className="font-display text-lg sm:text-xl font-semibold tracking-[0.26em] text-[#F2D378] uppercase pt-1 drop-shadow-[0_2px_10px_rgba(0,0,0,0.85)]">
              REINO UNIDO
            </div>
            <div className="text-[11px] sm:text-xs font-medium tracking-[0.2em] text-slate-200/90 uppercase drop-shadow-[0_2px_8px_rgba(0,0,0,0.85)]">
              SIMULADOR POLÍTICO MULTIJOGADOR
            </div>
          </div>

          {/* Progress Bar */}
          <div className="w-full space-y-2">
            <div className="flex items-center justify-between gap-2 text-xs">
              <span className="text-slate-100 font-medium text-left truncate">
                {statusMessages[Math.min(stepIndex, statusMessages.length - 1)]}
              </span>
              <span className="font-mono-num font-bold text-[#E8C966] shrink-0">
                {progress}%
              </span>
            </div>
            <div className="relative w-full h-2.5 rounded-full bg-white/10 border border-[#D4AF37]/30 overflow-hidden p-0.5">
              <div
                className="h-full rounded-full transition-all duration-150"
                style={{
                  width: `${progress}%`,
                  background:
                    'linear-gradient(90deg, #9B771E 0%, #D4AF37 50%, #FFF2B8 100%)',
                  boxShadow: '0 0 12px rgba(212,175,55,0.55)',
                }}
              />
            </div>
          </div>

          {/* 5 Status Pills */}
          <ol className="w-full grid grid-cols-5 gap-1.5 text-[10px] sm:text-[11px]">
            {STEPS.map((st, idx) => {
              const done = idx < stepIndex || ready;
              const active = idx === stepIndex && !ready;
              return (
                <li
                  key={st.key}
                  className={`py-1.5 px-1 rounded-lg border text-center transition-all duration-300 ${
                    done
                      ? 'border-[#D4AF37]/75 bg-[#D4AF37]/20 text-[#FFF0B5] font-semibold shadow-[0_0_10px_rgba(212,175,55,0.2)]'
                      : active
                      ? 'border-[#E8C966] bg-[#162850] text-[#FFE29A] font-bold'
                      : 'border-white/12 bg-white/[0.04] text-slate-400/75'
                  }`}
                >
                  {st.label}
                </li>
              );
            })}
          </ol>

          {/* Bottom Fact Card with Subtle Golden Border & Info Icon */}
          <div className="w-full p-3.5 rounded-xl bg-[#0F1B3B]/90 border border-[#D4AF37]/35 text-left flex items-start gap-3 shadow-xl backdrop-blur-xs">
            <div className="w-7 h-7 rounded-lg bg-[#D4AF37]/15 border border-[#D4AF37]/40 text-[#E8C966] flex items-center justify-center shrink-0 mt-0.5">
              <Info className="w-4 h-4" strokeWidth={1.8} />
            </div>
            <div className="min-w-0">
              <div className="text-[10px] font-bold tracking-[0.18em] text-[#E8C966] uppercase">
                VOCÊ SABIA?
              </div>
              <p className="mt-1 text-xs leading-relaxed text-slate-200/95">
                {currentTrivia}
              </p>
            </div>
          </div>

          {!soundEnabled && (
            <button
              type="button"
              onClick={handleToggleSound}
              className="inline-flex items-center gap-1.5 text-[11px] font-medium text-[#E8C966]/85 hover:text-[#FFF0B5] transition-colors"
            >
              <Volume2 className="w-3.5 h-3.5" />
              <span>Toque na tela para ativar as badaladas do Big Ben</span>
            </button>
          )}
        </main>
      </div>
    </div>
  );
}
