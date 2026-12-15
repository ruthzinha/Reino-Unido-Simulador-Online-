import React, { useEffect, useState } from 'react';
import { UK_ASSETS, UK_TRIVIA, getUkSeasonMode } from '../data/ukData';
import { CrownSvg, NewYearFireworksSvg, UnionJackSvg } from './UkSymbols';

interface ChristmasLoadingScreenProps {
  stepIndex: number; // 0..4
  ready: boolean;
  christmasMode?: boolean;
}

const STEPS = [
  { key: 'servidor', label: 'Servidor' },
  { key: 'coroa', label: 'Coroa' },
  { key: 'parlamento', label: 'Parlamento' },
  { key: 'cidadaos', label: 'Cidadãos' },
  { key: 'pronto', label: 'Pronto' },
];

const SNOW_FLAKES = Array.from({ length: 28 }, (_, i) => ({
  id: i,
  left: `${(i * 3.7 + (i % 4) * 2.1) % 98}%`,
  size: 3 + (i % 4) * 2,
  duration: `${7 + (i % 5) * 1.5}s`,
  delay: `${(i % 7) * -1.1}s`,
  opacity: 0.35 + (i % 4) * 0.15,
}));

export function ChristmasLoadingScreen({ stepIndex, ready, christmasMode = true }: ChristmasLoadingScreenProps) {
  const [progress, setProgress] = useState(2);
  const [triviaIndex, setTriviaIndex] = useState(() => Math.floor(Math.random() * UK_TRIVIA.length));
  const [heroError, setHeroError] = useState(false);

  const seasonMode = getUkSeasonMode(christmasMode);
  const isNewYear = seasonMode === 'new_year';

  useEffect(() => {
    const id = setInterval(() => {
      setTriviaIndex((prev) => (prev + 1) % UK_TRIVIA.length);
    }, 6200);
    return () => clearInterval(id);
  }, []);

  useEffect(() => {
    const target = ready ? 100 : Math.min(96, 18 + stepIndex * 20);
    const timer = setInterval(() => {
      setProgress((prev) => {
        if (prev >= target) return prev;
        return Math.min(target, prev + 1);
      });
    }, 140);
    return () => clearInterval(timer);
  }, [stepIndex, ready]);

  const statusMessages = isNewYear
    ? [
        'Preparando os fogos do Big Ben e Rio Tâmisa…',
        'Conectando aos registros da Família Real Britânica…',
        'Organizando Parlamento de Westminster e Regiões do Reino…',
        'Sincronizando Comissão Eleitoral, Suprema Corte e Universidades…',
        'Feliz Ano Novo no Reino Unido · Tudo pronto!',
      ]
    : [
        'Acendendo as luzes de Westminster…',
        'Conectando aos registros da Família Real…',
        'Preparando a Câmara dos Comuns (11 assentos) e os Lordes (9 assentos)…',
        'Sincronizando Banco da Inglaterra, Suprema Corte e Eleições…',
        'Reino Unido pronto para começar!',
      ];

  return (
    <div
      className="fixed inset-0 z-50 flex flex-col items-center justify-center px-4 py-6 overflow-y-auto select-none text-[#F4F7FC]"
      style={{
        background: isNewYear
          ? 'radial-gradient(85% 55% at 50% 10%, #24468E 0%, transparent 65%), radial-gradient(65% 50% at 95% 95%, rgba(232,184,75,0.28), transparent 70%), radial-gradient(65% 50% at 5% 95%, rgba(56,189,248,0.22), transparent 70%), #071226'
          : 'radial-gradient(85% 55% at 50% 10%, #1D4488 0%, transparent 65%), radial-gradient(65% 50% at 95% 95%, rgba(200,16,46,0.34), transparent 70%), radial-gradient(65% 50% at 5% 95%, rgba(16,118,74,0.32), transparent 70%), #08142B',
      }}
    >
      {/* Gentle Winter Snowfall or New Year Sparkles */}
      <div className="fixed inset-0 pointer-events-none overflow-hidden" aria-hidden="true">
        {SNOW_FLAKES.map((flake, idx) => (
          <span
            key={flake.id}
            className="absolute top-0 rounded-full"
            style={{
              left: flake.left,
              width: `${flake.size}px`,
              height: `${flake.size}px`,
              backgroundColor: isNewYear
                ? idx % 3 === 0
                  ? '#FDE68A'
                  : idx % 3 === 1
                  ? '#38BDF8'
                  : '#FFFFFF'
                : '#FFFFFF',
              opacity: flake.opacity,
              animation: `ldSnow ${flake.duration} linear ${flake.delay} infinite`,
            }}
          />
        ))}
      </div>

      {/* Main Centered Royal Card */}
      <div className="relative z-10 w-full max-w-md flex flex-col items-center text-center">
        <div className="relative w-full rounded-2xl overflow-hidden border-2 border-[#E8B84B]/60 shadow-[0_24px_60px_-12px_rgba(0,0,0,0.65)] bg-[#0E2042]">
          {/* Seasonal Top Ribbon */}
          <div
            className={`px-4 py-2 flex items-center justify-between text-[11px] font-semibold tracking-wider text-white uppercase ${
              isNewYear
                ? 'bg-gradient-to-r from-[#012169] via-[#B47D12] to-[#012169]'
                : seasonMode === 'christmas'
                ? 'bg-gradient-to-r from-[#012169] via-[#C8102E] to-[#012169]'
                : 'bg-gradient-to-r from-[#012169] via-[#1B3A7A] to-[#012169]'
            }`}
          >
            <span className="flex items-center gap-1.5">
              <UnionJackSvg className="w-5 h-3" />
              <span>
                {isNewYear
                  ? 'Londres · Edição de Ano Novo'
                  : seasonMode === 'christmas'
                  ? 'Londres · Edição de Natal'
                  : 'Londres · Reino Unido'}
              </span>
            </span>
            <span className="flex items-center gap-1 text-[#FFE08A]">
              {isNewYear ? <NewYearFireworksSvg className="w-4 h-4" /> : <CrownSvg className="w-3.5 h-3.5" />}
              <span>{isNewYear ? 'Big Ben · Ano Novo Real' : 'Coroa Britânica'}</span>
            </span>
          </div>

          <div className="relative aspect-[4/3] w-full bg-[#0B1A33]">
            {!heroError ? (
              <img
                src={isNewYear ? UK_ASSETS.westminster : UK_ASSETS.christmasLoadingHero}
                alt={
                  isNewYear
                    ? 'Palácio de Westminster e Big Ben iluminados para o Ano Novo no Reino Unido'
                    : 'Big Ben, Bandeira do Reino Unido e Coroa Real'
                }
                referrerPolicy="no-referrer"
                onError={() => setHeroError(true)}
                className="w-full h-full object-cover"
              />
            ) : (
              <div className="w-full h-full flex flex-col items-center justify-center gap-3 p-6 bg-gradient-to-br from-[#012169] via-[#122B59] to-[#7C0D1F]">
                <CrownSvg className="w-14 h-14" />
                <UnionJackSvg className="w-16 h-10" />
              </div>
            )}
            <div className="absolute inset-0 bg-gradient-to-t from-[#08142B] via-[#08142B]/25 to-transparent" />
            <div className="absolute inset-x-0 bottom-0 p-4 text-left flex items-end justify-between gap-3">
              <div>
                <div className="text-[11px] font-semibold uppercase tracking-[0.18em] text-[#F2C96B]">
                  {isNewYear ? 'Ano Novo Britânico · União & Regiões' : 'Simulador Político Multijogador'}
                </div>
                <h1 className="font-display text-3xl sm:text-4xl font-bold text-white leading-none mt-1">
                  Reino Unido
                </h1>
              </div>
              <div className="w-11 h-11 rounded-xl bg-[#08142B]/80 border border-[#E8B84B]/50 flex items-center justify-center shrink-0">
                {isNewYear ? <NewYearFireworksSvg className="w-7 h-7" /> : <CrownSvg className="w-7 h-7" />}
              </div>
            </div>
          </div>
        </div>

        {/* Progress Bar */}
        <div className="w-full mt-5 space-y-2.5">
          <div className="flex items-center justify-between text-xs">
            <span className="text-[#DCE6F5] font-medium text-left">
              {statusMessages[Math.min(stepIndex, statusMessages.length - 1)]}
            </span>
            <span className="font-mono-num font-bold text-[#F2C96B] shrink-0 ml-2">
              {progress}%
            </span>
          </div>

          <div className="relative w-full h-3 rounded-full bg-white/12 border border-white/15 overflow-hidden p-0.5">
            <div
              className="h-full rounded-full transition-all duration-150"
              style={{
                width: `${progress}%`,
                background: isNewYear
                  ? 'linear-gradient(90deg, #1D4ED8 0%, #FDE68A 55%, #F59E0B 100%)'
                  : 'linear-gradient(90deg, #C8102E 0%, #E8B84B 50%, #1E9E63 100%)',
              }}
            />
          </div>
        </div>

        {/* 5 Institutional Step Pills */}
        <ol className="w-full grid grid-cols-5 gap-1.5 mt-4 text-[11px]">
          {STEPS.map((st, idx) => {
            const done = idx < stepIndex || ready;
            const active = idx === stepIndex && !ready;
            return (
              <li
                key={st.key}
                className={`py-1.5 px-1 rounded-lg border text-center transition-colors ${
                  done
                    ? 'border-emerald-400/45 bg-emerald-500/20 text-emerald-100 font-medium'
                    : active
                    ? 'border-[#E8B84B]/75 bg-[#E8B84B]/20 text-[#FFE29A] font-semibold'
                    : 'border-white/10 bg-white/5 text-white/45'
                }`}
              >
                {st.label}
              </li>
            );
          })}
        </ol>

        {/* UK Constitutional Fact Box */}
        <div className="w-full mt-4 p-3.5 rounded-xl bg-white/10 border border-white/15 text-left backdrop-blur-xs">
          <div className="text-[11px] font-bold tracking-wider text-[#F2C96B]">VOCÊ SABIA?</div>
          <p className="mt-1 text-xs leading-relaxed text-[#E4ECF9]">{UK_TRIVIA[triviaIndex]}</p>
        </div>
      </div>

      <div className="relative z-10 mt-5 text-[11px] text-[#9BB0D1] flex items-center gap-2">
        <UnionJackSvg className="w-4 h-2.5" />
        <span>Reino Unido · Coroa Britânica, Parlamento de Westminster e Regiões do Reino</span>
      </div>
    </div>
  );
}

