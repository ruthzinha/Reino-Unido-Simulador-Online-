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
  durationMs?: number; // 60000 during Dec 25 21:00 -> Jan 1 00:01 (London time), 15000 otherwise
}

type ShellStyle = 'willow' | 'chrysanthemum' | 'peony' | 'strobe';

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
  secondaryColor: string;
  style: ShellStyle;
  grand: boolean;
  trail: { x: number; y: number; alpha: number }[];
}

interface Particle {
  x: number;
  y: number;
  prevX: number;
  prevY: number;
  vx: number;
  vy: number;
  alpha: number;
  decay: number;
  size: number;
  color: string;
  twinkle: number;
  gravity: number;
  drag: number;
  streak: boolean;
  strobe: boolean;
}

interface SmokePlume {
  x: number;
  y: number;
  radius: number;
  maxRadius: number;
  color: string;
  alpha: number;
  decay: number;
  driftX: number;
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

const SHELL_THEMES: { primary: string; secondary: string; style: ShellStyle }[] = [
  { primary: '#FFD970', secondary: '#FFF6D6', style: 'willow' }, // Classic London golden weeping willow
  { primary: '#D4AF37', secondary: '#FFE58F', style: 'chrysanthemum' }, // Royal gold chrysanthemum
  { primary: '#60A5FA', secondary: '#E2E8F0', style: 'chrysanthemum' }, // British blue & silver
  { primary: '#FFFFFF', secondary: '#FDE68A', style: 'strobe' }, // Diamond strobe crackle
  { primary: '#F59E0B', secondary: '#FEF3C7', style: 'willow' }, // Warm amber brocade willow
  { primary: '#3B82F6', secondary: '#93C5FD', style: 'peony' }, // Deep royal blue peony
  { primary: '#E2E8F0', secondary: '#F87171', style: 'peony' }, // Silver & Union crimson accent
];

function formatCountdownMMSS(msLeft: number): string {
  const totalSec = Math.max(0, Math.ceil(msLeft / 1000));
  const m = Math.floor(totalSec / 60);
  const s = totalSec % 60;
  return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
}

export function ChristmasLoadingScreen({
  stepIndex,
  ready,
  durationMs = 15000,
}: ChristmasLoadingScreenProps) {
  const [progress, setProgress] = useState(1);
  const [remainingMs, setRemainingMs] = useState(durationMs);
  const [triviaIndex, setTriviaIndex] = useState(-1);
  const [soundEnabled, setSoundEnabled] = useState(false);
  const [soundMuted, setSoundMuted] = useState(false);
  const [dialPulseTick, setDialPulseTick] = useState<{ id: number; strong: boolean } | null>(null);
  const [rings, setRings] = useState<SoundRing[]>([]);

  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const audioRef = useRef<ReturnType<typeof createBigBenAudioEngine> | null>(null);
  const timersRef = useRef<number[]>([]);
  const ringSeqRef = useRef(0);
  const barrageFnRef = useRef<(count?: number, grand?: boolean) => void>(() => {});
  const sequenceStartedRef = useRef(false);
  const startTimeRef = useRef<number>(Date.now());

  const isMinuteShow = durationMs >= 55000;

  const statusMessages = [
    'Ouvindo o carrilhão de Westminster sobre o Rio Tâmisa…',
    'Conectando aos registros da Família Real Britânica…',
    'Preparando o Parlamento e as Regiões do Reino Unido…',
    'Sincronizando Cidadãos, Corte Suprema e Gazeta Oficial…',
    'Reino Unido pronto para começar!',
  ];

  // Smooth real progress synced accurately to the total duration (60s during NYE window, 15s normally)
  useEffect(() => {
    startTimeRef.current = Date.now();
    const timer = window.setInterval(() => {
      const elapsed = Date.now() - startTimeRef.current;
      const timePct = Math.min(100, Math.round((elapsed / durationMs) * 100));
      setProgress((prev) => Math.max(prev, timePct));
      setRemainingMs(Math.max(0, durationMs - elapsed));
    }, 120);
    return () => window.clearInterval(timer);
  }, [durationMs]);

  useEffect(() => {
    if (ready && !isMinuteShow) {
      setProgress(100);
      setRemainingMs(0);
    }
  }, [ready, isMinuteShow]);

  useEffect(() => {
    const id = window.setInterval(() => {
      setTriviaIndex((prev) => (prev + 1) % UK_TRIVIA.length);
    }, 7500);
    return () => window.clearInterval(id);
  }, []);

  const triggerVisualPulse = useCallback((kind: BigBenEventKind) => {
    const strong = kind === 'strike';
    const nextId = ++ringSeqRef.current;
    setDialPulseTick({ id: nextId, strong });
    setRings((prev) => [...prev.slice(-6), { id: nextId, strong }]);

    const rmTimer = window.setTimeout(() => {
      setRings((prev) => prev.filter((r) => r.id !== nextId));
    }, strong ? 2400 : 1450);
    timersRef.current.push(rmTimer);

    if (strong) {
      // Majestic grand London barrage synchronized with every Big Ben strike
      barrageFnRef.current(2 + (nextId % 2), true);
    } else if (nextId % 5 === 0) {
      barrageFnRef.current(1, false);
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
    const totalMs = (schedule[schedule.length - 1]?.delayMs || 58000) + 6000;
    const loopTimer = window.setInterval(runCycle, totalMs);
    timersRef.current.push(loopTimer as unknown as number);
  }, [triggerVisualPulse]);

  // Authentic Web Audio API Big Ben + Fireworks mixer + auto-unlock on Safari iOS, Chrome, Brave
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
      // Immediate authentic Great Bell strike preview on tap
      triggerVisualPulse('strike');
      engine.playEvent({
        kind: 'strike',
        index: 0,
        freq: 200.26,
        delayMs: 0,
        durationSec: 6.5,
        gain: 0.95,
      });
      return;
    }
    const nextMuted = !soundMuted;
    setSoundMuted(nextMuted);
    engine.setMuted(nextMuted);
  };

