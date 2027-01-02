import React, { useMemo, useState } from 'react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import {
  Award,
  Ban,
  Briefcase,
  Building2,
  CalendarDays,
  ChevronDown,
  ChevronUp,
  Crown,
  GraduationCap,
  HelpCircle,
  Home,
  Landmark,
  Receipt,
  Table2,
  TrendingDown,
  TrendingUp,
  Users,
} from 'lucide-react';
import { formatGBP, getTaxRates, type NationId } from '../data/ukData';
import type {
  BankTransaction,
  Citizen,
  Company,
  OpenContract,
  PropertyRentalListing,
  WorldState,
} from '../types/game';
import {
  computeUkValueAddedGdp,
  type GdpComponentKey,
} from '../utils/gdpCalculator';
import { GdpMethodologyModal } from './GdpMethodologyModal';

interface GdpRegionsPanelProps {
  world: WorldState;
  citizens: Citizen[];
  companies: Company[];
  propertyRentals?: PropertyRentalListing[];
  treasuryTransactions?: BankTransaction[];
  openContracts?: OpenContract[];
}

function formatCompactGBP(val: number): string {
  const abs = Math.abs(val);
  const sign = val < 0 ? '-' : '';
  if (abs >= 1_000_000) return `${sign}£${(abs / 1_000_000).toFixed(1)}M`;
  if (abs >= 1_000) return `${sign}£${Math.round(abs / 1_000)}k`;
  return `${sign}£${Math.round(abs)}`;
}

function formatFullGBP(val: number): string {
  const rounded = Math.round(val);
  const sign = rounded < 0 ? '-' : '';
  return `${sign}£${Math.abs(rounded).toLocaleString('pt-BR')}`;
}

function formatDeltaPct(pct: number): string {
  const sign = pct > 0 ? '+' : '';
  if (Math.abs(pct) > 0 && Math.abs(pct) < 0.01) {
    return `${sign}${pct.toFixed(4).replace('.', ',')}%`;
  }
  return `${sign}${pct.toFixed(2).replace('.', ',')}%`;
}

const RANK_MEDAL_STYLE = [
  'bg-gradient-to-br from-[#f3d479] via-[#d4af37] to-[#8a6a12] text-[#0a1633] border-amber-200/80',
  'bg-gradient-to-br from-slate-200 via-slate-300 to-slate-500 text-[#0a1633] border-slate-200/60',
  'bg-gradient-to-br from-amber-600 via-amber-700 to-amber-900 text-amber-50 border-amber-400/50',
  'bg-[#1e293b] text-slate-200 border-blue-400/30',
];

const NATION_BAR_COLORS: Record<NationId, string> = {
  england: '#38bdf8',
  scotland: '#60a5fa',
  wales: '#10b981',
  northern_ireland: '#d4af37',
};

const COMPONENT_ICONS: Record<GdpComponentKey, React.FC<{ className?: string }>> = {
  S: Users,
  L: Building2,
  B: Landmark,
  I: Home,
  E: GraduationCap,
};

