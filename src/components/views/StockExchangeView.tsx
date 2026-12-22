import React, { useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  ArrowLeft,
  Briefcase,
  Building2,
  CheckCircle2,
  Clock,
  Newspaper,
  TrendingDown,
  TrendingUp,
} from 'lucide-react';
import { formatGBP, getSectorLabel } from '../../data/ukData';
import type { Citizen, Company, GameSnapshot, WorldState } from '../../types/game';
import { openBrokerageAccount, tradeStock } from '../../services/worldService';
import {
  formatClientCountLabel,
  getInstitutionClientCount,
  isBrokerageCompany,
} from '../../utils/banking';
import { formatRelativeTime } from '../../utils/citizenOffices';

export type TelaBolsa = 'principal' | 'acoes' | 'carteira' | 'corretoras' | 'pregao';

interface StockExchangeViewProps {
  world: WorldState;
  me: Citizen;
  companies: Company[];
  sessionToken: string | null;
  onSnapshot: (snap: GameSnapshot) => void;
  onSubScreenActive?: (active: boolean) => void;
  onNotify: (msg: string) => void;
}

interface LondonMarketClock {
  isOpen: boolean;
  londonTime: string;
  weekdayLabel: string;
  statusDetail: string;
}

const WEEKDAY_PT: Record<string, string> = {
  Mon: 'Seg',
  Tue: 'Ter',
  Wed: 'Qua',
  Thu: 'Qui',
  Fri: 'Sex',
  Sat: 'Sáb',
  Sun: 'Dom',
};

function getLondonMarketClock(nowMs: number): LondonMarketClock {
  const date = new Date(nowMs);
  const parts = new Intl.DateTimeFormat('en-GB', {
    timeZone: 'Europe/London',
    weekday: 'short',
    hour: '2-digit',
    minute: '2-digit',
    hour12: false,
  }).formatToParts(date);

  const weekday = parts.find((p) => p.type === 'weekday')?.value || 'Mon';
  const hourStr = parts.find((p) => p.type === 'hour')?.value || '00';
  const minuteStr = parts.find((p) => p.type === 'minute')?.value || '00';
  const hour = Number(hourStr) % 24;
  const minute = Number(minuteStr);
  const minutesSinceMidnight = hour * 60 + minute;

  const isWeekend = weekday === 'Sat' || weekday === 'Sun';
  const isOpen = !isWeekend && minutesSinceMidnight >= 480 && minutesSinceMidnight < 990;
  const londonTime = `${String(hour).padStart(2, '0')}:${String(minute).padStart(2, '0')}`;
  const weekdayLabel = WEEKDAY_PT[weekday] || weekday;

  let statusDetail = 'Fecha às 16:30 (Londres)';
  if (!isOpen) {
    if (isWeekend) {
      statusDetail = 'Abre segunda-feira às 08:00';
    } else if (minutesSinceMidnight < 480) {
      statusDetail = 'Abre hoje às 08:00 (Londres)';
    } else if (weekday === 'Fri') {
      statusDetail = 'Abre segunda-feira às 08:00';
    } else {
      statusDetail = 'Abre amanhã às 08:00 (Londres)';
    }
  }

  return { isOpen, londonTime, weekdayLabel, statusDetail };
}

function StockLineChart({ points, height = 104 }: { points: number[]; height?: number }) {
  const safe = points.length >= 2 ? points : [points[0] || 1000, points[0] || 1000];
  const min = Math.min(...safe);
  const max = Math.max(...safe);
  const span = max - min || 1;
  const width = 360;
  const coords = safe.map((v, i) => {
    const x = (i / (safe.length - 1)) * width;
    const y = height - 10 - ((v - min) / span) * (height - 20);
    return `${x.toFixed(1)},${y.toFixed(1)}`;
  });
  const rising = safe[safe.length - 1] >= safe[0];
  const stroke = rising ? '#34D399' : '#FB7185';
  const areaPoints = `0,${height} ${coords.join(' ')} ${width},${height}`;

  return (
    <svg viewBox={`0 0 ${width} ${height}`} className="w-full overflow-visible">
      <defs>
        <linearGradient id={`lseGrad-${rising ? 'up' : 'down'}`} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor={stroke} stopOpacity="0.28" />
          <stop offset="100%" stopColor={stroke} stopOpacity="0.0" />
        </linearGradient>
      </defs>
      <polygon points={areaPoints} fill={`url(#lseGrad-${rising ? 'up' : 'down'})`} />
      <polyline
        fill="none"
        stroke={stroke}
        strokeWidth="2.5"
        strokeLinecap="round"
        strokeLinejoin="round"
        points={coords.join(' ')}
      />
    </svg>
  );
}

