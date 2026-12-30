import React, { useEffect, useState } from 'react';
import { HmPrisonPanel } from './HmPrisonPanel';
import {
  AlertTriangle,
  ArrowLeft,
  Award,
  Ban,
  BarChart3,
  Briefcase,
  CalendarClock,
  Check,
  CheckCircle2,
  Clock,
  FileCheck2,
  FileText,
  FolderArchive,
  Gavel,
  Lock,
  Mail,
  Pencil,
  PenLine,
  RotateCcw,
  Scale,
  ScrollText,
  Search,
  Shield,
  Users,
  Vote,
  X,
  XCircle,
} from 'lucide-react';
import {
  BAR_EXAM_QUESTIONS,
  INSTITUTION_CAPACITIES,
  UK_ASSETS,
  UK_MINISTRIES,
  UK_NATIONS,
  formatGBP,
  getNation,
  isLegacyRemovedCourtCase,
  type NationId,
} from '../../data/ukData';
import type {
  BankTransaction,
  BarEthicsPenalty,
  Bill,
  BudgetAuditOpinion,
  Citizen,
  CourtCase,
  Election,
  ElectionCandidate,
  ElectionContestedHouseId,
  ElectionOffice,
  ElectoralComplaint,
  ElectoralViolationType,
  GameSnapshot,
  GazetteEntry,
  InternalElection,
  OpenContract,
  SabatinaEntry,
  SeatHolder,
  WorldState,
} from '../../types/game';
import {
  ALL_HOUSE_IDS,
  CONTESTED_HOUSE_OPTIONS,
  REGIONAL_HOUSE_IDS,
  UNION_HOUSE_IDS,
  buildDefaultElectionSchedule,
  buildElectionTimelineStages,
  formatElectionHousesAndSeatsPt,
  getContestedHouseLabel,
  getElectionContestedHouseIds,
  getHouseIdFromOffice,
  getHouseTallyReleaseState,
  getBrasiliaClockFormatted,
  getOverdueElectionAlert,
  getScopeBadgeFromHouseIds,
  sanitizeElectionTitlePt,
  toDatetimeLocalInputValue,
  validateElectionSchedule,
} from '../../utils/electionCalendar';
import {
  addPoliceInquiryNote,
  advanceElectionPhase,
  claimOrAssignOrganLeadership,
  createAuditReport,
  createElection,
  decideCpsComplaint,
  fileCourtCase,
  judgeElectionCandidate,
  judgeElectoralComplaint,
  judgeBarEthics,
  nominateSabatina,
  openPoliceInquiry,
  passBarExam,
  publishBarNote,
  publishGazette,
  reportAuditIrregularity,
  representCourtCase,
  reviewBudgetByAudit,
  ruleCourtCase,
  signBarLicense,
  submitCpsComplaint,
  submitElectoralComplaint,
  supremeCourtAnnulLaw,
  supremeCourtRevokeMandate,
  setElectionOneVotePerCandidate,
  updateElectionCalendar,
  updateElectionHouseTallyRelease,
  voteSabatina,
} from '../../services/worldService';
import { getCitizenBarStatus, getRegisteredBarLawyers, isActiveBarLawyer } from '../../utils/barAssociation';
import { getCitizenOffices } from '../../utils/citizenOffices';
import { getSabatinaDiplomaRequirement, hasRequiredUniversityDiploma } from '../../utils/universityHelpers';
import { formatDateTimePtBR, getPrisonReasonText, isCitizenCurrentlyImprisoned } from '../../utils/moderation';
import { AttachmentBadges, AttachmentPicker } from '../AttachmentControls';
import { InstitutionInternalElectionBanner } from '../InternalElectionPanel';
import { LiveSessionPanel } from '../LiveSessionPanel';
import { AccountabilityPanel } from '../AccountabilityPanel';
import { BarLicenseCard } from '../BarLicenseCard';
import { BarExamBuilderModal, BarExamPanel } from '../BarExamPanel';
import { CitizenAvatar, InstitutionBanner } from '../UkSymbols';

function renderCitAvatar(cit?: Citizen | null, size: 'sm' | 'md' = 'sm') {
  if (!cit) {
    return (
      <div className={`${size === 'md' ? 'w-10 h-10' : 'w-8 h-8'} rounded-full bg-[var(--paper)] border border-[#D4AF37]/35 flex items-center justify-center text-[#D4AF37]`}>
        <Scale className={size === 'md' ? 'w-4 h-4' : 'w-3.5 h-3.5'} strokeWidth={1.75} />
      </div>
    );
  }
  return (
    <CitizenAvatar
      avatarUrl={cit.avatarUrl}
      avatar={cit.avatar}
      name={cit.politicalName}
      sizeClass={size === 'md' ? 'w-10 h-10' : 'w-8 h-8'}
      textClass={size === 'md' ? 'text-lg' : 'text-base'}
      roundedClass="rounded-full"
    />
  );
}

export type OrganSubTab =
  | 'supreme_court'
  | 'cps'
  | 'scotland_yard'
  | 'electoral_commission'
  | 'audit_office'
  | 'bar_association';

interface JudiciaryOrgansPanelProps {
  initialOrganTab?: OrganSubTab;
  world: WorldState;
  me: Citizen;
  citizens: Citizen[];
  bills: Bill[];
  elections: Election[];
  internalElections?: InternalElection[];
  gazette: GazetteEntry[];
  courtCases: CourtCase[];
  barExams?: import('../../types/game').BarExam[];
  notaryDocs?: import('../../types/game').NotaryDocument[];
  treasuryTransactions?: BankTransaction[];
  openContracts?: OpenContract[];
  isRoyalAdmin: boolean;
  sessionToken: string | null;
  seasonMode: 'christmas' | 'new_year' | 'regular';
  courtGift: { key: string; label: string; rewardGBP: number };
  todayClaimKeys: Set<string>;
  onClaimGift: (giftKey: string, label: string, rewardGBP: number) => Promise<void>;
  onSnapshot: (snap: GameSnapshot) => void;
  onNotify: (msg: string) => void;
}

const SABATINA_ORGAN_LABELS: Record<SabatinaEntry['organ'], string> = {
  supremeCourt: 'Suprema Corte do Reino Unido',
  electoralCommission: 'Comissão Eleitoral do Reino Unido',
  monetaryCommittee: 'Banco Central · Comitê Monetário',
  cps: 'Promotoria da Coroa',
  scotlandYard: 'Polícia Metropolitana',
  auditOffice: 'Tribunal de Contas Nacional',
  stateCompanyPresident: 'Presidência de Empresa Estatal',
};

const OFFICE_LABELS: Partial<Record<ElectionOffice, string>> = {
  commons_mps: 'Câmara dos Comuns (7 cadeiras)',
  lords_peers: 'Casa dos Lordes (7 cadeiras)',
  fm_england: 'Assembleia da Inglaterra (Cardiff/Londres)',
  fm_scotland: 'Parlamento da Escócia (Edimburgo)',
  fm_wales: 'Parlamento do País de Gales (Cardiff)',
  fm_ni: 'Assembleia da Irlanda do Norte (Belfast)',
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
  approved: { label: 'Deferida', className: 'bg-emerald-600 text-white' },
  rejected: { label: 'Indeferida', className: 'bg-rose-600 text-white' },
  revoked: { label: 'Cassada', className: 'bg-amber-600 text-white' },
};

