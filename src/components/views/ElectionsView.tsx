import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Award,
  BarChart3,
  CalendarDays,
  Clock,
  FileText,
  Handshake,
  Lock,
  RotateCcw,
  Scale,
  ShieldAlert,
  UserMinus,
  Users,
  Vote,
} from 'lucide-react';
import {
  UK_PARTIES,
  getNation,
  getParty,
  hasUnifiedIdentityDoc,
  hasValidNobilityTitle,
  isMonarchCitizen,
  isUnaffiliatedParty,
} from '../../data/ukData';
import type {
  ChristmasClaim,
  Citizen,
  Election,
  ElectionCandidate,
  ElectionContestedHouseId,
  GameSnapshot,
  GazetteEntry,
  InternalElection,
  NotaryDocument,
  WorldState,
} from '../../types/game';
import {
  dedupeElectionCandidates,
  formatElectionHousesAndSeatsPt,
  getCalendarScopeBadgeLabel,
  getCandidateVotesForHouse,
  getContestedHouseLabel,
  getElectionContestedHouseIds,
  getElectionHouseTags,
  getElectionStageGate,
  getHouseIdFromOffice,
  getHouseSeatCapacity,
  getHouseTallyReleaseState,
  getBrasiliaClockFormatted,
  getOverdueElectionAlert,
  isExcludedFromCalendar,
  isRegionalHouseId,
  pickUnifiedCalendarElection,
  sanitizeElectionTitlePt,
  toDatetimeLocalInputValue,
  type ElectionTimelineStage,
} from '../../utils/electionCalendar';
import { isCitizenCurrentlyImprisoned } from '../../utils/moderation';
import { isFirebaseConnected } from '../../services/firebaseCdn';
import { subscribeToLiveElections } from '../../services/firestoreSync';
import {
  advanceElectionPhase,
  proposeCoalition,
  registerAsCandidate,
  respondCoalition,
  setElectionOneVotePerCandidate,
  updateElectionHouseTallyRelease,
  withdrawCandidacy,
} from '../../services/worldService';
import { BritishBallotPaper } from '../BritishBallotPaper';
import { ElectionTallyPanel } from '../ElectionTallyPanel';
import { InternalElectionsHub } from '../InternalElectionPanel';
import { UkMap } from '../UkMap';
import { CitizenAvatar, UnionJackSvg } from '../UkSymbols';

interface ElectionsViewProps {
  world: WorldState;
  me: Citizen;
  citizens?: Citizen[];
  elections: Election[];
  internalElections?: InternalElection[];
  gazette?: GazetteEntry[];
  notaryDocs?: NotaryDocument[];
  claims: ChristmasClaim[];
  initialSub?: string;
  isRoyalAdmin: boolean;
  sessionToken: string | null;
  onSnapshot: (snap: GameSnapshot) => void;
  onNavigate?: (tab: 'home' | 'comms' | 'powers' | 'elections' | 'gazette' | 'more', sub?: string) => void;
  onClaimGift: (giftKey: string, label: string, rewardGBP: number) => Promise<void>;
  onNotify: (msg: string) => void;
}

const CANDIDATE_STATUS_META: Record<
  NonNullable<ElectionCandidate['status']>,
  { label: string; className: string }
