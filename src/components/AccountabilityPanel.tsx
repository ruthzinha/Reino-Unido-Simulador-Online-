import React, { useMemo, useState } from 'react';
import {
  CheckCircle2,
  Clock,
  FileCheck2,
  Gavel,
  Landmark,
  Send,
  X,
  XCircle,
  AlertTriangle,
} from 'lucide-react';
import { formatGBP } from '../data/ukData';
import type {
  AccountabilityJurisdiction,
  AccountabilityReport,
  AccountabilityVerdict,
  BankTransaction,
  Citizen,
  GameSnapshot,
  GovernmentBudget,
  OpenContract,
  WorldState,
} from '../types/game';
import {
  judgeAccountabilityReport,
  submitAccountabilityReport,
} from '../services/worldService';

interface AccountabilityPanelProps {
  world: WorldState;
  me: Citizen;
  budgets: GovernmentBudget[];
  treasuryTransactions?: BankTransaction[];
  openContracts?: OpenContract[];
  canJudgeReports: boolean;
  isRoyalAdmin: boolean;
  sessionToken: string | null;
  onSnapshot: (snap: GameSnapshot) => void;
  onNotify: (msg: string) => void;
}

interface JurisdictionMeta {
  id: AccountabilityJurisdiction;
  name: string;
  buttonLabel: string;
}

const JURISDICTIONS: JurisdictionMeta[] = [
  { id: 'uk', name: 'Reino Unido', buttonLabel: 'Prestar Contas do Reino Unido' },
  { id: 'scotland', name: 'Escócia', buttonLabel: 'Prestar Contas da Escócia' },
  { id: 'wales', name: 'País de Gales', buttonLabel: 'Prestar Contas do País de Gales' },
  {
    id: 'northern_ireland',
    name: 'Irlanda do Norte',
    buttonLabel: 'Prestar Contas da Irlanda do Norte',
  },
];

function computeJurisdictionFigures(
  jurisdiction: AccountabilityJurisdiction,
  world: WorldState,
  budgets: GovernmentBudget[],
  treasuryTransactions: BankTransaction[],
  openContracts: OpenContract[]
): {
  revenueGBP: number;
  executedExpensesGBP: number;
  transfersGBP: number;
  budgetReferenceGBP: number;
  netBalanceGBP: number;
} {
  if (jurisdiction === 'uk') {
    const activeBudget =
      budgets.find((b) => b.status === 'approved') ||
      budgets[0] ||
      null;
    const txIn = treasuryTransactions
      .filter((t) => t.toId === 'treasury' || t.category === 'tax')
      .reduce((acc, t) => acc + Math.max(0, Number(t.amountGBP) || 0), 0);
    const txOut = treasuryTransactions
      .filter((t) => t.fromId === 'treasury')
      .reduce((acc, t) => acc + Math.max(0, Number(t.amountGBP) || 0), 0);
    const tenderPaid = (world.tenders || [])
      .filter((t) => t.scope === 'uk' && t.status === 'awarded')
      .reduce((acc, t) => acc + Math.max(0, Number(t.budgetGBP) || 0), 0);
    const contractPaid = openContracts.reduce(
      (acc, c) => acc + Math.max(0, Number(c.amountGBP) || 0),
      0
    );
    const devolvedTransfers = Math.max(
      0,
      Number(activeBudget?.allocations?.devolvedTransfersGBP) || 0
    );
    const auditExpenses = (world.auditReports || [])
      .filter((r) => r.targetType === 'ministry' || r.targetType === 'tender')
      .reduce((acc, r) => acc + Math.max(0, Number(r.amountAuditedGBP) || 0), 0);

    const revenueGBP = Math.round(
      txIn > 0 ? txIn : Math.max(0, Number(world.treasuryBalance) || 0)
    );
    const executedExpensesGBP = Math.round(txOut + tenderPaid + contractPaid + auditExpenses);
    const budgetReferenceGBP = Math.round(
      activeBudget?.totalGBP || Math.max(0, Number(world.treasuryBalance) || 0)
    );
    const netBalanceGBP = Math.round(Number(world.treasuryBalance) || 0);

    return {
      revenueGBP,
      executedExpensesGBP,
      transfersGBP: Math.round(devolvedTransfers),
      budgetReferenceGBP,
      netBalanceGBP,
    };
  }

  // Jurisdições devolvidas: Escócia, País de Gales e Irlanda do Norte
  const nation = world.nations?.[jurisdiction];
  const activeUkBudget =
    budgets.find((b) => b.status === 'approved') ||
    budgets[0] ||
    null;
  const activeRegionalBudget =
    (nation?.budgets || []).find((b) => b.status === 'approved') ||
    (nation?.budgets || [])[0] ||
    null;
  const regionalTreasury = Math.max(0, Number(nation?.treasuryBalance) || 0);
  const regionalBudget = Math.max(0, Number(activeRegionalBudget?.totalGBP) || 0);
  const regionalTransfers = Math.round(
    Math.max(0, Number(activeUkBudget?.allocations?.devolvedTransfersGBP) || 0) / 3
  );
  const regionalActionsSpent = (nation?.departmentActions || []).reduce(
    (acc, a) => acc + Math.max(0, Number(a.costGBP) || 0),
    0
  );
  const regionalTendersSpent = (world.tenders || [])
    .filter((t) => t.scope === jurisdiction && t.status === 'awarded')
    .reduce((acc, t) => acc + Math.max(0, Number(t.budgetGBP) || 0), 0);
  const regionalRevenue = Math.max(
    0,
    regionalBudget + regionalTransfers > 0 ? regionalBudget + regionalTransfers : regionalTreasury
  );

  return {
    revenueGBP: Math.round(regionalRevenue),
    executedExpensesGBP: Math.round(regionalActionsSpent + regionalTendersSpent),
    transfersGBP: regionalTransfers,
    budgetReferenceGBP: Math.round(regionalBudget || regionalTreasury),
    netBalanceGBP: Math.round(regionalTreasury),
  };
}

