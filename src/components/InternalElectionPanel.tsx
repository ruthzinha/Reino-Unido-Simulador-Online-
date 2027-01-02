import React, { useMemo, useState, useEffect } from 'react';
import {
  Award,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Crown,
  Lock,
  Play,
  Plus,
  ShieldCheck,
  Sparkles,
  UserPlus,
  Users,
  Vote,
} from 'lucide-react';
import type {
  Citizen,
  GameSnapshot,
  InternalElection,
  InternalElectionInstitutionKey,
  InternalElectionTargetRole,
  WorldState,
} from '../types/game';
import { getParty, getPartyCodeOrLabel, isUnaffiliatedParty } from '../data/ukData';
import {
  INTERNAL_ELECTION_CATALOG,
  INTERNAL_ELECTION_LIST,
  canManageInternalElection,
  getInternalRoleLabel,
  hasVotedRoleInInternalElection,
  isEligibleForInternalElection,
} from '../utils/internalElections';
import {
  castInternalBallot,
  closeInternalElection,
  openInternalElection,
  registerInternalCandidate,
  updateInternalElectionPhase,
} from '../services/worldService';
import { CitizenAvatar } from './UkSymbols';

interface SharedInternalProps {
  world: WorldState;
  me: Citizen;
  citizens: Citizen[];
  internalElections: InternalElection[];
  isRoyalAdmin: boolean;
  sessionToken: string | null;
  onSnapshot: (snap: GameSnapshot) => void;
  onNotify: (msg: string) => void;
}

const PHASE_LABELS: Record<InternalElection['phase'], { label: string; className: string }> = {
  candidacy: {
    label: 'Etapa: Candidaturas',
    className: 'bg-sky-500/20 text-sky-200 border-sky-400/50',
  },
  voting: {
    label: 'Etapa: Votação Aberta',
    className: 'bg-rose-500/25 text-rose-200 border-rose-400/50',
  },
  simultaneous: {
    label: 'Candidaturas & Votação Simultâneas',
    className: 'bg-amber-500/25 text-amber-200 border-amber-400/50',
  },
  finished: {
    label: 'Encerrada · Posse Concedida',
    className: 'bg-emerald-500/20 text-emerald-200 border-emerald-400/50',
  },
};

