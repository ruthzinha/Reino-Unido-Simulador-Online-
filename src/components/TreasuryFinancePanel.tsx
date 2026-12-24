import React, { useMemo, useState } from 'react';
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
  rawCategory?: string;
}

interface DayPoint {
  key: string;
  label: string;
  fullDate: string;
  revenues: number;
  expenses: number;
  balance: number;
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

function classifyTxCategory(tx: BankTransaction): string {
  const desc = (tx.description || '').toLowerCase();
  if (desc.includes('cartório') || desc.includes('emolumento') || desc.includes('certidão') || desc.includes('identidade')) {
    return 'Taxa de Cartório';
  }
  if (tx.category === 'tax' || desc.includes('imposto') || desc.includes('tribut')) return 'Imposto';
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
  const [hoverBalanceIdx, setHoverBalanceIdx] = useState<number | null>(null);
  const [hoverCompareIdx, setHoverCompareIdx] = useState<number | null>(null);

  const budgets = useMemo(() => world.budgets || [], [world.budgets]);
  const activeBudget = useMemo(
    () => budgets.find((b) => b.status === 'approved') || budgets[0] || null,
    [budgets],
  );
  const currentTaxPct = activeBudget?.taxRatePct ?? fallbackTaxRatePct;
  const nsiRate = nsiCompany?.savingsInterestRatePct ?? 4.25;

  // Real movements list combining treasuryTransactions (primary) or paid budgets / tenders / contracts (fallback)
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
            rawCategory: tx.category,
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
          rawCategory: 'salary',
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
          rawCategory: 'contract',
        })),
      ...openContracts.map((c) => ({
        id: `ctr_${c.id}`,
        isInflow: false,
        categoryLabel: 'Contrato Aberto',
        description: `Contrato Aberto · ${c.title}`,
        amountGBP: Math.max(0, Number(c.amountGBP) || 0),
        createdAt: c.createdAt || Date.now(),
        actor: c.companyName || c.authorName,
        rawCategory: 'contract',
      })),
    ];

    return fallback.sort((a, b) => b.createdAt - a.createdAt);
  }, [treasuryTransactions, budgets, world.tenders, openContracts]);

  // Build daily series over the selected 7 / 15 / 30 days window
  const dailySeries = useMemo<DayPoint[]>(() => {
    const now = new Date();
    now.setHours(12, 0, 0, 0);

    const days: { key: string; label: string; fullDate: string; rev: number; exp: number }[] = [];
    const byKey = new Map<string, { rev: number; exp: number }>();

    for (let i = period - 1; i >= 0; i -= 1) {
      const d = new Date(now.getTime() - i * 86_400_000);
      const key = toDayKey(d.getTime());
      const label = d.toLocaleDateString('pt-BR', { day: '2-digit', month: '2-digit' });
      const fullDate = d.toLocaleDateString('pt-BR', { day: '2-digit', month: 'short', year: 'numeric' });
      byKey.set(key, { rev: 0, exp: 0 });
      days.push({ key, label, fullDate, rev: 0, exp: 0 });
    }

    for (const mov of allMovements) {
      const k = toDayKey(mov.createdAt);
      const bucket = byKey.get(k);
      if (bucket) {
        if (mov.isInflow) bucket.rev += mov.amountGBP;
        else bucket.exp += mov.amountGBP;
      }
    }

    // Walk backwards from current world.treasuryBalance to compute true historical end-of-day cash balance
    let runningBalance = Number(world.treasuryBalance) || 0;
    const result: DayPoint[] = new Array(days.length);
    for (let i = days.length - 1; i >= 0; i -= 1) {
      const d = days[i];
      const bucket = byKey.get(d.key) || { rev: 0, exp: 0 };
      result[i] = {
        key: d.key,
        label: d.label,
        fullDate: d.fullDate,
        revenues: bucket.rev,
        expenses: bucket.exp,
        balance: Math.max(0, runningBalance),
      };
      runningBalance = runningBalance - (bucket.rev - bucket.exp);
    }
    return result;
  }, [allMovements, period, world.treasuryBalance]);

  const periodTotals = useMemo(() => {
    const revenues = dailySeries.reduce((s, d) => s + d.revenues, 0);
    const expenses = dailySeries.reduce((s, d) => s + d.expenses, 0);
    const net = revenues - expenses;
    return { revenues, expenses, net };
  }, [dailySeries]);

  // Budget categories (Educação, Justiça, Comércio, Regiões, Folha Salarial)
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

    // Derive real spent per area from auditReports, paid payrolls, contracts and transactions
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

  // Chart geometry helpers
  const W = 520;
  const H = 190;
  const PAD = { top: 18, right: 16, bottom: 28, left: 56 };
  const plotW = W - PAD.left - PAD.right;
  const plotH = H - PAD.top - PAD.bottom;

  const balanceChart = useMemo(() => {
    const vals = dailySeries.map((d) => d.balance);
    const minRaw = Math.min(...vals, 0);
    const maxRaw = Math.max(...vals, 100);
    const span = maxRaw - minRaw || Math.max(100, maxRaw * 0.2);
    const yMin = Math.max(0, minRaw - span * 0.12);
    const yMax = maxRaw + span * 0.12;
    const ySpan = yMax - yMin || 1;

    const coords = dailySeries.map((d, i) => {
      const x = PAD.left + (dailySeries.length <= 1 ? plotW / 2 : (i / (dailySeries.length - 1)) * plotW);
      const y = PAD.top + plotH - ((d.balance - yMin) / ySpan) * plotH;
      return { x, y, d };
    });

    const linePath = coords.map((c, i) => `${i === 0 ? 'M' : 'L'} ${c.x.toFixed(1)} ${c.y.toFixed(1)}`).join(' ');
    const areaPath =
      coords.length > 0
        ? `${linePath} L ${coords[coords.length - 1].x.toFixed(1)} ${(PAD.top + plotH).toFixed(1)} L ${coords[0].x.toFixed(1)} ${(PAD.top + plotH).toFixed(1)} Z`
        : '';

    const yTicks = [0, 0.5, 1].map((t) => ({
      y: PAD.top + plotH - t * plotH,
      label: formatCompactGBP(yMin + t * ySpan),
    }));

    return { coords, linePath, areaPath, yTicks };
  }, [dailySeries, plotW, plotH]);

  const compareChart = useMemo(() => {
    const maxVal = Math.max(
      100,
      ...dailySeries.map((d) => Math.max(d.revenues, d.expenses)),
    );
    const yMax = maxVal * 1.15;

    const revCoords = dailySeries.map((d, i) => ({
      x: PAD.left + (dailySeries.length <= 1 ? plotW / 2 : (i / (dailySeries.length - 1)) * plotW),
      y: PAD.top + plotH - (d.revenues / yMax) * plotH,
      d,
    }));
    const expCoords = dailySeries.map((d, i) => ({
      x: PAD.left + (dailySeries.length <= 1 ? plotW / 2 : (i / (dailySeries.length - 1)) * plotW),
      y: PAD.top + plotH - (d.expenses / yMax) * plotH,
      d,
    }));

    const revPath = revCoords.map((c, i) => `${i === 0 ? 'M' : 'L'} ${c.x.toFixed(1)} ${c.y.toFixed(1)}`).join(' ');
    const expPath = expCoords.map((c, i) => `${i === 0 ? 'M' : 'L'} ${c.x.toFixed(1)} ${c.y.toFixed(1)}`).join(' ');
    const yTicks = [0, 0.5, 1].map((t) => ({
      y: PAD.top + plotH - t * plotH,
      label: formatCompactGBP(t * yMax),
    }));

    return { revCoords, expCoords, revPath, expPath, yTicks };
  }, [dailySeries, plotW, plotH]);

  const xLabelIndices = useMemo(() => {
    const n = dailySeries.length;
    if (n <= 1) return [0];
    if (n <= 7) return Array.from({ length: n }, (_, i) => i);
    const mid = Math.floor((n - 1) / 2);
    const q1 = Math.floor((n - 1) / 4);
    const q3 = Math.floor(((n - 1) * 3) / 4);
    return Array.from(new Set([0, q1, mid, q3, n - 1]));
  }, [dailySeries.length]);

  const recentStatement = allMovements.slice(0, 10);

  return (
    <div className="space-y-4">
      {/* Cabeçalho do Demonstrativo + Filtro de Período (7 / 15 / 30 dias) */}
      <div className="rounded-2xl bg-[#172554] border border-blue-400/25 p-4 sm:p-5 space-y-4 shadow-md">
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
            <div className="inline-flex items-center rounded-xl bg-[#0f172a] border border-blue-400/20 p-1">
              {([7, 15, 30] as PeriodDays[]).map((d) => {
                const active = period === d;
                return (
                  <button
                    key={d}
                    type="button"
                    onClick={() => {
                      setPeriod(d);
                      setHoverBalanceIdx(null);
                      setHoverCompareIdx(null);
                    }}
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

        {/* 3 Mini-cards: Receitas, Despesas, Resultado (Superávit / Déficit) */}
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
          <div className="rounded-xl bg-[#1e293b]/90 border border-emerald-400/25 p-3.5 flex items-center justify-between gap-2">
            <div className="min-w-0">
              <div className="text-[11px] font-semibold text-emerald-300/90 uppercase tracking-wider">
                Receitas ({period}d)
              </div>
              <div className="font-display text-lg sm:text-xl font-bold text-white font-mono-num mt-0.5">
                {formatGBP(periodTotals.revenues)}
              </div>
            </div>
            <div className="w-9 h-9 rounded-xl bg-emerald-500/15 border border-emerald-400/30 flex items-center justify-center shrink-0">
              <ArrowDownLeft className="w-4 h-4 text-emerald-400" />
            </div>
          </div>

          <div className="rounded-xl bg-[#1e293b]/90 border border-rose-400/25 p-3.5 flex items-center justify-between gap-2">
            <div className="min-w-0">
              <div className="text-[11px] font-semibold text-rose-300/90 uppercase tracking-wider">
                Despesas ({period}d)
              </div>
              <div className="font-display text-lg sm:text-xl font-bold text-white font-mono-num mt-0.5">
                {formatGBP(periodTotals.expenses)}
              </div>
            </div>
            <div className="w-9 h-9 rounded-xl bg-rose-500/15 border border-rose-400/30 flex items-center justify-center shrink-0">
              <ArrowUpRight className="w-4 h-4 text-rose-400" />
            </div>
          </div>

          <div
            className={`rounded-xl bg-[#1e293b]/90 border p-3.5 flex items-center justify-between gap-2 ${
              periodTotals.net >= 0 ? 'border-amber-400/35' : 'border-rose-400/40'
            }`}
          >
            <div className="min-w-0">
              <div
                className={`text-[11px] font-semibold uppercase tracking-wider ${
                  periodTotals.net > 0
                    ? 'text-emerald-300'
                    : periodTotals.net < 0
                    ? 'text-rose-300'
                    : 'text-amber-300'
                }`}
              >
                {periodTotals.net > 0
                  ? 'Superávit Fiscal'
                  : periodTotals.net < 0
                  ? 'Déficit Fiscal'
                  : 'Resultado Equilibrado'}
              </div>
              <div
                className={`font-display text-lg sm:text-xl font-bold font-mono-num mt-0.5 ${
                  periodTotals.net > 0
                    ? 'text-emerald-300'
                    : periodTotals.net < 0
                    ? 'text-rose-300'
                    : 'text-white'
                }`}
              >
                {periodTotals.net > 0 ? '+' : ''}
                {formatGBP(periodTotals.net)}
              </div>
            </div>
            <div
              className={`w-9 h-9 rounded-xl border flex items-center justify-center shrink-0 ${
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

        {/* Dois Gráficos de Linha Lado a Lado */}
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-3.5">
          {/* Gráfico 1: Evolução do Saldo em Caixa (£) */}
          <div className="rounded-xl bg-[#0f172a] border border-blue-400/20 p-3.5 space-y-2">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <div className="text-xs font-bold text-white">Evolução do Saldo em Caixa (£)</div>
                <div className="text-[10px] text-slate-400">Histórico diário consolidado · {period} dias</div>
              </div>
              {hoverBalanceIdx !== null && balanceChart.coords[hoverBalanceIdx] && (
                <div className="px-2 py-1 rounded-lg bg-[#172554] border border-amber-400/40 text-[10px] font-mono-num text-amber-200">
                  {balanceChart.coords[hoverBalanceIdx].d.fullDate}:{' '}
                  <strong>{formatGBP(balanceChart.coords[hoverBalanceIdx].d.balance)}</strong>
                </div>
              )}
            </div>

            <div className="w-full overflow-hidden">
              <svg viewBox={`0 0 ${W} ${H}`} className="w-full h-auto block" role="img" aria-label="Gráfico de evolução do saldo em caixa">
                <defs>
                  <linearGradient id="treasuryBalanceGrad" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="0%" stopColor="#d4af37" stopOpacity="0.34" />
                    <stop offset="100%" stopColor="#172554" stopOpacity="0.02" />
                  </linearGradient>
                </defs>

                {balanceChart.yTicks.map((t, i) => (
                  <g key={i}>
                    <line
                      x1={PAD.left}
                      y1={t.y}
                      x2={W - PAD.right}
                      y2={t.y}
                      stroke="rgba(148,163,184,0.16)"
                      strokeDasharray="4 4"
                    />
                    <text
                      x={PAD.left - 8}
                      y={t.y + 3.5}
                      textAnchor="end"
                      fill="#94a3b8"
                      fontSize="10"
                      fontFamily="IBM Plex Mono, monospace"
                    >
                      {t.label}
                    </text>
                  </g>
                ))}

                {balanceChart.areaPath && (
                  <path d={balanceChart.areaPath} fill="url(#treasuryBalanceGrad)" />
                )}
                {balanceChart.linePath && (
                  <path
                    d={balanceChart.linePath}
                    fill="none"
                    stroke="#d4af37"
                    strokeWidth="2.5"
                    strokeLinejoin="round"
                    strokeLinecap="round"
                  />
                )}

                {balanceChart.coords.map((c, i) => {
                  const isHovered = hoverBalanceIdx === i;
                  return (
                    <g key={c.d.key}>
                      {isHovered && (
                        <line
                          x1={c.x}
                          y1={PAD.top}
                          x2={c.x}
                          y2={PAD.top + plotH}
                          stroke="rgba(212,175,55,0.45)"
                          strokeDasharray="3 3"
                        />
                      )}
                      <circle
                        cx={c.x}
                        cy={c.y}
                        r={isHovered ? 5 : dailySeries.length <= 15 ? 3 : 2}
                        fill={isHovered ? '#fde68a' : '#d4af37'}
                        stroke="#0f172a"
                        strokeWidth="1.5"
                      />
                      <rect
                        x={c.x - Math.max(8, plotW / Math.max(dailySeries.length, 1) / 2)}
                        y={PAD.top}
                        width={Math.max(16, plotW / Math.max(dailySeries.length, 1))}
                        height={plotH}
                        fill="transparent"
                        className="cursor-pointer"
                        onMouseEnter={() => setHoverBalanceIdx(i)}
                        onMouseLeave={() => setHoverBalanceIdx(null)}
                        onClick={() => setHoverBalanceIdx(hoverBalanceIdx === i ? null : i)}
                      />
                    </g>
                  );
                })}

                {xLabelIndices.map((idx) => {
                  const c = balanceChart.coords[idx];
                  if (!c) return null;
                  return (
                    <text
                      key={c.d.key}
                      x={c.x}
                      y={H - 8}
                      textAnchor="middle"
                      fill="#94a3b8"
                      fontSize="10"
                      fontFamily="IBM Plex Mono, monospace"
                    >
                      {c.d.label}
                    </text>
                  );
                })}
              </svg>
            </div>
          </div>

          {/* Gráfico 2: Comparativo Receitas (esmeralda) vs Despesas (coral) */}
          <div className="rounded-xl bg-[#0f172a] border border-blue-400/20 p-3.5 space-y-2">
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
              {hoverCompareIdx !== null && compareChart.revCoords[hoverCompareIdx] && (
                <div className="px-2 py-1 rounded-lg bg-[#172554] border border-blue-400/35 text-[10px] font-mono-num text-white flex items-center gap-2">
                  <span className="text-slate-300">{compareChart.revCoords[hoverCompareIdx].d.label}</span>
                  <span className="text-emerald-300">
                    +{formatCompactGBP(compareChart.revCoords[hoverCompareIdx].d.revenues)}
                  </span>
                  <span className="text-rose-300">
                    -{formatCompactGBP(compareChart.expCoords[hoverCompareIdx].d.expenses)}
                  </span>
                </div>
              )}
            </div>

            <div className="w-full overflow-hidden">
              <svg viewBox={`0 0 ${W} ${H}`} className="w-full h-auto block" role="img" aria-label="Gráfico comparativo de receitas e despesas diárias">
                {compareChart.yTicks.map((t, i) => (
                  <g key={i}>
                    <line
                      x1={PAD.left}
                      y1={t.y}
                      x2={W - PAD.right}
                      y2={t.y}
                      stroke="rgba(148,163,184,0.16)"
                      strokeDasharray="4 4"
                    />
                    <text
                      x={PAD.left - 8}
                      y={t.y + 3.5}
                      textAnchor="end"
                      fill="#94a3b8"
                      fontSize="10"
                      fontFamily="IBM Plex Mono, monospace"
                    >
                      {t.label}
                    </text>
                  </g>
                ))}

                {compareChart.revPath && (
                  <path
                    d={compareChart.revPath}
                    fill="none"
                    stroke="#10b981"
                    strokeWidth="2.4"
                    strokeLinejoin="round"
                    strokeLinecap="round"
                  />
                )}
                {compareChart.expPath && (
                  <path
                    d={compareChart.expPath}
                    fill="none"
                    stroke="#fb7185"
                    strokeWidth="2.4"
                    strokeLinejoin="round"
                    strokeLinecap="round"
                  />
                )}

                {compareChart.revCoords.map((rc, i) => {
                  const ec = compareChart.expCoords[i];
                  const isHovered = hoverCompareIdx === i;
                  return (
                    <g key={rc.d.key}>
                      {isHovered && (
                        <line
                          x1={rc.x}
                          y1={PAD.top}
                          x2={rc.x}
                          y2={PAD.top + plotH}
                          stroke="rgba(148,163,184,0.35)"
                          strokeDasharray="3 3"
                        />
                      )}
                      <circle
                        cx={rc.x}
                        cy={rc.y}
                        r={isHovered ? 4.5 : dailySeries.length <= 15 ? 2.5 : 1.75}
                        fill="#10b981"
                        stroke="#0f172a"
                        strokeWidth="1.2"
                      />
                      <circle
                        cx={ec.x}
                        cy={ec.y}
                        r={isHovered ? 4.5 : dailySeries.length <= 15 ? 2.5 : 1.75}
                        fill="#fb7185"
                        stroke="#0f172a"
                        strokeWidth="1.2"
                      />
                      <rect
                        x={rc.x - Math.max(8, plotW / Math.max(dailySeries.length, 1) / 2)}
                        y={PAD.top}
                        width={Math.max(16, plotW / Math.max(dailySeries.length, 1))}
                        height={plotH}
                        fill="transparent"
                        className="cursor-pointer"
                        onMouseEnter={() => setHoverCompareIdx(i)}
                        onMouseLeave={() => setHoverCompareIdx(null)}
                        onClick={() => setHoverCompareIdx(hoverCompareIdx === i ? null : i)}
                      />
                    </g>
                  );
                })}

                {xLabelIndices.map((idx) => {
                  const c = compareChart.revCoords[idx];
                  if (!c) return null;
                  return (
                    <text
                      key={c.d.key}
                      x={c.x}
                      y={H - 8}
                      textAnchor="middle"
                      fill="#94a3b8"
                      fontSize="10"
                      fontFamily="IBM Plex Mono, monospace"
                    >
                      {c.d.label}
                    </text>
                  );
                })}
              </svg>
            </div>
          </div>
        </div>
      </div>

      {/* Para onde vai o orçamento: Barra horizontal segmentada + Cards por categoria */}
      <div className="rounded-2xl bg-[#172554] border border-blue-400/25 p-4 sm:p-5 space-y-4 shadow-md">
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
          <div className="px-3 py-1.5 rounded-xl bg-[#0f172a] border border-blue-400/20 text-[11px] font-mono-num">
            <span className="text-slate-400">Teto total: </span>
            <strong className="text-amber-300">{formatGBP(budgetCategories.totalApproved)}</strong>
          </div>
        </div>

        {/* Barra Horizontal Segmentada */}
        <div className="h-3.5 w-full rounded-full overflow-hidden flex bg-[#0f172a] border border-white/10">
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

        {/* Cards por categoria com barra de progresso gasto vs teto */}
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
                  <div className="h-2 w-full rounded-full bg-[#0f172a] overflow-hidden border border-white/10">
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
      <div className="rounded-2xl bg-[#172554] border border-blue-400/25 p-4 sm:p-5 space-y-3 shadow-md">
        <div className="flex items-center justify-between gap-2">
          <div className="text-xs font-bold uppercase tracking-wider text-amber-300">
            Últimas Movimentações do Tesouro
          </div>
          <span className="text-[10px] font-mono-num text-slate-300">
            {recentStatement.length} registro(s)
          </span>
        </div>

        {recentStatement.length === 0 ? (
          <div className="p-4 rounded-xl bg-[#0f172a] border border-blue-400/20 text-xs text-slate-300">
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