> = {
  pending: {
    label: 'Inscrito / Aguardando julgamento',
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

function getStageBadgeText(st: ElectionTimelineStage): string {
  if (st.key === 'candidacy' && st.status === 'EM ANDAMENTO') {
    return 'ABERTO / EM ANDAMENTO';
  }
  return st.status;
}

export function ElectionsView({
  world,
  me,
  citizens = [],
  elections,
  internalElections = [],
  gazette = [],
  notaryDocs = [],
  initialSub,
  isRoyalAdmin,
  sessionToken,
  onSnapshot,
  onNavigate,
  onNotify,
}: ElectionsViewProps) {
  const mapSectionRef = useRef<HTMLDivElement | null>(null);
  const [elecTab, setElecTab] = useState<'urna' | 'apuracao' | 'calendario' | 'internal'>(() =>
    initialSub?.startsWith('internal')
      ? 'internal'
      : initialSub === 'map' || initialSub === 'apuracao'
      ? 'apuracao'
      : initialSub === 'schedule' || initialSub === 'calendar' || initialSub === 'calendario'
      ? 'calendario'
      : 'urna'
  );
  const initialInternalId = initialSub?.startsWith('internal:')
    ? initialSub.slice('internal:'.length)
    : undefined;

  const [liveElections, setLiveElections] = useState<Election[] | null>(null);

  useEffect(() => {
    if (!isFirebaseConnected()) {
      setLiveElections(null);
      return;
    }
    const unsub = subscribeToLiveElections(
      () => me.userId,
      (freshList) => {
        setLiveElections(freshList);
      }
    );
    return () => unsub();
  }, [me.userId]);

  const effectiveElections = useMemo(() => {
    if (!liveElections) return elections;
    const propById = new Map(elections.map((e) => [e.id, e]));
    return liveElections.map((liveEl) => {
      const propEl = propById.get(liveEl.id);
      if (!propEl) return liveEl;
      if ((propEl.updatedAt || 0) > (liveEl.updatedAt || 0)) {
        return { ...liveEl, ...propEl, candidates: liveEl.candidates };
      }
      return liveEl;
    });
  }, [liveElections, elections]);

  const pickPreferredElection = (list: Election[]): string => {
    const voting = list.find((e) => e.status === 'voting');
    if (voting) return voting.id;
    const campaign = list.find((e) => e.status === 'campaign');
    if (campaign) return campaign.id;
    const candidacy = list.find((e) => e.status === 'candidacy');
    if (candidacy) return candidacy.id;
    return list[0]?.id || '';
  };

  const [selectedElectionId, setSelectedElectionId] = useState<string>(() =>
    pickPreferredElection(elections)
  );
  const [showBallotPreview, setShowBallotPreview] = useState(false);
  const [tallyDrafts, setTallyDrafts] = useState<Record<string, string>>({});
  const [manifesto, setManifesto] = useState('');
  const [coalitionTarget, setCoalitionTarget] = useState('LD');
  const [busy, setBusy] = useState(false);
  const [confirmWithdrawKey, setConfirmWithdrawKey] = useState<string | null>(null);
  const [activeHouseId, setActiveHouseId] = useState<ElectionContestedHouseId>('commons');

  useEffect(() => {
    if (effectiveElections.length === 0) return;
    const exists = selectedElectionId && effectiveElections.some((e) => e.id === selectedElectionId);
    if (!exists) {
      setSelectedElectionId(pickPreferredElection(effectiveElections));
    }
  }, [effectiveElections, selectedElectionId]);

  useEffect(() => {
    setShowBallotPreview(false);
  }, [selectedElectionId]);

  // Relógio oficial de Brasília (America/Sao_Paulo) atualizado a cada 1s para transições exatas de status e trava
  const [brasiliaNow, setBrasiliaNow] = useState<Date>(() => new Date());
  useEffect(() => {
    const id = window.setInterval(() => setBrasiliaNow(new Date()), 1000);
    return () => window.clearInterval(id);
  }, []);

  const isMonarchOrCrown = isMonarchCitizen(me) || Boolean(me.isRoyalty);
  const isElectoralCommissioner =
    !isRoyalAdmin &&
    ((world.electoralCommission || []).some((s) => s.userId === me.userId) ||
      world.electoralCommissionPresidentId === me.userId ||
      world.electoralCommissionVicePresidentId === me.userId);
  const canManageElections = Boolean(isRoyalAdmin || isElectoralCommissioner);
  const hasCivilRegistry = hasUnifiedIdentityDoc(me, notaryDocs);
  const hasNobilityTitle = hasValidNobilityTitle(me.royalTitle);
  const isImprisoned = isCitizenCurrentlyImprisoned(me);

  const activeElectoralIneligibility = useMemo(() => {
    const now = Date.now();
    return (world.electoralComplaints || []).find(
      (c) =>
        c.targetUserId === me.userId &&
        c.status === 'ineligible' &&
        (!c.ineligibleUntilAt || c.ineligibleUntilAt > now)
    );
  }, [world.electoralComplaints, me.userId]);

  const citizensById = useMemo(
    () => new Map(citizens.map((c) => [c.userId, c])),
    [citizens]
  );

  useEffect(() => {
    if (initialSub?.startsWith('internal')) {
      setElecTab('internal');
    } else if (initialSub === 'map' || initialSub === 'apuracao') {
      setElecTab('apuracao');
      const timer = window.setTimeout(() => {
        mapSectionRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
      }, 120);
      return () => window.clearTimeout(timer);
    } else if (
      initialSub === 'schedule' ||
      initialSub === 'calendar' ||
      initialSub === 'calendario'
    ) {
      setElecTab('calendario');
    }
  }, [initialSub]);

  const activeElection =
    effectiveElections.find((e) => e.id === selectedElectionId) || effectiveElections[0] || null;

  const contestedHouses = useMemo<ElectionContestedHouseId[]>(
    () => (activeElection ? getElectionContestedHouseIds(activeElection) : []),
    [activeElection]
  );

  useEffect(() => {
    if (!contestedHouses.length) return;
    setActiveHouseId((prev) => (contestedHouses.includes(prev) ? prev : contestedHouses[0]));
  }, [activeElection?.id, contestedHouses]);

  const effectiveHouseId: ElectionContestedHouseId = contestedHouses.includes(activeHouseId)
    ? activeHouseId
    : contestedHouses[0] || 'commons';

  const calendarEligibleElections = useMemo(
    () => effectiveElections.filter((e) => !isExcludedFromCalendar(e)),
    [effectiveElections]
  );

  const calendarElection = useMemo(() => {
    if (activeElection && !isExcludedFromCalendar(activeElection)) {
      return activeElection;
    }
    return pickUnifiedCalendarElection(effectiveElections);
  }, [activeElection, effectiveElections]);

  const activeStageGate = useMemo(
    () => getElectionStageGate(activeElection, brasiliaNow),
    [activeElection, brasiliaNow]
  );

  const activeHouseTallyRelease = useMemo(
    () => getHouseTallyReleaseState(activeElection, effectiveHouseId, brasiliaNow),
    [activeElection, effectiveHouseId, brasiliaNow]
  );
  const showFinishedHouseResults =
    activeElection?.status === 'finished' && activeHouseTallyRelease.released;

  const fallbackHouseId = getHouseIdFromOffice(activeElection?.office);
  const houseCandidates = useMemo(() => {
    if (!activeElection) return [];
    return dedupeElectionCandidates(
      activeElection.candidates || [],
      fallbackHouseId,
      activeElection.id
    )
      .filter((c) => (c.houseId || fallbackHouseId) === effectiveHouseId)
      .sort(
        (a, b) =>
          getCandidateVotesForHouse(activeElection, effectiveHouseId, b) -
          getCandidateVotesForHouse(activeElection, effectiveHouseId, a)
      );
  }, [activeElection, effectiveHouseId, fallbackHouseId]);

  const approvedHouseCandidates = useMemo(
    () =>
      houseCandidates.filter(
        (c) => c.status === 'approved' && !isUnaffiliatedParty(c.party)
      ),
    [houseCandidates]
  );
  const candidatesForDisplay =
    activeElection?.status === 'voting' ? approvedHouseCandidates : houseCandidates;

  const commissionBulletin = gazette.filter((g) => g.type === 'electoral_commission');

  const hp =
    world.hungParliament && !world.hungParliament.resolved ? world.hungParliament : null;
  const leadingPartyRecord = hp ? world.parties?.[hp.leadingParty] : undefined;
  const canProposeCoalition =
    Boolean(hp) &&
    !isRoyalAdmin &&
    (me.party === hp?.leadingParty || leadingPartyRecord?.presidentId === me.userId);

  async function handleRegisterCandidate() {
    if (!activeElection) return;
    setBusy(true);
    try {
      const next = await registerAsCandidate(
        activeElection.id,
        manifesto,
        sessionToken,
        effectiveHouseId
      );
      onSnapshot(next);
      setManifesto('');
      onNotify(
        `Candidatura para ${getContestedHouseLabel(effectiveHouseId)} registrada e encaminhada para análise da Comissão Eleitoral!`
      );
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Erro ao registrar candidatura.');
    } finally {
      setBusy(false);
    }
  }

  async function handleWithdrawCandidate(electionId: string, houseId: ElectionContestedHouseId) {
    setBusy(true);
    try {
      const next = await withdrawCandidacy(electionId, sessionToken, houseId);
      onSnapshot(next);
      setConfirmWithdrawKey(null);
      onNotify(`Sua candidatura para ${getContestedHouseLabel(houseId)} foi retirada.`);
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Erro ao retirar candidatura.');
    } finally {
      setBusy(false);
    }
  }

  async function handleOpenPollsNow(electionId: string) {
    setBusy(true);
    try {
      const next = await advanceElectionPhase(electionId, 'voting', sessionToken);
      onSnapshot(next);
      onNotify('Urnas abertas oficialmente! A Cédula Oficial Britânica já está liberada para votação.');
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Erro ao abrir as urnas.');
    } finally {
      setBusy(false);
    }
  }

  async function handleClosePollsAndTally(electionId: string, isRecount = false) {
    setBusy(true);
    try {
      const next = await advanceElectionPhase(electionId, 'finished', sessionToken);
      onSnapshot(next);
      setElecTab('apuracao');
      onNotify(
        isRecount
          ? 'Recontagem concluída! Votos deduplicados por Casa, piso de 1 voto aplicado e maioria nos Comuns atualizada.'
          : 'Urnas encerradas! Candidatos deferidos com 0 votos receberam 1 voto mínimo. Libere a apuração casa por casa abaixo.'
      );
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Erro ao encerrar e apurar as eleições.');
    } finally {
      setBusy(false);
    }
  }

  async function handleForceOneVotePerCandidate(electionId: string) {
    setBusy(true);
    try {
      const next = await setElectionOneVotePerCandidate(electionId, sessionToken);
      onSnapshot(next);
      setElecTab('apuracao');
      onNotify(
        'Votos ajustados! Todos os candidatos deferidos de todas as Casas estão com exatamente 1 voto cada, e a maioria nos Comuns foi atualizada.'
      );
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Erro ao ajustar votos para 1 por candidato.');
    } finally {
      setBusy(false);
    }
  }

  async function handleSaveTallyRelease(
    electionId: string,
    houseId: ElectionContestedHouseId,
    opts: { released?: boolean; releaseAt?: string }
  ) {
    setBusy(true);
    try {
      const next = await updateElectionHouseTallyRelease(
        electionId,
        houseId,
        opts,
        sessionToken
      );
      onSnapshot(next);
      if (opts.released === true) {
        onNotify(`Apuração liberada oficialmente para ${getContestedHouseLabel(houseId)}!`);
      } else if (opts.released === false) {
        onNotify(`Apuração de ${getContestedHouseLabel(houseId)} ocultada do público.`);
      } else {
        onNotify(`Horário de apuração salvo para ${getContestedHouseLabel(houseId)} (Brasília)!`);
      }
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Erro ao atualizar apuração da Casa.');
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
          ? 'Coalizão aprovada! Indicação encaminhada à Coroa para envio do Convite Real da Chefia de Governo.'
          : 'Proposta de coalizão recusada.'
      );
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Erro ao responder coalizão.');
    } finally {
      setBusy(false);
    }
  }

  const totalVotes = useMemo(() => {
    const list =
      activeElection?.status === 'voting' || activeElection?.status === 'finished'
        ? approvedHouseCandidates
        : houseCandidates;
    return list.reduce(
      (acc, c) => acc + getCandidateVotesForHouse(activeElection, effectiveHouseId, c),
      0
    );
  }, [activeElection, effectiveHouseId, approvedHouseCandidates, houseCandidates]);

  const alreadyCandidate = houseCandidates.some((c) => c.userId === me.userId);

  let candidacyBlockReason: string | null = null;
  if (activeElection) {
    if (isMonarchOrCrown) {
      candidacyBlockReason =
        'A Coroa mantém neutralidade política e é proibida de concorrer a cargos eletivos, mesmo possuindo documento oficial.';
    } else if (isImprisoned) {
      candidacyBlockReason =
        'Você cumpre pena no Sistema Penitenciário e está suspenso(a) de concorrer a eleições.';
    } else if (activeElectoralIneligibility) {
      const untilLabel = activeElectoralIneligibility.ineligibleUntilAt
        ? new Date(activeElectoralIneligibility.ineligibleUntilAt).toLocaleDateString('pt-BR')
        : 'prazo indeterminado';
      candidacyBlockReason = `Você possui sanção ativa de inelegibilidade aplicada pela Comissão Eleitoral (válida até ${untilLabel}).`;
    } else if (!hasCivilRegistry) {
      candidacyBlockReason =
        'Você precisa emitir o Documento Oficial de Identidade e Registro Eleitoral no Cartório Real para registrar candidatura.';
    } else if (isUnaffiliatedParty(me.party)) {
      candidacyBlockReason =
        'É obrigatório estar filiado a um Partido Político registrado para se candidatar. Candidaturas independentes não são permitidas.';
    } else if (effectiveHouseId === 'lords' && !hasNobilityTitle) {
      candidacyBlockReason =
        'Apenas cidadãos com título de nobreza ou pariato válido no perfil podem concorrer à Casa dos Lordes.';
    } else if (isRegionalHouseId(effectiveHouseId) && me.nation !== effectiveHouseId) {
      candidacyBlockReason = `Esta disputa é exclusiva para residentes com Registro Eleitoral vinculado a ${getNation(effectiveHouseId).name}. Seu domicílio atual é ${getNation(me.nation).name}.`;
    }
  }

  const ballotGlobalBlockReason =
    activeElection?.status === 'voting'
      ? isMonarchOrCrown
        ? 'A Coroa mantém neutralidade política e não participa de votações.'
        : isImprisoned
        ? 'Cidadãos cumprindo pena no Sistema Penitenciário estão temporariamente impedidos de votar.'
        : !hasCivilRegistry
        ? 'Você precisa emitir o Documento Oficial de Identidade e Registro Eleitoral no Cartório Real para votar nas eleições.'
        : null
      : null;

  return (
    <div className="space-y-5">
      {/* Cabeçalho Público do Portal do Eleitor */}
      <div className="rounded-3xl bg-[#121F46] border border-[#d4af37]/35 text-white p-5 sm:p-6 shadow-md flex flex-wrap items-center justify-between gap-4">
        <div className="flex items-center gap-3.5">
          <div className="w-11 h-11 rounded-2xl bg-[#d4af37]/15 border border-[#d4af37]/40 flex items-center justify-center shrink-0">
            <Vote className="w-5 h-5 text-[#f5d77a]" />
          </div>
          <div>
            <div className="flex items-center gap-2">
              <UnionJackSvg className="w-4 h-2.5" />
              <span className="text-[11px] font-bold uppercase tracking-wider text-[#d4af37]">
                Portal Público do Eleitor · Reino Unido
              </span>
            </div>
            <h2 className="font-display text-xl sm:text-2xl font-bold leading-tight mt-0.5 text-white">
              Urna, Apuração &amp; Calendário Eleitoral
            </h2>
            <p className="text-xs text-slate-300 mt-0.5">
              Acompanhe os pleitos parlamentares da União e Assembleias Regionais, vote na Cédula Oficial e confira resultados.
            </p>
          </div>
        </div>
        <div className="px-3 py-1.5 rounded-xl bg-[#121F46]/55 border border-[#d4af37]/30 text-[11px] text-slate-200 flex items-center gap-1.5 shrink-0">
          <Clock className="w-3.5 h-3.5 text-[#d4af37]" />
          <span className="font-mono-num">Brasília: {getBrasiliaClockFormatted(brasiliaNow)}</span>
        </div>
      </div>

      {/* 3 Sub-abas principais do Portal do Eleitor */}
      <div className="grid grid-cols-3 gap-2 p-1.5 rounded-2xl bg-[#121F46] border border-[#d4af37]/35">
        <button
          type="button"
          onClick={() => setElecTab('urna')}
          className={`px-3 py-2.5 rounded-xl text-xs font-bold flex items-center justify-center gap-1.5 transition-all whitespace-nowrap ${
            elecTab === 'urna'
              ? 'bg-[#d4af37] text-[#0b1120] shadow-xs'
              : 'text-slate-300 hover:text-white hover:bg-white/5'
          }`}
        >
          <Vote className="w-3.5 h-3.5 shrink-0" />
          <span>Urna</span>
          <span
            className={`px-1.5 py-0.5 rounded-full text-[10px] font-mono-num shrink-0 ${
              elecTab === 'urna'
                ? 'bg-[#121F46]/20 text-[#0b1120]'
                : 'bg-white/10 text-slate-200'
            }`}
          >
            {effectiveElections.filter((e) => e.status !== 'finished').length}
          </span>
        </button>

        <button
          type="button"
          onClick={() => setElecTab('apuracao')}
          className={`px-3 py-2.5 rounded-xl text-xs font-bold flex items-center justify-center gap-1.5 transition-all whitespace-nowrap ${
            elecTab === 'apuracao'
              ? 'bg-[#d4af37] text-[#0b1120] shadow-xs'
              : 'text-slate-300 hover:text-white hover:bg-white/5'
          }`}
        >
          <BarChart3 className="w-3.5 h-3.5 shrink-0" />
          <span>Apuração</span>
        </button>

        <button
          type="button"
          onClick={() => setElecTab('calendario')}
          className={`px-3 py-2.5 rounded-xl text-xs font-bold flex items-center justify-center gap-1.5 transition-all whitespace-nowrap ${
            elecTab === 'calendario'
              ? 'bg-[#d4af37] text-[#0b1120] shadow-xs'
              : 'text-slate-300 hover:text-white hover:bg-white/5'
          }`}
        >
          <CalendarDays className="w-3.5 h-3.5 shrink-0" />
          <span>Calendário</span>
          <span
            className={`px-1.5 py-0.5 rounded-full text-[10px] font-mono-num shrink-0 ${
              elecTab === 'calendario'
                ? 'bg-[#121F46]/20 text-[#0b1120]'
                : 'bg-white/10 text-slate-200'
            }`}
          >
            {calendarEligibleElections.length}
          </span>
        </button>
      </div>

      {/* Deep-link legado de eleições internas partidárias */}
      {elecTab === 'internal' && (
        <div className="space-y-3">
          <div className="flex justify-end">
            <button
              type="button"
              onClick={() => setElecTab('urna')}
              className="px-3.5 py-2 rounded-xl bg-[#121F46] border border-[#d4af37]/35 text-xs font-bold text-[#f5d77a] hover:bg-white/5"
            >
              Voltar para a Urna Oficial
            </button>
          </div>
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
        </div>
      )}

      {/* SUB-ABA 1: URNA */}
      {elecTab === 'urna' && (
        <>
          {/* Negociação de Coalizão (48h) quando houver Parlamento sem Maioria Absoluta */}
          {hp && (
            <div className="rounded-3xl bg-gradient-to-r from-[#581C87]/50 via-[#1E3A8A]/60 to-[#172554] border border-amber-400/50 p-5 space-y-3 text-white shadow-sm">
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
                <strong>{hp.majorityNeeded}</strong>). Negocie aliança com outro partido em até 2 dias para receber o Convite Real e formar a Chefia de Governo.
              </p>

              {canProposeCoalition && (
                <form onSubmit={handleProposeCoalition} className="flex flex-wrap items-center gap-2 pt-1">
                  <select
                    value={coalitionTarget}
                    onChange={(e) => setCoalitionTarget(e.target.value)}
                    className="px-3 py-2 rounded-xl border border-white/20 bg-[#121F46]/55 text-xs text-white"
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
                        className="p-3 rounded-xl bg-[#121F46]/50 border border-white/15 flex flex-wrap items-center justify-between gap-2 text-xs"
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
            {/* Esquerda: Lista Pública de Pleitos Oficiais */}
            <div className="lg:col-span-4 space-y-4">
              <div className="bg-[var(--card)] border border-[var(--line)] rounded-2xl p-4 space-y-4 shadow-xs">
                <div className="flex items-center justify-between">
                  <h3 className="font-display text-base font-bold text-white">Pleitos Oficiais</h3>
                  <span className="text-[11px] font-mono-num text-[var(--ink-soft)]">
                    {effectiveElections.length} total
                  </span>
                </div>

                {effectiveElections.length === 0 ? (
                  <p className="text-xs text-[var(--ink-soft)]">
                    Nenhum pleito convocado no momento. A Comissão Eleitoral publicará as próximas eleições em Poderes &gt; Justiça &amp; Órgãos &gt; Comissão Eleitoral.
                  </p>
                ) : (
                  (() => {
                    const ongoingItems = effectiveElections.filter((e) => {
                      if (e.status === 'voting' || e.status === 'campaign') return true;
                      if (e.status === 'candidacy') {
                        return getElectionStageGate(e, brasiliaNow).candidacy.status !== 'AGUARDANDO';
                      }
                      return false;
                    });
                    const upcomingItems = effectiveElections.filter((e) => {
                      if (e.status !== 'candidacy') return false;
                      return getElectionStageGate(e, brasiliaNow).candidacy.status === 'AGUARDANDO';
                    });
                    const finishedItems = effectiveElections.filter((e) => e.status === 'finished');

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
                        items: ongoingItems,
                      },
                      {
                        key: 'upcoming',
                        label: 'Convocadas / Próximas',
                        accent: 'text-sky-300',
                        items: upcomingItems,
                      },
                      {
                        key: 'finished',
                        label: 'Encerradas',
                        accent: 'text-slate-400',
                        items: finishedItems,
                      },
                    ];

                    const renderElectionItem = (el: Election) => {
                      const elGate = getElectionStageGate(el, brasiliaNow);
                      const statusMeta =
                        el.status === 'voting'
                          ? elGate.voting.allowed
                            ? { label: 'Votação Aberta', cls: 'bg-emerald-600 text-white' }
                            : elGate.voting.status === 'AGUARDANDO'
                            ? { label: 'Votação Agendada', cls: 'bg-sky-600 text-white' }
                            : { label: 'Urnas Encerradas', cls: 'bg-amber-500 text-slate-950' }
                          : el.status === 'campaign'
                          ? { label: 'Campanha', cls: 'bg-amber-400 text-slate-950' }
                          : el.status === 'candidacy'
                          ? elGate.candidacy.allowed
                            ? { label: 'Em Andamento · Candidaturas', cls: 'bg-emerald-600 text-white' }
                            : elGate.candidacy.status === 'AGUARDANDO'
                            ? { label: 'Agendada', cls: 'bg-slate-600 text-white' }
                            : { label: 'Em Andamento · Julgamento', cls: 'bg-amber-500 text-slate-950' }
                          : { label: 'Encerrada', cls: 'bg-slate-600 text-white' };
                      const isNational = el.nationScope === 'uk';
                      const sphereLabel = isNational
                        ? 'Nacional · União'
                        : `Regional · ${getNation(el.nationScope).name}`;
                      const sphereCls = isNational
                        ? 'bg-indigo-500/20 text-indigo-200 border border-indigo-400/35'
                        : 'bg-teal-500/20 text-teal-200 border border-teal-400/35';

                      return (
                        <button
                          key={el.id}
                          type="button"
                          onClick={() => setSelectedElectionId(el.id)}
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
                          <div className="text-xs font-bold text-white leading-snug">
                            {sanitizeElectionTitlePt(el.title)}
                          </div>
                          <div className="text-[11px] text-[var(--ink-soft)] leading-snug">
                            {formatElectionHousesAndSeatsPt(el)}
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
              </div>
            </div>

            {/* Direita: Cédula Oficial, Candidatura do Cidadão e Lista de Concorrentes */}
            <div className="lg:col-span-8 bg-[var(--card)] border border-[var(--line)] rounded-2xl p-5 space-y-4 shadow-xs">
              {!activeElection ? (
                <div className="py-10 text-center space-y-2">
                  <Vote className="w-8 h-8 text-[#d4af37]/60 mx-auto" />
                  <p className="text-sm font-bold text-white">Nenhuma eleição ativa no momento</p>
                  <p className="text-xs text-[var(--ink-soft)] max-w-md mx-auto">
                    Quando a Comissão Eleitoral convocar um novo pleito parlamentar, a urna oficial e o registro de candidaturas ficarão disponíveis aqui.
                  </p>
                </div>
              ) : (
                <>
                  <div className="flex flex-wrap items-start justify-between gap-3 pb-3 border-b border-[var(--line)]">
                    <div>
                      <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-[var(--ink-soft)]">
                        <span className="font-bold text-amber-300">
                          {formatElectionHousesAndSeatsPt(activeElection)}
                        </span>
                        <span>·</span>
                        <span>
                          {activeElection.nationScope === 'uk'
                            ? 'União'
                            : getNation(activeElection.nationScope).name}
                        </span>
                      </div>
                      <h3 className="font-display text-xl font-bold mt-0.5 text-white">
                        {sanitizeElectionTitlePt(activeElection.title)}
                      </h3>
                    </div>
                  </div>

                  {/* Seletor de Casa / Parlamento para eleições multi-casa */}
                  {contestedHouses.length > 1 && (
                    <div className="space-y-2">
                      <div className="text-[11px] font-bold uppercase tracking-wider text-amber-300">
                        Casas e Parlamentos neste Pleito (urnas e contagem independentes)
                      </div>
                      <div className="flex flex-wrap gap-2">
                        {contestedHouses.map((hId) => {
                          const selected = hId === effectiveHouseId;
                          const voted = Boolean(activeElection.votedHouses?.includes(hId));
                          const hCandCount = (activeElection.candidates || []).filter(
                            (c) => (c.houseId || fallbackHouseId) === hId
                          ).length;
                          const hVotes = dedupeElectionCandidates(
                            activeElection.candidates || [],
                            fallbackHouseId,
                            activeElection.id
                          )
                            .filter(
                              (c) =>
                                c.status === 'approved' &&
                                !isUnaffiliatedParty(c.party) &&
                                (c.houseId || fallbackHouseId) === hId
                            )
                            .reduce(
                              (acc, c) => acc + getCandidateVotesForHouse(activeElection, hId, c),
                              0
                            );
                          return (
                            <button
                              key={hId}
                              type="button"
                              onClick={() => setActiveHouseId(hId)}
                              className={`px-3 py-2 rounded-xl border text-xs font-bold flex items-center gap-2 transition-all ${
                                selected
                                  ? 'bg-[#d4af37] text-[#0b1120] border-[#d4af37] shadow-xs'
                                  : 'bg-[#121F46] text-slate-200 border-white/15 hover:border-[#d4af37]/50'
                              }`}
                            >
                              <span>{getContestedHouseLabel(hId)}</span>
                              <span
                                className={`px-1.5 py-0.5 rounded-full text-[10px] font-mono-num ${
                                  selected ? 'bg-[#121F46]/20 text-[#0b1120]' : 'bg-white/10 text-slate-300'
                                }`}
                              >
                                {activeElection.status === 'voting'
                                  ? `${getHouseSeatCapacity(hId)} vag. · Voto secreto`
                                  : activeElection.status === 'finished'
                                  ? getHouseTallyReleaseState(activeElection, hId, brasiliaNow).released
                                    ? `${getHouseSeatCapacity(hId)} vag. · ${hVotes} voto(s)`
                                    : `${getHouseSeatCapacity(hId)} vag. · Em apuração`
                                  : `${getHouseSeatCapacity(hId)} vag. · ${hCandCount} inscrito(s)`}
                              </span>
                              {voted && (
                                <span
                                  className={`px-1.5 py-0.5 rounded-full text-[9px] font-extrabold ${
                                    selected
                                      ? 'bg-emerald-900/30 text-emerald-950'
                                      : 'bg-emerald-500/20 text-emerald-300 border border-emerald-400/40'
                                  }`}
                                >
                                  Votou
                                </span>
                              )}
                            </button>
                          );
                        })}
                      </div>
                    </div>
                  )}

                  {/* Resumo compacto das 4 etapas (Horário de Brasília) */}
                  {(() => {
                    const stages = activeStageGate.stages;
                    return (
                      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-2 text-[11px]">
                        {stages.map((st) => (
                          <div
                            key={st.key}
                            className="p-2.5 rounded-xl bg-[#121F46] border border-[#d4af37]/25 space-y-1"
                          >
                            <div className="flex items-center justify-between gap-1">
                              <span className="font-bold text-[#f5d77a] truncate">
                                {st.number}. {st.title}
                              </span>
                            </div>
                            <span className={`inline-block px-1.5 py-0.5 rounded text-[9px] font-extrabold tracking-wide ${st.badgeClass}`}>
                              {getStageBadgeText(st)}
                            </span>
                            <div className="text-slate-300 leading-snug">
                              {st.startLabel} — {st.endLabel}
                            </div>
                          </div>
                        ))}
                      </div>
                    );
                  })()}

                  {(() => {
                    const overdue = getOverdueElectionAlert(activeElection, brasiliaNow);
                    if (!overdue) return null;
                    return (
                      <div className="p-3 rounded-xl bg-amber-500/15 border border-amber-400/40 text-xs text-amber-100 flex items-start gap-2.5">
                        <Clock className="w-4 h-4 text-amber-300 shrink-0 mt-0.5" />
                        <div className="space-y-0.5">
                          <div className="font-bold text-amber-200">{overdue.stageTitle}</div>
                          <p className="leading-relaxed">{overdue.message}</p>
                        </div>
                      </div>
                    );
                  })()}

                  {/* Aviso de Apuração em Andamento quando a Casa ainda não foi liberada pela Comissão */}
                  {activeElection.status === 'finished' && !activeHouseTallyRelease.released && (
                    <div className="p-4 rounded-2xl bg-sky-500/15 border border-sky-400/40 text-xs text-sky-100 flex flex-wrap items-center justify-between gap-3">
                      <div className="space-y-1.5 min-w-0 flex-1">
                        <div className="flex items-center gap-2 font-bold text-sky-200">
                          <Clock className="w-4 h-4" />
                          <span>
                            Apuração em Andamento — {getContestedHouseLabel(effectiveHouseId)}
                          </span>
                        </div>
                        <p className="leading-relaxed">
                          As urnas foram encerradas. Os votos, porcentagens e eleitos desta Casa serão revelados assim que a Comissão Eleitoral ou a Administração liberar a apuração oficial.
                        </p>
                        {activeHouseTallyRelease.scheduledLabel && (
                          <div className="font-mono-num text-[11px] font-bold text-sky-200">
                            Liberação prevista: {activeHouseTallyRelease.scheduledLabel} (Horário de Brasília)
                          </div>
                        )}
                      </div>
                      {canManageElections && (
                        <button
                          type="button"
                          onClick={() => setElecTab('apuracao')}
                          className="px-3.5 py-2 rounded-xl bg-[#d4af37] hover:bg-[#e8c966] text-[#071124] text-[11px] font-extrabold shrink-0 transition-colors"
                        >
                          Gerenciar Apuração →
                        </button>
                      )}
                    </div>
                  )}

                  {/* Resultado final dos eleitos */}
                  {showFinishedHouseResults &&
                    (activeElection.winners?.length ||
                      activeElection.winnersByHouse ||
                      activeElection.winnerName) && (
                      <div className="p-4 rounded-2xl bg-amber-500/15 border border-amber-400/40 text-xs space-y-3">
                        <div className="flex items-center gap-2 font-bold text-amber-200">
                          <Award className="w-4 h-4" />
                          <span>
                            Eleitos &amp; Empossados — {getContestedHouseLabel(effectiveHouseId)}:
                          </span>
                        </div>
                        {(() => {
                          const blankCount = activeElection.blankVotesByHouse?.[effectiveHouseId] || 0;
                          const houseWinners =
                            activeElection.winnersByHouse?.[effectiveHouseId] ||
                            (activeElection.winners || []).filter(
                              (w) => (w.houseId || fallbackHouseId) === effectiveHouseId
                            );
                          const displayWinners =
                            houseWinners.length > 0
                              ? houseWinners
                              : contestedHouses.length === 1 && activeElection.winnerName
                              ? [
                                  {
                                    userId: 'w',
                                    politicalName: activeElection.winnerName || '',
                                    party: activeElection.winnerParty || 'IND',
                                    votesCount: 0,
                                  },
                                ]
                              : [];

                          return (
                            <div className="space-y-2.5">
                              {displayWinners.length === 0 ? (
                                <div className="text-[11px] text-amber-100/80">
                                  Nenhum candidato deferido com votos registrados para esta Casa/Parlamento.
                                </div>
                              ) : (
                                <div className="flex flex-wrap gap-2">
                                  {displayWinners.map((w) => {
                                    const unaffiliated = isUnaffiliatedParty(w.party);
                                    const wParty = getParty(w.party);
                                    return (
                                      <div
                                        key={`${effectiveHouseId}-${w.userId}`}
                                        className="flex flex-col gap-1"
                                      >
                                        <span
                                          className="px-2.5 py-1 rounded-lg text-white text-xs font-bold inline-flex items-center gap-1.5"
                                          style={{ backgroundColor: unaffiliated ? '#475569' : wParty.color }}
                                        >
                                          <span>
                                            {w.politicalName} ({unaffiliated ? 'Registro anterior' : wParty.shortName}) · {w.votesCount} voto(s)
                                          </span>
                                        </span>
                                        {w.tieBreakReason && (
                                          <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-amber-500/20 border border-amber-400/40 text-[10px] font-semibold text-amber-200">
                                            <Scale className="w-3 h-3 shrink-0" />
                                            <span>Desempate: {w.tieBreakReason}</span>
                                          </span>
                                        )}
                                      </div>
                                    );
                                  })}
                                </div>
                              )}
                              <div className="text-[11px] text-amber-100/85 flex items-center gap-1.5">
                                <span className="px-2 py-0.5 rounded bg-[#121F46]/60 border border-amber-300/30 font-mono-num font-semibold">
                                  Votos em Branco: {blankCount}
                                </span>
                                <span className="text-amber-100/65">
                                  (contabilizados separadamente, sem atribuição a candidatos)
                                </span>
                              </div>
                            </div>
                          );
                        })()}
                      </div>
                    )}

                  {/* Registro de Candidatura pelo Cidadão (obedece Horário de Brasília + Elegibilidade) */}
                  {activeElection.status === 'candidacy' && !isMonarchOrCrown && !alreadyCandidate && (
                    !activeStageGate.candidacy.allowed ? (
                      <div className="p-4 rounded-2xl bg-[#121F46] border border-[#d4af37]/35 text-xs space-y-2.5">
                        <div className="flex items-start justify-between gap-2">
                          <div className="flex items-start gap-2.5 min-w-0 flex-1">
                            <Clock className="w-4 h-4 text-[#d4af37] shrink-0 mt-0.5" />
                            <div className="text-slate-200">
                              <strong className="text-white">
                                Registro de Candidaturas ({activeStageGate.candidacy.status}):
                              </strong>{' '}
                              {activeStageGate.candidacy.reason}
                            </div>
                          </div>
                          <span
                            className={`px-2 py-0.5 rounded text-[9px] font-extrabold shrink-0 ${
                              activeStageGate.stages[0]?.badgeClass || ''
                            }`}
                          >
                            {activeStageGate.candidacy.status}
                          </span>
                        </div>
                        <button
                          type="button"
                          disabled
                          className="px-4 py-2 rounded-xl bg-slate-700/60 text-slate-400 border border-slate-600/50 text-xs font-bold cursor-not-allowed"
                        >
                          Registrar Candidatura ({activeStageGate.candidacy.status})
                        </button>
                      </div>
                    ) : candidacyBlockReason ? (
                      <div className="p-4 rounded-2xl bg-rose-500/15 border border-rose-400/40 text-rose-100 text-xs flex flex-wrap items-center justify-between gap-3">
                        <div className="flex items-start gap-2.5 min-w-0 flex-1">
                          <ShieldAlert className="w-4 h-4 text-rose-300 shrink-0 mt-0.5" />
                          <div>
                            <strong>
                              Candidatura indisponível para {getContestedHouseLabel(effectiveHouseId)}:
                            </strong>{' '}
                            {candidacyBlockReason}
                          </div>
                        </div>
                        {!hasCivilRegistry && !isImprisoned && !activeElectoralIneligibility && onNavigate && (
                          <button
                            type="button"
                            onClick={() => onNavigate('more', 'notary_atos')}
                            className="px-3 py-1.5 rounded-xl bg-[#D4AF37] hover:bg-[#F2D388] text-[#071124] text-[11px] font-bold shrink-0 transition-colors"
                          >
                            Emitir no Cartório Real
                          </button>
                        )}
                      </div>
                    ) : (
                      <div className="p-4 rounded-2xl bg-[var(--paper)] border border-[var(--line)] space-y-2.5">
                        <div className="text-xs font-bold">
                          Lançar minha Candidatura · {getContestedHouseLabel(effectiveHouseId)}
                        </div>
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

                  {activeElection.status === 'candidacy' && !isMonarchOrCrown && alreadyCandidate && (() => {
                    const myCand = houseCandidates.find((c) => c.userId === me.userId);
                    const myStatusMeta = CANDIDATE_STATUS_META[myCand?.status || 'pending'];
                    const withdrawKey = `box_${activeElection.id}_${effectiveHouseId}`;
                    const confirming = confirmWithdrawKey === withdrawKey;
                    return (
                      <div className="p-4 rounded-2xl bg-[#121F46] border border-[#d4af37]/40 text-xs flex flex-wrap items-center justify-between gap-3">
                        <div className="space-y-1 min-w-0 flex-1">
                          <div className="flex flex-wrap items-center gap-2">
                            <span className="font-bold text-white">
                              Sua candidatura em {getContestedHouseLabel(effectiveHouseId)} está registrada
                            </span>
                            <span className={`px-2 py-0.5 rounded text-[10px] font-bold ${myStatusMeta.className}`}>
                              {myStatusMeta.label}
                            </span>
                          </div>
                          {myCand?.manifesto && (
                            <p className="text-[11px] text-slate-300 truncate">{myCand.manifesto}</p>
                          )}
                        </div>
                        {!confirming ? (
                          <button
                            type="button"
                            disabled={busy}
                            onClick={() => setConfirmWithdrawKey(withdrawKey)}
                            className="px-3.5 py-2 rounded-xl bg-rose-600/20 hover:bg-rose-600/35 border border-rose-400/50 text-rose-200 text-xs font-bold flex items-center gap-1.5 shrink-0 transition-colors"
                          >
                            <UserMinus className="w-3.5 h-3.5" />
                            <span>Retirar Candidatura</span>
                          </button>
                        ) : (
                          <div className="flex flex-wrap items-center gap-2 shrink-0">
                            <span className="text-[11px] text-rose-200 font-semibold">Confirmar retirada?</span>
                            <button
                              type="button"
                              disabled={busy}
                              onClick={() => handleWithdrawCandidate(activeElection.id, effectiveHouseId)}
                              className="px-3 py-1.5 rounded-lg bg-rose-600 hover:bg-rose-500 text-white text-[11px] font-bold"
                            >
                              Sim, retirar
                            </button>
                            <button
                              type="button"
                              disabled={busy}
                              onClick={() => setConfirmWithdrawKey(null)}
                              className="px-3 py-1.5 rounded-lg bg-white/10 hover:bg-white/15 text-slate-200 text-[11px] font-bold"
                            >
                              Cancelar
                            </button>
                          </div>
                        )}
                      </div>
                    );
                  })()}

                  {isMonarchOrCrown && activeElection.status === 'candidacy' && (
                    <div className="p-3 rounded-xl bg-amber-500/15 border border-amber-400/40 text-amber-100 text-xs">
                      A Coroa permanece suprapartidária e não concorre a cargos eletivos — outros cidadãos devem se candidatar antes de abrir as urnas.
                    </div>
                  )}

                  {/* Aviso quando o horário de votação já começou ou encerrou em Brasília mas o status ainda não foi avançado */}
                  {activeElection.status !== 'voting' && activeElection.status !== 'finished' && (
                    <div className="space-y-3">
                      <div
                        className={`p-3.5 rounded-2xl border text-xs flex flex-wrap items-center justify-between gap-3 ${
                          activeStageGate.stages[3]?.status === 'ENCERRADO'
                            ? 'bg-rose-500/15 border-rose-400/50 text-rose-100'
                            : activeStageGate.stages[3]?.status === 'EM ANDAMENTO'
                            ? 'bg-emerald-500/15 border-emerald-400/50 text-emerald-100'
                            : 'bg-[#121F46] border-[#d4af37]/35 text-slate-200'
                        }`}
                      >
                        <div className="flex items-start gap-2.5 min-w-0 flex-1">
                          <Vote className="w-4 h-4 text-[#f5d77a] shrink-0 mt-0.5" />
                          <div className="space-y-0.5">
                            <div className="font-bold text-white">
                              {activeStageGate.stages[3]?.status === 'ENCERRADO'
                                ? 'Prazo de votação encerrado — pronto para apuração!'
                                : activeStageGate.stages[3]?.status === 'EM ANDAMENTO'
                                ? 'Horário oficial de votação iniciado — urnas aguardando abertura!'
                                : 'Urna Oficial (Cédula Britânica)'}
                            </div>
                            <p className="text-[11px] opacity-90">
                              {activeStageGate.stages[3]?.status === 'ENCERRADO'
                                ? 'O horário oficial de votação terminou em Brasília. Encerre as urnas para iniciar a apuração casa por casa.'
                                : activeStageGate.stages[3]?.status === 'EM ANDAMENTO'
                                ? 'A etapa de votação já começou pelo relógio de Brasília, mas o status do pleito ainda não foi avançado para Votação.'
                                : 'A votação secreta abre oficialmente na etapa 4. Você pode pré-visualizar a Cédula Oficial abaixo enquanto aguarda.'}
                            </p>
                          </div>
                        </div>
                        <div className="flex flex-wrap items-center gap-2 shrink-0">
                          <button
                            type="button"
                            onClick={() => setShowBallotPreview((v) => !v)}
                            className="px-3 py-1.5 rounded-xl bg-white/10 hover:bg-white/15 border border-[#d4af37]/45 text-[#f5d77a] text-[11px] font-bold transition-colors"
                          >
                            {showBallotPreview ? 'Ocultar Prévia da Urna' : 'Pré-visualizar Urna'}
                          </button>
                          {canManageElections && activeStageGate.stages[3]?.status === 'ENCERRADO' ? (
                            <button
                              type="button"
                              disabled={busy}
                              onClick={() => void handleClosePollsAndTally(activeElection.id)}
                              className="px-3.5 py-1.5 rounded-xl bg-rose-500 hover:bg-rose-400 disabled:opacity-50 text-white text-[11px] font-extrabold transition-colors"
                            >
                              {busy ? 'Apurando...' : 'Encerrar Urnas & Apurar Eleições'}
                            </button>
                          ) : canManageElections ? (
                            <button
                              type="button"
                              disabled={busy}
                              onClick={() => void handleOpenPollsNow(activeElection.id)}
                              className="px-3 py-1.5 rounded-xl bg-emerald-500 hover:bg-emerald-400 disabled:opacity-50 text-[#071124] text-[11px] font-extrabold transition-colors"
                            >
                              {busy ? 'Abrindo...' : 'Abrir Urnas Agora'}
                            </button>
                          ) : null}
                        </div>
                      </div>

                      {showBallotPreview && (
                        <BritishBallotPaper
                          election={activeElection}
                          world={world}
                          me={me}
                          citizens={citizens}
                          sessionToken={sessionToken}
                          onSnapshot={onSnapshot}
                          onNotify={onNotify}
                          readOnlyPreview
                          previewBanner={
                            activeStageGate.stages[3]?.status === 'EM ANDAMENTO'
                              ? 'Pré-visualização — Aguardando Abertura Oficial das Urnas'
                              : 'Pré-visualização da Cédula Oficial — Votação Ainda Fechada'
                          }
                        />
                      )}
                    </div>
                  )}

                  {/* Votação Unificada — Cédula Oficial Britânica (voto secreto + trava de horário Brasília) */}
                  {activeElection.status === 'voting' && (
                    <div className="space-y-4">
                      <div className="flex flex-wrap items-center justify-between gap-2 px-3.5 py-2.5 rounded-xl bg-[#121F46] border border-[#d4af37]/35 text-xs">
                        <span className="flex items-center gap-2 font-bold text-[#f5d77a]">
                          <Lock className="w-3.5 h-3.5" />
                          <span>Voto secreto — apuração oculta até o encerramento oficial</span>
                        </span>
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="text-[11px] text-slate-300">
                            {activeStageGate.voting.allowed
                              ? 'Urnas abertas (Horário de Brasília)'
                              : `Votação ${activeStageGate.voting.status}`}
                          </span>
                          {canManageElections && (
                            <button
                              type="button"
                              disabled={busy}
                              onClick={() => void handleClosePollsAndTally(activeElection.id)}
                              className="px-3 py-1 rounded-lg bg-rose-600 hover:bg-rose-500 disabled:opacity-50 text-white text-[11px] font-extrabold transition-colors"
                            >
                              {busy ? 'Apurando...' : 'Encerrar Urnas & Apurar'}
                            </button>
                          )}
                        </div>
                      </div>

                      {!activeStageGate.voting.allowed ? (
                        <div className="space-y-4">
                          <div
                            className={`p-5 rounded-2xl border text-xs space-y-3 ${
                              activeStageGate.voting.status === 'ENCERRADO'
                                ? 'bg-rose-500/15 border-rose-400/50'
                                : 'bg-[#121F46] border-[#d4af37]/40'
                            }`}
                          >
                            <div className="flex items-start justify-between gap-2">
                              <div className="flex items-start gap-2.5 min-w-0 flex-1">
                                <Clock
                                  className={`w-4 h-4 shrink-0 mt-0.5 ${
                                    activeStageGate.voting.status === 'ENCERRADO'
                                      ? 'text-rose-300'
                                      : 'text-[#d4af37]'
                                  }`}
                                />
                                <div className="space-y-1 text-slate-200">
                                  <div className="font-bold text-white">
                                    {activeStageGate.voting.status === 'ENCERRADO'
                                      ? 'Prazo oficial de votação encerrado (Brasília)'
                                      : `Urna indisponível fora do horário oficial (${activeStageGate.voting.status})`}
                                  </div>
                                  <p>
                                    {activeStageGate.voting.status === 'ENCERRADO'
                                      ? 'As urnas já atingiram o horário de fechamento. Clique em "Encerrar Urnas & Apurar Eleições" para consolidar os votos (garantindo 1 voto mínimo para candidatos zerados) e iniciar a liberação da apuração casa por casa.'
                                      : activeStageGate.voting.reason}
                                  </p>
                                  {activeStageGate.stages[3] && (
                                    <p className="text-[11px] text-slate-300 font-mono-num">
                                      Janela oficial: {activeStageGate.stages[3].startLabel} — {activeStageGate.stages[3].endLabel} (Brasília)
                                    </p>
                                  )}
                                </div>
                              </div>
                              <span
                                className={`px-2 py-0.5 rounded text-[9px] font-extrabold shrink-0 ${
                                  activeStageGate.stages[3]?.badgeClass || ''
                                }`}
                              >
                                {activeStageGate.voting.status}
                              </span>
                            </div>
                            <div className="flex flex-wrap items-center gap-2">
                              {canManageElections && activeStageGate.voting.status === 'ENCERRADO' ? (
                                <>
                                  <button
                                    type="button"
                                    disabled={busy}
                                    onClick={() => void handleClosePollsAndTally(activeElection.id)}
                                    className="px-4 py-2 rounded-xl bg-rose-500 hover:bg-rose-400 disabled:opacity-50 text-white text-xs font-extrabold transition-colors"
                                  >
                                    {busy ? 'Apurando...' : 'Encerrar Urnas & Apurar Eleições'}
                                  </button>
                                  <button
                                    type="button"
                                    disabled={busy}
                                    onClick={() => void handleOpenPollsNow(activeElection.id)}
                                    className="px-3.5 py-2 rounded-xl bg-white/10 hover:bg-white/15 border border-white/20 disabled:opacity-50 text-slate-200 text-xs font-semibold transition-colors"
                                  >
                                    Reabrir Janela de Votação
                                  </button>
                                </>
                              ) : (
                                <>
                                  <button
                                    type="button"
                                    disabled
                                    className="px-4 py-2 rounded-xl bg-slate-700/60 text-slate-400 border border-slate-600/50 text-xs font-bold cursor-not-allowed"
                                  >
                                    Votar ({activeStageGate.voting.status})
                                  </button>
                                  {canManageElections && (
                                    <button
                                      type="button"
                                      disabled={busy}
                                      onClick={() => void handleOpenPollsNow(activeElection.id)}
                                      className="px-4 py-2 rounded-xl bg-emerald-500 hover:bg-emerald-400 disabled:opacity-50 text-[#071124] text-xs font-extrabold transition-colors"
                                    >
                                      {busy ? 'Liberando...' : 'Liberar Janela & Abrir Urnas Agora'}
                                    </button>
                                  )}
                                </>
                              )}
                            </div>
                          </div>

                          <BritishBallotPaper
                            election={activeElection}
                            world={world}
                            me={me}
                            citizens={citizens}
                            sessionToken={sessionToken}
                            onSnapshot={onSnapshot}
                            onNotify={onNotify}
                            readOnlyPreview
                            previewBanner={`Pré-visualização — Fora da Janela (${activeStageGate.voting.status})`}
                          />
                        </div>
                      ) : ballotGlobalBlockReason ? (
                        <div className="space-y-4">
                          <div className="p-3.5 rounded-2xl bg-amber-500/15 border border-amber-400/45 text-amber-100 text-xs flex flex-wrap items-center justify-between gap-3">
                            <div className="flex items-start gap-2.5 min-w-0 flex-1">
                              <ShieldAlert className="w-4 h-4 text-amber-300 shrink-0 mt-0.5" />
                              <span className="font-semibold">{ballotGlobalBlockReason}</span>
                            </div>
                            {!hasCivilRegistry && !isMonarchOrCrown && !isImprisoned && onNavigate && (
                              <button
                                type="button"
                                onClick={() => onNavigate('more', 'notary_atos')}
                                className="px-3 py-1.5 rounded-xl bg-[#D4AF37] hover:bg-[#F2D388] text-[#071124] text-[11px] font-bold shrink-0 transition-colors"
                              >
                                Emitir no Cartório Real
                              </button>
                            )}
                          </div>

                          <BritishBallotPaper
                            election={activeElection}
                            world={world}
                            me={me}
                            citizens={citizens}
                            sessionToken={sessionToken}
                            onSnapshot={onSnapshot}
                            onNotify={onNotify}
                            readOnlyPreview
                            previewBanner="Visualização Oficial — Seu Perfil Está Bloqueado para Votar"
                          />
                        </div>
                      ) : (
                        <BritishBallotPaper
                          election={activeElection}
                          world={world}
                          me={me}
                          citizens={citizens}
                          sessionToken={sessionToken}
                          onSnapshot={onSnapshot}
                          onNotify={onNotify}
                        />
                      )}
                    </div>
                  )}

                  {/* Lista pública de candidaturas (candidatura, campanha e resultado) */}
                  {activeElection.status !== 'voting' && (
                    <div className="space-y-3">
                      <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-[var(--ink-soft)]">
                        <span className="flex items-center gap-1.5">
                          <Users className="w-4 h-4" />
                          <span>
                            Candidaturas Registradas — {getContestedHouseLabel(effectiveHouseId)} ({houseCandidates.length})
                          </span>
                        </span>
                        {showFinishedHouseResults && (
                          <span className="font-mono-num font-bold">Total de votos: {totalVotes}</span>
                        )}
                      </div>

                      {candidatesForDisplay.length === 0 ? (
                        <p className="text-xs text-[var(--ink-soft)] py-4">
                          Nenhum candidato inscrito nesta Casa/Parlamento ainda.
                        </p>
                      ) : (
                        <div className="space-y-2.5">
                          {candidatesForDisplay.map((cand) => {
                            const cit = citizensById.get(cand.userId);
                            const unaffiliated = isUnaffiliatedParty(cand.party);
                            const partyObj = getParty(cand.party);
                            const barColor = unaffiliated ? '#64748B' : partyObj.color;
                            const candVotes = getCandidateVotesForHouse(
                              activeElection,
                              effectiveHouseId,
                              cand
                            );
                            const pct = totalVotes > 0 ? Math.round((candVotes / totalVotes) * 100) : 0;
                            const st = cand.status || 'pending';
                            const statusMeta = CANDIDATE_STATUS_META[st];
                            const candHouse = cand.houseId || fallbackHouseId;
                            return (
                              <div
                                key={`${candHouse}-${cand.userId}`}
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
                                        {unaffiliated ? (
                                          <span className="px-2 py-0.5 rounded text-[10px] font-bold bg-slate-600 text-white">
                                            Independente
                                          </span>
                                        ) : (
                                          <span
                                            className="px-2 py-0.5 rounded text-[10px] font-bold text-white"
                                            style={{ backgroundColor: partyObj.color }}
                                          >
                                            {partyObj.shortName}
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
                                        {getContestedHouseLabel(candHouse)} · {getNation(cand.nation).name} · {cand.constituency}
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
                                  {showFinishedHouseResults && (
                                    <div className="text-right shrink-0">
                                      <div className="font-mono-num text-sm font-bold">
                                        {candVotes} votos
                                      </div>
                                      <div className="font-mono-num text-[11px] text-[var(--ink-soft)]">
                                        {pct}%
                                      </div>
                                    </div>
                                  )}
                                  {activeElection.status === 'candidacy' && cand.userId === me.userId && (() => {
                                    const cardKey = `urna_${activeElection.id}_${candHouse}`;
                                    const confirming = confirmWithdrawKey === cardKey;
                                    return confirming ? (
                                      <div className="flex flex-wrap items-center gap-1.5 shrink-0">
                                        <button
                                          type="button"
                                          disabled={busy}
                                          onClick={() => handleWithdrawCandidate(activeElection.id, candHouse)}
                                          className="px-2.5 py-1 rounded-lg bg-rose-600 hover:bg-rose-500 text-white text-[10px] font-bold"
                                        >
                                          Confirmar
                                        </button>
                                        <button
                                          type="button"
                                          disabled={busy}
                                          onClick={() => setConfirmWithdrawKey(null)}
                                          className="px-2.5 py-1 rounded-lg bg-white/10 text-slate-200 text-[10px] font-bold"
                                        >
                                          Cancelar
                                        </button>
                                      </div>
                                    ) : (
                                      <button
                                        type="button"
                                        disabled={busy}
                                        onClick={() => setConfirmWithdrawKey(cardKey)}
                                        className="px-2.5 py-1.5 rounded-lg bg-rose-600/20 hover:bg-rose-600/35 border border-rose-400/45 text-rose-200 text-[10px] font-bold flex items-center gap-1 shrink-0 transition-colors"
                                      >
                                        <UserMinus className="w-3 h-3" />
                                        <span>Retirar</span>
                                      </button>
                                    );
                                  })()}
                                </div>

                                {showFinishedHouseResults && (
                                  <div className="w-full h-2 rounded-full bg-[var(--line)] overflow-hidden">
                                    <div
                                      className="h-full transition-all duration-300"
                                      style={{ width: `${pct}%`, backgroundColor: barColor }}
                                    />
                                  </div>
                                )}
                              </div>
                            );
                          })}
                        </div>
                      )}
                    </div>
                  )}
                </>
              )}
            </div>
          </div>

          <div className="flex justify-end">
            <button
              type="button"
              onClick={() => setElecTab('apuracao')}
              className="px-3.5 py-2 rounded-xl bg-[#172554] hover:bg-[#17305F] border border-[#D4AF37]/40 text-xs font-bold text-[#F5D77A] flex items-center gap-1.5"
            >
              <BarChart3 className="w-3.5 h-3.5" />
              <span>Ver Apuração ao Vivo &amp; Mapa Eleitoral</span>
            </button>
          </div>
        </>
      )}

      {/* SUB-ABA 2: APURAÇÃO */}
      {elecTab === 'apuracao' && (
        <div className="space-y-5">
          {effectiveElections.length > 0 && (
            <div className="bg-[#121F46] border border-[#D4AF37]/30 rounded-2xl p-3.5 flex flex-wrap items-center gap-2">
              <span className="text-xs font-bold text-[#F5D77A] mr-1">Pleito em exibição:</span>
              <select
                value={activeElection?.id || ''}
                onChange={(e) => setSelectedElectionId(e.target.value)}
                className="px-3 py-1.5 rounded-xl bg-[#172554] border border-white/15 text-xs text-white font-semibold"
              >
                {effectiveElections.map((el) => (
                  <option key={el.id} value={el.id}>
                    {sanitizeElectionTitlePt(el.title)} (
                    {el.nationScope === 'uk' ? 'Nacional' : getNation(el.nationScope).name})
                  </option>
                ))}
              </select>
            </div>
          )}

          {/* Controle direto para Administradora / Comissão Eleitoral na aba Apuração */}
          {canManageElections && activeElection && activeElection.status !== 'finished' && (
            <div className="bg-[#121F46] border border-rose-400/45 rounded-2xl p-4 flex flex-wrap items-center justify-between gap-3 text-xs">
              <div className="space-y-0.5 min-w-0 flex-1">
                <div className="font-bold text-white">
                  {activeStageGate.stages[3]?.status === 'ENCERRADO'
                    ? 'As urnas já atingiram o horário de fechamento — pronto para apurar!'
                    : 'Administração / Comissão Eleitoral — Encerramento & Apuração'}
                </div>
                <p className="text-slate-300 text-[11px]">
                  Ao encerrar as urnas, candidatos deferidos com 0 votos recebem automaticamente 1 voto mínimo e cada Casa fica pronta para liberação individual da apuração.
                </p>
              </div>
              <button
                type="button"
                disabled={busy}
                onClick={() => void handleClosePollsAndTally(activeElection.id)}
                className="px-4 py-2 rounded-xl bg-rose-500 hover:bg-rose-400 disabled:opacity-50 text-white text-xs font-extrabold shrink-0 transition-colors"
              >
                {busy ? 'Apurando...' : 'Encerrar Urnas & Apurar Eleições'}
              </button>
            </div>
          )}

          {canManageElections && activeElection && activeElection.status === 'finished' && (
            <div className="bg-[#0b1530] border border-[#d4af37]/45 rounded-2xl p-4 sm:p-5 space-y-3">
              <div className="flex flex-wrap items-start justify-between gap-2.5">
                <div className="space-y-0.5">
                  <div className="text-xs font-bold text-[#f5d77a] uppercase tracking-wider">
                    Controle de Apuração Casa por Casa (Administração / Comissão Eleitoral)
                  </div>
                  <p className="text-[11px] text-slate-300">
                    Defina o horário de Brasília para liberar cada Casa automaticamente ou clique em <strong>Liberar Agora</strong>.
                  </p>
                </div>
                <div className="flex flex-wrap items-center gap-2 shrink-0">
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() => void handleForceOneVotePerCandidate(activeElection.id)}
                    className="px-3 py-1.5 rounded-xl bg-emerald-500/20 hover:bg-emerald-500/35 border border-emerald-400/50 text-emerald-200 text-[11px] font-bold inline-flex items-center gap-1.5 shrink-0 disabled:opacity-50 transition-colors"
                  >
                    <span>{busy ? 'Ajustando...' : 'Corrigir: 1 voto cada'}</span>
                  </button>
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() => void handleClosePollsAndTally(activeElection.id, true)}
                    className="px-3 py-1.5 rounded-xl bg-amber-500/20 hover:bg-amber-500/35 border border-amber-400/50 text-amber-200 text-[11px] font-bold inline-flex items-center gap-1.5 shrink-0 disabled:opacity-50 transition-colors"
                  >
                    <RotateCcw className="w-3.5 h-3.5" />
                    <span>{busy ? 'Recontando...' : 'Recontar Votos'}</span>
                  </button>
                </div>
              </div>
              <div className="space-y-2">
                {getElectionContestedHouseIds(activeElection).map((hId) => {
                  const rel = getHouseTallyReleaseState(activeElection, hId, brasiliaNow);
                  const draftKey = `${activeElection.id}__${hId}`;
                  const inputVal =
                    tallyDrafts[draftKey] !== undefined
                      ? tallyDrafts[draftKey]
                      : toDatetimeLocalInputValue(rel.scheduledRaw);
                  const badgeCls =
                    rel.status === 'LIBERADA'
                      ? 'bg-emerald-500/20 text-emerald-300 border-emerald-400/45'
                      : rel.status === 'AGENDADA'
                      ? 'bg-sky-500/20 text-sky-300 border-sky-400/45'
                      : 'bg-amber-500/20 text-amber-200 border-amber-400/45';
                  const badgeText =
                    rel.status === 'LIBERADA'
                      ? 'Liberada'
                      : rel.status === 'AGENDADA'
                      ? 'Agendada'
                      : 'Aguardando';
                  return (
                    <div
                      key={hId}
                      className="p-3 rounded-xl bg-[#121F46] border border-white/10 flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 text-xs"
                    >
                      <div className="space-y-1 min-w-0">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="font-bold text-white">{getContestedHouseLabel(hId)}</span>
                          <span className={`px-2 py-0.5 rounded-full text-[10px] font-bold border ${badgeCls}`}>
                            {badgeText}
                          </span>
                        </div>
                        {rel.scheduledLabel && (
                          <div className="text-[11px] text-slate-300 font-mono-num">
                            Horário marcado: {rel.scheduledLabel} (Brasília)
                          </div>
                        )}
                      </div>
                      <div className="flex flex-wrap items-center gap-2">
                        <input
                          type="datetime-local"
                          value={inputVal}
                          onChange={(e) =>
                            setTallyDrafts((p) => ({ ...p, [draftKey]: e.target.value }))
                          }
                          aria-label={`Horário da apuração para ${getContestedHouseLabel(hId)}`}
                          className="px-2 py-1.5 rounded-lg bg-[#0b1530] border border-[#d4af37]/35 text-[11px] text-white font-mono-num"
                        />
                        <button
                          type="button"
                          disabled={busy}
                          onClick={() =>
                            void handleSaveTallyRelease(activeElection.id, hId, {
                              releaseAt: inputVal,
                            })
                          }
                          className="px-2.5 py-1.5 rounded-lg bg-sky-600/30 hover:bg-sky-600/45 border border-sky-400/45 text-sky-100 text-[11px] font-bold"
                        >
                          Salvar Horário
                        </button>
                        {rel.released ? (
                          <button
                            type="button"
                            disabled={busy}
                            onClick={() =>
                              void handleSaveTallyRelease(activeElection.id, hId, {
                                released: false,
                                releaseAt: '',
                              })
                            }
                            className="px-2.5 py-1.5 rounded-lg bg-slate-600/40 hover:bg-slate-600/60 border border-slate-400/35 text-slate-200 text-[11px] font-bold"
                          >
                            Ocultar
                          </button>
                        ) : (
                          <button
                            type="button"
                            disabled={busy}
                            onClick={() =>
                              void handleSaveTallyRelease(activeElection.id, hId, {
                                released: true,
                              })
                            }
                            className="px-2.5 py-1.5 rounded-lg bg-emerald-500 hover:bg-emerald-400 text-[#071124] text-[11px] font-extrabold"
                          >
                            Liberar Agora
                          </button>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          )}

          {activeElection ? (
            <ElectionTallyPanel
              election={activeElection}
              citizens={citizens}
              activeHouseId={effectiveHouseId}
              onChangeHouseId={setActiveHouseId}
              now={brasiliaNow}
              onJumpToMap={() =>
                mapSectionRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' })
              }
            />
          ) : (
            <div className="bg-[#121F46] border border-[#d4af37]/25 rounded-2xl p-8 text-center space-y-2">
              <BarChart3 className="w-8 h-8 text-[#d4af37]/60 mx-auto" />
              <p className="text-sm font-bold text-white">Nenhuma apuração registrada ainda</p>
              <p className="text-xs text-slate-400">
                Os gráficos de acompanhamento, projeção de cadeiras e votos computados serão exibidos aqui assim que houver um pleito publicado.
              </p>
            </div>
          )}

          <div id="election-map-section" ref={mapSectionRef}>
            {activeElection?.status === 'finished' && !activeHouseTallyRelease.released ? (
              <div className="bg-[#121F46] border border-sky-400/35 rounded-2xl p-6 text-center space-y-2">
                <Lock className="w-6 h-6 text-sky-300 mx-auto" />
                <p className="text-sm font-bold text-white">
                  Mapa de Resultados Bloqueado — {getContestedHouseLabel(effectiveHouseId)}
                </p>
                <p className="text-xs text-slate-300 max-w-md mx-auto">
                  O mapa regional desta Casa será exibido assim que a Comissão Eleitoral liberar a apuração oficial.
                </p>
              </div>
            ) : (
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
            )}
          </div>
        </div>
      )}

      {/* SUB-ABA 3: CALENDÁRIO */}
      {elecTab === 'calendario' && (
        <div className="space-y-5">
          <div className="bg-[#121F46] border border-[#d4af37]/35 rounded-2xl p-4 sm:p-5 flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-3">
              <div className="w-10 h-10 rounded-xl bg-[#d4af37]/15 border border-[#d4af37]/40 flex items-center justify-center shrink-0">
                <CalendarDays className="w-5 h-5 text-[#d4af37]" />
              </div>
              <div>
                <h3 className="font-display text-lg font-bold text-white">
                  Calendário Eleitoral Oficial
                </h3>
                <p className="text-xs text-slate-300">
                  Acompanhe cada etapa em tempo real com status calculado pelo Horário de Brasília.
                </p>
              </div>
            </div>
            <div className="px-3 py-1.5 rounded-xl bg-[#121F46]/55 border border-[#d4af37]/30 text-xs text-[#f5d77a] font-mono-num flex items-center gap-1.5">
              <Clock className="w-3.5 h-3.5" />
              <span>Horário de Brasília: {getBrasiliaClockFormatted(brasiliaNow)}</span>
            </div>
          </div>

          {calendarEligibleElections.length > 1 && (
            <div className="bg-[#121F46] border border-[#d4af37]/30 rounded-2xl p-3 flex flex-wrap items-center gap-2">
              <span className="text-xs font-bold text-[#f5d77a] mr-1">Selecionar Pleito:</span>
              {calendarEligibleElections.map((elOpt) => {
                const selected = calendarElection?.id === elOpt.id;
                return (
                  <button
                    key={elOpt.id}
                    type="button"
                    onClick={() => setSelectedElectionId(elOpt.id)}
                    className={`px-3 py-1.5 rounded-xl border text-xs font-bold transition-colors ${
                      selected
                        ? 'bg-[#d4af37] text-[#0b1120] border-[#d4af37]'
                        : 'bg-[#172554] text-slate-200 border-white/15 hover:border-[#d4af37]/50'
                    }`}
                  >
                    {sanitizeElectionTitlePt(elOpt.title)}
                  </button>
                );
              })}
            </div>
          )}

          {!calendarElection ? (
            <div className="bg-[#121F46] border border-[#d4af37]/25 rounded-2xl p-8 text-center space-y-2">
              <CalendarDays className="w-8 h-8 text-[#d4af37]/60 mx-auto" />
              <p className="text-sm font-bold text-white">Nenhum calendário eleitoral publicado</p>
              <p className="text-xs text-slate-400">
                A convocação oficial e o cronograma eleitoral são publicados pela Comissão Eleitoral em Poderes &gt; Justiça &amp; Órgãos &gt; Comissão Eleitoral.
              </p>
            </div>
          ) : (() => {
            const el = calendarElection;
            const houseIds = getElectionContestedHouseIds(el);
            const elFallbackHouseId = getHouseIdFromOffice(el.office);
            const houseTags = getElectionHouseTags(el);
            const scopeBadge = getCalendarScopeBadgeLabel(el);
            const calGate = getElectionStageGate(el, brasiliaNow);
            const stages = calGate.stages;

            return (
              <article
                key={el.id}
                className="bg-[#121F46] border border-[#d4af37]/40 rounded-3xl p-5 sm:p-6 shadow-xl space-y-5"
              >
                <div className="space-y-3 border-b border-[#d4af37]/25 pb-4">
                  <div className="flex flex-wrap items-start justify-between gap-2">
                    <div className="space-y-2 min-w-0">
                      <h4 className="font-display text-xl font-bold text-white leading-snug">
                        {sanitizeElectionTitlePt(el.title)}
                      </h4>
                      <div className="text-xs font-semibold text-amber-200">
                        {formatElectionHousesAndSeatsPt(el)}
                      </div>
                      <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-[#d4af37]/15 border border-[#d4af37]/55 text-[11px] font-bold text-[#f5d77a]">
                        <CalendarDays className="w-3.5 h-3.5 text-[#d4af37] shrink-0" />
                        <span>{scopeBadge}</span>
                      </div>
                    </div>
                  </div>

                  <div className="flex flex-wrap gap-1.5 pt-0.5">
                    {houseTags.map((tag) => (
                      <span
                        key={tag}
                        className="px-2.5 py-1 rounded-lg bg-[#d4af37]/15 border border-[#d4af37]/50 text-[11px] font-bold text-[#f5d77a]"
                      >
                        {tag}
                      </span>
                    ))}
                  </div>
                </div>

                {/* Linha do Tempo Vertical Única com as 4 Etapas */}
                <div className="relative pl-7 space-y-4">
                  <div className="absolute left-[8px] top-2 bottom-2 w-0.5 bg-gradient-to-b from-[#d4af37] via-[#d4af37]/50 to-slate-700" />
                  {stages.map((st) => (
                    <div key={st.key} className="relative space-y-2">
                      <span
                        className={`absolute -left-7 top-1 w-4 h-4 rounded-full border-2 ${st.dotClass}`}
                      />
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <span className="text-sm font-bold text-white">
                          {st.number}. {st.title}
                        </span>
                        <span
                          className={`px-2 py-0.5 rounded-md text-[10px] font-extrabold tracking-wide ${st.badgeClass}`}
                        >
                          {getStageBadgeText(st)}
                        </span>
                      </div>
                      <div className="text-xs text-slate-300 font-mono-num">
                        <span>Início: {st.startLabel}</span>
                        <span className="mx-1.5 text-[#d4af37]/60">•</span>
                        <span>Fim: {st.endLabel}</span>
                      </div>

                      {st.key === 'candidacy' && (
                        <div className="mt-2 p-3.5 rounded-2xl bg-[#0e1a3a] border border-[#d4af37]/25 space-y-3">
                          <div className="flex flex-wrap items-center justify-between gap-2">
                            <span className="flex items-center gap-1.5 text-xs font-bold text-[#f5d77a]">
                              <Users className="w-3.5 h-3.5 text-[#d4af37]" />
                              <span>Candidaturas Inscritas ({(el.candidates || []).length})</span>
                            </span>
                            <span className="text-[10px] text-slate-400">
                              Lista pública em tempo real
                            </span>
                          </div>

                          <div className={`grid grid-cols-1 ${houseIds.length > 1 ? 'md:grid-cols-2' : ''} gap-3`}>
                            {houseIds.map((hId) => {
                              const list = (el.candidates || []).filter(
                                (c) => (c.houseId || elFallbackHouseId) === hId
                              );
                              return (
                                <div
                                  key={hId}
                                  className="rounded-xl bg-[#121F46]/90 border border-white/10 p-3 space-y-2"
                                >
                                  <div className="flex items-center justify-between gap-2 border-b border-white/10 pb-1.5">
                                    <span className="text-[11px] font-bold text-amber-200">
                                      {getContestedHouseLabel(hId)}
                                    </span>
                                    <span className="text-[10px] font-mono-num text-slate-300">
                                      {list.length} inscrito(s)
                                    </span>
                                  </div>
                                  {list.length === 0 ? (
                                    <p className="text-[11px] text-slate-400 py-1.5">
                                      Nenhuma candidatura inscrita nesta casa ainda.
                                    </p>
                                  ) : (
                                    <div className="space-y-2">
                                      {list.map((cand) => {
                                        const cit = citizensById.get(cand.userId);
                                        const unaffiliated = isUnaffiliatedParty(cand.party);
                                        const partyObj = getParty(cand.party);
                                        const barColor = unaffiliated ? '#64748B' : partyObj.color;
                                        const stMeta = CANDIDATE_STATUS_META[cand.status || 'pending'];
                                        return (
                                          <div
                                            key={`${hId}-${cand.userId}`}
                                            className="flex items-center gap-2.5 p-2 rounded-lg bg-[#0b1533] border border-white/10"
                                          >
                                            <CitizenAvatar
                                              avatarUrl={cit?.avatarUrl}
                                              avatar={cit?.avatar}
                                              name={cand.politicalName}
                                              partyColor={barColor}
                                              sizeClass="w-9 h-9"
                                              textClass="text-sm"
                                              roundedClass="rounded-lg"
                                            />
                                            <div className="min-w-0 flex-1 space-y-1">
                                              <div className="text-xs font-bold text-white truncate">
                                                {cand.politicalName}
                                              </div>
                                              <div className="flex flex-wrap items-center gap-1.5">
                                                {unaffiliated ? (
                                                  <span className="px-1.5 py-0.5 rounded text-[9px] font-bold bg-slate-600 text-white">
                                                    Independente
                                                  </span>
                                                ) : (
                                                  <span
                                                    className="px-1.5 py-0.5 rounded text-[9px] font-bold text-white"
                                                    style={{ backgroundColor: partyObj.color }}
                                                  >
                                                    {partyObj.shortName}
                                                  </span>
                                                )}
                                                <span
                                                  className={`px-1.5 py-0.5 rounded text-[9px] font-bold ${stMeta.className}`}
                                                >
                                                  {stMeta.label}
                                                </span>
                                              </div>
                                            </div>
                                            {el.status === 'candidacy' && cand.userId === me.userId && (() => {
                                              const calKey = `cal_${el.id}_${hId}`;
                                              const confirming = confirmWithdrawKey === calKey;
                                              return confirming ? (
                                                <div className="flex flex-col gap-1 shrink-0">
                                                  <button
                                                    type="button"
                                                    disabled={busy}
                                                    onClick={() => handleWithdrawCandidate(el.id, hId)}
                                                    className="px-2 py-1 rounded bg-rose-600 hover:bg-rose-500 text-white text-[9px] font-bold"
                                                  >
                                                    Confirmar
                                                  </button>
                                                  <button
                                                    type="button"
                                                    disabled={busy}
                                                    onClick={() => setConfirmWithdrawKey(null)}
                                                    className="px-2 py-1 rounded bg-white/10 text-slate-200 text-[9px] font-bold"
                                                  >
                                                    Cancelar
                                                  </button>
                                                </div>
                                              ) : (
                                                <button
                                                  type="button"
                                                  disabled={busy}
                                                  onClick={() => setConfirmWithdrawKey(calKey)}
                                                  className="px-2 py-1 rounded-lg bg-rose-600/20 hover:bg-rose-600/35 border border-rose-400/45 text-rose-200 text-[9px] font-bold shrink-0"
                                                  title="Retirar minha candidatura"
                                                >
                                                  Retirar
                                                </button>
                                              );
                                            })()}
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
                      )}
                    </div>
                  ))}
                </div>

                <div className="pt-3 border-t border-white/10 flex flex-wrap items-center justify-between gap-2">
                  <button
                    type="button"
                    onClick={() => {
                      setSelectedElectionId(el.id);
                      setElecTab('urna');
                    }}
                    className="text-xs font-semibold text-slate-300 hover:text-[#f5d77a] transition-colors"
                  >
                    Abrir urna e detalhes do pleito →
                  </button>
                  {!isRoyalAdmin && el.status === 'candidacy' && (
                    <button
                      type="button"
                      disabled={!calGate.candidacy.allowed}
                      onClick={() => {
                        setSelectedElectionId(el.id);
                        setElecTab('urna');
                      }}
                      className={`px-4 py-2 rounded-xl text-xs font-bold transition-colors ${
                        calGate.candidacy.allowed
                          ? 'bg-[#d4af37] hover:bg-[#e8c966] text-[#0b1120]'
                          : 'bg-slate-700/60 text-slate-400 border border-slate-600/50 cursor-not-allowed'
                      }`}
                    >
                      {calGate.candidacy.allowed
                        ? 'Registrar Candidatura'
                        : `Registrar Candidatura (${calGate.candidacy.status})`}
                    </button>
                  )}
                  {!isRoyalAdmin && el.status === 'voting' && (
                    <button
                      type="button"
                      disabled={!calGate.voting.allowed}
                      onClick={() => {
                        setSelectedElectionId(el.id);
                        setElecTab('urna');
                      }}
                      className={`px-4 py-2 rounded-xl text-xs font-bold transition-colors ${
                        calGate.voting.allowed
                          ? 'bg-emerald-500 hover:bg-emerald-400 text-[#071124]'
                          : 'bg-slate-700/60 text-slate-400 border border-slate-600/50 cursor-not-allowed'
                      }`}
                    >
                      {calGate.voting.allowed ? 'Votar Agora' : `Votar (${calGate.voting.status})`}
                    </button>
                  )}
                </div>
              </article>
            );
          })()}

          {/* Boletim Oficial somente leitura */}
          <div className="bg-[#121F46] border border-[#d4af37]/25 rounded-2xl p-5 space-y-3">
            <div className="flex items-center justify-between border-b border-white/10 pb-2.5">
              <div className="flex items-center gap-2">
                <FileText className="w-4 h-4 text-[#d4af37]" />
                <h4 className="font-display text-base font-bold text-white">
                  Comissão Eleitoral — Boletim Oficial
                </h4>
              </div>
              <span className="text-[11px] font-mono-num text-[#f5d77a]">
                {commissionBulletin.length} registro(s)
              </span>
            </div>
            {commissionBulletin.length === 0 ? (
              <p className="text-xs text-slate-400">Nenhuma publicação oficial registrada ainda.</p>
            ) : (
              <div className="space-y-2 max-h-72 overflow-y-auto pr-1">
                {commissionBulletin.slice(0, 10).map((entry) => (
                  <div
                    key={entry.id}
                    className="p-3 rounded-xl bg-[#111c36] border border-white/10 space-y-1"
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2 text-[11px]">
                      <span className="font-bold text-[#f5d77a]">{entry.title}</span>
                      <span className="font-mono-num text-slate-400">
                        {entry.createdAt ? new Date(entry.createdAt).toLocaleString('pt-BR') : 'Recente'}
                      </span>
                    </div>
                    <p className="text-xs text-slate-300 leading-relaxed">{entry.body}</p>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