export function JudiciaryOrgansPanel({
  initialOrganTab,
  world,
  me,
  citizens,
  bills,
  elections,
  internalElections = [],
  gazette,
  courtCases,
  barExams = [],
  notaryDocs = [],
  isRoyalAdmin,
  sessionToken,
  seasonMode,
  courtGift,
  todayClaimKeys,
  treasuryTransactions = [],
  openContracts = [],
  onClaimGift,
  onSnapshot,
  onNotify,
}: JudiciaryOrgansPanelProps) {
  const [organTab, setOrganTab] = useState<OrganSubTab>(initialOrganTab || 'supreme_court');
  const [supremeSubTab, setSupremeSubTab] = useState<'membros' | 'plenario' | 'processos'>('membros');
  const [supremeModal, setSupremeModal] = useState<'file_case' | 'annul_law' | 'revoke_mandate' | null>(null);
  const [supremeCaseFilter, setSupremeCaseFilter] = useState<'all' | 'active' | 'ruled'>('all');
  const [cpsSubTab, setCpsSubTab] = useState<'promotores' | 'denuncias'>('promotores');
  const [cpsModal, setCpsModal] = useState<'submit' | 'indict' | 'archive' | null>(null);
  const [cpsModalComplaintId, setCpsModalComplaintId] = useState('');
  const [cpsModalNote, setCpsModalNote] = useState('');
  const [cpsFilter, setCpsFilter] = useState<'all' | 'analysis' | 'indicted' | 'rejected'>('all');
  const [busy, setBusy] = useState(false);

  // Sabatina nomination per organ
  const [nomCandidateUid, setNomCandidateUid] = useState('');
  const [barAnswers, setBarAnswers] = useState<Record<number, number>>({});

  // Suprema Corte: Cassação de Mandato & Anulação de Lei/Decreto
  const [revokeTargetUid, setRevokeTargetUid] = useState('');
  const [revokeReason, setRevokeReason] = useState('');
  const [revokeDocUrl, setRevokeDocUrl] = useState('');
  const [revokePdfName, setRevokePdfName] = useState('');
  const [revokePdfDataUrl, setRevokePdfDataUrl] = useState('');

  const [annulKind, setAnnulKind] = useState<'bill' | 'decree'>('bill');
  const [annulTargetId, setAnnulTargetId] = useState('');
  const [annulReason, setAnnulReason] = useState('');
  const [annulDocUrl, setAnnulDocUrl] = useState('');
  const [annulPdfName, setAnnulPdfName] = useState('');
  const [annulPdfDataUrl, setAnnulPdfDataUrl] = useState('');

  // Suprema Corte: Processos, Advocacia & Habeas Corpus
  const [caseTitle, setCaseTitle] = useState('');
  const [caseType, setCaseType] = useState<CourtCase['type']>('judicial_review');
  const [caseDefendant, setCaseDefendant] = useState('Governo de Sua Majestade');
  const [caseTargetUid, setCaseTargetUid] = useState('');
  const [caseSummary, setCaseSummary] = useState('');
  const [caseDocUrl, setCaseDocUrl] = useState('');
  const [casePdfName, setCasePdfName] = useState('');
  const [casePdfDataUrl, setCasePdfDataUrl] = useState('');
  const [rulingDrafts, setRulingDrafts] = useState<Record<string, string>>({});
  const [rulingAttachDrafts, setRulingAttachDrafts] = useState<
    Record<string, { docUrl: string; pdfName: string; pdfDataUrl: string }>
  >({});
  const [sentenceDaysDrafts, setSentenceDaysDrafts] = useState<Record<string, string>>({});
  const [releaseDrafts, setReleaseDrafts] = useState<Record<string, boolean>>({});
  const [briefDrafts, setBriefDrafts] = useState<Record<string, string>>({});

  // Promotoria da Coroa (CPS)
  const [cpsTitle, setCpsTitle] = useState('');
  const [cpsTargetUid, setCpsTargetUid] = useState('');
  const [cpsTargetName, setCpsTargetName] = useState('');
  const [cpsSummary, setCpsSummary] = useState('');
  const [cpsDocUrl, setCpsDocUrl] = useState('');
  const [cpsPdfName, setCpsPdfName] = useState('');
  const [cpsPdfDataUrl, setCpsPdfDataUrl] = useState('');
  const [cpsDecisionNotes, setCpsDecisionNotes] = useState<Record<string, string>>({});

  // Polícia Metropolitana
  const [inqTitle, setInqTitle] = useState('');
  const [inqTargetUid, setInqTargetUid] = useState('');
  const [inqTargetName, setInqTargetName] = useState('');
  const [inqSummary, setInqSummary] = useState('');
  const [inqDocUrl, setInqDocUrl] = useState('');
  const [inqPdfName, setInqPdfName] = useState('');
  const [inqPdfDataUrl, setInqPdfDataUrl] = useState('');
  const [inqNoteDrafts, setInqNoteDrafts] = useState<Record<string, string>>({});
  const [inqNoteAttach, setInqNoteAttach] = useState<
    Record<string, { docUrl: string; pdfName: string; pdfDataUrl: string }>
  >({});
  const [policeSubTab, setPoliceSubTab] = useState<'officers' | 'inquiries' | 'prison'>('officers');

  // Comissão Eleitoral (Subabas, 4 Modais e Crimes Eleitorais)
  const [ecSubTab, setEcSubTab] = useState<'comissarios' | 'plenario' | 'processos'>('comissarios');
  const [ecModal, setEcModal] = useState<
    'report_crime' | 'create_election' | 'judge_candidates' | 'post_bulletin' | null
  >(null);
  const [ecComplaintFilter, setEcComplaintFilter] = useState<'all' | 'pending' | 'judged'>('all');
  const [ecTargetElecId, setEcTargetElecId] = useState('');
  const [ecViolationType, setEcViolationType] = useState<ElectoralViolationType>('propaganda_irregular');
  const [ecTargetUid, setEcTargetUid] = useState('');
  const [ecTargetName, setEcTargetName] = useState('');
  const [ecSummary, setEcSummary] = useState('');
  const [ecDocUrl, setEcDocUrl] = useState('');
  const [ecPdfName, setEcPdfName] = useState('');
  const [ecPdfDataUrl, setEcPdfDataUrl] = useState('');
  const [ecDecisionNotes, setEcDecisionNotes] = useState<Record<string, string>>({});
  const [ecSendToCps, setEcSendToCps] = useState<Record<string, boolean>>({});
  const [ecIneligibleDays, setEcIneligibleDays] = useState<Record<string, number>>({});

  const [selectedElecId, setSelectedElecId] = useState<string>(elections[0]?.id || '');
  const [elecTitle, setElecTitle] = useState('Eleições Gerais do Reino Unido');
  const [selectedHouses, setSelectedHouses] = useState<ElectionContestedHouseId[]>(['commons']);
  const [brasiliaNow, setBrasiliaNow] = useState<Date>(() => new Date());
  useEffect(() => {
    const id = window.setInterval(() => setBrasiliaNow(new Date()), 30000);
    return () => window.clearInterval(id);
  }, []);
  const initialElecSchedule = buildDefaultElectionSchedule();
  const [candStart, setCandStart] = useState(initialElecSchedule.candidacyStart);
  const [candEnd, setCandEnd] = useState(initialElecSchedule.candidacyEnd);
  const [judgStart, setJudgStart] = useState(initialElecSchedule.judgmentStart);
  const [judgEnd, setJudgEnd] = useState(initialElecSchedule.judgmentEnd);
  const [campStart, setCampStart] = useState(initialElecSchedule.campaignStart);
  const [campEnd, setCampEnd] = useState(initialElecSchedule.campaignEnd);
  const [voteStart, setVoteStart] = useState(initialElecSchedule.votingStart);
  const [voteEnd, setVoteEnd] = useState(initialElecSchedule.votingEnd);
  const [editingCal, setEditingCal] = useState(false);
  const [editTitle, setEditTitle] = useState('');
  const [editCandStart, setEditCandStart] = useState('');
  const [editCandEnd, setEditCandEnd] = useState('');
  const [editJudgStart, setEditJudgStart] = useState('');
  const [editJudgEnd, setEditJudgEnd] = useState('');
  const [editCampStart, setEditCampStart] = useState('');
  const [editCampEnd, setEditCampEnd] = useState('');
  const [editVoteStart, setEditVoteStart] = useState('');
  const [editVoteEnd, setEditVoteEnd] = useState('');
  const [judgeReasons, setJudgeReasons] = useState<Record<string, string>>({});
  const [bulletinTitle, setBulletinTitle] = useState('');
  const [bulletinBody, setBulletinBody] = useState('');

  // Tribunal de Contas Nacional
  const [auditSubTab, setAuditSubTab] = useState<'auditores' | 'auditorias' | 'prestacao'>('auditores');
  const [auditModal, setAuditModal] = useState<
    'budget_opinion' | 'audit_ministry' | 'report_irregularity' | null
  >(null);
  const [auditTargetType, setAuditTargetType] = useState<'ministry' | 'treasury' | 'tender'>('ministry');
  const [auditMinistryId, setAuditMinistryId] = useState(UK_MINISTRIES[0].id);
  const [auditTargetLabel, setAuditTargetLabel] = useState(UK_MINISTRIES[0].department);
  const [auditVerdict, setAuditVerdict] = useState<'regular' | 'reservations' | 'irregular'>('regular');
  const [auditAmount, setAuditAmount] = useState('');
  const [auditSummary, setAuditSummary] = useState('');
  const [auditDocUrl, setAuditDocUrl] = useState('');
  const [auditPdfName, setAuditPdfName] = useState('');
  const [auditPdfDataUrl, setAuditPdfDataUrl] = useState('');
  const [modalBudgetId, setModalBudgetId] = useState('');
  const [modalBudgetVerdict, setModalBudgetVerdict] = useState<BudgetAuditOpinion['verdict']>('favorable');
  const [modalBudgetNote, setModalBudgetNote] = useState('');
  const [modalBudgetDocUrl, setModalBudgetDocUrl] = useState('');
  const [modalBudgetPdfName, setModalBudgetPdfName] = useState('');
  const [modalBudgetPdfDataUrl, setModalBudgetPdfDataUrl] = useState('');
  const [irregTitle, setIrregTitle] = useState('');
  const [irregTargetUid, setIrregTargetUid] = useState('');
  const [irregTargetName, setIrregTargetName] = useState('');
  const [irregAmount, setIrregAmount] = useState('');
  const [irregSummary, setIrregSummary] = useState('');
  const [irregDocUrl, setIrregDocUrl] = useState('');
  const [irregPdfName, setIrregPdfName] = useState('');
  const [irregPdfDataUrl, setIrregPdfDataUrl] = useState('');
  const [budgetOpinionVerdicts, setBudgetOpinionVerdicts] = useState<
    Record<string, BudgetAuditOpinion['verdict']>
  >({});
  const [budgetOpinionNotes, setBudgetOpinionNotes] = useState<Record<string, string>>({});

  // Ordem dos Advogados do Reino Unido
  const [barSubTab, setBarSubTab] = useState<'diretoria' | 'exame' | 'inscritos'>('diretoria');
  const [barModal, setBarModal] = useState<'create_exam' | 'ethics' | 'note' | null>(null);
  const [ethicsTargetUid, setEthicsTargetUid] = useState('');
  const [ethicsInfraction, setEthicsInfraction] = useState('');
  const [ethicsSummary, setEthicsSummary] = useState('');
  const [ethicsPenalty, setEthicsPenalty] = useState<BarEthicsPenalty>('warning');
  const [ethicsDays, setEthicsDays] = useState('7');
  const [ethicsDecisionNote, setEthicsDecisionNote] = useState('');
  const [barNoteTitle, setBarNoteTitle] = useState('');
  const [barNoteBody, setBarNoteBody] = useState('');
  const [barNoteDocUrl, setBarNoteDocUrl] = useState('');
  const [barNotePdfName, setBarNotePdfName] = useState('');
  const [barNotePdfDataUrl, setBarNotePdfDataUrl] = useState('');
  const [signingBarUid, setSigningBarUid] = useState<string | null>(null);

  const isPM = world.pmUserId === me.userId && !isRoyalAdmin;
  const canNominate = isPM || isRoyalAdmin;
  const nonRoyaltyCitizens = citizens.filter((c) => !c.isRoyalty);
  const isSupremeJudge =
    !isRoyalAdmin &&
    ((world.supremeCourt || []).some((s) => s.userId === me.userId) ||
      world.supremeCourtPresidentId === me.userId ||
      world.supremeCourtVicePresidentId === me.userId);
  const isCpsMember = !isRoyalAdmin && (world.cps || []).some((s) => s.userId === me.userId);
  const isPoliceMember =
    !isRoyalAdmin &&
    ((world.scotlandYard || []).some((s) => s.userId === me.userId) ||
      world.scotlandYardPresidentId === me.userId ||
      world.scotlandYardVicePresidentId === me.userId);
  const isAuditMember =
    !isRoyalAdmin && (world.auditOffice || []).some((s) => s.userId === me.userId);
  const canExecuteAuditActions = isAuditMember || isRoyalAdmin;
  const isBarPresident = world.barPresidentId === me.userId && !isRoyalAdmin;
  const canManageBarExamsOrEthics = isBarPresident || isRoyalAdmin;
  const meHasActiveBar = isActiveBarLawyer(me, world, undefined, barExams);
  const registeredBarLawyers = getRegisteredBarLawyers(citizens, world, undefined, barExams);
  const activeBarLawyers = registeredBarLawyers.filter((c) => isActiveBarLawyer(c, world, undefined, barExams));
  const barEthicsCases = world.barEthicsCases || [];
  const barNotes = world.barNotes || [];
  const commissionMembers = world.electoralCommission || [];
  const isElectoralCommissioner =
    !isRoyalAdmin &&
    (commissionMembers.some((s) => s.userId === me.userId) ||
      world.electoralCommissionPresidentId === me.userId ||
      world.electoralCommissionVicePresidentId === me.userId);
  const canManageElections = isElectoralCommissioner || isRoyalAdmin;

  const visibleCourtCases = courtCases.filter((c) => !isLegacyRemovedCourtCase(c));
  const sanctionedBills = bills.filter((b) => b.status === 'royal_assent_granted');
  const activeDecrees = (world.decrees || []).filter((d) => !d.revoked);
  const activeElection = elections.find((e) => e.id === selectedElecId) || elections[0] || null;
  const commissionBulletin = gazette.filter((g) => g.type === 'electoral_commission');

  const cpsComplaints = world.cpsComplaints || [];
  const electoralComplaints: ElectoralComplaint[] = world.electoralComplaints || [];
  const policeInquiries = world.policeInquiries || [];
  const auditReports = world.auditReports || [];
  const budgets = world.budgets || [];
  const budgetsWithOpinion = budgets.filter((b) => Boolean(b.auditOpinion));
  const standaloneBudgetOpinions = budgetsWithOpinion.filter(
    (b) => !auditReports.some((r) => r.budgetId === b.id)
  );
  const totalAuditsCount = auditReports.length + standaloneBudgetOpinions.length;

  const officeHoldersToRevoke = nonRoyaltyCitizens.filter((c) => {
    const offs = getCitizenOffices(c, world);
    return !offs.every((o) => o.includes('Eleitor') || o.includes('Detent'));
  });

  async function handleNominate(organKey: SabatinaEntry['organ']) {
    if (!nomCandidateUid) return;
    setBusy(true);
    try {
      const next = await nominateSabatina(nomCandidateUid, organKey, undefined, sessionToken);
      onSnapshot(next);
      setNomCandidateUid('');
      onNotify(`Indicação enviada para Sabatina (${SABATINA_ORGAN_LABELS[organKey]})!`);
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Erro ao indicar para Sabatina.');
    } finally {
      setBusy(false);
    }
  }

  async function handleVoteSab(sabId: string, approve: boolean) {
    setBusy(true);
    try {
      const next = await voteSabatina(sabId, approve, sessionToken);
      onSnapshot(next);
      onNotify('Voto registrado na Sabatina Parlamentar!');
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Erro ao votar na Sabatina.');
    } finally {
      setBusy(false);
    }
  }

  async function handleBarSubmit(e: React.FormEvent) {
    e.preventDefault();
    const allRight = BAR_EXAM_QUESTIONS.every((q, idx) => barAnswers[idx] === q.answerIndex);
    if (!allRight) {
      onNotify('Revise suas respostas do Exame da Ordem dos Advogados antes de enviar.');
      return;
    }
    setBusy(true);
    try {
      const next = await passBarExam(sessionToken);
      onSnapshot(next);
      onNotify('Parabéns! Você recebeu habilitação oficial na Ordem dos Advogados do Reino Unido!');
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Erro ao enviar Exame da Ordem.');
    } finally {
      setBusy(false);
    }
  }

  async function handleLeadershipAction(
    organ:
      | 'supremeCourt'
      | 'cps'
      | 'scotlandYard'
      | 'electoralCommission'
      | 'auditOffice'
      | 'barAssociation',
    role: 'president' | 'vice',
    targetUserId?: string | null
  ) {
    setBusy(true);
    try {
      const next = await claimOrAssignOrganLeadership(organ, role, targetUserId, sessionToken);
      onSnapshot(next);
      onNotify(
        targetUserId === null
          ? 'Cargo diretivo desocupado com sucesso.'
          : `${role === 'president' ? 'Presidência' : 'Vice-Presidência'} atualizada com sucesso!`
      );
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Erro ao atualizar cargo diretivo.');
    } finally {
      setBusy(false);
    }
  }

  async function handleSignBarLicense(targetUserId: string) {
    setSigningBarUid(targetUserId);
    try {
      const next = await signBarLicense(targetUserId, sessionToken);
      onSnapshot(next);
      onNotify('Carteira da Ordem assinada oficialmente pelo Presidente da Ordem!');
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Erro ao assinar carteira profissional.');
    } finally {
      setSigningBarUid(null);
    }
  }

  function renderOrganHeaderAndSabatina(
    organKey: 'supremeCourt' | 'cps' | 'scotlandYard' | 'electoralCommission' | 'auditOffice',
    members: SeatHolder[],
    cap: number,
    requiresInd: boolean,
    desc: string
  ) {
    const isMember = members.some((m) => m.userId === me.userId);
    const organSabatinas = (world.sabatinas || []).filter((s) => s.organ === organKey);

    const roleMetaMap: Record<
      typeof organKey,
      {
        presId?: string | null;
        presName?: string | null;
        viceId?: string | null;
        viceName?: string | null;
        presTitle: string;
        viceTitle: string;
        memberTitle: string;
      }
    > = {
      supremeCourt: {
        presId: world.supremeCourtPresidentId,
        presName: world.supremeCourtPresidentName,
        viceId: world.supremeCourtVicePresidentId,
        viceName: world.supremeCourtVicePresidentName,
        presTitle: 'Presidente da Suprema Corte',
        viceTitle: 'Vice-Presidente da Suprema Corte',
        memberTitle: 'Juiz da Suprema Corte',
      },
      cps: {
        presId: world.cpsPresidentId,
        presName: world.cpsPresidentName,
        viceId: world.cpsVicePresidentId,
        viceName: world.cpsVicePresidentName,
        presTitle: 'Procurador(a)-Geral da Coroa',
        viceTitle: 'Vice-Procurador(a)-Geral da Coroa',
        memberTitle: 'Promotor(a) da Coroa',
      },
      scotlandYard: {
        presId: world.scotlandYardPresidentId,
        presName: world.scotlandYardPresidentName,
        viceId: world.scotlandYardVicePresidentId,
        viceName: world.scotlandYardVicePresidentName,
        presTitle: 'Comissário(a)-Presidente da Polícia Metropolitana',
        viceTitle: 'Vice-Comissário(a) da Polícia Metropolitana',
        memberTitle: 'Delegado(a) / Investigador(a) Metropolitano(a)',
      },
      electoralCommission: {
        presId: world.electoralCommissionPresidentId,
        presName: world.electoralCommissionPresidentName,
        viceId: world.electoralCommissionVicePresidentId,
        viceName: world.electoralCommissionVicePresidentName,
        presTitle: 'Presidente da Comissão Eleitoral',
        viceTitle: 'Vice-Presidente da Comissão Eleitoral',
        memberTitle: 'Conselheiro(a) da Comissão Eleitoral',
      },
      auditOffice: {
        presId: world.auditOfficePresidentId,
        presName: world.auditOfficePresidentName,
        viceId: world.auditOfficeVicePresidentId,
        viceName: world.auditOfficeVicePresidentName,
        presTitle: 'Controlador e Auditor-Geral',
        viceTitle: 'Vice-Controlador',
        memberTitle: 'Auditor Público',
      },
    };

    const meta = roleMetaMap[organKey];
    const presCit = meta.presId ? citizens.find((c) => c.userId === meta.presId) : undefined;
    const viceCit = meta.viceId ? citizens.find((c) => c.userId === meta.viceId) : undefined;
    const hasPres = Boolean(meta.presId && (presCit?.politicalName || meta.presName));
    const hasVice = Boolean(meta.viceId && (viceCit?.politicalName || meta.viceName));
    const regularMembers = members.filter(
      (m) => m.userId !== meta.presId && m.userId !== meta.viceId
    );
    const totalOccupied = (hasPres ? 1 : 0) + (hasVice ? 1 : 0) + regularMembers.length;
    const pct = Math.min(100, Math.round((totalOccupied / cap) * 100));
    const regularCap = Math.max(0, cap - 2);
    const regularSlots = Array.from({ length: regularCap }, (_, i) => regularMembers[i] || null);

    return (
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
        <div className="lg:col-span-6 bg-[var(--card)] border border-[var(--line)] rounded-2xl p-5 space-y-3.5 shadow-xs">
          <div className="flex items-center justify-between gap-2">
            <h3 className="font-display text-base font-bold">
              {organKey === 'scotlandYard' ? 'Quadro de Oficiais & Vagas' : 'Presidência, Composição & Vagas'}
            </h3>
            <span className="font-mono-num text-xs font-bold px-2.5 py-0.5 rounded bg-[var(--paper)] border border-[var(--line)] text-slate-200">
              {totalOccupied}/{cap} cadeiras ocupadas
            </span>
          </div>
          <p className="text-xs text-[var(--ink-soft)]">{desc}</p>
          <div className="w-full h-2 rounded-full bg-[#172554] border border-slate-700/60 overflow-hidden">
            <div className="h-full bg-amber-400 transition-all duration-300" style={{ width: `${pct}%` }} />
          </div>

          {/* Highlighted Presidency & Vice-Presidency (1º e 2º Assentos) */}
          <div className="space-y-2">
            <div className="text-[11px] font-bold uppercase tracking-wider text-amber-300">
              Presidência & Vice-Presidência
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
              {[
                {
                  role: 'president' as const,
                  badge: '1º',
                  title: meta.presTitle,
                  uid: meta.presId,
                  name: presCit?.politicalName || meta.presName,
                  cit: presCit,
                  accentBorder: 'border-amber-400/45 bg-amber-500/10 shadow-[0_0_12px_rgba(245,158,11,0.1)]',
                  badgeStyle: 'border-amber-400/50 bg-amber-500/20 text-amber-300',
                  titleStyle: 'text-amber-300',
                },
                {
                  role: 'vice' as const,
                  badge: '2º',
                  title: meta.viceTitle,
                  uid: meta.viceId,
                  name: viceCit?.politicalName || meta.viceName,
                  cit: viceCit,
                  accentBorder: 'border-sky-400/35 bg-sky-500/10 shadow-[0_0_12px_rgba(2,132,199,0.1)]',
                  badgeStyle: 'border-sky-400/50 bg-sky-500/20 text-sky-300',
                  titleStyle: 'text-sky-300',
                },
              ].map((slot) => (
                <div
                  key={slot.role}
                  className={`p-3 rounded-xl border ${slot.accentBorder} space-y-2.5`}
                >
                  <div className="flex items-center gap-2.5 min-w-0">
                    <div className={`w-9 h-9 rounded-xl border flex items-center justify-center text-xs font-bold font-mono-num shrink-0 ${slot.badgeStyle}`}>
                      {slot.badge}
                    </div>
                    {slot.cit && renderCitAvatar(slot.cit, 'sm')}
                    <div className="min-w-0">
                      <div className={`text-[10px] font-bold uppercase tracking-wide truncate ${slot.titleStyle}`}>
                        {slot.title}
                      </div>
                      <div className="text-xs font-bold text-white truncate">
                        {slot.name || 'Cargo Vago'}
                      </div>
                      <div className="text-[10px] text-slate-400">
                        Instituição Suprapartidária
                      </div>
                    </div>
                  </div>
                  {!slot.uid && isMember && !isRoyalAdmin && (
                    <button
                      type="button"
                      disabled={busy}
                      onClick={() => handleLeadershipAction(organKey, slot.role)}
                      className="w-full py-1.5 rounded-lg bg-amber-400 hover:bg-amber-300 text-slate-950 text-[11px] font-bold disabled:opacity-50 transition-colors"
                    >
                      Assumir {slot.role === 'president' ? 'Presidência' : 'Vice-Presidência'}
                    </button>
                  )}
                  {canNominate && members.length > 0 && (
                    <select
                      value={slot.uid || ''}
                      disabled={busy}
                      onChange={(e) =>
                        handleLeadershipAction(organKey, slot.role, e.target.value || null)
                      }
                      className="w-full px-2 py-1 rounded-lg border border-[var(--line)] bg-[var(--paper)] text-[11px]"
                    >
                      <option value="">{slot.uid ? 'Desocupar cargo...' : 'Designar membro...'}</option>
                      {members.map((m) => (
                        <option key={m.userId} value={m.userId}>
                          {m.nome}
                        </option>
                      ))}
                    </select>
                  )}
                </div>
              ))}
            </div>
          </div>

          {/* Demais Membros / Cadeiras Numeradas (3º a cap) */}
          <div className="space-y-2">
            <div className="flex items-center justify-between text-[11px] font-bold uppercase tracking-wider text-slate-400 px-0.5">
              <span>Bancada de Membros ({regularMembers.length}/{regularCap})</span>
              <span className="font-mono-num text-[10px] text-slate-500">
                {cap <= 3 ? `Cadeira ${cap}º` : `Cadeiras 3º a ${cap}º`}
              </span>
            </div>

            <div className="space-y-2">
              {regularSlots.map((m, idx) => {
                const seatNumber = idx + 3;
                if (!m) {
                  return (
                    <div
                      key={`empty-${idx}`}
                      className="p-3 rounded-xl border border-slate-800 bg-[#172554]/40 flex items-center justify-between gap-2.5 min-h-[58px]"
                    >
                      <div className="flex items-center gap-2.5 min-w-0">
                        <div className="w-9 h-9 rounded-xl bg-slate-800/80 border border-slate-700/80 flex items-center justify-center text-xs font-bold font-mono-num text-slate-400 shrink-0">
                          {seatNumber}º
                        </div>
                        <div className="min-w-0">
                          <div className="text-[10px] font-bold uppercase tracking-wide text-slate-500 truncate">
                            {meta.memberTitle}
                          </div>
                          <div className="text-xs font-semibold text-slate-400 truncate">
                            Cadeira Vaga
                          </div>
                        </div>
                      </div>
                      <span className="text-[10px] text-slate-500 font-medium shrink-0">
                        Vaga Aberta
                      </span>
                    </div>
                  );
                }

                const cit = citizens.find((c) => c.userId === m.userId);
                return (
                  <div
                    key={m.userId}
                    className="p-3 rounded-xl bg-[#172554]/80 border border-slate-700/70 text-xs flex items-center justify-between gap-2.5 shadow-xs"
                  >
                    <div className="flex items-center gap-2.5 min-w-0">
                      <div className="w-9 h-9 rounded-xl bg-slate-800 border border-slate-700 flex items-center justify-center text-xs font-bold font-mono-num text-slate-200 shrink-0">
                        {seatNumber}º
                      </div>
                      {cit && renderCitAvatar(cit, 'sm')}
                      <div className="min-w-0">
                        <div className="text-[10px] font-bold uppercase tracking-wide text-amber-300/90 truncate">
                          {meta.memberTitle}
                        </div>
                        <div className="font-semibold text-white truncate">{m.nome}</div>
                      </div>
                    </div>
                    <span className="text-[10px] font-semibold text-slate-400 shrink-0">
                      Suprapartidário
                    </span>
                  </div>
                );
              })}
            </div>
          </div>
          {isMember ? (
            <div className="py-2 px-3 rounded-xl bg-emerald-500/15 border border-emerald-400/35 text-emerald-200 text-[11px] font-bold text-center">
              Você integra oficialmente este órgão
            </div>
          ) : (
            <div className="py-2 px-3 rounded-xl bg-[var(--paper-2)] border border-[var(--line)] text-[var(--ink-soft)] text-[11px] font-semibold flex items-center justify-center gap-1.5 text-center">
              <Lock className="w-3.5 h-3.5 shrink-0 text-amber-300" />
              <span>
                {requiresInd
                  ? 'Ingresso exclusivo por indicação oficial (PM ou Coroa), sem vínculo partidário e Sabatina'
                  : 'Ingresso exclusivo por indicação oficial (PM ou Coroa) e aprovação em Sabatina'}
              </span>
            </div>
          )}
        </div>

        <div className="lg:col-span-6 bg-[var(--card)] border border-[var(--line)] rounded-2xl p-5 space-y-3">
          <h3 className="font-display text-base font-bold">
            Indicação & Sabatina ({organSabatinas.length})
          </h3>
          {(() => {
            const dipReq = getSabatinaDiplomaRequirement(organKey);
            const eligibleCandidates = nonRoyaltyCitizens.filter(
              (c) =>
                (!requiresInd || c.party === 'IND') &&
                !members.some((m) => m.userId === c.userId) &&
                (!dipReq.required || hasRequiredUniversityDiploma(c, organKey).ok)
            );
            return (
              <>
                {dipReq.required && (
                  <div className="p-2.5 rounded-xl bg-amber-500/10 border border-amber-400/30 text-[11px] text-amber-200">
                    <strong>Requisito de Concurso/Sabatina:</strong> exige <strong>{dipReq.label}</strong> emitido por universidade britânica.
                  </div>
                )}
                {canNominate ? (
                  <div className="space-y-1.5">
                    <div className="flex flex-wrap gap-2">
                      <select
                        value={nomCandidateUid}
                        onChange={(e) => setNomCandidateUid(e.target.value)}
                        className="flex-1 min-w-[180px] px-3 py-2 rounded-xl border border-[var(--line)] bg-[var(--paper)] text-xs"
                      >
                        <option value="">Selecionar cidadão habilitado...</option>
                        {eligibleCandidates.map((c) => (
                          <option key={c.userId} value={c.userId}>
                            {c.politicalName} ({getNation(c.nation).name})
                            {dipReq.required ? ' · Diplomado' : ''}
                          </option>
                        ))}
                      </select>
                      <button
                        type="button"
                        disabled={busy || !nomCandidateUid}
                        onClick={() => handleNominate(organKey)}
                        className="px-3.5 py-2 rounded-xl bg-amber-400 hover:bg-amber-300 text-slate-950 text-xs font-bold disabled:opacity-50"
                      >
                        Indicar à Sabatina
                      </button>
                    </div>
                    {eligibleCandidates.length === 0 && (
                      <p className="text-[11px] text-rose-300">
                        Nenhum cidadão atende aos requisitos atuais ({dipReq.required ? dipReq.label : 'vagas/habilitação'}). Conclua o curso correspondente em Universidades.
                      </p>
                    )}
                  </div>
                ) : (
                  <div className="text-xs text-[var(--ink-soft)]">
                    O Primeiro-Ministro ou a Família Real indicam nomes para votação em Sabatina pelo Parlamento.
                  </div>
                )}
              </>
            );
          })()}

          {organSabatinas.length === 0 ? (
            <p className="text-xs text-[var(--ink-soft)]">Nenhuma sabatina registrada para este órgão.</p>
          ) : (
            <div className="space-y-2 max-h-52 overflow-y-auto">
              {organSabatinas.map((s) => {
                const voted = s.votedBy.includes(me.userId);
                return (
                  <div
                    key={s.id}
                    className="p-3 rounded-xl bg-[var(--paper)] border border-[var(--line)] flex flex-wrap items-center justify-between gap-2 text-xs"
                  >
                    <div>
                      <div className="font-bold">
                        {s.nome} · {SABATINA_ORGAN_LABELS[s.organ]}
                      </div>
                      <div className="text-[11px] text-[var(--ink-soft)] font-mono-num">
                        {s.status === 'pending'
                          ? 'Em Votação Parlamentar'
                          : s.status === 'approved'
                          ? 'Aprovado'
                          : 'Rejeitado'}{' '}
                        · Sim {s.yesVotes} / Não {s.noVotes} · por {s.nominatedBy}
                      </div>
                    </div>
                    {s.status === 'pending' && !isRoyalAdmin && !voted && (
                      <div className="flex gap-1.5">
                        <button
                          type="button"
                          disabled={busy}
                          onClick={() => handleVoteSab(s.id, true)}
                          className="px-2.5 py-1 rounded-lg bg-emerald-600 text-white text-[11px] font-bold flex items-center gap-1"
                        >
                          <CheckCircle2 className="w-3.5 h-3.5" /> Aprovar
                        </button>
                        <button
                          type="button"
                          disabled={busy}
                          onClick={() => handleVoteSab(s.id, false)}
                          className="px-2.5 py-1 rounded-lg bg-rose-600 text-white text-[11px] font-bold flex items-center gap-1"
                        >
                          <XCircle className="w-3.5 h-3.5" /> Rejeitar
                        </button>
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          )}
        </div>
      </div>
    );
  }

  // Suprema Corte Handlers
  async function handleRevokeMandate(e: React.FormEvent) {
    e.preventDefault();
    if (!revokeTargetUid || !revokeReason.trim()) return;
    setBusy(true);
    try {
      const next = await supremeCourtRevokeMandate(revokeTargetUid, revokeReason, sessionToken, {
        docUrl: revokeDocUrl || undefined,
        pdfName: revokePdfName || undefined,
        pdfDataUrl: revokePdfDataUrl || undefined,
      });
      onSnapshot(next);
      setRevokeTargetUid('');
      setRevokeReason('');
      setRevokeDocUrl('');
      setRevokePdfName('');
      setRevokePdfDataUrl('');
      setSupremeModal(null);
      onNotify('Mandato público cassado por decisão da Suprema Corte!');
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Erro ao cassar mandato.');
    } finally {
      setBusy(false);
    }
  }

  async function handleAnnulLaw(e: React.FormEvent) {
    e.preventDefault();
    if (!annulTargetId || !annulReason.trim()) return;
    setBusy(true);
    try {
      const next = await supremeCourtAnnulLaw(annulKind, annulTargetId, annulReason, sessionToken, {
        docUrl: annulDocUrl || undefined,
        pdfName: annulPdfName || undefined,
        pdfDataUrl: annulPdfDataUrl || undefined,
      });
      onSnapshot(next);
      setAnnulTargetId('');
      setAnnulReason('');
      setAnnulDocUrl('');
      setAnnulPdfName('');
      setAnnulPdfDataUrl('');
      setSupremeModal(null);
      onNotify('Ato normativo anulado pela Suprema Corte!');
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Erro ao anular lei ou decreto.');
    } finally {
      setBusy(false);
    }
  }

  async function handleFileCase(e: React.FormEvent) {
    e.preventDefault();
    if (!caseTitle.trim() || !caseSummary.trim()) return;
    setBusy(true);
    try {
      const next = await fileCourtCase(
        {
          title: caseTitle,
          type: caseType,
          defendantName: caseDefendant,
          targetUserId: caseTargetUid || undefined,
          summary: caseSummary,
          docUrl: caseDocUrl || undefined,
          pdfName: casePdfName || undefined,
          pdfDataUrl: casePdfDataUrl || undefined,
        },
        sessionToken
      );
      onSnapshot(next);
      setCaseTitle('');
      setCaseSummary('');
      setCaseTargetUid('');
      setCaseDocUrl('');
      setCasePdfName('');
      setCasePdfDataUrl('');
      setSupremeModal(null);
      setSupremeSubTab('processos');
      onNotify('Processo autuado na Suprema Corte do Reino Unido!');
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Erro ao protocolar ação.');
    } finally {
      setBusy(false);
    }
  }

  async function handleRepresentCase(caseId: string, side: 'plaintiff' | 'defense') {
    setBusy(true);
    try {
      const brief = (briefDrafts[caseId] || '').trim();
      const next = await representCourtCase(caseId, side, brief || undefined, sessionToken);
      onSnapshot(next);
      onNotify(
        side === 'plaintiff'
          ? 'Habilitado(a) como advogado(a) da parte autora!'
          : 'Defesa registrada nos autos!'
      );
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Erro ao atuar nos autos.');
    } finally {
      setBusy(false);
    }
  }

  async function handleRuleCase(caseId: string) {
    const ruling = (rulingDrafts[caseId] || '').trim();
    if (!ruling) return;
    const days = Number(sentenceDaysDrafts[caseId] || 0);
    const release = Boolean(releaseDrafts[caseId]);
    const att = rulingAttachDrafts[caseId];
    setBusy(true);
    try {
      const next = await ruleCourtCase(caseId, ruling, sessionToken, {
        sentencePrisonDays: days > 0 ? days : undefined,
        releasePrisoner: release || undefined,
        rulingDocUrl: att?.docUrl || undefined,
        rulingPdfName: att?.pdfName || undefined,
        rulingPdfDataUrl: att?.pdfDataUrl || undefined,
      });
      onSnapshot(next);
      onNotify('Acórdão publicado na Gazeta Oficial do Reino Unido!');
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Erro ao julgar processo.');
    } finally {
      setBusy(false);
    }
  }

  // Promotoria Handlers
  async function handleSubmitCpsComplaint(e: React.FormEvent) {
    e.preventDefault();
    if (!cpsTitle.trim() || !cpsSummary.trim()) return;
    setBusy(true);
    try {
      const next = await submitCpsComplaint(
        {
          title: cpsTitle,
          targetUserId: cpsTargetUid || undefined,
          targetName: cpsTargetName || 'Autoridade / Agente Público',
          summary: cpsSummary,
          docUrl: cpsDocUrl || undefined,
          pdfName: cpsPdfName || undefined,
          pdfDataUrl: cpsPdfDataUrl || undefined,
        },
        sessionToken
      );
      onSnapshot(next);
      setCpsTitle('');
      setCpsTargetUid('');
      setCpsTargetName('');
      setCpsSummary('');
      setCpsDocUrl('');
      setCpsPdfName('');
      setCpsPdfDataUrl('');
      setCpsModal(null);
      setCpsSubTab('denuncias');
      onNotify('Denúncia protocolada junto à Promotoria da Coroa!');
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Erro ao enviar denúncia.');
    } finally {
      setBusy(false);
    }
  }

  async function handleDecideCps(
    complaintId: string,
    action: 'accept' | 'reject' | 'send_to_police' | 'indict',
    overrideNote?: string
  ) {
    const note = (overrideNote !== undefined ? overrideNote : cpsDecisionNotes[complaintId] || '').trim();
    if (action === 'reject' && note.length < 3) {
      onNotify('Informe uma justificativa oficial antes de arquivar a investigação.');
      return;
    }
    setBusy(true);
    try {
      const next = await decideCpsComplaint(complaintId, action, note, sessionToken);
      onSnapshot(next);
      if (overrideNote !== undefined) {
        setCpsModal(null);
        setCpsModalComplaintId('');
        setCpsModalNote('');
        setCpsSubTab('denuncias');
      } else {
        setCpsDecisionNotes((p) => ({ ...p, [complaintId]: '' }));
      }
      const msg =
        action === 'accept'
          ? 'Investigação aceita pela Promotoria da Coroa!'
          : action === 'reject'
          ? 'Investigação arquivada com justificativa!'
          : action === 'send_to_police'
          ? 'Inquérito requisitado à Polícia Metropolitana!'
          : 'Denúncia criminal formal oferecida à Suprema Corte!';
      onNotify(msg);
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Erro ao decidir denúncia.');
    } finally {
      setBusy(false);
    }
  }

  // Polícia Metropolitana Handlers
  async function handleOpenInquiry(e: React.FormEvent) {
    e.preventDefault();
    if (!inqTitle.trim() || !inqSummary.trim()) return;
    setBusy(true);
    try {
      const next = await openPoliceInquiry(
        {
          title: inqTitle,
          targetUserId: inqTargetUid || undefined,
          targetName: inqTargetName || 'Investigado(a)',
          summary: inqSummary,
          docUrl: inqDocUrl || undefined,
          pdfName: inqPdfName || undefined,
          pdfDataUrl: inqPdfDataUrl || undefined,
        },
        sessionToken
      );
      onSnapshot(next);
      setInqTitle('');
      setInqTargetUid('');
      setInqTargetName('');
      setInqSummary('');
      setInqDocUrl('');
      setInqPdfName('');
      setInqPdfDataUrl('');
      onNotify('Inquérito policial instaurado pela Polícia Metropolitana!');
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Erro ao abrir inquérito.');
    } finally {
      setBusy(false);
    }
  }

  async function handleAddInquiryNote(
    inquiryId: string,
    outcome: 'note' | 'conclude_cps' | 'archive'
  ) {
    const text = (inqNoteDrafts[inquiryId] || '').trim();
    if (text.length < 3) {
      onNotify('Descreva a diligência ou conclusão do relatório policial.');
      return;
    }
    const att = inqNoteAttach[inquiryId];
    setBusy(true);
    try {
      const next = await addPoliceInquiryNote(inquiryId, text, outcome, sessionToken, {
        docUrl: att?.docUrl || undefined,
        pdfName: att?.pdfName || undefined,
        pdfDataUrl: att?.pdfDataUrl || undefined,
      });
      onSnapshot(next);
      setInqNoteDrafts((p) => ({ ...p, [inquiryId]: '' }));
      setInqNoteAttach((p) => ({
        ...p,
        [inquiryId]: { docUrl: '', pdfName: '', pdfDataUrl: '' },
      }));
      onNotify(
        outcome === 'conclude_cps'
          ? 'Inquérito concluído e remetido à Promotoria da Coroa!'
          : outcome === 'archive'
          ? 'Inquérito arquivado pela Polícia Metropolitana.'
          : 'Diligência registrada no inquérito!'
      );
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Erro ao atualizar inquérito.');
    } finally {
      setBusy(false);
    }
  }

  // Comissão Eleitoral Handlers
  function toggleContestedHouse(id: ElectionContestedHouseId) {
    setSelectedHouses((prev) =>
      prev.includes(id) ? prev.filter((item) => item !== id) : [...prev, id]
    );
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

  function applyTodayScheduleToCreate() {
    const s = buildDefaultElectionSchedule(new Date());
    setCandStart(s.candidacyStart);
    setCandEnd(s.candidacyEnd);
    setJudgStart(s.judgmentStart);
    setJudgEnd(s.judgmentEnd);
    setCampStart(s.campaignStart);
    setCampEnd(s.campaignEnd);
    setVoteStart(s.votingStart);
    setVoteEnd(s.votingEnd);
  }

  function applyTodayScheduleToEdit() {
    const s = buildDefaultElectionSchedule(new Date());
    setEditCandStart(s.candidacyStart);
    setEditCandEnd(s.candidacyEnd);
    setEditJudgStart(s.judgmentStart);
    setEditJudgEnd(s.judgmentEnd);
    setEditCampStart(s.campaignStart);
    setEditCampEnd(s.campaignEnd);
    setEditVoteStart(s.votingStart);
    setEditVoteEnd(s.votingEnd);
  }

  function openCreateElectionModal() {
    applyTodayScheduleToCreate();
    setEcModal('create_election');
  }

  function startEditCalendar(el: Election) {
    setEditTitle(el.title);
    setEditCandStart(toDatetimeLocalInputValue(el.candidacyStart));
    setEditCandEnd(toDatetimeLocalInputValue(el.candidacyEnd));
    setEditJudgStart(toDatetimeLocalInputValue(el.judgmentStart));
    setEditJudgEnd(toDatetimeLocalInputValue(el.judgmentEnd));
    setEditCampStart(toDatetimeLocalInputValue(el.campaignStart));
    setEditCampEnd(toDatetimeLocalInputValue(el.campaignEnd));
    setEditVoteStart(toDatetimeLocalInputValue(el.votingStart));
    setEditVoteEnd(toDatetimeLocalInputValue(el.votingEnd));
    setEditingCal(true);
  }

  async function handleCreateElec(e: React.FormEvent) {
    e.preventDefault();
    if (!canManageElections) return;
    if (selectedHouses.length === 0) {
      onNotify('Selecione ao menos uma Casa ou Assembleia Regional em disputa.');
      return;
    }
    const schedulePayload = {
      candidacyStart: candStart.trim(),
      candidacyEnd: candEnd.trim(),
      judgmentStart: judgStart.trim(),
      judgmentEnd: judgEnd.trim(),
      campaignStart: campStart.trim(),
      campaignEnd: campEnd.trim(),
      votingStart: voteStart.trim(),
      votingEnd: voteEnd.trim(),
    };
    const scheduleCheck = validateElectionSchedule(schedulePayload);
    if (!scheduleCheck.valid) {
      onNotify(scheduleCheck.error || 'Verifique a ordem das datas do calendário eleitoral.');
      return;
    }
    const { office, nationScope } = resolvePrimaryOfficeAndScope(selectedHouses);
    setBusy(true);
    try {
      const next = await createElection(
        {
          title: elecTitle.trim(),
          office,
          nationScope,
          contestedHouses: selectedHouses,
          candidacyStart: schedulePayload.candidacyStart || undefined,
          candidacyEnd: schedulePayload.candidacyEnd || undefined,
          judgmentStart: schedulePayload.judgmentStart || undefined,
          judgmentEnd: schedulePayload.judgmentEnd || undefined,
          campaignStart: schedulePayload.campaignStart || undefined,
          campaignEnd: schedulePayload.campaignEnd || undefined,
          votingStart: schedulePayload.votingStart || undefined,
          votingEnd: schedulePayload.votingEnd || undefined,
        },
        sessionToken
      );
      onSnapshot(next);
      if (next.elections?.[0]) setSelectedElecId(next.elections[0].id);
      applyTodayScheduleToCreate();
      setEcModal(null);
      setEcSubTab('processos');
      onNotify('Pleito parlamentar convocado e calendário publicado no Boletim Oficial!');
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Erro ao convocar eleição.');
    } finally {
      setBusy(false);
    }
  }

  async function handleSaveCal(e: React.FormEvent) {
    e.preventDefault();
    if (!activeElection) return;
    const schedulePayload = {
      candidacyStart: editCandStart.trim(),
      candidacyEnd: editCandEnd.trim(),
      judgmentStart: editJudgStart.trim(),
      judgmentEnd: editJudgEnd.trim(),
      campaignStart: editCampStart.trim(),
      campaignEnd: editCampEnd.trim(),
      votingStart: editVoteStart.trim(),
      votingEnd: editVoteEnd.trim(),
    };
    const scheduleCheck = validateElectionSchedule(schedulePayload);
    if (!scheduleCheck.valid) {
      onNotify(scheduleCheck.error || 'Verifique a ordem das datas do calendário eleitoral.');
      return;
    }
    setBusy(true);
    try {
      const next = await updateElectionCalendar(
        activeElection.id,
        {
          title: editTitle.trim() || activeElection.title,
          ...schedulePayload,
        },
        sessionToken
      );
      onSnapshot(next);
      setEditingCal(false);
      onNotify('Calendário atualizado no sistema e publicado no Boletim Oficial!');
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Erro ao salvar calendário.');
    } finally {
      setBusy(false);
    }
  }

  async function handleJudgeCand(
    electionId: string,
    candidateUserId: string,
    decision: 'approved' | 'rejected' | 'revoked',
    houseId?: ElectionContestedHouseId
  ) {
    const key = `${electionId}_${houseId || 'default'}_${candidateUserId}`;
    const reason = (judgeReasons[key] || '').trim();
    if ((decision === 'rejected' || decision === 'revoked') && reason.length < 3) {
      onNotify('Informe a justificativa oficial antes de indeferir ou cassar a candidatura.');
      return;
    }
    setBusy(true);
    try {
      const next = await judgeElectionCandidate(
        electionId,
        candidateUserId,
        decision,
        reason,
        sessionToken,
        houseId
      );
      onSnapshot(next);
      setJudgeReasons((p) => ({ ...p, [key]: '' }));
      onNotify('Decisão publicada no Boletim Oficial da Comissão Eleitoral!');
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Erro ao julgar candidatura.');
    } finally {
      setBusy(false);
    }
  }

  async function handleAdvanceElec(status: Election['status']) {
    if (!activeElection) return;
    setBusy(true);
    try {
      const next = await advanceElectionPhase(activeElection.id, status, sessionToken);
      onSnapshot(next);
      onNotify(
        status === 'finished'
          ? 'Urnas encerradas! Candidatos com 0 votos receberam 1 voto mínimo. Libere a apuração casa por casa abaixo.'
          : 'Fase eleitoral avançada pela Comissão Eleitoral!'
      );
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Erro ao avançar fase.');
    } finally {
      setBusy(false);
    }
  }

  async function handleForceOneVote() {
    if (!activeElection) return;
    setBusy(true);
    try {
      const next = await setElectionOneVotePerCandidate(activeElection.id, sessionToken);
      onSnapshot(next);
      onNotify(
        'Votos ajustados! Todos os candidatos deferidos em todas as Casas estão com exatamente 1 voto cada, e a maioria nos Comuns foi atualizada.'
      );
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Erro ao ajustar votos para 1 por candidato.');
    } finally {
      setBusy(false);
    }
  }

  const [tallyDrafts, setTallyDrafts] = useState<Record<string, string>>({});

  async function handleSaveTallyRelease(
    houseId: ElectionContestedHouseId,
    opts: { released?: boolean; releaseAt?: string }
  ) {
    if (!activeElection) return;
    setBusy(true);
    try {
      const next = await updateElectionHouseTallyRelease(
        activeElection.id,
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

  async function handlePostBulletin(e: React.FormEvent) {
    e.preventDefault();
    if (!bulletinTitle.trim() || !bulletinBody.trim()) return;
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
      setEcModal(null);
      setEcSubTab('processos');
      onNotify('Comunicado publicado no Boletim Oficial da Comissão Eleitoral!');
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Erro ao publicar boletim.');
    } finally {
      setBusy(false);
    }
  }

  async function handleSubmitElectoralComplaint(e: React.FormEvent) {
    e.preventDefault();
    if (ecSummary.trim().length < 5) {
      onNotify('Descreva o ocorrido com pelo menos 5 caracteres.');
      return;
    }
    setBusy(true);
    try {
      const next = await submitElectoralComplaint(
        {
          violationType: ecViolationType,
          electionId: ecTargetElecId || undefined,
          targetUserId: ecTargetUid || undefined,
          targetName: ecTargetName.trim() || 'Candidato(a) / Partido',
          summary: ecSummary,
          docUrl: ecDocUrl || undefined,
          pdfName: ecPdfName || undefined,
          pdfDataUrl: ecPdfDataUrl || undefined,
        },
        sessionToken
      );
      onSnapshot(next);
      setEcViolationType('propaganda_irregular');
      setEcTargetElecId('');
      setEcTargetUid('');
      setEcTargetName('');
      setEcSummary('');
      setEcDocUrl('');
      setEcPdfName('');
      setEcPdfDataUrl('');
      setEcModal(null);
      setEcSubTab('processos');
      onNotify('Denúncia de crime eleitoral protocolada na Comissão Eleitoral!');
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Erro ao protocolar denúncia eleitoral.');
    } finally {
      setBusy(false);
    }
  }

  async function handleJudgeElectoralComplaint(
    complaintId: string,
    decision: 'archived' | 'warning' | 'revoked' | 'ineligible'
  ) {
    const note = (ecDecisionNotes[complaintId] || '').trim();
    if (note.length < 3) {
      onNotify('Informe a fundamentação da Comissão Eleitoral antes de julgar.');
      return;
    }
    setBusy(true);
    try {
      const next = await judgeElectoralComplaint(
        complaintId,
        decision,
        note,
        {
          sendCopyToCps: Boolean(ecSendToCps[complaintId]),
          ineligibleDays: decision === 'ineligible' ? ecIneligibleDays[complaintId] || 7 : undefined,
        },
        sessionToken
      );
      onSnapshot(next);
      setEcDecisionNotes((p) => ({ ...p, [complaintId]: '' }));
      const msg =
        decision === 'archived'
          ? 'Denúncia eleitoral arquivada (improcedente).'
          : decision === 'warning'
          ? 'Advertência oficial aplicada e publicada no Boletim!'
          : decision === 'revoked'
          ? 'Candidatura/mandato cassado pela Comissão Eleitoral!'
          : 'Inelegibilidade temporária aplicada e publicada no Boletim!';
      onNotify(msg);
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Erro ao julgar crime eleitoral.');
    } finally {
      setBusy(false);
    }
  }

  // Tribunal de Contas Nacional Handlers
  async function handleCreateAudit(e: React.FormEvent) {
    e.preventDefault();
    if (!auditSummary.trim()) return;
    setBusy(true);
    try {
      const label =
        auditTargetType === 'ministry'
          ? UK_MINISTRIES.find((m) => m.id === auditMinistryId)?.department || auditTargetLabel
          : auditTargetType === 'treasury'
          ? 'Tesouro Real da União'
          : auditTargetLabel || 'Contratos e Licitações Públicas';
      const next = await createAuditReport(
        {
          targetType: auditTargetType,
          targetLabel: label,
          ministryId: auditTargetType === 'ministry' ? auditMinistryId : undefined,
          verdict: auditVerdict,
          summary: auditSummary,
          amountAuditedGBP: Number(auditAmount) > 0 ? Number(auditAmount) : undefined,
          docUrl: auditDocUrl || undefined,
          pdfName: auditPdfName || undefined,
          pdfDataUrl: auditPdfDataUrl || undefined,
        },
        sessionToken
      );
      onSnapshot(next);
      setAuditSummary('');
      setAuditAmount('');
      setAuditDocUrl('');
      setAuditPdfName('');
      setAuditPdfDataUrl('');
      setAuditModal(null);
      setAuditSubTab('auditorias');
      onNotify('Relatório de auditoria publicado pelo Tribunal de Contas Nacional!');
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Erro ao emitir auditoria.');
    } finally {
      setBusy(false);
    }
  }

  async function handleBudgetOpinion(budgetId: string) {
    const verdict = budgetOpinionVerdicts[budgetId] || 'favorable';
    const summary = (budgetOpinionNotes[budgetId] || '').trim();
    if (summary.length < 5) {
      onNotify('Informe o parecer técnico sobre o Orçamento antes de publicar.');
      return;
    }
    setBusy(true);
    try {
      const next = await reviewBudgetByAudit(budgetId, verdict, summary, sessionToken);
      onSnapshot(next);
      setBudgetOpinionNotes((p) => ({ ...p, [budgetId]: '' }));
      setAuditSubTab('auditorias');
      onNotify('Parecer técnico sobre o Orçamento emitido pelo Tribunal de Contas!');
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Erro ao emitir parecer orçamentário.');
    } finally {
      setBusy(false);
    }
  }

  async function handleModalBudgetOpinion(e: React.FormEvent) {
    e.preventDefault();
    const targetId = modalBudgetId || budgets[0]?.id || '';
    if (!targetId) {
      onNotify('Nenhum Orçamento do Governo disponível para parecer.');
      return;
    }
    if (modalBudgetNote.trim().length < 5) {
      onNotify('Informe a fundamentação técnica do parecer orçamentário.');
      return;
    }
    setBusy(true);
    try {
      const next = await reviewBudgetByAudit(targetId, modalBudgetVerdict, modalBudgetNote.trim(), sessionToken, {
        docUrl: modalBudgetDocUrl || undefined,
        pdfName: modalBudgetPdfName || undefined,
        pdfDataUrl: modalBudgetPdfDataUrl || undefined,
      });
      onSnapshot(next);
      setModalBudgetId('');
      setModalBudgetNote('');
      setModalBudgetDocUrl('');
      setModalBudgetPdfName('');
      setModalBudgetPdfDataUrl('');
      setAuditModal(null);
      setAuditSubTab('auditorias');
      onNotify('Parecer Orçamentário publicado pelo Tribunal de Contas Nacional!');
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Erro ao emitir parecer orçamentário.');
    } finally {
      setBusy(false);
    }
  }

  async function handleReportIrregularity(e: React.FormEvent) {
    e.preventDefault();
    if (irregTitle.trim().length < 3 || irregSummary.trim().length < 5) {
      onNotify('Informe o título e os achados técnicos da irregularidade.');
      return;
    }
    setBusy(true);
    try {
      const next = await reportAuditIrregularity(
        {
          title: irregTitle.trim(),
          targetName: irregTargetName.trim() || 'Ministério / Órgão Público',
          targetUserId: irregTargetUid || undefined,
          amountGBP: Number(irregAmount) > 0 ? Number(irregAmount) : undefined,
          summary: irregSummary.trim(),
          docUrl: irregDocUrl || undefined,
          pdfName: irregPdfName || undefined,
          pdfDataUrl: irregPdfDataUrl || undefined,
        },
        sessionToken
      );
      onSnapshot(next);
      setIrregTitle('');
      setIrregTargetUid('');
      setIrregTargetName('');
      setIrregAmount('');
      setIrregSummary('');
      setIrregDocUrl('');
      setIrregPdfName('');
      setIrregPdfDataUrl('');
      setAuditModal(null);
      setAuditSubTab('auditorias');
      onNotify('Representação encaminhada à Promotoria da Coroa e à Suprema Corte!');
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Erro ao encaminhar representação.');
    } finally {
      setBusy(false);
    }
  }

  async function handleJudgeBarEthics(e: React.FormEvent) {
    e.preventDefault();
    const targetUid = ethicsTargetUid || registeredBarLawyers[0]?.userId || '';
    if (!targetUid || ethicsInfraction.trim().length < 3 || ethicsDecisionNote.trim().length < 3) {
      onNotify('Selecione o(a) advogado(a) e preencha a infração e a fundamentação da decisão.');
      return;
    }
    setBusy(true);
    try {
      const next = await judgeBarEthics(
        {
          targetUserId: targetUid,
          infractionTitle: ethicsInfraction.trim(),
          summary: ethicsSummary.trim(),
          penalty: ethicsPenalty,
          suspendedDays: ethicsPenalty === 'suspended' ? Number(ethicsDays) || 7 : undefined,
          decisionNote: ethicsDecisionNote.trim(),
        },
        sessionToken
      );
      onSnapshot(next);
      setEthicsTargetUid('');
      setEthicsInfraction('');
      setEthicsSummary('');
      setEthicsPenalty('warning');
      setEthicsDays('7');
      setEthicsDecisionNote('');
      setBarModal(null);
      onNotify('Decisão do Tribunal de Ética publicada e atualizada no Quadro da Ordem!');
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Erro ao julgar processo disciplinar.');
    } finally {
      setBusy(false);
    }
  }

  async function handlePublishBarNote(e: React.FormEvent) {
    e.preventDefault();
    if (barNoteTitle.trim().length < 3 || barNoteBody.trim().length < 5) {
      onNotify('Informe o título e o texto oficial da Nota Institucional.');
      return;
    }
    setBusy(true);
    try {
      const next = await publishBarNote(
        {
          title: barNoteTitle.trim(),
          body: barNoteBody.trim(),
          docUrl: barNoteDocUrl || undefined,
          pdfName: barNotePdfName || undefined,
          pdfDataUrl: barNotePdfDataUrl || undefined,
        },
        sessionToken
      );
      onSnapshot(next);
      setBarNoteTitle('');
      setBarNoteBody('');
      setBarNoteDocUrl('');
      setBarNotePdfName('');
      setBarNotePdfDataUrl('');
      setBarModal(null);
      setBarSubTab('diretoria');
      onNotify('Nota Institucional da Ordem publicada na Gazeta Oficial!');
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Erro ao publicar Nota Institucional.');
    } finally {
      setBusy(false);
    }
  }

  const ORGAN_TABS: { id: OrganSubTab; label: string; icon: React.ComponentType<{ className?: string }> }[] = [
    { id: 'supreme_court', label: 'Suprema Corte', icon: Gavel },
    { id: 'cps', label: 'Promotoria da Coroa', icon: Scale },
    { id: 'scotland_yard', label: 'Polícia Metropolitana', icon: Shield },
    { id: 'electoral_commission', label: 'Comissão Eleitoral', icon: Users },
    { id: 'audit_office', label: 'Tribunal de Contas Nacional', icon: ScrollText },
    { id: 'bar_association', label: 'Ordem dos Advogados', icon: Briefcase },
  ];

  return (
    <div className="space-y-5">
      {/* Horizontal Sub-Tabs for the 5 Justice & Control Organs */}
      <div className="flex items-center gap-1.5 p-1.5 rounded-2xl bg-[var(--card)] border border-[var(--line)] overflow-x-auto shadow-xs">
        {ORGAN_TABS.map((tab) => {
          const Icon = tab.icon;
          const active = organTab === tab.id;
          return (
            <button
              key={tab.id}
              type="button"
              onClick={() => setOrganTab(tab.id)}
              className={`px-3.5 py-2 rounded-xl text-xs font-semibold transition-all whitespace-nowrap shrink-0 flex items-center gap-1.5 ${
                active
                  ? 'bg-gradient-to-r from-[#012169] to-[#1E3A8A] text-white shadow-xs'
                  : 'text-[var(--ink-soft)] hover:text-[var(--ink)] hover:bg-[var(--paper-2)]'
              }`}
            >
              <Icon className="w-3.5 h-3.5 shrink-0" />
              <span>{tab.label}</span>
            </button>
          );
        })}
      </div>

      {/* 1. SUPREMA CORTE */}
      {organTab === 'supreme_court' && (() => {
        const activeCourtCases = visibleCourtCases.filter((c) => c.status !== 'ruled');
        const ruledCourtCases = visibleCourtCases.filter((c) => c.status === 'ruled');
        const filteredCourtCases =
          supremeCaseFilter === 'active'
            ? activeCourtCases
            : supremeCaseFilter === 'ruled'
            ? ruledCourtCases
            : visibleCourtCases;

        return (
          <div className="space-y-4">
            <InstitutionBanner
              src={UK_ASSETS.supremeCourt}
              alt="Suprema Corte do Reino Unido"
              subtitle="Poder Judiciário · Corte Constitucional & Penal"
              title="Suprema Corte do Reino Unido"
            />

            {/* A. 3 Ícones de Ação Rápida (abrem janela/modal ao clicar, nivelados) */}
            <div className="grid grid-cols-3 gap-2.5 items-stretch">
              {[
                {
                  id: 'file_case' as const,
                  label: 'Protocolar Ação / Habeas Corpus',
                  icon: Scale,
                  iconColor: 'text-sky-300',
                  bgTint: 'bg-sky-500/15',
                  borderHover: 'hover:border-sky-400/60',
                  badge: null as string | null,
                },
                {
                  id: 'annul_law' as const,
                  label: 'Anular Lei ou Decreto',
                  icon: ScrollText,
                  iconColor: 'text-purple-300',
                  bgTint: 'bg-purple-500/15',
                  borderHover: 'hover:border-purple-400/60',
                  badge: isSupremeJudge ? null : 'Juízes',
                },
                {
                  id: 'revoke_mandate' as const,
                  label: 'Cassar Mandato Público',
                  icon: Gavel,
                  iconColor: 'text-rose-300',
                  bgTint: 'bg-rose-500/15',
                  borderHover: 'hover:border-rose-400/60',
                  badge: isSupremeJudge ? null : 'Juízes',
                },
              ].map((action) => {
                const Icon = action.icon;
                const isOpen = supremeModal === action.id;
                return (
                  <button
                    key={action.id}
                    type="button"
                    onClick={() => setSupremeModal(action.id)}
                    className={`relative h-full min-h-[96px] flex flex-col items-center justify-start gap-2 px-2 py-3 rounded-2xl border text-center transition-all ${
                      isOpen
                        ? 'bg-[#172554] border-[#d4af37] shadow-[0_0_0_1px_rgba(212,175,55,0.45)]'
                        : `bg-[#172554]/90 border-[#1e3560] hover:bg-[#172554]/80 ${action.borderHover}`
                    }`}
                  >
                    {action.badge && (
                      <span className="absolute top-1.5 right-1.5 inline-flex items-center gap-0.5 text-[9px] font-bold text-slate-400">
                        <Lock className="w-2.5 h-2.5" />
                      </span>
                    )}
                    <div className={`w-9 h-9 rounded-xl flex items-center justify-center shrink-0 ${action.bgTint}`}>
                      <Icon className={`w-4 h-4 ${action.iconColor}`} />
                    </div>
                    <span className="text-[10.5px] sm:text-[11px] font-bold leading-tight text-slate-100 flex-1 flex items-center justify-center">
                      {action.label}
                    </span>
                  </button>
                );
              })}
            </div>

            {/* B. 3 Subabas da Suprema Corte */}
            <div className="grid grid-cols-3 gap-1.5 p-1.5 rounded-2xl bg-[#172554]/90 border border-blue-400/20">
              {[
                {
                  id: 'membros' as const,
                  label: 'Magistrados',
                  icon: Users,
                  iconColor: 'text-amber-400',
                },
                {
                  id: 'plenario' as const,
                  label: 'Plenário',
                  icon: Gavel,
                  iconColor: 'text-sky-400',
                },
                {
                  id: 'processos' as const,
                  label: `Processos (${visibleCourtCases.length})`,
                  icon: Scale,
                  iconColor: 'text-purple-400',
                },
              ].map((tab) => {
                const Icon = tab.icon;
                const active = supremeSubTab === tab.id;
                return (
                  <button
                    key={tab.id}
                    type="button"
                    onClick={() => setSupremeSubTab(tab.id)}
                    className={`min-w-0 inline-flex items-center justify-center gap-1.5 px-2 py-2 rounded-xl text-[11px] sm:text-xs font-bold whitespace-nowrap transition-all border ${
                      active
                        ? 'bg-[#172554] border-[#d4af37] text-[#f2d388] shadow-xs'
                        : 'bg-transparent border-transparent text-slate-300 hover:text-white hover:bg-white/5'
                    }`}
                  >
                    <Icon className={`w-3.5 h-3.5 shrink-0 ${active ? 'text-[#d4af37]' : tab.iconColor}`} />
                    <span className="truncate">{tab.label}</span>
                  </button>
                );
              })}
            </div>

            {/* SUBABA 1: MEMBROS & SABATINA */}
            {supremeSubTab === 'membros' && (
              <div className="space-y-5">
                {renderOrganHeaderAndSabatina(
                  'supremeCourt',
                  world.supremeCourt || [],
                  INSTITUTION_CAPACITIES.supremeCourt,
                  true,
                  'Julga processos constitucionais, criminais e Habeas Corpus, cassa mandatos públicos e anula leis ou decretos contrários à Constituição.'
                )}

                <InstitutionInternalElectionBanner
                  institutionKeys={['supreme_court_leadership']}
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

            {/* SUBABA 2: PLENÁRIO */}
            {supremeSubTab === 'plenario' && (
              <LiveSessionPanel
                institutionId="supreme_court"
                institutionName="Suprema Corte do Reino Unido"
                me={me}
                world={world}
                citizens={citizens}
                courtCases={visibleCourtCases}
                elections={elections}
                isRoyalAdmin={isRoyalAdmin}
                isPresident={world.supremeCourtPresidentId === me.userId}
                isVicePresident={world.supremeCourtVicePresidentId === me.userId}
                userRoleTitle={
                  world.supremeCourtPresidentId === me.userId
                    ? 'Presidente da Suprema Corte'
                    : world.supremeCourtVicePresidentId === me.userId
                    ? 'Vice-Presidente da Suprema Corte'
                    : isSupremeJudge
                    ? 'Juiz da Suprema Corte'
                    : meHasActiveBar
                    ? 'Advogado(a) / Parte'
                    : 'Cidadão Observador'
                }
                queueButtonLabel="Solicitar Sustentação Oral"
                onSnapshot={onSnapshot}
                onNotify={onNotify}
              />
            )}

            {/* SUBABA 3: PROCESSOS */}
            {supremeSubTab === 'processos' && (
              <div className="bg-[var(--card)] border border-[var(--line)] rounded-2xl p-5 space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-2.5">
                  <h3 className="font-display text-lg font-bold">
                    Processos na Suprema Corte ({visibleCourtCases.length})
                  </h3>
                  <div className="flex items-center gap-1.5 text-xs">
                    {[
                      { id: 'all' as const, label: `Todos (${visibleCourtCases.length})` },
                      { id: 'active' as const, label: `Em Pauta (${activeCourtCases.length})` },
                      { id: 'ruled' as const, label: `Julgados (${ruledCourtCases.length})` },
                    ].map((f) => (
                      <button
                        key={f.id}
                        type="button"
                        onClick={() => setSupremeCaseFilter(f.id)}
                        className={`px-2.5 py-1 rounded-lg font-bold border transition-colors ${
                          supremeCaseFilter === f.id
                            ? 'bg-[#d4af37] text-[#071124] border-[#e8c966]'
                            : 'bg-[var(--paper)] text-slate-300 border-[var(--line)] hover:text-white'
                        }`}
                      >
                        {f.label}
                      </button>
                    ))}
                  </div>
                </div>

                {filteredCourtCases.length === 0 ? (
                  <p className="text-xs text-[var(--ink-soft)] py-3">
                    {visibleCourtCases.length === 0
                      ? 'Nenhum processo judicial protocolado na Suprema Corte.'
                      : supremeCaseFilter === 'active'
                      ? 'Nenhum processo em pauta no momento.'
                      : 'Nenhum processo julgado até o momento.'}
                  </p>
                ) : (
                  <div className="space-y-3">
                    {filteredCourtCases.map((c) => {
                      const rAtt = rulingAttachDrafts[c.id] || { docUrl: '', pdfName: '', pdfDataUrl: '' };
                      return (
                        <div key={c.id} className="p-4 rounded-xl bg-[var(--paper)] border border-[var(--line)] space-y-2.5">
                          <div className="flex items-center justify-between text-xs">
                            <span className="font-bold text-purple-300">
                              {c.number} {c.isHabeasCorpus || c.type === 'habeas_corpus' ? '· HABEAS CORPUS' : ''}
                            </span>
                            <span className="px-2 py-0.5 rounded bg-[var(--paper-2)] text-[10px] font-bold uppercase">
                              {c.status === 'ruled' ? 'Julgado' : 'Em pauta'}
                            </span>
                          </div>
                          <div className="font-semibold text-sm">{c.title}</div>
                          <div className="text-xs text-[var(--ink-soft)]">
                            Autor: {c.plaintiffName} vs {c.defendantName} — {c.summary}
                          </div>
                          <AttachmentBadges docUrl={c.docUrl} pdfName={c.pdfName} pdfDataUrl={c.pdfDataUrl} />

                          {(c.lawyerName || c.defenseLawyerName || c.defenseBrief) && (
                            <div className="p-2.5 rounded-lg bg-[var(--card)] border border-[var(--line)] text-[11px] space-y-1">
                              {c.lawyerName && (
                                <div className="text-sky-300">
                                  <strong>Advocacia (Autor):</strong> {c.lawyerName}
                                </div>
                              )}
                              {c.defenseLawyerName && (
                                <div className="text-amber-300">
                                  <strong>Advocacia (Defesa):</strong> {c.defenseLawyerName}
                                </div>
                              )}
                              {c.defenseBrief && (
                                <div className="text-[var(--ink-soft)]">
                                  <strong>Sustentação:</strong> {c.defenseBrief}
                                </div>
                              )}
                            </div>
                          )}

                          {meHasActiveBar && !isRoyalAdmin && c.status !== 'ruled' && (
                            <div className="p-2.5 rounded-xl bg-[var(--paper-2)] border border-[var(--line)] space-y-2">
                              <div className="text-[11px] font-bold text-amber-200">
                                Atuação da Ordem dos Advogados do Reino Unido
                              </div>
                              <input
                                type="text"
                                value={briefDrafts[c.id] || ''}
                                onChange={(e) => setBriefDrafts((p) => ({ ...p, [c.id]: e.target.value }))}
                                placeholder="Petição / sustentação oral nos autos (opcional)..."
                                className="w-full px-3 py-1.5 rounded-lg border border-[var(--line)] bg-[var(--card)] text-xs"
                              />
                              <div className="flex flex-wrap gap-2">
                                <button
                                  type="button"
                                  disabled={busy}
                                  onClick={() => handleRepresentCase(c.id, 'plaintiff')}
                                  className="px-3 py-1 rounded-lg bg-sky-700 text-white text-[11px] font-bold"
                                >
                                  Atuar pelo Autor
                                </button>
                                <button
                                  type="button"
                                  disabled={busy}
                                  onClick={() => handleRepresentCase(c.id, 'defense')}
                                  className="px-3 py-1 rounded-lg bg-amber-500 text-slate-950 text-[11px] font-bold"
                                >
                                  Atuar pela Defesa
                                </button>
                              </div>
                            </div>
                          )}

                          {c.ruling ? (
                            <div className="p-2.5 rounded-lg bg-purple-500/15 border border-purple-400/40 text-purple-100 text-xs space-y-1.5">
                              <div>
                                <strong>Acórdão ({c.judgeName}):</strong> {c.ruling}
                                {c.prisonDays ? ` · Pena: ${c.prisonDays} dia(s) de prisão` : ''}
                              </div>
                              <AttachmentBadges
                                docUrl={c.rulingDocUrl}
                                pdfName={c.rulingPdfName}
                                pdfDataUrl={c.rulingPdfDataUrl}
                              />
                            </div>
                          ) : (
                            isSupremeJudge && (
                              <div className="space-y-2 pt-1">
                                <div className="flex flex-wrap items-center gap-2">
                                  <input
                                    type="text"
                                    value={rulingDrafts[c.id] || ''}
                                    onChange={(e) => setRulingDrafts((p) => ({ ...p, [c.id]: e.target.value }))}
                                    placeholder="Proferir sentença / acórdão..."
                                    className="flex-1 min-w-[180px] px-3 py-1.5 rounded-lg border border-[var(--line)] bg-[var(--card)] text-xs"
                                  />
                                  <input
                                    type="number"
                                    min={0}
                                    max={3650}
                                    value={sentenceDaysDrafts[c.id] || ''}
                                    onChange={(e) => setSentenceDaysDrafts((p) => ({ ...p, [c.id]: e.target.value }))}
                                    placeholder="Prisão (dias)"
                                    className="w-32 px-2.5 py-1.5 rounded-lg border border-[var(--line)] bg-[var(--card)] text-xs font-mono-num"
                                  />
                                </div>
                                <AttachmentPicker
                                  compact
                                  docUrl={rAtt.docUrl}
                                  pdfName={rAtt.pdfName}
                                  pdfDataUrl={rAtt.pdfDataUrl}
                                  onChangeDocUrl={(val) =>
                                    setRulingAttachDrafts((p) => ({
                                      ...p,
                                      [c.id]: { ...rAtt, docUrl: val },
                                    }))
                                  }
                                  onChangePdf={(pdfName, pdfDataUrl) =>
                                    setRulingAttachDrafts((p) => ({
                                      ...p,
                                      [c.id]: { ...rAtt, pdfName, pdfDataUrl },
                                    }))
                                  }
                                  onError={onNotify}
                                />
                                <div className="flex flex-wrap items-center justify-between gap-2">
                                  <label className="inline-flex items-center gap-1.5 text-[11px] text-emerald-300 cursor-pointer">
                                    <input
                                      type="checkbox"
                                      checked={Boolean(releaseDrafts[c.id])}
                                      onChange={(e) => setReleaseDrafts((p) => ({ ...p, [c.id]: e.target.checked }))}
                                    />
                                    <span>Conceder Soltura / Habeas Corpus</span>
                                  </label>
                                  <button
                                    type="button"
                                    disabled={busy}
                                    onClick={() => handleRuleCase(c.id)}
                                    className="px-3.5 py-1.5 rounded-lg bg-purple-700 text-white text-xs font-bold"
                                  >
                                    Julgar &amp; Publicar Acórdão
                                  </button>
                                </div>
                              </div>
                            )
                          )}
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>
            )}

            {/* MODAIS DAS 3 AÇÕES RÁPIDAS DA SUPREMA CORTE */}
            {supremeModal && (
              <div
                className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-[#0F1A3B]/70 backdrop-blur-xs"
                onClick={() => setSupremeModal(null)}
              >
                <div
                  className="w-full max-w-lg max-h-[90vh] overflow-y-auto rounded-2xl bg-[#172554] border border-[#d4af37]/45 shadow-2xl p-5 space-y-4"
                  onClick={(e) => e.stopPropagation()}
                >
                  <div className="flex items-start justify-between gap-3 border-b border-[var(--line)] pb-3">
                    <div className="flex items-center gap-2">
                      {supremeModal === 'file_case' && <Scale className="w-5 h-5 text-sky-300 shrink-0" />}
                      {supremeModal === 'annul_law' && <ScrollText className="w-5 h-5 text-purple-300 shrink-0" />}
                      {supremeModal === 'revoke_mandate' && <Gavel className="w-5 h-5 text-rose-300 shrink-0" />}
                      <h3 className="font-display text-lg font-bold text-white">
                        {supremeModal === 'file_case'
                          ? 'Protocolar Ação / Habeas Corpus'
                          : supremeModal === 'annul_law'
                          ? 'Anular Lei ou Decreto'
                          : 'Cassar Mandato Público'}
                      </h3>
                    </div>
                    <button
                      type="button"
                      onClick={() => setSupremeModal(null)}
                      aria-label="Fechar"
                      className="p-1.5 rounded-lg text-slate-400 hover:text-white hover:bg-white/10 transition-colors"
                    >
                      <X className="w-4 h-4" />
                    </button>
                  </div>

                  {supremeModal === 'file_case' && (
                    <form onSubmit={handleFileCase} className="space-y-3">
                      {isRoyalAdmin ? (
                        <div className="p-4 rounded-xl bg-[var(--paper)] border border-[var(--line)] text-xs text-[var(--ink-soft)] leading-relaxed">
                          A Família Real não ajuíza processos nem profere sentenças — o Judiciário é independente.
                        </div>
                      ) : (
                        <>
                          <select
                            value={caseType}
                            onChange={(e) => setCaseType(e.target.value as CourtCase['type'])}
                            className="w-full px-3 py-2 rounded-xl border border-[var(--line)] bg-[var(--paper)] text-xs"
                          >
                            <option value="judicial_review">Revisão Constitucional (Suprema Corte)</option>
                            <option value="electoral_dispute">Contencioso Eleitoral</option>
                            <option value="crown_petition">Petição Civil</option>
                            <option value="criminal_cps">Denúncia Criminal (Promotoria)</option>
                            <option value="police_inquiry">Inquérito Policial (Polícia Metropolitana)</option>
                            <option value="habeas_corpus">Habeas Corpus (Soltura · Exige Ordem dos Advogados)</option>
                          </select>
                          <select
                            value={caseTargetUid}
                            onChange={(e) => {
                              const uid = e.target.value;
                              setCaseTargetUid(uid);
                              const targetCit = citizens.find((x) => x.userId === uid);
                              if (targetCit) setCaseDefendant(targetCit.politicalName);
                            }}
                            className="w-full px-3 py-2 rounded-xl border border-[var(--line)] bg-[var(--paper)] text-xs"
                          >
                            <option value="">Alvo / Paciente cidadão (opcional)...</option>
                            {nonRoyaltyCitizens.map((cit) => (
                              <option key={cit.userId} value={cit.userId}>
                                {cit.politicalName} ({getNation(cit.nation).name}){isCitizenCurrentlyImprisoned(cit) ? ' · PRESO' : ''}
                              </option>
                            ))}
                          </select>
                          <input
                            type="text"
                            required
                            value={caseTitle}
                            onChange={(e) => setCaseTitle(e.target.value)}
                            placeholder="Assunto do processo"
                            className="w-full px-3 py-2 rounded-xl border border-[var(--line)] bg-[var(--paper)] text-xs"
                          />
                          <input
                            type="text"
                            required
                            value={caseDefendant}
                            onChange={(e) => setCaseDefendant(e.target.value)}
                            placeholder="Parte requerida / réu / paciente"
                            className="w-full px-3 py-2 rounded-xl border border-[var(--line)] bg-[var(--paper)] text-xs"
                          />
                          <textarea
                            rows={3}
                            required
                            value={caseSummary}
                            onChange={(e) => setCaseSummary(e.target.value)}
                            placeholder="Fundamentação jurídica..."
                            className="w-full px-3 py-2 rounded-xl border border-[var(--line)] bg-[var(--paper)] text-xs"
                          />
                          <AttachmentPicker
                            compact
                            docUrl={caseDocUrl}
                            pdfName={casePdfName}
                            pdfDataUrl={casePdfDataUrl}
                            onChangeDocUrl={setCaseDocUrl}
                            onChangePdf={(n, d) => {
                              setCasePdfName(n);
                              setCasePdfDataUrl(d);
                            }}
                            onError={onNotify}
                          />
                          <button
                            type="submit"
                            disabled={busy}
                            className="w-full py-2.5 px-4 rounded-xl bg-purple-700 hover:bg-purple-600 text-white text-xs font-bold disabled:opacity-50"
                          >
                            Protocolar na Suprema Corte
                          </button>
                        </>
                      )}
                    </form>
                  )}

                  {supremeModal === 'annul_law' && (
                    <form onSubmit={handleAnnulLaw} className="space-y-3">
                      <p className="text-xs text-[var(--ink-soft)]">
                        Controle de constitucionalidade: declara nulidade de Leis Sancionadas pelo Parlamento ou Decretos Executivos vigentes.
                      </p>
                      {isSupremeJudge ? (
                        <>
                          <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                            <select
                              value={annulKind}
                              onChange={(e) => {
                                setAnnulKind(e.target.value as 'bill' | 'decree');
                                setAnnulTargetId('');
                              }}
                              className="px-3 py-2 rounded-xl border border-[var(--line)] bg-[var(--paper)] text-xs"
                            >
                              <option value="bill">Lei Sancionada</option>
                              <option value="decree">Decreto Executivo</option>
                            </select>
                            <select
                              required
                              value={annulTargetId}
                              onChange={(e) => setAnnulTargetId(e.target.value)}
                              className="sm:col-span-2 px-3 py-2 rounded-xl border border-[var(--line)] bg-[var(--paper)] text-xs"
                            >
                              <option value="">
                                {annulKind === 'bill' ? 'Selecionar lei sancionada...' : 'Selecionar decreto vigente...'}
                              </option>
                              {annulKind === 'bill'
                                ? sanctionedBills.map((b) => (
                                    <option key={b.id} value={b.id}>
                                      {b.number} — {b.title}
                                    </option>
                                  ))
                                : activeDecrees.map((d) => (
                                    <option key={d.id} value={d.id}>
                                      {d.number} — {d.title}
                                    </option>
                                  ))}
                            </select>
                          </div>
                          <textarea
                            rows={3}
                            required
                            value={annulReason}
                            onChange={(e) => setAnnulReason(e.target.value)}
                            placeholder="Fundamentação jurídica da inconstitucionalidade / nulidade..."
                            className="w-full px-3 py-2 rounded-xl border border-[var(--line)] bg-[var(--paper)] text-xs"
                          />
                          <AttachmentPicker
                            compact
                            docUrl={annulDocUrl}
                            pdfName={annulPdfName}
                            pdfDataUrl={annulPdfDataUrl}
                            onChangeDocUrl={setAnnulDocUrl}
                            onChangePdf={(n, d) => {
                              setAnnulPdfName(n);
                              setAnnulPdfDataUrl(d);
                            }}
                            onError={onNotify}
                          />
                          <button
                            type="submit"
                            disabled={busy || !annulTargetId}
                            className="w-full py-2.5 rounded-xl bg-purple-700 hover:bg-purple-600 text-white text-xs font-bold disabled:opacity-50"
                          >
                            Declarar Nulidade e Publicar no Diário
                          </button>
                        </>
                      ) : (
                        <div className="p-4 rounded-xl bg-[var(--paper)] border border-[var(--line)] text-xs text-[var(--ink-soft)] flex items-center gap-2">
                          <Lock className="w-4 h-4 text-purple-300 shrink-0" />
                          <span>Exclusivo para Juízes(as) da Suprema Corte em exercício.</span>
                        </div>
                      )}
                    </form>
                  )}

                  {supremeModal === 'revoke_mandate' && (
                    <form onSubmit={handleRevokeMandate} className="space-y-3">
                      <p className="text-xs text-[var(--ink-soft)]">
                        Apenas Juízes(as) da Suprema Corte podem cassar mandatos eletivos e cargos públicos de autoridades condenadas ou em violação constitucional.
                      </p>
                      {isSupremeJudge ? (
                        <>
                          <select
                            required
                            value={revokeTargetUid}
                            onChange={(e) => setRevokeTargetUid(e.target.value)}
                            className="w-full px-3 py-2 rounded-xl border border-[var(--line)] bg-[var(--paper)] text-xs"
                          >
                            <option value="">Selecionar ocupante de cargo/mandato...</option>
                            {officeHoldersToRevoke.map((c) => (
                              <option key={c.userId} value={c.userId}>
                                {c.politicalName} · {getCitizenOffices(c, world)[0]}
                              </option>
                            ))}
                          </select>
                          <textarea
                            rows={3}
                            required
                            value={revokeReason}
                            onChange={(e) => setRevokeReason(e.target.value)}
                            placeholder="Fundamentação constitucional da cassação..."
                            className="w-full px-3 py-2 rounded-xl border border-[var(--line)] bg-[var(--paper)] text-xs"
                          />
                          <AttachmentPicker
                            compact
                            docUrl={revokeDocUrl}
                            pdfName={revokePdfName}
                            pdfDataUrl={revokePdfDataUrl}
                            onChangeDocUrl={setRevokeDocUrl}
                            onChangePdf={(n, d) => {
                              setRevokePdfName(n);
                              setRevokePdfDataUrl(d);
                            }}
                            onError={onNotify}
                          />
                          <button
                            type="submit"
                            disabled={busy || !revokeTargetUid}
                            className="w-full py-2.5 rounded-xl bg-rose-600 hover:bg-rose-500 text-white text-xs font-bold disabled:opacity-50"
                          >
                            Cassar Mandato e Publicar Acórdão
                          </button>
                        </>
                      ) : (
                        <div className="p-4 rounded-xl bg-[var(--paper)] border border-[var(--line)] text-xs text-[var(--ink-soft)] flex items-center gap-2">
                          <Lock className="w-4 h-4 text-rose-300 shrink-0" />
                          <span>Exclusivo para Juízes(as) da Suprema Corte em exercício.</span>
                        </div>
                      )}
                    </form>
                  )}
                </div>
              </div>
            )}
          </div>
        );
      })()}

      {/* 2. PROMOTORIA DA COROA */}
      {organTab === 'cps' && (() => {
        const openComplaints = cpsComplaints.filter(
          (c) => c.status !== 'indicted' && c.status !== 'rejected'
        );
        const analysisCount = openComplaints.length;
        const indictedCount = cpsComplaints.filter((c) => c.status === 'indicted').length;
        const rejectedCount = cpsComplaints.filter((c) => c.status === 'rejected').length;
        const filteredComplaints =
          cpsFilter === 'analysis'
            ? openComplaints
            : cpsFilter === 'indicted'
            ? cpsComplaints.filter((c) => c.status === 'indicted')
            : cpsFilter === 'rejected'
            ? cpsComplaints.filter((c) => c.status === 'rejected')
            : cpsComplaints;

        const selectedModalComplaint =
          openComplaints.find((c) => c.id === cpsModalComplaintId) || openComplaints[0] || null;

        return (
          <div className="space-y-4">
            <InstitutionBanner
              src={UK_ASSETS.crownProsecution}
              alt="Promotoria da Coroa do Reino Unido"
              subtitle="Ministério Público · Ação Penal & Legalidade"
              title="Promotoria da Coroa"
            />

            {/* A. Barra de Ícones de Ação Rápida (3 botões nivelados no topo) */}
            <div className="grid grid-cols-3 gap-2.5 items-stretch">
              {[
                {
                  id: 'submit' as const,
                  label: 'Apresentar Denúncia',
                  icon: Mail,
                  iconColor: 'text-rose-300',
                  bgTint: 'bg-rose-500/15',
                  borderHover: 'hover:border-rose-400/60',
                  locked: false,
                },
                {
                  id: 'indict' as const,
                  label: 'Oferecer Denúncia à Corte',
                  icon: Scale,
                  iconColor: 'text-purple-300',
                  bgTint: 'bg-purple-500/15',
                  borderHover: 'hover:border-purple-400/60',
                  locked: !isCpsMember,
                },
                {
                  id: 'archive' as const,
                  label: 'Arquivar Investigação',
                  icon: FolderArchive,
                  iconColor: 'text-amber-300',
                  bgTint: 'bg-amber-500/15',
                  borderHover: 'hover:border-amber-400/60',
                  locked: !isCpsMember,
                },
              ].map((action) => {
                const Icon = action.icon;
                const isOpen = cpsModal === action.id;
                return (
                  <button
                    key={action.id}
                    type="button"
                    onClick={() => {
                      if ((action.id === 'indict' || action.id === 'archive') && openComplaints[0]) {
                        setCpsModalComplaintId(openComplaints[0].id);
                      }
                      setCpsModalNote('');
                      setCpsModal(action.id);
                    }}
                    className={`relative h-full min-h-[96px] flex flex-col items-center justify-start gap-2 px-2 py-3 rounded-2xl border text-center transition-all ${
                      isOpen
                        ? 'bg-[#172554] border-[#d4af37] shadow-[0_0_0_1px_rgba(212,175,55,0.45)]'
                        : `bg-[#172554]/90 border-[#1e3560] hover:bg-[#172554]/80 ${action.borderHover}`
                    }`}
                  >
                    {action.locked && (
                      <span className="absolute top-1.5 right-1.5 inline-flex items-center gap-0.5 text-[9px] font-bold text-slate-400">
                        <Lock className="w-2.5 h-2.5" />
                      </span>
                    )}
                    <div className={`w-9 h-9 rounded-xl flex items-center justify-center shrink-0 ${action.bgTint}`}>
                      <Icon className={`w-4 h-4 ${action.iconColor}`} />
                    </div>
                    <span className="text-[10.5px] sm:text-[11px] font-bold leading-tight text-slate-100 flex-1 flex items-center justify-center">
                      {action.label}
                    </span>
                  </button>
                );
              })}
            </div>

            {/* B. 2 Subabas de Navegação */}
            <div className="grid grid-cols-2 gap-1.5 p-1.5 rounded-2xl bg-[#172554]/90 border border-blue-400/20">
              {[
                {
                  id: 'promotores' as const,
                  label: 'Promotores',
                  icon: Users,
                  iconColor: 'text-amber-400',
                },
                {
                  id: 'denuncias' as const,
                  label: `Denúncias (${cpsComplaints.length})`,
                  icon: FileText,
                  iconColor: 'text-rose-400',
                },
              ].map((tab) => {
                const Icon = tab.icon;
                const active = cpsSubTab === tab.id;
                return (
                  <button
                    key={tab.id}
                    type="button"
                    onClick={() => setCpsSubTab(tab.id)}
                    className={`min-w-0 inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded-xl text-xs font-bold whitespace-nowrap transition-all border ${
                      active
                        ? 'bg-[#172554] border-[#d4af37] text-[#f2d388] shadow-xs'
                        : 'bg-transparent border-transparent text-slate-300 hover:text-white hover:bg-white/5'
                    }`}
                  >
                    <Icon className={`w-3.5 h-3.5 shrink-0 ${active ? 'text-[#d4af37]' : tab.iconColor}`} />
                    <span className="truncate">{tab.label}</span>
                  </button>
                );
              })}
            </div>

            {/* SUBABA 1: PROMOTORES (0/3 cadeiras + Indicação & Sabatina) */}
            {cpsSubTab === 'promotores' && (
              <div className="space-y-5">
                {renderOrganHeaderAndSabatina(
                  'cps',
                  world.cps || [],
                  INSTITUTION_CAPACITIES.cps,
                  false,
                  'Recebe denúncias de cidadãos e relatórios da Polícia Metropolitana, decide pela abertura ou arquivamento de investigações e oferece denúncia criminal à Suprema Corte.'
                )}
              </div>
            )}

            {/* SUBABA 2: DENÚNCIAS */}
            {cpsSubTab === 'denuncias' && (
              <div className="bg-[var(--card)] border border-[var(--line)] rounded-2xl p-5 space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-2.5">
                  <h3 className="font-display text-lg font-bold">
                    Denúncias &amp; Relatórios ({cpsComplaints.length})
                  </h3>
                  <div className="flex flex-wrap items-center gap-1.5 text-xs">
                    {[
                      { id: 'all' as const, label: `Todas (${cpsComplaints.length})` },
                      { id: 'analysis' as const, label: `Em Análise (${analysisCount})` },
                      { id: 'indicted' as const, label: `Denunciado à Corte (${indictedCount})` },
                      { id: 'rejected' as const, label: `Arquivado (${rejectedCount})` },
                    ].map((f) => (
                      <button
                        key={f.id}
                        type="button"
                        onClick={() => setCpsFilter(f.id)}
                        className={`px-2.5 py-1 rounded-lg font-bold border transition-colors ${
                          cpsFilter === f.id
                            ? 'bg-[#d4af37] text-[#071124] border-[#e8c966]'
                            : 'bg-[var(--paper)] text-slate-300 border-[var(--line)] hover:text-white'
                        }`}
                      >
                        {f.label}
                      </button>
                    ))}
                  </div>
                </div>

                {filteredComplaints.length === 0 ? (
                  <p className="text-xs text-[var(--ink-soft)] py-3">
                    {cpsComplaints.length === 0
                      ? 'Nenhuma notícia-crime ou relatório policial protocolado ainda.'
                      : 'Nenhuma denúncia encontrada neste filtro.'}
                  </p>
                ) : (
                  <div className="space-y-3">
                    {filteredComplaints.map((comp) => {
                      const statusMeta =
                        comp.status === 'indicted'
                          ? { label: 'Denunciado à Corte', cls: 'bg-purple-700 text-white' }
                          : comp.status === 'rejected'
                          ? { label: 'Arquivado', cls: 'bg-rose-700 text-white' }
                          : { label: 'Em Análise', cls: 'bg-sky-600 text-white' };

                      const subStatusHint =
                        comp.status === 'accepted'
                          ? 'Investigação aceita'
                          : comp.status === 'sent_to_police'
                          ? 'Diligência em curso na Polícia Metropolitana'
                          : null;

                      const isPoliceReport =
                        Boolean(comp.inquiryId) ||
                        comp.authorName.toLowerCase().includes('polícia metropolitana');

                      return (
                        <div key={comp.id} className="p-4 rounded-xl bg-[var(--paper)] border border-[var(--line)] space-y-2 text-xs">
                          <div className="flex flex-wrap items-center justify-between gap-2">
                            <div className="flex flex-wrap items-center gap-2">
                              <span className="font-bold text-rose-300 font-mono-num">
                                {comp.number} · Alvo: {comp.targetName}
                              </span>
                              <span className="px-2 py-0.5 rounded bg-white/10 text-slate-200 text-[10px] font-semibold">
                                {isPoliceReport ? 'Relatório Policial' : 'Notícia-Crime'}
                              </span>
                            </div>
                            <span className={`px-2 py-0.5 rounded text-[10px] font-bold uppercase ${statusMeta.cls}`}>
                              {statusMeta.label}
                            </span>
                          </div>
                          <div className="font-bold text-sm text-white">{comp.title}</div>
                          <p className="text-[var(--ink-soft)]">{comp.summary}</p>
                          <div className="text-[11px] text-[var(--ink-soft)]">
                            Origem / Representante: <strong>{comp.authorName}</strong>
                            {subStatusHint ? ` · ${subStatusHint}` : ''}
                            {comp.decidedByName
                              ? ` · Despacho (${comp.decidedByName}): ${comp.decisionNote || 'Registrado'}`
                              : ''}
                          </div>
                          <AttachmentBadges docUrl={comp.docUrl} pdfName={comp.pdfName} pdfDataUrl={comp.pdfDataUrl} />

                          {isCpsMember && comp.status !== 'indicted' && comp.status !== 'rejected' && (
                            <div className="pt-2 border-t border-[var(--line)] space-y-2">
                              <input
                                type="text"
                                value={cpsDecisionNotes[comp.id] || ''}
                                onChange={(e) =>
                                  setCpsDecisionNotes((p) => ({ ...p, [comp.id]: e.target.value }))
                                }
                                placeholder="Despacho ou justificativa da Promotoria..."
                                className="w-full px-3 py-1.5 rounded-lg border border-[var(--line)] bg-[var(--card)] text-xs"
                              />
                              <div className="flex flex-wrap gap-1.5">
                                {comp.status === 'pending' && (
                                  <button
                                    type="button"
                                    disabled={busy}
                                    onClick={() => handleDecideCps(comp.id, 'accept')}
                                    className="px-2.5 py-1.5 rounded-lg bg-emerald-600 text-white font-bold"
                                  >
                                    Aceitar Investigação
                                  </button>
                                )}
                                <button
                                  type="button"
                                  disabled={busy}
                                  onClick={() => handleDecideCps(comp.id, 'send_to_police')}
                                  className="px-2.5 py-1.5 rounded-lg bg-blue-600 text-white font-bold"
                                >
                                  Requisitar Inquérito Policial
                                </button>
                                <button
                                  type="button"
                                  disabled={busy}
                                  onClick={() => handleDecideCps(comp.id, 'indict')}
                                  className="px-2.5 py-1.5 rounded-lg bg-purple-700 text-white font-bold"
                                >
                                  Oferecer Denúncia à Corte
                                </button>
                                <button
                                  type="button"
                                  disabled={busy}
                                  onClick={() => handleDecideCps(comp.id, 'reject')}
                                  className="px-2.5 py-1.5 rounded-lg bg-rose-600 text-white font-bold"
                                >
                                  Arquivar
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

            {/* MODAIS DAS 3 AÇÕES RÁPIDAS DA PROMOTORIA */}
            {cpsModal && (
              <div
                className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-[#0F1A3B]/70 backdrop-blur-xs"
                onClick={() => setCpsModal(null)}
              >
                <div
                  className="w-full max-w-lg max-h-[90vh] overflow-y-auto rounded-2xl bg-[#172554] border border-[#d4af37]/45 shadow-2xl p-5 space-y-4"
                  onClick={(e) => e.stopPropagation()}
                >
                  <div className="flex items-start justify-between gap-3 border-b border-[var(--line)] pb-3">
                    <div className="flex items-center gap-2">
                      {cpsModal === 'submit' && <Mail className="w-5 h-5 text-rose-300 shrink-0" />}
                      {cpsModal === 'indict' && <Scale className="w-5 h-5 text-purple-300 shrink-0" />}
                      {cpsModal === 'archive' && <FolderArchive className="w-5 h-5 text-amber-300 shrink-0" />}
                      <h3 className="font-display text-lg font-bold text-white">
                        {cpsModal === 'submit'
                          ? 'Apresentar Denúncia'
                          : cpsModal === 'indict'
                          ? 'Oferecer Denúncia à Corte'
                          : 'Arquivar Investigação'}
                      </h3>
                    </div>
                    <button
                      type="button"
                      onClick={() => setCpsModal(null)}
                      aria-label="Fechar"
                      className="p-1.5 rounded-lg text-slate-400 hover:text-white hover:bg-white/10 transition-colors"
                    >
                      <X className="w-4 h-4" />
                    </button>
                  </div>

                  {cpsModal === 'submit' && (
                    <form onSubmit={handleSubmitCpsComplaint} className="space-y-3">
                      <p className="text-xs text-[var(--ink-soft)]">
                        Qualquer cidadão habilitado pode protocolar notícia-crime ou representação com provas e documentos anexos para análise da Promotoria da Coroa.
                      </p>
                      {isRoyalAdmin ? (
                        <div className="p-4 rounded-xl bg-[var(--paper)] border border-[var(--line)] text-xs text-[var(--ink-soft)]">
                          A Família Real não protocola denúncias junto à Promotoria.
                        </div>
                      ) : (
                        <>
                          <select
                            value={cpsTargetUid}
                            onChange={(e) => {
                              const uid = e.target.value;
                              setCpsTargetUid(uid);
                              const targetCit = citizens.find((c) => c.userId === uid);
                              if (targetCit) setCpsTargetName(targetCit.politicalName);
                            }}
                            className="w-full px-3 py-2 rounded-xl border border-[var(--line)] bg-[var(--paper)] text-xs"
                          >
                            <option value="">Selecionar jogador denunciado (opcional)...</option>
                            {nonRoyaltyCitizens.map((c) => (
                              <option key={c.userId} value={c.userId}>
                                {c.politicalName} ({getNation(c.nation).name})
                              </option>
                            ))}
                          </select>
                          <input
                            type="text"
                            required
                            value={cpsTargetName}
                            onChange={(e) => setCpsTargetName(e.target.value)}
                            placeholder="Nome do denunciado / autoridade"
                            className="w-full px-3 py-2 rounded-xl border border-[var(--line)] bg-[var(--paper)] text-xs"
                          />
                          <input
                            type="text"
                            required
                            value={cpsTitle}
                            onChange={(e) => setCpsTitle(e.target.value)}
                            placeholder="Assunto da denúncia (ex: Desvio em Licitação)"
                            className="w-full px-3 py-2 rounded-xl border border-[var(--line)] bg-[var(--paper)] text-xs"
                          />
                          <textarea
                            rows={3}
                            required
                            value={cpsSummary}
                            onChange={(e) => setCpsSummary(e.target.value)}
                            placeholder="Relato detalhado dos fatos e indícios..."
                            className="w-full px-3 py-2 rounded-xl border border-[var(--line)] bg-[var(--paper)] text-xs"
                          />
                          <AttachmentPicker
                            compact
                            docUrl={cpsDocUrl}
                            pdfName={cpsPdfName}
                            pdfDataUrl={cpsPdfDataUrl}
                            onChangeDocUrl={setCpsDocUrl}
                            onChangePdf={(n, d) => {
                              setCpsPdfName(n);
                              setCpsPdfDataUrl(d);
                            }}
                            onError={onNotify}
                          />
                          <button
                            type="submit"
                            disabled={busy}
                            className="w-full py-2.5 rounded-xl bg-rose-700 hover:bg-rose-600 text-white text-xs font-bold disabled:opacity-50"
                          >
                            Protocolar Denúncia
                          </button>
                        </>
                      )}
                    </form>
                  )}

                  {(cpsModal === 'indict' || cpsModal === 'archive') && (
                    <div className="space-y-3">
                      <p className="text-xs text-[var(--ink-soft)]">
                        {cpsModal === 'indict'
                          ? 'Transforma uma denúncia ou investigação procedente em ação criminal encaminhada à Suprema Corte do Reino Unido.'
                          : 'Recusa ou arquiva denúncias sem provas suficientes mediante justificativa oficial registrada.'}
                      </p>
                      {!isCpsMember ? (
                        <div className="p-4 rounded-xl bg-[var(--paper)] border border-[var(--line)] text-xs text-[var(--ink-soft)] flex items-center gap-2">
                          <Lock className="w-4 h-4 text-amber-300 shrink-0" />
                          <span>Exclusivo para membros da Promotoria da Coroa em exercício.</span>
                        </div>
                      ) : openComplaints.length === 0 ? (
                        <div className="p-4 rounded-xl bg-[var(--paper)] border border-[var(--line)] text-xs text-[var(--ink-soft)]">
                          Não há denúncias ou investigações em análise no momento.
                        </div>
                      ) : (
                        <form
                          onSubmit={(e) => {
                            e.preventDefault();
                            if (!selectedModalComplaint) return;
                            handleDecideCps(
                              selectedModalComplaint.id,
                              cpsModal === 'indict' ? 'indict' : 'reject',
                              cpsModalNote
                            );
                          }}
                          className="space-y-3"
                        >
                          <select
                            required
                            value={selectedModalComplaint?.id || ''}
                            onChange={(e) => setCpsModalComplaintId(e.target.value)}
                            className="w-full px-3 py-2 rounded-xl border border-[var(--line)] bg-[var(--paper)] text-xs"
                          >
                            {openComplaints.map((c) => (
                              <option key={c.id} value={c.id}>
                                {c.number} · {c.title} ({c.targetName})
                              </option>
                            ))}
                          </select>
                          {selectedModalComplaint && (
                            <div className="p-3 rounded-xl bg-[var(--paper)] border border-[var(--line)] text-[11px] text-[var(--ink-soft)] space-y-1">
                              <div className="font-bold text-white">{selectedModalComplaint.title}</div>
                              <div>Alvo: {selectedModalComplaint.targetName} · Autor: {selectedModalComplaint.authorName}</div>
                              <p>{selectedModalComplaint.summary}</p>
                            </div>
                          )}
                          <textarea
                            rows={3}
                            required={cpsModal === 'archive'}
                            value={cpsModalNote}
                            onChange={(e) => setCpsModalNote(e.target.value)}
                            placeholder={
                              cpsModal === 'indict'
                                ? 'Parecer ministerial e tipificação jurídica (opcional)...'
                                : 'Justificativa oficial do arquivamento (obrigatória)...'
                            }
                            className="w-full px-3 py-2 rounded-xl border border-[var(--line)] bg-[var(--paper)] text-xs"
                          />
                          <button
                            type="submit"
                            disabled={busy || !selectedModalComplaint}
                            className={`w-full py-2.5 rounded-xl text-white text-xs font-bold disabled:opacity-50 ${
                              cpsModal === 'indict'
                                ? 'bg-purple-700 hover:bg-purple-600'
                                : 'bg-rose-600 hover:bg-rose-500'
                            }`}
                          >
                            {cpsModal === 'indict'
                              ? 'Oferecer Denúncia à Suprema Corte'
                              : 'Confirmar Arquivamento'}
                          </button>
                        </form>
                      )}
                    </div>
                  )}
                </div>
              </div>
            )}
          </div>
        );
      })()}

      {/* 3. POLÍCIA METROPOLITANA */}
      {organTab === 'scotland_yard' && (
        policeSubTab === 'prison' ? (
          <div className="space-y-3">
            <button
              type="button"
              onClick={() => setPoliceSubTab('officers')}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-[#121F46] hover:bg-[#172554] border border-[#d4af37]/30 text-xs font-semibold text-slate-200 transition-colors"
            >
              <ArrowLeft className="w-3.5 h-3.5 text-[#d4af37]" />
              <span>Voltar</span>
            </button>

            <HmPrisonPanel
              me={me}
              citizens={citizens}
              canManagePrison={isRoyalAdmin || isPoliceMember || isSupremeJudge}
              sessionToken={sessionToken}
              onSnapshot={onSnapshot}
              onNotify={onNotify}
            />
          </div>
        ) : (
        <div className="space-y-4">
          <InstitutionBanner
            src={UK_ASSETS.metropolitanPolice}
            alt="Polícia Metropolitana de Londres"
            subtitle="Segurança Pública · New Scotland Yard, Londres"
            title="Polícia Metropolitana"
          />

          {/* Grade compacta de 3 ícones modulares de acesso direto */}
          <div className="grid grid-cols-3 gap-2.5 items-stretch">
            {[
              {
                id: 'officers' as const,
                label: 'Oficiais',
                icon: Users,
                iconColor: 'text-sky-300',
                bgTint: 'bg-sky-500/15',
                borderActive: 'border-sky-400/70 shadow-[0_0_0_1px_rgba(56,189,248,0.35)]',
                borderHover: 'hover:border-sky-400/55',
              },
              {
                id: 'inquiries' as const,
                label: 'Inquéritos',
                icon: Search,
                iconColor: 'text-[#F5D77A]',
                bgTint: 'bg-[#d4af37]/15',
                borderActive: 'border-[#d4af37] shadow-[0_0_0_1px_rgba(212,175,55,0.45)]',
                borderHover: 'hover:border-[#d4af37]/60',
              },
              {
                id: 'prison' as const,
                label: 'Penitenciária',
                icon: Lock,
                iconColor: 'text-rose-300',
                bgTint: 'bg-rose-500/15',
                borderActive: 'border-rose-400/70 shadow-[0_0_0_1px_rgba(251,113,133,0.35)]',
                borderHover: 'hover:border-rose-400/55',
              },
            ].map((item) => {
              const Icon = item.icon;
              const isActive = policeSubTab === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => setPoliceSubTab(item.id)}
                  className={`h-full min-h-[88px] flex flex-col items-center justify-center gap-2 px-2 py-3 rounded-2xl border text-center transition-all ${
                    isActive
                      ? `bg-[#172554] ${item.borderActive}`
                      : `bg-[#172554]/90 border-[#1e3560] hover:bg-[#172554]/80 ${item.borderHover}`
                  }`}
                >
                  <div className={`w-10 h-10 rounded-xl flex items-center justify-center shrink-0 ${item.bgTint}`}>
                    <Icon className={`w-4 h-4 ${item.iconColor}`} />
                  </div>
                  <span className="text-[11px] sm:text-xs font-bold leading-tight text-slate-100">
                    {item.label}
                  </span>
                </button>
              );
            })}
          </div>

          {policeSubTab === 'officers' && (
            renderOrganHeaderAndSabatina(
              'scotlandYard',
              world.scotlandYard || [],
              INSTITUTION_CAPACITIES.scotlandYard,
              false,
              'Instaura inquéritos policiais, realiza diligências investigativas contra jogadores suspeitos de ilícitos e remete o relatório conclusivo à Promotoria da Coroa.'
            )
          )}

          {policeSubTab === 'inquiries' && (
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
            <form
              onSubmit={handleOpenInquiry}
              className="lg:col-span-5 bg-[var(--card)] border border-[var(--line)] rounded-2xl p-5 space-y-3 h-fit"
            >
              <h3 className="font-display text-lg font-bold">Abrir Inquérito Policial</h3>
              {isPoliceMember ? (
                <>
                  <select
                    value={inqTargetUid}
                    onChange={(e) => {
                      const uid = e.target.value;
                      setInqTargetUid(uid);
                      const cit = citizens.find((c) => c.userId === uid);
                      if (cit) setInqTargetName(cit.politicalName);
                    }}
                    className="w-full px-3 py-2 rounded-xl border border-[var(--line)] bg-[var(--paper)] text-xs"
                  >
                    <option value="">Selecionar jogador investigado (opcional)...</option>
                    {nonRoyaltyCitizens.map((c) => (
                      <option key={c.userId} value={c.userId}>
                        {c.politicalName} ({getNation(c.nation).name})
                      </option>
                    ))}
                  </select>
                  <input
                    type="text"
                    required
                    value={inqTargetName}
                    onChange={(e) => setInqTargetName(e.target.value)}
                    placeholder="Nome do(a) investigado(a)"
                    className="w-full px-3 py-2 rounded-xl border border-[var(--line)] bg-[var(--paper)] text-xs"
                  />
                  <input
                    type="text"
                    required
                    value={inqTitle}
                    onChange={(e) => setInqTitle(e.target.value)}
                    placeholder="Título do inquérito policial"
                    className="w-full px-3 py-2 rounded-xl border border-[var(--line)] bg-[var(--paper)] text-xs"
                  />
                  <textarea
                    rows={3}
                    required
                    value={inqSummary}
                    onChange={(e) => setInqSummary(e.target.value)}
                    placeholder="Objeto da investigação, fatos apurados e diligências iniciais..."
                    className="w-full px-3 py-2 rounded-xl border border-[var(--line)] bg-[var(--paper)] text-xs"
                  />
                  <AttachmentPicker
                    compact
                    docUrl={inqDocUrl}
                    pdfName={inqPdfName}
                    pdfDataUrl={inqPdfDataUrl}
                    onChangeDocUrl={setInqDocUrl}
                    onChangePdf={(n, d) => {
                      setInqPdfName(n);
                      setInqPdfDataUrl(d);
                    }}
                    onError={onNotify}
                  />
                  <button
                    type="submit"
                    disabled={busy}
                    className="w-full py-2.5 rounded-xl bg-blue-700 hover:bg-blue-600 text-white text-xs font-bold"
                  >
                    Instaurar Inquérito Policial
                  </button>
                </>
              ) : (
                <div className="p-3 rounded-xl bg-[var(--paper)] border border-[var(--line)] text-xs text-[var(--ink-soft)]">
                  Apenas comissários(as) e investigadores(as) da Polícia Metropolitana podem instaurar inquéritos e juntar diligências.
                </div>
              )}
            </form>

            <div className="lg:col-span-7 bg-[var(--card)] border border-[var(--line)] rounded-2xl p-5 space-y-3">
              <h3 className="font-display text-lg font-bold">
                Inquéritos Policiais ({policeInquiries.length})
              </h3>
              {policeInquiries.length === 0 ? (
                <p className="text-xs text-[var(--ink-soft)]">Nenhum inquérito instaurado até o momento.</p>
              ) : (
                <div className="space-y-3">
                  {policeInquiries.map((inq) => {
                    const att = inqNoteAttach[inq.id] || { docUrl: '', pdfName: '', pdfDataUrl: '' };
                    return (
                      <div key={inq.id} className="p-4 rounded-xl bg-[var(--paper)] border border-[var(--line)] space-y-2 text-xs">
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <span className="font-bold text-sky-300 font-mono-num">
                            {inq.number} · Alvo: {inq.targetName}
                          </span>
                          <span
                            className={`px-2 py-0.5 rounded text-[10px] font-bold uppercase ${
                              inq.status === 'concluded_cps'
                                ? 'bg-purple-700 text-white'
                                : inq.status === 'archived'
                                ? 'bg-slate-600 text-white'
                                : 'bg-blue-600 text-white'
                            }`}
                          >
                            {inq.status === 'concluded_cps'
                              ? 'Remetido à Promotoria'
                              : inq.status === 'archived'
                              ? 'Arquivado'
                              : 'Em Investigação'}
                          </span>
                        </div>
                        <div className="font-bold text-sm">{inq.title}</div>
                        <p className="text-[var(--ink-soft)]">{inq.summary}</p>
                        <div className="text-[11px] text-[var(--ink-soft)]">
                          Responsável: <strong>{inq.officerName}</strong>
                        </div>
                        <AttachmentBadges docUrl={inq.docUrl} pdfName={inq.pdfName} pdfDataUrl={inq.pdfDataUrl} />

                        {(inq.findings || []).length > 0 && (
                          <div className="p-2.5 rounded-lg bg-[var(--card)] border border-[var(--line)] space-y-1.5">
                            <div className="text-[11px] font-bold text-sky-300">
                              Diligências & Provas Colhidas ({inq.findings.length})
                            </div>
                            {inq.findings.map((f) => (
                              <div key={f.id} className="text-[11px] border-t border-[var(--line)] pt-1.5">
                                <span className="font-bold">{f.authorName}:</span> {f.text}
                                <AttachmentBadges docUrl={f.docUrl} pdfName={f.pdfName} pdfDataUrl={f.pdfDataUrl} />
                              </div>
                            ))}
                          </div>
                        )}

                        {isPoliceMember && inq.status === 'open' && (
                          <div className="pt-2 border-t border-[var(--line)] space-y-2">
                            <textarea
                              rows={2}
                              value={inqNoteDrafts[inq.id] || ''}
                              onChange={(e) =>
                                setInqNoteDrafts((p) => ({ ...p, [inq.id]: e.target.value }))
                              }
                              placeholder="Registrar diligência, depoimento ou conclusão do inquérito..."
                              className="w-full px-3 py-1.5 rounded-lg border border-[var(--line)] bg-[var(--card)] text-xs"
                            />
                            <AttachmentPicker
                              compact
                              docUrl={att.docUrl}
                              pdfName={att.pdfName}
                              pdfDataUrl={att.pdfDataUrl}
                              onChangeDocUrl={(val) =>
                                setInqNoteAttach((p) => ({ ...p, [inq.id]: { ...att, docUrl: val } }))
                              }
                              onChangePdf={(pdfName, pdfDataUrl) =>
                                setInqNoteAttach((p) => ({ ...p, [inq.id]: { ...att, pdfName, pdfDataUrl } }))
                              }
                              onError={onNotify}
                            />
                            <div className="flex flex-wrap gap-1.5">
                              <button
                                type="button"
                                disabled={busy}
                                onClick={() => handleAddInquiryNote(inq.id, 'note')}
                                className="px-3 py-1.5 rounded-lg bg-blue-600 text-white font-bold"
                              >
                                Juntar Diligência
                              </button>
                              <button
                                type="button"
                                disabled={busy}
                                onClick={() => handleAddInquiryNote(inq.id, 'conclude_cps')}
                                className="px-3 py-1.5 rounded-lg bg-purple-700 text-white font-bold"
                              >
                                Concluir & Remeter à Promotoria
                              </button>
                              <button
                                type="button"
                                disabled={busy}
                                onClick={() => handleAddInquiryNote(inq.id, 'archive')}
                                className="px-3 py-1.5 rounded-lg bg-slate-600 text-white font-bold"
                              >
                                Arquivar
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
          </div>
          )}
        </div>
        )
      )}

      {/* 4. COMISSÃO ELEITORAL */}
      {organTab === 'electoral_commission' && (() => {
        const pendingEcCount = electoralComplaints.filter((c) => c.status === 'pending').length;
        const judgedEcCount = electoralComplaints.filter((c) => c.status !== 'pending').length;
        const filteredEcComplaints =
          ecComplaintFilter === 'pending'
            ? electoralComplaints.filter((c) => c.status === 'pending')
            : ecComplaintFilter === 'judged'
            ? electoralComplaints.filter((c) => c.status !== 'pending')
            : electoralComplaints;
        const totalOpenCandidates = elections
          .filter((el) => el.status !== 'finished')
          .reduce((acc, el) => acc + (el.candidates || []).length, 0);

        return (
          <div className="space-y-5">
            <InstitutionBanner
              src={UK_ASSETS.electoralCommission}
              alt="Comissão Eleitoral do Reino Unido"
              subtitle="Autoridade Eleitoral Independente · Justiça & Fiscalização"
              title="Comissão Eleitoral do Reino Unido"
            />

            {/* A. Barra de Ícones de Ação Rápida (4 botões nivelados no topo) */}
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5 items-stretch">
              {[
                {
                  id: 'report_crime' as const,
                  label: 'Denunciar Crime Eleitoral',
                  icon: AlertTriangle,
                  iconColor: 'text-rose-300',
                  bgTint: 'bg-rose-500/15',
                  borderHover: 'hover:border-rose-400/60',
                  locked: false,
                },
                {
                  id: 'create_election' as const,
                  label: 'Convocar Eleição & Calendário',
                  icon: CalendarClock,
                  iconColor: 'text-amber-300',
                  bgTint: 'bg-amber-500/15',
                  borderHover: 'hover:border-amber-400/60',
                  locked: !canManageElections,
                },
                {
                  id: 'judge_candidates' as const,
                  label: 'Julgar Candidaturas',
                  icon: Scale,
                  iconColor: 'text-sky-300',
                  bgTint: 'bg-sky-500/15',
                  borderHover: 'hover:border-sky-400/60',
                  locked: !canManageElections,
                },
                {
                  id: 'post_bulletin' as const,
                  label: 'Publicar Boletim Oficial',
                  icon: ScrollText,
                  iconColor: 'text-emerald-300',
                  bgTint: 'bg-emerald-500/15',
                  borderHover: 'hover:border-emerald-400/60',
                  locked: !canManageElections,
                },
              ].map((action) => {
                const Icon = action.icon;
                const isOpen = ecModal === action.id;
                return (
                  <button
                    key={action.id}
                    type="button"
                    onClick={() =>
                      action.id === 'create_election' ? openCreateElectionModal() : setEcModal(action.id)
                    }
                    className={`relative h-full min-h-[96px] flex flex-col items-center justify-start gap-2 px-2 py-3 rounded-2xl border text-center transition-all ${
                      isOpen
                        ? 'bg-[#172554] border-[#d4af37] shadow-[0_0_0_1px_rgba(212,175,55,0.45)]'
                        : `bg-[#172554]/90 border-[#1e3560] hover:bg-[#172554]/80 ${action.borderHover}`
                    }`}
                  >
                    {action.locked && (
                      <span className="absolute top-1.5 right-1.5 inline-flex items-center gap-0.5 text-[9px] font-bold text-slate-400">
                        <Lock className="w-2.5 h-2.5" />
                      </span>
                    )}
                    <div className={`w-9 h-9 rounded-xl flex items-center justify-center shrink-0 ${action.bgTint}`}>
                      <Icon className={`w-4 h-4 ${action.iconColor}`} />
                    </div>
                    <span className="text-[10.5px] sm:text-[11px] font-bold leading-tight text-slate-100 flex-1 flex items-center justify-center">
                      {action.label}
                    </span>
                  </button>
                );
              })}
            </div>

            {/* B. 3 Subabas Curtas de Navegação */}
            <div className="grid grid-cols-3 gap-1.5 p-1.5 rounded-2xl bg-[#172554]/90 border border-blue-400/20">
              {[
                {
                  id: 'comissarios' as const,
                  label: `Comissários (${commissionMembers.length}/${INSTITUTION_CAPACITIES.electoralCommission})`,
                  icon: Users,
                  iconColor: 'text-amber-400',
                },
                {
                  id: 'plenario' as const,
                  label: 'Plenário',
                  icon: Gavel,
                  iconColor: 'text-sky-400',
                },
                {
                  id: 'processos' as const,
                  label: `Processos & Pleitos (${electoralComplaints.length + elections.length})`,
                  icon: Vote,
                  iconColor: 'text-emerald-400',
                },
              ].map((tab) => {
                const Icon = tab.icon;
                const active = ecSubTab === tab.id;
                return (
                  <button
                    key={tab.id}
                    type="button"
                    onClick={() => setEcSubTab(tab.id)}
                    className={`min-w-0 inline-flex items-center justify-center gap-1.5 px-2 py-2 rounded-xl text-[11px] sm:text-xs font-bold whitespace-nowrap transition-all border ${
                      active
                        ? 'bg-[#172554] border-[#d4af37] text-[#f2d388] shadow-xs'
                        : 'bg-transparent border-transparent text-slate-300 hover:text-white hover:bg-white/5'
                    }`}
                  >
                    <Icon className={`w-3.5 h-3.5 shrink-0 ${active ? 'text-[#d4af37]' : tab.iconColor}`} />
                    <span className="truncate">{tab.label}</span>
                  </button>
                );
              })}
            </div>

            {/* SUBABA 1: COMISSÁRIOS */}
            {ecSubTab === 'comissarios' && (
              <div className="space-y-5">
                {renderOrganHeaderAndSabatina(
                  'electoralCommission',
                  commissionMembers,
                  INSTITUTION_CAPACITIES.electoralCommission,
                  true,
                  'Convoca eleições parlamentares, organiza o calendário oficial, julga candidaturas, apura denúncias de crimes eleitorais e publica o Boletim Oficial.'
                )}
              </div>
            )}

            {/* SUBABA 2: PLENÁRIO */}
            {ecSubTab === 'plenario' && (
              <LiveSessionPanel
                institutionId="electoral_commission"
                institutionName="Comissão Eleitoral do Reino Unido"
                me={me}
                world={world}
                citizens={citizens}
                courtCases={visibleCourtCases}
                elections={elections}
                isRoyalAdmin={isRoyalAdmin}
                isPresident={world.electoralCommissionPresidentId === me.userId}
                isVicePresident={world.electoralCommissionVicePresidentId === me.userId}
                userRoleTitle={
                  world.electoralCommissionPresidentId === me.userId
                    ? 'Presidente da Comissão Eleitoral'
                    : world.electoralCommissionVicePresidentId === me.userId
                    ? 'Vice-Presidente da Comissão Eleitoral'
                    : isElectoralCommissioner
                    ? 'Comissário(a) Eleitoral'
                    : meHasActiveBar
                    ? 'Advogado(a) / Representante'
                    : 'Cidadão Observador'
                }
                queueButtonLabel="Solicitar Sustentação Oral"
                onSnapshot={onSnapshot}
                onNotify={onNotify}
              />
            )}

            {/* SUBABA 3: PROCESSOS & PLEITOS */}
            {ecSubTab === 'processos' && (
              <div className="space-y-5">
                {/* 1. Denúncias de Crimes Eleitorais */}
                <div className="bg-[var(--card)] border border-[var(--line)] rounded-2xl p-5 space-y-4">
                  <div className="flex flex-wrap items-center justify-between gap-2.5">
                    <div className="flex items-center gap-2">
                      <AlertTriangle className="w-5 h-5 text-rose-300 shrink-0" />
                      <h3 className="font-display text-lg font-bold">
                        Denúncias de Crimes Eleitorais ({electoralComplaints.length})
                      </h3>
                    </div>
                    <div className="flex flex-wrap items-center gap-1.5 text-xs">
                      {[
                        { id: 'all' as const, label: `Todas (${electoralComplaints.length})` },
                        { id: 'pending' as const, label: `Pendentes (${pendingEcCount})` },
                        { id: 'judged' as const, label: `Julgadas (${judgedEcCount})` },
                      ].map((f) => (
                        <button
                          key={f.id}
                          type="button"
                          onClick={() => setEcComplaintFilter(f.id)}
                          className={`px-2.5 py-1 rounded-lg font-bold border transition-colors ${
                            ecComplaintFilter === f.id
                              ? 'bg-[#d4af37] text-[#071124] border-[#e8c966]'
                              : 'bg-[var(--paper)] text-slate-300 border-[var(--line)] hover:text-white'
                          }`}
                        >
                          {f.label}
                        </button>
                      ))}
                    </div>
                  </div>

                  {filteredEcComplaints.length === 0 ? (
                    <p className="text-xs text-[var(--ink-soft)] py-2">
                      {electoralComplaints.length === 0
                        ? 'Nenhuma denúncia de crime eleitoral protocolada.'
                        : ecComplaintFilter === 'pending'
                        ? 'Nenhuma denúncia eleitoral aguardando julgamento.'
                        : 'Nenhuma denúncia eleitoral julgada ainda.'}
                    </p>
                  ) : (
                    <div className="space-y-3">
                      {filteredEcComplaints.map((comp) => {
                        const statusMeta =
                          comp.status === 'pending'
                            ? { label: 'Em Análise', cls: 'bg-sky-500/20 text-sky-200 border border-sky-400/40' }
                            : comp.status === 'archived'
                            ? { label: 'Arquivada (Improcedente)', cls: 'bg-slate-600 text-white' }
                            : comp.status === 'warning'
                            ? { label: 'Advertência Oficial', cls: 'bg-amber-500/25 text-amber-200 border border-amber-400/40' }
                            : comp.status === 'revoked'
                            ? { label: 'Cassação Aplicada', cls: 'bg-rose-600 text-white' }
                            : { label: `Inelegibilidade (${comp.ineligibleDays || 7}d)`, cls: 'bg-rose-700 text-white' };

                        return (
                          <div
                            key={comp.id}
                            className="p-4 rounded-xl bg-[var(--paper)] border border-[var(--line)] space-y-2.5 text-xs"
                          >
                            <div className="flex flex-wrap items-center justify-between gap-2">
                              <div className="flex flex-wrap items-center gap-2">
                                <span className="font-bold text-[#f5d77a] font-mono-num">{comp.number}</span>
                                <span className="px-2 py-0.5 rounded bg-rose-500/20 border border-rose-400/35 text-rose-200 text-[10px] font-bold">
                                  {comp.violationLabel}
                                </span>
                                {comp.forwardedToCps && (
                                  <span className="px-2 py-0.5 rounded bg-purple-500/20 border border-purple-400/35 text-purple-200 text-[10px] font-bold">
                                    Cópia na Promotoria
                                  </span>
                                )}
                              </div>
                              <span className={`px-2 py-0.5 rounded text-[10px] font-bold ${statusMeta.cls}`}>
                                {statusMeta.label}
                              </span>
                            </div>

                            <div className="space-y-1">
                              <div className="font-semibold text-white">
                                Representado(a): {comp.targetName}
                                {comp.electionTitle ? (
                                  <span className="text-[11px] font-normal text-slate-400">
                                    {' '}· Pleito: {sanitizeElectionTitlePt(comp.electionTitle)}
                                  </span>
                                ) : null}
                              </div>
                              <p className="text-[var(--ink-soft)] leading-relaxed">{comp.summary}</p>
                              <div className="text-[10px] text-slate-400">
                                Protocolado por {comp.authorName}
                                {comp.authorParty && comp.authorParty !== 'IND' ? ` (${comp.authorParty})` : ''}
                              </div>
                            </div>

                            <AttachmentBadges
                              docUrl={comp.docUrl}
                              pdfName={comp.pdfName}
                              pdfDataUrl={comp.pdfDataUrl}
                            />

                            {comp.decisionNote && (
                              <div className="p-2.5 rounded-lg bg-[#172554] border border-[#d4af37]/30 text-[11px] text-amber-100">
                                <strong className="text-[#f5d77a]">
                                  Acórdão Eleitoral ({comp.decidedByName || 'Comissão Eleitoral'}):
                                </strong>{' '}
                                {comp.decisionNote}
                              </div>
                            )}

                            {canManageElections && comp.status === 'pending' && (
                              <div className="p-3 rounded-xl bg-[var(--card)] border border-[var(--line)] space-y-2.5 pt-2">
                                <input
                                  type="text"
                                  value={ecDecisionNotes[comp.id] || ''}
                                  onChange={(e) =>
                                    setEcDecisionNotes((p) => ({ ...p, [comp.id]: e.target.value }))
                                  }
                                  placeholder="Fundamentação obrigatória da decisão eleitoral..."
                                  className="w-full px-3 py-2 rounded-lg border border-[var(--line)] bg-[var(--paper)] text-xs"
                                />
                                <div className="flex flex-wrap items-center justify-between gap-2">
                                  <label className="inline-flex items-center gap-2 text-[11px] text-slate-200 cursor-pointer">
                                    <input
                                      type="checkbox"
                                      checked={Boolean(ecSendToCps[comp.id])}
                                      onChange={(e) =>
                                        setEcSendToCps((p) => ({ ...p, [comp.id]: e.target.checked }))
                                      }
                                    />
                                    <span>Encaminhar cópia à Promotoria da Coroa (crime eleitoral)</span>
                                  </label>
                                  <label className="inline-flex items-center gap-1.5 text-[11px] text-slate-300">
                                    <span>Inelegibilidade (dias):</span>
                                    <input
                                      type="number"
                                      min={1}
                                      max={90}
                                      value={ecIneligibleDays[comp.id] ?? 7}
                                      onChange={(e) =>
                                        setEcIneligibleDays((p) => ({
                                          ...p,
                                          [comp.id]: Math.max(1, Math.min(90, Number(e.target.value) || 7)),
                                        }))
                                      }
                                      className="w-16 px-2 py-1 rounded border border-[var(--line)] bg-[var(--paper)] text-xs font-mono-num"
                                    />
                                  </label>
                                </div>
                                <div className="flex flex-wrap gap-1.5">
                                  <button
                                    type="button"
                                    disabled={busy}
                                    onClick={() => handleJudgeElectoralComplaint(comp.id, 'archived')}
                                    className="px-2.5 py-1.5 rounded-lg bg-slate-600 hover:bg-slate-500 text-white text-[11px] font-bold"
                                  >
                                    Arquivar (Improcedente)
                                  </button>
                                  <button
                                    type="button"
                                    disabled={busy}
                                    onClick={() => handleJudgeElectoralComplaint(comp.id, 'warning')}
                                    className="px-2.5 py-1.5 rounded-lg bg-amber-500 hover:bg-amber-400 text-slate-950 text-[11px] font-bold"
                                  >
                                    Advertência Oficial
                                  </button>
                                  <button
                                    type="button"
                                    disabled={busy}
                                    onClick={() => handleJudgeElectoralComplaint(comp.id, 'revoked')}
                                    className="px-2.5 py-1.5 rounded-lg bg-rose-600 hover:bg-rose-500 text-white text-[11px] font-bold"
                                  >
                                    Cassar Candidatura/Mandato
                                  </button>
                                  <button
                                    type="button"
                                    disabled={busy}
                                    onClick={() => handleJudgeElectoralComplaint(comp.id, 'ineligible')}
                                    className="px-2.5 py-1.5 rounded-lg bg-rose-800 hover:bg-rose-700 text-white text-[11px] font-bold"
                                  >
                                    Inelegibilidade Temporária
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

                {/* 2. Pleitos Convocados & Gestão de Fases / Calendário */}
                <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
                  <div className="lg:col-span-5 bg-[var(--card)] border border-[var(--line)] rounded-2xl p-4 space-y-3">
                    <div className="flex items-center justify-between">
                      <h3 className="font-display text-base font-bold">
                        Pleitos Eleitorais ({elections.length})
                      </h3>
                      {canManageElections && (
                        <button
                          type="button"
                          onClick={openCreateElectionModal}
                          className="px-2.5 py-1 rounded-lg bg-[#d4af37] text-[#071124] text-[11px] font-bold"
                        >
                          + Novo Pleito
                        </button>
                      )}
                    </div>
                    {elections.length === 0 ? (
                      <p className="text-xs text-[var(--ink-soft)]">
                        Nenhum pleito parlamentar convocado (0 registros).
                      </p>
                    ) : (
                      <div className="space-y-2 max-h-72 overflow-y-auto">
                        {elections.map((el) => {
                          const elOverdue = getOverdueElectionAlert(el, brasiliaNow);
                          return (
                            <button
                              key={el.id}
                              type="button"
                              onClick={() => {
                                setSelectedElecId(el.id);
                                setEditingCal(false);
                              }}
                              className={`w-full text-left p-3 rounded-xl border transition-all text-xs space-y-1 ${
                                activeElection?.id === el.id
                                  ? 'border-amber-400/70 bg-blue-500/20'
                                  : 'border-[var(--line)] bg-[var(--paper)] hover:bg-[var(--paper-2)]'
                              }`}
                            >
                              <div className="flex items-center justify-between gap-2">
                                <span className="font-bold">{sanitizeElectionTitlePt(el.title)}</span>
                                <span className="text-[10px] font-bold uppercase text-amber-300 shrink-0">
                                  {el.status === 'candidacy'
                                    ? 'Candidaturas'
                                    : el.status === 'campaign'
                                    ? 'Campanha'
                                    : el.status === 'voting'
                                    ? 'Votação'
                                    : 'Encerrada'}
                                </span>
                              </div>
                              <div className="flex items-center justify-between gap-2 text-[11px] text-[var(--ink-soft)]">
                                <span className="truncate">
                                  {getElectionContestedHouseIds(el)
                                    .map((h) => getContestedHouseLabel(h))
                                    .join(' · ')}
                                </span>
                                {elOverdue && (
                                  <span className="px-1.5 py-0.5 rounded bg-amber-500/20 border border-amber-400/45 text-amber-200 text-[9px] font-bold shrink-0">
                                    Prazo
                                  </span>
                                )}
                              </div>
                            </button>
                          );
                        })}
                      </div>
                    )}
                  </div>

                  <div className="lg:col-span-7 space-y-4">
                    {activeElection ? (
                      <div className="bg-[var(--card)] border border-[var(--line)] rounded-2xl p-5 space-y-4">
                        <div className="flex flex-wrap items-start justify-between gap-2">
                          <div>
                            <div className="text-[11px] font-bold text-amber-300 uppercase">
                              {formatElectionHousesAndSeatsPt(activeElection)}
                            </div>
                            <h3 className="font-display text-lg font-bold">
                              {sanitizeElectionTitlePt(activeElection.title)}
                            </h3>
                          </div>
                          {canManageElections && (
                            <div className="flex flex-wrap gap-1.5">
                              <button
                                type="button"
                                onClick={() => (editingCal ? setEditingCal(false) : startEditCalendar(activeElection))}
                                className="px-2.5 py-1.5 rounded-lg bg-[var(--paper)] border border-[var(--line)] text-[11px] font-bold flex items-center gap-1"
                              >
                                <Pencil className="w-3 h-3" /> Editar Calendário
                              </button>
                              <button
                                type="button"
                                onClick={() => setEcModal('judge_candidates')}
                                className="px-2.5 py-1.5 rounded-lg bg-sky-600/25 border border-sky-400/40 text-sky-200 text-[11px] font-bold"
                              >
                                Julgar ({(activeElection.candidates || []).length})
                              </button>
                              {activeElection.status === 'candidacy' && (
                                <button
                                  type="button"
                                  disabled={busy}
                                  onClick={() => handleAdvanceElec('campaign')}
                                  className="px-2.5 py-1.5 rounded-lg bg-amber-400 text-slate-950 text-[11px] font-bold"
                                >
                                  Iniciar Campanha
                                </button>
                              )}
                              {(activeElection.status === 'candidacy' || activeElection.status === 'campaign') && (
                                <button
                                  type="button"
                                  disabled={busy}
                                  onClick={() => handleAdvanceElec('voting')}
                                  className="px-2.5 py-1.5 rounded-lg bg-emerald-600 text-white text-[11px] font-bold"
                                >
                                  Abrir Urnas
                                </button>
                              )}
                              {activeElection.status === 'voting' && (
                                <button
                                  type="button"
                                  disabled={busy}
                                  onClick={() => handleAdvanceElec('finished')}
                                  className="px-2.5 py-1.5 rounded-lg bg-rose-600 text-white text-[11px] font-bold"
                                >
                                  Apurar &amp; Empossar
                                </button>
                              )}
                              {activeElection.status !== 'candidacy' && (
                                <button
                                  type="button"
                                  disabled={busy}
                                  onClick={() => handleAdvanceElec('candidacy')}
                                  className="px-2.5 py-1.5 rounded-lg bg-amber-500/20 border border-amber-400/40 text-amber-200 text-[11px] font-bold inline-flex items-center gap-1"
                                >
                                  <RotateCcw className="w-3 h-3" /> Nova Rodada
                                </button>
                              )}
                            </div>
                          )}
                        </div>

                        {/* Controle de Liberação de Apuração Casa por Casa (Exclusivo Comissão Eleitoral) */}
                        {canManageElections && activeElection.status === 'finished' && (
                          <div className="p-4 rounded-xl bg-[#0b1530] border border-[#d4af37]/40 space-y-3">
                            <div className="flex flex-wrap items-start justify-between gap-2.5">
                              <div className="space-y-0.5">
                                <div className="text-xs font-bold text-[#f5d77a] uppercase tracking-wider">
                                  Controle de Apuração Casa por Casa
                                </div>
                                <p className="text-[11px] text-slate-300">
                                  Defina o horário de divulgação (Horário de Brasília) ou libere imediatamente cada Casa. Candidatos deferidos com 0 votos receberam automaticamente 1 voto mínimo ao encerrar.
                                </p>
                              </div>
                              <div className="flex flex-wrap items-center gap-2 shrink-0">
                                <button
                                  type="button"
                                  disabled={busy}
                                  onClick={() => void handleForceOneVote()}
                                  className="px-3 py-1.5 rounded-xl bg-emerald-500/20 hover:bg-emerald-500/35 border border-emerald-400/50 text-emerald-200 text-[11px] font-bold inline-flex items-center gap-1.5 shrink-0 disabled:opacity-50"
                                >
                                  <span>{busy ? 'Ajustando...' : 'Corrigir: 1 voto cada'}</span>
                                </button>
                                <button
                                  type="button"
                                  disabled={busy}
                                  onClick={() => handleAdvanceElec('finished')}
                                  className="px-3 py-1.5 rounded-xl bg-amber-500/20 hover:bg-amber-500/35 border border-amber-400/50 text-amber-200 text-[11px] font-bold inline-flex items-center gap-1.5 shrink-0 disabled:opacity-50"
                                >
                                  <RotateCcw className="w-3.5 h-3.5" />
                                  <span>{busy ? 'Recontando...' : 'Recontar Votos'}</span>
                                </button>
                              </div>
                            </div>
                            <div className="space-y-2">
                              {getElectionContestedHouseIds(activeElection).map((hId) => {
                                const rel = getHouseTallyReleaseState(
                                  activeElection,
                                  hId,
                                  brasiliaNow
                                );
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
                                        <span className="font-bold text-white">
                                          {getContestedHouseLabel(hId)}
                                        </span>
                                        <span
                                          className={`px-2 py-0.5 rounded-full text-[10px] font-bold border ${badgeCls}`}
                                        >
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
                                          setTallyDrafts((p) => ({
                                            ...p,
                                            [draftKey]: e.target.value,
                                          }))
                                        }
                                        aria-label={`Horário da apuração para ${getContestedHouseLabel(hId)}`}
                                        className="px-2 py-1.5 rounded-lg bg-[#0b1530] border border-[#d4af37]/35 text-[11px] text-white font-mono-num"
                                      />
                                      <button
                                        type="button"
                                        disabled={busy}
                                        onClick={() =>
                                          void handleSaveTallyRelease(hId, {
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
                                            void handleSaveTallyRelease(hId, {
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
                                            void handleSaveTallyRelease(hId, {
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

                        {(() => {
                          const overdue = getOverdueElectionAlert(activeElection, brasiliaNow);
                          const pendingCandsCount = (activeElection.candidates || []).filter(
                            (c) => (c.status || 'pending') === 'pending'
                          ).length;
                          if (!overdue) return null;
                          return (
                            <div className="p-3.5 rounded-xl bg-amber-500/15 border border-amber-400/50 text-xs space-y-2">
                              <div className="flex items-start gap-2 text-amber-200">
                                <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
                                <div className="space-y-1">
                                  <div className="font-bold">
                                    Atenção ao Calendário — {overdue.stageTitle}
                                  </div>
                                  <p className="text-amber-100/90 leading-relaxed">{overdue.message}</p>
                                  {pendingCandsCount > 0 && activeElection.status === 'candidacy' && (
                                    <p className="text-amber-200 font-semibold">
                                      Há {pendingCandsCount} candidatura(s) aguardando julgamento antes de abrir as urnas.
                                    </p>
                                  )}
                                </div>
                              </div>
                              {canManageElections && (
                                <div className="flex flex-wrap gap-2 pl-6">
                                  <button
                                    type="button"
                                    disabled={busy}
                                    onClick={() => handleAdvanceElec(overdue.recommendedAction)}
                                    className="px-3 py-1.5 rounded-lg bg-amber-400 hover:bg-amber-300 text-slate-950 font-bold text-[11px]"
                                  >
                                    {overdue.recommendedLabel}
                                  </button>
                                  {pendingCandsCount > 0 && (
                                    <button
                                      type="button"
                                      onClick={() => setEcModal('judge_candidates')}
                                      className="px-3 py-1.5 rounded-lg bg-sky-600/30 border border-sky-400/45 text-sky-100 font-bold text-[11px]"
                                    >
                                      Julgar Pendentes ({pendingCandsCount})
                                    </button>
                                  )}
                                </div>
                              )}
                            </div>
                          );
                        })()}

                        {!editingCal && (
                          <div className="space-y-2 pt-2 border-t border-[var(--line)]">
                            <div className="flex flex-wrap items-center justify-between gap-2 text-[11px]">
                              <span className="font-bold text-[#f5d77a]">
                                Cronograma Vigente (Horário de Brasília)
                              </span>
                              <span className="font-mono-num text-slate-300">
                                Brasília: {getBrasiliaClockFormatted(brasiliaNow)}
                              </span>
                            </div>
                            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 text-[11px]">
                              {buildElectionTimelineStages(activeElection, brasiliaNow).map((st) => (
                                <div
                                  key={st.key}
                                  className="p-2.5 rounded-xl bg-[var(--paper)] border border-[var(--line)] space-y-1"
                                >
                                  <div className="flex items-center justify-between gap-1.5">
                                    <span className="font-bold text-white truncate">
                                      {st.number}. {st.title}
                                    </span>
                                    <span className={`px-1.5 py-0.5 rounded text-[9px] font-extrabold shrink-0 ${st.badgeClass}`}>
                                      {st.key === 'candidacy' && st.status === 'EM ANDAMENTO'
                                        ? 'ABERTO / EM ANDAMENTO'
                                        : st.status}
                                    </span>
                                  </div>
                                  <div className="text-[10px] text-slate-300 font-mono-num">
                                    {st.startLabel} — {st.endLabel}
                                  </div>
                                </div>
                              ))}
                            </div>
                          </div>
                        )}

                        {editingCal && canManageElections && (
                          <form onSubmit={handleSaveCal} className="p-3.5 rounded-xl bg-[var(--paper)] border border-[var(--line)] space-y-2.5 text-xs">
                            <div className="flex flex-wrap items-center justify-between gap-2">
                              <div className="text-[11px] font-bold text-[#f5d77a]">
                                Editar Cronograma Oficial (Horário de Brasília)
                              </div>
                              <button
                                type="button"
                                onClick={applyTodayScheduleToEdit}
                                className="px-2 py-1 rounded-lg bg-[#172554] border border-[#d4af37]/40 text-[10px] font-bold text-[#f5d77a] hover:bg-[#1e3560]"
                              >
                                Preencher a partir de hoje
                              </button>
                            </div>
                            <input
                              type="text"
                              required
                              value={editTitle}
                              onChange={(e) => setEditTitle(e.target.value)}
                              className="w-full px-3 py-1.5 rounded-lg border border-[var(--line)] bg-[var(--card)]"
                            />
                            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 text-[11px]">
                              <label className="space-y-1">
                                <span className="text-slate-300">1. Candidaturas — Início</span>
                                <input type="datetime-local" value={editCandStart} onChange={(e) => setEditCandStart(e.target.value)} className="w-full px-2.5 py-1.5 rounded-lg border border-[var(--line)] bg-[var(--card)]" />
                              </label>
                              <label className="space-y-1">
                                <span className="text-slate-300">1. Candidaturas — Fim</span>
                                <input type="datetime-local" value={editCandEnd} onChange={(e) => setEditCandEnd(e.target.value)} className="w-full px-2.5 py-1.5 rounded-lg border border-[var(--line)] bg-[var(--card)]" />
                              </label>
                              <label className="space-y-1">
                                <span className="text-slate-300">2. Julgamento — Início</span>
                                <input type="datetime-local" value={editJudgStart} onChange={(e) => setEditJudgStart(e.target.value)} className="w-full px-2.5 py-1.5 rounded-lg border border-[var(--line)] bg-[var(--card)]" />
                              </label>
                              <label className="space-y-1">
                                <span className="text-slate-300">2. Julgamento — Fim</span>
                                <input type="datetime-local" value={editJudgEnd} onChange={(e) => setEditJudgEnd(e.target.value)} className="w-full px-2.5 py-1.5 rounded-lg border border-[var(--line)] bg-[var(--card)]" />
                              </label>
                              <label className="space-y-1">
                                <span className="text-slate-300">3. Campanha — Início</span>
                                <input type="datetime-local" value={editCampStart} onChange={(e) => setEditCampStart(e.target.value)} className="w-full px-2.5 py-1.5 rounded-lg border border-[var(--line)] bg-[var(--card)]" />
                              </label>
                              <label className="space-y-1">
                                <span className="text-slate-300">3. Campanha — Fim</span>
                                <input type="datetime-local" value={editCampEnd} onChange={(e) => setEditCampEnd(e.target.value)} className="w-full px-2.5 py-1.5 rounded-lg border border-[var(--line)] bg-[var(--card)]" />
                              </label>
                              <label className="space-y-1">
                                <span className="text-slate-300">4. Votação — Início</span>
                                <input type="datetime-local" value={editVoteStart} onChange={(e) => setEditVoteStart(e.target.value)} className="w-full px-2.5 py-1.5 rounded-lg border border-[var(--line)] bg-[var(--card)]" />
                              </label>
                              <label className="space-y-1">
                                <span className="text-slate-300">4. Votação — Fim</span>
                                <input type="datetime-local" value={editVoteEnd} onChange={(e) => setEditVoteEnd(e.target.value)} className="w-full px-2.5 py-1.5 rounded-lg border border-[var(--line)] bg-[var(--card)]" />
                              </label>
                            </div>
                            <button
                              type="submit"
                              disabled={busy}
                              className="px-3.5 py-1.5 rounded-lg bg-amber-400 text-slate-950 font-bold"
                            >
                              Salvar Calendário
                            </button>
                          </form>
                        )}
                      </div>
                    ) : null}

                    {/* 3. Histórico do Boletim Oficial */}
                    <div className="bg-[var(--card)] border border-[var(--line)] rounded-2xl p-5 space-y-3">
                      <div className="flex items-center justify-between gap-2">
                        <div className="flex items-center gap-2">
                          <FileText className="w-4 h-4 text-sky-300" />
                          <h3 className="font-display text-base font-bold">
                            Boletim Oficial da Comissão Eleitoral ({commissionBulletin.length})
                          </h3>
                        </div>
                        {canManageElections && (
                          <button
                            type="button"
                            onClick={() => setEcModal('post_bulletin')}
                            className="px-2.5 py-1 rounded-lg bg-sky-600/25 border border-sky-400/40 text-sky-200 text-[11px] font-bold"
                          >
                            + Publicar
                          </button>
                        )}
                      </div>
                      {commissionBulletin.length === 0 ? (
                        <p className="text-xs text-[var(--ink-soft)]">
                          Nenhuma decisão ou boletim eleitoral publicado ainda.
                        </p>
                      ) : (
                        <div className="space-y-2 max-h-64 overflow-y-auto">
                          {commissionBulletin.map((item) => (
                            <div key={item.id} className="p-3 rounded-xl bg-[var(--paper)] border border-[var(--line)] text-xs space-y-1">
                              <div className="font-bold text-sky-300">{item.title}</div>
                              <p className="text-[var(--ink-soft)]">{item.body}</p>
                              <div className="text-[10px] text-[var(--ink-soft)]">
                                Publicado por {item.authorName}
                              </div>
                            </div>
                          ))}
                        </div>
                      )}
                    </div>
                  </div>
                </div>
              </div>
            )}

            {/* MODAIS DAS 4 AÇÕES RÁPIDAS DA COMISSÃO ELEITORAL */}
            {ecModal && (
              <div
                className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-[#0F1A3B]/70 backdrop-blur-xs"
                onClick={() => setEcModal(null)}
              >
                <div
                  className="w-full max-w-xl max-h-[90vh] overflow-y-auto rounded-2xl bg-[#172554] border border-[#d4af37]/45 shadow-2xl p-5 space-y-4"
                  onClick={(e) => e.stopPropagation()}
                >
                  <div className="flex items-start justify-between gap-3 border-b border-[var(--line)] pb-3">
                    <div className="flex items-center gap-2">
                      {ecModal === 'report_crime' && <AlertTriangle className="w-5 h-5 text-rose-300 shrink-0" />}
                      {ecModal === 'create_election' && <CalendarClock className="w-5 h-5 text-amber-300 shrink-0" />}
                      {ecModal === 'judge_candidates' && <Scale className="w-5 h-5 text-sky-300 shrink-0" />}
                      {ecModal === 'post_bulletin' && <ScrollText className="w-5 h-5 text-emerald-300 shrink-0" />}
                      <h3 className="font-display text-lg font-bold text-white">
                        {ecModal === 'report_crime'
                          ? 'Denunciar Crime Eleitoral'
                          : ecModal === 'create_election'
                          ? 'Convocar Eleição & Calendário'
                          : ecModal === 'judge_candidates'
                          ? `Julgar Candidaturas (${totalOpenCandidates})`
                          : 'Publicar Boletim Oficial'}
                      </h3>
                    </div>
                    <button
                      type="button"
                      onClick={() => setEcModal(null)}
                      aria-label="Fechar"
                      className="p-1.5 rounded-lg text-slate-400 hover:text-white hover:bg-white/10 transition-colors"
                    >
                      <X className="w-4 h-4" />
                    </button>
                  </div>

                  {/* Modal 1: Denunciar Crime Eleitoral */}
                  {ecModal === 'report_crime' && (
                    <form onSubmit={handleSubmitElectoralComplaint} className="space-y-3">
                      {isRoyalAdmin ? (
                        <div className="p-4 rounded-xl bg-[var(--paper)] border border-[var(--line)] text-xs text-[var(--ink-soft)] leading-relaxed">
                          A Família Real permanece constitucionalmente neutra e não protocola denúncias eleitorais.
                        </div>
                      ) : (
                        <>
                          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 text-xs">
                            <label className="space-y-1">
                              <span className="text-slate-300 font-semibold">Tipo de Infração</span>
                              <select
                                value={ecViolationType}
                                onChange={(e) => setEcViolationType(e.target.value as ElectoralViolationType)}
                                className="w-full px-3 py-2 rounded-xl border border-[var(--line)] bg-[var(--paper)] text-xs"
                              >
                                <option value="boca_de_urna">Boca de Urna</option>
                                <option value="propaganda_irregular">Propaganda Irregular</option>
                                <option value="compra_votos_abuso">Compra de Votos / Abuso de Poder</option>
                                <option value="desinformacao_eleitoral">Desinformação Eleitoral</option>
                              </select>
                            </label>
                            <label className="space-y-1">
                              <span className="text-slate-300 font-semibold">Pleito Relacionado (opcional)</span>
                              <select
                                value={ecTargetElecId}
                                onChange={(e) => setEcTargetElecId(e.target.value)}
                                className="w-full px-3 py-2 rounded-xl border border-[var(--line)] bg-[var(--paper)] text-xs"
                              >
                                <option value="">Pleito geral / qualquer disputa...</option>
                                {elections.map((el) => (
                                  <option key={el.id} value={el.id}>
                                    {sanitizeElectionTitlePt(el.title)}
                                  </option>
                                ))}
                              </select>
                            </label>
                          </div>

                          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 text-xs">
                            <label className="space-y-1">
                              <span className="text-slate-300 font-semibold">Jogador Denunciado</span>
                              <select
                                value={ecTargetUid}
                                onChange={(e) => {
                                  const uid = e.target.value;
                                  setEcTargetUid(uid);
                                  const c = nonRoyaltyCitizens.find((x) => x.userId === uid);
                                  if (c) setEcTargetName(c.politicalName);
                                }}
                                className="w-full px-3 py-2 rounded-xl border border-[var(--line)] bg-[var(--paper)] text-xs"
                              >
                                <option value="">Selecionar jogador...</option>
                                {nonRoyaltyCitizens.map((c) => (
                                  <option key={c.userId} value={c.userId}>
                                    {c.politicalName} ({c.party === 'IND' ? 'Sem Partido' : c.party})
                                  </option>
                                ))}
                              </select>
                            </label>
                            <label className="space-y-1">
                              <span className="text-slate-300 font-semibold">Nome / Partido Representado</span>
                              <input
                                type="text"
                                required
                                value={ecTargetName}
                                onChange={(e) => setEcTargetName(e.target.value)}
                                placeholder="Nome do candidato ou partido..."
                                className="w-full px-3 py-2 rounded-xl border border-[var(--line)] bg-[var(--paper)] text-xs"
                              />
                            </label>
                          </div>

                          <textarea
                            rows={3}
                            required
                            value={ecSummary}
                            onChange={(e) => setEcSummary(e.target.value)}
                            placeholder="Descreva os fatos, data/local e a irregularidade eleitoral cometida..."
                            className="w-full px-3 py-2 rounded-xl border border-[var(--line)] bg-[var(--paper)] text-xs"
                          />

                          <AttachmentPicker
                            compact
                            docUrl={ecDocUrl}
                            pdfName={ecPdfName}
                            pdfDataUrl={ecPdfDataUrl}
                            onChangeDocUrl={setEcDocUrl}
                            onChangePdf={(n, d) => {
                              setEcPdfName(n);
                              setEcPdfDataUrl(d);
                            }}
                            onError={onNotify}
                          />

                          <button
                            type="submit"
                            disabled={busy}
                            className="w-full py-2.5 px-4 rounded-xl bg-rose-600 hover:bg-rose-500 text-white text-xs font-bold disabled:opacity-50"
                          >
                            Protocolar Denúncia Eleitoral
                          </button>
                        </>
                      )}
                    </form>
                  )}

                  {/* Modal 2: Convocar Eleição & Calendário */}
                  {ecModal === 'create_election' && (
                    !canManageElections ? (
                      <div className="p-4 rounded-xl bg-[var(--paper)] border border-[var(--line)] text-xs text-[var(--ink-soft)] leading-relaxed">
                        Acesso exclusivo aos membros em exercício da Comissão Eleitoral do Reino Unido (ou à Coroa).
                      </div>
                    ) : (
                      <form onSubmit={handleCreateElec} className="space-y-4 text-xs">
                        <label className="block space-y-1">
                          <span className="text-slate-300 font-bold">Título do Pleito Parlamentar</span>
                          <input
                            type="text"
                            required
                            maxLength={120}
                            value={elecTitle}
                            onChange={(e) => setElecTitle(e.target.value)}
                            placeholder="Ex.: Eleições Gerais do Reino Unido"
                            className="w-full px-3 py-2 rounded-xl border border-[var(--line)] bg-[var(--paper)] text-xs text-white"
                          />
                        </label>

                        <div className="space-y-2">
                          <div className="flex flex-wrap items-center justify-between gap-2">
                            <span className="font-bold text-[#f5d77a]">Casas &amp; Assembleias em Disputa</span>
                            <div className="flex flex-wrap gap-1.5">
                              <button
                                type="button"
                                onClick={() => setSelectedHouses([...UNION_HOUSE_IDS])}
                                className="px-2 py-1 rounded-lg bg-[#172554] border border-[#d4af37]/35 text-[10px] font-bold text-[#f5d77a]"
                              >
                                Só União
                              </button>
                              <button
                                type="button"
                                onClick={() => setSelectedHouses([...REGIONAL_HOUSE_IDS])}
                                className="px-2 py-1 rounded-lg bg-[#172554] border border-[#d4af37]/35 text-[10px] font-bold text-[#f5d77a]"
                              >
                                Só Regionais
                              </button>
                              <button
                                type="button"
                                onClick={() => setSelectedHouses([...ALL_HOUSE_IDS])}
                                className="px-2 py-1 rounded-lg bg-[#d4af37]/20 border border-[#d4af37]/60 text-[10px] font-bold text-[#f5d77a]"
                              >
                                Todos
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
                                  className={`p-2.5 rounded-xl border text-left flex items-center gap-2.5 transition-all ${
                                    checked
                                      ? 'bg-[#d4af37]/20 border-[#d4af37] text-white'
                                      : 'bg-[var(--paper)] border-white/10 text-slate-300'
                                  }`}
                                >
                                  <span
                                    className={`w-4 h-4 rounded border flex items-center justify-center shrink-0 ${
                                      checked
                                        ? 'bg-[#d4af37] border-[#d4af37] text-[#0b1120]'
                                        : 'border-slate-500'
                                    }`}
                                  >
                                    {checked && <Check className="w-3 h-3 stroke-[3]" />}
                                  </span>
                                  <span className="text-[11px] font-bold leading-tight">{opt.label}</span>
                                </button>
                              );
                            })}
                          </div>
                          {selectedHouses.length > 0 && (
                            <div className="text-[11px] text-[#f5d77a] font-semibold">
                              {getScopeBadgeFromHouseIds(selectedHouses)}
                            </div>
                          )}
                        </div>

                        <div className="space-y-2 pt-2 border-t border-white/10">
                          <div className="flex flex-wrap items-center justify-between gap-2">
                            <div className="font-bold text-[#f5d77a]">
                              Calendário Oficial (4 Etapas · Horário de Brasília)
                            </div>
                            <button
                              type="button"
                              onClick={applyTodayScheduleToCreate}
                              className="px-2.5 py-1 rounded-lg bg-[#172554] border border-[#d4af37]/40 text-[10px] font-bold text-[#f5d77a] hover:bg-[#1e3560]"
                            >
                              Preencher a partir de hoje
                            </button>
                          </div>
                          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 text-[11px]">
                            <label className="space-y-1">
                              <span className="text-slate-300">1. Candidaturas — Início</span>
                              <input type="datetime-local" required value={candStart} onChange={(e) => setCandStart(e.target.value)} className="w-full px-2.5 py-1.5 rounded-lg border border-white/15 bg-[var(--paper)] text-white" />
                            </label>
                            <label className="space-y-1">
                              <span className="text-slate-300">1. Candidaturas — Fim</span>
                              <input type="datetime-local" required value={candEnd} onChange={(e) => setCandEnd(e.target.value)} className="w-full px-2.5 py-1.5 rounded-lg border border-white/15 bg-[var(--paper)] text-white" />
                            </label>
                            <label className="space-y-1">
                              <span className="text-slate-300">2. Julgamento — Início</span>
                              <input type="datetime-local" required value={judgStart} onChange={(e) => setJudgStart(e.target.value)} className="w-full px-2.5 py-1.5 rounded-lg border border-white/15 bg-[var(--paper)] text-white" />
                            </label>
                            <label className="space-y-1">
                              <span className="text-slate-300">2. Julgamento — Fim</span>
                              <input type="datetime-local" required value={judgEnd} onChange={(e) => setJudgEnd(e.target.value)} className="w-full px-2.5 py-1.5 rounded-lg border border-white/15 bg-[var(--paper)] text-white" />
                            </label>
                            <label className="space-y-1">
                              <span className="text-slate-300">3. Campanha — Início</span>
                              <input type="datetime-local" required value={campStart} onChange={(e) => setCampStart(e.target.value)} className="w-full px-2.5 py-1.5 rounded-lg border border-white/15 bg-[var(--paper)] text-white" />
                            </label>
                            <label className="space-y-1">
                              <span className="text-slate-300">3. Campanha — Fim</span>
                              <input type="datetime-local" required value={campEnd} onChange={(e) => setCampEnd(e.target.value)} className="w-full px-2.5 py-1.5 rounded-lg border border-white/15 bg-[var(--paper)] text-white" />
                            </label>
                            <label className="space-y-1">
                              <span className="text-slate-300">4. Votação — Início</span>
                              <input type="datetime-local" required value={voteStart} onChange={(e) => setVoteStart(e.target.value)} className="w-full px-2.5 py-1.5 rounded-lg border border-white/15 bg-[var(--paper)] text-white" />
                            </label>
                            <label className="space-y-1">
                              <span className="text-slate-300">4. Votação — Fim</span>
                              <input type="datetime-local" required value={voteEnd} onChange={(e) => setVoteEnd(e.target.value)} className="w-full px-2.5 py-1.5 rounded-lg border border-white/15 bg-[var(--paper)] text-white" />
                            </label>
                          </div>
                        </div>

                        <button
                          type="submit"
                          disabled={busy}
                          className="w-full py-2.5 px-4 rounded-xl bg-[#d4af37] hover:bg-[#e8c966] text-[#071124] text-xs font-extrabold disabled:opacity-50"
                        >
                          Convocar Eleição &amp; Publicar Calendário
                        </button>
                      </form>
                    )
                  )}

                  {/* Modal 3: Julgar Candidaturas */}
                  {ecModal === 'judge_candidates' && (
                    !canManageElections ? (
                      <div className="p-4 rounded-xl bg-[var(--paper)] border border-[var(--line)] text-xs text-[var(--ink-soft)] leading-relaxed">
                        Acesso exclusivo aos membros em exercício da Comissão Eleitoral do Reino Unido (ou à Coroa).
                      </div>
                    ) : elections.filter((el) => el.status !== 'finished').length === 0 ? (
                      <p className="text-xs text-[var(--ink-soft)]">
                        Não há pleitos em aberto no momento para julgar candidaturas.
                      </p>
                    ) : (
                      <div className="space-y-4">
                        {elections
                          .filter((el) => el.status !== 'finished')
                          .map((el) => {
                            const fallbackHouse = getHouseIdFromOffice(el.office);
                            const cands = el.candidates || [];
                            return (
                              <div key={el.id} className="space-y-2.5">
                                <div className="text-xs font-bold text-[#f5d77a] border-b border-white/10 pb-1">
                                  {sanitizeElectionTitlePt(el.title)} ({cands.length} candidatura(s))
                                </div>
                                {cands.length === 0 ? (
                                  <p className="text-[11px] text-[var(--ink-soft)]">
                                    Nenhum candidato inscrito neste pleito ainda.
                                  </p>
                                ) : (
                                  cands.map((cand) => {
                                    const st = cand.status || 'pending';
                                    const meta = CANDIDATE_STATUS_META[st];
                                    const cHouse = cand.houseId || fallbackHouse;
                                    const key = `${el.id}_${cHouse}_${cand.userId}`;
                                    return (
                                      <div
                                        key={key}
                                        className="p-3 rounded-xl bg-[var(--paper)] border border-[var(--line)] space-y-2 text-xs"
                                      >
                                        <div className="flex flex-wrap items-center justify-between gap-2">
                                          <div>
                                            <span className="font-bold text-white">{cand.politicalName}</span>{' '}
                                            <span className="text-[11px] text-[var(--ink-soft)]">
                                              ({cand.party === 'IND' ? 'Sem Partido' : cand.party} ·{' '}
                                              {getContestedHouseLabel(cHouse)})
                                            </span>
                                          </div>
                                          <span className={`px-2 py-0.5 rounded text-[10px] font-bold ${meta.className}`}>
                                            {meta.label}
                                          </span>
                                        </div>
                                        {cand.judgmentReason && (
                                          <div className="text-[11px] text-amber-200">
                                            <strong>Decisão ({cand.judgedBy || 'Comissão Eleitoral'}):</strong>{' '}
                                            {cand.judgmentReason}
                                          </div>
                                        )}
                                        <input
                                          type="text"
                                          value={judgeReasons[key] || ''}
                                          onChange={(e) =>
                                            setJudgeReasons((p) => ({ ...p, [key]: e.target.value }))
                                          }
                                          placeholder="Justificativa do deferimento, indeferimento ou cassação..."
                                          className="w-full px-2.5 py-1.5 rounded-lg border border-[var(--line)] bg-[var(--card)] text-xs"
                                        />
                                        <div className="flex flex-wrap gap-1.5">
                                          <button
                                            type="button"
                                            disabled={busy}
                                            onClick={() => handleJudgeCand(el.id, cand.userId, 'approved', cHouse)}
                                            className="px-2.5 py-1 rounded-lg bg-emerald-600 text-white font-bold inline-flex items-center gap-1"
                                          >
                                            <CheckCircle2 className="w-3 h-3" /> Deferir
                                          </button>
                                          <button
                                            type="button"
                                            disabled={busy}
                                            onClick={() => handleJudgeCand(el.id, cand.userId, 'rejected', cHouse)}
                                            className="px-2.5 py-1 rounded-lg bg-rose-600 text-white font-bold inline-flex items-center gap-1"
                                          >
                                            <XCircle className="w-3 h-3" /> Indeferir
                                          </button>
                                          <button
                                            type="button"
                                            disabled={busy}
                                            onClick={() => handleJudgeCand(el.id, cand.userId, 'revoked', cHouse)}
                                            className="px-2.5 py-1 rounded-lg bg-amber-600 text-white font-bold inline-flex items-center gap-1"
                                          >
                                            <Ban className="w-3 h-3" /> Cassar
                                          </button>
                                        </div>
                                      </div>
                                    );
                                  })
                                )}
                              </div>
                            );
                          })}
                      </div>
                    )
                  )}

                  {/* Modal 4: Publicar Boletim Oficial */}
                  {ecModal === 'post_bulletin' && (
                    !canManageElections ? (
                      <div className="p-4 rounded-xl bg-[var(--paper)] border border-[var(--line)] text-xs text-[var(--ink-soft)] leading-relaxed">
                        Acesso exclusivo aos membros em exercício da Comissão Eleitoral do Reino Unido (ou à Coroa).
                      </div>
                    ) : (
                      <form onSubmit={handlePostBulletin} className="space-y-3">
                        <input
                          type="text"
                          required
                          value={bulletinTitle}
                          onChange={(e) => setBulletinTitle(e.target.value)}
                          placeholder="Título da resolução ou comunicado oficial"
                          className="w-full px-3 py-2 rounded-xl border border-[var(--line)] bg-[var(--paper)] text-xs"
                        />
                        <textarea
                          rows={4}
                          required
                          value={bulletinBody}
                          onChange={(e) => setBulletinBody(e.target.value)}
                          placeholder="Texto oficial publicado no Boletim da Comissão Eleitoral..."
                          className="w-full px-3 py-2 rounded-xl border border-[var(--line)] bg-[var(--paper)] text-xs"
                        />
                        <button
                          type="submit"
                          disabled={busy}
                          className="w-full py-2.5 px-4 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-bold disabled:opacity-50"
                        >
                          Publicar no Boletim Oficial
                        </button>
                      </form>
                    )
                  )}
                </div>
              </div>
            )}
          </div>
        );
      })()}

      {/* 5. TRIBUNAL DE CONTAS NACIONAL (Auditoria + Análise do Orçamento) */}
      {organTab === 'audit_office' && (
        <div className="space-y-4">
          <InstitutionBanner
            src={UK_ASSETS.nationalAudit}
            alt="Tribunal de Contas Nacional do Reino Unido"
            subtitle="Controle Externo · Auditoria & Parecer Orçamentário"
            title="Tribunal de Contas Nacional"
          />

          {/* A. Barra de Ícones de Ação Rápida (grade simétrica 2x2) */}
          <div className="grid grid-cols-2 gap-2.5 items-stretch">
            {[
              {
                id: 'budget_opinion' as const,
                label: 'Parecer Orçamentário',
                icon: BarChart3,
                iconColor: 'text-emerald-300',
                bgTint: 'bg-emerald-500/15',
                borderHover: 'hover:border-emerald-400/60',
                locked: !canExecuteAuditActions,
                isActive: auditModal === 'budget_opinion',
                onClick: () => {
                  if (!modalBudgetId && budgets[0]?.id) {
                    setModalBudgetId(budgets[0].id);
                  }
                  setAuditModal('budget_opinion');
                },
              },
              {
                id: 'audit_ministry' as const,
                label: 'Auditar Ministério',
                icon: Search,
                iconColor: 'text-sky-300',
                bgTint: 'bg-sky-500/15',
                borderHover: 'hover:border-sky-400/60',
                locked: !canExecuteAuditActions,
                isActive: auditModal === 'audit_ministry',
                onClick: () => setAuditModal('audit_ministry'),
              },
              {
                id: 'report_irregularity' as const,
                label: 'Representar Irregularidade',
                icon: AlertTriangle,
                iconColor: 'text-rose-300',
                bgTint: 'bg-rose-500/15',
                borderHover: 'hover:border-rose-400/60',
                locked: !canExecuteAuditActions,
                isActive: auditModal === 'report_irregularity',
                onClick: () => setAuditModal('report_irregularity'),
              },
              {
                id: 'accountability' as const,
                label: 'Prestação de Contas',
                icon: FileCheck2,
                iconColor: 'text-[#F5D77A]',
                bgTint: 'bg-[#D4AF37]/20',
                borderHover: 'hover:border-[#D4AF37]/70',
                locked: false,
                isActive: auditSubTab === 'prestacao' && !auditModal,
                onClick: () => {
                  setAuditModal(null);
                  setAuditSubTab('prestacao');
                },
              },
            ].map((action) => {
              const Icon = action.icon;
              return (
                <button
                  key={action.id}
                  type="button"
                  onClick={action.onClick}
                  className={`relative h-full min-h-[96px] flex flex-col items-center justify-start gap-2 px-2.5 py-3 rounded-2xl border text-center transition-all ${
                    action.isActive
                      ? 'bg-[#172554] border-[#d4af37] shadow-[0_0_0_1px_rgba(212,175,55,0.45)]'
                      : `bg-[#172554]/90 border-[#1e3560] hover:bg-[#172554]/80 ${action.borderHover}`
                  }`}
                >
                  {action.locked && (
                    <span className="absolute top-1.5 right-1.5 inline-flex items-center gap-0.5 text-[9px] font-bold text-slate-400">
                      <Lock className="w-2.5 h-2.5" />
                    </span>
                  )}
                  <div className={`w-9 h-9 rounded-xl flex items-center justify-center shrink-0 ${action.bgTint}`}>
                    <Icon className={`w-4 h-4 ${action.iconColor}`} />
                  </div>
                  <span className="text-[11px] font-bold leading-tight text-slate-100 flex-1 flex items-center justify-center">
                    {action.label}
                  </span>
                </button>
              );
            })}
          </div>

          {/* B. 3 Subabas de Navegação */}
          <div className="grid grid-cols-3 gap-1.5 p-1.5 rounded-2xl bg-[#172554]/90 border border-blue-400/20">
            {[
              {
                id: 'auditores' as const,
                label: 'Auditores',
                icon: Users,
                iconColor: 'text-amber-400',
              },
              {
                id: 'auditorias' as const,
                label: `Auditorias (${totalAuditsCount})`,
                icon: ScrollText,
                iconColor: 'text-emerald-400',
              },
              {
                id: 'prestacao' as const,
                label: `Prestação de Contas (${(world.accountabilityReports || []).length})`,
                icon: FileCheck2,
                iconColor: 'text-[#F5D77A]',
              },
            ].map((tab) => {
              const Icon = tab.icon;
              const active = auditSubTab === tab.id;
              return (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setAuditSubTab(tab.id)}
                  className={`min-w-0 inline-flex items-center justify-center gap-1 px-2 py-2 rounded-xl text-[10.5px] sm:text-xs font-bold whitespace-nowrap transition-all border ${
                    active
                      ? 'bg-[#172554] border-[#d4af37] text-[#f2d388] shadow-xs'
                      : 'bg-transparent border-transparent text-slate-300 hover:text-white hover:bg-white/5'
                  }`}
                >
                  <Icon className={`w-3.5 h-3.5 shrink-0 ${active ? 'text-[#d4af37]' : tab.iconColor}`} />
                  <span className="truncate">{tab.label}</span>
                </button>
              );
            })}
          </div>

          {/* SUBABA 1: AUDITORES (0/3 cadeiras + Indicação & Sabatina) */}
          {auditSubTab === 'auditores' &&
            renderOrganHeaderAndSabatina(
              'auditOffice',
              world.auditOffice || [],
              INSTITUTION_CAPACITIES.auditOffice,
              false,
              'Controla as contas públicas, audita ministérios e contratos e emite parecer técnico oficial sobre os Orçamentos do Governo.'
            )}

          {/* SUBABA 2: AUDITORIAS (Pareceres Orçamentários + Relatórios de Auditoria) */}
          {auditSubTab === 'auditorias' && (
            <div className="space-y-4">
              {/* Pareceres Técnicos sobre Orçamentos */}
              <div className="bg-[var(--card)] border border-[var(--line)] rounded-2xl p-5 space-y-3">
                <div className="flex items-center justify-between gap-2">
                  <h3 className="font-display text-base sm:text-lg font-bold">
                    Pareceres Técnicos sobre Orçamentos ({budgetsWithOpinion.length})
                  </h3>
                </div>
                {budgets.length === 0 ? (
                  <p className="text-xs text-[var(--ink-soft)]">
                    Nenhum parecer orçamentário ou orçamento protocolado até o momento.
                  </p>
                ) : (
                  <div className="space-y-3">
                    {budgets.map((b) => (
                      <div key={b.id} className="p-4 rounded-xl bg-[var(--paper)] border border-[var(--line)] space-y-2.5 text-xs">
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <div>
                            <span className="font-bold text-sm text-white">{b.title}</span>{' '}
                            <span className="text-[var(--ink-soft)]">
                              · Total: <strong className="font-mono-num">{formatGBP(b.totalGBP)}</strong> · Imposto: {b.taxRatePct ?? 20}%
                            </span>
                          </div>
                          <span className="px-2 py-0.5 rounded bg-[var(--card)] text-[10px] font-bold uppercase">
                            {b.status === 'approved'
                              ? 'Aprovado nos Comuns'
                              : b.status === 'rejected'
                              ? 'Reprovado'
                              : 'Em Votação'}
                          </span>
                        </div>

                        {b.auditOpinion ? (
                          <div
                            className={`p-3 rounded-lg border text-xs space-y-1.5 ${
                              b.auditOpinion.verdict === 'favorable'
                                ? 'bg-emerald-500/15 border-emerald-400/40 text-emerald-100'
                                : b.auditOpinion.verdict === 'reservations'
                                ? 'bg-amber-500/15 border-amber-400/40 text-amber-100'
                                : 'bg-rose-500/15 border-rose-400/40 text-rose-100'
                            }`}
                          >
                            <div>
                              <strong>
                                Parecer do Tribunal de Contas (
                                {b.auditOpinion.verdict === 'favorable'
                                  ? 'Regular'
                                  : b.auditOpinion.verdict === 'reservations'
                                  ? 'Com Ressalvas'
                                  : 'Irregular'}
                                {' · '}
                                {b.auditOpinion.auditorName}):
                              </strong>{' '}
                              {b.auditOpinion.summary}
                            </div>
                            <AttachmentBadges
                              docUrl={b.auditOpinion.docUrl}
                              pdfName={b.auditOpinion.pdfName}
                              pdfDataUrl={b.auditOpinion.pdfDataUrl}
                            />
                          </div>
                        ) : (
                          <div className="text-[11px] text-[var(--ink-soft)]">
                            Aguardando emissão de parecer técnico pelo Tribunal de Contas Nacional.
                          </div>
                        )}
                      </div>
                    ))}
                  </div>
                )}
              </div>

              {/* Relatórios de Auditoria & Representações Publicadas */}
              <div className="bg-[var(--card)] border border-[var(--line)] rounded-2xl p-5 space-y-3">
                <h3 className="font-display text-base sm:text-lg font-bold">
                  Relatórios &amp; Auditorias Publicadas ({auditReports.length})
                </h3>
                {auditReports.length === 0 ? (
                  <p className="text-xs text-[var(--ink-soft)]">Nenhum relatório de auditoria emitido ainda.</p>
                ) : (
                  <div className="space-y-2.5 max-h-[460px] overflow-y-auto pr-1">
                    {auditReports.map((rep) => {
                      const cls =
                        rep.verdict === 'regular'
                          ? 'bg-emerald-600 text-white'
                          : rep.verdict === 'reservations'
                          ? 'bg-amber-400 text-slate-950'
                          : 'bg-rose-600 text-white';
                      const lbl =
                        rep.verdict === 'regular'
                          ? 'Regular'
                          : rep.verdict === 'reservations'
                          ? 'Com Ressalvas'
                          : 'Irregular';
                      return (
                        <div key={rep.id} className="p-3.5 rounded-xl bg-[var(--paper)] border border-[var(--line)] space-y-1.5 text-xs">
                          <div className="flex flex-wrap items-center justify-between gap-2">
                            <span className="font-bold text-emerald-300 font-mono-num">
                              {rep.number} · {rep.targetLabel}
                            </span>
                            <span className={`px-2 py-0.5 rounded text-[10px] font-bold uppercase ${cls}`}>
                              {lbl}
                            </span>
                          </div>
                          <p className="text-[var(--ink-soft)]">{rep.summary}</p>
                          <div className="text-[11px] text-[var(--ink-soft)]">
                            Auditor(a): <strong>{rep.auditorName}</strong>
                            {rep.amountAuditedGBP ? ` · Valor analisado: ${formatGBP(rep.amountAuditedGBP)}` : ''}
                          </div>
                          <AttachmentBadges docUrl={rep.docUrl} pdfName={rep.pdfName} pdfDataUrl={rep.pdfDataUrl} />
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>
            </div>
          )}

          {/* SUBABA 3: PRESTAÇÃO DE CONTAS */}
          {auditSubTab === 'prestacao' && (
            <AccountabilityPanel
              world={world}
              me={me}
              budgets={budgets}
              treasuryTransactions={treasuryTransactions}
              openContracts={openContracts}
              canJudgeReports={canExecuteAuditActions}
              isRoyalAdmin={isRoyalAdmin}
              sessionToken={sessionToken}
              onSnapshot={onSnapshot}
              onNotify={onNotify}
            />
          )}

          {/* MODAIS DO TRIBUNAL DE CONTAS NACIONAL */}
          {auditModal && (
            <div
              className="fixed inset-0 z-50 bg-[#0F1A3B]/75 backdrop-blur-sm flex items-center justify-center p-3 sm:p-5"
              onClick={() => setAuditModal(null)}
            >
              <div
                className="w-full max-w-lg max-h-[90vh] overflow-y-auto rounded-2xl bg-[#121F46] border border-[#d4af37]/50 shadow-2xl p-5 space-y-4 text-xs text-white"
                onClick={(e) => e.stopPropagation()}
              >
                <div className="flex items-center justify-between gap-3 border-b border-white/10 pb-3">
                  <div className="flex items-center gap-2">
                    {auditModal === 'budget_opinion' ? (
                      <BarChart3 className="w-5 h-5 text-emerald-300" />
                    ) : auditModal === 'audit_ministry' ? (
                      <Search className="w-5 h-5 text-sky-300" />
                    ) : (
                      <AlertTriangle className="w-5 h-5 text-rose-300" />
                    )}
                    <h3 className="font-display text-base font-bold text-[#F5D77A]">
                      {auditModal === 'budget_opinion'
                        ? 'Parecer Orçamentário'
                        : auditModal === 'audit_ministry'
                        ? 'Auditar Ministério ou Órgão Público'
                        : 'Representar Irregularidade Fiscal'}
                    </h3>
                  </div>
                  <button
                    type="button"
                    onClick={() => setAuditModal(null)}
                    className="p-1.5 rounded-lg bg-white/5 hover:bg-white/15 text-slate-300"
                  >
                    <X className="w-4 h-4" />
                  </button>
                </div>

                {!canExecuteAuditActions ? (
                  <div className="p-4 rounded-xl bg-[#121F46] border border-white/10 text-slate-300 flex items-center gap-2">
                    <Lock className="w-4 h-4 text-[#D4AF37] shrink-0" />
                    <span>Exclusivo para membros ativos do Tribunal de Contas Nacional ou a Administradora.</span>
                  </div>
                ) : (
                  <>
                    {auditModal === 'budget_opinion' && (
                      <form onSubmit={handleModalBudgetOpinion} className="space-y-3">
                        <p className="text-[var(--ink-soft)] leading-relaxed">
                          Analise e emita parecer técnico oficial (Regular, Com Ressalvas ou Irregular) sobre os Orçamentos enviados pelo Governo.
                        </p>
                        {budgets.length === 0 ? (
                          <div className="p-3.5 rounded-xl bg-[#121F46] border border-white/10 text-slate-300">
                            Nenhum Orçamento protocolado pelo Governo para análise no momento.
                          </div>
                        ) : (
                          <>
                            <select
                              required
                              value={modalBudgetId || budgets[0]?.id || ''}
                              onChange={(e) => setModalBudgetId(e.target.value)}
                              className="w-full px-3 py-2 rounded-xl border border-white/15 bg-[#121F46] text-white"
                            >
                              {budgets.map((b) => (
                                <option key={b.id} value={b.id}>
                                  {b.title} ({formatGBP(b.totalGBP)})
                                </option>
                              ))}
                            </select>
                            <select
                              value={modalBudgetVerdict}
                              onChange={(e) => setModalBudgetVerdict(e.target.value as BudgetAuditOpinion['verdict'])}
                              className="w-full px-3 py-2 rounded-xl border border-white/15 bg-[#121F46] text-white"
                            >
                              <option value="favorable">Regular (Parecer Favorável)</option>
                              <option value="reservations">Com Ressalvas</option>
                              <option value="unfavorable">Irregular (Risco Fiscal / Contrário)</option>
                            </select>
                            <textarea
                              rows={3}
                              required
                              value={modalBudgetNote}
                              onChange={(e) => setModalBudgetNote(e.target.value)}
                              placeholder="Fundamentação técnica, receitas, metas fiscais e recomendações..."
                              className="w-full px-3 py-2 rounded-xl border border-white/15 bg-[#121F46] text-white"
                            />
                            <AttachmentPicker
                              compact
                              docUrl={modalBudgetDocUrl}
                              pdfName={modalBudgetPdfName}
                              pdfDataUrl={modalBudgetPdfDataUrl}
                              onChangeDocUrl={setModalBudgetDocUrl}
                              onChangePdf={(n, d) => {
                                setModalBudgetPdfName(n);
                                setModalBudgetPdfDataUrl(d);
                              }}
                              onError={onNotify}
                            />
                            <button
                              type="submit"
                              disabled={busy}
                              className="w-full py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white font-bold disabled:opacity-50"
                            >
                              Emitir Parecer Orçamentário
                            </button>
                          </>
                        )}
                      </form>
                    )}

                    {auditModal === 'audit_ministry' && (
                      <form onSubmit={handleCreateAudit} className="space-y-3">
                        <p className="text-[var(--ink-soft)] leading-relaxed">
                          Instaure auditoria técnica nas contas, despesas e contratos de um Ministério, Tesouro ou Licitação Pública.
                        </p>
                        <select
                          value={auditTargetType}
                          onChange={(e) => setAuditTargetType(e.target.value as 'ministry' | 'treasury' | 'tender')}
                          className="w-full px-3 py-2 rounded-xl border border-white/15 bg-[#121F46] text-white"
                        >
                          <option value="ministry">Secretaria de Estado (Ministério)</option>
                          <option value="treasury">Tesouro Real da União</option>
                          <option value="tender">Licitações &amp; Contratos Públicos</option>
                        </select>

                        {auditTargetType === 'ministry' ? (
                          <select
                            value={auditMinistryId}
                            onChange={(e) => {
                              setAuditMinistryId(e.target.value);
                              const found = UK_MINISTRIES.find((m) => m.id === e.target.value);
                              if (found) setAuditTargetLabel(found.department);
                            }}
                            className="w-full px-3 py-2 rounded-xl border border-white/15 bg-[#121F46] text-white"
                          >
                            {UK_MINISTRIES.map((m) => (
                              <option key={m.id} value={m.id}>{m.department}</option>
                            ))}
                          </select>
                        ) : (
                          <input
                            type="text"
                            required
                            value={auditTargetLabel}
                            onChange={(e) => setAuditTargetLabel(e.target.value)}
                            placeholder="Objeto auditado (ex.: Contrato / Tesouro)"
                            className="w-full px-3 py-2 rounded-xl border border-white/15 bg-[#121F46] text-white"
                          />
                        )}

                        <div className="grid grid-cols-2 gap-2">
                          <select
                            value={auditVerdict}
                            onChange={(e) => setAuditVerdict(e.target.value as 'regular' | 'reservations' | 'irregular')}
                            className="px-3 py-2 rounded-xl border border-white/15 bg-[#121F46] text-white"
                          >
                            <option value="regular">Contas Regulares</option>
                            <option value="reservations">Com Ressalvas</option>
                            <option value="irregular">Irregularidades Apontadas</option>
                          </select>
                          <input
                            type="number"
                            min={0}
                            value={auditAmount}
                            onChange={(e) => setAuditAmount(e.target.value)}
                            placeholder="Montante auditado (£)"
                            className="px-3 py-2 rounded-xl border border-white/15 bg-[#121F46] text-white font-mono-num"
                          />
                        </div>
                        <textarea
                          rows={3}
                          required
                          value={auditSummary}
                          onChange={(e) => setAuditSummary(e.target.value)}
                          placeholder="Achados técnicos da auditoria, contratos fiscalizados e recomendações..."
                          className="w-full px-3 py-2 rounded-xl border border-white/15 bg-[#121F46] text-white"
                        />
                        <AttachmentPicker
                          compact
                          docUrl={auditDocUrl}
                          pdfName={auditPdfName}
                          pdfDataUrl={auditPdfDataUrl}
                          onChangeDocUrl={setAuditDocUrl}
                          onChangePdf={(n, d) => {
                            setAuditPdfName(n);
                            setAuditPdfDataUrl(d);
                          }}
                          onError={onNotify}
                        />
                        <button
                          type="submit"
                          disabled={busy}
                          className="w-full py-2.5 rounded-xl bg-sky-600 hover:bg-sky-500 text-white font-bold disabled:opacity-50"
                        >
                          Publicar Relatório de Auditoria
                        </button>
                      </form>
                    )}

                    {auditModal === 'report_irregularity' && (
                      <form onSubmit={handleReportIrregularity} className="space-y-3">
                        <p className="text-[var(--ink-soft)] leading-relaxed">
                          Encaminha relatório formal de desvio, rombo fiscal ou improbidade administrativa diretamente para a <strong>Promotoria da Coroa</strong> e para a <strong>Suprema Corte</strong>.
                        </p>
                        <input
                          type="text"
                          required
                          value={irregTitle}
                          onChange={(e) => setIrregTitle(e.target.value)}
                          placeholder="Título da irregularidade (ex.: Desvio em Contrato Ministerial)"
                          className="w-full px-3 py-2 rounded-xl border border-white/15 bg-[#121F46] text-white"
                        />
                        <select
                          value={irregTargetUid}
                          onChange={(e) => {
                            const uid = e.target.value;
                            setIrregTargetUid(uid);
                            const c = citizens.find((x) => x.userId === uid);
                            if (c) setIrregTargetName(c.politicalName);
                          }}
                          className="w-full px-3 py-2 rounded-xl border border-white/15 bg-[#121F46] text-white"
                        >
                          <option value="">Autoridade / Gestor responsável (opcional)...</option>
                          {nonRoyaltyCitizens.map((c) => (
                            <option key={c.userId} value={c.userId}>
                              {c.politicalName}
                            </option>
                          ))}
                        </select>
                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                          <input
                            type="text"
                            required
                            value={irregTargetName}
                            onChange={(e) => setIrregTargetName(e.target.value)}
                            placeholder="Órgão ou autoridade apontada"
                            className="px-3 py-2 rounded-xl border border-white/15 bg-[#121F46] text-white"
                          />
                          <input
                            type="number"
                            min={0}
                            value={irregAmount}
                            onChange={(e) => setIrregAmount(e.target.value)}
                            placeholder="Valor do dano/rombo (£)"
                            className="px-3 py-2 rounded-xl border border-white/15 bg-[#121F46] text-white font-mono-num"
                          />
                        </div>
                        <textarea
                          rows={3}
                          required
                          value={irregSummary}
                          onChange={(e) => setIrregSummary(e.target.value)}
                          placeholder="Descreva os indícios de desvio, rombo fiscal ou improbidade..."
                          className="w-full px-3 py-2 rounded-xl border border-white/15 bg-[#121F46] text-white"
                        />
                        <AttachmentPicker
                          compact
                          docUrl={irregDocUrl}
                          pdfName={irregPdfName}
                          pdfDataUrl={irregPdfDataUrl}
                          onChangeDocUrl={setIrregDocUrl}
                          onChangePdf={(n, d) => {
                            setIrregPdfName(n);
                            setIrregPdfDataUrl(d);
                          }}
                          onError={onNotify}
                        />
                        <button
                          type="submit"
                          disabled={busy}
                          className="w-full py-2.5 rounded-xl bg-rose-600 hover:bg-rose-500 text-white font-bold disabled:opacity-50"
                        >
                          Enviar à Promotoria da Coroa e Suprema Corte
                        </button>
                      </form>
                    )}
                  </>
                )}
              </div>
            </div>
          )}
        </div>
      )}

      {/* 6. ORDEM DOS ADVOGADOS DO REINO UNIDO */}
      {organTab === 'bar_association' && (
        <div className="space-y-4">
          <InstitutionBanner
            src={UK_ASSETS.barAssociation}
            alt="Ordem dos Advogados do Reino Unido"
            subtitle="Advocacia Britânica · Registro Profissional &amp; Exame da Ordem"
            title="Ordem dos Advogados do Reino Unido"
          />

          {/* A. Barra de Ícones de Ação Rápida (3 botões nivelados no topo) */}
          <div className="grid grid-cols-3 gap-2.5 items-stretch">
            {[
              {
                id: 'create_exam' as const,
                label: 'Convocar Exame da Ordem',
                icon: Award,
                iconColor: 'text-amber-300',
                bgTint: 'bg-amber-500/15',
                borderHover: 'hover:border-amber-400/60',
                locked: !canManageBarExamsOrEthics,
              },
              {
                id: 'ethics' as const,
                label: 'Tribunal de Ética',
                icon: Scale,
                iconColor: 'text-rose-300',
                bgTint: 'bg-rose-500/15',
                borderHover: 'hover:border-rose-400/60',
                locked: !canManageBarExamsOrEthics,
              },
              {
                id: 'note' as const,
                label: 'Nota Institucional',
                icon: ScrollText,
                iconColor: 'text-sky-300',
                bgTint: 'bg-sky-500/15',
                borderHover: 'hover:border-sky-400/60',
                locked: !isBarPresident,
              },
            ].map((action) => {
              const Icon = action.icon;
              const isOpen = barModal === action.id;
              return (
                <button
                  key={action.id}
                  type="button"
                  onClick={() => {
                    if (action.id === 'ethics' && !ethicsTargetUid && registeredBarLawyers[0]?.userId) {
                      setEthicsTargetUid(registeredBarLawyers[0].userId);
                    }
                    setBarModal(action.id);
                  }}
                  className={`relative h-full min-h-[96px] flex flex-col items-center justify-start gap-2 px-2 py-3 rounded-2xl border text-center transition-all ${
                    isOpen
                      ? 'bg-[#172554] border-[#d4af37] shadow-[0_0_0_1px_rgba(212,175,55,0.45)]'
                      : `bg-[#172554]/90 border-[#1e3560] hover:bg-[#172554]/80 ${action.borderHover}`
                  }`}
                >
                  {action.locked && (
                    <span className="absolute top-1.5 right-1.5 inline-flex items-center gap-0.5 text-[9px] font-bold text-slate-400">
                      <Lock className="w-2.5 h-2.5" />
                    </span>
                  )}
                  <div className={`w-9 h-9 rounded-xl flex items-center justify-center shrink-0 ${action.bgTint}`}>
                    <Icon className={`w-4 h-4 ${action.iconColor}`} />
                  </div>
                  <span className="text-[10.5px] sm:text-[11px] font-bold leading-tight text-slate-100 flex-1 flex items-center justify-center">
                    {action.label}
                  </span>
                </button>
              );
            })}
          </div>

          {/* B. 3 Subabas Curtas */}
          <div className="grid grid-cols-3 gap-1.5 p-1.5 rounded-2xl bg-[#172554]/90 border border-blue-400/20">
            {[
              {
                id: 'diretoria' as const,
                label: 'Diretoria',
                icon: Briefcase,
                iconColor: 'text-amber-400',
              },
              {
                id: 'exame' as const,
                label: 'Exame',
                icon: Award,
                iconColor: 'text-sky-400',
              },
              {
                id: 'inscritos' as const,
                label: `Inscritos (${registeredBarLawyers.length})`,
                icon: Users,
                iconColor: 'text-emerald-400',
              },
            ].map((tab) => {
              const Icon = tab.icon;
              const active = barSubTab === tab.id;
              return (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setBarSubTab(tab.id)}
                  className={`min-w-0 inline-flex items-center justify-center gap-1.5 px-2 py-2 rounded-xl text-[11px] sm:text-xs font-bold whitespace-nowrap transition-all border ${
                    active
                      ? 'bg-[#172554] border-[#d4af37] text-[#f2d388] shadow-xs'
                      : 'bg-transparent border-transparent text-slate-300 hover:text-white hover:bg-white/5'
                  }`}
                >
                  <Icon className={`w-3.5 h-3.5 shrink-0 ${active ? 'text-[#d4af37]' : tab.iconColor}`} />
                  <span className="truncate">{tab.label}</span>
                </button>
              );
            })}
          </div>

          {/* SUBABA 1: DIRETORIA */}
          {barSubTab === 'diretoria' && (
            <div className="space-y-4">
              {(() => {
                const barPres = world.barPresidentId
                  ? citizens.find((c) => c.userId === world.barPresidentId)
                  : undefined;
                const barVice = world.barVicePresidentId
                  ? citizens.find((c) => c.userId === world.barVicePresidentId)
                  : undefined;

                return (
                  <>
                    <div className="bg-[var(--card)] border border-[var(--line)] rounded-2xl p-5 space-y-3">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div>
                          <h3 className="font-display text-base font-bold">
                            Presidência &amp; Vice-Presidência da Ordem dos Advogados do Reino Unido
                          </h3>
                          <p className="text-xs text-[var(--ink-soft)]">
                            Diretoria corporativa e suprapartidária responsável pelas prerrogativas da advocacia e pelo Exame da Ordem.
                          </p>
                        </div>
                        <span className="px-2.5 py-1 rounded-lg bg-amber-500/15 border border-amber-400/30 text-amber-300 text-xs font-bold font-mono-num">
                          {activeBarLawyers.length} ativo(s) · {registeredBarLawyers.length} inscrito(s)
                        </span>
                      </div>

                      <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                        {[
                          {
                            role: 'president' as const,
                            title: 'Presidente da Ordem dos Advogados',
                            uid: world.barPresidentId,
                            name: barPres?.politicalName || world.barPresidentName,
                            cit: barPres,
                          },
                          {
                            role: 'vice' as const,
                            title: 'Vice-Presidente da Ordem dos Advogados',
                            uid: world.barVicePresidentId,
                            name: barVice?.politicalName || world.barVicePresidentName,
                            cit: barVice,
                          },
                        ].map((slot) => (
                          <div
                            key={slot.role}
                            className="p-3.5 rounded-xl bg-amber-500/10 border border-amber-400/35 space-y-2"
                          >
                            <div className="flex items-center gap-3">
                              {slot.cit ? (
                                renderCitAvatar(slot.cit, 'md')
                              ) : (
                                <div className="w-10 h-10 rounded-full bg-[var(--paper)] border border-amber-400/30 flex items-center justify-center text-amber-300">
                                  <Briefcase className="w-4 h-4" />
                                </div>
                              )}
                              <div className="min-w-0">
                                <div className="text-[10px] font-bold uppercase tracking-wider text-amber-300">
                                  {slot.title}
                                </div>
                                <div className="text-sm font-bold text-white truncate">
                                  {slot.name || 'Cargo Vago'}
                                </div>
                                <div className="text-[11px] text-[var(--ink-soft)]">
                                  Ordem dos Advogados · Registro Suprapartidário
                                </div>
                              </div>
                            </div>

                            {!slot.uid && meHasActiveBar && !isRoyalAdmin && (
                              <button
                                type="button"
                                disabled={busy}
                                onClick={() => handleLeadershipAction('barAssociation', slot.role)}
                                className="w-full py-1.5 rounded-lg bg-amber-400 hover:bg-amber-300 text-slate-950 text-xs font-bold disabled:opacity-50"
                              >
                                Assumir {slot.role === 'president' ? 'Presidência' : 'Vice-Presidência'}
                              </button>
                            )}
                            {canNominate && activeBarLawyers.length > 0 && (
                              <select
                                value={slot.uid || ''}
                                disabled={busy}
                                onChange={(e) =>
                                  handleLeadershipAction('barAssociation', slot.role, e.target.value || null)
                                }
                                className="w-full px-2.5 py-1.5 rounded-lg border border-[var(--line)] bg-[var(--paper)] text-xs"
                              >
                                <option value="">{slot.uid ? 'Desocupar cargo...' : 'Designar advogado(a)...'}</option>
                                {activeBarLawyers.map((law) => (
                                  <option key={law.userId} value={law.userId}>
                                    {law.politicalName}
                                  </option>
                                ))}
                              </select>
                            )}
                          </div>
                        ))}
                      </div>
                    </div>

                    <InstitutionInternalElectionBanner
                      institutionKeys={['bar_association_leadership']}
                      world={world}
                      me={me}
                      citizens={citizens}
                      internalElections={internalElections}
                      isRoyalAdmin={isRoyalAdmin}
                      sessionToken={sessionToken}
                      onSnapshot={onSnapshot}
                      onNotify={onNotify}
                    />
                  </>
                );
              })()}

              {/* Notas Institucionais e Julgados do Tribunal de Ética */}
              <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
                <div className="bg-[var(--card)] border border-[var(--line)] rounded-2xl p-5 space-y-3">
                  <div className="flex items-center gap-2">
                    <ScrollText className="w-4 h-4 text-sky-300" />
                    <h3 className="font-display text-base font-bold">
                      Notas Institucionais &amp; Pareceres ({barNotes.length})
                    </h3>
                  </div>
                  {barNotes.length === 0 ? (
                    <p className="text-xs text-[var(--ink-soft)]">
                      Nenhuma nota institucional publicada pela Presidência da Ordem até o momento.
                    </p>
                  ) : (
                    <div className="space-y-2.5 max-h-[360px] overflow-y-auto pr-1">
                      {barNotes.map((note) => (
                        <div key={note.id} className="p-3.5 rounded-xl bg-[var(--paper)] border border-[var(--line)] space-y-1.5 text-xs">
                          <div className="flex flex-wrap items-center justify-between gap-2">
                            <span className="font-mono-num font-bold text-sky-300">{note.number}</span>
                            <span className="text-[11px] text-[var(--ink-soft)]">
                              {new Date(note.createdAt).toLocaleDateString('pt-BR')}
                            </span>
                          </div>
                          <div className="font-bold text-white text-sm">{note.title}</div>
                          <p className="text-[var(--ink-soft)] leading-relaxed whitespace-pre-line">{note.body}</p>
                          <div className="text-[11px] text-amber-200/90">
                            Assinatura: <strong>{note.authorName}</strong> · Presidência da Ordem
                          </div>
                          <AttachmentBadges docUrl={note.docUrl} pdfName={note.pdfName} pdfDataUrl={note.pdfDataUrl} />
                        </div>
                      ))}
                    </div>
                  )}
                </div>

                <div className="bg-[var(--card)] border border-[var(--line)] rounded-2xl p-5 space-y-3">
                  <div className="flex items-center gap-2">
                    <Scale className="w-4 h-4 text-rose-300" />
                    <h3 className="font-display text-base font-bold">
                      Tribunal de Ética &amp; Disciplina ({barEthicsCases.length})
                    </h3>
                  </div>
                  {barEthicsCases.length === 0 ? (
                    <p className="text-xs text-[var(--ink-soft)]">
                      Nenhum julgamento disciplinar registrado no Tribunal de Ética da Ordem.
                    </p>
                  ) : (
                    <div className="space-y-2.5 max-h-[360px] overflow-y-auto pr-1">
                      {barEthicsCases.map((ec) => {
                        const badge =
                          ec.penalty === 'revoked'
                            ? { cls: 'bg-rose-600 text-white', label: 'Cassação' }
                            : ec.penalty === 'suspended'
                            ? { cls: 'bg-amber-500 text-slate-950', label: `Suspensão (${ec.suspendedDays || 7}d)` }
                            : ec.penalty === 'acquitted'
                            ? { cls: 'bg-emerald-600 text-white', label: 'Reabilitação / Absolvição' }
                            : { cls: 'bg-sky-600 text-white', label: 'Advertência' };
                        return (
                          <div key={ec.id} className="p-3.5 rounded-xl bg-[var(--paper)] border border-[var(--line)] space-y-1.5 text-xs">
                            <div className="flex flex-wrap items-center justify-between gap-2">
                              <span className="font-mono-num font-bold text-[#F5D77A]">
                                {ec.number} · {ec.targetName}
                              </span>
                              <span className={`px-2 py-0.5 rounded text-[10px] font-bold uppercase ${badge.cls}`}>
                                {badge.label}
                              </span>
                            </div>
                            <div className="font-bold text-white">{ec.infractionTitle}</div>
                            <p className="text-[var(--ink-soft)]">{ec.decisionNote}</p>
                            <div className="text-[11px] text-[var(--ink-soft)]">
                              Registro: <span className="font-mono-num">{ec.targetRegCode}</span> · Relatoria: {ec.decidedByName}
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  )}
                </div>
              </div>
            </div>
          )}

          {/* SUBABA 2: EXAME */}
          {barSubTab === 'exame' && (
            <BarExamPanel
              world={world}
              me={me}
              barExams={barExams}
              notaryDocs={notaryDocs}
              isRoyalAdmin={isRoyalAdmin}
              sessionToken={sessionToken}
              onSnapshot={onSnapshot}
              onNotify={onNotify}
              hideBuilderButton
            />
          )}

          {/* SUBABA 3: INSCRITOS */}
          {barSubTab === 'inscritos' && (
            <div className="bg-[var(--card)] border border-[var(--line)] rounded-2xl p-5 space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <h3 className="font-display text-lg font-bold">
                    Quadro Oficial de Advogados Habilitados ({registeredBarLawyers.length})
                  </h3>
                  <p className="text-xs text-[var(--ink-soft)]">
                    Carteiras da Ordem emitidas pelo Exame da Ordem, com status disciplinar em tempo real (Ativo, Suspenso ou Cassado).
                  </p>
                </div>
              </div>
              {registeredBarLawyers.length === 0 ? (
                <div className="p-4 rounded-xl bg-[var(--paper)] border border-[var(--line)] text-xs text-[var(--ink-soft)]">
                  Nenhum(a) advogado(a) habilitado(a) ainda. Realize o Exame da Ordem na subaba Exame para inaugurar o quadro.
                </div>
              ) : (
                <div className="grid grid-cols-1 lg:grid-cols-2 gap-4 max-h-[680px] overflow-y-auto pr-1">
                  {registeredBarLawyers.map((law) => {
                    const roleLabel =
                      world.barPresidentId === law.userId
                        ? 'Presidente da Ordem dos Advogados'
                        : world.barVicePresidentId === law.userId
                        ? 'Vice-Presidente da Ordem dos Advogados'
                        : 'Advogado(a) Habilitado(a)';
                    const barStatus = getCitizenBarStatus(law, world, undefined, barExams);
                    const openEthicsForLawyer = (penalty: BarEthicsPenalty) => {
                      setEthicsTargetUid(law.userId);
                      setEthicsPenalty(penalty);
                      setBarModal('ethics');
                    };
                    const canSignLawyerCard = world.barPresidentId === me.userId && !law.barLicenseSignedBy;
                    return (
                      <div key={law.userId} className="space-y-2">
                        <BarLicenseCard
                          citizen={law}
                          registeredLawyers={registeredBarLawyers}
                          roleTitle={roleLabel}
                          barStatus={barStatus}
                          barExams={barExams}
                          notaryDocs={notaryDocs}
                          canSign={canSignLawyerCard}
                          signing={signingBarUid === law.userId}
                          showInlineSignButton={false}
                          onSign={() => handleSignBarLicense(law.userId)}
                        />
                        {(canManageBarExamsOrEthics || canSignLawyerCard) && (
                          <div className="flex flex-wrap items-center gap-2 pt-0.5">
                            {canSignLawyerCard && (
                              <button
                                type="button"
                                disabled={signingBarUid === law.userId}
                                onClick={() => handleSignBarLicense(law.userId)}
                                className="px-3 py-1.5 rounded-xl bg-[#D4AF37] hover:bg-[#E8C966] disabled:opacity-50 text-[#101B3D] text-[11px] font-bold inline-flex items-center gap-1.5 shadow-sm transition-colors"
                              >
                                <PenLine className="w-3.5 h-3.5" />
                                <span>{signingBarUid === law.userId ? 'Assinando...' : 'Assinar Carteira'}</span>
                              </button>
                            )}
                            {canManageBarExamsOrEthics && (
                              <>
                                <button
                                  type="button"
                                  onClick={() =>
                                    openEthicsForLawyer(barStatus.status === 'active' ? 'warning' : 'acquitted')
                                  }
                                  className="px-3 py-1.5 rounded-xl bg-[#121F46] hover:bg-white/10 border border-[#D4AF37]/35 text-[11px] font-bold text-[#F5D77A] inline-flex items-center gap-1.5 transition-colors"
                                >
                                  <Scale className="w-3.5 h-3.5" />
                                  <span>Tribunal de Ética</span>
                                </button>
                                {barStatus.status === 'active' ? (
                                  <>
                                    <button
                                      type="button"
                                      onClick={() => openEthicsForLawyer('suspended')}
                                      className="px-3 py-1.5 rounded-xl bg-amber-500/15 hover:bg-amber-500/25 border border-amber-400/40 text-[11px] font-bold text-amber-200 transition-colors"
                                    >
                                      Suspender
                                    </button>
                                    <button
                                      type="button"
                                      onClick={() => openEthicsForLawyer('revoked')}
                                      className="px-3 py-1.5 rounded-xl bg-rose-500/15 hover:bg-rose-500/25 border border-rose-400/40 text-[11px] font-bold text-rose-200 transition-colors"
                                    >
                                      Cassar
                                    </button>
                                  </>
                                ) : (
                                  <button
                                    type="button"
                                    onClick={() => openEthicsForLawyer('acquitted')}
                                    className="px-3 py-1.5 rounded-xl bg-emerald-500/15 hover:bg-emerald-500/25 border border-emerald-400/40 text-[11px] font-bold text-emerald-200 transition-colors"
                                  >
                                    Reabilitar
                                  </button>
                                )}
                              </>
                            )}
                          </div>
                        )}
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          )}

          {/* MODAL 1: CONVOCAR EXAME DA ORDEM */}
          <BarExamBuilderModal
            open={barModal === 'create_exam'}
            canManageExams={canManageBarExamsOrEthics}
            sessionToken={sessionToken}
            onClose={() => setBarModal(null)}
            onCreated={() => setBarSubTab('exame')}
            onSnapshot={onSnapshot}
            onNotify={onNotify}
          />

          {/* MODAL 2: TRIBUNAL DE ÉTICA */}
          {barModal === 'ethics' && (
            <div
              className="fixed inset-0 z-50 bg-[#0F1A3B]/75 backdrop-blur-sm flex items-center justify-center p-3 sm:p-5"
              onClick={() => setBarModal(null)}
            >
              <div
                className="w-full max-w-lg max-h-[90vh] overflow-y-auto rounded-2xl bg-[#121F46] border border-[#d4af37]/50 shadow-2xl p-5 space-y-4 text-xs text-white"
                onClick={(e) => e.stopPropagation()}
              >
                <div className="flex items-center justify-between gap-3 border-b border-white/10 pb-3">
                  <div className="flex items-center gap-2">
                    <Scale className="w-5 h-5 text-rose-300" />
                    <h3 className="font-display text-base font-bold text-[#F5D77A]">
                      Tribunal de Ética da Ordem dos Advogados
                    </h3>
                  </div>
                  <button
                    type="button"
                    onClick={() => setBarModal(null)}
                    className="p-1.5 rounded-lg bg-white/5 hover:bg-white/15 text-slate-300"
                  >
                    <X className="w-4 h-4" />
                  </button>
                </div>

                {!canManageBarExamsOrEthics ? (
                  <div className="p-4 rounded-xl bg-[#121F46] border border-white/10 text-slate-300 flex items-center gap-2">
                    <Lock className="w-4 h-4 text-[#D4AF37] shrink-0" />
                    <span>Exclusivo para a Presidência da Ordem dos Advogados ou a Administradora.</span>
                  </div>
                ) : registeredBarLawyers.length === 0 ? (
                  <div className="p-4 rounded-xl bg-[#121F46] border border-white/10 text-slate-300">
                    Nenhum(a) advogado(a) inscrito(a) no Quadro Oficial para julgamento ético.
                  </div>
                ) : (
                  <form onSubmit={handleJudgeBarEthics} className="space-y-3">
                    <p className="text-[var(--ink-soft)] leading-relaxed">
                      Julgue infrações disciplinares de advogados inscritos. Suspensões e cassações bloqueiam imediatamente a atuação em cortes e escritórios de advocacia.
                    </p>
                    <select
                      required
                      value={ethicsTargetUid || registeredBarLawyers[0]?.userId || ''}
                      onChange={(e) => setEthicsTargetUid(e.target.value)}
                      className="w-full px-3 py-2 rounded-xl border border-white/15 bg-[#121F46] text-white"
                    >
                      {registeredBarLawyers.map((law) => {
                        const st = getCitizenBarStatus(law, world);
                        return (
                          <option key={law.userId} value={law.userId}>
                            {law.politicalName} ({st.regCode} · {st.statusLabel})
                          </option>
                        );
                      })}
                    </select>
                    <input
                      type="text"
                      required
                      value={ethicsInfraction}
                      onChange={(e) => setEthicsInfraction(e.target.value)}
                      placeholder="Infração ética apontada (ex.: Quebra de sigilo / Patrocínio infiel)"
                      className="w-full px-3 py-2 rounded-xl border border-white/15 bg-[#121F46] text-white"
                    />
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                      <select
                        value={ethicsPenalty}
                        onChange={(e) => setEthicsPenalty(e.target.value as BarEthicsPenalty)}
                        className="px-3 py-2 rounded-xl border border-white/15 bg-[#121F46] text-white"
                      >
                        <option value="warning">Advertência</option>
                        <option value="suspended">Suspensão Temporária</option>
                        <option value="revoked">Cassação da Carteira da Ordem</option>
                        <option value="acquitted">Reabilitação / Absolvição</option>
                      </select>
                      {ethicsPenalty === 'suspended' && (
                        <input
                          type="number"
                          min={1}
                          max={365}
                          value={ethicsDays}
                          onChange={(e) => setEthicsDays(e.target.value)}
                          placeholder="Dias de suspensão"
                          className="px-3 py-2 rounded-xl border border-white/15 bg-[#121F46] text-white font-mono-num"
                        />
                      )}
                    </div>
                    <textarea
                      rows={2}
                      value={ethicsSummary}
                      onChange={(e) => setEthicsSummary(e.target.value)}
                      placeholder="Relato dos fatos e provas éticas (opcional)..."
                      className="w-full px-3 py-2 rounded-xl border border-white/15 bg-[#121F46] text-white"
                    />
                    <textarea
                      rows={3}
                      required
                      value={ethicsDecisionNote}
                      onChange={(e) => setEthicsDecisionNote(e.target.value)}
                      placeholder="Fundamentação do acórdão do Tribunal de Ética..."
                      className="w-full px-3 py-2 rounded-xl border border-white/15 bg-[#121F46] text-white"
                    />
                    <button
                      type="submit"
                      disabled={busy}
                      className="w-full py-2.5 rounded-xl bg-rose-600 hover:bg-rose-500 text-white font-bold disabled:opacity-50"
                    >
                      Proferir Decisão Disciplinar
                    </button>
                  </form>
                )}
              </div>
            </div>
          )}

          {/* MODAL 3: NOTA INSTITUCIONAL (Restrito à Presidência da Ordem) */}
          {barModal === 'note' && (
            <div
              className="fixed inset-0 z-50 bg-[#0F1A3B]/75 backdrop-blur-sm flex items-center justify-center p-3 sm:p-5"
              onClick={() => setBarModal(null)}
            >
              <div
                className="w-full max-w-lg max-h-[90vh] overflow-y-auto rounded-2xl bg-[#121F46] border border-[#d4af37]/50 shadow-2xl p-5 space-y-4 text-xs text-white"
                onClick={(e) => e.stopPropagation()}
              >
                <div className="flex items-center justify-between gap-3 border-b border-white/10 pb-3">
                  <div className="flex items-center gap-2">
                    <ScrollText className="w-5 h-5 text-sky-300" />
                    <h3 className="font-display text-base font-bold text-[#F5D77A]">
                      Nota Institucional da Ordem
                    </h3>
                  </div>
                  <button
                    type="button"
                    onClick={() => setBarModal(null)}
                    className="p-1.5 rounded-lg bg-white/5 hover:bg-white/15 text-slate-300"
                  >
                    <X className="w-4 h-4" />
                  </button>
                </div>

                {!isBarPresident ? (
                  <div className="p-4 rounded-xl bg-[#121F46] border border-white/10 text-slate-300 flex items-center gap-2">
                    <Lock className="w-4 h-4 text-[#D4AF37] shrink-0" />
                    <span>Restrito à Presidência da Ordem dos Advogados em exercício.</span>
                  </div>
                ) : (
                  <form onSubmit={handlePublishBarNote} className="space-y-3">
                    <p className="text-[var(--ink-soft)] leading-relaxed">
                      Publique notas oficiais e pareceres jurídicos da Ordem dos Advogados na defesa da Constituição e das prerrogativas da advocacia.
                    </p>
                    <input
                      type="text"
                      required
                      value={barNoteTitle}
                      onChange={(e) => setBarNoteTitle(e.target.value)}
                      placeholder="Título oficial da Nota ou Parecer Jurídico"
                      className="w-full px-3 py-2 rounded-xl border border-white/15 bg-[#121F46] text-white"
                    />
                    <textarea
                      rows={5}
                      required
                      value={barNoteBody}
                      onChange={(e) => setBarNoteBody(e.target.value)}
                      placeholder="Texto integral da manifestação oficial da Ordem dos Advogados do Reino Unido..."
                      className="w-full px-3 py-2 rounded-xl border border-white/15 bg-[#121F46] text-white"
                    />
                    <AttachmentPicker
                      compact
                      docUrl={barNoteDocUrl}
                      pdfName={barNotePdfName}
                      pdfDataUrl={barNotePdfDataUrl}
                      onChangeDocUrl={setBarNoteDocUrl}
                      onChangePdf={(n, d) => {
                        setBarNotePdfName(n);
                        setBarNotePdfDataUrl(d);
                      }}
                      onError={onNotify}
                    />
                    <button
                      type="submit"
                      disabled={busy}
                      className="w-full py-2.5 rounded-xl bg-[#d4af37] hover:bg-[#f5d77a] text-[#071124] font-bold disabled:opacity-50"
                    >
                      Publicar Nota Institucional
                    </button>
                  </form>
                )}
              </div>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