function InternalElectionBallotCard({
  election,
  world,
  me,
  citizens,
  isRoyalAdmin,
  sessionToken,
  onSnapshot,
  onNotify,
}: SharedInternalProps & { election: InternalElection }) {
  const [manifesto, setManifesto] = useState('');
  const [selectedRole, setSelectedRole] = useState<InternalElectionTargetRole>(election.roles[0]);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (!election.roles.includes(selectedRole)) {
      setSelectedRole(election.roles[0]);
    }
  }, [election.roles, selectedRole]);

  const meta = INTERNAL_ELECTION_CATALOG[election.institutionKey];
  const isEligible = isEligibleForInternalElection(election.institutionKey, me, world);
  const canManage = canManageInternalElection(election.institutionKey, me, world, isRoyalAdmin);
  const phaseInfo = PHASE_LABELS[election.phase];
  const canRegister =
    isEligible && (election.phase === 'candidacy' || election.phase === 'simultaneous');
  const canVotePhase = election.phase === 'voting' || election.phase === 'simultaneous';

  const alreadyRegisteredForRole = (election.candidates || []).some(
    (c) => c.userId === me.userId && c.targetRole === selectedRole
  );

  async function handleRegister(e: React.FormEvent) {
    e.preventDefault();
    if (!canRegister || alreadyRegisteredForRole) return;
    setBusy(true);
    try {
      const next = await registerInternalCandidate(
        {
          electionId: election.id,
          targetRole: selectedRole,
          manifesto: manifesto.trim() || undefined,
        },
        sessionToken
      );
      onSnapshot(next);
      setManifesto('');
      onNotify(
        `Candidatura registrada para ${getInternalRoleLabel(election.institutionKey, selectedRole)}!`
      );
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Erro ao registrar candidatura.');
    } finally {
      setBusy(false);
    }
  }

  async function handleVote(role: InternalElectionTargetRole, candidateId: string, candName: string) {
    if (!isEligible || !canVotePhase) return;
    setBusy(true);
    try {
      const next = await castInternalBallot(
        {
          electionId: election.id,
          targetRole: role,
          candidateId,
        },
        sessionToken
      );
      onSnapshot(next);
      onNotify(`Voto computado para ${candName} (${getInternalRoleLabel(election.institutionKey, role)})!`);
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Erro ao registrar voto.');
    } finally {
      setBusy(false);
    }
  }

  async function handlePhaseChange(nextPhase: 'candidacy' | 'voting' | 'simultaneous') {
    if (!canManage) return;
    setBusy(true);
    try {
      const next = await updateInternalElectionPhase(election.id, nextPhase, sessionToken);
      onSnapshot(next);
      onNotify('Etapa da eleição interna atualizada!');
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Erro ao atualizar etapa.');
    } finally {
      setBusy(false);
    }
  }

  async function handleClose() {
    if (!canManage) return;
    setBusy(true);
    try {
      const next = await closeInternalElection(election.id, sessionToken);
      onSnapshot(next);
      onNotify(
        `Eleição interna encerrada! Vencedores empossados e resultado publicado na Gazeta Oficial.`
      );
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Erro ao encerrar eleição interna.');
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="bg-[#122354]/95 border border-amber-400/35 rounded-2xl p-4 sm:p-5 space-y-4 shadow-lg text-slate-100">
      {/* Header */}
      <div className="flex flex-wrap items-start justify-between gap-3 border-b border-slate-800 pb-3.5">
        <div className="space-y-1">
          <div className="flex flex-wrap items-center gap-2">
            <span className="px-2.5 py-0.5 rounded-full text-[10px] font-bold uppercase tracking-wider bg-amber-500/20 text-amber-300 border border-amber-400/40">
              {election.institutionName}
            </span>
            <span className={`px-2.5 py-0.5 rounded-full text-[10px] font-bold border ${phaseInfo.className}`}>
              {phaseInfo.label}
            </span>
          </div>
          <h4 className="font-display text-base sm:text-lg font-bold text-white">{election.title}</h4>
          <p className="text-xs text-slate-400">
            {meta?.voterRequirementLabel || 'Eleição interna institucional'} · Aberta por{' '}
            <strong className="text-slate-200">{election.openedByName}</strong> ·{' '}
            <span className="font-mono-num">{(election.ballots || []).length} voto(s)</span>
          </p>
          {election.notes && <p className="text-xs text-amber-200/90 mt-1">{election.notes}</p>}
        </div>

        {/* Chair / Monarch / Admin Controls */}
        {canManage && election.phase !== 'finished' && (
          <div className="flex flex-wrap items-center gap-1.5">
            {election.phase !== 'voting' && (
              <button
                type="button"
                disabled={busy}
                onClick={() => handlePhaseChange('voting')}
                className="px-3 py-1.5 rounded-xl bg-sky-600 hover:bg-sky-500 text-white text-xs font-bold flex items-center gap-1.5 disabled:opacity-50"
              >
                <Play className="w-3.5 h-3.5" />
                <span>Abrir Votação</span>
              </button>
            )}
            {election.phase !== 'simultaneous' && (
              <button
                type="button"
                disabled={busy}
                onClick={() => handlePhaseChange('simultaneous')}
                className="px-3 py-1.5 rounded-xl bg-slate-800 hover:bg-slate-700 text-amber-300 border border-amber-400/30 text-xs font-bold disabled:opacity-50"
              >
                Simultânea
              </button>
            )}
            <button
              type="button"
              disabled={busy}
              onClick={handleClose}
              className="px-3.5 py-1.5 rounded-xl bg-amber-400 hover:bg-amber-300 text-slate-950 text-xs font-bold flex items-center gap-1.5 disabled:opacity-50"
            >
              <Award className="w-3.5 h-3.5" />
              <span>Encerrar & Empossar</span>
            </button>
          </div>
        )}
      </div>

      {/* Eligibility notice */}
      {!isEligible && election.phase !== 'finished' && (
        <div className="p-3 rounded-xl bg-[#182C61]/85 border border-slate-800 text-xs text-slate-300 flex items-center gap-2">
          <Lock className="w-4 h-4 text-amber-300 shrink-0" />
          <span>
            <strong>Acompanhamento Público:</strong> {meta?.voterRequirementLabel}. Você pode acompanhar
            os candidatos e a apuração ao vivo abaixo.
          </span>
        </div>
      )}

      {/* Candidacy Form for Eligible Members */}
      {canRegister && (
        <form
          onSubmit={handleRegister}
          className="p-3.5 rounded-xl bg-[#182C61]/85/80 border border-sky-500/30 space-y-2.5"
        >
          <div className="flex items-center gap-2 text-xs font-bold text-sky-300">
            <UserPlus className="w-4 h-4" />
            <span>Lançar Candidatura Interna</span>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-12 gap-2">
            <select
              value={selectedRole}
              onChange={(e) => setSelectedRole(e.target.value as InternalElectionTargetRole)}
              className="sm:col-span-5 px-3 py-2 rounded-xl bg-[#122354] border border-slate-700 text-xs text-white"
            >
              {election.roles.map((r) => (
                <option key={r} value={r}>
                  {getInternalRoleLabel(election.institutionKey, r)}
                </option>
              ))}
            </select>
            <input
              type="text"
              value={manifesto}
              onChange={(e) => setManifesto(e.target.value)}
              placeholder="Proposta ou compromisso de mandato (opcional)..."
              maxLength={240}
              className="sm:col-span-5 px-3 py-2 rounded-xl bg-[#122354] border border-slate-700 text-xs text-white placeholder-slate-500"
            />
            <button
              type="submit"
              disabled={busy || alreadyRegisteredForRole}
              className="sm:col-span-2 px-3 py-2 rounded-xl bg-sky-600 hover:bg-sky-500 text-white text-xs font-bold disabled:opacity-50"
            >
              {alreadyRegisteredForRole ? 'Inscrito' : 'Candidatar'}
            </button>
          </div>
        </form>
      )}

      {/* Candidate Lists & Voting Booth per Role */}
      <div className={`grid grid-cols-1 ${election.roles.length > 1 ? 'lg:grid-cols-2' : ''} gap-4`}>
        {election.roles.map((role) => {
          const roleLabel = getInternalRoleLabel(election.institutionKey, role);
          const roleCandidates = (election.candidates || [])
            .filter((c) => c.targetRole === role)
            .sort((a, b) => (b.votesCount || 0) - (a.votesCount || 0));
          const hasVotedRole = hasVotedRoleInInternalElection(election, me.userId, role);
          const totalRoleVotes = roleCandidates.reduce((acc, c) => acc + (c.votesCount || 0), 0);
          const winner = election.winners?.[role];

          return (
            <div
              key={role}
              className="p-3.5 rounded-xl bg-[#182C61]/85/70 border border-slate-800 space-y-3"
            >
              <div className="flex items-center justify-between gap-2 border-b border-slate-800 pb-2">
                <div>
                  <div className="text-[10px] font-bold uppercase tracking-wider text-amber-300">
                    Disputa para o Cargo
                  </div>
                  <h5 className="text-sm font-bold text-white">{roleLabel}</h5>
                </div>
                <span className="text-[11px] font-mono-num text-slate-400">
                  {totalRoleVotes} voto(s)
                </span>
              </div>

              {winner && election.phase === 'finished' && (
                <div className="p-2.5 rounded-xl bg-emerald-500/15 border border-emerald-400/45 flex items-center gap-2 text-xs text-emerald-200">
                  <Crown className="w-4 h-4 text-amber-300 shrink-0" />
                  <span>
                    <strong>Eleito(a) e Empossado(a):</strong> {winner.politicalName} ({winner.votesCount}{' '}
                    votos)
                  </span>
                </div>
              )}

              {hasVotedRole && election.phase !== 'finished' && (
                <div className="p-2 rounded-lg bg-emerald-500/15 border border-emerald-400/35 text-[11px] text-emerald-200 font-semibold flex items-center gap-1.5">
                  <CheckCircle2 className="w-3.5 h-3.5" />
                  <span>Seu voto para {roleLabel} já foi registrado!</span>
                </div>
              )}

              {roleCandidates.length === 0 ? (
                <div className="py-5 text-center text-xs text-slate-500">
                  Nenhum candidato inscrito para este cargo ainda.
                </div>
              ) : (
                <div className="space-y-2">
                  {roleCandidates.map((cand) => {
                    const cit = citizens.find((c) => c.userId === cand.userId);
                    const unaffiliated = isUnaffiliatedParty(cand.party);
                    const partyObj = getParty(cand.party);
                    const pct =
                      totalRoleVotes > 0
                        ? Math.round(((cand.votesCount || 0) / totalRoleVotes) * 100)
                        : 0;

                    return (
                      <div
                        key={cand.id}
                        className="p-3 rounded-xl bg-[#122354]/90 border border-slate-800 space-y-2"
                      >
                        <div className="flex items-center justify-between gap-2.5">
                          <div className="flex items-center gap-2.5 min-w-0">
                            <CitizenAvatar
                              avatarUrl={cit?.avatarUrl || cand.avatarUrl}
                              avatar={cit?.avatar || cand.avatar}
                              name={cand.politicalName}
                              partyColor={unaffiliated ? '#64748B' : partyObj.color}
                              sizeClass="w-9 h-9"
                              textClass="text-sm"
                              roundedClass="rounded-full"
                            />
                            <div className="min-w-0">
                              <div className="text-xs font-bold text-white truncate">
                                {cand.politicalName}
                              </div>
                              <div className="flex items-center gap-1.5 mt-0.5">
                                {!unaffiliated ? (
                                  <span
                                    className="px-1.5 py-0.5 rounded text-[9px] font-bold text-white"
                                    style={{ backgroundColor: partyObj.color }}
                                  >
                                    {partyObj.shortName}
                                  </span>
                                ) : (
                                  <span className="text-[10px] text-slate-400">
                                    {getPartyCodeOrLabel(cand.party)}
                                  </span>
                                )}
                                <span className="text-[10px] font-mono-num text-amber-300 font-bold">
                                  {cand.votesCount || 0} voto(s) ({pct}%)
                                </span>
                              </div>
                            </div>
                          </div>

                          {isEligible && canVotePhase && !hasVotedRole && (
                            <button
                              type="button"
                              disabled={busy}
                              onClick={() => handleVote(role, cand.id, cand.politicalName)}
                              className="px-3 py-1.5 rounded-xl bg-amber-400 hover:bg-amber-300 text-slate-950 text-xs font-bold flex items-center gap-1 shrink-0 transition-colors"
                            >
                              <Vote className="w-3.5 h-3.5" />
                              <span>Votar</span>
                            </button>
                          )}
                        </div>

                        {cand.manifesto && (
                          <p className="text-[11px] text-slate-300 italic">“{cand.manifesto}”</p>
                        )}

                        <div className="w-full h-1.5 rounded-full bg-[#182C61]/85 overflow-hidden">
                          <div
                            className="h-full bg-amber-400 transition-all duration-300"
                            style={{ width: `${pct}%` }}
                          />
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          );
        })}
      </div>
    </div>
  );
}

/**
 * Embedded banner + expandable voting urn placed at the top of each Institution (above Plenário)
 */
export function InstitutionInternalElectionBanner({
  institutionKeys,
  world,
  me,
  citizens,
  internalElections,
  isRoyalAdmin,
  sessionToken,
  onSnapshot,
  onNotify,
}: SharedInternalProps & { institutionKeys: InternalElectionInstitutionKey[] }) {
  const [expanded, setExpanded] = useState(false);
  const [showOpenForm, setShowOpenForm] = useState(false);
  const [openKey, setOpenKey] = useState<InternalElectionInstitutionKey>(institutionKeys[0]);
  const [openMode, setOpenMode] = useState<'candidacy' | 'simultaneous'>('simultaneous');
  const [openNotes, setOpenNotes] = useState('');
  const [busy, setBusy] = useState(false);

  const activeElections = useMemo(
    () =>
      internalElections.filter(
        (e) => institutionKeys.includes(e.institutionKey) && e.phase !== 'finished'
      ),
    [internalElections, institutionKeys]
  );

  const manageableKeys = useMemo(
    () =>
      institutionKeys.filter(
        (k) =>
          canManageInternalElection(k, me, world, isRoyalAdmin) &&
          !activeElections.some((ae) => ae.institutionKey === k)
      ),
    [institutionKeys, me, world, isRoyalAdmin, activeElections]
  );

  if (activeElections.length === 0 && manageableKeys.length === 0) {
    return null;
  }

  async function handleOpenNew(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    try {
      const next = await openInternalElection(
        {
          institutionKey: openKey,
          mode: openMode,
          notes: openNotes.trim() || undefined,
        },
        sessionToken
      );
      onSnapshot(next);
      setShowOpenForm(false);
      setExpanded(true);
      setOpenNotes('');
      onNotify('Eleição interna aberta e publicada na Gazeta Oficial!');
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Erro ao abrir eleição interna.');
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="space-y-3">
      {/* Active election highlight banner */}
      {activeElections.map((el) => {
        const isEligible = isEligibleForInternalElection(el.institutionKey, me, world);
        return (
          <div
            key={el.id}
            className="rounded-2xl border border-amber-400/55 bg-gradient-to-r from-amber-500/20 via-[#182C61] to-sky-500/15 p-4 shadow-md"
          >
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="flex items-center gap-3 min-w-0">
                <div className="w-10 h-10 rounded-xl bg-amber-400 text-slate-950 flex items-center justify-center shrink-0">
                  <Vote className="w-5 h-5" />
                </div>
                <div className="min-w-0">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="text-[10px] font-bold uppercase tracking-wider text-amber-300">
                      Eleição Interna em Andamento
                    </span>
                    <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-rose-500/25 text-rose-200 border border-rose-400/40">
                      {PHASE_LABELS[el.phase].label}
                    </span>
                  </div>
                  <div className="text-sm font-bold text-white truncate">{el.title}</div>
                  <div className="text-[11px] text-slate-300">
                    {isEligible
                      ? 'Você tem direito a candidatura e voto nesta disputa interna.'
                      : 'Acompanhamento público da eleição desta instituição.'}
                  </div>
                </div>
              </div>

              <button
                type="button"
                onClick={() => setExpanded((v) => !v)}
                className="px-4 py-2 rounded-xl bg-amber-400 hover:bg-amber-300 text-slate-950 text-xs font-bold flex items-center gap-1.5 shadow-sm transition-colors shrink-0"
              >
                <Vote className="w-4 h-4" />
                <span>
                  {expanded ? 'Ocultar Urna' : 'Participar / Votar na Eleição Interna'}
                </span>
                {expanded ? (
                  <ChevronUp className="w-3.5 h-3.5" />
                ) : (
                  <ChevronDown className="w-3.5 h-3.5" />
                )}
              </button>
            </div>

            {expanded && (
              <div className="mt-4">
                <InternalElectionBallotCard
                  election={el}
                  world={world}
                  me={me}
                  citizens={citizens}
                  internalElections={internalElections}
                  isRoyalAdmin={isRoyalAdmin}
                  sessionToken={sessionToken}
                  onSnapshot={onSnapshot}
                  onNotify={onNotify}
                />
              </div>
            )}
          </div>
        );
      })}

      {/* Chair / Monarch / Admin bar to open an internal election when vacant */}
      {manageableKeys.length > 0 && (
        <div className="rounded-2xl border border-slate-800 bg-[#122354]/75 p-3.5 space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2 text-xs text-slate-300">
              <ShieldCheck className="w-4 h-4 text-amber-300 shrink-0" />
              <span>
                <strong>Mesa Diretora / Coroa:</strong> Você pode convocar uma eleição interna oficial nesta instituição.
              </span>
            </div>
            <button
              type="button"
              onClick={() => {
                setOpenKey(manageableKeys[0]);
                setShowOpenForm((v) => !v);
              }}
              className="px-3.5 py-1.5 rounded-xl bg-slate-800 hover:bg-slate-700 border border-amber-400/40 text-amber-300 text-xs font-bold flex items-center gap-1.5"
            >
              <Plus className="w-3.5 h-3.5" />
              <span>Abrir Eleição Interna</span>
            </button>
          </div>

          {showOpenForm && (
            <form onSubmit={handleOpenNew} className="grid grid-cols-1 sm:grid-cols-12 gap-2 pt-2 border-t border-slate-800">
              <select
                value={openKey}
                onChange={(e) => setOpenKey(e.target.value as InternalElectionInstitutionKey)}
                className="sm:col-span-5 px-3 py-2 rounded-xl bg-[#182C61]/85 border border-slate-700 text-xs text-white"
              >
                {manageableKeys.map((k) => (
                  <option key={k} value={k}>
                    {INTERNAL_ELECTION_CATALOG[k].defaultTitle}
                  </option>
                ))}
              </select>
              <select
                value={openMode}
                onChange={(e) => setOpenMode(e.target.value as 'candidacy' | 'simultaneous')}
                className="sm:col-span-4 px-3 py-2 rounded-xl bg-[#182C61]/85 border border-slate-700 text-xs text-white"
              >
                <option value="simultaneous">Candidatura + Votação Simultâneas</option>
                <option value="candidacy">Etapas (Candidatura primeiro)</option>
              </select>
              <button
                type="submit"
                disabled={busy}
                className="sm:col-span-3 px-4 py-2 rounded-xl bg-amber-400 hover:bg-amber-300 text-slate-950 text-xs font-bold disabled:opacity-50"
              >
                Confirmar Abertura
              </button>
              <input
                type="text"
                value={openNotes}
                onChange={(e) => setOpenNotes(e.target.value)}
                placeholder="Observação do edital (opcional)..."
                className="sm:col-span-12 px-3 py-2 rounded-xl bg-[#182C61]/85 border border-slate-700 text-xs text-white placeholder-slate-500"
              />
            </form>
          )}
        </div>
      )}
    </div>
  );
}

/**
 * Full Hub rendered inside the "Eleições Internas" sub-tab of ElectionsView
 */
export function InternalElectionsHub({
  initialElectionId,
  world,
  me,
  citizens,
  internalElections,
  isRoyalAdmin,
  sessionToken,
  onSnapshot,
  onNotify,
}: SharedInternalProps & { initialElectionId?: string }) {
  const [selectedId, setSelectedId] = useState<string>(
    initialElectionId || internalElections[0]?.id || ''
  );

  useEffect(() => {
    if (initialElectionId && internalElections.some((e) => e.id === initialElectionId)) {
      setSelectedId(initialElectionId);
    } else if (!selectedId && internalElections[0]) {
      setSelectedId(internalElections[0].id);
    }
  }, [initialElectionId, internalElections, selectedId]);

  const manageableInstitutions = useMemo(
    () =>
      INTERNAL_ELECTION_LIST.filter(
        (m) =>
          canManageInternalElection(m.key, me, world, isRoyalAdmin) &&
          !internalElections.some((e) => e.institutionKey === m.key && e.phase !== 'finished')
      ),
    [me, world, isRoyalAdmin, internalElections]
  );

  const [newKey, setNewKey] = useState<InternalElectionInstitutionKey>(
    manageableInstitutions[0]?.key || 'commons_leadership'
  );
  const [newMode, setNewMode] = useState<'candidacy' | 'simultaneous'>('simultaneous');
  const [newNotes, setNewNotes] = useState('');
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (
      manageableInstitutions.length > 0 &&
      !manageableInstitutions.some((m) => m.key === newKey)
    ) {
      setNewKey(manageableInstitutions[0].key);
    }
  }, [manageableInstitutions, newKey]);

  const activeList = internalElections.filter((e) => e.phase !== 'finished');
  const finishedList = internalElections.filter((e) => e.phase === 'finished');
  const selectedElection =
    internalElections.find((e) => e.id === selectedId) || internalElections[0] || null;

  async function handleOpen(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    try {
      const next = await openInternalElection(
        {
          institutionKey: newKey,
          mode: newMode,
          notes: newNotes.trim() || undefined,
        },
        sessionToken
      );
      onSnapshot(next);
      if (next.internalElections?.[0]) {
        setSelectedId(next.internalElections[0].id);
      }
      setNewNotes('');
      onNotify('Eleição interna aberta e publicada na Gazeta Oficial!');
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Erro ao convocar eleição interna.');
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="space-y-5">
      {/* Intro banner */}
      <div className="rounded-2xl border border-amber-400/35 bg-gradient-to-r from-[#182C61] to-[#13294B] p-5 flex flex-wrap items-center justify-between gap-4">
        <div className="space-y-1">
          <div className="flex items-center gap-2 text-amber-300 text-xs font-bold uppercase tracking-wider">
            <Sparkles className="w-4 h-4" />
            <span>Eleições Internas das Instituições do Reino Unido & Regionais</span>
          </div>
          <h3 className="font-display text-lg sm:text-xl font-bold text-white">
            Mesa Diretora, Primeiro-Ministro & Presidência Judiciária
          </h3>
          <p className="text-xs text-slate-300 max-w-2xl">
            Disputas internas exclusivas para membros da Câmara dos Comuns, Casa dos Lordes,
            Suprema Corte e Assembleias Regionais (Escócia, País de Gales e Irlanda do Norte). Ao
            encerrar, a posse dos vencedores é automática.
          </p>
        </div>
        <div className="flex items-center gap-3">
          <div className="px-3.5 py-2 rounded-xl bg-[#122354]/70 border border-slate-800 text-center">
            <div className="text-lg font-bold font-mono-num text-amber-300">{activeList.length}</div>
            <div className="text-[10px] text-slate-400 uppercase font-semibold">Abertas</div>
          </div>
          <div className="px-3.5 py-2 rounded-xl bg-[#122354]/70 border border-slate-800 text-center">
            <div className="text-lg font-bold font-mono-num text-emerald-300">{finishedList.length}</div>
            <div className="text-[10px] text-slate-400 uppercase font-semibold">Encerradas</div>
          </div>
        </div>
      </div>

      {/* Chair / Monarch / Admin Open Form */}
      {manageableInstitutions.length > 0 && (
        <form
          onSubmit={handleOpen}
          className="bg-[var(--card)] border border-[var(--line)] rounded-2xl p-5 space-y-3"
        >
          <div className="flex items-center gap-2">
            <Crown className="w-4 h-4 text-amber-400" />
            <h4 className="font-display text-base font-bold text-white">
              Abrir Nova Eleição Interna (Presidência / Coroa / Administração)
            </h4>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-12 gap-2.5">
            <select
              value={newKey}
              onChange={(e) => setNewKey(e.target.value as InternalElectionInstitutionKey)}
              className="sm:col-span-5 px-3 py-2 rounded-xl border border-[var(--line)] bg-[var(--paper)] text-xs"
            >
              {manageableInstitutions.map((m) => (
                <option key={m.key} value={m.key}>
                  {m.institutionName} — {m.defaultTitle}
                </option>
              ))}
            </select>
            <select
              value={newMode}
              onChange={(e) => setNewMode(e.target.value as 'candidacy' | 'simultaneous')}
              className="sm:col-span-4 px-3 py-2 rounded-xl border border-[var(--line)] bg-[var(--paper)] text-xs"
            >
              <option value="simultaneous">Candidatura e Votação Simultâneas</option>
              <option value="candidacy">Por Etapas (Candidaturas primeiro)</option>
            </select>
            <button
              type="submit"
              disabled={busy}
              className="sm:col-span-3 px-4 py-2 rounded-xl bg-amber-400 hover:bg-amber-300 text-slate-950 text-xs font-bold disabled:opacity-50"
            >
              Abrir Eleição Interna
            </button>
            <input
              type="text"
              value={newNotes}
              onChange={(e) => setNewNotes(e.target.value)}
              placeholder="Notas ou instruções do edital interno (opcional)..."
              className="sm:col-span-12 px-3 py-2 rounded-xl border border-[var(--line)] bg-[var(--paper)] text-xs"
            />
          </div>
        </form>
      )}

      {/* List + Selected Ballot */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
        <div className="lg:col-span-4 space-y-2.5">
          <div className="text-xs font-bold uppercase tracking-wider text-slate-400 px-1 flex items-center gap-1.5">
            <Users className="w-3.5 h-3.5 text-amber-300" />
            <span>Disputas Internas ({internalElections.length})</span>
          </div>
          {internalElections.length === 0 ? (
            <div className="p-5 rounded-2xl bg-[var(--card)] border border-[var(--line)] text-xs text-[var(--ink-soft)] text-center">
              Nenhuma eleição interna aberta nas instituições no momento.
            </div>
          ) : (
            <div className="space-y-2">
              {internalElections.map((el) => {
                const isEligible = isEligibleForInternalElection(el.institutionKey, me, world);
                const isSelected = selectedElection?.id === el.id;
                const phaseMeta = PHASE_LABELS[el.phase];

                return (
                  <button
                    key={el.id}
                    type="button"
                    onClick={() => setSelectedId(el.id)}
                    className={`w-full text-left p-3.5 rounded-2xl border transition-all space-y-1.5 ${
                      isSelected
                        ? 'border-amber-400 bg-[#182C61]/85 shadow-md'
                        : 'border-[var(--line)] bg-[var(--card)] hover:bg-[#1E3779]/70'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-[10px] font-bold uppercase tracking-wider text-amber-300 truncate">
                        {el.institutionName}
                      </span>
                      <span
                        className={`px-2 py-0.5 rounded-full text-[9px] font-bold border ${phaseMeta.className}`}
                      >
                        {el.phase === 'finished' ? 'Encerrada' : 'Aberta'}
                      </span>
                    </div>
                    <div className="text-xs font-bold text-white line-clamp-2">{el.title}</div>
                    <div className="flex items-center justify-between text-[10px] text-slate-400 pt-1">
                      <span className="inline-flex items-center gap-1">
                        {isEligible ? (
                          <>
                            <CheckCircle2 className="w-3 h-3 text-[#D4AF37]" />
                            <span>Você vota nesta eleição</span>
                          </>
                        ) : (
                          'Acompanhamento'
                        )}
                      </span>
                      <span className="font-mono-num">
                        {(el.candidates || []).length} cand. · {(el.ballots || []).length} votos
                      </span>
                    </div>
                  </button>
                );
              })}
            </div>
          )}
        </div>

        <div className="lg:col-span-8">
          {selectedElection ? (
            <InternalElectionBallotCard
              election={selectedElection}
              world={world}
              me={me}
              citizens={citizens}
              internalElections={internalElections}
              isRoyalAdmin={isRoyalAdmin}
              sessionToken={sessionToken}
              onSnapshot={onSnapshot}
              onNotify={onNotify}
            />
          ) : (
            <div className="p-8 rounded-2xl bg-[var(--card)] border border-[var(--line)] text-center text-xs text-[var(--ink-soft)]">
              Selecione uma eleição interna à esquerda para visualizar os candidatos e votar.
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
