import React, { useEffect, useRef, useState } from 'react';
import { CheckCircle2, Crown, Info, Landmark, Server, Users } from 'lucide-react';
import { UK_TRIVIA } from '../data/ukData';

interface LondonLoadingScreenProps {
  stepIndex: number; // 0..4
  ready: boolean;
  christmasMode?: boolean;
  durationMs?: number;
  showBypassAction?: boolean;
  onReload?: () => void;
}

const LONDON_DUSK_BG_SRC = '/assets/aistudio/file_0000000023549212bd1cc515fba387a2_7e602779.png';

const LOADING_STEPS = [
  { key: 'servidor', label: 'Servidor', Icon: Server },
  { key: 'coroa', label: 'Coroa', Icon: Crown },
  { key: 'parlamento', label: 'Parlamento', Icon: Landmark },
  { key: 'cidadaos', label: 'Cidadãos', Icon: Users },
  { key: 'pronto', label: 'Pronto', Icon: CheckCircle2 },
] as const;

const STATUS_MESSAGES = [
  'Conectando aos servidores reais em Londres…',
  'Consultando os registros da Coroa Britânica…',
  'Preparando o Parlamento de Westminster e as Regiões…',
  'Sincronizando Cidadãos, Justiça e Gazeta Oficial…',
  'Reino Unido pronto para entrar!',
];

function LondonDoubleDeckerBusSvg({ className = 'w-11 h-7' }: { className?: string }) {
  return (
    <svg
      viewBox="0 0 64 40"
      className={className}
      aria-hidden="true"
    >
      {/* Subtle ground shadow */}
      <ellipse cx="32" cy="36.5" rx="25" ry="2.2" fill="rgba(0,0,0,0.45)" />

      {/* Main Routemaster crimson body */}
      <rect
        x="4"
        y="4"
        width="53"
        height="29"
        rx="4.5"
        fill="#C8102E"
        stroke="#7F0B1E"
        strokeWidth="1.2"
      />
      {/* Roof highlight */}
      <path
        d="M8.5 4.6 H52.5"
        stroke="#F87171"
        strokeWidth="1.1"
        strokeLinecap="round"
        opacity="0.7"
      />

      {/* Classic cream mid-deck stripe */}
      <rect x="4.5" y="17.5" width="52" height="2.6" fill="#FDE68A" opacity="0.92" />

      {/* Upper deck windows */}
      <rect x="8" y="7.5" width="8.5" height="7.2" rx="1.2" fill="#0F172A" stroke="#FCA5A5" strokeWidth="0.55" />
      <rect x="18.5" y="7.5" width="8.5" height="7.2" rx="1.2" fill="#0F172A" stroke="#FCA5A5" strokeWidth="0.55" />
      <rect x="29" y="7.5" width="8.5" height="7.2" rx="1.2" fill="#0F172A" stroke="#FCA5A5" strokeWidth="0.55" />
      <rect x="39.5" y="7.5" width="8.5" height="7.2" rx="1.2" fill="#0F172A" stroke="#FCA5A5" strokeWidth="0.55" />
      <rect x="50" y="7.5" width="5" height="7.2" rx="1.2" fill="#1E293B" stroke="#FDE68A" strokeWidth="0.55" />

      {/* Warm interior window reflections */}
      <rect x="9" y="8.4" width="6.5" height="2.2" rx="0.5" fill="#FDE68A" opacity="0.32" />
      <rect x="19.5" y="8.4" width="6.5" height="2.2" rx="0.5" fill="#FDE68A" opacity="0.32" />
      <rect x="30" y="8.4" width="6.5" height="2.2" rx="0.5" fill="#FDE68A" opacity="0.32" />
      <rect x="40.5" y="8.4" width="6.5" height="2.2" rx="0.5" fill="#FDE68A" opacity="0.32" />

      {/* Lower deck windows & front cab */}
      <rect x="8" y="21.5" width="7.5" height="6.2" rx="1.1" fill="#0F172A" stroke="#FCA5A5" strokeWidth="0.55" />
      <rect x="17.5" y="21.5" width="9" height="6.2" rx="1.1" fill="#0F172A" stroke="#FCA5A5" strokeWidth="0.55" />
      <rect x="28.5" y="21.5" width="9" height="6.2" rx="1.1" fill="#0F172A" stroke="#FCA5A5" strokeWidth="0.55" />
      <rect x="39.5" y="21.5" width="9" height="6.2" rx="1.1" fill="#0F172A" stroke="#FCA5A5" strokeWidth="0.55" />
      <rect x="50" y="21.2" width="5.6" height="7" rx="1.1" fill="#1E293B" stroke="#FDE68A" strokeWidth="0.65" />

      {/* Destination board */}
      <rect x="48.5" y="15.2" width="7.2" height="2" rx="0.4" fill="#111827" />
      <rect x="49.3" y="15.8" width="5.5" height="0.8" fill="#FBBF24" />

      {/* Warm headlight */}
      <circle cx="57.2" cy="29" r="1.7" fill="#FEF08A" />
      <path d="M58.5 27.6 L63 26.2 L63 31.8 L58.5 30.4 Z" fill="rgba(254, 240, 138, 0.35)" />

      {/* Wheels */}
      <circle cx="16.5" cy="33.2" r="4.3" fill="#111827" stroke="#D4AF37" strokeWidth="0.9" />
      <circle cx="16.5" cy="33.2" r="1.7" fill="#E5E7EB" />
      <circle cx="45.5" cy="33.2" r="4.3" fill="#111827" stroke="#D4AF37" strokeWidth="0.9" />
      <circle cx="45.5" cy="33.2" r="1.7" fill="#E5E7EB" />
    </svg>
  );
}

