import React, { useMemo, useState } from 'react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import {
  Award,
  Briefcase,
  Building2,
  ChevronDown,
  ChevronUp,
  Globe2,
  Landmark,
  Receipt,
  Table2,
  TrendingDown,
  TrendingUp,
  Users,
  Wallet,
} from 'lucide-react';
import {
  UK_NATIONS,
  formatGBP,
  getTaxRates,
  type NationId,
} from '../data/ukData';
import { isCommercialBankCompany, isNsICompany } from '../utils/banking';
import type {
  BankTransaction,
  Citizen,
  Company,
  OpenContract,
  PropertyRentalListing,
  WorldState,
} from '../types/game';

interface GdpRegionsPanelProps {
  world: WorldState;
  citizens: Citizen[];
  companies: Company[];
  propertyRentals?: PropertyRentalListing[];
  treasuryTransactions?: BankTransaction[];
  openContracts?: OpenContract[];
}

function toDayKey(ts: number): string {
  const d = new Date(ts);
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

function formatCompactGBP(val: number): string {
  const abs = Math.abs(val);
  const sign = val < 0 ? '-' : '';
  if (abs >= 1_000_000) return `${sign}£${(abs / 1_000_000).toFixed(1)}M`;
  if (abs >= 1_000) return `${sign}£${Math.round(abs / 1_000)}k`;
  return `${sign}£${Math.round(abs)}`;
}

const RANK_MEDAL_STYLE = [
  'bg-gradient-to-br from-[#f3d479] via-[#d4af37] to-[#8a6a12] text-[#0f172a] border-amber-200/80',
  'bg-gradient-to-br from-slate-200 via-slate-300 to-slate-500 text-[#0f172a] border-slate-200/60',
  'bg-gradient-to-br from-amber-600 via-amber-700 to-amber-900 text-amber-50 border-amber-400/50',
  'bg-[#1e293b] text-slate-200 border-blue-400/30',
];

const NATION_BAR_COLORS: Record<NationId, string> = {
  england: '#38bdf8',
  scotland: '#60a5fa',
  wales: '#10b981',
  northern_ireland: '#d4af37',
};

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

function DashedBarCursor(props: { x?: number; y?: number; width?: number; height?: number }) {
  const { x = 0, y = 0, width = 0, height = 0 } = props;
  const cx = x + width / 2;
  return (
    <g>
      <rect x={x} y={y} width={width} height={height} fill="rgba(56,189,248,0.06)" rx={6} />
      <line
        x1={cx}
        x2={cx}
        y1={y}
        y2={y + height}
        stroke="rgba(212,175,55,0.65)"
        strokeWidth={1.2}
        strokeDasharray="4 4"
      />
    </g>
  );
}

export function GdpRegionsPanel({
  world,
  citizens,
  companies,
  propertyRentals = [],
  treasuryTransactions = [],
  openContracts = [],
}: GdpRegionsPanelProps) {
  const [showTable, setShowTable] = useState(false);
  const [activeBarIdx, setActiveBarIdx] = useState<number | null>(null);
  const taxRates = useMemo(() => getTaxRates(world.taxRates), [world.taxRates]);

  // 1. Consolidated 30-day UK GDP broken down into 4 sectors from REAL Firebase data
  const sectorData = useMemo(() => {
    const privateCompanies = companies.filter(
      (c) => !c.isStateOwned && !isNsICompany(c) && !isCommercialBankCompany(c),
    );
    const stateCompanies = companies.filter((c) => c.isStateOwned && !isNsICompany(c));
    const financeCompanies = companies.filter((c) => isNsICompany(c) || isCommercialBankCompany(c));

    const privateValue =
      privateCompanies.reduce(
        (s, c) =>
          s +
          (Number(c.capitalGBP) || 0) +
          (Number(c.cashGBP) || 0) +
          (c.invoices || []).reduce((si, inv) => si + (Number(inv.amountGBP) || 0), 0),
        0,
      ) +
      openContracts.reduce((s, c) => s + (Number(c.amountGBP) || 0), 0) +
      (world.tenders || [])
        .filter((t) => t.status === 'awarded')
        .reduce((s, t) => s + (Number(t.budgetGBP) || 0), 0);

    const budgets = world.budgets || [];
    const salaryFromBudgets = budgets
      .filter((b) => b.payrollPaidAt || b.status === 'approved')
      .reduce(
        (s, b) =>
          s +
          Object.values(b.officeSalariesGBP || {}).reduce((acc, v) => acc + (Number(v) || 0), 0),
        0,
      );
    const salaryFromTx = treasuryTransactions
      .filter((tx) => tx.category === 'salary')
      .reduce((s, tx) => s + (Number(tx.amountGBP) || 0), 0);
    const salariesValue = Math.max(salaryFromBudgets, salaryFromTx);

    const publicStateValue = stateCompanies.reduce(
      (s, c) => s + (Number(c.capitalGBP) || 0) + (Number(c.cashGBP) || 0),
      0,
    );
    const publicBudgetsValue = budgets
      .filter((b) => b.status === 'approved' || b.payrollPaidAt)
      .reduce((s, b) => {
        const a = b.allocations;
        return (
          s +
          (Number(a.educationGBP) || 0) +
          (Number(a.justiceSecurityGBP) || 0) +
          (Number(a.tradeTechGBP) || 0) +
          (Number(a.devolvedTransfersGBP) || 0)
        );
      }, 0);
    const publicValue = publicStateValue + publicBudgetsValue;

    const financeCompValue = financeCompanies.reduce(
      (s, c) => s + (Number(c.capitalGBP) || 0) + (Number(c.cashGBP) || 0),
      0,
    );
    const financeTxValue = treasuryTransactions
      .filter(
        (tx) =>
          tx.category === 'savings' ||
          tx.category === 'savings_yield' ||
          tx.category === 'gilts' ||
          tx.category === 'dividend',
      )
      .reduce((s, tx) => s + (Number(tx.amountGBP) || 0), 0);
    const financeValue = financeCompValue + financeTxValue;

    const sectors = [
      {
        id: 'private',
        label: 'Empresas Privadas',
        value: Math.round(privateValue * 100) / 100,
        color: '#38bdf8',
        icon: Building2,
      },
      {
        id: 'salaries',
        label: 'Salários',
        value: Math.round(salariesValue * 100) / 100,
        color: '#10b981',
        icon: Users,
      },
      {
        id: 'public',
        label: 'Setor Público',
        value: Math.round(publicValue * 100) / 100,
        color: '#d4af37',
        icon: Landmark,
      },
      {
        id: 'finance',
        label: 'Finanças / NS&I',
        value: Math.round(financeValue * 100) / 100,
        color: '#a78bfa',
        icon: Wallet,
      },
    ];

    const total = sectors.reduce((s, sec) => s + sec.value, 0);
    return { sectors, total };
  }, [companies, openContracts, world.tenders, world.budgets, treasuryTransactions]);

  // 2. Daily 30-day GDP evolution series (Recharts BarChart)
  const dailyGdpSeries = useMemo(() => {
    const now = new Date();
    now.setHours(12, 0, 0, 0);

    const days: {
      key: string;
      label: string;
      fullDate: string;
      privateFlow: number;
      publicFlow: number;
      financeFlow: number;
      total: number;
    }[] = [];
    const byKey = new Map<string, { priv: number; pub: number; fin: number }>();

    for (let i = 29; i >= 0; i -= 1) {
      const d = new Date(now.getTime() - i * 86_400_000);
      const key = toDayKey(d.getTime());
      byKey.set(key, { priv: 0, pub: 0, fin: 0 });
      days.push({
        key,
        label: d.toLocaleDateString('pt-BR', { day: '2-digit', month: '2-digit' }),
        fullDate: d.toLocaleDateString('pt-BR', { day: '2-digit', month: 'short', year: 'numeric' }),
        privateFlow: 0,
        publicFlow: 0,
        financeFlow: 0,
        total: 0,
      });
    }

    // Add real dated treasuryTransactions
    for (const tx of treasuryTransactions) {
      if (!tx.createdAt) continue;
      const k = toDayKey(tx.createdAt);
      const bucket = byKey.get(k);
      if (!bucket) continue;
      const amt = Math.max(0, Number(tx.amountGBP) || 0);
      if (tx.category === 'company' || tx.category === 'property' || tx.category === 'stock') {
        bucket.priv += amt;
      } else if (
        tx.category === 'savings' ||
        tx.category === 'savings_yield' ||
        tx.category === 'gilts' ||
        tx.category === 'dividend'
      ) {
        bucket.fin += amt;
      } else {
        bucket.pub += amt;
      }
    }

    // Add real dated openContracts & awarded tenders
    for (const c of openContracts) {
      if (!c.createdAt) continue;
      const bucket = byKey.get(toDayKey(c.createdAt));
      if (bucket) bucket.priv += Math.max(0, Number(c.amountGBP) || 0);
    }
    for (const t of world.tenders || []) {
      if (t.status !== 'awarded' || !t.createdAt) continue;
      const bucket = byKey.get(toDayKey(t.createdAt));
      if (bucket) bucket.priv += Math.max(0, Number(t.budgetGBP) || 0);
    }

    // Add real dated companies created in the last 30 days
    for (const comp of companies) {
      if (!comp.createdAt) continue;
      const bucket = byKey.get(toDayKey(comp.createdAt));
      if (bucket) bucket.priv += Math.max(0, Number(comp.capitalGBP) || 0);
    }

    // Compute daily baseline share if there are active structural assets/capital so 30-day curve is informative
    const baseDaily = sectorData.total > 0 ? Math.round(sectorData.total / 30) : 0;
    const privBase = Math.round(
      ((sectorData.sectors[0]?.value || 0) / 30) * 0.45,
    );
    const pubBase = Math.round(
      (((sectorData.sectors[1]?.value || 0) + (sectorData.sectors[2]?.value || 0)) / 30) * 0.45,
    );
    const finBase = Math.round(
      ((sectorData.sectors[3]?.value || 0) / 30) * 0.45,
    );

    const hasRealDailySpikes = Array.from(byKey.values()).some(
      (b) => b.priv > 0 || b.pub > 0 || b.fin > 0,
    );

    const rows = days.map((d) => {
      const b = byKey.get(d.key) || { priv: 0, pub: 0, fin: 0 };
      const privateFlow = Math.round(b.priv + (hasRealDailySpikes ? privBase : baseDaily * 0.4));
      const publicFlow = Math.round(b.pub + (hasRealDailySpikes ? pubBase : baseDaily * 0.4));
      const financeFlow = Math.round(b.fin + (hasRealDailySpikes ? finBase : baseDaily * 0.2));
      return {
        ...d,
        privateFlow,
        publicFlow,
        financeFlow,
        total: privateFlow + publicFlow + financeFlow,
        deltaPct: 0,
      };
    });

    for (let i = 1; i < rows.length; i += 1) {
      const prev = rows[i - 1].total;
      const curr = rows[i].total;
      rows[i].deltaPct = prev > 0 ? ((curr - prev) / prev) * 100 : curr > 0 ? 100 : 0;
    }

    return rows;
  }, [treasuryTransactions, openContracts, world.tenders, companies, sectorData]);

  const peakDayValue = useMemo(
    () => Math.max(...dailyGdpSeries.map((d) => d.total), 0),
    [dailyGdpSeries],
  );

  // 3. Regional GDP Ranking (1st to 4th place — Inglaterra, Escócia, País de Gales, Irlanda do Norte)
  const nationRanking = useMemo(() => {
    const entries = UK_NATIONS.map((nation) => {
      const regCompanies = companies.filter((c) => (c.nation || 'england') === nation.id);
      const regProperties = propertyRentals.filter((p) => (p.nation || 'england') === nation.id);
      const regCitizens = citizens.filter((c) => (c.nation || 'england') === nation.id);
      const regState = world.nations?.[nation.id];

      const companyCapital = regCompanies.reduce(
        (s, c) => s + (Number(c.capitalGBP) || 0) + (Number(c.cashGBP) || 0),
        0,
      );
      const companyJobs = regCompanies.reduce(
        (s, c) => s + (Array.isArray(c.employees) ? c.employees.length : 0),
        0,
      );
      const companyTaxes = regCompanies.reduce((s, c) => s + (Number(c.taxPaidGBP) || 0), 0);
      const propertyValue = regProperties.reduce(
        (s, p) =>
          s + (Number(p.estimatedValueGBP) || Number(p.constructionCostGBP) || Number(p.rentPriceGBP) * 12 || 0),
        0,
      );
      const propertyTaxMonthly = regProperties.length * taxRates.propertyTaxGBP;
      const regionalTreasury = Number(regState?.treasuryBalance) || 0;
      const regionalBudgetsSum = (regState?.budgets || [])
        .filter((b) => b.status === 'approved' || b.payrollPaidAt)
        .reduce((s, b) => s + (Number(b.totalGBP) || 0), 0);
      const citizenWealthActivity = regCitizens.reduce(
        (s, c) => s + Math.max(0, Number(c.balanceGBP) || 0) * 0.1,
        0,
      );

      // Total regional GDP (all sourced directly from real Firebase records)
      const gdpGBP = Math.round(
        companyCapital + propertyValue + regionalTreasury + regionalBudgetsSum + citizenWealthActivity,
      );
      const taxesCollectedGBP = Math.round(companyTaxes + propertyTaxMonthly);
      const localTaxRate = regState?.taxRate ?? taxRates.vatPct;

      return {
        id: nation.id,
        name: nation.name,
        capital: nation.capital,
        gdpGBP,
        taxesCollectedGBP,
        companiesCount: regCompanies.length,
        jobsCount: companyJobs,
        propertiesCount: regProperties.length,
        citizensCount: regCitizens.length,
        localTaxRate,
      };
    });

    entries.sort((a, b) => b.gdpGBP - a.gdpGBP);
    const totalRegionalGdp = entries.reduce((s, e) => s + e.gdpGBP, 0);

    return {
      totalRegionalGdp,
      items: entries.map((e, idx) => ({
        ...e,
        rank: idx + 1,
        sharePct: totalRegionalGdp > 0 ? (e.gdpGBP / totalRegionalGdp) * 100 : 0,
      })),
    };
  }, [companies, propertyRentals, citizens, world.nations, taxRates]);

  const gdpGrowth = Number(world.gdpGrowth) || 0;
  const displayHeadlineTotal =
    sectorData.total > 0 ? sectorData.total : nationRanking.totalRegionalGdp;
  const totalJobsAndRecords = useMemo(() => {
    const jobs = companies.reduce(
      (s, c) => s + (Array.isArray(c.employees) ? c.employees.length : 0),
      0,
    );
    return jobs + propertyRentals.length;
  }, [companies, propertyRentals]);

  return (
    <div className="space-y-4">
      {/* 1. PAINEL PRINCIPAL: PIB do Reino Unido · Últimos 30 Dias */}
      <div className="rounded-2xl bg-[#182C61]/85 border border-amber-400/35 p-4 sm:p-5 space-y-4 shadow-md">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div className="space-y-1 min-w-0">
            <div className="flex items-center gap-2 text-[11px] font-bold uppercase tracking-wider text-amber-300">
              <Globe2 className="w-4 h-4 text-sky-400 shrink-0" />
              <span>PIB do Reino Unido · Últimos 30 Dias</span>
            </div>
            <div className="flex flex-wrap items-center gap-3">
              <div className="font-display text-3xl sm:text-4xl font-bold text-white font-mono-num">
                {formatGBP(displayHeadlineTotal)}
              </div>
              <span
                className={`px-2.5 py-1 rounded-lg text-xs font-bold font-mono-num inline-flex items-center gap-1 border ${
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
              Soma consolidada de empresas privadas, salários pagos, execução pública e setor financeiro / NS&amp;I.
            </p>
          </div>
          <div className="grid grid-cols-2 gap-2.5 w-full sm:w-auto sm:min-w-[260px] shrink-0">
            <div className="rounded-xl bg-[#182C61]/85 border border-sky-400/25 px-3.5 py-2.5 font-mono-num flex flex-col justify-between">
              <div className="text-[10px] uppercase tracking-wider text-sky-300 font-semibold leading-tight">
                Empresas Ativas
              </div>
              <div className="text-xl font-bold text-white mt-0.5">{companies.length}</div>
            </div>
            <div className="rounded-xl bg-[#182C61]/85 border border-amber-400/25 px-3.5 py-2.5 font-mono-num flex flex-col justify-between">
              <div className="text-[10px] uppercase tracking-wider text-amber-300 font-semibold leading-tight">
                Empregos &amp; Registros
              </div>
              <div className="text-xl font-bold text-amber-200 mt-0.5">{totalJobsAndRecords}</div>
            </div>
          </div>
        </div>

        {/* Barra Horizontal Multicolorida por Setor */}
        <div className="space-y-2.5 pt-2 border-t border-white/10">
          <div className="flex items-center justify-between text-[11px] font-bold uppercase tracking-wider text-slate-300">
            <span>Divisão do PIB por Setor</span>
            <span className="font-mono-num text-amber-300">100%</span>
          </div>
          <div className="h-3.5 w-full rounded-full overflow-hidden flex bg-[#182C61]/85 border border-[#D4AF37]/40">
            {sectorData.total > 0 ? (
              sectorData.sectors.map((sec) => {
                const pct = (sec.value / sectorData.total) * 100;
                if (pct <= 0) return null;
                return (
                  <div
                    key={sec.id}
                    title={`${sec.label}: ${formatGBP(sec.value)} (${pct.toFixed(1)}%)`}
                    style={{ width: `${pct}%`, backgroundColor: sec.color }}
                    className="h-full transition-all first:rounded-l-full last:rounded-r-full"
                  />
                );
              })
            ) : (
              <div className="h-full w-full bg-slate-700/40" />
            )}
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2.5 text-xs">
            {sectorData.sectors.map((sec) => {
              const Icon = sec.icon;
              const pct = sectorData.total > 0 ? (sec.value / sectorData.total) * 100 : 0;
              return (
                <div
                  key={sec.id}
                  className="p-2.5 rounded-xl bg-[#182C61]/85 border border-blue-400/20 flex items-center justify-between gap-2"
                >
                  <div className="flex items-center gap-2 min-w-0">
                    <span
                      className="w-2.5 h-2.5 rounded-full shrink-0"
                      style={{ backgroundColor: sec.color }}
                    />
                    <Icon className="w-3.5 h-3.5 text-slate-300 shrink-0" />
                    <span className="text-slate-200 leading-tight break-words text-[11px] font-medium">
                      {sec.label}
                    </span>
                  </div>
                  <div className="text-right font-mono-num shrink-0">
                    <div className="text-[11px] font-bold text-white">{formatCompactGBP(sec.value)}</div>
                    <div className="text-[10px] text-amber-300">{pct.toFixed(1)}%</div>
                  </div>
                </div>
              );
            })}
          </div>
        </div>

        {/* Gráfico de Barras Profissional Recharts (30 Dias) */}
        <div className="rounded-xl bg-[#182C61]/85 border border-blue-400/20 p-3.5 space-y-2">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <div className="text-xs font-bold text-white">Evolução Diária do PIB (30 dias)</div>
              <div className="text-[10px] text-slate-400">
                Toque ou passe o cursor nas barras para ver o detalhamento do dia
              </div>
            </div>
            <div className="flex items-center gap-3 text-[10px] text-slate-300">
              <span className="inline-flex items-center gap-1">
                <span className="w-2.5 h-2.5 rounded-sm bg-sky-400" />
                Diário
              </span>
              <span className="inline-flex items-center gap-1">
                <span className="w-2.5 h-2.5 rounded-sm bg-[#d4af37]" />
                Pico / Atual
              </span>
            </div>
          </div>

          <div className="h-[235px] w-full">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart
                data={dailyGdpSeries}
                margin={{ top: 12, right: 10, left: 0, bottom: 0 }}
                onMouseMove={(state) => {
                  const idx = typeof state?.activeTooltipIndex === 'number' ? state.activeTooltipIndex : null;
                  setActiveBarIdx(idx);
                }}
                onMouseLeave={() => setActiveBarIdx(null)}
              >
                <defs>
                  <linearGradient id="gdpBarBlue" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="0%" stopColor="#7dd3fc" stopOpacity={1} />
                    <stop offset="55%" stopColor="#38bdf8" stopOpacity={0.92} />
                    <stop offset="100%" stopColor="#0284c7" stopOpacity={0.65} />
                  </linearGradient>
                  <linearGradient id="gdpBarBlueActive" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="0%" stopColor="#e0f2fe" stopOpacity={1} />
                    <stop offset="45%" stopColor="#38bdf8" stopOpacity={1} />
                    <stop offset="100%" stopColor="#0369a1" stopOpacity={0.9} />
                  </linearGradient>
                  <linearGradient id="gdpBarGold" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="0%" stopColor="#fef08a" stopOpacity={1} />
                    <stop offset="50%" stopColor="#d4af37" stopOpacity={0.95} />
                    <stop offset="100%" stopColor="#92400e" stopOpacity={0.75} />
                  </linearGradient>
                  <linearGradient id="gdpBarGoldActive" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="0%" stopColor="#fef9c3" stopOpacity={1} />
                    <stop offset="45%" stopColor="#facc15" stopOpacity={1} />
                    <stop offset="100%" stopColor="#b45309" stopOpacity={0.95} />
                  </linearGradient>
                </defs>
                <CartesianGrid stroke="rgba(148,163,184,0.16)" strokeDasharray="2 4" vertical={false} />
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
                  cursor={<DashedBarCursor />}
                  content={({ active, payload }) => {
                    if (!active || !payload?.length) return null;
                    const pt = payload[0].payload as (typeof dailyGdpSeries)[number];
                    const isUp = pt.deltaPct > 0;
                    const isDown = pt.deltaPct < 0;
                    return (
                      <div className="rounded-xl bg-[#182C61]/85 border border-[#d4af37]/80 px-3 py-2.5 shadow-2xl text-xs space-y-1.5">
                        <div className="text-[10px] font-semibold text-amber-300">{pt.fullDate}</div>
                        <div className="flex items-baseline justify-between gap-3">
                          <span className="font-mono-num font-bold text-white text-sm">
                            {formatFullGBP(pt.total)}
                          </span>
                          <span
                            className={`text-[10px] font-mono-num font-bold px-1.5 py-0.5 rounded ${
                              isUp
                                ? 'bg-emerald-500/20 text-emerald-300'
                                : isDown
                                ? 'bg-rose-500/20 text-rose-300'
                                : 'bg-slate-700/60 text-slate-300'
                            }`}
                          >
                            {formatDeltaPct(pt.deltaPct)}
                          </span>
                        </div>
                        <div className="pt-1 border-t border-white/10 space-y-0.5 text-[10px] font-mono-num text-slate-300">
                          <div className="flex justify-between gap-4">
                            <span className="text-sky-300">Privado:</span>
                            <span>{formatFullGBP(pt.privateFlow)}</span>
                          </div>
                          <div className="flex justify-between gap-4">
                            <span className="text-amber-300">Público &amp; Salários:</span>
                            <span>{formatFullGBP(pt.publicFlow)}</span>
                          </div>
                          <div className="flex justify-between gap-4">
                            <span className="text-violet-300">Finanças:</span>
                            <span>{formatFullGBP(pt.financeFlow)}</span>
                          </div>
                        </div>
                      </div>
                    );
                  }}
                />
                <Bar dataKey="total" radius={[6, 6, 0, 0]} maxBarSize={24}>
                  {dailyGdpSeries.map((entry, idx) => {
                    const isPeakOrLast =
                      idx === dailyGdpSeries.length - 1 ||
                      (peakDayValue > 0 && entry.total === peakDayValue);
                    const isActive = activeBarIdx === idx;
                    const fillUrl = isPeakOrLast
                      ? isActive
                        ? 'url(#gdpBarGoldActive)'
                        : 'url(#gdpBarGold)'
                      : isActive
                      ? 'url(#gdpBarBlueActive)'
                      : 'url(#gdpBarBlue)';
                    return (
                      <Cell
                        key={entry.key}
                        fill={fillUrl}
                        stroke={isActive ? (isPeakOrLast ? '#fef9c3' : '#e0f2fe') : 'none'}
                        strokeWidth={isActive ? 1.5 : 0}
                      />
                    );
                  })}
                </Bar>
              </BarChart>
            </ResponsiveContainer>
          </div>

          <div className="flex justify-end pt-1">
            <button
              type="button"
              onClick={() => setShowTable((prev) => !prev)}
              className="px-3 py-1.5 rounded-lg bg-[#182C61]/85 hover:bg-[#1e3a8a]/70 border border-blue-400/25 text-[11px] font-semibold text-slate-200 inline-flex items-center gap-1.5 transition-colors"
            >
              <Table2 className="w-3.5 h-3.5 text-amber-400" />
              <span>{showTable ? 'Ocultar tabela detalhada' : 'Ver tabela detalhada'}</span>
              {showTable ? <ChevronUp className="w-3.5 h-3.5" /> : <ChevronDown className="w-3.5 h-3.5" />}
            </button>
          </div>

          {showTable && (
            <div className="pt-2 border-t border-white/10 overflow-x-auto max-h-64 overflow-y-auto">
              <table className="w-full text-[11px] font-mono-num">
                <thead className="sticky top-0 bg-[#182C61]/85 text-slate-300">
                  <tr>
                    <th className="text-left px-2.5 py-2 font-sans font-semibold">Data</th>
                    <th className="text-right px-2.5 py-2 font-sans font-semibold">Privado</th>
                    <th className="text-right px-2.5 py-2 font-sans font-semibold">Público &amp; Salários</th>
                    <th className="text-right px-2.5 py-2 font-sans font-semibold">Finanças</th>
                    <th className="text-right px-2.5 py-2 font-sans font-semibold text-amber-300">Total (£)</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-white/5">
                  {[...dailyGdpSeries].reverse().map((row) => (
                    <tr key={row.key} className="hover:bg-[#1e293b]/60">
                      <td className="px-2.5 py-1.5 text-slate-200 whitespace-nowrap">{row.fullDate}</td>
                      <td className="px-2.5 py-1.5 text-right text-sky-300 whitespace-nowrap">{formatGBP(row.privateFlow)}</td>
                      <td className="px-2.5 py-1.5 text-right text-emerald-300 whitespace-nowrap">{formatGBP(row.publicFlow)}</td>
                      <td className="px-2.5 py-1.5 text-right text-violet-300 whitespace-nowrap">{formatGBP(row.financeFlow)}</td>
                      <td className="px-2.5 py-1.5 text-right font-bold text-amber-300 whitespace-nowrap">{formatGBP(row.total)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      </div>

      {/* 2. RANKING DO PIB POR NAÇÕES & REGIÕES (1º AO 4º LUGAR) */}
      <div className="rounded-2xl bg-[#182C61]/85 border border-blue-400/25 p-4 sm:p-5 space-y-4 shadow-md">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <Award className="w-5 h-5 text-amber-400 shrink-0" />
            <div>
              <h3 className="font-display text-base sm:text-lg font-bold text-white">
                Ranking do PIB por Nações &amp; Regiões (30 dias)
              </h3>
              <p className="text-[11px] text-slate-300">
                Ordem decrescente conectada às empresas, empregos, imóveis, tesouros e alíquotas reais do Firebase.
              </p>
            </div>
          </div>
          <div className="px-3 py-1 rounded-xl bg-[#182C61]/85 border border-blue-400/20 text-[11px] font-mono-num text-amber-300">
            Total Regional: <strong>{formatGBP(nationRanking.totalRegionalGdp)}</strong>
          </div>
        </div>

        <div className="space-y-3">
          {nationRanking.items.map((item, idx) => {
            const medalCls = RANK_MEDAL_STYLE[idx] || RANK_MEDAL_STYLE[3];
            const barColor = NATION_BAR_COLORS[item.id];
            return (
              <div
                key={item.id}
                className="rounded-2xl bg-[#182C61]/85 border border-blue-400/25 p-4 space-y-3 hover:border-amber-400/45 transition-colors"
              >
                {/* Topo: Medalha + Nome + Valor £ */}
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
                        Capital: {item.capital} · {item.citizensCount} cidadão(ãos)
                      </div>
                    </div>
                  </div>
                  <div className="text-right shrink-0">
                    <div className="font-display text-lg sm:text-xl font-bold text-white font-mono-num">
                      {formatGBP(item.gdpGBP)}
                    </div>
                    <div className="text-[11px] font-bold text-amber-300 font-mono-num">
                      {item.sharePct.toFixed(1).replace('.', ',')}% do PIB
                    </div>
                  </div>
                </div>

                {/* Barra de Progresso de Participação no PIB */}
                <div className="h-2.5 w-full rounded-full bg-[#182C61]/85 overflow-hidden border border-[#D4AF37]/40">
                  <div
                    style={{
                      width: `${Math.min(100, Math.max(0, item.sharePct))}%`,
                      backgroundColor: barColor,
                    }}
                    className="h-full rounded-full transition-all"
                  />
                </div>

                {/* Badges Reais: Arrecadação, Empregos/Empresas e Alíquotas Locais */}
                <div className="flex flex-wrap items-center gap-1.5 text-[10px] sm:text-[11px]">
                  <span className="px-2.5 py-1 rounded-lg bg-emerald-500/15 border border-emerald-400/30 text-emerald-200 font-mono-num inline-flex items-center gap-1">
                    <Receipt className="w-3 h-3 text-emerald-400 shrink-0" />
                    arrecadou <strong>{formatGBP(item.taxesCollectedGBP)}</strong>
                  </span>
                  <span className="px-2.5 py-1 rounded-lg bg-sky-500/15 border border-sky-400/30 text-sky-200 font-mono-num inline-flex items-center gap-1">
                    <Building2 className="w-3 h-3 text-sky-400 shrink-0" />
                    {item.companiesCount} empresa(s)
                  </span>
                  <span className="px-2.5 py-1 rounded-lg bg-blue-500/15 border border-blue-400/30 text-blue-200 font-mono-num inline-flex items-center gap-1">
                    <Briefcase className="w-3 h-3 text-blue-300 shrink-0" />
                    {item.jobsCount} emprego(s)
                  </span>
                  <span className="px-2.5 py-1 rounded-lg bg-indigo-500/15 border border-indigo-400/30 text-indigo-200 font-mono-num">
                    Residencial: <strong>{formatGBP(taxRates.propertyTaxGBP)}</strong>/mês
                  </span>
                  <span className="px-2.5 py-1 rounded-lg bg-amber-500/15 border border-amber-400/30 text-amber-200 font-mono-num">
                    IVA: <strong>{item.localTaxRate}%</strong>
                  </span>
                  <span className="px-2.5 py-1 rounded-lg bg-teal-500/15 border border-teal-400/30 text-teal-200 font-mono-num">
                    Corporativo: <strong>{taxRates.corporateTaxPct}%</strong>
                  </span>
                </div>
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
}