export function StockExchangeView({
  world,
  me,
  companies,
  sessionToken,
  onSnapshot,
  onSubScreenActive,
  onNotify,
}: StockExchangeViewProps) {
  const [telaBolsa, setTelaBolsa] = useState<TelaBolsa>('principal');
  const [expandedTickerId, setExpandedTickerId] = useState<string | null>(null);
  const [tradeQty, setTradeQty] = useState('1');
  const [sellQtyMap, setSellQtyMap] = useState<Record<string, string>>({});
  const [busy, setBusy] = useState(false);
  const [londonTick, setLondonTick] = useState(() => Date.now());

  useEffect(() => {
    const id = window.setInterval(() => setLondonTick(Date.now()), 30000);
    return () => window.clearInterval(id);
  }, []);

  useEffect(() => {
    onSubScreenActive?.(telaBolsa !== 'principal');
  }, [telaBolsa, onSubScreenActive]);

  useEffect(() => {
    return () => {
      onSubScreenActive?.(false);
    };
  }, [onSubScreenActive]);

  const marketClock = useMemo(() => getLondonMarketClock(londonTick), [londonTick]);

  const listedCompanies = useMemo(
    () => companies.filter((c) => c.authorized && Boolean(c.ipoActive)),
    [companies]
  );

  const brokerages = useMemo(
    () => companies.filter((c) => isBrokerageCompany(c)),
    [companies]
  );

  const myBrokerage = useMemo(() => {
    if (me.brokerageId) {
      const match = brokerages.find((b) => b.id === me.brokerageId);
      if (match) return match;
    }
    return brokerages.find((b) => (b.clients || []).includes(me.userId)) || null;
  }, [brokerages, me.brokerageId, me.userId]);

  const lseIndexHistory = useMemo(() => {
    if (listedCompanies.length === 0) return [1000, 1005, 1002, 1010];
    const maxLen = Math.max(4, ...listedCompanies.map((c) => (c.priceHistory || []).length));
    const series: number[] = [];
    for (let i = 0; i < maxLen; i++) {
      let sum = 0;
      for (const c of listedCompanies) {
        const hist = c.priceHistory || [];
        const pt = hist[Math.min(i, Math.max(0, hist.length - 1))];
        sum += pt ? pt.price * 8 : c.sharePriceGBP * 8;
      }
      series.push(Math.round(1000 + sum / listedCompanies.length));
    }
    return series;
  }, [listedCompanies]);

  const lseIndexNow = lseIndexHistory[lseIndexHistory.length - 1] || 1000;
  const lseIndexPrev = lseIndexHistory[Math.max(0, lseIndexHistory.length - 2)] || lseIndexNow;
  const lseIndexDelta = lseIndexNow - lseIndexPrev;
  const lseIndexDeltaPct = lseIndexPrev > 0 ? (lseIndexDelta / lseIndexPrev) * 100 : 0;

  const myPortfolio = useMemo(() => {
    return listedCompanies
      .filter((c) => (c.shareholders?.[me.userId] || 0) > 0)
      .map((c) => {
        const shares = c.shareholders?.[me.userId] || 0;
        const avgCost = c.costBasis?.[me.userId] || c.sharePriceGBP;
        const marketVal = shares * c.sharePriceGBP;
        const costVal = shares * avgCost;
        const pnl = marketVal - costVal;
        const pnlPct = costVal > 0 ? (pnl / costVal) * 100 : 0;
        return { company: c, shares, avgCost, marketVal, pnl, pnlPct };
      });
  }, [listedCompanies, me.userId]);

  const portfolioTotalGBP = useMemo(
    () => myPortfolio.reduce((sum, item) => sum + item.marketVal, 0),
    [myPortfolio]
  );

  const marketFacts = world.marketFacts || [];
  const canTrade = brokerages.length === 0 || Boolean(myBrokerage);

  async function handleOpenBrokerage(brokerId: string) {
    setBusy(true);
    try {
      const next = await openBrokerageAccount(brokerId, sessionToken);
      onSnapshot(next);
      onNotify('Conta de investimentos ativada na Corretora!');
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Erro ao abrir conta na corretora.');
    } finally {
      setBusy(false);
    }
  }

  async function handleStockTrade(compId: string, side: 'buy' | 'sell', customQty?: number) {
    const qty = Math.max(1, Math.floor(customQty ?? (Number(tradeQty) || 1)));
    setBusy(true);
    try {
      const next = await tradeStock(compId, side, qty, sessionToken);
      onSnapshot(next);
      onNotify(
        side === 'buy'
          ? `${qty} ação(ões) comprada(s) na Bolsa de Valores de Londres!`
          : `${qty} ação(ões) vendida(s) na Bolsa de Valores de Londres!`
      );
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Ordem recusada na Bolsa.');
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="space-y-4">
      {telaBolsa === 'principal' && (
        <>
          {/* Cabeçalho Próprio da Bolsa de Valores de Londres (LSE) */}
          <div className="rounded-2xl border border-[#d4af37]/35 bg-[#0b1120] p-5 space-y-4 shadow-xl">
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div className="space-y-1 min-w-0">
                <div className="text-[10px] font-bold uppercase tracking-widest text-[#d4af37]">
                  Mercado de Capitais Britânico
                </div>
                <h2 className="font-display text-2xl sm:text-3xl font-bold text-white leading-tight">
                  Bolsa de Valores de Londres (LSE)
                </h2>
                <div className="flex flex-wrap items-center gap-2 text-xs text-slate-300 pt-0.5">
                  <span
                    className={`inline-flex items-center gap-1.5 font-bold ${
                      marketClock.isOpen ? 'text-emerald-300' : 'text-rose-300'
                    }`}
                  >
                    <span
                      className={`w-2 h-2 rounded-full ${
                        marketClock.isOpen ? 'bg-emerald-400 animate-pulse' : 'bg-rose-400'
                      }`}
                    />
                    {marketClock.isOpen ? 'Pregão Aberto' : 'Pregão Fechado'}
                  </span>
                  <span className="text-slate-500">·</span>
                  <span className="font-mono-num text-slate-300">
                    {marketClock.weekdayLabel} {marketClock.londonTime} (Londres)
                  </span>
                  <span className="text-slate-500">·</span>
                  <span className="text-slate-400">{marketClock.statusDetail}</span>
                </div>
              </div>

              <div className="text-right shrink-0">
                <div className="text-[10px] uppercase tracking-wider text-slate-400">
                  Índice Geral
                </div>
                <div className="font-mono-num text-2xl font-bold text-[#d4af37]">
                  {lseIndexNow} <span className="text-sm font-semibold text-slate-300">pts</span>
                </div>
                <div
                  className={`font-mono-num text-xs font-bold inline-flex items-center gap-1 ${
                    lseIndexDelta >= 0 ? 'text-emerald-300' : 'text-rose-300'
                  }`}
                >
                  {lseIndexDelta >= 0 ? (
                    <TrendingUp className="w-3.5 h-3.5" />
                  ) : (
                    <TrendingDown className="w-3.5 h-3.5" />
                  )}
                  {lseIndexDelta >= 0 ? '+' : ''}
                  {lseIndexDelta} ({lseIndexDeltaPct >= 0 ? '+' : ''}
                  {lseIndexDeltaPct.toFixed(2)}%)
                </div>
              </div>
            </div>

            {/* Gráfico de Linha do Índice Geral */}
            <div className="p-4 rounded-2xl bg-[#081736] border border-white/10">
              <div className="flex items-center justify-between text-[11px] text-slate-400 mb-2">
                <span>Desempenho do Índice LSE</span>
                <span className="font-mono-num">Seg–Sex · 08:00 às 16:30</span>
              </div>
              <StockLineChart points={lseIndexHistory} height={116} />
            </div>

            {/* 3 Indicadores Resumo Lado a Lado */}
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5 text-xs">
              <div className="p-3.5 rounded-xl bg-[#081736] border border-[#d4af37]/20">
                <div className="text-[10px] uppercase tracking-wider text-slate-400">
                  Empresas Listadas
                </div>
                <div className="font-mono-num font-bold text-lg text-white mt-0.5">
                  {listedCompanies.length}
                </div>
              </div>
              <div className="p-3.5 rounded-xl bg-[#081736] border border-[#d4af37]/20">
                <div className="text-[10px] uppercase tracking-wider text-slate-400">
                  Minha Carteira (£)
                </div>
                <div className="font-mono-num font-bold text-lg text-[#d4af37] mt-0.5">
                  {formatGBP(portfolioTotalGBP)}
                </div>
              </div>
              <div className="p-3.5 rounded-xl bg-[#081736] border border-[#d4af37]/20 min-w-0">
                <div className="text-[10px] uppercase tracking-wider text-slate-400">
                  Corretora Ativa
                </div>
                <div
                  className={`font-bold text-sm truncate mt-1 ${
                    myBrokerage ? 'text-emerald-300' : 'text-amber-300'
                  }`}
                >
                  {myBrokerage ? myBrokerage.name : 'Nenhuma'}
                </div>
              </div>
            </div>
          </div>

          {/* Grade de 4 Botões com Ícones */}
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
            <button
              type="button"
              onClick={() => setTelaBolsa('acoes')}
              className="flex flex-col items-center justify-center gap-2 p-4 rounded-2xl bg-[#0b1120] hover:bg-[#081736] border border-[#d4af37]/30 hover:border-[#d4af37]/75 transition-all group"
            >
              <div className="w-10 h-10 rounded-xl bg-emerald-500/15 border border-emerald-400/40 flex items-center justify-center text-emerald-300 group-hover:scale-105 transition-transform">
                <TrendingUp className="w-4 h-4" />
              </div>
              <span className="text-xs font-bold text-white whitespace-nowrap">Investir</span>
            </button>

            <button
              type="button"
              onClick={() => setTelaBolsa('carteira')}
              className="flex flex-col items-center justify-center gap-2 p-4 rounded-2xl bg-[#0b1120] hover:bg-[#081736] border border-[#d4af37]/30 hover:border-[#d4af37]/75 transition-all group"
            >
              <div className="w-10 h-10 rounded-xl bg-[#d4af37]/15 border border-[#d4af37]/40 flex items-center justify-center text-[#d4af37] group-hover:scale-105 transition-transform">
                <Briefcase className="w-4 h-4" />
              </div>
              <span className="text-xs font-bold text-white whitespace-nowrap">Minha Carteira</span>
            </button>

            <button
              type="button"
              onClick={() => setTelaBolsa('corretoras')}
              className="flex flex-col items-center justify-center gap-2 p-4 rounded-2xl bg-[#0b1120] hover:bg-[#081736] border border-[#d4af37]/30 hover:border-[#d4af37]/75 transition-all group"
            >
              <div className="w-10 h-10 rounded-xl bg-sky-500/15 border border-sky-400/40 flex items-center justify-center text-sky-300 group-hover:scale-105 transition-transform">
                <Building2 className="w-4 h-4" />
              </div>
              <span className="text-xs font-bold text-white whitespace-nowrap">Corretoras</span>
            </button>

            <button
              type="button"
              onClick={() => setTelaBolsa('pregao')}
              className="flex flex-col items-center justify-center gap-2 p-4 rounded-2xl bg-[#0b1120] hover:bg-[#081736] border border-[#d4af37]/30 hover:border-[#d4af37]/75 transition-all group"
            >
              <div className="w-10 h-10 rounded-xl bg-amber-500/15 border border-amber-400/40 flex items-center justify-center text-amber-300 group-hover:scale-105 transition-transform">
                <Newspaper className="w-4 h-4" />
              </div>
              <span className="text-xs font-bold text-white whitespace-nowrap">Pregão</span>
            </button>
          </div>
        </>
      )}

      {/* SUB-TELA EXCLUSIVA */}
      {telaBolsa !== 'principal' && (
        <div className="space-y-4">
          <button
            type="button"
            onClick={() => setTelaBolsa('principal')}
            className="inline-flex items-center gap-2 px-3 py-1.5 rounded-xl bg-[#0b1120] hover:bg-[#081736] border border-[#d4af37]/30 text-xs font-semibold text-slate-200 transition-colors"
          >
            <ArrowLeft className="w-3.5 h-3.5 text-[#d4af37]" />
            Voltar
          </button>

          {/* 1. INVESTIR (LISTA DE AÇÕES NEGOCIADAS) */}
          {telaBolsa === 'acoes' && (
            <div className="rounded-2xl border border-[#d4af37]/25 bg-[#0b1120] p-5 space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <div className="text-[10px] font-bold uppercase tracking-wider text-[#d4af37]">
                    Bolsa de Valores de Londres
                  </div>
                  <h3 className="font-display text-xl font-bold text-white">
                    Ações Negociadas ({listedCompanies.length})
                  </h3>
                </div>
                {myBrokerage && (
                  <div className="text-xs text-emerald-300 inline-flex items-center gap-1.5 font-semibold">
                    <CheckCircle2 className="w-3.5 h-3.5" />
                    {myBrokerage.name} ({(myBrokerage.commissionPct ?? 1.5).toFixed(1)}%)
                  </div>
                )}
              </div>

              {brokerages.length > 0 && !myBrokerage && (
                <div className="p-4 rounded-xl bg-amber-500/10 border border-amber-400/35 flex flex-wrap items-center justify-between gap-3">
                  <div className="flex items-start gap-2.5 text-xs text-amber-100">
                    <AlertTriangle className="w-4 h-4 text-amber-300 shrink-0 mt-0.5" />
                    <div>
                      <div className="font-bold text-amber-200">Corretora necessária para operar</div>
                      <div className="text-amber-100/80 mt-0.5">
                        Ative uma conta em uma Corretora de Valores autorizada para liberar compras e vendas de ações.
                      </div>
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => setTelaBolsa('corretoras')}
                    className="px-3.5 py-2 rounded-xl bg-[#d4af37] hover:bg-amber-400 text-[#0b1120] text-xs font-bold shrink-0"
                  >
                    Ir para Corretoras
                  </button>
                </div>
              )}

              {listedCompanies.length === 0 ? (
                <div className="p-6 rounded-xl bg-[#081736]/60 border border-white/10 text-center text-xs text-slate-400">
                  Nenhuma companhia abriu capital na Bolsa de Londres ainda.
                </div>
              ) : (
                <div className="space-y-2.5">
                  {listedCompanies.map((c) => {
                    const expanded = expandedTickerId === c.id;
                    const prices = (c.priceHistory || []).map((p) => p.price);
                    const safePrices = prices.length ? prices : [c.sharePriceGBP];
                    const myShares = c.shareholders?.[me.userId] || 0;
                    const qtyNum = Math.max(1, Math.floor(Number(tradeQty) || 1));
                    const gross = qtyNum * c.sharePriceGBP;
                    const initial = (c.name || c.ticker || 'L').slice(0, 1).toUpperCase();

                    return (
                      <div
                        key={c.id}
                        className="rounded-xl bg-[#081736]/85 border border-white/10 overflow-hidden"
                      >
                        <button
                          type="button"
                          onClick={() => setExpandedTickerId(expanded ? null : c.id)}
                          className="w-full p-3.5 flex flex-wrap items-center justify-between gap-3 text-left hover:bg-white/5 transition-colors"
                        >
                          <div className="flex items-center gap-3 min-w-0">
                            {c.logoUrl ? (
                              <img
                                src={c.logoUrl}
                                alt={c.name}
                                className="w-10 h-10 rounded-lg object-cover border border-[#d4af37]/30 shrink-0"
                              />
                            ) : (
                              <div className="w-10 h-10 rounded-lg bg-[#0b1120] border border-[#d4af37]/35 flex items-center justify-center font-display font-bold text-[#d4af37] shrink-0">
                                {initial}
                              </div>
                            )}
                            <div className="min-w-0">
                              <div className="flex flex-wrap items-center gap-2">
                                <span className="font-mono-num text-xs font-bold text-[#d4af37]">
                                  {c.ticker || c.companyNumber}
                                </span>
                                <span className="font-bold text-sm text-white truncate">
                                  {c.name}
                                </span>
                              </div>
                              <div className="text-[11px] text-slate-400">
                                {getSectorLabel(c.sector)} · Disponíveis: {c.availableShares} ações
                              </div>
                            </div>
                          </div>
                          <div className="text-right font-mono-num">
                            <div className="text-sm font-bold text-emerald-300">
                              {formatGBP(c.sharePriceGBP)}
                            </div>
                            <div className="text-[11px] text-slate-400">Suas: {myShares}</div>
                          </div>
                        </button>

                        {expanded && (
                          <div className="p-3.5 pt-0 border-t border-white/10 space-y-3">
                            <div className="pt-3 p-3 rounded-xl bg-[#0b1120] border border-white/10">
                              <StockLineChart points={safePrices} height={82} />
                            </div>
                            <div className="flex flex-wrap items-center gap-2">
                              <input
                                type="number"
                                min={1}
                                value={tradeQty}
                                onChange={(e) => setTradeQty(e.target.value)}
                                className="w-24 px-3 py-2 rounded-xl border border-white/15 bg-[#0b1120] text-xs font-mono-num text-white"
                              />
                              <button
                                type="button"
                                disabled={busy || !canTrade}
                                onClick={() => handleStockTrade(c.id, 'buy')}
                                className="flex-1 py-2 px-3 rounded-xl bg-emerald-600 hover:bg-emerald-500 disabled:opacity-45 text-white text-xs font-bold transition-colors"
                              >
                                Comprar ({formatGBP(gross)})
                              </button>
                              <button
                                type="button"
                                disabled={busy || !canTrade || myShares < qtyNum}
                                onClick={() => handleStockTrade(c.id, 'sell')}
                                className="flex-1 py-2 px-3 rounded-xl bg-rose-600 hover:bg-rose-500 disabled:opacity-45 text-white text-xs font-bold transition-colors"
                              >
                                Vender
                              </button>
                            </div>
                          </div>
                        )}
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          )}

          {/* 2. MINHA CARTEIRA */}
          {telaBolsa === 'carteira' && (
            <div className="rounded-2xl border border-[#d4af37]/25 bg-[#0b1120] p-5 space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <div className="text-[10px] font-bold uppercase tracking-wider text-[#d4af37]">
                    Posição do Investidor
                  </div>
                  <h3 className="font-display text-xl font-bold text-white">Minha Carteira</h3>
                </div>
                <div className="text-right">
                  <div className="text-[10px] uppercase tracking-wider text-slate-400">
                    Patrimônio em Ações
                  </div>
                  <div className="font-mono-num text-lg font-bold text-[#d4af37]">
                    {formatGBP(portfolioTotalGBP)}
                  </div>
                </div>
              </div>

              {brokerages.length > 0 && !myBrokerage && (
                <div className="p-3.5 rounded-xl bg-amber-500/10 border border-amber-400/35 flex flex-wrap items-center justify-between gap-2 text-xs text-amber-100">
                  <span>Ative uma Corretora para vender ações da sua carteira.</span>
                  <button
                    type="button"
                    onClick={() => setTelaBolsa('corretoras')}
                    className="px-3 py-1.5 rounded-lg bg-[#d4af37] hover:bg-amber-400 text-[#0b1120] font-bold"
                  >
                    Ir para Corretoras
                  </button>
                </div>
              )}

              {myPortfolio.length === 0 ? (
                <div className="p-6 rounded-xl bg-[#081736]/60 border border-white/10 text-center space-y-3">
                  <p className="text-xs text-slate-400">
                    Você ainda não possui ações em carteira.
                  </p>
                  <button
                    type="button"
                    onClick={() => setTelaBolsa('acoes')}
                    className="px-4 py-2 rounded-xl bg-[#d4af37] hover:bg-amber-400 text-[#0b1120] text-xs font-bold"
                  >
                    Explorar Ações
                  </button>
                </div>
              ) : (
                <div className="space-y-3">
                  {myPortfolio.map(({ company, shares, avgCost, marketVal, pnl, pnlPct }) => {
                    const rawQty = sellQtyMap[company.id] ?? '1';
                    const sellQty = Math.min(shares, Math.max(1, Math.floor(Number(rawQty) || 1)));
                    const initial = (company.name || company.ticker || 'L').slice(0, 1).toUpperCase();

                    return (
                      <div
                        key={company.id}
                        className="p-4 rounded-xl bg-[#081736] border border-white/10 space-y-3 text-xs"
                      >
                        <div className="flex flex-wrap items-center justify-between gap-3">
                          <div className="flex items-center gap-3 min-w-0">
                            {company.logoUrl ? (
                              <img
                                src={company.logoUrl}
                                alt={company.name}
                                className="w-10 h-10 rounded-lg object-cover border border-[#d4af37]/30 shrink-0"
                              />
                            ) : (
                              <div className="w-10 h-10 rounded-lg bg-[#0b1120] border border-[#d4af37]/35 flex items-center justify-center font-display font-bold text-[#d4af37] shrink-0">
                                {initial}
                              </div>
                            )}
                            <div className="min-w-0">
                              <div className="font-bold text-sm text-white truncate">
                                <span className="font-mono-num text-[#d4af37] mr-1.5">
                                  {company.ticker || company.companyNumber}
                                </span>
                                {company.name}
                              </div>
                              <div className="text-[11px] text-slate-400 font-mono-num mt-0.5">
                                {shares} ação(ões) · Médio {formatGBP(avgCost)} · Atual{' '}
                                {formatGBP(company.sharePriceGBP)}
                              </div>
                            </div>
                          </div>

                          <div className="text-right font-mono-num shrink-0">
                            <div className="text-sm font-bold text-white">
                              {formatGBP(marketVal)}
                            </div>
                            <div className={pnl >= 0 ? 'text-emerald-300' : 'text-rose-300'}>
                              {pnl >= 0 ? '+' : ''}
                              {formatGBP(pnl)} ({pnlPct >= 0 ? '+' : ''}
                              {pnlPct.toFixed(1)}%)
                            </div>
                          </div>
                        </div>

                        <div className="flex flex-wrap items-center justify-end gap-2 pt-2 border-t border-white/10">
                          <span className="text-[11px] text-slate-400 mr-auto">
                            Quantidade para venda:
                          </span>
                          <input
                            type="number"
                            min={1}
                            max={shares}
                            value={rawQty}
                            onChange={(e) =>
                              setSellQtyMap((prev) => ({ ...prev, [company.id]: e.target.value }))
                            }
                            className="w-20 px-2.5 py-1.5 rounded-lg border border-white/15 bg-[#0b1120] text-xs font-mono-num text-white"
                          />
                          <button
                            type="button"
                            disabled={busy || !canTrade || shares < 1}
                            onClick={() => handleStockTrade(company.id, 'sell', sellQty)}
                            className="px-3.5 py-1.5 rounded-lg bg-rose-600 hover:bg-rose-500 disabled:opacity-45 text-white text-xs font-bold transition-colors"
                          >
                            Vender ({formatGBP(sellQty * company.sharePriceGBP)})
                          </button>
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          )}

          {/* 3. CORRETORAS DE VALORES */}
          {telaBolsa === 'corretoras' && (
            <div className="rounded-2xl border border-[#d4af37]/25 bg-[#0b1120] p-5 space-y-4">
              <div>
                <div className="text-[10px] font-bold uppercase tracking-wider text-[#d4af37]">
                  Acesso à Bolsa de Londres
                </div>
                <h3 className="font-display text-xl font-bold text-white">
                  Corretoras de Valores Autorizadas ({brokerages.length})
                </h3>
                <p className="text-xs text-slate-400 mt-0.5">
                  Corretoras operam exclusivamente investimentos e ordens de compra e venda de ações na LSE.
                </p>
              </div>

              {brokerages.length === 0 ? (
                <div className="p-5 rounded-xl bg-[#081736]/60 border border-white/10 text-xs text-slate-300">
                  Nenhuma Corretora de Valores autorizada no momento. Funde uma na seção{' '}
                  <strong>Empresas</strong> escolhendo o setor{' '}
                  <strong>Corretora de Valores &amp; Investimentos</strong>.
                </div>
              ) : (
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  {brokerages.map((b) => {
                    const isActive = myBrokerage?.id === b.id;
                    const clientCount = getInstitutionClientCount(b);
                    const initial = (b.name || 'C').slice(0, 1).toUpperCase();

                    return (
                      <div
                        key={b.id}
                        className={`p-4 rounded-xl border space-y-3 text-xs ${
                          isActive
                            ? 'bg-[#081736] border-emerald-400/50'
                            : 'bg-[#081736]/80 border-white/10'
                        }`}
                      >
                        <div className="flex items-start justify-between gap-3">
                          <div className="flex items-start gap-3 min-w-0">
                            {b.logoUrl ? (
                              <img
                                src={b.logoUrl}
                                alt={b.name}
                                className="w-11 h-11 rounded-xl object-cover border border-[#d4af37]/35 shrink-0"
                              />
                            ) : (
                              <div className="w-11 h-11 rounded-xl bg-[#0b1120] border border-[#d4af37]/35 flex items-center justify-center font-display text-base font-bold text-[#d4af37] shrink-0">
                                {initial}
                              </div>
                            )}
                            <div className="min-w-0">
                              <div className="text-[10px] font-bold uppercase tracking-wider text-[#d4af37]">
                                Corretora de Valores
                              </div>
                              <h4 className="font-display text-base font-bold text-white truncate">
                                {b.name}
                              </h4>
                              <div className="text-[11px] text-slate-400">
                                Gestão: {b.ownerName} · {formatClientCountLabel(clientCount)}
                              </div>
                            </div>
                          </div>
                          {isActive && (
                            <span className="text-[10px] font-bold uppercase text-emerald-300 shrink-0">
                              Ativa
                            </span>
                          )}
                        </div>

                        <div className="grid grid-cols-2 gap-2 font-mono-num">
                          <div className="p-2.5 rounded-xl bg-[#0b1120] border border-white/10">
                            <div className="text-[10px] text-slate-400">Corretagem</div>
                            <div className="font-bold text-[#d4af37]">
                              {(b.commissionPct ?? 1.5).toFixed(1)}%
                            </div>
                          </div>
                          <div className="p-2.5 rounded-xl bg-[#0b1120] border border-white/10">
                            <div className="text-[10px] text-slate-400">Taxa de Adesão</div>
                            <div className="font-bold text-white">
                              {formatGBP(b.openingFeeGBP ?? 0)}
                            </div>
                          </div>
                        </div>

                        {!isActive && (
                          <button
                            type="button"
                            disabled={busy}
                            onClick={() => handleOpenBrokerage(b.id)}
                            className="w-full py-2.5 rounded-xl bg-[#d4af37] hover:bg-amber-400 disabled:opacity-45 text-[#0b1120] font-bold transition-colors"
                          >
                            Ativar Conta na Corretora ({formatGBP(b.openingFeeGBP ?? 0)})
                          </button>
                        )}
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          )}

          {/* 4. PREGÃO & FATOS RELEVANTES */}
          {telaBolsa === 'pregao' && (
            <div className="space-y-4">
              <div className="rounded-2xl border border-[#d4af37]/25 bg-[#0b1120] p-5 space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div className="flex items-center gap-2.5">
                    <Clock className="w-5 h-5 text-[#d4af37]" />
                    <div>
                      <h3 className="font-display text-lg font-bold text-white">
                        Horários do Pregão (LSE)
                      </h3>
                      <div className="text-xs text-slate-400">
                        Segunda a sexta-feira · 08:00 às 16:30 (Horário de Londres)
                      </div>
                    </div>
                  </div>
                  <div className="text-right">
                    <div
                      className={`text-xs font-bold ${
                        marketClock.isOpen ? 'text-emerald-300' : 'text-rose-300'
                      }`}
                    >
                      {marketClock.isOpen ? 'Aberto Agora' : 'Fechado Agora'}
                    </div>
                    <div className="font-mono-num text-[11px] text-slate-400">
                      {marketClock.weekdayLabel} {marketClock.londonTime} · {marketClock.statusDetail}
                    </div>
                  </div>
                </div>
              </div>

              <div className="rounded-2xl border border-[#d4af37]/25 bg-[#0b1120] p-5 space-y-3">
                <div>
                  <div className="text-[10px] font-bold uppercase tracking-wider text-[#d4af37]">
                    Comunicados de Mercado
                  </div>
                  <h3 className="font-display text-xl font-bold text-white">
                    Fatos Relevantes &amp; Pregão
                  </h3>
                </div>

                {marketFacts.length === 0 ? (
                  <p className="text-xs text-slate-400 py-4">
                    Nenhum fato relevante registrado ainda no pregão.
                  </p>
                ) : (
                  <div className="space-y-2.5">
                    {marketFacts.slice(0, 20).map((f) => (
                      <div
                        key={f.id}
                        className="p-3.5 rounded-xl bg-[#081736] border border-white/10 text-xs space-y-1"
                      >
                        <div className="flex items-center justify-between gap-2">
                          <span className="font-mono-num font-bold text-[#d4af37]">{f.ticker}</span>
                          <span
                            className={`font-mono-num font-bold ${
                              f.changePct >= 0 ? 'text-emerald-300' : 'text-rose-300'
                            }`}
                          >
                            {f.changePct >= 0 ? `+${f.changePct}%` : `${f.changePct}%`}
                          </span>
                        </div>
                        <div className="text-slate-200">{f.text}</div>
                        <div className="text-[10px] text-slate-400">
                          {formatRelativeTime(f.createdAt)}
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