function BigBenSilhouetteSvg({ className = '' }: { className?: string }) {
  return (
    <svg viewBox="0 0 90 150" className={className} aria-hidden="true">
      <g fill="currentColor">
        <polygon points="45,4 40,24 50,24" />
        <polygon points="37,24 53,24 57,38 33,38" />
        <rect x="31" y="38" width="28" height="8" rx="1" />
        <rect x="29" y="46" width="32" height="32" rx="1.5" />
        <circle cx="45" cy="62" r="10.5" fill="#0C152E" stroke="currentColor" strokeWidth="1.8" />
        <line x1="45" y1="62" x2="45" y2="55" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" />
        <line x1="45" y1="62" x2="50.5" y2="63.5" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" />
        <rect x="31" y="78" width="28" height="68" />
        <rect x="6" y="108" width="25" height="38" />
        <rect x="59" y="114" width="25" height="32" />
      </g>
    </svg>
  );
}

export function LondonLoadingScreen({
  stepIndex,
  ready,
  durationMs = 25000,
  showBypassAction = false,
  onReload,
}: LondonLoadingScreenProps) {
  const [progress, setProgress] = useState(2);
  const [triviaIndex, setTriviaIndex] = useState(() =>
    Math.floor(Math.random() * UK_TRIVIA.length)
  );
  const [imgLoaded, setImgLoaded] = useState(false);
  const [imgFailed, setImgFailed] = useState(false);

  const readyRef = useRef(ready);
  readyRef.current = ready;

  useEffect(() => {
    const start = Date.now();
    const timer = window.setInterval(() => {
      const elapsed = Date.now() - start;
      const rawPct = Math.min(100, Math.max(2, Math.round((elapsed / Math.max(1000, durationMs)) * 100)));
      const cappedPct = readyRef.current ? rawPct : Math.min(95, rawPct);
      setProgress((prev) => Math.max(prev, cappedPct));
    }, 50);
    return () => window.clearInterval(timer);
  }, [durationMs]);

  useEffect(() => {
    if (ready && progress >= 95) {
      setProgress(100);
    }
  }, [ready, progress]);

  useEffect(() => {
    const id = window.setInterval(() => {
      setTriviaIndex((prev) => (prev + 1) % UK_TRIVIA.length);
    }, 5000);
    return () => window.clearInterval(id);
  }, []);

  // Derive active/completed step seamlessly from both elapsed progress and system boot stepIndex
  const progressStep = progress >= 100 ? 5 : Math.min(4, Math.floor(progress / 20));
  const currentStep = Math.max(stepIndex, progressStep);
  const currentTrivia = UK_TRIVIA[triviaIndex % UK_TRIVIA.length];

  // Clamp bus anchor so it rides directly on the tip of the golden progress fill without clipping edges
  const busLeftStyle = `clamp(22px, ${progress}%, calc(100% - 22px))`;

  return (
    <div className="fixed inset-0 z-50 bg-[#0B132B] text-[#F4F7FC] overflow-hidden select-none flex flex-col">
      {/* Full-bleed Clean London Dusk Scenery */}
      <div
        className="absolute inset-0"
        style={{
          background:
            'radial-gradient(ellipse at 50% 25%, rgba(232,163,92,0.22) 0%, rgba(22,36,79,0.88) 46%, #0B132B 100%)',
        }}
      >
        {!imgFailed && (
          <img
            src={LONDON_DUSK_BG_SRC}
            alt="Entardecer em Londres com Big Ben, Palácio de Westminster, London Eye, Rio Tâmisa, bandeira do Reino Unido e cabine telefônica vermelha"
            className={`w-full h-full object-cover object-[center_42%] transition-opacity duration-500 ${
              imgLoaded ? 'opacity-100' : 'opacity-0'
            }`}
            decoding="async"
            loading="eager"
            onLoad={() => setImgLoaded(true)}
            onError={() => setImgFailed(true)}
            draggable={false}
          />
        )}

        {/* Measured readability scrims (top left header + lower third HUD area) */}
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-x-0 top-0 h-28 bg-gradient-to-b from-[#070d1f]/75 via-[#070d1f]/25 to-transparent"
        />
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-x-0 bottom-0 h-[52%] bg-gradient-to-t from-[#070d1f] via-[#070d1f]/78 to-transparent"
        />
      </div>

      {/* Top Left Discreet Location Label */}
      <header className="relative z-20 flex items-center justify-start px-5 sm:px-8 pt-[max(1rem,env(safe-area-inset-top))]">
        <span className="text-[11px] sm:text-xs font-semibold tracking-[0.22em] text-slate-100/95 uppercase drop-shadow-[0_2px_8px_rgba(0,0,0,0.9)]">
          LONDRES • REINO UNIDO
        </span>
      </header>

      {/* Bottom Interactive Loading Controls & "VOCÊ SABIA?" Box */}
      <main className="relative z-20 mt-auto w-full max-w-lg mx-auto px-4 sm:px-6 pb-[max(1.25rem,env(safe-area-inset-bottom))] space-y-3">
        {/* Progress Bar with Double-Decker Bus Riding Freely Above the Tip */}
        <div className="space-y-2">
          {/* Bus track + Golden Bar (space above completely clear for the bus) */}
          <div className="relative pt-9">
            {/* Moving London Double-Decker Bus anchored at the golden fill tip */}
            <div
              className="pointer-events-none absolute top-1.5 -translate-x-1/2 transition-[left] duration-100 ease-linear"
              style={{ left: busLeftStyle }}
            >
              <LondonDoubleDeckerBusSvg className="w-11 h-7 drop-shadow-[0_4px_10px_rgba(0,0,0,0.7)]" />
            </div>

            <div className="relative w-full h-3 rounded-full bg-[#091024]/85 border border-[#D4AF37]/45 overflow-hidden p-0.5 shadow-inner backdrop-blur-xs">
              <div
                className="h-full rounded-full transition-[width] duration-100 ease-linear"
                style={{
                  width: `${progress}%`,
                  background: 'linear-gradient(90deg, #9B771E 0%, #D4AF37 55%, #FFF2B8 100%)',
                  boxShadow: '0 0 14px rgba(212,175,55,0.65)',
                }}
              />
            </div>
          </div>

          {/* Status Text & Percentage Row positioned cleanly BELOW the golden bar */}
          <div className="flex items-center justify-between gap-2 px-0.5 text-xs">
            <span className="text-slate-100 font-medium truncate drop-shadow-[0_1px_4px_rgba(0,0,0,0.9)]">
              {STATUS_MESSAGES[Math.min(currentStep, STATUS_MESSAGES.length - 1)]}
            </span>
            <span className="font-mono-num font-bold text-[#F2C96B] shrink-0 tabular-nums drop-shadow-[0_1px_4px_rgba(0,0,0,0.9)]">
              {progress}%
            </span>
          </div>
        </div>

        {/* 5 Rounded Stage Indicators with Golden Icons */}
        <ol className="w-full grid grid-cols-5 gap-1.5 sm:gap-2">
          {LOADING_STEPS.map((st, idx) => {
            const Icon = st.Icon;
            const isDone = idx < currentStep || progress >= 100;
            const isActive = idx === currentStep && !isDone;
            return (
              <li
                key={st.key}
                className={`flex flex-col items-center justify-center gap-1 py-2 px-1 rounded-xl border transition-all duration-300 backdrop-blur-xs ${
                  isDone
                    ? 'border-[#F2C96B] bg-[#D4AF37]/25 text-[#FFF4C4] shadow-[0_0_14px_rgba(212,175,55,0.32)]'
                    : isActive
                    ? 'border-[#E8C966] bg-[#162850]/95 text-[#FFE596] shadow-[0_0_12px_rgba(232,201,102,0.28)] scale-[1.02]'
                    : 'border-[#D4AF37]/30 bg-[#0B132B]/72 text-slate-300/75'
                }`}
              >
                <Icon
                  className={`w-4 h-4 sm:w-[18px] sm:h-[18px] transition-colors ${
                    isDone
                      ? 'text-[#FFE58F]'
                      : isActive
                      ? 'text-[#F2C96B]'
                      : 'text-[#D4AF37]/55'
                  }`}
                  strokeWidth={1.9}
                />
                <span className="text-[10px] sm:text-[11px] font-semibold tracking-tight leading-none truncate max-w-full">
                  {st.label}
                </span>
              </li>
            );
          })}
        </ol>

        {/* Bottom "VOCÊ SABIA?" Card with Circular Golden Info Icon + Big Ben Silhouette */}
        <div className="relative overflow-hidden w-full p-3.5 sm:p-4 rounded-xl bg-[#0C152E]/88 border border-[#D4AF37]/45 text-left flex items-start gap-3 shadow-2xl backdrop-blur-md">
          <div className="relative z-10 w-8 h-8 rounded-full bg-[#D4AF37]/15 border border-[#D4AF37]/65 text-[#E8C966] flex items-center justify-center shrink-0 mt-0.5">
            <Info className="w-4 h-4" strokeWidth={2} />
          </div>

          <div className="relative z-10 min-w-0 pr-10 sm:pr-12">
            <div className="text-[10px] sm:text-[11px] font-bold tracking-[0.18em] text-[#E8C966] uppercase">
              VOCÊ SABIA?
            </div>
            <p className="mt-1 text-xs sm:text-[13px] leading-relaxed text-white/95">
              {currentTrivia}
            </p>
          </div>

          {/* Subtle Big Ben Silhouette on the Right Corner */}
          <BigBenSilhouetteSvg className="pointer-events-none absolute -bottom-1 right-2 w-12 h-20 text-[#D4AF37]/20" />
        </div>

        {showBypassAction && onReload && (
          <div className="w-full flex items-center justify-center pt-1">
            <button
              type="button"
              onClick={onReload}
              className="px-4 py-1.5 rounded-full bg-white/10 hover:bg-white/20 border border-white/25 text-xs font-semibold text-white backdrop-blur-xs transition-colors"
            >
              Recarregar
            </button>
          </div>
        )}
      </main>
    </div>
  );
}