export function GdpRegionsPanel({
  world,
  citizens,
  companies,
  propertyRentals = [],
  treasuryTransactions = [],
  openContracts = [],
}: GdpRegionsPanelProps) {
  const [showTable, setShowTable] = useState(false);
  const [methodologyOpen, setMethodologyOpen] = useState(false);
  const [showExclusionsDetail, setShowExclusionsDetail] = useState(false);
  const [seriesMode, setSeriesMode] = useState<'new_series' | 'legacy_preview'>('new_series');

  const taxRates = useMemo(() => getTaxRates(world.taxRates), [world.taxRates]);

  const gdp = useMemo(
    () =>
      computeUkValueAddedGdp({
        world,
        citizens,
        companies,
        propertyRentals,
        transactions: treasuryTransactions,
        openContracts,
        includeLegacy: seriesMode === 'legacy_preview',
      }),
    [world, citizens, companies, propertyRentals, treasuryTransactions, openContracts, seriesMode]
  );

  const seriesStartLabel = useMemo(
    () =>
      new Date(gdp.seriesStartedAt).toLocaleDateString('pt-BR', {
        day: '2-digit',
        month: '2-digit',
        year: 'numeric',
      }),
    [gdp.seriesStartedAt]
  );

  const gdpGrowth = Number(world.gdpGrowth) || 0;

  return (
    <div className="space-y-4">
      {/* 1. PAINEL PRINCIPAL: PIB REAL PELO VALOR ADICIONADO (S + L + B + I + E) */}
      <div className="rounded-2xl bg-[#0D1A3A] border border-[#D4AF37]/40 p-4 sm:p-5 space-y-5 shadow-lg">
        {/* Topo Institucional */}
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div className="space-y-1.5 min-w-0">
            <div className="flex flex-wrap items-center gap-2 text-[11px] font-bold uppercase tracking-[0.14em] text-[#F2C96B]">
              <Crown className="w-4 h-4 text-[#D4AF37] shrink-0" />
              <span>PIB do Reino Unido · Valor Adicionado</span>
              <span aria-hidden="true" className="text-slate-500">·</span>
              <span className="text-slate-300 font-semibold normal-case tracking-normal">
                Mandato #{world.cycle}
              </span>
            </div>

            <div className="flex flex-wrap items-baseline gap-3">
              <div className="font-display text-3xl sm:text-4xl font-bold text-white font-mono-num tabular-nums">
                {formatGBP(gdp.mandateGdpGBP)}
              </div>
              <span
                className={`px-2 py-0.5 rounded-md text-[11px] font-bold font-mono-num inline-flex items-center gap-1 border ${
                  gdpGrowth >= 0
                    ? 'bg-emerald-500/15 border-emerald-400/35 text-emerald-300'
                    : 'bg-rose-500/15 border-rose-400/35 text-rose-300'
                }`}
              >
                {gdpGrowth >= 0 ? (
                  <TrendingUp className="w-3.5 h-3.5" />
                ) : (
                  <TrendingDown className="w-3.5 h-3.5" />
                )}
                <span>
                  {gdpGrowth >= 0 ? '+' : ''}
                  {gdpGrowth.toFixed(1)}%
                </span>
              </span>
            </div>

            <p className="text-xs text-slate-300">
              Cálculo oficial: <strong className="text-[#F5D77A] font-mono-num">PIB = S + L + B + I + E</strong>{' '}
              · {seriesMode === 'new_series'
                ? `Nova série iniciada em ${seriesStartLabel} (${gdp.seriesDaysElapsed} dia(s) de apuração).`
                : 'Visualização de referência reclassificando todo o histórico anterior.'}
            </p>
          </div>

          {/* Ações Institucionais: Como o PIB é calculado? + Seletor de Série */}
          <div className="flex flex-wrap items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => setMethodologyOpen(true)}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-[#D4AF37]/15 hover:bg-[#D4AF37]/25 border border-[#D4AF37]/55 text-[#F5D77A] text-xs font-bold whitespace-nowrap transition-colors"
            >
              <HelpCircle className="w-3.5 h-3.5 shrink-0" />
              <span>Como o PIB é calculado?</span>
            </button>
          </div>
        </div>

        {/* Alternador discreto entre Nova Série Oficial e Referência Histórica */}
        <div className="flex flex-wrap items-center justify-between gap-2 pt-3 border-t border-white/10">
          <div className="inline-flex items-center gap-1 p-1 rounded-lg bg-[#08122b] border border-white/10">
            <button
              type="button"
              onClick={() => setSeriesMode('new_series')}
              className={`px-3 py-1.5 rounded-md text-[11px] font-bold transition-colors whitespace-nowrap ${
                seriesMode === 'new_series'
                  ? 'bg-[#D4AF37] text-[#0A1633]'
                  : 'text-slate-300 hover:text-white'
              }`}
            >
              Série Oficial (Atual)
            </button>
            <button
              type="button"
              onClick={() => setSeriesMode('legacy_preview')}
              className={`px-3 py-1.5 rounded-md text-[11px] font-bold transition-colors whitespace-nowrap ${
                seriesMode === 'legacy_preview'
                  ? 'bg-[#1e3a8a] text-white'
                  : 'text-slate-300 hover:text-white'
              }`}
            >
              Histórico Anterior (Referência)
            </button>
          </div>

          <span className="text-[11px] text-slate-400 font-mono-num tabular-nums">
            {gdp.countedRecordsCount} registro(s) produtivo(s) · {gdp.activeCitizensCount} cidadão(ãos) ativo(s)
          </span>
        </div>

        {/* 4 Indicadores Principais do Mandato */}
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-2.5">
          <div className="rounded-xl bg-[#112046] border border-[#D4AF37]/30 px-3.5 py-3 space-y-1">
            <div className="text-[10px] font-bold uppercase tracking-wider text-[#F2C96B]">
              PIB do Mandato Atual
            </div>
            <div className="font-display text-lg sm:text-xl font-bold text-white font-mono-num tabular-nums">
              {formatGBP(gdp.mandateGdpGBP)}
            </div>
            <div className="text-[10px] text-slate-400">
              Mandato #{world.cycle} · S+L+B+I+E
            </div>
          </div>

          <div className="rounded-xl bg-[#112046] border border-sky-400/25 px-3.5 py-3 space-y-1">
            <div className="text-[10px] font-bold uppercase tracking-wider text-sky-300 flex items-center gap-1">
              <CalendarDays className="w-3 h-3 shrink-0" />
              <span>PIB Diário (Hoje)</span>
            </div>
            <div className="font-display text-lg sm:text-xl font-bold text-white font-mono-num tabular-nums">
              {formatGBP(gdp.dailyGdpGBP)}
            </div>
            <div className="text-[10px] text-slate-400">
              Valor adicionado no dia
            </div>
          </div>

          <div className="rounded-xl bg-[#112046] border border-emerald-400/25 px-3.5 py-3 space-y-1">
            <div className="text-[10px] font-bold uppercase tracking-wider text-emerald-300">
              Média Diária do Mandato
            </div>
            <div className="font-display text-lg sm:text-xl font-bold text-white font-mono-num tabular-nums">
              {formatGBP(gdp.dailyAverageGBP)}
            </div>
            <div className="text-[10px] text-slate-400">
              Base: {gdp.seriesDaysElapsed} dia(s)
            </div>
          </div>

          <div className="rounded-xl bg-[#112046] border border-amber-400/25 px-3.5 py-3 space-y-1">
            <div className="text-[10px] font-bold uppercase tracking-wider text-amber-300 flex items-center gap-1">
              <Users className="w-3 h-3 shrink-0" />
              <span>PIB per Capita</span>
            </div>
            <div className="font-display text-lg sm:text-xl font-bold text-[#F5D77A] font-mono-num tabular-nums">
              {formatGBP(gdp.perCapitaGBP)}
            </div>
            <div className="text-[10px] text-slate-400">
              ÷ {gdp.activeCitizensCount} cidadão(ãos) ativo(s)
            </div>
          </div>
        </div>

        {/* Barra de Composição Percentual (S, L, B, I, E) */}
        <div className="space-y-3 pt-3 border-t border-white/10">
          <div className="flex items-center justify-between text-[11px] font-bold uppercase tracking-wider text-slate-300">
            <span>Composição do PIB (Peso Percentual: S · L · B · I · E)</span>
            <span className="font-mono-num text-[#F2C96B]">
              {gdp.mandateGdpGBP > 0 ? '100,0%' : '0,0%'}
            </span>
          </div>

          <div className="h-4 w-full rounded-full overflow-hidden flex bg-[#08122b] border border-white/10">
            {gdp.mandateGdpGBP > 0 ? (
              gdp.componentsMeta.map((comp) => {
                if (comp.sharePct <= 0) return null;
                return (
                  <div
                    key={comp.key}
                    title={`${comp.key} · ${comp.label}: ${formatGBP(comp.valueGBP)} (${comp.sharePct.toFixed(1)}%)`}
                    style={{ width: `${comp.sharePct}%`, backgroundColor: comp.color }}
                    className="h-full transition-all duration-300"
                  />
                );
              })
            ) : (
              <div className="h-full w-full bg-slate-800/70 flex items-center justify-center text-[10px] text-slate-400">
                Aguardando novos registros produtivos na série
              </div>
            )}
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-2 text-xs">
            {gdp.componentsMeta.map((comp) => {
              const Icon = COMPONENT_ICONS[comp.key];
              return (
                <div
                  key={comp.key}
                  className="p-2.5 rounded-xl bg-[#112046] border border-white/10 flex flex-col justify-between gap-2"
                >
                  <div className="flex items-center justify-between gap-1.5">
                    <div className="flex items-center gap-1.5 min-w-0">
                      <span
                        className="w-5 h-5 rounded-md text-[11px] font-display font-bold text-[#0A1633] flex items-center justify-center shrink-0"
                        style={{ backgroundColor: comp.color }}
                      >
                        {comp.key}
                      </span>
                      <span className="text-[11px] font-semibold text-slate-100 truncate">
                        {comp.label}
                      </span>
                    </div>
                    <Icon className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                  </div>
                  <div className="flex items-baseline justify-between font-mono-num tabular-nums pt-1 border-t border-white/5">
                    <span className="text-xs font-bold text-white">
                      {formatCompactGBP(comp.valueGBP)}
                    </span>
                    <span className="text-[11px] font-bold" style={{ color: comp.color }}>
                      {comp.sharePct.toFixed(1).replace('.', ',')}%
                    </span>
                  </div>
                </div>
              );
            })}
          </div>
        </div>

        {/* Estado informativo quando a nova série ainda está começando */}
        {seriesMode === 'new_series' && !gdp.hasNewSeriesActivity && (
          <div className="rounded-xl bg-[#08122b]/90 border border-[#D4AF37]/30 px-4 py-3 text-xs text-slate-300 flex flex-wrap items-center justify-between gap-3">
            <div className="min-w-0">
              <strong className="text-[#F5D77A] block">
                Nova série oficial do Valor Adicionado iniciada em {seriesStartLabel}
              </strong>
              <span>
                Os salários, lucros de empresas, juros/taxas bancárias, aluguéis/imóveis novos e mensalidades registrados a partir de agora aparecerão aqui automaticamente.
              </span>
            </div>
            {gdp.legacyTransactionsCount > 0 && (
              <button
                type="button"
                onClick={() => setSeriesMode('legacy_preview')}
                className="px-3 py-1.5 rounded-lg bg-[#172554] hover:bg-[#1e3a8a] border border-[#D4AF37]/40 text-[#F5D77A] text-[11px] font-bold whitespace-nowrap"
              >
                Ver {gdp.legacyTransactionsCount} registro(s) anterior(es)
              </button>
            )}
          </div>
        )}

        {/* Faixa Auditável de Exclusões Obrigatórias */}
        <div className="rounded-xl bg-[#08122b]/80 border border-rose-400/20 px-3.5 py-2.5 space-y-2">
          <button
            type="button"
            onClick={() => setShowExclusionsDetail((v) => !v)}
            className="w-full flex items-center justify-between gap-2 text-left text-[11px]"
          >
            <div className="flex items-center gap-2 text-rose-200 font-semibold min-w-0">
              <Ban className="w-3.5 h-3.5 text-rose-400 shrink-0" />
              <span className="truncate">
                Operações excluídas do cálculo (não geram Valor Adicionado):{' '}
                <strong className="font-mono-num text-white">
                  {formatGBP(gdp.excluded.totalExcludedGBP)}
                </strong>
              </span>
            </div>
            <span className="text-slate-400 inline-flex items-center gap-1 shrink-0">
              <span>{gdp.excluded.count} op.</span>
              {showExclusionsDetail ? <ChevronUp className="w-3.5 h-3.5" /> : <ChevronDown className="w-3.5 h-3.5" />}
            </span>
          </button>

          {showExclusionsDetail && (
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 pt-2 border-t border-white/10 text-[11px] font-mono-num">
              <div className="text-slate-300">
                <div className="text-[10px] text-slate-400 font-sans">Transferências / Doações</div>
                <strong className="text-white">{formatGBP(gdp.excluded.transfersGBP)}</strong>
              </div>
              <div className="text-slate-300">
                <div className="text-[10px] text-slate-400 font-sans">Auxílios / Subsídios</div>
                <strong className="text-white">{formatGBP(gdp.excluded.grantsAndAidGBP)}</strong>
              </div>
              <div className="text-slate-300">
                <div className="text-[10px] text-slate-400 font-sans">Prêmios da Loteria</div>
                <strong className="text-white">{formatGBP(gdp.excluded.lotteryPrizesGBP)}</strong>
              </div>
              <div className="text-slate-300">
                <div className="text-[10px] text-slate-400 font-sans">Principal de Empréstimos</div>
                <strong className="text-white">{formatGBP(gdp.excluded.loanPrincipalsGBP)}</strong>
              </div>
            </div>
          )}
        </div>

        {/* Gráfico Empilhado Diário do PIB (30 dias — S, L, B, I, E) */}
        <div className="rounded-xl bg-[#112046] border border-blue-400/20 p-3.5 space-y-2.5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <div className="text-xs font-bold text-white">
                Evolução Diária do PIB por Componente (30 dias)
              </div>
              <div className="text-[10px] text-slate-400">
                Cada barra soma estritamente S + L + B + I + E do dia
              </div>
            </div>
            <div className="flex flex-wrap items-center gap-2.5 text-[10px] text-slate-300">
              {gdp.componentsMeta.map((comp) => (
                <span key={comp.key} className="inline-flex items-center gap-1">
                  <span
                    className="w-2.5 h-2.5 rounded-sm"
                    style={{ backgroundColor: comp.color }}
                  />
                  <span>{comp.key}</span>
                </span>
              ))}
            </div>
          </div>

          <div className="h-[235px] w-full">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart
                data={gdp.dailySeries}
                margin={{ top: 10, right: 8, left: 0, bottom: 0 }}
              >
                <CartesianGrid stroke="rgba(148,163,184,0.14)" strokeDasharray="2 4" vertical={false} />
                <XAxis
                  dataKey="label"
                  tick={{ fill: '#94a3b8', fontSize: 10, fontFamily: 'IBM Plex Mono, monospace' }}
                  axisLine={false}
                  tickLine={false}
                  minTickGap={18}
                />
                <YAxis
                  domain={[0, 'auto']}
                  tickFormatter={formatCompactGBP}
                  tick={{ fill: '#cbd5e1', fontSize: 10, fontFamily: 'IBM Plex Mono, monospace' }}
                  axisLine={false}
                  tickLine={false}
                  width={56}
                />
                <Tooltip
                  cursor={{ fill: 'rgba(212,175,55,0.08)' }}
                  content={({ active, payload }) => {
                    if (!active || !payload?.length) return null;
                    const pt = payload[0].payload as (typeof gdp.dailySeries)[number];
                    return (
                      <div className="rounded-xl bg-[#0A1633]/96 border border-[#D4AF37]/75 px-3 py-2.5 shadow-2xl text-xs space-y-1.5">
                        <div className="text-[10px] font-semibold text-[#F2C96B]">{pt.fullDate}</div>
                        <div className="flex items-baseline justify-between gap-3">
                          <span className="font-mono-num font-bold text-white text-sm">
                            {formatFullGBP(pt.total)}
                          </span>
                          <span className="text-[10px] font-mono-num text-slate-300">
                            {formatDeltaPct(pt.deltaPct)}
                          </span>
                        </div>
                        <div className="pt-1 border-t border-white/10 space-y-0.5 text-[10px] font-mono-num">
                          <div className="flex justify-between gap-4">
                            <span className="text-emerald-300">S · Salários:</span>
                            <span className="text-white">{formatFullGBP(pt.S)}</span>
                          </div>
                          <div className="flex justify-between gap-4">
                            <span className="text-sky-300">L · Lucro Emp.:</span>
                            <span className="text-white">{formatFullGBP(pt.L)}</span>
                          </div>
                          <div className="flex justify-between gap-4">
                            <span className="text-violet-300">B · Bancos:</span>
                            <span className="text-white">{formatFullGBP(pt.B)}</span>
                          </div>
                          <div className="flex justify-between gap-4">
                            <span className="text-amber-300">I · Imóveis:</span>
                            <span className="text-white">{formatFullGBP(pt.I)}</span>
                          </div>
                          <div className="flex justify-between gap-4">
                            <span className="text-rose-300">E · Ensino:</span>
                            <span className="text-white">{formatFullGBP(pt.E)}</span>
                          </div>
                        </div>
                      </div>
                    );
                  }}
                />
                <Bar dataKey="S" stackId="gdp" fill="#10b981" maxBarSize={24} />
                <Bar dataKey="L" stackId="gdp" fill="#38bdf8" maxBarSize={24} />
                <Bar dataKey="B" stackId="gdp" fill="#a78bfa" maxBarSize={24} />
                <Bar dataKey="I" stackId="gdp" fill="#f59e0b" maxBarSize={24} />
                <Bar dataKey="E" stackId="gdp" fill="#f43f5e" radius={[4, 4, 0, 0]} maxBarSize={24} />
              </BarChart>
            </ResponsiveContainer>
          </div>

          <div className="flex justify-end pt-1">
            <button
              type="button"
              onClick={() => setShowTable((prev) => !prev)}
              className="px-3 py-1.5 rounded-lg bg-[#0D1A3A] hover:bg-[#1e3a8a]/70 border border-[#D4AF37]/30 text-[11px] font-semibold text-slate-200 inline-flex items-center gap-1.5 transition-colors"
            >
              <Table2 className="w-3.5 h-3.5 text-[#D4AF37]" />
              <span>{showTable ? 'Ocultar tabela detalhada' : 'Ver tabela detalhada'}</span>
              {showTable ? <ChevronUp className="w-3.5 h-3.5" /> : <ChevronDown className="w-3.5 h-3.5" />}
            </button>
          </div>

          {showTable && (
            <div className="pt-2 border-t border-white/10 overflow-x-auto max-h-64 overflow-y-auto">
              <table className="w-full text-[11px] font-mono-num tabular-nums">
                <thead className="sticky top-0 bg-[#0D1A3A] text-slate-300">
                  <tr>
                    <th className="text-left px-2 py-2 font-sans font-semibold">Data</th>
                    <th className="text-right px-2 py-2 font-sans font-semibold text-emerald-300">S</th>
                    <th className="text-right px-2 py-2 font-sans font-semibold text-sky-300">L</th>
                    <th className="text-right px-2 py-2 font-sans font-semibold text-violet-300">B</th>
                    <th className="text-right px-2 py-2 font-sans font-semibold text-amber-300">I</th>
                    <th className="text-right px-2 py-2 font-sans font-semibold text-rose-300">E</th>
                    <th className="text-right px-2 py-2 font-sans font-semibold text-[#F5D77A]">Total (£)</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-white/5">
                  {[...gdp.dailySeries].reverse().map((row) => (
                    <tr key={row.key} className="hover:bg-white/[0.04]">
                      <td className="px-2 py-1.5 text-slate-200 whitespace-nowrap">{row.fullDate}</td>
                      <td className="px-2 py-1.5 text-right text-emerald-300 whitespace-nowrap">{formatGBP(row.S)}</td>
                      <td className="px-2 py-1.5 text-right text-sky-300 whitespace-nowrap">{formatGBP(row.L)}</td>
                      <td className="px-2 py-1.5 text-right text-violet-300 whitespace-nowrap">{formatGBP(row.B)}</td>
                      <td className="px-2 py-1.5 text-right text-amber-300 whitespace-nowrap">{formatGBP(row.I)}</td>
                      <td className="px-2 py-1.5 text-right text-rose-300 whitespace-nowrap">{formatGBP(row.E)}</td>
                      <td className="px-2 py-1.5 text-right font-bold text-[#F5D77A] whitespace-nowrap">{formatGBP(row.total)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      </div>

      {/* 2. RANKING DO PIB REGIONAL (VALOR ADICIONADO POR NAÇÃO) */}
      <div className="rounded-2xl bg-[#0D1A3A] border border-blue-400/25 p-4 sm:p-5 space-y-4 shadow-md">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <Award className="w-5 h-5 text-[#D4AF37] shrink-0" />
            <div>
              <h3 className="font-display text-base sm:text-lg font-bold text-white">
                Ranking do PIB por Nações &amp; Regiões
              </h3>
              <p className="text-[11px] text-slate-300">
                Valor adicionado regional (S + L + B + I + E) sem somar saldo em caixa ou transferências.
              </p>
            </div>
          </div>
          <div className="px-3 py-1 rounded-xl bg-[#112046] border border-[#D4AF37]/30 text-[11px] font-mono-num text-[#F5D77A]">
            Total Regional: <strong>{formatGBP(gdp.totalRegionalGdpGBP)}</strong>
          </div>
        </div>

        <div className="space-y-3">
          {gdp.nationRanking.map((item, idx) => {
            const medalCls = RANK_MEDAL_STYLE[idx] || RANK_MEDAL_STYLE[3];
            const barColor = NATION_BAR_COLORS[item.id];
            return (
              <div
                key={item.id}
                className="rounded-2xl bg-[#112046] border border-white/10 p-4 space-y-3 hover:border-[#D4AF37]/40 transition-colors"
              >
                <div className="flex items-center justify-between gap-3">
                  <div className="flex items-center gap-3 min-w-0">
                    <div
                      className={`w-10 h-10 rounded-xl border font-display font-extrabold text-sm flex items-center justify-center shrink-0 shadow-sm font-mono-num ${medalCls}`}
                    >
                      {item.rank}º
                    </div>
                    <div className="min-w-0">
                      <div className="font-display text-sm sm:text-base font-bold text-white leading-snug break-words">
                        {item.name}
                      </div>
                      <div className="text-[11px] text-slate-400">
                        Capital: {item.capital} · {item.citizensCount} cidadão(ãos) ativo(s) · per capita:{' '}
                        <strong className="text-slate-200 font-mono-num">{formatGBP(item.perCapitaGBP)}</strong>
                      </div>
                    </div>
                  </div>
                  <div className="text-right shrink-0">
                    <div className="font-display text-lg sm:text-xl font-bold text-white font-mono-num tabular-nums">
                      {formatGBP(item.gdpGBP)}
                    </div>
                    <div className="text-[11px] font-bold text-[#F2C96B] font-mono-num">
                      {item.sharePct.toFixed(1).replace('.', ',')}% do PIB
                    </div>
                  </div>
                </div>

                <div className="h-2.5 w-full rounded-full bg-[#08122b] overflow-hidden border border-white/10">
                  <div
                    style={{
                      width: `${Math.min(100, Math.max(0, item.sharePct))}%`,
                      backgroundColor: barColor,
                    }}
                    className="h-full rounded-full transition-all"
                  />
                </div>

                <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-[11px] text-slate-300 font-mono-num">
                  <span className="text-emerald-300">S: {formatCompactGBP(item.breakdown.S)}</span>
                  <span className="text-sky-300">L: {formatCompactGBP(item.breakdown.L)}</span>
                  <span className="text-violet-300">B: {formatCompactGBP(item.breakdown.B)}</span>
                  <span className="text-amber-300">I: {formatCompactGBP(item.breakdown.I)}</span>
                  <span className="text-rose-300">E: {formatCompactGBP(item.breakdown.E)}</span>
                </div>

                <div className="flex flex-wrap items-center gap-2 text-[11px] text-slate-300 pt-2 border-t border-white/5 font-mono-num">
                  <span className="inline-flex items-center gap-1 text-emerald-200">
                    <Receipt className="w-3 h-3 text-emerald-400 shrink-0" />
                    arrecadou <strong>{formatGBP(item.taxesCollectedGBP)}</strong>
                  </span>
                  <span aria-hidden="true" className="text-slate-600">·</span>
                  <span className="inline-flex items-center gap-1 text-sky-200">
                    <Building2 className="w-3 h-3 text-sky-400 shrink-0" />
                    {item.companiesCount} empresa(s)
                  </span>
                  <span aria-hidden="true" className="text-slate-600">·</span>
                  <span className="inline-flex items-center gap-1 text-blue-200">
                    <Briefcase className="w-3 h-3 text-blue-300 shrink-0" />
                    {item.jobsCount} emprego(s)
                  </span>
                  <span aria-hidden="true" className="text-slate-600">·</span>
                  <span className="text-amber-200">
                    IVA: <strong>{item.localTaxRate}%</strong>
                  </span>
                  <span aria-hidden="true" className="text-slate-600">·</span>
                  <span className="text-teal-200">
                    Corp.: <strong>{taxRates.corporateTaxPct}%</strong>
                  </span>
                </div>
              </div>
            );
          })}
        </div>
      </div>

      <GdpMethodologyModal
        open={methodologyOpen}
        onClose={() => setMethodologyOpen(false)}
        seriesStartedAt={gdp.seriesStartedAt}
        seriesCycle={world.cycle}
      />
    </div>
  );
}