  // Realistic London New Year's Eve HTML5 Canvas Fireworks (additive blending, weeping willows, chrysanthemums, smoke plumes & Thames reflections)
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
    const smokes: SmokePlume[] = [];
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

    const pickTheme = () => SHELL_THEMES[Math.floor(Math.random() * SHELL_THEMES.length)];

    const spawnRocket = (preferredX?: number, grand = false) => {
      const theme = pickTheme();
      const x =
        preferredX !== undefined
          ? preferredX
          : width * (0.26 + Math.random() * 0.5);
      const targetY = height * (0.075 + Math.random() * 0.165);
      rockets.push({
        x,
        y: height * 0.49,
        vx: (Math.random() - 0.5) * 0.9,
        vy: -(5.2 + Math.random() * 1.9),
        targetY,
        color: theme.primary,
        secondaryColor: theme.secondary,
        style: theme.style,
        grand: grand || Math.random() > 0.48,
        trail: [],
      });
      // Soft distant mortar launch audio (much quieter than Big Ben)
      audioRef.current?.playFireworkLaunch();
    };

    const explode = (rk: Rocket) => {
      const { x, y, color, secondaryColor, style, grand } = rk;
      const count =
        style === 'willow'
          ? grand ? 78 : 54
          : style === 'chrysanthemum'
          ? grand ? 92 : 62
          : grand ? 72 : 48;

      for (let i = 0; i < count; i++) {
        // Spherical shell distribution (denser outer ring + inner core)
        const ringFactor = Math.random() > 0.2 ? 0.8 + Math.random() * 0.25 : 0.35 + Math.random() * 0.45;
        const angle = (Math.PI * 2 * i) / count + (Math.random() - 0.5) * 0.18;
        const baseSpeed = style === 'willow' ? (grand ? 3.8 : 2.9) : (grand ? 4.4 : 3.2);
        const speed = baseSpeed * ringFactor;

        const isWillow = style === 'willow';
        const isStrobe = style === 'strobe';
        const col = i % 3 === 0 ? secondaryColor : color;

        particles.push({
          x,
          y,
          prevX: x,
          prevY: y,
          vx: Math.cos(angle) * speed,
          vy: Math.sin(angle) * speed,
          alpha: 1,
          decay: isWillow
            ? 0.0052 + Math.random() * 0.0042
            : isStrobe
            ? 0.0068 + Math.random() * 0.0058
            : 0.0082 + Math.random() * 0.007,
          size: isWillow ? 1.5 + Math.random() * 0.9 : 1.7 + Math.random() * 1.4,
          color: col,
          twinkle: Math.random() * Math.PI * 2,
          gravity: isWillow ? 0.048 : 0.032,
          drag: isWillow ? 0.962 : 0.958,
          streak: style === 'willow' || style === 'chrysanthemum',
          strobe: isStrobe || (grand && i % 5 === 0),
        });
      }

      // White-hot incandescent ignition core flash
      for (let j = 0; j < (grand ? 16 : 10); j++) {
        const a = Math.random() * Math.PI * 2;
        const sp = Math.random() * 2.1;
        particles.push({
          x,
          y,
          prevX: x,
          prevY: y,
          vx: Math.cos(a) * sp,
          vy: Math.sin(a) * sp,
          alpha: 1,
          decay: 0.045,
          size: 2.5 + Math.random() * 2.2,
          color: '#FFFDF5',
          twinkle: 0,
          gravity: 0.01,
          drag: 0.9,
          streak: false,
          strobe: false,
        });
      }

      // Soft illuminated smoke cloud glowing momentarily in the shell's color
      smokes.push({
        x,
        y,
        radius: 14,
        maxRadius: grand ? 72 : 48,
        color,
        alpha: grand ? 0.2 : 0.14,
        decay: 0.0018,
        driftX: (Math.random() - 0.5) * 0.16,
      });

      // Shimmering vertical reflection cast on the River Thames
      reflections.push({
        x,
        color,
        width: grand ? 90 : 58,
        alpha: grand ? 0.28 : 0.18,
        decay: 0.0038,
      });

      // Authentic distant aerial boom + crackle stars (quiet beneath Big Ben)
      audioRef.current?.playFireworkBurst(grand, style === 'strobe' || style === 'willow');
    };