function getVerdictStyle(verdict: AccountabilityVerdict) {
  switch (verdict) {
    case 'approved':
      return {
        label: 'Aprovada / Regular',
        badgeCls: 'bg-emerald-500/20 border-emerald-400/45 text-emerald-200',
        Icon: CheckCircle2,
      };
    case 'reservations':
      return {
        label: 'Com Ressalvas',
        badgeCls: 'bg-amber-500/20 border-amber-400/45 text-amber-200',
        Icon: AlertTriangle,
      };
    case 'rejected':
      return {
        label: 'Rejeitada / Irregular',
        badgeCls: 'bg-rose-500/20 border-rose-400/45 text-rose-200',
        Icon: XCircle,
      };
    default:
      return {
        label: 'Aguardando Parecer',
        badgeCls: 'bg-sky-500/20 border-sky-400/45 text-sky-200',
        Icon: Clock,
      };
  }
}

export function AccountabilityPanel({
  world,
  me,
  budgets,
  treasuryTransactions = [],
  openContracts = [],
  canJudgeReports,
  isRoyalAdmin,
  sessionToken,
  onSnapshot,
  onNotify,
}: AccountabilityPanelProps) {
  const [filterJurisdiction, setFilterJurisdiction] = useState<'all' | AccountabilityJurisdiction>('all');
  const [submitModalJurisdiction, setSubmitModalJurisdiction] =
    useState<AccountabilityJurisdiction | null>(null);
  const [justification, setJustification] = useState('');
  const [judgeTarget, setJudgeTarget] = useState<AccountabilityReport | null>(null);
  const [judgeVerdict, setJudgeVerdict] = useState<Exclude<AccountabilityVerdict, 'pending'>>('approved');
  const [judgeNote, setJudgeNote] = useState('');
  const [busy, setBusy] = useState(false);

  const reports = world.accountabilityReports || [];

  // Quais jurisdições o jogador atual tem competência para prestar contas
  const allowedJurisdictions = useMemo(() => {
    if (isRoyalAdmin) return JURISDICTIONS;
    const list: JurisdictionMeta[] = [];
    const isUnionLead =
      world.pmUserId === me.userId || world.cabinet?.treasury?.userId === me.userId;
    if (isUnionLead) list.push(JURISDICTIONS[0]);
    for (const j of JURISDICTIONS.slice(1)) {
      if (j.id !== 'uk' && world.nations?.[j.id]?.firstMinisterId === me.userId) {
        list.push(j);
      }
    }
    return list;
  }, [isRoyalAdmin, world, me.userId]);

  const activeOverviewJurisdiction: AccountabilityJurisdiction =
    filterJurisdiction === 'all' ? 'uk' : filterJurisdiction;

  const overviewFigures = useMemo(
    () =>
      computeJurisdictionFigures(
        activeOverviewJurisdiction,
        world,
        budgets,
        treasuryTransactions,
        openContracts
      ),
    [activeOverviewJurisdiction, world, budgets, treasuryTransactions, openContracts]
  );

  const submitFigures = useMemo(
    () =>
      submitModalJurisdiction
        ? computeJurisdictionFigures(
            submitModalJurisdiction,
            world,
            budgets,
            treasuryTransactions,
            openContracts
          )
        : null,
    [submitModalJurisdiction, world, budgets, treasuryTransactions, openContracts]
  );

  const filteredReports = useMemo(
    () =>
      filterJurisdiction === 'all'
        ? reports
        : reports.filter((r) => r.jurisdiction === filterJurisdiction),
    [reports, filterJurisdiction]
  );

  const activeSubmitMeta = submitModalJurisdiction
    ? JURISDICTIONS.find((j) => j.id === submitModalJurisdiction) || JURISDICTIONS[0]
    : null;

  async function handleSubmitReport(e: React.FormEvent) {
    e.preventDefault();
    if (!submitModalJurisdiction || !submitFigures) return;
    if (justification.trim().length < 5) {
      onNotify('Preencha uma justificativa clara para enviar a prestação de contas.');
      return;
    }
    setBusy(true);
    try {
      const next = await submitAccountabilityReport(
        {
          jurisdiction: submitModalJurisdiction,
          revenueGBP: submitFigures.revenueGBP,
          executedExpensesGBP: submitFigures.executedExpensesGBP,
          transfersGBP: submitFigures.transfersGBP,
          netBalanceGBP: submitFigures.netBalanceGBP,
          budgetReferenceGBP: submitFigures.budgetReferenceGBP,
          justification: justification.trim(),
        },
        sessionToken
      );
      onSnapshot(next);
      setJustification('');
      setSubmitModalJurisdiction(null);
      onNotify('Prestação de contas enviada oficialmente ao Tribunal de Contas Nacional!');
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Erro ao enviar prestação de contas.');
    } finally {
      setBusy(false);
    }
  }

  async function handleJudgeReport(e: React.FormEvent) {
    e.preventDefault();
    if (!judgeTarget) return;
    if (judgeNote.trim().length < 5) {
      onNotify('Informe a fundamentação técnica do parecer.');
      return;
    }
    setBusy(true);
    try {
      const next = await judgeAccountabilityReport(
        {
          reportId: judgeTarget.id,
          verdict: judgeVerdict,
          rulingNote: judgeNote.trim(),
        },
        sessionToken
      );
      onSnapshot(next);
      setJudgeTarget(null);
      setJudgeNote('');
      setJudgeVerdict('approved');
      onNotify('Parecer sobre a Prestação de Contas publicado com sucesso!');
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Erro ao julgar prestação de contas.');
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="space-y-4">
      {/* Cabeçalho & Botão Contextual "Prestar Contas" */}
      <div className="bg-[var(--card)] border border-[var(--line)] rounded-2xl p-5 space-y-4">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div className="space-y-1">
            <h3 className="font-display text-lg font-bold text-white flex items-center gap-2">
              <FileCheck2 className="w-5 h-5 text-[#D4AF37]" />
              <span>Prestação de Contas Públicas</span>
            </h3>
            <p className="text-xs text-[var(--ink-soft)] leading-relaxed max-w-2xl">
              Painel público de receitas, despesas executadas, repasses e julgamentos de contas do Reino Unido, Escócia, País de Gales e Irlanda do Norte.
            </p>
          </div>

          {allowedJurisdictions.length > 0 && (
            <div className="flex flex-wrap items-center gap-2">
              {allowedJurisdictions.map((j) => (
                <button
                  key={j.id}
                  type="button"
                  onClick={() => {
                    setSubmitModalJurisdiction(j.id);
                    setJustification('');
                  }}
                  className="px-4 py-2 rounded-xl bg-[#D4AF37] hover:bg-[#E8C966] text-[#122354] text-xs font-bold inline-flex items-center gap-1.5 shadow-sm transition-colors whitespace-nowrap"
                >
                  <Send className="w-3.5 h-3.5" />
                  <span>{j.buttonLabel}</span>
                </button>
              ))}
            </div>
          )}
        </div>

        {/* Filtro por Jurisdição */}
        <div className="flex flex-wrap items-center gap-1.5 pt-1 border-t border-white/10">
          {[
            { id: 'all' as const, label: 'Todas' },
            ...JURISDICTIONS.map((j) => ({ id: j.id, label: j.name })),
          ].map((tab) => {
            const active = filterJurisdiction === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => setFilterJurisdiction(tab.id)}
                className={`px-3 py-1.5 rounded-xl text-xs font-bold transition-colors border whitespace-nowrap ${
                  active
                    ? 'bg-[#122354] border-[#D4AF37] text-[#F5D77A]'
                    : 'bg-transparent border-white/10 text-slate-300 hover:text-white hover:bg-white/5'
                }`}
              >
                {tab.label}
              </button>
            );
          })}
        </div>

        {/* Resumo Real de Execução Financeira da Jurisdição */}
        <div className="space-y-2">
          <div className="text-[11px] font-bold uppercase tracking-wider text-amber-300 flex items-center gap-1.5">
            <Landmark className="w-3.5 h-3.5" />
            <span>
              Execução Financeira —{' '}
              {JURISDICTIONS.find((j) => j.id === activeOverviewJurisdiction)?.name || 'Reino Unido'}
            </span>
          </div>
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-2.5">
            <div className="p-3 rounded-xl bg-[#122354] border border-emerald-400/30">
              <div className="text-[10.5px] text-slate-300">Receitas</div>
              <div className="font-mono-num text-sm sm:text-base font-bold text-emerald-300 mt-0.5">
                {formatGBP(overviewFigures.revenueGBP)}
              </div>
            </div>
            <div className="p-3 rounded-xl bg-[#122354] border border-rose-400/30">
              <div className="text-[10.5px] text-slate-300">Despesas Executadas</div>
              <div className="font-mono-num text-sm sm:text-base font-bold text-rose-300 mt-0.5">
                {formatGBP(overviewFigures.executedExpensesGBP)}
              </div>
            </div>
            <div className="p-3 rounded-xl bg-[#122354] border border-sky-400/30">
              <div className="text-[10.5px] text-slate-300">Repasses</div>
              <div className="font-mono-num text-sm sm:text-base font-bold text-sky-300 mt-0.5">
                {formatGBP(overviewFigures.transfersGBP)}
              </div>
            </div>
            <div className="p-3 rounded-xl bg-[#122354] border border-[#D4AF37]/35">
              <div className="text-[10.5px] text-slate-300">Saldo Atual</div>
              <div className="font-mono-num text-sm sm:text-base font-bold text-[#F5D77A] mt-0.5">
                {formatGBP(overviewFigures.netBalanceGBP)}
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* Histórico de Prestações de Contas Enviadas */}
      <div className="bg-[var(--card)] border border-[var(--line)] rounded-2xl p-5 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h4 className="font-display text-base font-bold text-white">
            Histórico de Prestações de Contas ({filteredReports.length})
          </h4>
        </div>

        {filteredReports.length === 0 ? (
          <div className="p-4 rounded-xl bg-[#122354] border border-white/10 text-xs text-slate-300">
            Nenhuma prestação de contas enviada para esta jurisdição até o momento.
          </div>
        ) : (
          <div className="space-y-3">
            {filteredReports.map((rep) => {
              const vs = getVerdictStyle(rep.verdict);
              const StatusIcon = vs.Icon;
              return (
                <div
                  key={rep.id}
                  className="p-4 rounded-xl bg-[#122354] border border-white/10 space-y-2.5 text-xs"
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="min-w-0">
                      <div className="font-mono-num font-bold text-[#F5D77A]">
                        {rep.number} · {rep.jurisdictionLabel}
                      </div>
                      <div className="text-[11px] text-slate-300 mt-0.5">
                        Enviada por <strong className="text-white">{rep.submittedByName}</strong> (
                        {rep.submittedByRole}) ·{' '}
                        {new Date(rep.createdAt).toLocaleDateString('pt-BR')}
                      </div>
                    </div>
                    <span
                      className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-lg border text-[10.5px] font-bold whitespace-nowrap ${vs.badgeCls}`}
                    >
                      <StatusIcon className="w-3.5 h-3.5" />
                      <span>{vs.label}</span>
                    </span>
                  </div>

                  <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 text-[11px]">
                    <div className="p-2 rounded-lg bg-[#182C61]/85/85 border border-[#D4AF37]/40">
                      <span className="text-slate-400 block">Receitas</span>
                      <span className="font-mono-num font-bold text-emerald-300">
                        {formatGBP(rep.revenueGBP)}
                      </span>
                    </div>
                    <div className="p-2 rounded-lg bg-[#182C61]/85/85 border border-[#D4AF37]/40">
                      <span className="text-slate-400 block">Despesas</span>
                      <span className="font-mono-num font-bold text-rose-300">
                        {formatGBP(rep.executedExpensesGBP)}
                      </span>
                    </div>
                    <div className="p-2 rounded-lg bg-[#182C61]/85/85 border border-[#D4AF37]/40">
                      <span className="text-slate-400 block">Repasses</span>
                      <span className="font-mono-num font-bold text-sky-300">
                        {formatGBP(rep.transfersGBP)}
                      </span>
                    </div>
                    <div className="p-2 rounded-lg bg-[#182C61]/85/85 border border-[#D4AF37]/40">
                      <span className="text-slate-400 block">Saldo</span>
                      <span className="font-mono-num font-bold text-[#F5D77A]">
                        {formatGBP(rep.netBalanceGBP)}
                      </span>
                    </div>
                  </div>

                  <div className="text-slate-200 leading-relaxed whitespace-pre-line">
                    <span className="text-slate-400 font-semibold">Justificativa: </span>
                    {rep.justification}
                  </div>

                  {rep.rulingNote ? (
                    <div className="p-3 rounded-lg bg-[#182C61]/85 border border-[#D4AF37]/40 text-[11.5px] space-y-1">
                      <div className="font-bold text-[#F5D77A]">
                        Parecer do Tribunal de Contas Nacional · {rep.auditorName}
                      </div>
                      <p className="text-slate-200 leading-relaxed">{rep.rulingNote}</p>
                    </div>
                  ) : (
                    canJudgeReports && (
                      <div className="pt-1 flex justify-end">
                        <button
                          type="button"
                          onClick={() => {
                            setJudgeTarget(rep);
                            setJudgeVerdict('approved');
                            setJudgeNote('');
                          }}
                          className="px-3.5 py-1.5 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-bold inline-flex items-center gap-1.5 transition-colors"
                        >
                          <Gavel className="w-3.5 h-3.5" />
                          <span>Julgar &amp; Emitir Parecer</span>
                        </button>
                      </div>
                    )
                  )}
                </div>
              );
            })}
          </div>
        )}
      </div>

      {/* Modal: Enviar Prestação de Contas */}
      {submitModalJurisdiction && activeSubmitMeta && submitFigures && (
        <div
          className="fixed inset-0 z-50 bg-[#122354]/85 backdrop-blur-sm flex items-center justify-center p-3 sm:p-5"
          onClick={() => setSubmitModalJurisdiction(null)}
        >
          <div
            className="w-full max-w-lg max-h-[90vh] overflow-y-auto rounded-2xl bg-[#182C61]/85 border border-[#D4AF37]/50 shadow-2xl p-5 space-y-4 text-xs text-white"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between gap-2 border-b border-white/10 pb-3">
              <h3 className="font-display text-base font-bold text-[#F5D77A]">
                {activeSubmitMeta.buttonLabel}
              </h3>
              <button
                type="button"
                onClick={() => setSubmitModalJurisdiction(null)}
                className="p-1.5 rounded-lg bg-white/10 hover:bg-white/20 text-slate-200"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleSubmitReport} className="space-y-3.5">
              <p className="text-slate-300 leading-relaxed">
                Os valores abaixo foram apurados automaticamente a partir do orçamento e dos gastos reais de{' '}
                <strong className="text-white">{activeSubmitMeta.name}</strong> no jogo.
              </p>

              <div className="grid grid-cols-2 gap-2.5">
                <div className="p-3 rounded-xl bg-[#122354] border border-emerald-400/30">
                  <div className="text-[10.5px] text-slate-400">Receitas Apuradas</div>
                  <div className="font-mono-num text-sm font-bold text-emerald-300 mt-0.5">
                    {formatGBP(submitFigures.revenueGBP)}
                  </div>
                </div>
                <div className="p-3 rounded-xl bg-[#122354] border border-rose-400/30">
                  <div className="text-[10.5px] text-slate-400">Despesas Executadas</div>
                  <div className="font-mono-num text-sm font-bold text-rose-300 mt-0.5">
                    {formatGBP(submitFigures.executedExpensesGBP)}
                  </div>
                </div>
                <div className="p-3 rounded-xl bg-[#122354] border border-sky-400/30">
                  <div className="text-[10.5px] text-slate-400">Repasses</div>
                  <div className="font-mono-num text-sm font-bold text-sky-300 mt-0.5">
                    {formatGBP(submitFigures.transfersGBP)}
                  </div>
                </div>
                <div className="p-3 rounded-xl bg-[#122354] border border-[#D4AF37]/35">
                  <div className="text-[10.5px] text-slate-400">Saldo Atual</div>
                  <div className="font-mono-num text-sm font-bold text-[#F5D77A] mt-0.5">
                    {formatGBP(submitFigures.netBalanceGBP)}
                  </div>
                </div>
              </div>

              <label className="block space-y-1.5">
                <span className="font-bold text-slate-200">
                  Justificativa e Relatório de Execução
                </span>
                <textarea
                  rows={4}
                  required
                  value={justification}
                  onChange={(e) => setJustification(e.target.value)}
                  placeholder="Explique as principais despesas executadas, prioridades atendidas e justificativas fiscais..."
                  className="w-full px-3 py-2.5 rounded-xl bg-[#122354] border border-white/15 text-white focus:outline-none focus:border-[#D4AF37]"
                />
              </label>

              <div className="flex items-center justify-end gap-2 pt-2 border-t border-white/10">
                <button
                  type="button"
                  onClick={() => setSubmitModalJurisdiction(null)}
                  className="px-4 py-2 rounded-xl border border-white/20 text-slate-200 font-bold hover:bg-white/10"
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  disabled={busy}
                  className="px-4 py-2 rounded-xl bg-[#D4AF37] hover:bg-[#E8C966] text-[#122354] font-bold disabled:opacity-50"
                >
                  {busy ? 'Enviando...' : 'Enviar ao Tribunal de Contas'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Modal: Julgar Prestação de Contas (Controlador e Auditor-Geral) */}
      {judgeTarget && (
        <div
          className="fixed inset-0 z-50 bg-[#122354]/85 backdrop-blur-sm flex items-center justify-center p-3 sm:p-5"
          onClick={() => setJudgeTarget(null)}
        >
          <div
            className="w-full max-w-lg rounded-2xl bg-[#182C61]/85 border border-[#D4AF37]/50 shadow-2xl p-5 space-y-4 text-xs text-white"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between gap-2 border-b border-white/10 pb-3">
              <h3 className="font-display text-base font-bold text-[#F5D77A]">
                Julgar {judgeTarget.number} — {judgeTarget.jurisdictionLabel}
              </h3>
              <button
                type="button"
                onClick={() => setJudgeTarget(null)}
                className="p-1.5 rounded-lg bg-white/10 hover:bg-white/20 text-slate-200"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleJudgeReport} className="space-y-3">
              <label className="block space-y-1">
                <span className="font-bold text-slate-200">Decisão / Parecer</span>
                <select
                  value={judgeVerdict}
                  onChange={(e) =>
                    setJudgeVerdict(e.target.value as Exclude<AccountabilityVerdict, 'pending'>)
                  }
                  className="w-full px-3 py-2 rounded-xl bg-[#122354] border border-white/15 text-white"
                >
                  <option value="approved">Aprovada / Contas Regulares</option>
                  <option value="reservations">Aprovada com Ressalvas</option>
                  <option value="rejected">Rejeitada / Contas Irregulares</option>
                </select>
              </label>

              <label className="block space-y-1">
                <span className="font-bold text-slate-200">Fundamentação Técnica</span>
                <textarea
                  rows={4}
                  required
                  value={judgeNote}
                  onChange={(e) => setJudgeNote(e.target.value)}
                  placeholder="Parecer conclusivo do Controlador e Auditor-Geral..."
                  className="w-full px-3 py-2 rounded-xl bg-[#122354] border border-white/15 text-white"
                />
              </label>

              <div className="flex items-center justify-end gap-2 pt-2 border-t border-white/10">
                <button
                  type="button"
                  onClick={() => setJudgeTarget(null)}
                  className="px-4 py-2 rounded-xl border border-white/20 text-slate-200 font-bold hover:bg-white/10"
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  disabled={busy}
                  className="px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white font-bold disabled:opacity-50"
                >
                  {busy ? 'Publicando...' : 'Publicar Parecer Oficial'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
