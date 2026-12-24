import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  Award,
  Ban,
  CalendarClock,
  CalendarDays,
  Check,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Clock,
  FileText,
  Gavel,
  Handshake,
  Lock,
  Map as MapIcon,
  Pencil,
  RotateCcw,
  Scale,
  ShieldAlert,
  Users,
  Vote,
  XCircle,
} from 'lucide-react';
import {
  UK_NATIONS,
  UK_PARTIES,
  formatGBP,
  getNation,
  getParty,
  getPartyCodeOrLabel,
  hasUnifiedIdentityDoc,
  hasValidNobilityTitle,
  isMonarchCitizen,
  isUnaffiliatedParty,
  type NationId,
} from '../../data/ukData';
import type {
  ChristmasClaim,
  Citizen,
  Election,
  ElectionCandidate,
  ElectionContestedHouseId,
  ElectionOffice,
  GameSnapshot,
  GazetteEntry,
  InternalElection,
  NotaryDocument,
  WorldState,
} from '../../types/game';
import {
  ALL_HOUSE_IDS,
  CONTESTED_HOUSE_OPTIONS,
  REGIONAL_HOUSE_IDS,
  UNION_HOUSE_IDS,
  buildElectionTimelineStages,
  getCalendarScopeBadgeLabel,
  getContestedHouseLabel,
  getElectionContestedHouseIds,
  getElectionHouseTags,
  getElectionSeatCountPt,
  getHouseIdFromOffice,
  getHouseSeatCapacity,
  getLondonClockFormatted,
  getOfficialOfficeLabelPt,
  getOverdueElectionAlert,
  getScopeBadgeFromHouseIds,
  isRegionalHouseId,
  pickUnifiedCalendarElection,
  sanitizeElectionTitlePt,
} from '../../utils/electionCalendar';
import { isCitizenCurrentlyImprisoned } from '../../utils/moderation';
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
import { BritishBallotPaper } from '../BritishBallotPaper';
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