    barrageFnRef.current = (count = 2, grand = true) => {
      for (let i = 0; i < count; i++) {
        const slot =
          count === 1
            ? width * (0.28 + Math.random() * 0.44)
            : width * (0.26 + (i / Math.max(1, count - 1)) * 0.48 + (Math.random() - 0.5) * 0.06);
        window.setTimeout(() => spawnRocket(slot, grand), i * 190);
      }
    };

    // Welcoming London NYE opening volley
    spawnRocket(width * 0.36, true);
    window.setTimeout(() => spawnRocket(width * 0.62, true), 280);
    window.setTimeout(() => spawnRocket(width * 0.49, false), 650);

    let lastAutoLaunch = performance.now();

    const frame = (now: number) => {
      ctx.clearRect(0, 0, width, height);

      if (now - lastAutoLaunch > 1750 + Math.random() * 1150) {
        lastAutoLaunch = now;
        spawnRocket();
      }

      // 1. Soft illuminated smoke plumes in the sky
      for (let i = smokes.length - 1; i >= 0; i--) {
        const sm = smokes[i];
        sm.alpha -= sm.decay;
        sm.radius = Math.min(sm.maxRadius, sm.radius + 0.45);
        sm.x += sm.driftX;
        if (sm.alpha <= 0) {
          smokes.splice(i, 1);
          continue;
        }
        const sg = ctx.createRadialGradient(sm.x, sm.y, 2, sm.x, sm.y, sm.radius);
        sg.addColorStop(0, sm.color);
        sg.addColorStop(1, 'transparent');
        ctx.save();
        ctx.globalAlpha = sm.alpha;
        ctx.fillStyle = sg;
        ctx.beginPath();
        ctx.arc(sm.x, sm.y, sm.radius, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
      }

      // 2. River Thames shimmering color reflections
      const riverTop = height * 0.52;
      const riverHeight = height * 0.14;
      for (let i = reflections.length - 1; i >= 0; i--) {
        const r = reflections[i];
        r.alpha -= r.decay;
        if (r.alpha <= 0) {
          reflections.splice(i, 1);
          continue;
        }
        const rg = ctx.createRadialGradient(
          r.x,
          riverTop + riverHeight * 0.44,
          2,
          r.x,
          riverTop + riverHeight * 0.48,
          r.width
        );
        rg.addColorStop(0, r.color);
        rg.addColorStop(1, 'transparent');
        ctx.save();
        ctx.globalCompositeOperation = 'lighter';
        ctx.globalAlpha = r.alpha * (0.72 + Math.sin(now * 0.015 + i) * 0.28);
        ctx.fillStyle = rg;
        ctx.fillRect(r.x - r.width, riverTop, r.width * 2, riverHeight);
        ctx.restore();
      }

      // Additive pyrotechnic glow for rockets & star bursts
      ctx.save();
      ctx.globalCompositeOperation = 'lighter';

      // 3. Ascending mortar shells with golden ember trails
      for (let i = rockets.length - 1; i >= 0; i--) {
        const rk = rockets[i];
        rk.trail.push({ x: rk.x, y: rk.y, alpha: 1 });
        if (rk.trail.length > 13) rk.trail.shift();

        rk.x += rk.vx;
        rk.y += rk.vy;
        rk.vy += 0.048;

        for (let t = 1; t < rk.trail.length; t++) {
          const prev = rk.trail[t - 1];
          const cur = rk.trail[t];
          const frac = t / rk.trail.length;
          ctx.beginPath();
          ctx.moveTo(prev.x, prev.y);
          ctx.lineTo(cur.x, cur.y);
          ctx.strokeStyle = `rgba(255, 224, 130, ${frac * 0.8})`;
          ctx.lineWidth = 1.2 + frac * 1.4;
          ctx.stroke();
        }

        ctx.beginPath();
        ctx.arc(rk.x, rk.y, 2.2, 0, Math.PI * 2);
        ctx.fillStyle = '#FFFDF0';
        ctx.fill();

        if (rk.y <= rk.targetY || rk.vy >= -0.25) {
          explode(rk);
          rockets.splice(i, 1);
        }
      }

      // 4. Multi-shell explosion stars, willow trails & crackling strobes
      for (let i = particles.length - 1; i >= 0; i--) {
        const p = particles[i];
        p.prevX = p.x;
        p.prevY = p.y;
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

        let visAlpha = p.alpha;
        if (p.strobe) {
          const blink = Math.sin(now * 0.042 + p.twinkle);
          visAlpha = blink > 0.1 ? p.alpha : p.alpha * 0.12;
        }

        if (p.streak) {
          const dx = p.x - p.prevX;
          const dy = p.y - p.prevY;
          ctx.beginPath();
          ctx.moveTo(p.x - dx * 3.4, p.y - dy * 3.4);
          ctx.lineTo(p.x, p.y);
          ctx.strokeStyle = p.color;
          ctx.globalAlpha = Math.max(0, visAlpha * 0.85);
          ctx.lineWidth = p.size * 0.9;
          ctx.lineCap = 'round';
          ctx.stroke();
        }

        ctx.globalAlpha = Math.max(0, visAlpha);
        ctx.beginPath();
        ctx.arc(p.x, p.y, p.size, 0, Math.PI * 2);
        ctx.fillStyle = p.color;
        ctx.fill();
      }

      ctx.restore();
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
            aria-label={soundEnabled && !soundMuted ? 'Silenciar badaladas do Big Ben' : 'Ativar som do Big Ben e fogos'}
            title={soundEnabled && !soundMuted ? 'Silenciar Big Ben e fogos' : 'Ativar som do Big Ben e fogos'}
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
                  'linear-gradient(180deg, rgba(255,229,143,0) 0%, rgba(212,175,55,0.48) 44%, rgba(255,215,90,0.22) 78%, rgba(212,175,55,0) 100%)',
                filter: 'blur(7px)',
                animation: `bigBenTowerShimmer ${dialPulseTick.strong ? '1.5s' : '0.9s'} ease-out forwards`,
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
                'radial-gradient(circle, rgba(255,238,168,0.65) 0%, rgba(212,175,55,0.28) 45%, transparent 75%)',
              boxShadow: '0 0 18px rgba(212,175,55,0.45)',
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
                'radial-gradient(circle, rgba(255,238,168,0.45) 0%, rgba(212,175,55,0.2) 50%, transparent 78%)',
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
                width: dialPulseTick.strong ? '10.2%' : '7.1%',
                aspectRatio: '1 / 1',
                background:
                  'radial-gradient(circle, rgba(255,248,204,0.96) 0%, rgba(212,175,55,0.72) 38%, rgba(212,175,55,0) 72%)',
                animation: `bigBenDialPulse ${dialPulseTick.strong ? '1.45s' : '0.9s'} ease-out forwards`,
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
                    ? '2px solid rgba(255, 224, 122, 0.9)'
                    : '1.5px solid rgba(212, 175, 55, 0.72)',
                  boxShadow: ring.strong
                    ? '0 0 20px rgba(212,175,55,0.52)'
                    : '0 0 10px rgba(212,175,55,0.28)',
                  animation: `${ring.strong ? 'bigBenSoundWaveStrong 2.2s' : 'bigBenSoundWave 1.4s'} cubic-bezier(0.16, 1, 0.3, 1) forwards`,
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
                    border: '1px solid rgba(255, 240, 178, 0.6)',
                    animation: 'bigBenSoundWaveStrong 2.2s cubic-bezier(0.16, 1, 0.3, 1) 0.18s forwards',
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

          {/* Progress Bar + Real Remaining Timer during 1-Minute NYE Window */}
          <div className="w-full space-y-2">
            <div className="flex items-center justify-between gap-2 text-xs">
              <span className="text-slate-100 font-medium text-left truncate">
                {statusMessages[Math.min(stepIndex, statusMessages.length - 1)]}
              </span>
              <span className="font-mono-num font-bold text-[#E8C966] shrink-0 flex items-center gap-1.5">
                {isMinuteShow && remainingMs > 0 && (
                  <span className="text-slate-300 text-[11px]">{formatCountdownMMSS(remainingMs)}</span>
                )}
                <span>{progress}%</span>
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
              const done = idx < stepIndex || (ready && !isMinuteShow) || progress >= 100;
              const active = idx === stepIndex && !done;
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
              <span>Toque na tela para ativar o som real do Big Ben e fogos</span>
            </button>
          )}
        </main>
      </div>
    </div>
  );
}
