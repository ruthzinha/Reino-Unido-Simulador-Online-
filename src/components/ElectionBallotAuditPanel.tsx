import React, { useCallback, useEffect, useState } from 'react';
import {
  AlertTriangle,
  ChevronDown,
  ChevronUp,
  RefreshCw,
  RotateCcw,
  ShieldCheck,
  Users,
} from 'lucide-react';
import { getNation, getParty } from '../data/ukData';
import type { GameSnapshot } from '../types/game';
import type {
  ElectionAuditCandidateRow,
  ElectionBallotAuditReport,
} from '../services/firestoreActions';
import { auditElectionBallots, restoreRealElectionVotes } from '../services/worldService';

interface ElectionBallotAuditPanelProps {
  electionId: string;
  sessionToken?: string | null;
  onSnapshot: (snap: GameSnapshot) => void;
  onNotify: (msg: string) => void;
}

export function ElectionBallotAuditPanel({
  electionId,
  sessionToken,
  onSnapshot,
  onNotify,
}: ElectionBallotAuditPanelProps) {
  const [report, setReport] = useState<ElectionBallotAuditReport | null>(null);
  const [loading, setLoading] = useState(false);
  const [restoringMode, setRestoringMode] = useState<'exact' | 'floor' | null>(null);
  const [expandedVoters, setExpandedVoters] = useState<Record<string, boolean>>({});
  const [loadError, setLoadError] = useState<string | null>(null);

  const loadAudit = useCallback(async () => {
    setLoading(true);
    setLoadError(null);
    try {
      const data = await auditElectionBallots(electionId);
      setReport(data);
    } catch (err) {
      setLoadError(
        err instanceof Error ? err.message : 'Erro ao consultar os votos originais na urna.'
      );
    } finally {
      setLoading(false);
    }
  }, [electionId]);

  useEffect(() => {
    void loadAudit();
  }, [loadAudit]);

  async function handleRestore(applyZeroVoteFloor: boolean) {
    setRestoringMode(applyZeroVoteFloor ? 'floor' : 'exact');
    try {
      const next = await restoreRealElectionVotes(
        electionId,
        applyZeroVoteFloor,
        sessionToken
      );
      onSnapshot(next);
      onNotify(
        applyZeroVoteFloor
          ? 'Votos reais restaurados da urna! +1 aplicado SOMENTE para candidatos deferidos que tiveram 0 votos reais.'
          : 'Votos reais restaurados exatamente como registrados na urna (sem adicionar +1 a ninguém).'
      );
      await loadAudit();
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Erro ao restaurar votos reais.');
    } finally {
      setRestoringMode(null);
    }
  }

  const toggleVoters = (key: string) => {
    setExpandedVoters((prev) => ({ ...prev, [key]: !prev[key] }));
  };

  return (
    <div className="rounded-2xl bg-[#071026] border border-sky-400/35 p-4 space-y-4">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="space-y-1">
          <div className="inline-flex items-center gap-1.5 text-xs font-extrabold text-sky-300 uppercase tracking-wider">
            <ShieldCheck className="w-4 h-4" />
            <span>Auditoria de Votos Reais da Urna (Antes da Modificação)</span>
          </div>
          <p className="text-[11px] text-slate-300 leading-relaxed max-w-2xl">
            Os votos depositados na urna (coleção imutável <code>votos</code>) <strong>nunca foram alterados nem apagados</strong>. Abaixo está exatamente quantos votos cada candidato recebeu na urna antes de qualquer ajuste, além da lista de eleitores por candidato.
          </p>
        </div>

        <button
          type="button"
          disabled={loading || restoringMode !== null}
          onClick={() => void loadAudit()}
          className="px-3 py-1.5 rounded-xl bg-sky-500/20 hover:bg-sky-500/35 border border-sky-400/45 text-sky-200 text-[11px] font-bold inline-flex items-center gap-1.5 shrink-0 disabled:opacity-50"
        >
          <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
          <span>{loading ? 'Lendo urna...' : 'Atualizar Auditoria'}</span>
        </button>
      </div>

      {loadError && (
        <div className="p-3 rounded-xl bg-rose-500/15 border border-rose-400/40 text-rose-200 text-xs flex items-start gap-2">
          <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
          <span>{loadError}</span>
        </div>
      )}

      {loading && !report && (
        <div className="py-6 text-center text-xs text-slate-300">
          Consultando registros originais e imutáveis da urna...
        </div>
      )}

      {report && !report.readBallotsOk && (
        <div className="p-3 rounded-xl bg-amber-500/15 border border-amber-400/45 text-amber-100 text-xs flex items-start gap-2">
          <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5 text-amber-300" />
          <div>
            <strong>Não foi possível ler a coleção &quot;votos&quot;:</strong>{' '}
            {report.errorMessage || 'Verifique se você está conectado(a) como Administradora ou membro da Comissão Eleitoral.'}
          </div>
        </div>
      )}

      {report && report.readBallotsOk && (
        <>
          <div className="flex flex-wrap items-center gap-2 text-[11px]">
            <span className="px-2.5 py-1 rounded-lg bg-white/5 border border-white/10 text-slate-200">
              Rodada ativa: <strong>R{report.currentRound}</strong>
            </span>
            <span className="px-2.5 py-1 rounded-lg bg-white/5 border border-white/10 text-slate-200">
              Total de cédulas salvas (todas as rodadas): <strong>{report.totalRawBallotDocsAllRounds}</strong>
            </span>
            {report.otherRoundBallotsCount > 0 && (
              <span className="px-2.5 py-1 rounded-lg bg-amber-500/20 border border-amber-400/40 text-amber-200">
                Votos de outras rodadas: <strong>{report.otherRoundBallotsCount}</strong>
              </span>
            )}
            {report.orphanedBallotsCount > 0 && (
              <span className="px-2.5 py-1 rounded-lg bg-amber-500/20 border border-amber-400/40 text-amber-200">
                Votos fora de candidatos válidos: <strong>{report.orphanedBallotsCount}</strong>
              </span>
            )}
            {report.duplicateCandDocsCount > 0 && (
              <span className="px-2.5 py-1 rounded-lg bg-rose-500/20 border border-rose-400/40 text-rose-200">
                Candidaturas duplicadas detectadas: <strong>{report.duplicateCandDocsCount}</strong>
              </span>
            )}
          </div>

          <div className="space-y-4">
            {report.houses.map((house) => (
              <div
                key={house.houseId}
                className="rounded-xl bg-[#0e1b3d] border border-white/10 overflow-hidden"
              >
                <div className="px-3.5 py-2.5 bg-white/5 border-b border-white/10 flex flex-wrap items-center justify-between gap-2 text-xs">
                  <div className="font-bold text-[#f5d77a]">{house.label}</div>
                  <div className="flex flex-wrap items-center gap-3 text-[11px] text-slate-300">
                    <span>
                      Votos reais (únicos): <strong className="text-white">{house.totalRealBallots}</strong>
                    </span>
                    {house.duplicateBallotDocs > 0 && (
                      <span className="text-rose-300 font-bold">
                        Duplicados na urna: {house.duplicateBallotDocs}
                      </span>
                    )}
                    <span>
                      Em branco (real): <strong className="text-white">{house.blankBallots}</strong>
                    </span>
                  </div>
                </div>

                {house.candidates.length === 0 ? (
                  <div className="px-3.5 py-3 text-xs text-slate-400">
                    Nenhum candidato registrado nesta Casa.
                  </div>
                ) : (
                  <div className="overflow-x-auto">
                    <table className="w-full text-left text-xs">
                      <thead>
                        <tr className="border-b border-white/10 text-[10px] uppercase tracking-wider text-slate-400">
                          <th className="py-2 px-3">Candidato(a)</th>
                          <th className="py-2 px-2 text-center">Votos Reais na Urna</th>
                          <th className="py-2 px-2 text-center">Gravado Agora</th>
                          <th className="py-2 px-2 text-center">Com +1 só p/ 0</th>
                          <th className="py-2 px-3 text-right">Eleitores</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-white/5">
                        {house.candidates.map((cand: ElectionAuditCandidateRow) => {
                          const rowKey = `${house.houseId}__${cand.userId}`;
                          const isOpen = Boolean(expandedVoters[rowKey]);
                          const partyMeta = getParty(cand.party);
                          const hasDiff = cand.savedVotesCount !== cand.realBallotsCurrentRound;
                          return (
                            <React.Fragment key={rowKey}>
                              <tr className="hover:bg-white/[0.03]">
                                <td className="py-2.5 px-3">
                                  <div className="font-bold text-white leading-tight">
                                    {cand.politicalName}
                                  </div>
                                  <div className="text-[10px] text-slate-400 flex flex-wrap items-center gap-1.5 mt-0.5">
                                    <span>{partyMeta.shortName}</span>
                                    {!cand.eligibleApproved && (
                                      <span className="text-amber-300 font-semibold">
                                        ({cand.status})
                                      </span>
                                    )}
                                    {cand.rawDocsCurrentRound > cand.realBallotsCurrentRound && (
                                      <span className="text-rose-300 font-bold">
                                        {cand.rawDocsCurrentRound} docs brutos
                                      </span>
                                    )}
                                  </div>
                                </td>
                                <td className="py-2.5 px-2 text-center">
                                  <span
                                    className={`font-mono-num text-sm font-extrabold ${
                                      cand.realBallotsCurrentRound > 0
                                        ? 'text-sky-300'
                                        : 'text-slate-400'
                                    }`}
                                  >
                                    {cand.realBallotsCurrentRound}
                                  </span>
                                </td>
                                <td className="py-2.5 px-2 text-center">
                                  <span
                                    className={`font-mono-num font-bold ${
                                      hasDiff ? 'text-amber-300' : 'text-slate-300'
                                    }`}
                                  >
                                    {cand.savedVotesCount}
                                  </span>
                                </td>
                                <td className="py-2.5 px-2 text-center">
                                  <span className="font-mono-num font-bold text-emerald-300">
                                    {cand.withZeroFloorVotes}
                                  </span>
                                  {cand.zeroFloorApplied && (
                                    <span className="ml-1 text-[10px] text-emerald-200/90">
                                      (+1)
                                    </span>
                                  )}
                                </td>
                                <td className="py-2.5 px-3 text-right">
                                  {cand.voters.length > 0 ? (
                                    <button
                                      type="button"
                                      onClick={() => toggleVoters(rowKey)}
                                      className="inline-flex items-center gap-1 px-2 py-1 rounded-lg bg-white/5 hover:bg-white/10 text-[10px] font-bold text-slate-200"
                                    >
                                      <Users className="w-3 h-3" />
                                      <span>{cand.voters.length}</span>
                                      {isOpen ? (
                                        <ChevronUp className="w-3 h-3" />
                                      ) : (
                                        <ChevronDown className="w-3 h-3" />
                                      )}
                                    </button>
                                  ) : (
                                    <span className="text-[10px] text-slate-500">0</span>
                                  )}
                                </td>
                              </tr>
                              {isOpen && cand.voters.length > 0 && (
                                <tr className="bg-[#091229]">
                                  <td colSpan={5} className="px-3.5 py-2.5">
                                    <div className="text-[10px] uppercase tracking-wider text-slate-400 mb-1.5">
                                      Votos reais registrados na urna para {cand.politicalName}:
                                    </div>
                                    <div className="flex flex-wrap gap-1.5">
                                      {cand.voters.map((v) => (
                                        <span
                                          key={v.voteDocId}
                                          className={`px-2 py-1 rounded-lg border text-[10px] ${
                                            v.isDuplicate
                                              ? 'bg-rose-500/20 border-rose-400/45 text-rose-200'
                                              : 'bg-white/5 border-white/10 text-slate-200'
                                          }`}
                                        >
                                          <strong>{v.voterName}</strong> ·{' '}
                                          {getNation(v.nation as never)?.name || v.nation}
                                          {v.isDuplicate ? ' (DUPLICADO)' : ''}
                                        </span>
                                      ))}
                                    </div>
                                  </td>
                                </tr>
                              )}
                            </React.Fragment>
                          );
                        })}
                      </tbody>
                    </table>
                  </div>
                )}
              </div>
            ))}
          </div>

          <div className="flex flex-wrap items-center justify-end gap-2 pt-2 border-t border-white/10">
            <button
              type="button"
              disabled={restoringMode !== null || loading}
              onClick={() => void handleRestore(false)}
              className="px-3.5 py-2 rounded-xl bg-sky-500/20 hover:bg-sky-500/35 border border-sky-400/50 text-sky-100 text-[11px] font-bold inline-flex items-center gap-1.5 disabled:opacity-50 transition-colors"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              <span>
                {restoringMode === 'exact'
                  ? 'Restaurando...'
                  : 'Restaurar Votos Reais (sem +1)'}
              </span>
            </button>
            <button
              type="button"
              disabled={restoringMode !== null || loading}
              onClick={() => void handleRestore(true)}
              className="px-3.5 py-2 rounded-xl bg-emerald-500/20 hover:bg-emerald-500/35 border border-emerald-400/50 text-emerald-100 text-[11px] font-bold inline-flex items-center gap-1.5 disabled:opacity-50 transition-colors"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              <span>
                {restoringMode === 'floor'
                  ? 'Aplicando...'
                  : 'Restaurar Reais (+1 só p/ 0 votos)'}
              </span>
            </button>
          </div>
        </>
      )}
    </div>
  );
}