const OFFICE_LABELS: Partial<Record<ElectionOffice, string>> = {
  commons_mps: 'Casa dos Comuns (7 cadeiras)',
  lords_peers: 'Casa dos Lordes (7 cadeiras)',
  pm_commons: 'Chefia de Governo (Casa dos Comuns)',
  fm_england: 'Assembleia da Inglaterra',
  fm_scotland: 'Parlamento da Escócia',
  fm_wales: 'Parlamento do País de Gales',
  fm_ni: 'Assembleia da Irlanda do Norte',
  mayor_london: 'Jurisdição da União',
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
  notaryDocs = [],
  claims,
  initialSub,
  isRoyalAdmin,
  sessionToken,
  onSnapshot,
  onNavigate,
  onClaimGift,
  onNotify,
}: ElectionsViewProps) {
  const mapSectionRef = useRef<HTMLDivElement | null>(null);
  const [elecTab, setElecTab] = useState<'general' | 'internal' | 'schedule' | 'calendar' | 'tally_map'>(() =>
    initialSub?.startsWith('internal')
      ? 'internal'
      : initialSub === 'map'
      ? 'tally_map'
      : initialSub === 'schedule'
      ? 'schedule'
      : initialSub === 'calendar'
      ? 'calendar'
      : 'general'
  );
  const initialInternalId = initialSub?.startsWith('internal:')
    ? initialSub.slice('internal:'.length)
    : undefined;
  const [selectedElectionId, setSelectedElectionId] = useState<string>(elections[0]?.id || '');
  const [manifesto, setManifesto] = useState('');
  const [newTitle, setNewTitle] = useState('Eleição Geral do Reino Unido');
  const [selectedHouses, setSelectedHouses] = useState<ElectionContestedHouseId[]>(['commons']);
  const [candidacyStart, setCandidacyStart] = useState('');
  const [candidacyEnd, setCandidacyEnd] = useState('');
  const [judgmentStart, setJudgmentStart] = useState('');
  const [judgmentEnd, setJudgmentEnd] = useState('');
  const [campaignStart, setCampaignStart] = useState('');
  const [campaignEnd, setCampaignEnd] = useState('');
  const [votingStart, setVotingStart] = useState('');
  const [votingEnd, setVotingEnd] = useState('');
  const [coalitionTarget, setCoalitionTarget] = useState('LD');
  const [busy, setBusy] = useState(false);

  // Relógio de Londres atualizado a cada 30s para os selos do Calendário Eleitoral
  const [londonNow, setLondonNow] = useState<Date>(() => new Date());
  useEffect(() => {
    const id = window.setInterval(() => setLondonNow(new Date()), 30000);
    return () => window.clearInterval(id);
  }, []);

  // Edição do calendário de pleito existente
  const [editingCalendar, setEditingCalendar] = useState(false);
  const [editTitle, setEditTitle] = useState('');
  const [editCandStart, setEditCandStart] = useState('');
  const [editCandEnd, setEditCandEnd] = useState('');
  const [editJudgStart, setEditJudgStart] = useState('');
  const [editJudgEnd, setEditJudgEnd] = useState('');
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
    houseId?: ElectionContestedHouseId;
  } | null>(null);
  const [confirmReopen, setConfirmReopen] = useState(false);
  const [showJudgePanelInVoting, setShowJudgePanelInVoting] = useState(false);
  const [activeHouseId, setActiveHouseId] = useState<ElectionContestedHouseId>('commons');

  const commissionMembers = world.electoralCommission || [];
  const isElectoralCommissioner =
    !isRoyalAdmin &&
    (commissionMembers.some((s) => s.userId === me.userId) ||
      world.electoralCommissionPresidentId === me.userId ||
      world.electoralCommissionVicePresidentId === me.userId);
  const canManageElections = isElectoralCommissioner || isRoyalAdmin;

  const isMonarchOrCrown = isMonarchCitizen(me) || Boolean(me.isRoyalty);
  const hasCivilRegistry = hasUnifiedIdentityDoc(me, notaryDocs);
  const hasNobilityTitle = hasValidNobilityTitle(me.royalTitle);
  const isImprisoned = isCitizenCurrentlyImprisoned(me);

  const citizensById = useMemo(
    () => new Map(citizens.map((c) => [c.userId, c])),
    [citizens]
  );

  useEffect(() => {
    if (initialSub?.startsWith('internal')) {
      setElecTab('internal');
    } else if (initialSub === 'map') {
      setElecTab('tally_map');
      const timer = window.setTimeout(() => {
        mapSectionRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
      }, 120);
      return () => window.clearTimeout(timer);
    } else if (initialSub === 'schedule') {
      setElecTab('schedule');
    } else if (initialSub === 'calendar') {
      setElecTab('calendar');
    }
  }, [initialSub]);

  const activeElection =
    elections.find((e) => e.id === selectedElectionId) || elections[0] || null;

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

  const calendarElection = useMemo(
    () => pickUnifiedCalendarElection(elections),
    [elections]
  );

  const fallbackHouseId = getHouseIdFromOffice(activeElection?.office);
  const houseCandidates = useMemo(() => {
    if (!activeElection) return [];
    return [...(activeElection.candidates || [])]
      .filter((c) => (c.houseId || fallbackHouseId) === effectiveHouseId)
      .sort((a, b) => (b.votesCount || 0) - (a.votesCount || 0));
  }, [activeElection, effectiveHouseId, fallbackHouseId]);

  const approvedHouseCandidates = useMemo(
    () =>
      houseCandidates.filter(
        (c) => c.status === 'approved' && !isUnaffiliatedParty(c.party)
      ),
    [houseCandidates]
  );
  const nonApprovedHouseCandidates = useMemo(
    () => houseCandidates.filter((c) => c.status !== 'approved' || isUnaffiliatedParty(c.party)),
    [houseCandidates]
  );
  const candidatesForDisplay =
    activeElection?.status === 'voting' ? approvedHouseCandidates : houseCandidates;

  const overdueAlert = useMemo(
    () => getOverdueElectionAlert(activeElection, londonNow),
    [activeElection, londonNow]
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
    setEditJudgStart(el.judgmentStart || '');
    setEditJudgEnd(el.judgmentEnd || '');
    setEditCampStart(el.campaignStart || '');
    setEditCampEnd(el.campaignEnd || '');
    setEditVoteStart(el.votingStart || '');
    setEditVoteEnd(el.votingEnd || '');
    setEditingCalendar(true);
  }

  function resolvePrimaryOfficeAndScope(houses: ElectionContestedHouseId[]): {
    office: ElectionOffice;
    nationScope: 'uk' | NationId;
  } {
    if (houses.includes('commons')) return { office: 'commons_mps', nationScope: 'uk' };
    if (houses.includes('lords')) return { office: 'lords_peers', nationScope: 'uk' };
    if (houses.length === 1) {
      if (houses[0] === 'england') return { office: 'fm_england', nationScope: 'england' };
      if (houses[0] === 'scotland') return { office: 'fm_scotland', nationScope: 'scotland' };
      if (houses[0] === 'wales') return { office: 'fm_wales', nationScope: 'wales' };
      if (houses[0] === 'northern_ireland') return { office: 'fm_ni', nationScope: 'northern_ireland' };
    }
    return { office: 'fm_scotland', nationScope: 'uk' };
  }

  function toggleContestedHouse(id: ElectionContestedHouseId) {
    setSelectedHouses((prev) =>
      prev.includes(id) ? prev.filter((item) => item !== id) : [...prev, id]
    );
  }

  async function handleOpenElection(e: React.FormEvent) {
    e.preventDefault();
    if (!canManageElections) return;
    if (selectedHouses.length === 0) {
      onNotify('Selecione ao menos uma Casa ou Parlamento em disputa.');
      return;
    }
    if (!candidacyStart || !candidacyEnd || !judgmentStart || !judgmentEnd || !campaignStart || !campaignEnd || !votingStart || !votingEnd) {
      onNotify('Preencha data e hora de início e fim para as 4 etapas obrigatórias.');
      return;
    }
    const { office, nationScope } = resolvePrimaryOfficeAndScope(selectedHouses);
    setBusy(true);
    try {
      const next = await createElection(
        {
          title: newTitle.trim(),
          office,
          nationScope,
          contestedHouses: selectedHouses,
          candidacyStart,
          candidacyEnd,
          judgmentStart,
          judgmentEnd,
          campaignStart,
          campaignEnd,
          votingStart,
          votingEnd,
        },
        sessionToken
      );
      onSnapshot(next);
      if (next.elections?.[0]) {
        setSelectedElectionId(next.elections[0].id);
      }
      setElecTab('schedule');
      onNotify('Pleito e calendário publicados no Boletim Oficial da Comissão Eleitoral!');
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
          judgmentStart: editJudgStart.trim(),
          judgmentEnd: editJudgEnd.trim(),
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
    decision: 'approved' | 'rejected' | 'revoked',
    houseId: ElectionContestedHouseId = effectiveHouseId
  ) {
    if (!activeElection || !canManageElections) return;
    const reasonKey = `${activeElection.id}_${houseId}_${candidateUserId}`;
    const reason = (judgeReasons[reasonKey] || '').trim();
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
        sessionToken,
        houseId
      );
      onSnapshot(next);
      setJudgeReasons((prev) => ({
        ...prev,
        [reasonKey]: '',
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

  async function handleVote(candidateId: string, houseId: ElectionContestedHouseId = effectiveHouseId) {
    if (!activeElection) return;
    setBusy(true);
    try {
      const next = await castElectionBallot(activeElection.id, candidateId, sessionToken, houseId);
      onSnapshot(next);
      setConfirmCandidate(null);
      onNotify(`Voto confirmado na urna de ${getContestedHouseLabel(houseId)}!`);
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Não foi possível votar.');
    } finally {
      setBusy(false);
    }
  }

  async function handleRoyalQuickOpenElection() {
    if (!isRoyalAdmin) return;
    const houses: ElectionContestedHouseId[] = selectedHouses.length > 0 ? selectedHouses : ['commons'];
    const { office, nationScope } = resolvePrimaryOfficeAndScope(houses);
    setBusy(true);
    try {
      const next = await createElection(
        {
          title: newTitle.trim() || getOfficialOfficeLabelPt(office) || 'Eleição Geral Extraordinária',
          office,
          nationScope,
          contestedHouses: houses,
          candidacyStart: candidacyStart.trim() || undefined,
          candidacyEnd: candidacyEnd.trim() || undefined,
          judgmentStart: judgmentStart.trim() || undefined,
          judgmentEnd: judgmentEnd.trim() || undefined,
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
      setElecTab('schedule');
      onNotify('Nova eleição aberta manualmente pela Coroa!');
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
      if (nextStatus === 'candidacy') {
        setConfirmReopen(false);
      }
      onNotify(
        nextStatus === 'candidacy'
          ? 'Pleito reaberto para candidaturas em nova rodada (votos anteriores zerados)!'
          : nextStatus === 'campaign'
          ? 'Campanha eleitoral iniciada!'
          : nextStatus === 'voting'
          ? 'Urnas abertas em todo o Reino Unido!'
          : 'Apuração oficial concluída pela Comissão Eleitoral!'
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
    const agg = activeElection?.totalVotesByHouse?.[effectiveHouseId];
    const sumFromCands = (
      activeElection?.status === 'voting' ? approvedHouseCandidates : houseCandidates
    ).reduce((acc, c) => acc + (c.votesCount || 0), 0);
    if (typeof agg === 'number' && agg >= sumFromCands) return agg;
    return sumFromCands;
  }, [activeElection, effectiveHouseId, approvedHouseCandidates, houseCandidates]);

  const alreadyCandidate = houseCandidates.some((c) => c.userId === me.userId);
  const hasVotedInHouse = Boolean(
    activeElection &&
      (activeElection.votedHouses?.includes(effectiveHouseId) ||
        (!activeElection.votedHouses &&
          contestedHouses.length === 1 &&
          activeElection.hasVoted))
  );

  let candidacyBlockReason: string | null = null;
  if (activeElection) {
    if (isMonarchOrCrown) {
      candidacyBlockReason =
        'A Coroa mantém neutralidade política e é proibida de concorrer a cargos eletivos, mesmo possuindo documento oficial.';
    } else if (isImprisoned) {
      candidacyBlockReason =
        'Você cumpre pena no Sistema Penitenciário e está suspenso(a) de concorrer a eleições.';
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

  let voterBlockReason: string | null = null;
  if (activeElection && activeElection.status === 'voting') {
    if (isMonarchOrCrown) {
      voterBlockReason =
        'A Coroa mantém neutralidade política e não participa de votações';
    } else if (isImprisoned) {
      voterBlockReason =
        'Cidadãos cumprindo pena no Sistema Penitenciário estão temporariamente impedidos de votar.';
    } else if (!hasCivilRegistry) {
      voterBlockReason =
        'Você precisa emitir o Documento Oficial de Identidade e Registro Eleitoral no Cartório Real para participar da votação.';
    } else if (isRegionalHouseId(effectiveHouseId) && me.nation !== effectiveHouseId) {
      voterBlockReason = `Apenas eleitores com Registro Eleitoral vinculado a ${getNation(effectiveHouseId).name} podem votar para ${getContestedHouseLabel(effectiveHouseId)}.`;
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
      {/* Cabeçalho Institucional da Comissão Eleitoral */}
      <div className="rounded-3xl bg-[#0b1120] border border-[#d4af37]/35 text-white p-5 sm:p-6 shadow-md flex flex-wrap items-center justify-between gap-4">
        <div className="flex items-center gap-3.5">
          <div className="w-11 h-11 rounded-2xl bg-[#d4af37]/15 border border-[#d4af37]/40 flex items-center justify-center shrink-0">
            <Vote className="w-5 h-5 text-[#f5d77a]" />
          </div>
          <div>
            <div className="flex items-center gap-2">
              <UnionJackSvg className="w-4 h-2.5" />
              <span className="text-[11px] font-bold uppercase tracking-wider text-[#d4af37]">
                Comissão Eleitoral do Reino Unido
              </span>
            </div>
            <h2 className="font-display text-xl sm:text-2xl font-bold leading-tight mt-0.5 text-white">
              Eleições, Calendário &amp; Apuração
            </h2>
            <p className="text-xs text-slate-300 mt-0.5">
              Pleitos nacionais da União e parlamentos regionais com apuração oficial em tempo real.
            </p>
          </div>
        </div>
        <div className="px-3 py-1.5 rounded-xl bg-black/35 border border-[#d4af37]/30 text-[11px] text-slate-200 flex items-center gap-1.5 shrink-0">
          <Clock className="w-3.5 h-3.5 text-[#d4af37]" />
          <span className="font-mono-num">Londres: {getLondonClockFormatted(londonNow)}</span>
        </div>
      </div>

      {/* 5 Sub-abas oficiais em uma ÚNICA linha horizontal (sem quebrar linha, rolagem suave e barra oculta) */}
      <div className="flex flex-nowrap items-center gap-2 p-2 rounded-2xl bg-[#0b1120] border border-[#d4af37]/35 overflow-x-auto [scrollbar-width:none] [-ms-overflow-style:none] [&::-webkit-scrollbar]:hidden">
        <button
          type="button"
          onClick={() => setElecTab('general')}
          className={`px-3.5 py-2 rounded-xl text-xs font-bold flex items-center gap-1.5 transition-all whitespace-nowrap shrink-0 ${
            elecTab === 'general'
              ? 'bg-[#d4af37] text-[#0b1120] shadow-xs'
              : 'text-slate-300 hover:text-white hover:bg-white/5'
          }`}
        >
          <Vote className="w-3.5 h-3.5 shrink-0" />
          <span>Eleições Gerais</span>
          <span
            className={`px-1.5 py-0.5 rounded-full text-[10px] font-mono-num shrink-0 ${
              elecTab === 'general'
                ? 'bg-[#0b1120]/20 text-[#0b1120]'
                : 'bg-white/10 text-slate-200'
            }`}
          >
            {elections.filter((e) => e.status !== 'finished').length}
          </span>
        </button>
        <button
          type="button"
          onClick={() => setElecTab('internal')}
          className={`px-3.5 py-2 rounded-xl text-xs font-bold flex items-center gap-1.5 transition-all whitespace-nowrap shrink-0 ${
            elecTab === 'internal'
              ? 'bg-[#d4af37] text-[#0b1120] shadow-xs'
              : 'text-slate-300 hover:text-white hover:bg-white/5'
          }`}
        >
          <Users className="w-3.5 h-3.5 shrink-0" />
          <span>Eleições Internas</span>
          <span
            className={`px-1.5 py-0.5 rounded-full text-[10px] font-mono-num shrink-0 ${
              elecTab === 'internal'
                ? 'bg-[#0b1120]/20 text-[#0b1120]'
                : 'bg-white/10 text-slate-200'
            }`}
          >
            {internalElections.filter((e) => e.phase !== 'finished').length}
          </span>
        </button>
        <button
          type="button"
          onClick={() => setElecTab('schedule')}
          className={`px-3.5 py-2 rounded-xl text-xs font-bold flex items-center gap-1.5 transition-all whitespace-nowrap shrink-0 ${
            elecTab === 'schedule'
              ? 'bg-[#d4af37] text-[#0b1120] shadow-xs'
              : 'text-slate-300 hover:text-white hover:bg-white/5'
          }`}
        >
          <CalendarDays className="w-3.5 h-3.5 shrink-0" />
          <span>Calendário Eleitoral</span>
          <span
            className={`px-1.5 py-0.5 rounded-full text-[10px] font-mono-num shrink-0 ${
              elecTab === 'schedule'
                ? 'bg-[#0b1120]/20 text-[#0b1120]'
                : 'bg-white/10 text-slate-200'
            }`}
          >
            {calendarElection ? 1 : 0}
          </span>
        </button>
        <button
          type="button"
          onClick={() => setElecTab('calendar')}
          className={`px-3.5 py-2 rounded-xl text-xs font-bold flex items-center gap-1.5 transition-all whitespace-nowrap shrink-0 ${
            elecTab === 'calendar'
              ? 'bg-[#d4af37] text-[#0b1120] shadow-xs'
              : 'text-slate-300 hover:text-white hover:bg-white/5'
          }`}
        >
          <CalendarClock className="w-3.5 h-3.5 shrink-0" />
          <span>Novo Pleito &amp; Calendário</span>
        </button>
        <button
          type="button"
          onClick={() => setElecTab('tally_map')}
          className={`px-3.5 py-2 rounded-xl text-xs font-bold flex items-center gap-1.5 transition-all whitespace-nowrap shrink-0 ${
            elecTab === 'tally_map'
              ? 'bg-[#d4af37] text-[#0b1120] shadow-xs'
              : 'text-slate-300 hover:text-white hover:bg-white/5'
          }`}
        >
          <MapIcon className="w-3.5 h-3.5 shrink-0" />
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
            <strong>{hp.majorityNeeded}</strong>). Negocie aliança com outro partido em até 2 dias para receber o Convite Real e formar a Chefia de Governo.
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
                    ? 'Nacional · União'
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
                      <div className="text-xs font-bold text-white leading-snug">
                        {sanitizeElectionTitlePt(el.title)}
                      </div>
                      <div className="flex items-center justify-between gap-2 text-[11px] text-[var(--ink-soft)]">
                        <span className="truncate">{OFFICE_LABELS[el.office] || el.office}</span>
                        <span className="font-mono-num shrink-0">
                          {getElectionSeatCountPt(el)} cadeira(s)
                        </span>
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
                    <span className="font-mono-num">
                      {getElectionSeatCountPt(activeElection)} cadeira(s)
                    </span>
                    <span>·</span>
                    <span>
                      {activeElection.nationScope === 'uk'
                        ? 'União'
                        : getNation(activeElection.nationScope).name}
                    </span>
                  </div>
                  <h3 className="font-display text-xl font-bold mt-0.5">
                    {sanitizeElectionTitlePt(activeElection.title)}
                  </h3>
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
                  {canManageElections && activeElection.status !== 'candidacy' && (
                    <button
                      type="button"
                      disabled={busy}
                      onClick={() => setConfirmReopen(true)}
                      className="px-3.5 py-2 rounded-xl bg-amber-400 hover:bg-amber-300 text-slate-950 text-xs font-bold inline-flex items-center gap-1.5"
                    >
                      <RotateCcw className="w-3.5 h-3.5" />
                      <span>Reabrir para Candidaturas</span>
                    </button>
                  )}
                </div>
              </div>

              {/* Alerta visual quando o horário de Londres ultrapassa o fim previsto da etapa */}
              {canManageElections && overdueAlert && (
                <div className="p-3.5 rounded-2xl bg-amber-500/15 border border-amber-400/55 text-amber-100 text-xs flex flex-wrap items-center justify-between gap-3">
                  <div className="flex items-start gap-2.5 min-w-0 flex-1">
                    <AlertTriangle className="w-4 h-4 text-amber-300 shrink-0 mt-0.5" />
                    <div className="space-y-0.5">
                      <div className="font-bold text-amber-200">
                        Prazo encerrado · {overdueAlert.stageTitle} (Londres: {overdueAlert.deadlineLabel})
                      </div>
                      <p className="text-amber-100/90 leading-relaxed">{overdueAlert.message}</p>
                    </div>
                  </div>
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() => handleAdvancePhase(overdueAlert.recommendedAction)}
                    className="px-3.5 py-2 rounded-xl bg-amber-400 hover:bg-amber-300 text-slate-950 text-xs font-extrabold shrink-0"
                  >
                    {overdueAlert.recommendedLabel}
                  </button>
                </div>
              )}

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
                      const hVotes =
                        typeof activeElection.totalVotesByHouse?.[hId] === 'number'
                          ? activeElection.totalVotesByHouse[hId]
                          : (activeElection.candidates || [])
                              .filter(
                                (c) =>
                                  c.status === 'approved' &&
                                  (c.houseId || fallbackHouseId) === hId
                              )
                              .reduce((acc, c) => acc + (c.votesCount || 0), 0);
                      return (
                        <button
                          key={hId}
                          type="button"
                          onClick={() => setActiveHouseId(hId)}
                          className={`px-3 py-2 rounded-xl border text-xs font-bold flex items-center gap-2 transition-all ${
                            selected
                              ? 'bg-[#d4af37] text-[#0b1120] border-[#d4af37] shadow-xs'
                              : 'bg-[#0b1120] text-slate-200 border-white/15 hover:border-[#d4af37]/50'
                          }`}
                        >
                          <span>{getContestedHouseLabel(hId)}</span>
                          <span
                            className={`px-1.5 py-0.5 rounded-full text-[10px] font-mono-num ${
                              selected ? 'bg-[#0b1120]/20 text-[#0b1120]' : 'bg-white/10 text-slate-300'
                            }`}
                          >
                            {activeElection.status === 'voting'
                              ? `${getHouseSeatCapacity(hId)} vag. · Voto secreto`
                              : `${getHouseSeatCapacity(hId)} vag. · ${hVotes} voto(s)`}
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

              {canManageElections && editingCalendar && (
                <form
                  onSubmit={handleSaveCalendar}
                  className="p-4 rounded-2xl bg-[#0b1120] border border-[#d4af37]/45 space-y-3"
                >
                  <div className="text-xs font-bold text-[#f5d77a]">
                    Editar Calendário Oficial do Pleito (publicado no Boletim Oficial · horário de Londres)
                  </div>
                  <input
                    type="text"
                    required
                    maxLength={120}
                    value={editTitle}
                    onChange={(e) => setEditTitle(e.target.value)}
                    placeholder="Título do pleito"
                    className="w-full px-3 py-2 rounded-xl border border-white/15 bg-[#111c36] text-xs text-white"
                  />
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 text-[11px]">
                    <label className="space-y-1">
                      <span className="text-slate-300 font-semibold">1. Registro de Candidaturas — Início</span>
                      <input type="datetime-local" value={editCandStart} onChange={(e) => setEditCandStart(e.target.value)} className="w-full px-2.5 py-1.5 rounded-lg border border-white/15 bg-[#111c36] text-white" />
                    </label>
                    <label className="space-y-1">
                      <span className="text-slate-300 font-semibold">1. Registro de Candidaturas — Fim</span>
                      <input type="datetime-local" value={editCandEnd} onChange={(e) => setEditCandEnd(e.target.value)} className="w-full px-2.5 py-1.5 rounded-lg border border-white/15 bg-[#111c36] text-white" />
                    </label>
                    <label className="space-y-1">
                      <span className="text-slate-300 font-semibold">2. Julgamento de Candidaturas — Início</span>
                      <input type="datetime-local" value={editJudgStart} onChange={(e) => setEditJudgStart(e.target.value)} className="w-full px-2.5 py-1.5 rounded-lg border border-white/15 bg-[#111c36] text-white" />
                    </label>
                    <label className="space-y-1">
                      <span className="text-slate-300 font-semibold">2. Julgamento de Candidaturas — Fim</span>
                      <input type="datetime-local" value={editJudgEnd} onChange={(e) => setEditJudgEnd(e.target.value)} className="w-full px-2.5 py-1.5 rounded-lg border border-white/15 bg-[#111c36] text-white" />
                    </label>
                    <label className="space-y-1">
                      <span className="text-slate-300 font-semibold">3. Campanha Eleitoral — Início</span>
                      <input type="datetime-local" value={editCampStart} onChange={(e) => setEditCampStart(e.target.value)} className="w-full px-2.5 py-1.5 rounded-lg border border-white/15 bg-[#111c36] text-white" />
                    </label>
                    <label className="space-y-1">
                      <span className="text-slate-300 font-semibold">3. Campanha Eleitoral — Fim</span>
                      <input type="datetime-local" value={editCampEnd} onChange={(e) => setEditCampEnd(e.target.value)} className="w-full px-2.5 py-1.5 rounded-lg border border-white/15 bg-[#111c36] text-white" />
                    </label>
                    <label className="space-y-1">
                      <span className="text-slate-300 font-semibold">4. Votação / Urnas — Início</span>
                      <input type="datetime-local" value={editVoteStart} onChange={(e) => setEditVoteStart(e.target.value)} className="w-full px-2.5 py-1.5 rounded-lg border border-white/15 bg-[#111c36] text-white" />
                    </label>
                    <label className="space-y-1">
                      <span className="text-slate-300 font-semibold">4. Votação / Urnas — Fim</span>
                      <input type="datetime-local" value={editVoteEnd} onChange={(e) => setEditVoteEnd(e.target.value)} className="w-full px-2.5 py-1.5 rounded-lg border border-white/15 bg-[#111c36] text-white" />
                    </label>
                  </div>
                  <div className="flex justify-end gap-2">
                    <button
                      type="button"
                      onClick={() => setEditingCalendar(false)}
                      className="px-3 py-1.5 rounded-xl border border-white/20 text-xs text-slate-200"
                    >
                      Cancelar
                    </button>
                    <button
                      type="submit"
                      disabled={busy}
                      className="px-4 py-1.5 rounded-xl bg-[#d4af37] text-[#0b1120] text-xs font-bold"
                    >
                      Salvar Calendário no Boletim
                    </button>
                  </div>
                </form>
              )}

              {(() => {
                const stages = buildElectionTimelineStages(activeElection, londonNow);
                return (
                  <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-2 text-[11px]">
                    {stages.map((st) => (
                      <div
                        key={st.key}
                        className="p-2.5 rounded-xl bg-[#0b1120] border border-[#d4af37]/25 space-y-1"
                      >
                        <div className="flex items-center justify-between gap-1">
                          <span className="font-bold text-[#f5d77a] truncate">
                            {st.number}. {st.title}
                          </span>
                        </div>
                        <span className={`inline-block px-1.5 py-0.5 rounded text-[9px] font-extrabold tracking-wide ${st.badgeClass}`}>
                          {st.status}
                        </span>
                        <div className="text-slate-300 leading-snug">
                          {st.startLabel} — {st.endLabel}
                        </div>
                      </div>
                    ))}
                  </div>
                );
              })()}

              {activeElection.status === 'finished' &&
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
                            <span className="px-2 py-0.5 rounded bg-[#0b1120]/60 border border-amber-300/30 font-mono-num font-semibold">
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

              {activeElection.status === 'candidacy' && !isMonarchOrCrown && !alreadyCandidate && (
                candidacyBlockReason ? (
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
                    {!hasCivilRegistry && !isImprisoned && onNavigate && (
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

              {isMonarchOrCrown && activeElection.status === 'candidacy' && (
                <div className="p-3 rounded-xl bg-amber-500/15 border border-amber-400/40 text-amber-100 text-xs">
                  A Coroa permanece suprapartidária e não concorre a cargos eletivos — outros cidadãos devem se candidatar antes de abrir as urnas.
                </div>
              )}

              {/* Votação Unificada — Cédula Oficial Britânica (voto secreto) */}
              {activeElection.status === 'voting' && (
                <div className="space-y-4">
                  <div className="flex flex-wrap items-center justify-between gap-2 px-3.5 py-2.5 rounded-xl bg-[#0b1120] border border-[#d4af37]/35 text-xs">
                    <span className="flex items-center gap-2 font-bold text-[#f5d77a]">
                      <Lock className="w-3.5 h-3.5" />
                      <span>Voto secreto — apuração oculta até o encerramento oficial</span>
                    </span>
                    <span className="text-[11px] text-slate-300">
                      Urnas abertas em todo o Reino Unido
                    </span>
                  </div>

                  {ballotGlobalBlockReason ? (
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

                  {/* Gestão recolhível para Comissão/Admin sem exibir contagens de votos */}
                  {canManageElections && houseCandidates.length > 0 && (
                    <div className="pt-1">
                      <button
                        type="button"
                        onClick={() => setShowJudgePanelInVoting((v) => !v)}
                        className="w-full px-3.5 py-2.5 rounded-xl bg-[#0b1120] border border-[#d4af37]/35 text-xs font-bold text-[#f5d77a] flex items-center justify-between"
                      >
                        <span className="flex items-center gap-2">
                          <Gavel className="w-3.5 h-3.5" />
                          <span>
                            Gestão &amp; Julgamento de Candidaturas ({houseCandidates.length} · {nonApprovedHouseCandidates.length} fora da urna)
                          </span>
                        </span>
                        {showJudgePanelInVoting ? (
                          <ChevronUp className="w-4 h-4" />
                        ) : (
                          <ChevronDown className="w-4 h-4" />
                        )}
                      </button>

                      {showJudgePanelInVoting && (
                        <div className="mt-2.5 space-y-2.5 p-3 rounded-2xl bg-[#0b1120]/70 border border-white/10">
                          <p className="text-[11px] text-slate-300">
                            Candidaturas pendentes, indeferidas, cassadas ou sem partido ficam ocultas da Cédula Oficial. Contagens de votos permanecem sigilosas até o encerramento.
                          </p>
                          {houseCandidates.map((cand) => {
                            const st = cand.status || 'pending';
                            const statusMeta = CANDIDATE_STATUS_META[st];
                            const candHouse = cand.houseId || fallbackHouseId;
                            const reasonKey = `${activeElection.id}_${candHouse}_${cand.userId}`;
                            const unaffiliated = isUnaffiliatedParty(cand.party);
                            const partyObj = getParty(cand.party);
                            return (
                              <div
                                key={`${candHouse}-mgmt-${cand.userId}`}
                                className="p-3 rounded-xl bg-[var(--card)] border border-[var(--line)] space-y-2"
                              >
                                <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                                  <div className="flex flex-wrap items-center gap-2">
                                    {!unaffiliated && (
                                      <span
                                        className="px-2 py-0.5 rounded text-[10px] font-bold text-white"
                                        style={{ backgroundColor: partyObj.color }}
                                      >
                                        {partyObj.code}
                                      </span>
                                    )}
                                    <span className="font-bold text-white">{cand.politicalName}</span>
                                    <span className={`px-2 py-0.5 rounded text-[10px] font-bold ${statusMeta.className}`}>
                                      {statusMeta.label}
                                    </span>
                                    {unaffiliated && (
                                      <span className="px-2 py-0.5 rounded text-[10px] font-bold bg-rose-500/20 text-rose-200 border border-rose-400/30">
                                        Sem filiação partidária
                                      </span>
                                    )}
                                  </div>
                                  <span className="text-[11px] text-[var(--ink-soft)]">
                                    {getNation(cand.nation).name}
                                  </span>
                                </div>
                                {cand.judgmentReason && (
                                  <div className="text-[11px] text-slate-300">
                                    <strong>Motivo:</strong> {cand.judgmentReason}
                                  </div>
                                )}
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
                                    onClick={() => handleJudgeCandidate(cand.userId, 'approved', candHouse)}
                                    className="px-3 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white text-[11px] font-bold flex items-center gap-1"
                                  >
                                    <CheckCircle2 className="w-3.5 h-3.5" />
                                    <span>Deferir</span>
                                  </button>
                                  <button
                                    type="button"
                                    disabled={busy}
                                    onClick={() => handleJudgeCandidate(cand.userId, 'rejected', candHouse)}
                                    className="px-3 py-1.5 rounded-lg bg-rose-600 hover:bg-rose-500 text-white text-[11px] font-bold flex items-center gap-1"
                                  >
                                    <XCircle className="w-3.5 h-3.5" />
                                    <span>Indeferir</span>
                                  </button>
                                  <button
                                    type="button"
                                    disabled={busy}
                                    onClick={() => handleJudgeCandidate(cand.userId, 'revoked', candHouse)}
                                    className="px-3 py-1.5 rounded-lg bg-amber-600 hover:bg-amber-500 text-white text-[11px] font-bold flex items-center gap-1"
                                  >
                                    <Ban className="w-3.5 h-3.5" />
                                    <span>Cassar</span>
                                  </button>
                                </div>
                              </div>
                            );
                          })}
                        </div>
                      )}
                    </div>
                  )}
                </div>
              )}

              {/* Lista de Candidaturas nas fases de candidatura, campanha e resultado */}
              {activeElection.status !== 'voting' && (
                <div className="space-y-3">
                  <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-[var(--ink-soft)]">
                    <span className="flex items-center gap-1.5">
                      <Users className="w-4 h-4" />
                      <span>
                        Candidaturas Registradas — {getContestedHouseLabel(effectiveHouseId)} ({houseCandidates.length})
                      </span>
                    </span>
                    {activeElection.status === 'finished' && (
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
                        const houseVotesMap = activeElection.votesByHouse?.[effectiveHouseId];
                        const candVotes =
                          typeof houseVotesMap?.[cand.userId] === 'number'
                            ? houseVotesMap[cand.userId]
                            : cand.votesCount || 0;
                        const pct = totalVotes > 0 ? Math.round((candVotes / totalVotes) * 100) : 0;
                        const st = cand.status || 'pending';
                        const statusMeta = CANDIDATE_STATUS_META[st];
                        const candHouse = cand.houseId || fallbackHouseId;
                        const reasonKey = `${activeElection.id}_${candHouse}_${cand.userId}`;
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
                                    {!unaffiliated && (
                                      <span
                                        className="px-2 py-0.5 rounded text-[10px] font-bold text-white"
                                        style={{ backgroundColor: partyObj.color }}
                                      >
                                        {partyObj.code}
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
                              {activeElection.status === 'finished' && (
                                <div className="text-right shrink-0">
                                  <div className="font-mono-num text-sm font-bold">
                                    {candVotes} votos
                                  </div>
                                  <div className="font-mono-num text-[11px] text-[var(--ink-soft)]">
                                    {pct}%
                                  </div>
                                </div>
                              )}
                            </div>

                            {activeElection.status === 'finished' && (
                              <div className="w-full h-2 rounded-full bg-[var(--line)] overflow-hidden">
                                <div
                                  className="h-full transition-all duration-300"
                                  style={{ width: `${pct}%`, backgroundColor: barColor }}
                                />
                              </div>
                            )}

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
                                    onClick={() => handleJudgeCandidate(cand.userId, 'approved', candHouse)}
                                    className="px-3 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white text-[11px] font-bold flex items-center gap-1"
                                  >
                                    <CheckCircle2 className="w-3.5 h-3.5" />
                                    <span>Deferir</span>
                                  </button>
                                  <button
                                    type="button"
                                    disabled={busy}
                                    onClick={() => handleJudgeCandidate(cand.userId, 'rejected', candHouse)}
                                    className="px-3 py-1.5 rounded-lg bg-rose-600 hover:bg-rose-500 text-white text-[11px] font-bold flex items-center gap-1"
                                  >
                                    <XCircle className="w-3.5 h-3.5" />
                                    <span>Indeferir</span>
                                  </button>
                                  <button
                                    type="button"
                                    disabled={busy}
                                    onClick={() => handleJudgeCandidate(cand.userId, 'revoked', candHouse)}
                                    className="px-3 py-1.5 rounded-lg bg-amber-600 hover:bg-amber-500 text-white text-[11px] font-bold flex items-center gap-1"
                                  >
                                    <Ban className="w-3.5 h-3.5" />
                                    <span>Cassar</span>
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
              para{' '}
              <strong>{getContestedHouseLabel(confirmCandidate.houseId || effectiveHouseId)}</strong>{' '}
              ({sanitizeElectionTitlePt(activeElection.title)})?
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
                onClick={() =>
                  handleVote(
                    confirmCandidate.userId,
                    confirmCandidate.houseId || effectiveHouseId
                  )
                }
                className="flex-1 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-xs font-bold"
              >
                CONFIRMAR VOTO
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Modal de Confirmação de Reabertura (sem window.confirm) */}
      {confirmReopen && activeElection && (
        <div
          className="fixed inset-0 z-50 bg-black/75 backdrop-blur-xs flex items-center justify-center p-4"
          onClick={() => setConfirmReopen(false)}
        >
          <div
            className="max-w-sm w-full rounded-3xl bg-[#0B1E45] border border-amber-400/50 p-6 space-y-4 text-white text-center shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <AlertTriangle className="w-10 h-10 mx-auto text-amber-300" />
            <h3 className="font-display text-lg font-bold">Reabrir Pleito para Candidaturas?</h3>
            <p className="text-xs text-blue-100 leading-relaxed">
              Esta ação iniciará uma nova rodada (rodada {(activeElection.round || 1) + 1}) para{' '}
              <strong>{sanitizeElectionTitlePt(activeElection.title)}</strong> e{' '}
              <strong className="text-amber-300">
                zerará todos os votos computados anteriormente
              </strong>{' '}
              para garantir uma nova votação limpa. Deseja continuar?
            </p>
            <div className="flex gap-2">
              <button
                type="button"
                onClick={() => setConfirmReopen(false)}
                className="flex-1 py-2.5 rounded-xl bg-white/15 text-xs font-semibold"
              >
                Cancelar
              </button>
              <button
                type="button"
                disabled={busy}
                onClick={() => handleAdvancePhase('candidacy')}
                className="flex-1 py-2.5 rounded-xl bg-amber-400 hover:bg-amber-300 text-slate-950 text-xs font-extrabold"
              >
                Confirmar Reabertura
              </button>
            </div>
          </div>
        </div>
      )}
        </>
      )}

      {/* SUB-ABA: CALENDÁRIO ELEITORAL (Linha do Tempo Vertical Ponto a Ponto) */}
      {elecTab === 'schedule' && (
        <div className="space-y-5">
          <div className="bg-[#0b1120] border border-[#d4af37]/35 rounded-2xl p-4 sm:p-5 flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-3">
              <div className="w-10 h-10 rounded-xl bg-[#d4af37]/15 border border-[#d4af37]/40 flex items-center justify-center shrink-0">
                <CalendarDays className="w-5 h-5 text-[#d4af37]" />
              </div>
              <div>
                <h3 className="font-display text-lg font-bold text-white">
                  Calendário Eleitoral Oficial
                </h3>
                <p className="text-xs text-slate-300">
                  Acompanhe cada etapa ponto a ponto com status calculado pelo relógio de Londres.
                </p>
              </div>
            </div>
            <div className="px-3 py-1.5 rounded-xl bg-black/35 border border-[#d4af37]/30 text-xs text-[#f5d77a] font-mono-num flex items-center gap-1.5">
              <Clock className="w-3.5 h-3.5" />
              <span>Horário de Londres: {getLondonClockFormatted(londonNow)}</span>
            </div>
          </div>

          {!calendarElection ? (
            <div className="bg-[#0b1120] border border-[#d4af37]/25 rounded-2xl p-8 text-center space-y-2">
              <CalendarDays className="w-8 h-8 text-[#d4af37]/60 mx-auto" />
              <p className="text-sm font-bold text-white">Nenhum calendário eleitoral publicado</p>
              <p className="text-xs text-slate-400">
                Assim que a Comissão Eleitoral publicar um pleito em &ldquo;Novo Pleito &amp; Calendário&rdquo;, o calendário unificado aparecerá aqui com as 4 etapas.
              </p>
            </div>
          ) : (() => {
            const el = calendarElection;
            const houseTags = getElectionHouseTags(el);
            const scopeBadge = getCalendarScopeBadgeLabel(el);
            const seatsCount = getElectionSeatCountPt(el);
            const stages = buildElectionTimelineStages(el, londonNow);
            const registrationStage = stages[0];
            const isRegistrationOpen =
              el.status !== 'finished' && registrationStage.status === 'ABERTO';

            return (
              <article
                key={el.id}
                className="bg-[#0b1120] border border-[#d4af37]/40 rounded-3xl p-5 sm:p-6 shadow-xl space-y-5"
              >
                {/* Cabeçalho Único do Calendário Vigente */}
                <div className="space-y-3 border-b border-[#d4af37]/25 pb-4">
                  <div className="flex flex-wrap items-start justify-between gap-2">
                    <div className="space-y-2 min-w-0">
                      <h4 className="font-display text-xl font-bold text-white leading-snug">
                        {sanitizeElectionTitlePt(el.title)}
                      </h4>
                      <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-[#d4af37]/15 border border-[#d4af37]/55 text-[11px] font-bold text-[#f5d77a]">
                        <CalendarDays className="w-3.5 h-3.5 text-[#d4af37] shrink-0" />
                        <span>{scopeBadge}</span>
                      </div>
                    </div>
                    <span className="px-2.5 py-1 rounded-lg bg-[#111c36] border border-[#d4af37]/30 text-[11px] font-bold font-mono-num text-[#f5d77a] shrink-0">
                      {seatsCount} cadeira(s)
                    </span>
                  </div>

                  {/* Etiquetas Douradas das Casas/Parlamentos Participantes */}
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
                    <div key={st.key} className="relative space-y-1">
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
                          {st.status}
                        </span>
                      </div>
                      <div className="text-xs text-slate-300 font-mono-num">
                        <span>Início: {st.startLabel}</span>
                        <span className="mx-1.5 text-[#d4af37]/60">•</span>
                        <span>Fim: {st.endLabel}</span>
                      </div>
                    </div>
                  ))}
                </div>

                {/* Rodapé */}
                <div className="pt-3 border-t border-white/10 flex flex-wrap items-center justify-between gap-2">
                  <button
                    type="button"
                    onClick={() => {
                      setSelectedElectionId(el.id);
                      setElecTab('general');
                    }}
                    className="text-xs font-semibold text-slate-300 hover:text-[#f5d77a] transition-colors"
                  >
                    Abrir detalhes do pleito →
                  </button>
                  {isRegistrationOpen && !isRoyalAdmin && (
                    <button
                      type="button"
                      onClick={() => {
                        setSelectedElectionId(el.id);
                        setElecTab('general');
                      }}
                      className="px-4 py-2 rounded-xl bg-[#d4af37] hover:bg-[#e8c966] text-[#0b1120] text-xs font-bold transition-colors"
                    >
                      Registrar Candidatura
                    </button>
                  )}
                </div>
              </article>
            );
          })()}

          {/* Boletim Oficial compacto dentro do Calendário */}
          <div className="bg-[#0b1120] border border-[#d4af37]/25 rounded-2xl p-5 space-y-3">
            <div className="flex items-center justify-between border-b border-white/10 pb-2.5">
              <div className="flex items-center gap-2">
                <FileText className="w-4 h-4 text-[#d4af37]" />
                <h4 className="font-display text-base font-bold text-white">
                  Comissão Eleitoral — Decisões e Boletim Oficial
                </h4>
              </div>
              <span className="text-[11px] font-mono-num text-[#f5d77a]">
                {commissionBulletin.length} registro(s)
              </span>
            </div>
            {commissionBulletin.length === 0 ? (
              <p className="text-xs text-slate-400">Nenhuma publicação oficial registrada ainda.</p>
            ) : (
              <div className="space-y-2 max-h-64 overflow-y-auto pr-1">
                {commissionBulletin.slice(0, 6).map((entry) => (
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

      {/* SUB-ABA: NOVO PLEITO & CALENDÁRIO */}
      {elecTab === 'calendar' && (
        canManageElections ? (
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
            <form
              onSubmit={handleOpenElection}
              className="lg:col-span-8 bg-[#0b1120] border border-[#d4af37]/35 rounded-2xl p-5 space-y-5 shadow-md text-white"
            >
              <div className="flex items-center gap-2.5 border-b border-[#d4af37]/20 pb-3">
                <CalendarClock className="w-5 h-5 text-[#d4af37]" />
                <div>
                  <h3 className="font-display text-lg font-bold text-white">
                    Convocar Novo Pleito &amp; Calendário
                  </h3>
                  <p className="text-[11px] text-slate-300">
                    Escolha as Casas e Parlamentos em disputa e defina data e hora das 4 etapas obrigatórias (horário de Londres).
                  </p>
                </div>
              </div>

              <label className="block space-y-1 text-xs">
                <span className="text-slate-200 font-bold">Título do Pleito</span>
                <input
                  type="text"
                  required
                  maxLength={120}
                  value={newTitle}
                  onChange={(e) => setNewTitle(e.target.value)}
                  placeholder="Ex.: Eleições Gerais do Reino Unido"
                  className="w-full px-3.5 py-2.5 rounded-xl border border-[#d4af37]/30 bg-[#111c36] text-white placeholder:text-slate-400 focus:border-[#d4af37] outline-none"
                />
              </label>

              {/* Seleção Múltipla: Casas & Parlamentos em Disputa */}
              <div className="space-y-2.5">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="text-xs font-bold text-[#f5d77a]">
                    Casas &amp; Parlamentos em Disputa
                  </span>
                  <div className="flex flex-wrap gap-1.5">
                    <button
                      type="button"
                      onClick={() => setSelectedHouses([...UNION_HOUSE_IDS])}
                      className="px-2.5 py-1 rounded-lg bg-[#111c36] hover:bg-white/10 border border-[#d4af37]/35 text-[11px] font-bold text-[#f5d77a] transition-colors"
                    >
                      Marcar Só União
                    </button>
                    <button
                      type="button"
                      onClick={() => setSelectedHouses([...REGIONAL_HOUSE_IDS])}
                      className="px-2.5 py-1 rounded-lg bg-[#111c36] hover:bg-white/10 border border-[#d4af37]/35 text-[11px] font-bold text-[#f5d77a] transition-colors"
                    >
                      Marcar Só Regionais
                    </button>
                    <button
                      type="button"
                      onClick={() => setSelectedHouses([...ALL_HOUSE_IDS])}
                      className="px-2.5 py-1 rounded-lg bg-[#d4af37]/20 hover:bg-[#d4af37]/30 border border-[#d4af37]/60 text-[11px] font-bold text-[#f5d77a] transition-colors"
                    >
                      Marcar Todos
                    </button>
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                  {CONTESTED_HOUSE_OPTIONS.map((opt) => {
                    const checked = selectedHouses.includes(opt.id);
                    return (
                      <button
                        key={opt.id}
                        type="button"
                        onClick={() => toggleContestedHouse(opt.id)}
                        className={`p-3 rounded-xl border text-left flex items-center gap-3 transition-all ${
                          checked
                            ? 'bg-[#d4af37]/20 border-[#d4af37] text-white'
                            : 'bg-[#111c36] border-white/10 text-slate-300 hover:border-[#d4af37]/40'
                        }`}
                      >
                        <span
                          className={`w-5 h-5 rounded-md border flex items-center justify-center shrink-0 ${
                            checked
                              ? 'bg-[#d4af37] border-[#d4af37] text-[#0b1120]'
                              : 'bg-transparent border-slate-500'
                          }`}
                        >
                          {checked && <Check className="w-3.5 h-3.5 stroke-[3]" />}
                        </span>
                        <div className="min-w-0">
                          <div className="text-xs font-bold leading-tight">{opt.label}</div>
                          <div className="text-[10px] text-slate-400">
                            {opt.group === 'union' ? 'União' : 'Parlamento Regional'}
                          </div>
                        </div>
                      </button>
                    );
                  })}
                </div>

                {selectedHouses.length > 0 && (
                  <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-[#d4af37]/15 border border-[#d4af37]/50 text-[11px] font-bold text-[#f5d77a]">
                    <CalendarDays className="w-3.5 h-3.5 text-[#d4af37] shrink-0" />
                    <span>{getScopeBadgeFromHouseIds(selectedHouses)}</span>
                  </div>
                )}
              </div>

              {/* 4 Etapas Obrigatórias (Data e Hora de Início e Fim) */}
              <div className="space-y-3 pt-2 border-t border-white/10">
                <div className="text-xs font-bold text-[#f5d77a]">
                  Cronograma das 4 Etapas Obrigatórias (Data e Hora — Horário de Londres)
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
                  <div className="sm:col-span-2 p-3 rounded-xl bg-[#111c36] border border-white/10 space-y-2">
                    <div className="font-bold text-white">1. Registro de Candidaturas</div>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                      <label className="space-y-1">
                        <span className="text-[11px] text-slate-300">Data e Hora de Início</span>
                        <input type="datetime-local" required value={candidacyStart} onChange={(e) => setCandidacyStart(e.target.value)} className="w-full px-3 py-2 rounded-lg border border-white/15 bg-[#0b1120] text-white" />
                      </label>
                      <label className="space-y-1">
                        <span className="text-[11px] text-slate-300">Data e Hora de Fim</span>
                        <input type="datetime-local" required value={candidacyEnd} onChange={(e) => setCandidacyEnd(e.target.value)} className="w-full px-3 py-2 rounded-lg border border-white/15 bg-[#0b1120] text-white" />
                      </label>
                    </div>
                  </div>

                  <div className="sm:col-span-2 p-3 rounded-xl bg-[#111c36] border border-white/10 space-y-2">
                    <div className="font-bold text-white">2. Julgamento de Candidaturas</div>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                      <label className="space-y-1">
                        <span className="text-[11px] text-slate-300">Data e Hora de Início</span>
                        <input type="datetime-local" required value={judgmentStart} onChange={(e) => setJudgmentStart(e.target.value)} className="w-full px-3 py-2 rounded-lg border border-white/15 bg-[#0b1120] text-white" />
                      </label>
                      <label className="space-y-1">
                        <span className="text-[11px] text-slate-300">Data e Hora de Fim</span>
                        <input type="datetime-local" required value={judgmentEnd} onChange={(e) => setJudgmentEnd(e.target.value)} className="w-full px-3 py-2 rounded-lg border border-white/15 bg-[#0b1120] text-white" />
                      </label>
                    </div>
                  </div>

                  <div className="sm:col-span-2 p-3 rounded-xl bg-[#111c36] border border-white/10 space-y-2">
                    <div className="font-bold text-white">3. Campanha Eleitoral</div>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                      <label className="space-y-1">
                        <span className="text-[11px] text-slate-300">Data e Hora de Início</span>
                        <input type="datetime-local" required value={campaignStart} onChange={(e) => setCampaignStart(e.target.value)} className="w-full px-3 py-2 rounded-lg border border-white/15 bg-[#0b1120] text-white" />
                      </label>
                      <label className="space-y-1">
                        <span className="text-[11px] text-slate-300">Data e Hora de Fim</span>
                        <input type="datetime-local" required value={campaignEnd} onChange={(e) => setCampaignEnd(e.target.value)} className="w-full px-3 py-2 rounded-lg border border-white/15 bg-[#0b1120] text-white" />
                      </label>
                    </div>
                  </div>

                  <div className="sm:col-span-2 p-3 rounded-xl bg-[#111c36] border border-white/10 space-y-2">
                    <div className="font-bold text-white">4. Votação / Urnas</div>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                      <label className="space-y-1">
                        <span className="text-[11px] text-slate-300">Data e Hora de Início</span>
                        <input type="datetime-local" required value={votingStart} onChange={(e) => setVotingStart(e.target.value)} className="w-full px-3 py-2 rounded-lg border border-white/15 bg-[#0b1120] text-white" />
                      </label>
                      <label className="space-y-1">
                        <span className="text-[11px] text-slate-300">Data e Hora de Fim</span>
                        <input type="datetime-local" required value={votingEnd} onChange={(e) => setVotingEnd(e.target.value)} className="w-full px-3 py-2 rounded-lg border border-white/15 bg-[#0b1120] text-white" />
                      </label>
                    </div>
                  </div>
                </div>
              </div>

              <button
                type="submit"
                disabled={busy}
                className="w-full py-3 px-4 rounded-xl bg-[#d4af37] hover:bg-[#e8c966] text-[#0b1120] text-xs font-extrabold transition-colors"
              >
                Publicar Pleito, Calendário &amp; Boletim Oficial
              </button>
            </form>

            <div className="lg:col-span-4 bg-[#0b1120] border border-[#d4af37]/25 rounded-2xl p-5 space-y-3 h-fit text-white">
              <h4 className="font-display text-base font-bold text-[#f5d77a]">
                Publicação Automática
              </h4>
              <p className="text-xs text-slate-300 leading-relaxed">
                Ao publicar, o pleito aparecerá imediatamente na aba <strong>Calendário Eleitoral</strong> em linha do tempo vertical com as etiquetas douradas das Casas selecionadas e será registrado automaticamente no mural <strong>Comissão Eleitoral — Decisões e Boletim Oficial</strong>.
              </p>
              <div className="p-3 rounded-xl bg-[#111c36] border border-[#d4af37]/25 text-[11px] text-slate-200 space-y-1">
                <div className="font-bold text-[#f5d77a]">Cadeiras da União</div>
                <div>• Casa dos Comuns: 7 cadeiras</div>
                <div>• Casa dos Lordes: 7 cadeiras (título de nobreza obrigatório)</div>
              </div>
              <div className="p-3 rounded-xl bg-[#111c36] border border-[#d4af37]/25 text-[11px] text-slate-200 space-y-1">
                <div className="font-bold text-[#f5d77a]">Parlamentos Regionais</div>
                <div>• Assembleia da Inglaterra: 7 cadeiras</div>
                <div>• Parlamento da Escócia: 7 cadeiras</div>
                <div>• Parlamento do País de Gales: 7 cadeiras</div>
                <div>• Assembleia da Irlanda do Norte: 7 cadeiras</div>
              </div>
              {isRoyalAdmin && (
                <button
                  type="button"
                  disabled={busy}
                  onClick={handleRoyalQuickOpenElection}
                  className="w-full py-2.5 px-3 rounded-xl bg-white/10 hover:bg-white/15 border border-[#d4af37]/45 text-[#f5d77a] text-xs font-bold"
                >
                  Abertura Rápida pela Coroa
                </button>
              )}
            </div>
          </div>
        ) : (
          <div className="bg-[#0b1120] border border-[#d4af37]/30 rounded-2xl p-6 text-center space-y-2 text-white">
            <ShieldAlert className="w-8 h-8 text-[#d4af37] mx-auto" />
            <h3 className="font-display text-lg font-bold">Acesso Restrito à Comissão Eleitoral</h3>
            <p className="text-xs text-slate-300 max-w-md mx-auto">
              Apenas integrantes da Comissão Eleitoral do Reino Unido ou a Administração (Coroa) podem convocar novos pleitos e publicar o calendário oficial. Consulte os pleitos publicados na aba <strong>Calendário Eleitoral</strong>.
            </p>
          </div>
        )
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
              activeHouseId={effectiveHouseId}
              onChangeHouseId={setActiveHouseId}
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
