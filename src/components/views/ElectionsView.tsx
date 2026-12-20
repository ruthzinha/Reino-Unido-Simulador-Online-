import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Award,
  Ban,
  CalendarClock,
  CheckCircle2,
  FileText,
  Gavel,
  Handshake,
  Pencil,
  ShieldAlert,
  Users,
  Vote,
  XCircle,
} from 'lucide-react';
import {
  UK_NATIONS,
  UK_PARTIES,
  canPartyRunInScope,
  formatGBP,
  getNation,
  getParty,
  getPartyCodeOrLabel,
  isPeerageTitle,
  isUnaffiliatedParty,
  type NationId,
} from '../../data/ukData';
import type {
  ChristmasClaim,
  Citizen,
  Election,
  ElectionCandidate,
  ElectionOffice,
  GameSnapshot,
  GazetteEntry,
  InternalElection,
  WorldState,
} from '../../types/game';
import {
  advanceElectionPhase,
  castElectionBallot,
  createElection,
  judgeElectionCandidate,
  proposeCoalition,
  publishGazette,
  registerAsCandidate,
  respondCoalition,
  updateElectionCalendar,
} from '../../services/worldService';
import { ElectionTallyPanel } from '../ElectionTallyPanel';
import { InternalElectionsHub } from '../InternalElectionPanel';
import { UkMap } from '../UkMap';
import { CitizenAvatar, CrownSvg, UnionJackSvg } from '../UkSymbols';

interface ElectionsViewProps {
  world: WorldState;
  me: Citizen;
  citizens?: Citizen[];
  elections: Election[];
  internalElections?: InternalElection[];
  gazette?: GazetteEntry[];
  claims: ChristmasClaim[];
  initialSub?: string;
  isRoyalAdmin: boolean;
  sessionToken: string | null;
  onSnapshot: (snap: GameSnapshot) => void;
  onClaimGift: (giftKey: string, label: string, rewardGBP: number) => Promise<void>;
  onNotify: (msg: string) => void;
}

const SELECTABLE_OFFICES: Array<{ value: ElectionOffice; label: string }> = [
  { value: 'commons_mps', label: 'Câmara dos Comuns (Casa Baixa)' },
  { value: 'lords_peers', label: 'Câmara dos Lordes (Casa Alta)' },
  { value: 'pm_commons', label: 'Primeiro-Ministro (10 Downing Street)' },
  { value: 'fm_scotland', label: 'Parlamento da Escócia (Edimburgo)' },
  { value: 'fm_wales', label: 'Parlamento do País de Gales (Cardiff)' },
  { value: 'fm_ni', label: 'Parlamento / Assembleia da Irlanda do Norte (Belfast)' },
];

const OFFICE_LABELS: Partial<Record<ElectionOffice, string>> = {
  commons_mps: 'Câmara dos Comuns (Casa Baixa)',
  lords_peers: 'Câmara dos Lordes (Casa Alta)',
  pm_commons: 'Primeiro-Ministro (10 Downing Street)',
  fm_scotland: 'Parlamento da Escócia (Edimburgo)',
  fm_wales: 'Parlamento do País de Gales (Cardiff)',
  fm_ni: 'Parlamento / Assembleia da Irlanda do Norte (Belfast)',
  mayor_london: 'Jurisdição da União (Westminster)',
};

const CANDIDATE_STATUS_META: Record<
  NonNullable<ElectionCandidate['status']>,
  { label: string; className: string }
> = {
  pending: {
    label: 'Aguardando Julgamento',
    className: 'bg-sky-500/20 text-sky-200 border border-sky-400/40',
  },
  approved: {
    label: 'Deferida',
    className: 'bg-emerald-600 text-white',
  },
  rejected: {
    label: 'Indeferida',
    className: 'bg-rose-600 text-white',
  },
  revoked: {
    label: 'Cassada',
    className: 'bg-amber-600 text-white',
  },
};

