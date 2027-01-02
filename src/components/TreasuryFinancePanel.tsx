import React, { useMemo, useState } from 'react';
import {
  Area,
  AreaChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import {
  ArrowDownLeft,
  ArrowUpRight,
  Building2,
  GraduationCap,
  Landmark,
  MapPin,
  Scale,
  TrendingDown,
  TrendingUp,
  Users,
  Wallet,
} from 'lucide-react';
import { formatGBP } from '../data/ukData';
import type {
  BankTransaction,
  Company,
  GovernmentBudget,
  OpenContract,
  WorldState,
} from '../types/game';

interface TreasuryFinancePanelProps {
  world: WorldState;
  treasuryTransactions?: BankTransaction[];
  openContracts?: OpenContract[];
  nsiCompany?: Company | null;
  fallbackBudgetAlloc?: {
    educationGBP: number;
    justiceSecurityGBP: number;
    tradeTechGBP: number;
    devolvedTransfersGBP: number;
    publicDebtServiceGBP: number;
  };
  fallbackTaxRatePct?: number;
  onOpenBank?: () => void;
  contextLabel?: string;
}

type PeriodDays = 7 | 15 | 30;

interface NormalizedMovement {
  id: string;
  isInflow: boolean;
  categoryLabel: string;
  description: string;
  amountGBP: number;
  createdAt: number;
  actor: string;
}

interface DayPoint {
  key: string;
  label: string;
  fullDate: string;
  revenues: number;
  expenses: number;
  balance: number;
  balanceDeltaPct: number;
  revDeltaPct: number;
  expDeltaPct: number;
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

function GlowingActiveDot(props: {
  cx?: number;
  cy?: number;
  halo: string;
  fill: string;
}) {
  const { cx, cy, halo, fill } = props;
  if (cx === undefined || cy === undefined) return null;
  return (
    <g>
      <circle cx={cx} cy={cy} r={10} fill={halo} />
      <circle cx={cx} cy={cy} r={5.5} fill={fill} stroke="#0f172a" strokeWidth={2} />
    </g>
  );
}

function classifyTxCategory(tx: BankTransaction): string {
  const desc = (tx.description || '').toLowerCase();
  if (desc.includes('cartório') || desc.includes('emolumento') || desc.includes('certidão') || desc.includes('identidade')) {
    return 'Taxa de Cartório';
  }
  if (desc.includes('incorporação')) return 'Empresas';
  if (tx.category === 'tax' || desc.includes('imposto') || desc.includes('tribut') || desc.includes('seguro nacional')) {
    return 'Tributo';
  }
  if (tx.category === 'salary' || desc.includes('folha') || desc.includes('salár')) return 'Folha Salarial';
  if (desc.includes('licitaç') || desc.includes('contrato')) return 'Licitação / Contrato';
  if (tx.category === 'gilts' || desc.includes('título')) return 'Dívida / Títulos';
  if (tx.category === 'savings' || tx.category === 'savings_yield') return 'NS&I / Poupança';
  if (tx.category === 'company' || tx.category === 'dividend') return 'Estatal / Empresa';
  return 'Tesouro';
}

function sumOfficeSalaries(budget: GovernmentBudget | null): number {
  if (!budget?.officeSalariesGBP) return 0;
  return Object.values(budget.officeSalariesGBP).reduce((acc, v) => acc + (Number(v) || 0), 0);
}

export function TreasuryFinancePanel({
  world,
  treasuryTransactions = [],
  openContracts = [],
  nsiCompany,
  fallbackBudgetAlloc,
  fallbackTaxRatePct = 20,
  onOpenBank,
  contextLabel,
}: TreasuryFinancePanelProps) {
  const [period, setPeriod] = useState<PeriodDays>(7);

  const budgets = useMemo(() => world.budgets || [], [world.budgets]);
  const activeBudget = useMemo(
    () => budgets.find((b) => b.status === 'approved') || budgets[0] || null,
    [budgets],
  );
  const currentTaxPct = activeBudget?.taxRatePct ?? fallbackTaxRatePct;
  const nsiRate = nsiCompany?.savingsInterestRatePct ?? 4.25;

  const allMovements = useMemo<NormalizedMovement[]>(() => {
    if (treasuryTransactions.length > 0) {
      return treasuryTransactions
        .map((tx) => {
          const isInflow =
            tx.toId === 'treasury' || (tx.category === 'tax' && tx.fromId !== 'treasury');
          return {
            id: tx.id,
            isInflow,
            categoryLabel: classifyTxCategory(tx),
            description: tx.description || tx.toName || tx.fromName || 'Movimentação do Tesouro',
            amountGBP: Math.max(0, Number(tx.amountGBP) || 0),
            createdAt: typeof tx.createdAt === 'number' && tx.createdAt > 0 ? tx.createdAt : Date.now(),
            actor: isInflow ? tx.fromName || 'Contribuinte' : tx.toName || 'Beneficiário',
          };
        })
        .sort((a, b) => b.createdAt - a.createdAt);
    }

    const fallback: NormalizedMovement[] = [
      ...budgets
        .filter((b) => b.payrollPaidAt)
        .map((b) => ({
          id: `bud_${b.id}`,
          isInflow: false,
          categoryLabel: 'Folha Salarial',
          description: `Pagamento de Folha & Repasses · ${b.title}`,
          amountGBP: Math.max(0, Number(b.totalGBP) || 0),
          createdAt: b.payrollPaidAt || b.updatedAt || b.createdAt || Date.now(),
          actor: b.payrollPaidByName || 'Tesouro de Sua Majestade',
        })),
      ...(world.tenders || [])
        .filter((t) => t.status === 'awarded')
        .map((t) => ({
          id: `ten_${t.id}`,
          isInflow: false,
          categoryLabel: 'Licitação',
          description: `Licitação Adjudicada · ${t.title}`,
          amountGBP: Math.max(0, Number(t.budgetGBP) || 0),
          createdAt: t.createdAt || Date.now(),
          actor: t.winnerCompanyName || 'Fornecedor Público',
        })),
      ...openContracts.map((c) => ({
        id: `ctr_${c.id}`,
        isInflow: false,
        categoryLabel: 'Contrato Aberto',
        description: `Contrato Aberto · ${c.title}`,
        amountGBP: Math.max(0, Number(c.amountGBP) || 0),
        createdAt: c.createdAt || Date.now(),
        actor: c.companyName || c.authorName,
      })),
    ];

    return fallback.sort((a, b) => b.createdAt - a.createdAt);
  }, [treasuryTransactions, budgets, world.tenders, openContracts]);

  const dailySeries = useMemo<DayPoint[]>(() => {
    const now = new Date();
    now.setHours(12, 0, 0, 0);

    const days: { key: string; label: string; fullDate: string }[] = [];
    const byKey = new Map<string, { rev: number; exp: number }>();

    for (let i = period - 1; i >= 0; i -= 1) {
      const d = new Date(now.getTime() - i * 86_400_000);
      const key = toDayKey(d.getTime());
      const label = d.toLocaleDateString('pt-BR', { day: '2-digit', month: '2-digit' });
      const fullDate = d.toLocaleDateString('pt-BR', { day: '2-digit', month: 'short', year: 'numeric' });
      byKey.set(key, { rev: 0, exp: 0 });
      days.push({ key, label, fullDate });
    }

    for (const mov of allMovements) {
      const k = toDayKey(mov.createdAt);
      const bucket = byKey.get(k);
      if (bucket) {
        if (mov.isInflow) bucket.rev += mov.amountGBP;
        else bucket.exp += mov.amountGBP;
      }
    }

    let runningBalance = Number(world.treasuryBalance) || 0;
    const result: DayPoint[] = new Array(days.length);
    for (let i = days.length - 1; i >= 0; i -= 1) {
      const d = days[i];
      const bucket = byKey.get(d.key) || { rev: 0, exp: 0 };
      result[i] = {
        key: d.key,
        label: d.label,
        fullDate: d.fullDate,
        revenues: Math.round(bucket.rev * 100) / 100,
        expenses: Math.round(bucket.exp * 100) / 100,
        balance: Math.max(0, Math.round(runningBalance * 100) / 100),
        balanceDeltaPct: 0,
        revDeltaPct: 0,
        expDeltaPct: 0,
      };
      runningBalance = runningBalance - (bucket.rev - bucket.exp);
    }

    for (let i = 1; i < result.length; i += 1) {
      const prev = result[i - 1];
      const curr = result[i];
      curr.balanceDeltaPct =
        prev.balance > 0 ? ((curr.balance - prev.balance) / prev.balance) * 100 : 0;
      curr.revDeltaPct =
        prev.revenues > 0
          ? ((curr.revenues - prev.revenues) / prev.revenues) * 100
          : curr.revenues > 0
          ? 100
          : 0;
      curr.expDeltaPct =
        prev.expenses > 0
          ? ((curr.expenses - prev.expenses) / prev.expenses) * 100
          : curr.expenses > 0
          ? 100
          : 0;
    }

    return result;
  }, [allMovements, period, world.treasuryBalance]);

  const balanceScale = useMemo(() => {
    const vals = dailySeries.map((d) => d.balance);
    if (vals.length === 0) return { domain: [0, 100] as [number, number], ticks: [0, 50, 100] };
    const min = Math.min(...vals);
    const max = Math.max(...vals);
    let yMin: number;
    let yMax: number;
    if (max === min) {
      const pad = Math.max(100, Math.round(Math.abs(max) * 0.0005));
      yMin = Math.max(0, Math.floor(min - pad));
      yMax = Math.ceil(max + pad);
    } else {
      const span = max - min;
      const pad = Math.max(25, Math.ceil(span * 0.22));
      yMin = Math.max(0, Math.floor(min - pad));
      yMax = Math.ceil(max + pad);
    }
    const step = (yMax - yMin) / 4;
    const ticks = [0, 1, 2, 3, 4].map((i) => Math.round(yMin + step * i));
    return { domain: [yMin, yMax] as [number, number], ticks };
  }, [dailySeries]);

  const periodTotals = useMemo(() => {
    const revenues = dailySeries.reduce((s, d) => s + d.revenues, 0);
    const expenses = dailySeries.reduce((s, d) => s + d.expenses, 0);
    const net = revenues - expenses;
    return { revenues, expenses, net };
  }, [dailySeries]);

  const budgetCategories = useMemo(() => {
    const alloc = activeBudget?.allocations || fallbackBudgetAlloc || {
      educationGBP: 0,
      justiceSecurityGBP: 0,
      tradeTechGBP: 0,
      devolvedTransfersGBP: 0,
      publicDebtServiceGBP: 0,
    };

    const salariesCeiling: number =
      sumOfficeSalaries(activeBudget) > 0
        ? sumOfficeSalaries(activeBudget)
        : alloc.publicDebtServiceGBP || 0;

    const audits = world.auditReports || [];
    const auditSpendFor = (matchIds: string[]) =>
      audits
        .filter((a) => a.targetType === 'ministry' && a.ministryId && matchIds.includes(a.ministryId))
        .reduce((s, a) => s + (Number(a.amountAuditedGBP) || 0), 0);

    const txExpenseMatch = (terms: string[]) =>
      allMovements
        .filter((m) => !m.isInflow && terms.some((t) => m.description.toLowerCase().includes(t)))
        .reduce((s, m) => s + m.amountGBP, 0);

    const contractsSum =
      openContracts.reduce((s, c) => s + (Number(c.amountGBP) || 0), 0) +
      (world.tenders || [])
        .filter((t) => t.status === 'awarded')
        .reduce((s, t) => s + (Number(t.budgetGBP) || 0), 0);

    const paidSalariesSum =
      budgets
        .filter((b) => b.payrollPaidAt)
        .reduce((s, b) => s + (sumOfficeSalaries(b) || 0), 0) ||
      txExpenseMatch(['folha', 'salár', 'salary']);

    const eduSpent = Math.max(
      auditSpendFor(['education']),
      txExpenseMatch(['educaç', 'escola', 'universidade', 'bolsa']),
    );
    const jusSpent = Math.max(
      auditSpendFor(['justice', 'home']),
      txExpenseMatch(['justiç', 'seguranç', 'polícia', 'suprema', 'cps']),
    );
    const trdSpent = Math.max(
      auditSpendFor(['trade']),
      contractsSum > 0 ? contractsSum : txExpenseMatch(['comércio', 'indústr', 'habitaç', 'licitaç', 'contrato']),
    );
    const devSpent = txExpenseMatch(['escócia', 'gales', 'irlanda', 'regional', 'repasses regionais']);

    const raw = [
      {
        id: 'edu',
        label: 'Educação',
        approved: alloc.educationGBP || 0,
        spent: eduSpent,
        color: '#f59e0b',
        bgSoft: 'bg-amber-500/15',
        textClass: 'text-amber-300',
        icon: GraduationCap,
      },
      {
        id: 'jus',
        label: 'Justiça',
        approved: alloc.justiceSecurityGBP || 0,
        spent: jusSpent,
        color: '#f43f5e',
        bgSoft: 'bg-rose-500/15',
        textClass: 'text-rose-300',
        icon: Scale,
      },
      {
        id: 'trd',
        label: 'Comércio',
        approved: alloc.tradeTechGBP || 0,
        spent: trdSpent,
        color: '#0ea5e9',
        bgSoft: 'bg-sky-500/15',
        textClass: 'text-sky-300',
        icon: Building2,
      },
      {
        id: 'dev',
        label: 'Regiões',
        approved: alloc.devolvedTransfersGBP || 0,
        spent: devSpent,
        color: '#14b8a6',
        bgSoft: 'bg-teal-500/15',
        textClass: 'text-teal-300',
        icon: MapPin,
      },
      {
        id: 'sal',
        label: 'Folha Salarial',
        approved: salariesCeiling,
        spent: paidSalariesSum,
        color: '#10b981',
        bgSoft: 'bg-emerald-500/15',
        textClass: 'text-emerald-300',
        icon: Users,
      },
    ];

    const totalApproved = raw.reduce((s, r) => s + r.approved, 0);
    return { items: raw, totalApproved };
  }, [activeBudget, fallbackBudgetAlloc, world.auditReports, world.tenders, allMovements, openContracts, budgets]);

  const recentStatement = allMovements.slice(0, 10);

  return (
    <div className="space-y-4">
      {/* Cabeçalho do Demonstrativo + Filtro de Período (7 / 15 / 30 dias) */}
      <div className="rounded-2xl bg-[#182C61]/85 border border-blue-400/25 p-4 sm:p-5 space-y-4 shadow-md">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div className="space-y-1 min-w-0">
            <div className="flex items-center gap-2 text-[11px] font-bold uppercase tracking-wider text-amber-300">
              <Wallet className="w-3.5 h-3.5 text-amber-400 shrink-0" />
              <span>{contextLabel || 'Tesouro de Sua Majestade · Demonstrativo Financeiro'}</span>
            </div>
            <div className="flex flex-wrap items-baseline gap-x-3 gap-y-1">
              <div className="font-display text-2xl sm:text-3xl font-bold text-white font-mono-num">
                {formatGBP(world.treasuryBalance)}
              </div>
              <span className="text-xs text-slate-300">
                Alíquota: <strong className="text-amber-300 font-mono-num">{currentTaxPct}%</strong> · NS&amp;I:{' '}
                <strong className="text-emerald-300 font-mono-num">{nsiRate.toFixed(2)}% a.a.</strong>
              </span>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <div className="inline-flex items-center rounded-xl bg-[#182C61]/85 border border-blue-400/20 p-1">
              {([7, 15, 30] as PeriodDays[]).map((d) => {
                const active = period === d;
                return (
                  <button
                    key={d}
                    type="button"
                    onClick={() => setPeriod(d)}
                    className={`px-3 py-1.5 rounded-lg text-[11px] font-bold transition-all whitespace-nowrap ${
                      active
                        ? 'bg-[#d4af37] text-[#0f172a] shadow-xs'
                        : 'text-slate-300 hover:text-white hover:bg-[#1e293b]'
                    }`}
                  >
                    {d} dias
                  </button>
                );
              })}
            </div>
            {onOpenBank && (
              <button
                type="button"
                onClick={onOpenBank}
                className="px-3 py-2 rounded-xl bg-emerald-500/15 hover:bg-emerald-500/25 border border-emerald-400/40 text-emerald-300 text-[11px] font-bold inline-flex items-center gap-1.5 whitespace-nowrap transition-colors"
              >
                <Landmark className="w-3.5 h-3.5 text-emerald-400 shrink-0" />
                <span>Abrir Banco da Inglaterra</span>
              </button>
            )}
          </div>
        </div>

        {/* 3 Mini-cards: Receitas, Despesas, Resultado (sempre lado a lado em 3 colunas) */}
        <div className="grid grid-cols-3 gap-2 sm:gap-3">
          <div className="rounded-xl bg-[#1e293b]/90 border border-emerald-400/25 p-2.5 sm:p-3.5 flex items-center justify-between gap-1.5 min-w-0">
            <div className="min-w-0">
              <div className="text-[9.5px] sm:text-[11px] font-semibold text-emerald-300/90 uppercase tracking-wider leading-tight">
                Receitas ({period}d)
              </div>
              <div className="font-display text-xs sm:text-xl font-bold text-white font-mono-num mt-0.5 truncate" title={formatGBP(periodTotals.revenues)}>
                {formatGBP(periodTotals.revenues)}
              </div>
            </div>
            <div className="hidden sm:flex w-9 h-9 rounded-xl bg-emerald-500/15 border border-emerald-400/30 items-center justify-center shrink-0">
              <ArrowDownLeft className="w-4 h-4 text-emerald-400" />
            </div>
          </div>

          <div className="rounded-xl bg-[#1e293b]/90 border border-rose-400/25 p-2.5 sm:p-3.5 flex items-center justify-between gap-1.5 min-w-0">
            <div className="min-w-0">
              <div className="text-[9.5px] sm:text-[11px] font-semibold text-rose-300/90 uppercase tracking-wider leading-tight">
                Despesas ({period}d)
              </div>
              <div className="font-display text-xs sm:text-xl font-bold text-white font-mono-num mt-0.5 truncate" title={formatGBP(periodTotals.expenses)}>
                {formatGBP(periodTotals.expenses)}
              </div>
            </div>
            <div className="hidden sm:flex w-9 h-9 rounded-xl bg-rose-500/15 border border-rose-400/30 items-center justify-center shrink-0">
              <ArrowUpRight className="w-4 h-4 text-rose-400" />
            </div>
          </div>

          <div
            className={`rounded-xl bg-[#1e293b]/90 border p-2.5 sm:p-3.5 flex items-center justify-between gap-1.5 min-w-0 ${
              periodTotals.net >= 0 ? 'border-amber-400/35' : 'border-rose-400/40'
            }`}
          >
            <div className="min-w-0">
              <div
                className={`text-[9.5px] sm:text-[11px] font-semibold uppercase tracking-wider leading-tight ${
                  periodTotals.net > 0
                    ? 'text-emerald-300'
                    : periodTotals.net < 0
                    ? 'text-rose-300'
                    : 'text-amber-300'
                }`}
              >
                {periodTotals.net > 0
                  ? 'Superávit'
                  : periodTotals.net < 0
                  ? 'Déficit'
                  : 'Resultado'}
              </div>
              <div
                className={`font-display text-xs sm:text-xl font-bold font-mono-num mt-0.5 truncate ${
                  periodTotals.net > 0
                    ? 'text-emerald-300'
                    : periodTotals.net < 0
                    ? 'text-rose-300'
                    : 'text-white'
                }`}
                title={`${periodTotals.net > 0 ? '+' : ''}${formatGBP(periodTotals.net)}`}
              >
                {periodTotals.net > 0 ? '+' : ''}
                {formatGBP(periodTotals.net)}
              </div>
            </div>
            <div
              className={`hidden sm:flex w-9 h-9 rounded-xl border items-center justify-center shrink-0 ${
                periodTotals.net >= 0
                  ? 'bg-amber-500/15 border-amber-400/35 text-amber-400'
                  : 'bg-rose-500/15 border-rose-400/35 text-rose-400'
              }`}
            >
              {periodTotals.net >= 0 ? (
                <TrendingUp className="w-4 h-4" />
              ) : (
                <TrendingDown className="w-4 h-4" />
              )}
            </div>
          </div>
        </div>

        {/* Dois Gráficos Profissionais Recharts (curvas suaves, gradientes luminosos e crosshair) */}
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-3.5">
          {/* Gráfico 1: Evolução do Saldo em Caixa (£) */}
          <div className="rounded-xl bg-[#182C61]/85 border border-blue-400/20 p-3.5 space-y-2">
            <div>
              <div className="text-xs font-bold text-white">Evolução do Saldo em Caixa (£)</div>
              <div className="text-[10px] text-slate-400">
                Valores exatos em libras · últimos {period} dias
              </div>
            </div>
            <div className="h-[220px] w-full">
              <ResponsiveContainer width="100%" height="100%">
                <AreaChart data={dailySeries} margin={{ top: 12, right: 12, left: 2, bottom: 0 }}>
                  <defs>
                    <linearGradient id="rechartsBalanceGrad" x1="0" y1="0" x2="0" y2="1">
                      <stop offset="0%" stopColor="#fde68a" stopOpacity={0.5} />
                      <stop offset="45%" stopColor="#d4af37" stopOpacity={0.28} />
                      <stop offset="100%" stopColor="#d4af37" stopOpacity={0.02} />
                    </linearGradient>
                  </defs>
                  <CartesianGrid stroke="rgba(148,163,184,0.16)" strokeDasharray="2 4" vertical={false} />
                  <XAxis
                    dataKey="label"
                    tick={{ fill: '#94a3b8', fontSize: 10, fontFamily: 'IBM Plex Mono, monospace' }}
                    axisLine={false}
                    tickLine={false}
                    minTickGap={16}
                  />
                  <YAxis
                    domain={balanceScale.domain}
                    ticks={balanceScale.ticks}
                    tickFormatter={formatFullGBP}
                    tick={{ fill: '#cbd5e1', fontSize: 9.5, fontFamily: 'IBM Plex Mono, monospace' }}
                    axisLine={false}
                    tickLine={false}
                    width={96}
                  />
                  <Tooltip
                    cursor={{ stroke: 'rgba(212,175,55,0.6)', strokeWidth: 1, strokeDasharray: '4 4' }}
                    content={({ active, payload }) => {
                      if (!active || !payload?.length) return null;
                      const pt = payload[0].payload as DayPoint;
                      const isUp = pt.balanceDeltaPct > 0;
                      const isDown = pt.balanceDeltaPct < 0;
                      return (
                        <div className="rounded-xl bg-[#182C61]/85 border border-[#d4af37]/80 px-3 py-2.5 shadow-2xl text-xs space-y-1">
                          <div className="text-[10px] font-semibold text-amber-300">{pt.fullDate}</div>
                          <div className="font-mono-num font-bold text-white text-sm">
                            {formatFullGBP(pt.balance)}
                          </div>
                          <div
                            className={`text-[10px] font-mono-num font-bold inline-flex items-center gap-1 px-1.5 py-0.5 rounded ${
                              isUp
                                ? 'bg-emerald-500/20 text-emerald-300'
                                : isDown
                                ? 'bg-rose-500/20 text-rose-300'
                                : 'bg-slate-700/60 text-slate-300'
                            }`}
                          >
                            <span>Variação diária: {formatDeltaPct(pt.balanceDeltaPct)}</span>
                          </div>
                        </div>
                      );
                    }}
                  />
                  <Area
                    type="monotone"
                    dataKey="balance"
                    stroke="#d4af37"
                    strokeWidth={3}
                    fillOpacity={1}
                    fill="url(#rechartsBalanceGrad)"
                    dot={false}
                    activeDot={(dotProps) => (
                      <GlowingActiveDot
                        cx={dotProps.cx}
                        cy={dotProps.cy}
                        halo="rgba(253,230,138,0.28)"
                        fill="#fde68a"
                      />
                    )}
                  />
                </AreaChart>
              </ResponsiveContainer>
            </div>
          </div>

          {/* Gráfico 2: Receitas vs Despesas */}
          <div className="rounded-xl bg-[#182C61]/85 border border-blue-400/20 p-3.5 space-y-2">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <div className="text-xs font-bold text-white">Receitas vs. Despesas por Dia</div>
                <div className="flex items-center gap-3 text-[10px] text-slate-300 mt-0.5">
                  <span className="inline-flex items-center gap-1">
                    <span className="w-2.5 h-2.5 rounded-full bg-emerald-400" />
                    Receitas
                  </span>
                  <span className="inline-flex items-center gap-1">
                    <span className="w-2.5 h-2.5 rounded-full bg-rose-400" />
                    Despesas
                  </span>
                </div>
              </div>
            </div>
            <div className="h-[220px] w-full">
              <ResponsiveContainer width="100%" height="100%">
                <AreaChart data={dailySeries} margin={{ top: 12, right: 12, left: 2, bottom: 0 }}>
                  <defs>
                    <linearGradient id="rechartsRevGrad" x1="0" y1="0" x2="0" y2="1">
                      <stop offset="0%" stopColor="#6ee7b7" stopOpacity={0.48} />
                      <stop offset="50%" stopColor="#10b981" stopOpacity={0.22} />
                      <stop offset="100%" stopColor="#10b981" stopOpacity={0.02} />
                    </linearGradient>
                    <linearGradient id="rechartsExpGrad" x1="0" y1="0" x2="0" y2="1">
                      <stop offset="0%" stopColor="#fda4af" stopOpacity={0.44} />
                      <stop offset="50%" stopColor="#fb7185" stopOpacity={0.2} />
                      <stop offset="100%" stopColor="#fb7185" stopOpacity={0.02} />
                    </linearGradient>
                  </defs>
                  <CartesianGrid stroke="rgba(148,163,184,0.16)" strokeDasharray="2 4" vertical={false} />
                  <XAxis
                    dataKey="label"
                    tick={{ fill: '#94a3b8', fontSize: 10, fontFamily: 'IBM Plex Mono, monospace' }}
                    axisLine={false}
                    tickLine={false}
                    minTickGap={16}
                  />
                  <YAxis
                    domain={[0, 'auto']}
                    tickFormatter={formatCompactGBP}
                    tick={{ fill: '#cbd5e1', fontSize: 10, fontFamily: 'IBM Plex Mono, monospace' }}
                    axisLine={false}
                    tickLine={false}
                    width={58}
                  />
                  <Tooltip
                    cursor={{ stroke: 'rgba(212,175,55,0.6)', strokeWidth: 1, strokeDasharray: '4 4' }}
                    content={({ active, payload }) => {
                      if (!active || !payload?.length) return null;
                      const pt = payload[0].payload as DayPoint;
                      return (
                        <div className="rounded-xl bg-[#182C61]/85 border border-[#d4af37]/80 px-3 py-2.5 shadow-2xl text-xs space-y-1.5">
                          <div className="text-[10px] font-semibold text-amber-300">{pt.fullDate}</div>
                          <div className="flex items-center justify-between gap-4 font-mono-num">
                            <span className="text-emerald-300">Receitas</span>
                            <div className="text-right">
                              <strong className="text-emerald-300">+{formatFullGBP(pt.revenues)}</strong>
                              <span className="block text-[9.5px] text-emerald-200/80">
                                {formatDeltaPct(pt.revDeltaPct)} vs dia ant.
                              </span>
                            </div>
                          </div>
                          <div className="flex items-center justify-between gap-4 font-mono-num pt-1 border-t border-white/10">
                            <span className="text-rose-300">Despesas</span>
                            <div className="text-right">
                              <strong className="text-rose-300">-{formatFullGBP(pt.expenses)}</strong>
                              <span className="block text-[9.5px] text-rose-200/80">
                                {formatDeltaPct(pt.expDeltaPct)} vs dia ant.
                              </span>
                            </div>
                          </div>
                        </div>
                      );
                    }}
                  />
                  <Area
                    type="monotone"
                    dataKey="revenues"
                    stroke="#10b981"
                    strokeWidth={3}
                    fillOpacity={1}
                    fill="url(#rechartsRevGrad)"
                    dot={false}
                    activeDot={(dotProps) => (
                      <GlowingActiveDot
                        cx={dotProps.cx}
                        cy={dotProps.cy}
                        halo="rgba(52,211,153,0.28)"
                        fill="#6ee7b7"
                      />
                    )}
                  />
                  <Area
                    type="monotone"
                    dataKey="expenses"
                    stroke="#fb7185"
                    strokeWidth={3}
                    fillOpacity={1}
                    fill="url(#rechartsExpGrad)"
                    dot={false}
                    activeDot={(dotProps) => (
                      <GlowingActiveDot
                        cx={dotProps.cx}
                        cy={dotProps.cy}
                        halo="rgba(251,113,133,0.28)"
                        fill="#fda4af"
                      />
                    )}
                  />
                </AreaChart>
              </ResponsiveContainer>
            </div>
          </div>
        </div>
      </div>

      {/* Para onde vai o orçamento */}
      <div className="rounded-2xl bg-[#182C61]/85 border border-blue-400/25 p-4 sm:p-5 space-y-4 shadow-md">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h4 className="font-display text-sm sm:text-base font-bold text-white">
              Para onde vai o orçamento
            </h4>
            <p className="text-[11px] text-slate-300">
              {activeBudget
                ? `Referência: ${activeBudget.title} (${activeBudget.status === 'approved' ? 'Aprovado' : 'Em tramitação'})`
                : 'Distribuição estimada das pastas do Tesouro'}
            </p>
          </div>
          <div className="px-3 py-1.5 rounded-xl bg-[#182C61]/85 border border-blue-400/20 text-[11px] font-mono-num">
            <span className="text-slate-400">Teto total: </span>
            <strong className="text-amber-300">{formatGBP(budgetCategories.totalApproved)}</strong>
          </div>
        </div>

        <div className="h-3.5 w-full rounded-full overflow-hidden flex bg-[#182C61]/85 border border-[#D4AF37]/40">
          {budgetCategories.totalApproved > 0 ? (
            budgetCategories.items.map((item) => {
              const share = (item.approved / budgetCategories.totalApproved) * 100;
              if (share <= 0) return null;
              return (
                <div
                  key={item.id}
                  title={`${item.label}: ${formatGBP(item.approved)} (${share.toFixed(1)}%)`}
                  style={{ width: `${share}%`, backgroundColor: item.color }}
                  className="h-full transition-all first:rounded-l-full last:rounded-r-full"
                />
              );
            })
          ) : (
            <div className="h-full w-full bg-slate-700/40" />
          )}
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-2.5">
          {budgetCategories.items.map((cat) => {
            const Icon = cat.icon;
            const sharePct =
              budgetCategories.totalApproved > 0
                ? (cat.approved / budgetCategories.totalApproved) * 100
                : 0;
            const execPct = cat.approved > 0 ? (cat.spent / cat.approved) * 100 : 0;
            return (
              <div
                key={cat.id}
                className="rounded-xl bg-[#1e293b]/90 border border-blue-400/20 p-3 space-y-2"
              >
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-1.5 min-w-0">
                    <div className={`w-6 h-6 rounded-lg ${cat.bgSoft} flex items-center justify-center shrink-0`}>
                      <Icon className={`w-3.5 h-3.5 ${cat.textClass}`} />
                    </div>
                    <span className="text-xs font-bold text-white leading-tight break-words">
                      {cat.label}
                    </span>
                  </div>
                  <span className="text-[10px] font-mono-num font-bold text-amber-300 shrink-0">
                    {sharePct.toFixed(0)}%
                  </span>
                </div>

                <div className="space-y-1">
                  <div className="h-2 w-full rounded-full bg-[#182C61]/85 overflow-hidden border border-[#D4AF37]/40">
                    <div
                      style={{
                        width: `${Math.min(100, Math.max(0, execPct))}%`,
                        backgroundColor: cat.color,
                      }}
                      className="h-full rounded-full transition-all"
                    />
                  </div>
                  <div className="flex items-center justify-between text-[10px] font-mono-num">
                    <span className="text-slate-300">{formatCompactGBP(cat.spent)} gasto</span>
                    <span className="text-slate-400">
                      {execPct.toFixed(0)}% / {formatCompactGBP(cat.approved)}
                    </span>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      </div>

      {/* Extrato de Últimas Movimentações do Tesouro */}
      <div className="rounded-2xl bg-[#182C61]/85 border border-blue-400/25 p-4 sm:p-5 space-y-3 shadow-md">
        <div className="flex items-center justify-between gap-2">
          <div className="text-xs font-bold uppercase tracking-wider text-amber-300">
            Últimas Movimentações do Tesouro
          </div>
          <span className="text-[10px] font-mono-num text-slate-300">
            {recentStatement.length} registro(s)
          </span>
        </div>

        {recentStatement.length === 0 ? (
          <div className="p-4 rounded-xl bg-[#182C61]/85 border border-blue-400/20 text-xs text-slate-300">
            Nenhuma movimentação registrada no Tesouro da União até o momento. Impostos arrecadados, taxas de cartório, pagamentos de folha e licitações aparecerão aqui automaticamente.
          </div>
        ) : (
          <div className="space-y-2 max-h-72 overflow-y-auto pr-1">
            {recentStatement.map((row) => (
              <div
                key={row.id}
                className="p-3 rounded-xl bg-[#1e293b]/85 border border-blue-400/15 flex items-center justify-between gap-3 text-xs"
              >
                <div className="flex items-center gap-2.5 min-w-0">
                  <div
                    className={`w-8 h-8 rounded-lg flex items-center justify-center shrink-0 ${
                      row.isInflow
                        ? 'bg-emerald-500/20 text-emerald-300 border border-emerald-400/30'
                        : 'bg-rose-500/20 text-rose-300 border border-rose-400/30'
                    }`}
                  >
                    {row.isInflow ? (
                      <ArrowDownLeft className="w-4 h-4" />
                    ) : (
                      <ArrowUpRight className="w-4 h-4" />
                    )}
                  </div>
                  <div className="min-w-0">
                    <div className="font-semibold text-white leading-snug break-words">
                      {row.description}
                    </div>
                    <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-[10px] text-slate-300 mt-0.5">
                      <span className="font-medium text-amber-300/90">{row.categoryLabel}</span>
                      {row.actor && <span>· {row.actor}</span>}
                      <span className="font-mono-num text-slate-400">
                        · {new Date(row.createdAt).toLocaleDateString('pt-BR')}
                      </span>
                    </div>
                  </div>
                </div>
                <span
                  className={`font-mono-num font-bold shrink-0 ${
                    row.isInflow ? 'text-emerald-300' : 'text-rose-300'
                  }`}
                >
                  {row.isInflow ? '+' : '-'} {formatGBP(row.amountGBP)}
                </span>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