export function ElectionsView({
  world,
  me,
  citizens = [],
  elections,
  internalElections = [],
  gazette = [],
  claims,
  initialSub,
  isRoyalAdmin,
  sessionToken,
  onSnapshot,
  onClaimGift,
  onNotify,
}: ElectionsViewProps) {
  const mapSectionRef = useRef<HTMLDivElement | null>(null);
  const [elecTab, setElecTab] = useState<'general' | 'internal' | 'calendar' | 'tally_map'>(() =>
    initialSub?.startsWith('internal')
      ? 'internal'
      : initialSub === 'map'
      ? 'tally_map'
      : initialSub === 'calendar'
      ? 'calendar'
      : 'general'
  );
  const initialInternalId = initialSub?.startsWith('internal:')
    ? initialSub.slice('internal:'.length)
    : undefined;
  const [selectedElectionId, setSelectedElectionId] = useState<string>(elections[0]?.id || '');
  const [manifesto, setManifesto] = useState('');
  const [newTitle, setNewTitle] = useState('Eleição Geral da Câmara dos Comuns');
  const [newOffice, setNewOffice] = useState<ElectionOffice>('commons_mps');
  const [newScope, setNewScope] = useState<'uk' | NationId>('uk');
  const [candidacyStart, setCandidacyStart] = useState('');
  const [candidacyEnd, setCandidacyEnd] = useState('');
  const [campaignStart, setCampaignStart] = useState('');
  const [campaignEnd, setCampaignEnd] = useState('');
  const [votingStart, setVotingStart] = useState('');
  const [votingEnd, setVotingEnd] = useState('');
  const [coalitionTarget, setCoalitionTarget] = useState('LD');
  const [busy, setBusy] = useState(false);

  // Edição do calendário de pleito existente
  const [editingCalendar, setEditingCalendar] = useState(false);
  const [editTitle, setEditTitle] = useState('');
  const [editCandStart, setEditCandStart] = useState('');
  const [editCandEnd, setEditCandEnd] = useState('');
  const [editCampStart, setEditCampStart] = useState('');
  const [editCampEnd, setEditCampEnd] = useState('');
  const [editVoteStart, setEditVoteStart] = useState('');
  const [editVoteEnd, setEditVoteEnd] = useState('');

  // Julgamento de candidaturas
  const [judgeReasons, setJudgeReasons] = useState<Record<string, string>>({});

  // Publicação direta no mural da Comissão Eleitoral
  const [bulletinTitle, setBulletinTitle] = useState('');
  const [bulletinBody, setBulletinBody] = useState('');

  const [confirmCandidate, setConfirmCandidate] = useState<{
    userId: string;
    politicalName: string;
    party: string;
  } | null>(null);

  const commissionMembers = world.electoralCommission || [];
  const isElectoralCommissioner =
    !isRoyalAdmin && commissionMembers.some((s) => s.userId === me.userId);
  const canManageElections = isElectoralCommissioner || isRoyalAdmin;

  const isLordOrPeer =
    isPeerageTitle(me.royalTitle) ||
    (world.lordsSeats || []).some((s) => s.userId === me.userId);
  const isImprisoned = Boolean(me.imprisoned && !me.isRoyalty);

  const citizensById = useMemo(
    () => new Map(citizens.map((c) => [c.userId, c])),
    [citizens]
  );

  useEffect(() => {
    if (initialSub?.startsWith('internal')) {
      setElecTab('internal');
    } else if (initialSub === 'map') {
      setElecTab('general');
      if (mapSectionRef.current) {
        mapSectionRef.current.scrollIntoView({ behavior: 'smooth', block: 'start' });
      }
    }
  }, [initialSub]);

  const activeElection =
    elections.find((e) => e.id === selectedElectionId) || elections[0] || null;
  const candidates = [...(activeElection?.candidates || [])].sort(
    (a, b) => (b.votesCount || 0) - (a.votesCount || 0)
  );
  const commissionBulletin = gazette.filter((g) => g.type === 'electoral_commission');

  const hp =
    world.hungParliament && !world.hungParliament.resolved ? world.hungParliament : null;
  const leadingPartyRecord = hp ? world.parties?.[hp.leadingParty] : undefined;
  const canProposeCoalition =
    Boolean(hp) &&
    !isRoyalAdmin &&
    (me.party === hp?.leadingParty || leadingPartyRecord?.presidentId === me.userId);

  function openCalendarEditor(el: Election) {
    setEditTitle(el.title);
    setEditCandStart(el.candidacyStart || '');
    setEditCandEnd(el.candidacyEnd || '');
    setEditCampStart(el.campaignStart || '');
    setEditCampEnd(el.campaignEnd || '');
    setEditVoteStart(el.votingStart || '');
    setEditVoteEnd(el.votingEnd || '');
    setEditingCalendar(true);
  }

  async function handleOpenElection(e: React.FormEvent) {
    e.preventDefault();
    if (!canManageElections) return;
    setBusy(true);
    try {
      const next = await createElection(
        {
          title: newTitle,
          office: newOffice,
          nationScope: newScope,
          candidacyStart: candidacyStart.trim() || undefined,
          candidacyEnd: candidacyEnd.trim() || undefined,
          campaignStart: campaignStart.trim() || undefined,
          campaignEnd: campaignEnd.trim() || undefined,
          votingStart: votingStart.trim() || undefined,
          votingEnd: votingEnd.trim() || undefined,
        },
        sessionToken
      );
      onSnapshot(next);
      if (next.elections?.[0]) {
        setSelectedElectionId(next.elections[0].id);
      }
      onNotify('Eleição e calendário publicados no Boletim Oficial da Comissão Eleitoral!');
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Erro ao convocar eleição.');
    } finally {
      setBusy(false);
    }
  }

  async function handleSaveCalendar(e: React.FormEvent) {
    e.preventDefault();
    if (!activeElection || !canManageElections) return;
    setBusy(true);
    try {
      const next = await updateElectionCalendar(
        activeElection.id,
        {
          title: editTitle.trim() || activeElection.title,
          candidacyStart: editCandStart.trim(),
          candidacyEnd: editCandEnd.trim(),
          campaignStart: editCampStart.trim(),
          campaignEnd: editCampEnd.trim(),
          votingStart: editVoteStart.trim(),
          votingEnd: editVoteEnd.trim(),
        },
        sessionToken
      );
      onSnapshot(next);
      setEditingCalendar(false);
      onNotify('Calendário atualizado e registrado no Boletim Oficial da Comissão Eleitoral!');
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Erro ao atualizar calendário.');
    } finally {
      setBusy(false);
    }
  }

  async function handleJudgeCandidate(
    candidateUserId: string,
    decision: 'approved' | 'rejected' | 'revoked'
  ) {
    if (!activeElection || !canManageElections) return;
    const reason = (judgeReasons[`${activeElection.id}_${candidateUserId}`] || '').trim();
    if ((decision === 'rejected' || decision === 'revoked') && reason.length < 3) {
      onNotify('Informe uma justificativa oficial antes de indeferir ou cassar a candidatura.');
      return;
    }
    setBusy(true);
    try {
      const next = await judgeElectionCandidate(
        activeElection.id,
        candidateUserId,
        decision,
        reason,
        sessionToken
      );
      onSnapshot(next);
      setJudgeReasons((prev) => ({
        ...prev,
        [`${activeElection.id}_${candidateUserId}`]: '',
      }));
      const msg =
        decision === 'approved'
          ? 'Candidatura deferida e publicada no Boletim Oficial!'
          : decision === 'rejected'
          ? 'Candidatura indeferida e publicada no Boletim Oficial!'
          : 'Candidatura cassada e publicada no Boletim Oficial!';
      onNotify(msg);
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Erro ao julgar candidatura.');
    } finally {
      setBusy(false);
    }
  }

  async function handlePublishBulletin(e: React.FormEvent) {
    e.preventDefault();
    if (!canManageElections || !bulletinTitle.trim() || !bulletinBody.trim()) return;
    setBusy(true);
    try {
      const next = await publishGazette(
        'electoral_commission',
        bulletinTitle,
        bulletinBody,
        sessionToken
      );
      onSnapshot(next);
      setBulletinTitle('');
      setBulletinBody('');
      onNotify('Comunicado publicado no mural da Comissão Eleitoral!');
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Erro ao publicar boletim.');
    } finally {
      setBusy(false);
    }
  }

  async function handleRegisterCandidate() {
    if (!activeElection) return;
    setBusy(true);
    try {
      const next = await registerAsCandidate(activeElection.id, manifesto, sessionToken);
      onSnapshot(next);
      setManifesto('');
      onNotify('Candidatura registrada e encaminhada para análise da Comissão Eleitoral!');
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Erro ao registrar candidatura.');
    } finally {
      setBusy(false);
    }
  }

  async function handleVote(candidateId: string) {
    if (!activeElection) return;
    setBusy(true);
    try {
      const next = await castElectionBallot(activeElection.id, candidateId, sessionToken);
      onSnapshot(next);
      setConfirmCandidate(null);
      onNotify('Voto confirmado na urna britânica!');
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Não foi possível votar.');
    } finally {
      setBusy(false);
    }
  }

  async function handleRoyalQuickOpenElection() {
    if (!isRoyalAdmin) return;
    setBusy(true);
    try {
      const next = await createElection(
        {
          title: newTitle.trim() || OFFICE_LABELS[newOffice] || 'Eleição Geral Extraordinária',
          office: newOffice,
          nationScope: newScope,
          candidacyStart: candidacyStart.trim() || undefined,
          candidacyEnd: candidacyEnd.trim() || undefined,
          campaignStart: campaignStart.trim() || undefined,
          campaignEnd: campaignEnd.trim() || undefined,
          votingStart: votingStart.trim() || undefined,
          votingEnd: votingEnd.trim() || undefined,
        },
        sessionToken
      );
      onSnapshot(next);
      if (next.elections?.[0]) {
        setSelectedElectionId(next.elections[0].id);
      }
      onNotify('Nova eleição aberta manualmente pela Coroa (mesmo sem candidatos inscritos)!');
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Erro ao abrir eleição manualmente.');
    } finally {
      setBusy(false);
    }
  }

  async function handleAdvancePhase(nextStatus: Election['status']) {
    if (!activeElection || !canManageElections) return;
    setBusy(true);
    try {
      const next = await advanceElectionPhase(activeElection.id, nextStatus, sessionToken);
      onSnapshot(next);
      onNotify(
        nextStatus === 'candidacy'
          ? 'Pleito reaberto manualmente para candidaturas pela Coroa!'
          : nextStatus === 'campaign'
          ? 'Campanha eleitoral iniciada!'
          : nextStatus === 'voting'
          ? 'Urnas abertas em todo o Reino Unido!'
          : 'Apuração concluída pela Comissão Eleitoral!'
      );
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Erro ao avançar fase.');
    } finally {
      setBusy(false);
    }
  }

  async function handleProposeCoalition(e: React.FormEvent) {
    e.preventDefault();
    if (!coalitionTarget) return;
    setBusy(true);
    try {
      const next = await proposeCoalition(coalitionTarget, sessionToken);
      onSnapshot(next);
      onNotify(`Proposta de coalizão enviada ao ${getParty(coalitionTarget).shortName}!`);
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Erro ao propor coalizão.');
    } finally {
      setBusy(false);
    }
  }

  async function handleRespondCoalition(proposalId: string, accept: boolean) {
    setBusy(true);
    try {
      const next = await respondCoalition(proposalId, accept, sessionToken);
      onSnapshot(next);
      onNotify(
        accept
          ? 'Coalizão aprovada! Indicação encaminhada à Monarca para envio do Convite Real de 10 Downing Street.'
          : 'Proposta de coalizão recusada.'
      );
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Erro ao responder coalizão.');
    } finally {
      setBusy(false);
    }
  }

  const totalVotes = candidates.reduce((acc, c) => acc + (c.votesCount || 0), 0);
  const alreadyCandidate = candidates.some((c) => c.userId === me.userId);

  let candidacyBlockReason: string | null = null;
  if (activeElection) {
    if (isImprisoned) {
      candidacyBlockReason =
        'Você cumpre pena no Sistema Penitenciário e está suspenso(a) de concorrer a eleições.';
    } else if (activeElection.office === 'lords_peers' && !isLordOrPeer) {
      candidacyBlockReason =
        'Apenas jogadores agraciados pelo Monarca com o título temporário de "Par do Reino (Barão/Baronesa)" podem concorrer à Câmara dos Lordes.';
    } else {
      const scopeCheck = canPartyRunInScope(me.party, activeElection.nationScope);
      if (!scopeCheck.ok && activeElection.office !== 'lords_peers') {
        candidacyBlockReason =
          scopeCheck.reason || 'Seu partido não atua nesta abrangência eleitoral.';
      }
    }
  }

  return (
    <div className="space-y-5">
      {/* Cabeçalho Institucional Limpo da Comissão Eleitoral */}
      <div className="rounded-3xl bg-gradient-to-r from-[#07142E] via-[#0B2358] to-[#0F2F70] border border-white/10 text-white p-5 sm:p-6 shadow-sm flex flex-wrap items-center justify-between gap-4">
        <div className="flex items-center gap-3.5">
          <div className="w-11 h-11 rounded-2xl bg-white/12 border border-[#D4AF37]/30 flex items-center justify-center shrink-0">
            <Vote className="w-5 h-5 text-[#F5D77A]" />
          </div>
          <div>
            <div className="flex items-center gap-2">
              <UnionJackSvg className="w-4 h-2.5" />
              <span className="text-[11px] font-bold uppercase tracking-wider text-[#F5D77A]">
                Comissão Eleitoral do Reino Unido
              </span>
            </div>
            <h2 className="font-display text-xl sm:text-2xl font-bold leading-tight mt-0.5">
              Eleições, Calendário & Apuração
            </h2>
            <p className="text-xs text-blue-100/80 mt-0.5">
              Pleitos nacionais de Westminster e regionais com apuração oficial em tempo real.
            </p>
          </div>
        </div>
      </div>

      {/* 4 Sub-abas limpas logo abaixo do cabeçalho */}
      <div className="flex flex-wrap items-center gap-2 p-2 rounded-2xl bg-[#071124] border border-[#D4AF37]/30">
        <button
          type="button"
          onClick={() => setElecTab('general')}
          className={`px-3.5 py-2 rounded-xl text-xs font-bold flex items-center gap-1.5 transition-all whitespace-nowrap ${
            elecTab === 'general'
              ? 'bg-[#D4AF37] text-[#071124] shadow-xs'
              : 'text-slate-300 hover:text-white hover:bg-white/5'
          }`}
        >
          <Vote className="w-3.5 h-3.5" />
          <span>Eleições Gerais</span>
          <span className={`px-1.5 py-0.5 rounded-full text-[10px] font-mono-num ${elecTab === 'general' ? 'bg-[#071124]/20 text-[#071124]' : 'bg-white/10 text-slate-200'}`}>
            {elections.filter((e) => e.status !== 'finished').length}
          </span>
        </button>
        <button
          type="button"
          onClick={() => setElecTab('internal')}
          className={`px-3.5 py-2 rounded-xl text-xs font-bold flex items-center gap-1.5 transition-all whitespace-nowrap ${
            elecTab === 'internal'
              ? 'bg-[#D4AF37] text-[#071124] shadow-xs'
              : 'text-slate-300 hover:text-white hover:bg-white/5'
          }`}
        >
          <Users className="w-3.5 h-3.5" />
          <span>Eleições Internas</span>
          <span className={`px-1.5 py-0.5 rounded-full text-[10px] font-mono-num ${elecTab === 'internal' ? 'bg-[#071124]/20 text-[#071124]' : 'bg-white/10 text-slate-200'}`}>
            {internalElections.filter((e) => e.phase !== 'finished').length}
          </span>
        </button>
        {canManageElections && (
          <button
            type="button"
            onClick={() => setElecTab('calendar')}
            className={`px-3.5 py-2 rounded-xl text-xs font-bold flex items-center gap-1.5 transition-all whitespace-nowrap ${
              elecTab === 'calendar'
                ? 'bg-[#D4AF37] text-[#071124] shadow-xs'
                : 'text-slate-300 hover:text-white hover:bg-white/5'
            }`}
          >
            <CalendarClock className="w-3.5 h-3.5" />
            <span>Novo Pleito &amp; Calendário</span>
          </button>
        )}
        <button
          type="button"
          onClick={() => setElecTab('tally_map')}
          className={`px-3.5 py-2 rounded-xl text-xs font-bold flex items-center gap-1.5 transition-all whitespace-nowrap ${
            elecTab === 'tally_map'
              ? 'bg-[#D4AF37] text-[#071124] shadow-xs'
              : 'text-slate-300 hover:text-white hover:bg-white/5'
          }`}
        >
          <FileText className="w-3.5 h-3.5" />
          <span>Apuração &amp; Mapa</span>
        </button>
      </div>

      {elecTab === 'internal' && (
        <InternalElectionsHub
          initialElectionId={initialInternalId}
          world={world}
          me={me}
          citizens={citizens}
          internalElections={internalElections}
          isRoyalAdmin={isRoyalAdmin}
          sessionToken={sessionToken}
          onSnapshot={onSnapshot}
          onNotify={onNotify}
        />
      )}

      {elecTab === 'general' && (
        <>
      {/* Faixa de Situação da Comissão Eleitoral */}
      <div className="bg-[var(--card)] border border-[var(--line)] rounded-2xl p-4 flex flex-wrap items-center justify-between gap-3">
        <div className="text-xs space-y-0.5">
          <div className="font-bold text-amber-300">
            Integrantes da Comissão Eleitoral ({commissionMembers.length}/3)
          </div>
          <div className="text-[var(--ink-soft)]">
            {commissionMembers.length > 0
              ? commissionMembers.map((m) => m.nome).join(' · ')
              : 'Comissão atualmente sem membros — a Coroa e a Comissão podem abrir pleitos e editar o calendário a qualquer momento.'}
          </div>
        </div>
        <span className="px-2.5 py-1 rounded-full bg-blue-500/20 border border-sky-400/35 text-[11px] font-bold text-sky-200">
          {isRoyalAdmin
            ? 'Administradora / Monarca: acesso total à Comissão Eleitoral'
            : isElectoralCommissioner
            ? 'Membro da Comissão: gestão eleitoral liberada'
            : commissionMembers.length > 0
            ? 'Somente membros da Comissão Eleitoral ou a Coroa abrem pleitos e julgam candidaturas'
            : 'Aguardando abertura pela Comissão Eleitoral ou Coroa'}
        </span>
      </div>

      {/* Negociação de Coalizão (48h) */}
      {hp && (
        <div className="rounded-3xl bg-gradient-to-r from-[#581C87]/50 via-[#1E3A8A]/60 to-[#0F172A] border border-amber-400/50 p-5 space-y-3 text-white shadow-sm">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <Handshake className="w-5 h-5 text-amber-300" />
              <h3 className="font-display text-lg font-bold">
                Parlamento Sem Maioria Absoluta · Prazo de 2 Dias
              </h3>
            </div>
            <span className="px-2.5 py-1 rounded-full bg-amber-400 text-slate-950 text-[11px] font-bold font-mono-num">
              Prazo: {new Date(hp.deadlineAt).toLocaleString('pt-BR')}
            </span>
          </div>
          <p className="text-xs text-blue-100">
            O partido líder <strong>{getParty(hp.leadingParty).name}</strong> conquistou{' '}
            <strong>{hp.leadingSeats}</strong> de <strong>{hp.totalSeats}</strong> cadeiras (precisa de{' '}
            <strong>{hp.majorityNeeded}</strong>). Negocie aliança com outro partido em até 2 dias para receber o Convite Real e formar o Governo em 10 Downing Street.
          </p>

          {canProposeCoalition && (
            <form onSubmit={handleProposeCoalition} className="flex flex-wrap items-center gap-2 pt-1">
              <select
                value={coalitionTarget}
                onChange={(e) => setCoalitionTarget(e.target.value)}
                className="px-3 py-2 rounded-xl border border-white/20 bg-black/35 text-xs text-white"
              >
                {UK_PARTIES.filter((p) => p.code !== 'IND' && p.code !== hp.leadingParty).map((p) => (
                  <option key={p.code} value={p.code}>
                    {p.name} ({p.scope === 'union' ? 'União' : 'Regional'})
                  </option>
                ))}
              </select>
              <button
                type="submit"
                disabled={busy}
                className="px-4 py-2 rounded-xl bg-amber-400 hover:bg-amber-300 text-slate-950 text-xs font-bold"
              >
                Enviar Proposta de Coalizão
              </button>
            </form>
          )}

          {hp.proposals.length > 0 && (
            <div className="space-y-2 pt-1">
              {hp.proposals.map((prop) => {
                const canRespond =
                  prop.status === 'pending' &&
                  !isRoyalAdmin &&
                  (me.party === prop.toParty || world.parties?.[prop.toParty]?.presidentId === me.userId);
                return (
                  <div
                    key={prop.id}
                    className="p-3 rounded-xl bg-black/30 border border-white/15 flex flex-wrap items-center justify-between gap-2 text-xs"
                  >
                    <div>
                      <strong>{getParty(prop.fromParty).shortName}</strong> propôs apoio de governo ao{' '}
                      <strong>{getParty(prop.toParty).shortName}</strong> · Situação:{' '}
                      <span className="font-bold text-amber-300">
                        {prop.status === 'pending'
                          ? 'Aguardando resposta'
                          : prop.status === 'accepted'
                          ? 'Aceita'
                          : 'Recusada'}
                      </span>
                    </div>
                    {canRespond && (
                      <div className="flex gap-2">
                        <button
                          type="button"
                          disabled={busy}
                          onClick={() => handleRespondCoalition(prop.id, true)}
                          className="px-3 py-1.5 rounded-lg bg-emerald-600 text-white font-bold"
                        >
                          Apoiar Governo
                        </button>
                        <button
                          type="button"
                          disabled={busy}
                          onClick={() => handleRespondCoalition(prop.id, false)}
                          className="px-3 py-1.5 rounded-lg bg-rose-600 text-white font-bold"
                        >
                          Recusar
                        </button>
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
        {/* Esquerda: Lista de Pleitos + Abertura pela Comissão Eleitoral */}
        <div className="lg:col-span-4 space-y-4">
          <div className="bg-[var(--card)] border border-[var(--line)] rounded-2xl p-4 space-y-4 shadow-xs">
            <div className="flex items-center justify-between">
              <h3 className="font-display text-base font-bold text-white">Pleitos Oficiais</h3>
              <span className="text-[11px] font-mono-num text-[var(--ink-soft)]">
                {elections.length} total
              </span>
            </div>

            {elections.length === 0 ? (
              <p className="text-xs text-[var(--ink-soft)]">Nenhuma eleição aberta ainda.</p>
            ) : (
              (() => {
                const groups: {
                  key: string;
                  label: string;
                  accent: string;
                  items: Election[];
                }[] = [
                  {
                    key: 'ongoing',
                    label: 'Em Andamento',
                    accent: 'text-emerald-300',
                    items: elections.filter((e) => e.status === 'voting' || e.status === 'campaign'),
                  },
                  {
                    key: 'upcoming',
                    label: 'Convocadas / Próximas',
                    accent: 'text-sky-300',
                    items: elections.filter((e) => e.status === 'candidacy'),
                  },
                  {
                    key: 'finished',
                    label: 'Encerradas',
                    accent: 'text-slate-400',
                    items: elections.filter((e) => e.status === 'finished'),
                  },
                ];

                const renderElectionItem = (el: Election) => {
                  const statusMeta =
                    el.status === 'voting'
                      ? { label: 'Votação Aberta', cls: 'bg-emerald-600 text-white' }
                      : el.status === 'campaign'
                      ? { label: 'Campanha', cls: 'bg-amber-400 text-slate-950' }
                      : el.status === 'candidacy'
                      ? { label: 'Candidaturas', cls: 'bg-sky-600 text-white' }
                      : { label: 'Encerrada', cls: 'bg-slate-600 text-white' };
                  const isNational = el.nationScope === 'uk';
                  const sphereLabel = isNational
                    ? 'Nacional / Westminster'
                    : `Regional · ${getNation(el.nationScope).name}`;
                  const sphereCls = isNational
                    ? 'bg-indigo-500/20 text-indigo-200 border border-indigo-400/35'
                    : 'bg-teal-500/20 text-teal-200 border border-teal-400/35';

                  return (
                    <button
                      key={el.id}
                      type="button"
                      onClick={() => {
                        setSelectedElectionId(el.id);
                        setEditingCalendar(false);
                      }}
                      className={`w-full text-left p-3 rounded-xl border transition-all space-y-1.5 ${
                        activeElection?.id === el.id
                          ? 'border-[#D4AF37]/75 bg-blue-500/20 shadow-xs'
                          : 'border-[var(--line)] bg-[var(--paper-2)]/60 hover:bg-[var(--paper-2)]'
                      }`}
                    >
                      <div className="flex flex-wrap items-center justify-between gap-1.5">
                        <span className={`px-2 py-0.5 rounded text-[10px] font-bold ${statusMeta.cls}`}>
                          {statusMeta.label}
                        </span>
                        <span className={`px-2 py-0.5 rounded text-[10px] font-bold ${sphereCls}`}>
                          {sphereLabel}
                        </span>
                      </div>
                      <div className="text-xs font-bold text-white leading-snug">{el.title}</div>
                      <div className="flex items-center justify-between gap-2 text-[11px] text-[var(--ink-soft)]">
                        <span className="truncate">{OFFICE_LABELS[el.office] || el.office}</span>
                        <span className="font-mono-num shrink-0">{el.seatsCount || 1} vaga(s)</span>
                      </div>
                    </button>
                  );
                };

                return (
                  <div className="space-y-4">
                    {groups.map(
                      (grp) =>
                        grp.items.length > 0 && (
                          <div key={grp.key} className="space-y-2">
                            <div className="flex items-center justify-between border-b border-[var(--line)] pb-1">
                              <span className={`text-[11px] font-bold uppercase tracking-wider ${grp.accent}`}>
                                {grp.label}
                              </span>
                              <span className="text-[10px] font-mono-num text-[var(--ink-soft)]">
                                {grp.items.length}
                              </span>
                            </div>
                            <div className="space-y-2">{grp.items.map(renderElectionItem)}</div>
                          </div>
                        )
                    )}
                  </div>
                );
              })()
            )}
            {isRoyalAdmin && (
              <div className="pt-2 border-t border-[var(--line)] space-y-2">
                <div className="text-[11px] font-bold text-amber-200 flex items-center gap-1.5">
                  <CrownSvg className="w-3.5 h-3.5" />
                  <span>Prerrogativa da Coroa (Administração)</span>
                </div>
                <button
                  type="button"
                  disabled={busy}
                  onClick={handleRoyalQuickOpenElection}
                  className="w-full py-2.5 px-3 rounded-xl bg-amber-400 hover:bg-amber-300 text-slate-950 text-xs font-bold shadow-xs"
                >
                  Abrir Nova Eleição Manualmente (Coroa)
                </button>
              </div>
            )}
          </div>

          {false && canManageElections && (
            <form
              onSubmit={handleOpenElection}
              className="bg-[var(--card)] border border-[var(--line)] rounded-2xl p-4 space-y-3 shadow-xs"
            >
              <div className="flex items-center gap-2">
                <CalendarClock className="w-4 h-4 text-amber-300" />
                <h3 className="font-display text-base font-bold">Calendário & Novo Pleito</h3>
              </div>
              <label className="block">
                <span className="text-xs text-[var(--ink-soft)]">Título do Pleito</span>
                <input
                  type="text"
                  required
                  maxLength={120}
                  value={newTitle}
                  onChange={(e) => setNewTitle(e.target.value)}
                  className="mt-1 w-full px-3 py-2 rounded-xl border border-[var(--line)] bg-[var(--paper)] text-xs"
                />
              </label>
              <label className="block">
                <span className="text-xs text-[var(--ink-soft)]">Casa / Cargo em Disputa</span>
                <select
                  value={newOffice}
                  onChange={(e) => {
                    const nextOff = e.target.value as ElectionOffice;
                    setNewOffice(nextOff);
                    setNewTitle(OFFICE_LABELS[nextOff] || 'Eleição Oficial');
                    if (nextOff === 'fm_scotland') setNewScope('scotland');
                    else if (nextOff === 'fm_wales') setNewScope('wales');
                    else if (nextOff === 'fm_ni') setNewScope('northern_ireland');
                    else setNewScope('uk');
                  }}
                  className="mt-1 w-full px-3 py-2 rounded-xl border border-[var(--line)] bg-[var(--paper)] text-xs"
                >
                  {SELECTABLE_OFFICES.map((opt) => (
                    <option key={opt.value} value={opt.value}>
                      {opt.label}
                    </option>
                  ))}
                </select>
              </label>
              <label className="block">
                <span className="text-xs text-[var(--ink-soft)]">Abrangência</span>
                <select
                  value={newScope}
                  onChange={(e) => setNewScope(e.target.value as 'uk' | NationId)}
                  className="mt-1 w-full px-3 py-2 rounded-xl border border-[var(--line)] bg-[var(--paper)] text-xs"
                >
                  <option value="uk">União (Todo o Reino Unido)</option>
                  {UK_NATIONS.map((n) => (
                    <option key={n.id} value={n.id}>
                      Região: {n.name}
                    </option>
                  ))}
                </select>
              </label>

              <div className="pt-1 space-y-2 border-t border-[var(--line)]">
                <div className="text-[11px] font-bold text-amber-200">
                  Calendário Eleitoral (Datas & Horários)
                </div>
                <div className="grid grid-cols-2 gap-2">
                  <input
                    type="text"
                    value={candidacyStart}
                    onChange={(e) => setCandidacyStart(e.target.value)}
                    placeholder="Início candidaturas"
                    className="px-2.5 py-1.5 rounded-lg border border-[var(--line)] bg-[var(--paper)] text-[11px]"
                  />
                  <input
                    type="text"
                    value={candidacyEnd}
                    onChange={(e) => setCandidacyEnd(e.target.value)}
                    placeholder="Fim candidaturas"
                    className="px-2.5 py-1.5 rounded-lg border border-[var(--line)] bg-[var(--paper)] text-[11px]"
                  />
                  <input
                    type="text"
                    value={campaignStart}
                    onChange={(e) => setCampaignStart(e.target.value)}
                    placeholder="Início campanha"
                    className="px-2.5 py-1.5 rounded-lg border border-[var(--line)] bg-[var(--paper)] text-[11px]"
                  />
                  <input
                    type="text"
                    value={campaignEnd}
                    onChange={(e) => setCampaignEnd(e.target.value)}
                    placeholder="Fim campanha"
                    className="px-2.5 py-1.5 rounded-lg border border-[var(--line)] bg-[var(--paper)] text-[11px]"
                  />
                  <input
                    type="text"
                    value={votingStart}
                    onChange={(e) => setVotingStart(e.target.value)}
                    placeholder="Abertura urna (dia/hora)"
                    className="px-2.5 py-1.5 rounded-lg border border-[var(--line)] bg-[var(--paper)] text-[11px]"
                  />
                  <input
                    type="text"
                    value={votingEnd}
                    onChange={(e) => setVotingEnd(e.target.value)}
                    placeholder="Fechamento urna"
                    className="px-2.5 py-1.5 rounded-lg border border-[var(--line)] bg-[var(--paper)] text-[11px]"
                  />
                </div>
              </div>

              <button
                type="submit"
                disabled={busy}
                className="w-full py-2.5 px-3 rounded-xl bg-[#012169] hover:bg-[#0B2358] text-white text-xs font-bold"
              >
                Publicar Calendário & Abrir Candidaturas
              </button>
            </form>
          )}
        </div>

        {/* Direita: Detalhes do Pleito, Edição de Calendário, Julgamento de Candidaturas & Urna */}
        <div className="lg:col-span-8 bg-[var(--card)] border border-[var(--line)] rounded-2xl p-5 space-y-4 shadow-xs">
          {!activeElection ? (
            <p className="text-sm text-[var(--ink-soft)]">
              Selecione ou aguarde a Comissão Eleitoral do Reino Unido convocar uma eleição.
            </p>
          ) : (
            <>
              <div className="flex flex-wrap items-start justify-between gap-3 pb-3 border-b border-[var(--line)]">
                <div>
                  <div className="flex items-center gap-2 text-xs text-[var(--ink-soft)]">
                    <span className="font-bold text-amber-300">
                      {OFFICE_LABELS[activeElection.office] || activeElection.office}
                    </span>
                    <span>·</span>
                    <span className="font-mono-num">{activeElection.seatsCount || 1} cadeira(s)</span>
                    <span>·</span>
                    <span>
                      {activeElection.nationScope === 'uk'
                        ? 'União'
                        : getNation(activeElection.nationScope).name}
                    </span>
                  </div>
                  <h3 className="font-display text-xl font-bold mt-0.5">{activeElection.title}</h3>
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  {canManageElections && (
                    <button
                      type="button"
                      onClick={() =>
                        editingCalendar
                          ? setEditingCalendar(false)
                          : openCalendarEditor(activeElection)
                      }
                      className="px-3 py-2 rounded-xl border border-amber-300/45 text-amber-200 hover:bg-amber-400/15 text-xs font-bold flex items-center gap-1.5"
                    >
                      <Pencil className="w-3.5 h-3.5" />
                      <span>{editingCalendar ? 'Fechar Edição' : 'Editar Calendário'}</span>
                    </button>
                  )}
                  {canManageElections && activeElection.status === 'candidacy' && (
                    <button
                      type="button"
                      disabled={busy}
                      onClick={() => handleAdvancePhase('campaign')}
                      className="px-3.5 py-2 rounded-xl bg-amber-400 hover:bg-amber-300 text-slate-950 text-xs font-bold"
                    >
                      Iniciar Campanha
                    </button>
                  )}
                  {canManageElections &&
                    (activeElection.status === 'candidacy' ||
                      activeElection.status === 'campaign') && (
                      <button
                        type="button"
                        disabled={busy}
                        onClick={() => handleAdvancePhase('voting')}
                        className="px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold"
                      >
                        Abrir Urnas para Votação
                      </button>
                    )}
                  {canManageElections && activeElection.status === 'voting' && (
                    <button
                      type="button"
                      disabled={busy}
                      onClick={() => handleAdvancePhase('finished')}
                      className="px-4 py-2 rounded-xl bg-rose-600 hover:bg-rose-700 text-white text-xs font-bold"
                    >
                      Apurar & Empossar Eleitos
                    </button>
                  )}
                  {isRoyalAdmin && activeElection.status !== 'candidacy' && (
                    <button
                      type="button"
                      disabled={busy}
                      onClick={() => handleAdvancePhase('candidacy')}
                      className="px-3.5 py-2 rounded-xl bg-amber-400 hover:bg-amber-300 text-slate-950 text-xs font-bold"
                    >
                      Reabrir Pleito Manualmente (Coroa)
                    </button>
                  )}
                </div>
              </div>

              {canManageElections && editingCalendar && (
                <form
                  onSubmit={handleSaveCalendar}
                  className="p-4 rounded-2xl bg-[var(--paper)] border border-amber-400/40 space-y-3"
                >
                  <div className="text-xs font-bold text-amber-300">
                    Editar Calendário Oficial do Pleito (será publicado no Boletim Oficial)
                  </div>
                  <input
                    type="text"
                    required
                    maxLength={120}
                    value={editTitle}
                    onChange={(e) => setEditTitle(e.target.value)}
                    placeholder="Título do pleito"
                    className="w-full px-3 py-2 rounded-xl border border-[var(--line)] bg-[var(--card)] text-xs"
                  />
                  <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
                    <input
                      type="text"
                      value={editCandStart}
                      onChange={(e) => setEditCandStart(e.target.value)}
                      placeholder="Início candidaturas"
                      className="px-2.5 py-1.5 rounded-lg border border-[var(--line)] bg-[var(--card)] text-[11px]"
                    />
                    <input
                      type="text"
                      value={editCandEnd}
                      onChange={(e) => setEditCandEnd(e.target.value)}
                      placeholder="Fim candidaturas"
                      className="px-2.5 py-1.5 rounded-lg border border-[var(--line)] bg-[var(--card)] text-[11px]"
                    />
                    <input
                      type="text"
                      value={editCampStart}
                      onChange={(e) => setEditCampStart(e.target.value)}
                      placeholder="Início campanha"
                      className="px-2.5 py-1.5 rounded-lg border border-[var(--line)] bg-[var(--card)] text-[11px]"
                    />
                    <input
                      type="text"
                      value={editCampEnd}
                      onChange={(e) => setEditCampEnd(e.target.value)}
                      placeholder="Fim campanha"
                      className="px-2.5 py-1.5 rounded-lg border border-[var(--line)] bg-[var(--card)] text-[11px]"
                    />
                    <input
                      type="text"
                      value={editVoteStart}
                      onChange={(e) => setEditVoteStart(e.target.value)}
                      placeholder="Abertura da urna"
                      className="px-2.5 py-1.5 rounded-lg border border-[var(--line)] bg-[var(--card)] text-[11px]"
                    />
                    <input
                      type="text"
                      value={editVoteEnd}
                      onChange={(e) => setEditVoteEnd(e.target.value)}
                      placeholder="Fechamento da urna"
                      className="px-2.5 py-1.5 rounded-lg border border-[var(--line)] bg-[var(--card)] text-[11px]"
                    />
                  </div>
                  <div className="flex justify-end gap-2">
                    <button
                      type="button"
                      onClick={() => setEditingCalendar(false)}
                      className="px-3 py-1.5 rounded-xl border border-[var(--line)] text-xs"
                    >
                      Cancelar
                    </button>
                    <button
                      type="submit"
                      disabled={busy}
                      className="px-4 py-1.5 rounded-xl bg-amber-400 text-slate-950 text-xs font-bold"
                    >
                      Salvar Calendário no Boletim
                    </button>
                  </div>
                </form>
              )}

              {(activeElection.candidacyStart ||
                activeElection.candidacyEnd ||
                activeElection.campaignStart ||
                activeElection.campaignEnd ||
                activeElection.votingStart ||
                activeElection.votingEnd) && (
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-2 text-[11px]">
                  <div className="p-2.5 rounded-xl bg-[var(--paper-2)] border border-[var(--line)]">
                    <div className="text-sky-300 font-bold">1. Candidaturas</div>
                    <div className="text-[var(--ink-soft)]">
                      {activeElection.candidacyStart || 'Aberto'} —{' '}
                      {activeElection.candidacyEnd || 'A definir'}
                    </div>
                  </div>
                  <div className="p-2.5 rounded-xl bg-[var(--paper-2)] border border-[var(--line)]">
                    <div className="text-amber-300 font-bold">2. Campanha</div>
                    <div className="text-[var(--ink-soft)]">
                      {activeElection.campaignStart || 'A definir'} —{' '}
                      {activeElection.campaignEnd || 'A definir'}
                    </div>
                  </div>
                  <div className="p-2.5 rounded-xl bg-[var(--paper-2)] border border-[var(--line)]">
                    <div className="text-emerald-300 font-bold">3. Dia de Votação</div>
                    <div className="text-[var(--ink-soft)]">
                      {activeElection.votingStart || 'A definir'} —{' '}
                      {activeElection.votingEnd || 'A definir'}
                    </div>
                  </div>
                </div>
              )}

              {activeElection.status === 'finished' &&
                (activeElection.winners?.length || activeElection.winnerName) && (
                  <div className="p-4 rounded-2xl bg-amber-500/15 border border-amber-400/40 text-xs space-y-2">
                    <div className="flex items-center gap-2 font-bold text-amber-200">
                      <Award className="w-4 h-4" />
                      <span>
                        Eleitos & Empossados ({activeElection.winners?.length || 1} vaga(s)):
                      </span>
                    </div>
                    <div className="flex flex-wrap gap-2">
                      {(
                        activeElection.winners || [
                          {
                            userId: 'w',
                            politicalName: activeElection.winnerName || '',
                            party: activeElection.winnerParty || 'IND',
                            votesCount: 0,
                          },
                        ]
                      ).map((w) => {
                        const unaffiliated = isUnaffiliatedParty(w.party);
                        const wParty = getParty(w.party);
                        return (
                          <span
                            key={w.userId}
                            className="px-2.5 py-1 rounded-lg text-white text-xs font-bold"
                            style={{ backgroundColor: unaffiliated ? '#475569' : wParty.color }}
                          >
                            {w.politicalName} ({unaffiliated ? 'Sem partido' : wParty.shortName}) · {w.votesCount} voto(s)
                          </span>
                        );
                      })}
                    </div>
                  </div>
                )}

              {activeElection.status === 'candidacy' && !isRoyalAdmin && !alreadyCandidate && (
                candidacyBlockReason ? (
                  <div className="p-4 rounded-2xl bg-rose-500/15 border border-rose-400/40 text-rose-100 text-xs flex items-start gap-2.5">
                    <ShieldAlert className="w-4 h-4 text-rose-300 shrink-0 mt-0.5" />
                    <div>
                      <strong>Candidatura indisponível para este pleito:</strong>{' '}
                      {candidacyBlockReason}
                    </div>
                  </div>
                ) : (
                  <div className="p-4 rounded-2xl bg-[var(--paper)] border border-[var(--line)] space-y-2.5">
                    <div className="text-xs font-bold">Lançar minha Candidatura</div>
                    <input
                      type="text"
                      maxLength={240}
                      value={manifesto}
                      onChange={(e) => setManifesto(e.target.value)}
                      placeholder="Proposta ou manifesto curto para os eleitores..."
                      className="w-full px-3 py-2 rounded-xl border border-[var(--line)] bg-[var(--card)] text-xs"
                    />
                    <button
                      type="button"
                      disabled={busy}
                      onClick={handleRegisterCandidate}
                      className="px-4 py-2 rounded-xl bg-[#012169] text-white text-xs font-bold"
                    >
                      Registrar Candidatura ({me.constituency || getNation(me.nation).capital})
                    </button>
                  </div>
                )
              )}

              {isRoyalAdmin && activeElection.status === 'candidacy' && (
                <div className="p-3 rounded-xl bg-amber-500/15 border border-amber-400/40 text-amber-100 text-xs">
                  A Família Real não concorre a cargos eletivos — outros jogadores devem se candidatar antes de abrir as urnas.
                </div>
              )}

              <div className="space-y-3">
                <div className="flex items-center justify-between text-xs text-[var(--ink-soft)]">
                  <span className="flex items-center gap-1.5">
                    <Users className="w-4 h-4" />
                    <span>Candidaturas Registradas ({candidates.length})</span>
                  </span>
                  <span className="font-mono-num font-bold">Total de votos: {totalVotes}</span>
                </div>

                {candidates.length === 0 ? (
                  <p className="text-xs text-[var(--ink-soft)] py-4">
                    Nenhum candidato inscrito ainda.
                  </p>
                ) : (
                  <div className="space-y-2.5">
                    {candidates.map((cand) => {
                      const cit = citizensById.get(cand.userId);
                      const unaffiliated = isUnaffiliatedParty(cand.party);
                      const partyObj = getParty(cand.party);
                      const barColor = unaffiliated ? '#64748B' : partyObj.color;
                      const pct =
                        totalVotes > 0 ? Math.round((cand.votesCount / totalVotes) * 100) : 0;
                      const st = cand.status || 'pending';
                      const statusMeta = CANDIDATE_STATUS_META[st];
                      const blockedFromVote = st === 'rejected' || st === 'revoked';
                      const reasonKey = `${activeElection.id}_${cand.userId}`;
                      return (
                        <div
                          key={cand.userId}
                          className="p-4 rounded-2xl border border-[var(--line)] bg-[var(--paper)] space-y-2.5"
                        >
                          <div className="flex items-start justify-between gap-3">
                            <div className="flex items-start gap-3 min-w-0">
                              <CitizenAvatar
                                avatarUrl={cit?.avatarUrl}
                                avatar={cit?.avatar}
                                name={cand.politicalName}
                                partyColor={barColor}
                                sizeClass="w-11 h-11"
                                textClass="text-lg"
                                roundedClass="rounded-xl"
                              />
                              <div className="min-w-0">
                                <div className="flex flex-wrap items-center gap-2">
                                  {!unaffiliated ? (
                                    <span
                                      className="px-2 py-0.5 rounded text-[10px] font-bold text-white"
                                      style={{ backgroundColor: partyObj.color }}
                                    >
                                      {partyObj.code}
                                    </span>
                                  ) : (
                                    <span className="text-[11px] font-medium text-[var(--ink-soft)]">
                                      Sem partido
                                    </span>
                                  )}
                                  <span className="font-bold text-sm">{cand.politicalName}</span>
                                  <span
                                    className={`px-2 py-0.5 rounded text-[10px] font-bold ${statusMeta.className}`}
                                  >
                                    {statusMeta.label}
                                  </span>
                                </div>
                                <div className="text-[11px] text-[var(--ink-soft)] mt-0.5">
                                  {getNation(cand.nation).name} · {cand.constituency}
                                </div>
                              {cand.manifesto && <p className="text-xs mt-1">{cand.manifesto}</p>}
                              {cand.judgmentReason && (
                                <div className="mt-1.5 p-2 rounded-lg bg-[var(--card)] border border-[var(--line)] text-[11px] text-[var(--ink-soft)]">
                                  <strong className="text-amber-300">
                                    Decisão da Comissão ({cand.judgedBy || 'Comissão Eleitoral'}):
                                  </strong>{' '}
                                  {cand.judgmentReason}
                                </div>
                              )}
                              </div>
                            </div>
                            <div className="text-right shrink-0">
                              <div className="font-mono-num text-sm font-bold">
                                {cand.votesCount} votos
                              </div>
                              <div className="font-mono-num text-[11px] text-[var(--ink-soft)]">
                                {pct}%
                              </div>
                            </div>
                          </div>

                            <div className="w-full h-2 rounded-full bg-[var(--line)] overflow-hidden">
                              <div
                                className="h-full transition-all duration-300"
                                style={{ width: `${pct}%`, backgroundColor: barColor }}
                              />
                            </div>

                          {canManageElections && (
                            <div className="p-3 rounded-xl bg-[var(--card)] border border-[var(--line)] space-y-2">
                              <div className="flex items-center gap-1.5 text-[11px] font-bold text-amber-300">
                                <Gavel className="w-3.5 h-3.5" />
                                <span>Julgar Candidatura (Comissão Eleitoral)</span>
                              </div>
                              <input
                                type="text"
                                value={judgeReasons[reasonKey] || ''}
                                onChange={(e) =>
                                  setJudgeReasons((p) => ({
                                    ...p,
                                    [reasonKey]: e.target.value,
                                  }))
                                }
                                placeholder="Justificativa oficial (obrigatória para indeferir ou cassar)..."
                                className="w-full px-3 py-1.5 rounded-lg border border-[var(--line)] bg-[var(--paper)] text-xs"
                              />
                              <div className="flex flex-wrap gap-2">
                                <button
                                  type="button"
                                  disabled={busy}
                                  onClick={() => handleJudgeCandidate(cand.userId, 'approved')}
                                  className="px-3 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white text-[11px] font-bold flex items-center gap-1"
                                >
                                  <CheckCircle2 className="w-3.5 h-3.5" />
                                  <span>Deferir</span>
                                </button>
                                <button
                                  type="button"
                                  disabled={busy}
                                  onClick={() => handleJudgeCandidate(cand.userId, 'rejected')}
                                  className="px-3 py-1.5 rounded-lg bg-rose-600 hover:bg-rose-500 text-white text-[11px] font-bold flex items-center gap-1"
                                >
                                  <XCircle className="w-3.5 h-3.5" />
                                  <span>Indeferir</span>
                                </button>
                                <button
                                  type="button"
                                  disabled={busy}
                                  onClick={() => handleJudgeCandidate(cand.userId, 'revoked')}
                                  className="px-3 py-1.5 rounded-lg bg-amber-600 hover:bg-amber-500 text-white text-[11px] font-bold flex items-center gap-1"
                                >
                                  <Ban className="w-3.5 h-3.5" />
                                  <span>Cassar</span>
                                </button>
                              </div>
                            </div>
                          )}

                          {activeElection.status === 'voting' &&
                            !activeElection.hasVoted &&
                            !isImprisoned &&
                            !blockedFromVote && (
                              <div className="pt-1 flex justify-end">
                                <button
                                  type="button"
                                  disabled={busy}
                                  onClick={() => setConfirmCandidate(cand)}
                                  className="px-4 py-1.5 rounded-xl bg-[#012169] hover:bg-[#0B2358] text-white text-xs font-bold"
                                >
                                  Votar neste Candidato
                                </button>
                              </div>
                            )}
                          {activeElection.status === 'voting' && blockedFromVote && (
                            <div className="text-[11px] text-rose-300 font-semibold">
                              Votação bloqueada: candidatura {statusMeta.label.toLowerCase()} pela Comissão Eleitoral.
                            </div>
                          )}
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>
            </>
          )}
        </div>
      </div>

      {/* Aba dedicada: Apuração & Mapa (fora da lista geral) */}
      <div className="flex justify-end">
        <button
          type="button"
          onClick={() => setElecTab('tally_map')}
          className="px-3.5 py-2 rounded-xl bg-[#0D1D3A] hover:bg-[#17305F] border border-[#D4AF37]/40 text-xs font-bold text-[#F5D77A] flex items-center gap-1.5"
        >
          <FileText className="w-3.5 h-3.5" />
          <span>Ver Apuração ao Vivo &amp; Mapa Eleitoral</span>
        </button>
      </div>

      {/* Mural Público: Comissão Eleitoral — Decisões e Boletim Oficial */}
      <div className="bg-[var(--card)] border border-[var(--line)] rounded-2xl p-5 space-y-4 shadow-xs">
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[var(--line)] pb-3">
          <div className="flex items-center gap-2">
            <FileText className="w-5 h-5 text-amber-300" />
            <div>
              <h3 className="font-display text-lg font-bold">
                Comissão Eleitoral — Decisões e Boletim Oficial
              </h3>
              <p className="text-xs text-[var(--ink-soft)]">
                Mural público com calendários eleitorais, decisões de deferimento/indeferimento/cassação de candidaturas e resultados oficiais.
              </p>
            </div>
          </div>
          <span className="px-2.5 py-1 rounded-full bg-amber-500/15 border border-amber-400/35 text-[11px] font-bold text-amber-200 font-mono-num">
            {commissionBulletin.length} registro(s)
          </span>
        </div>

        {canManageElections && (
          <form
            onSubmit={handlePublishBulletin}
            className="p-4 rounded-xl bg-[var(--paper)] border border-[var(--line)] space-y-2.5"
          >
            <div className="text-xs font-bold text-amber-200">
              Publicar Despacho ou Comunicado no Boletim Oficial
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
              <input
                type="text"
                required
                maxLength={140}
                value={bulletinTitle}
                onChange={(e) => setBulletinTitle(e.target.value)}
                placeholder="Título da resolução / comunicado..."
                className="px-3 py-2 rounded-xl border border-[var(--line)] bg-[var(--card)] text-xs"
              />
              <input
                type="text"
                required
                maxLength={600}
                value={bulletinBody}
                onChange={(e) => setBulletinBody(e.target.value)}
                placeholder="Texto oficial da decisão ou aviso..."
                className="sm:col-span-2 px-3 py-2 rounded-xl border border-[var(--line)] bg-[var(--card)] text-xs"
              />
            </div>
            <div className="flex justify-end">
              <button
                type="submit"
                disabled={busy}
                className="px-4 py-2 rounded-xl bg-amber-400 hover:bg-amber-300 text-slate-950 text-xs font-bold"
              >
                Publicar no Boletim Oficial
              </button>
            </div>
          </form>
        )}

        {commissionBulletin.length === 0 ? (
          <p className="text-xs text-[var(--ink-soft)]">
            Nenhuma decisão ou calendário publicado no boletim ainda.
          </p>
        ) : (
          <div className="space-y-2.5 max-h-96 overflow-y-auto pr-1">
            {commissionBulletin.map((entry) => (
              <article
                key={entry.id}
                className="p-3.5 rounded-xl bg-[var(--paper)] border border-[var(--line)] space-y-1"
              >
                <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] text-[var(--ink-soft)]">
                  <span className="font-bold text-amber-300">
                    Comissão Eleitoral · {entry.authorName}
                  </span>
                  <span className="font-mono-num">
                    {entry.createdAt ? new Date(entry.createdAt).toLocaleString('pt-BR') : 'Recente'}
                  </span>
                </div>
                <div className="text-sm font-bold">{entry.title}</div>
                <p className="text-xs text-[var(--ink-soft)] leading-relaxed">{entry.body}</p>
              </article>
            ))}
          </div>
        )}
      </div>

      {/* Modal de Confirmação da Urna */}
      {confirmCandidate && activeElection && (
        <div
          className="fixed inset-0 z-50 bg-black/75 backdrop-blur-xs flex items-center justify-center p-4"
          onClick={() => setConfirmCandidate(null)}
        >
          <div
            className="max-w-sm w-full rounded-3xl bg-[#0B1E45] border border-amber-300/40 p-6 space-y-4 text-white text-center shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <Vote className="w-10 h-10 mx-auto text-amber-300" />
            <h3 className="font-display text-xl font-bold">Urna Oficial do Reino Unido</h3>
            <p className="text-xs text-blue-100">
              Confirmar seu voto secreto em{' '}
              <strong className="text-amber-300">
                {confirmCandidate.politicalName} ({getPartyCodeOrLabel(confirmCandidate.party)})
              </strong>{' '}
              para <strong>{activeElection.title}</strong>?
            </p>
            <div className="flex gap-2">
              <button
                type="button"
                onClick={() => setConfirmCandidate(null)}
                className="flex-1 py-2.5 rounded-xl bg-white/15 text-xs font-semibold"
              >
                Corrigir
              </button>
              <button
                type="button"
                disabled={busy}
                onClick={() => handleVote(confirmCandidate.userId)}
                className="flex-1 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-xs font-bold"
              >
                CONFIRMAR VOTO
              </button>
            </div>
          </div>
        </div>
      )}
        </>
      )}

      {/* SUB-ABA: NOVO PLEITO & CALENDÁRIO (Comissão Eleitoral / Coroa) */}
      {elecTab === 'calendar' && canManageElections && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
          <form
            onSubmit={handleOpenElection}
            className="lg:col-span-7 bg-[#071124] border border-[#D4AF37]/35 rounded-2xl p-5 space-y-4 shadow-md"
          >
            <div className="flex items-center gap-2 border-b border-white/10 pb-3">
              <CalendarClock className="w-5 h-5 text-[#F5D77A]" />
              <div>
                <h3 className="font-display text-lg font-bold text-white">Convocar Novo Pleito &amp; Calendário</h3>
                <p className="text-[11px] text-slate-400">Defina cargo, abrangência e cronograma oficial das fases eleitorais.</p>
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
              <label className="sm:col-span-2 space-y-1">
                <span className="text-slate-300 font-semibold">Título do Pleito</span>
                <input
                  type="text"
                  required
                  value={newTitle}
                  onChange={(e) => setNewTitle(e.target.value)}
                  className="w-full px-3 py-2 rounded-xl border border-white/15 bg-[#0D1D3A] text-white"
                />
              </label>
              <label className="space-y-1">
                <span className="text-slate-300 font-semibold">Cargo / Casa</span>
                <select
                  value={newOffice}
                  onChange={(e) => setNewOffice(e.target.value as ElectionOffice)}
                  className="w-full px-3 py-2 rounded-xl border border-white/15 bg-[#0D1D3A] text-white"
                >
                  {SELECTABLE_OFFICES.map((o) => (
                    <option key={o.value} value={o.value}>
                      {o.label}
                    </option>
                  ))}
                </select>
              </label>
              <label className="space-y-1">
                <span className="text-slate-300 font-semibold">Abrangência</span>
                <select
                  value={newScope}
                  onChange={(e) => setNewScope(e.target.value as 'uk' | NationId)}
                  className="w-full px-3 py-2 rounded-xl border border-white/15 bg-[#0D1D3A] text-white"
                >
                  <option value="uk">Reino Unido (União / Westminster)</option>
                  {UK_NATIONS.map((n) => (
                    <option key={n.id} value={n.id}>
                      {n.name}
                    </option>
                  ))}
                </select>
              </label>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 text-xs">
              <input type="text" value={candidacyStart} onChange={(e) => setCandidacyStart(e.target.value)} placeholder="Início candidaturas (dia/hora)" className="px-3 py-2 rounded-xl border border-white/15 bg-[#0D1D3A] text-white" />
              <input type="text" value={candidacyEnd} onChange={(e) => setCandidacyEnd(e.target.value)} placeholder="Fim candidaturas" className="px-3 py-2 rounded-xl border border-white/15 bg-[#0D1D3A] text-white" />
              <input type="text" value={campaignStart} onChange={(e) => setCampaignStart(e.target.value)} placeholder="Início campanha (dia/hora)" className="px-3 py-2 rounded-xl border border-white/15 bg-[#0D1D3A] text-white" />
              <input type="text" value={campaignEnd} onChange={(e) => setCampaignEnd(e.target.value)} placeholder="Fim campanha" className="px-3 py-2 rounded-xl border border-white/15 bg-[#0D1D3A] text-white" />
              <input type="text" value={votingStart} onChange={(e) => setVotingStart(e.target.value)} placeholder="Abertura urna (dia/hora)" className="px-3 py-2 rounded-xl border border-white/15 bg-[#0D1D3A] text-white" />
              <input type="text" value={votingEnd} onChange={(e) => setVotingEnd(e.target.value)} placeholder="Fechamento urna" className="px-3 py-2 rounded-xl border border-white/15 bg-[#0D1D3A] text-white" />
            </div>

            <button
              type="submit"
              disabled={busy}
              className="w-full py-2.5 px-4 rounded-xl bg-[#D4AF37] hover:bg-[#E8C966] text-[#071124] text-xs font-bold transition-colors"
            >
              Publicar Calendário &amp; Abrir Candidaturas
            </button>
          </form>

          <div className="lg:col-span-5 bg-[#071124] border border-white/10 rounded-2xl p-5 space-y-3 h-fit">
            <h4 className="font-display text-base font-bold text-[#F5D77A]">Atalhos da Coroa &amp; Comissão</h4>
            <p className="text-xs text-slate-300 leading-relaxed">
              Use o formulário ao lado para abrir pleitos nacionais ou regionais com datas definidas. Todos os eleitores habilitados receberão visualização imediata na aba <strong>Eleições Gerais</strong>.
            </p>
            {isRoyalAdmin && (
              <button
                type="button"
                disabled={busy}
                onClick={handleRoyalQuickOpenElection}
                className="w-full py-2.5 px-3 rounded-xl bg-white/10 hover:bg-white/15 border border-[#D4AF37]/40 text-[#F5D77A] text-xs font-bold"
              >
                Abertura Rápida de Pleito Geral (Coroa)
              </button>
            )}
          </div>
        </div>
      )}

      {/* SUB-ABA: APURAÇÃO & MAPA */}
      {elecTab === 'tally_map' && (
        <div className="space-y-5">
          {elections.length > 0 && (
            <div className="bg-[#071124] border border-[#D4AF37]/30 rounded-2xl p-3.5 flex flex-wrap items-center gap-2">
              <span className="text-xs font-bold text-[#F5D77A] mr-1">Pleito em exibição:</span>
              <select
                value={activeElection?.id || ''}
                onChange={(e) => setSelectedElectionId(e.target.value)}
                className="px-3 py-1.5 rounded-xl bg-[#0D1D3A] border border-white/15 text-xs text-white font-semibold"
              >
                {elections.map((el) => (
                  <option key={el.id} value={el.id}>
                    {el.title} ({el.nationScope === 'uk' ? 'Nacional' : getNation(el.nationScope).name})
                  </option>
                ))}
              </select>
            </div>
          )}

          {activeElection && (
            <ElectionTallyPanel
              election={activeElection}
              citizens={citizens}
              onJumpToMap={() =>
                mapSectionRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' })
              }
            />
          )}

          <div id="election-map-section" ref={mapSectionRef}>
            <UkMap
              world={world}
              citizens={citizens}
              election={activeElection}
              initialNation={
                activeElection && activeElection.nationScope !== 'uk'
                  ? activeElection.nationScope
                  : me.nation
              }
            />
          </div>
        </div>
      )}
    </div>
  );
}
