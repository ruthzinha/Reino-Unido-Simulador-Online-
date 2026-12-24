import React, { useState } from 'react';
import { HmPrisonPanel } from './HmPrisonPanel';
import {
  Award,
  Briefcase,
  CalendarClock,
  CheckCircle2,
  FileText,
  Gavel,
  Lock,
  Pencil,
  Scale,
  ScrollText,
  Shield,
  Users,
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
  Bill,
  BudgetAuditOpinion,
  Citizen,
  CourtCase,
  Election,
  ElectionCandidate,
  ElectionOffice,
  GameSnapshot,
  GazetteEntry,
  InternalElection,
  SabatinaEntry,
  SeatHolder,
  WorldState,
} from '../../types/game';
import {
  addPoliceInquiryNote,
  advanceElectionPhase,
  claimOrAssignOrganLeadership,
  createAuditReport,
  createElection,
  decideCpsComplaint,
  fileCourtCase,
  judgeElectionCandidate,
  nominateSabatina,
  openPoliceInquiry,
  passBarExam,
  publishGazette,
  representCourtCase,
  reviewBudgetByAudit,
  ruleCourtCase,
  submitCpsComplaint,
  supremeCourtAnnulLaw,
  supremeCourtRevokeMandate,
  updateElectionCalendar,
  voteSabatina,
} from '../../services/worldService';
import { getCitizenOffices } from '../../utils/citizenOffices';
import { getSabatinaDiplomaRequirement, hasRequiredUniversityDiploma } from '../../utils/universityHelpers';
import { formatDateTimePtBR, getPrisonReasonText, isCitizenCurrentlyImprisoned } from '../../utils/moderation';
import { AttachmentBadges, AttachmentPicker } from '../AttachmentControls';
import { InstitutionInternalElectionBanner } from '../InternalElectionPanel';
import { LiveSessionPanel } from '../LiveSessionPanel';
import { BarLicenseCard } from '../BarLicenseCard';
import { BarExamPanel } from '../BarExamPanel';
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

const SELECTABLE_OFFICES: Array<{ value: ElectionOffice; label: string }> = [
  { value: 'commons_mps', label: 'Casa dos Comuns (Casa Baixa)' },
  { value: 'lords_peers', label: 'Casa dos Lordes' },
  { value: 'pm_commons', label: 'Primeiro-Ministro (10 Downing Street)' },
  { value: 'fm_scotland', label: 'Parlamento da Escócia (Edimburgo)' },
  { value: 'fm_wales', label: 'Parlamento do País de Gales (Cardiff)' },
  { value: 'fm_ni', label: 'Parlamento / Assembleia da Irlanda do Norte (Belfast)' },
];

const OFFICE_LABELS: Partial<Record<ElectionOffice, string>> = {
  commons_mps: 'Casa dos Comuns (Casa Baixa)',
  lords_peers: 'Casa dos Lordes',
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
  isRoyalAdmin,
  sessionToken,
  seasonMode,
  courtGift,
  todayClaimKeys,
  onClaimGift,
  onSnapshot,
  onNotify,
}: JudiciaryOrgansPanelProps) {
  const [organTab, setOrganTab] = useState<OrganSubTab>(initialOrganTab || 'supreme_court');
  const [supremeSubTab, setSupremeSubTab] = useState<'membros' | 'plenario' | 'processos'>('membros');
  const [supremeModal, setSupremeModal] = useState<'file_case' | 'annul_law' | 'revoke_mandate' | null>(null);
  const [supremeCaseFilter, setSupremeCaseFilter] = useState<'all' | 'active' | 'ruled'>('all');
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
  const [policeSubTab, setPoliceSubTab] = useState<'inquiries' | 'prison'>('inquiries');

  // Comissão Eleitoral
  const [selectedElecId, setSelectedElecId] = useState<string>(elections[0]?.id || '');
  const [elecTitle, setElecTitle] = useState('Eleição Geral da Casa dos Comuns');
  const [elecOffice, setElecOffice] = useState<ElectionOffice>('commons_mps');
  const [elecScope, setElecScope] = useState<'uk' | NationId>('uk');
  const [candStart, setCandStart] = useState('');
  const [candEnd, setCandEnd] = useState('');
  const [campStart, setCampStart] = useState('');
  const [campEnd, setCampEnd] = useState('');
  const [voteStart, setVoteStart] = useState('');
  const [voteEnd, setVoteEnd] = useState('');
  const [editingCal, setEditingCal] = useState(false);
  const [editTitle, setEditTitle] = useState('');
  const [editCandStart, setEditCandStart] = useState('');
  const [editCandEnd, setEditCandEnd] = useState('');
  const [editCampStart, setEditCampStart] = useState('');
  const [editCampEnd, setEditCampEnd] = useState('');
  const [editVoteStart, setEditVoteStart] = useState('');
  const [editVoteEnd, setEditVoteEnd] = useState('');
  const [judgeReasons, setJudgeReasons] = useState<Record<string, string>>({});
  const [bulletinTitle, setBulletinTitle] = useState('');
  const [bulletinBody, setBulletinBody] = useState('');

  // Tribunal de Contas Nacional
  const [auditTargetType, setAuditTargetType] = useState<'ministry' | 'treasury' | 'tender'>('ministry');
  const [auditMinistryId, setAuditMinistryId] = useState(UK_MINISTRIES[0].id);
  const [auditTargetLabel, setAuditTargetLabel] = useState(UK_MINISTRIES[0].department);
  const [auditVerdict, setAuditVerdict] = useState<'regular' | 'reservations' | 'irregular'>('regular');
  const [auditAmount, setAuditAmount] = useState('');
  const [auditSummary, setAuditSummary] = useState('');
  const [auditDocUrl, setAuditDocUrl] = useState('');
  const [auditPdfName, setAuditPdfName] = useState('');
  const [auditPdfDataUrl, setAuditPdfDataUrl] = useState('');
  const [budgetOpinionVerdicts, setBudgetOpinionVerdicts] = useState<
    Record<string, BudgetAuditOpinion['verdict']>
  >({});
  const [budgetOpinionNotes, setBudgetOpinionNotes] = useState<Record<string, string>>({});

  const isPM = world.pmUserId === me.userId && !isRoyalAdmin;
  const canNominate = isPM || isRoyalAdmin;
  const nonRoyaltyCitizens = citizens.filter((c) => !c.isRoyalty);
  const isSupremeJudge =
    !isRoyalAdmin &&
    ((world.supremeCourt || []).some((s) => s.userId === me.userId) ||
      world.supremeCourtPresidentId === me.userId);
  const isCpsMember = !isRoyalAdmin && (world.cps || []).some((s) => s.userId === me.userId);
  const isPoliceMember =
    !isRoyalAdmin && (world.scotlandYard || []).some((s) => s.userId === me.userId);
  const isAuditMember =
    !isRoyalAdmin && (world.auditOffice || []).some((s) => s.userId === me.userId);
  const commissionMembers = world.electoralCommission || [];
  const isElectoralCommissioner =
    !isRoyalAdmin && commissionMembers.some((s) => s.userId === me.userId);
  const canManageElections =
    isElectoralCommissioner || (isRoyalAdmin && commissionMembers.length === 0);

  const visibleCourtCases = courtCases.filter((c) => !isLegacyRemovedCourtCase(c));
  const sanctionedBills = bills.filter((b) => b.status === 'royal_assent_granted');
  const activeDecrees = (world.decrees || []).filter((d) => !d.revoked);
  const activeElection = elections.find((e) => e.id === selectedElecId) || elections[0] || null;
  const commissionBulletin = gazette.filter((g) => g.type === 'electoral_commission');

  const cpsComplaints = world.cpsComplaints || [];
  const policeInquiries = world.policeInquiries || [];
  const auditReports = world.auditReports || [];
  const budgets = world.budgets || [];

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
        viceTitle: 'Vice-Controlador e Auditor-Geral',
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
            <h3 className="font-display text-base font-bold">Presidência, Composição & Vagas</h3>
            <span className="font-mono-num text-xs font-bold px-2.5 py-0.5 rounded bg-[var(--paper)] border border-[var(--line)] text-slate-200">
              {totalOccupied}/{cap} cadeiras ocupadas
            </span>
          </div>
          <p className="text-xs text-[var(--ink-soft)]">{desc}</p>
          <div className="w-full h-2 rounded-full bg-slate-900 border border-slate-700/60 overflow-hidden">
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
              <span className="font-mono-num text-[10px] text-slate-500">Cadeiras 3º a {cap}º</span>
            </div>

            <div className="space-y-2">
              {regularSlots.map((m, idx) => {
                const seatNumber = idx + 3;
                if (!m) {
                  return (
                    <div
                      key={`empty-${idx}`}
                      className="p-3 rounded-xl border border-slate-800 bg-slate-900/40 flex items-center justify-between gap-2.5 min-h-[58px]"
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
                    className="p-3 rounded-xl bg-slate-900/80 border border-slate-700/70 text-xs flex items-center justify-between gap-2.5 shadow-xs"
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
      onNotify('Denúncia protocolada junto à Promotoria da Coroa!');
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Erro ao enviar denúncia.');
    } finally {
      setBusy(false);
    }
  }

  async function handleDecideCps(
    complaintId: string,
    action: 'accept' | 'reject' | 'send_to_police' | 'indict'
  ) {
    const note = (cpsDecisionNotes[complaintId] || '').trim();
    if (action === 'reject' && note.length < 3) {
      onNotify('Informe uma justificativa oficial antes de recusar ou arquivar a denúncia.');
      return;
    }
    setBusy(true);
    try {
      const next = await decideCpsComplaint(complaintId, action, note, sessionToken);
      onSnapshot(next);
      setCpsDecisionNotes((p) => ({ ...p, [complaintId]: '' }));
      const msg =
        action === 'accept'
          ? 'Investigação aceita pela Promotoria da Coroa!'
          : action === 'reject'
          ? 'Denúncia recusada/arquivada com justificativa.'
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
  function startEditCalendar(el: Election) {
    setEditTitle(el.title);
    setEditCandStart(el.candidacyStart || '');
    setEditCandEnd(el.candidacyEnd || '');
    setEditCampStart(el.campaignStart || '');
    setEditCampEnd(el.campaignEnd || '');
    setEditVoteStart(el.votingStart || '');
    setEditVoteEnd(el.votingEnd || '');
    setEditingCal(true);
  }

  async function handleCreateElec(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    try {
      const next = await createElection(
        {
          title: elecTitle,
          office: elecOffice,
          nationScope: elecScope,
          candidacyStart: candStart.trim() || undefined,
          candidacyEnd: candEnd.trim() || undefined,
          campaignStart: campStart.trim() || undefined,
          campaignEnd: campEnd.trim() || undefined,
          votingStart: voteStart.trim() || undefined,
          votingEnd: voteEnd.trim() || undefined,
        },
        sessionToken
      );
      onSnapshot(next);
      if (next.elections?.[0]) setSelectedElecId(next.elections[0].id);
      onNotify('Eleição aberta e publicada no Boletim Oficial da Comissão Eleitoral!');
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Erro ao abrir eleição.');
    } finally {
      setBusy(false);
    }
  }

  async function handleSaveCal(e: React.FormEvent) {
    e.preventDefault();
    if (!activeElection) return;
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
      setEditingCal(false);
      onNotify('Calendário atualizado no Boletim Oficial!');
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Erro ao salvar calendário.');
    } finally {
      setBusy(false);
    }
  }

  async function handleJudgeCand(
    candidateUserId: string,
    decision: 'approved' | 'rejected' | 'revoked'
  ) {
    if (!activeElection) return;
    const reason = (judgeReasons[`${activeElection.id}_${candidateUserId}`] || '').trim();
    if ((decision === 'rejected' || decision === 'revoked') && reason.length < 3) {
      onNotify('Informe a justificativa oficial antes de indeferir ou cassar a candidatura.');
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
      setJudgeReasons((p) => ({ ...p, [`${activeElection.id}_${candidateUserId}`]: '' }));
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
      onNotify('Fase eleitoral avançada pela Comissão Eleitoral!');
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Erro ao avançar fase.');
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
      onNotify('Comunicado publicado no Boletim Oficial da Comissão Eleitoral!');
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Erro ao publicar boletim.');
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
      onNotify('Parecer técnico sobre o Orçamento emitido pelo Tribunal de Contas!');
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Erro ao emitir parecer orçamentário.');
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

            {/* A. 3 Ícones de Ação Rápida (abrem janela/modal ao clicar) */}
            <div className="grid grid-cols-3 gap-2.5">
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
                    className={`relative flex flex-col items-center justify-center gap-1.5 px-2 py-3 rounded-2xl border text-center transition-all ${
                      isOpen
                        ? 'bg-[#172554] border-[#d4af37] shadow-[0_0_0_1px_rgba(212,175,55,0.45)]'
                        : `bg-[#0f172a]/90 border-[#1e3560] hover:bg-[#172554]/80 ${action.borderHover}`
                    }`}
                  >
                    {action.badge && (
                      <span className="absolute top-1.5 right-1.5 inline-flex items-center gap-0.5 text-[9px] font-bold text-slate-400">
                        <Lock className="w-2.5 h-2.5" />
                      </span>
                    )}
                    <div className={`w-9 h-9 rounded-xl flex items-center justify-center ${action.bgTint}`}>
                      <Icon className={`w-4.5 h-4.5 ${action.iconColor}`} />
                    </div>
                    <span className="text-[10.5px] sm:text-[11px] font-bold leading-tight text-slate-100">
                      {action.label}
                    </span>
                  </button>
                );
              })}
            </div>

            {/* B. 3 Subabas da Suprema Corte */}
            <div className="flex flex-nowrap items-center gap-1.5 p-1.5 rounded-2xl bg-[#172554]/90 border border-blue-400/20 overflow-x-auto no-scrollbar">
              {[
                {
                  id: 'membros' as const,
                  label: 'Membros & Sabatina',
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
                    className={`flex-1 min-w-[110px] inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded-xl text-xs font-bold whitespace-nowrap transition-all border ${
                      active
                        ? 'bg-[#0f172a] border-[#d4af37] text-[#f2d388] shadow-xs'
                        : 'bg-transparent border-transparent text-slate-300 hover:text-white hover:bg-white/5'
                    }`}
                  >
                    <Icon className={`w-3.5 h-3.5 shrink-0 ${active ? 'text-[#d4af37]' : tab.iconColor}`} />
                    <span>{tab.label}</span>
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
                    : me.approvedBar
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

                          {me.approvedBar && !isRoyalAdmin && c.status !== 'ruled' && (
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
                className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/70 backdrop-blur-xs"
                onClick={() => setSupremeModal(null)}
              >
                <div
                  className="w-full max-w-lg max-h-[90vh] overflow-y-auto rounded-2xl bg-[#0f172a] border border-[#d4af37]/45 shadow-2xl p-5 space-y-4"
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
      {organTab === 'cps' && (
        <div className="space-y-5">
          <InstitutionBanner
            src={UK_ASSETS.crownProsecution}
            alt="Promotoria da Coroa do Reino Unido"
            subtitle="Ministério Público · Ação Penal & Legalidade"
            title="Promotoria da Coroa"
          />

          {renderOrganHeaderAndSabatina(
            'cps',
            world.cps || [],
            INSTITUTION_CAPACITIES.cps,
            false,
            'Recebe denúncias de cidadãos e relatórios da Polícia Metropolitana, decide pela abertura ou recusa de investigações e oferece denúncia criminal à Suprema Corte.'
          )}

          <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
            <form
              onSubmit={handleSubmitCpsComplaint}
              className="lg:col-span-5 bg-[var(--card)] border border-[var(--line)] rounded-2xl p-5 space-y-3 h-fit"
            >
              <h3 className="font-display text-lg font-bold">Apresentar Denúncia à Promotoria</h3>
              <p className="text-xs text-[var(--ink-soft)]">
                Qualquer cidadão habilitado pode protocolar notícia-crime ou representação com provas e documentos anexos para análise da Promotoria da Coroa.
              </p>
              {isRoyalAdmin ? (
                <p className="text-xs text-[var(--ink-soft)]">
                  A Família Real não protocola denúncias junto à Promotoria.
                </p>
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
                    className="w-full py-2.5 rounded-xl bg-rose-700 hover:bg-rose-600 text-white text-xs font-bold"
                  >
                    Protocolar Denúncia
                  </button>
                </>
              )}
            </form>

            <div className="lg:col-span-7 bg-[var(--card)] border border-[var(--line)] rounded-2xl p-5 space-y-3">
              <h3 className="font-display text-lg font-bold">
                Denúncias & Investigações na Promotoria ({cpsComplaints.length})
              </h3>
              {cpsComplaints.length === 0 ? (
                <p className="text-xs text-[var(--ink-soft)]">Nenhuma denúncia protocolada ainda.</p>
              ) : (
                <div className="space-y-3">
                  {cpsComplaints.map((comp) => {
                    const statusMap: Record<string, { label: string; cls: string }> = {
                      pending: { label: 'Aguardando Análise', cls: 'bg-sky-600 text-white' },
                      accepted: { label: 'Investigação Aceita', cls: 'bg-emerald-600 text-white' },
                      sent_to_police: { label: 'Encaminhada à Polícia', cls: 'bg-blue-600 text-white' },
                      indicted: { label: 'Denunciado à Suprema Corte', cls: 'bg-purple-700 text-white' },
                      rejected: { label: 'Recusada / Arquivada', cls: 'bg-rose-600 text-white' },
                    };
                    const meta = statusMap[comp.status] || statusMap.pending;
                    return (
                      <div key={comp.id} className="p-4 rounded-xl bg-[var(--paper)] border border-[var(--line)] space-y-2 text-xs">
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <span className="font-bold text-rose-300 font-mono-num">
                            {comp.number} · Alvo: {comp.targetName}
                          </span>
                          <span className={`px-2 py-0.5 rounded text-[10px] font-bold uppercase ${meta.cls}`}>
                            {meta.label}
                          </span>
                        </div>
                        <div className="font-bold text-sm">{comp.title}</div>
                        <p className="text-[var(--ink-soft)]">{comp.summary}</p>
                        <div className="text-[11px] text-[var(--ink-soft)]">
                          Representante: <strong>{comp.authorName}</strong>
                          {comp.decidedByName ? ` · Despacho (${comp.decidedByName}): ${comp.decisionNote || 'Registrado'}` : ''}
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
                                Denunciar na Suprema Corte
                              </button>
                              <button
                                type="button"
                                disabled={busy}
                                onClick={() => handleDecideCps(comp.id, 'reject')}
                                className="px-2.5 py-1.5 rounded-lg bg-rose-600 text-white font-bold"
                              >
                                Recusar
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
        </div>
      )}

      {/* 3. POLÍCIA METROPOLITANA */}
      {organTab === 'scotland_yard' && (
        <div className="space-y-5">
          {/* Sub-abas da Polícia Metropolitana */}
          <div className="flex flex-wrap items-center gap-2 p-2 rounded-2xl bg-[#0b1120] border border-[#d4af37]/30">
            <button
              type="button"
              onClick={() => setPoliceSubTab('inquiries')}
              className={`px-4 py-2 rounded-xl text-xs font-bold flex items-center gap-2 transition-all ${
                policeSubTab === 'inquiries'
                  ? 'bg-[#d4af37] text-[#0b1120] shadow-xs'
                  : 'text-slate-300 hover:text-white hover:bg-white/5'
              }`}
            >
              <Shield className="w-3.5 h-3.5" />
              <span>Inquéritos &amp; Operações</span>
            </button>
            <button
              type="button"
              onClick={() => setPoliceSubTab('prison')}
              className={`px-4 py-2 rounded-xl text-xs font-bold flex items-center gap-2 transition-all ${
                policeSubTab === 'prison'
                  ? 'bg-[#d4af37] text-[#0b1120] shadow-xs'
                  : 'text-slate-300 hover:text-white hover:bg-white/5'
              }`}
            >
              <Lock className="w-3.5 h-3.5" />
              <span>Penitenciária de Sua Majestade</span>
            </button>
          </div>

          {policeSubTab === 'prison' ? (
            <HmPrisonPanel
              me={me}
              citizens={citizens}
              canManagePrison={isRoyalAdmin || isPoliceMember || isSupremeJudge}
              onSnapshot={onSnapshot}
              onNotify={onNotify}
            />
          ) : (
            <>
          <InstitutionBanner
            src={UK_ASSETS.metropolitanPolice}
            alt="Polícia Metropolitana de Londres"
            subtitle="Segurança Pública · Inquéritos & Investigação"
            title="Polícia Metropolitana"
          />

          {renderOrganHeaderAndSabatina(
            'scotlandYard',
            world.scotlandYard || [],
            INSTITUTION_CAPACITIES.scotlandYard,
            false,
            'Instaura inquéritos policiais, realiza diligências investigativas contra jogadores suspeitos de ilícitos e remete o relatório conclusivo à Promotoria da Coroa.'
          )}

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
            </>
          )}
        </div>
      )}

      {/* 4. COMISSÃO ELEITORAL */}
      {organTab === 'electoral_commission' && (
        <div className="space-y-5">
          <InstitutionBanner
            src={UK_ASSETS.electoralCommission}
            alt="Comissão Eleitoral do Reino Unido"
            subtitle="Autoridade Eleitoral Independente · Calendário & Julgamento"
            title="Comissão Eleitoral do Reino Unido"
          />

          {renderOrganHeaderAndSabatina(
            'electoralCommission',
            commissionMembers,
            INSTITUTION_CAPACITIES.electoralCommission,
            true,
            'Convoca eleições, define e ajusta o calendário eleitoral, julga pedidos de registro de candidatura (Deferir, Indeferir ou Cassar) e publica o Boletim Oficial.'
          )}

          {/* Plenário & Sessão ao Vivo (Voz + Texto) — Comissão Eleitoral */}
          <LiveSessionPanel
            institutionId="electoral_commission"
            institutionName="Comissão Eleitoral do Reino Unido"
            me={me}
            world={world}
            citizens={citizens}
            courtCases={courtCases}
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
                ? 'Conselheiro(a) da Comissão Eleitoral'
                : me.approvedBar
                ? 'Advogado(a) / Representante'
                : 'Cidadão Observador'
            }
            queueButtonLabel="Solicitar Sustentação Oral"
            onSnapshot={onSnapshot}
            onNotify={onNotify}
          />

          <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
            {/* Abrir Eleição & Lista */}
            <div className="lg:col-span-5 space-y-4">
              <div className="bg-[var(--card)] border border-[var(--line)] rounded-2xl p-4 space-y-2.5">
                <h3 className="font-display text-base font-bold">Pleitos Eleitorais ({elections.length})</h3>
                {elections.length === 0 ? (
                  <p className="text-xs text-[var(--ink-soft)]">Nenhuma eleição aberta ainda.</p>
                ) : (
                  <div className="space-y-2 max-h-56 overflow-y-auto">
                    {elections.map((el) => (
                      <button
                        key={el.id}
                        type="button"
                        onClick={() => {
                          setSelectedElecId(el.id);
                          setEditingCal(false);
                        }}
                        className={`w-full text-left p-3 rounded-xl border transition-all text-xs ${
                          activeElection?.id === el.id
                            ? 'border-amber-400/70 bg-blue-500/20'
                            : 'border-[var(--line)] bg-[var(--paper)] hover:bg-[var(--paper-2)]'
                        }`}
                      >
                        <div className="flex items-center justify-between gap-2">
                          <span className="font-bold">{el.title}</span>
                          <span className="text-[10px] font-bold uppercase text-amber-300">
                            {el.status === 'candidacy'
                              ? 'Candidaturas'
                              : el.status === 'campaign'
                              ? 'Campanha'
                              : el.status === 'voting'
                              ? 'Votação'
                              : 'Encerrada'}
                          </span>
                        </div>
                        <div className="text-[11px] text-[var(--ink-soft)]">
                          {OFFICE_LABELS[el.office] || el.office}
                        </div>
                      </button>
                    ))}
                  </div>
                )}
              </div>

              {canManageElections ? (
                <form
                  onSubmit={handleCreateElec}
                  className="bg-[var(--card)] border border-[var(--line)] rounded-2xl p-5 space-y-2.5"
                >
                  <div className="flex items-center gap-2">
                    <CalendarClock className="w-4 h-4 text-amber-300" />
                    <h3 className="font-display text-base font-bold">Abrir Nova Eleição & Calendário</h3>
                  </div>
                  <input
                    type="text"
                    required
                    value={elecTitle}
                    onChange={(e) => setElecTitle(e.target.value)}
                    placeholder="Título do pleito"
                    className="w-full px-3 py-2 rounded-xl border border-[var(--line)] bg-[var(--paper)] text-xs"
                  />
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                    <select
                      value={elecOffice}
                      onChange={(e) => {
                        const off = e.target.value as ElectionOffice;
                        setElecOffice(off);
                        if (off === 'fm_scotland') setElecScope('scotland');
                        else if (off === 'fm_wales') setElecScope('wales');
                        else if (off === 'fm_ni') setElecScope('northern_ireland');
                        else setElecScope('uk');
                      }}
                      className="px-3 py-2 rounded-xl border border-[var(--line)] bg-[var(--paper)] text-xs"
                    >
                      {SELECTABLE_OFFICES.map((opt) => (
                        <option key={opt.value} value={opt.value}>
                          {opt.label}
                        </option>
                      ))}
                    </select>
                    <select
                      value={elecScope}
                      onChange={(e) => setElecScope(e.target.value as 'uk' | NationId)}
                      className="px-3 py-2 rounded-xl border border-[var(--line)] bg-[var(--paper)] text-xs"
                    >
                      <option value="uk">Todo o Reino Unido</option>
                      {UK_NATIONS.map((n) => (
                        <option key={n.id} value={n.id}>{n.name}</option>
                      ))}
                    </select>
                  </div>
                  <div className="grid grid-cols-2 gap-2 text-[11px]">
                    <input
                      type="text"
                      value={candStart}
                      onChange={(e) => setCandStart(e.target.value)}
                      placeholder="Início Candidaturas"
                      className="px-2.5 py-1.5 rounded-lg border border-[var(--line)] bg-[var(--paper)]"
                    />
                    <input
                      type="text"
                      value={candEnd}
                      onChange={(e) => setCandEnd(e.target.value)}
                      placeholder="Fim Candidaturas"
                      className="px-2.5 py-1.5 rounded-lg border border-[var(--line)] bg-[var(--paper)]"
                    />
                    <input
                      type="text"
                      value={campStart}
                      onChange={(e) => setCampStart(e.target.value)}
                      placeholder="Início Campanha"
                      className="px-2.5 py-1.5 rounded-lg border border-[var(--line)] bg-[var(--paper)]"
                    />
                    <input
                      type="text"
                      value={campEnd}
                      onChange={(e) => setCampEnd(e.target.value)}
                      placeholder="Fim Campanha"
                      className="px-2.5 py-1.5 rounded-lg border border-[var(--line)] bg-[var(--paper)]"
                    />
                    <input
                      type="text"
                      value={voteStart}
                      onChange={(e) => setVoteStart(e.target.value)}
                      placeholder="Início Votação"
                      className="px-2.5 py-1.5 rounded-lg border border-[var(--line)] bg-[var(--paper)]"
                    />
                    <input
                      type="text"
                      value={voteEnd}
                      onChange={(e) => setVoteEnd(e.target.value)}
                      placeholder="Fim Votação"
                      className="px-2.5 py-1.5 rounded-lg border border-[var(--line)] bg-[var(--paper)]"
                    />
                  </div>
                  <button
                    type="submit"
                    disabled={busy}
                    className="w-full py-2.5 rounded-xl bg-amber-400 hover:bg-amber-300 text-slate-950 text-xs font-bold"
                  >
                    Abrir Eleição & Publicar Calendário
                  </button>
                </form>
              ) : (
                <div className="bg-[var(--card)] border border-[var(--line)] rounded-2xl p-4 text-xs text-[var(--ink-soft)]">
                  Somente membros da Comissão Eleitoral (ou o Administrador quando a comissão estiver vazia) podem abrir eleições e alterar o calendário.
                </div>
              )}
            </div>

            {/* Calendário do Pleito + Julgar Candidaturas */}
            <div className="lg:col-span-7 space-y-4">
              {activeElection ? (
                <div className="bg-[var(--card)] border border-[var(--line)] rounded-2xl p-5 space-y-4">
                  <div className="flex flex-wrap items-start justify-between gap-2">
                    <div>
                      <div className="text-[11px] font-bold text-amber-300 uppercase">
                        {OFFICE_LABELS[activeElection.office] || activeElection.office}
                      </div>
                      <h3 className="font-display text-lg font-bold">{activeElection.title}</h3>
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
                        {activeElection.status === 'campaign' && (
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
                            Encerrar & Apurar
                          </button>
                        )}
                      </div>
                    )}
                  </div>

                  {editingCal && canManageElections && (
                    <form onSubmit={handleSaveCal} className="p-3.5 rounded-xl bg-[var(--paper)] border border-[var(--line)] space-y-2 text-xs">
                      <input
                        type="text"
                        required
                        value={editTitle}
                        onChange={(e) => setEditTitle(e.target.value)}
                        className="w-full px-3 py-1.5 rounded-lg border border-[var(--line)] bg-[var(--card)]"
                      />
                      <div className="grid grid-cols-2 gap-2">
                        <input
                          type="text"
                          value={editCandStart}
                          onChange={(e) => setEditCandStart(e.target.value)}
                          placeholder="Início Candidaturas"
                          className="px-2.5 py-1.5 rounded-lg border border-[var(--line)] bg-[var(--card)]"
                        />
                        <input
                          type="text"
                          value={editCandEnd}
                          onChange={(e) => setEditCandEnd(e.target.value)}
                          placeholder="Fim Candidaturas"
                          className="px-2.5 py-1.5 rounded-lg border border-[var(--line)] bg-[var(--card)]"
                        />
                        <input
                          type="text"
                          value={editCampStart}
                          onChange={(e) => setEditCampStart(e.target.value)}
                          placeholder="Início Campanha"
                          className="px-2.5 py-1.5 rounded-lg border border-[var(--line)] bg-[var(--card)]"
                        />
                        <input
                          type="text"
                          value={editCampEnd}
                          onChange={(e) => setEditCampEnd(e.target.value)}
                          placeholder="Fim Campanha"
                          className="px-2.5 py-1.5 rounded-lg border border-[var(--line)] bg-[var(--card)]"
                        />
                        <input
                          type="text"
                          value={editVoteStart}
                          onChange={(e) => setEditVoteStart(e.target.value)}
                          placeholder="Início Votação"
                          className="px-2.5 py-1.5 rounded-lg border border-[var(--line)] bg-[var(--card)]"
                        />
                        <input
                          type="text"
                          value={editVoteEnd}
                          onChange={(e) => setEditVoteEnd(e.target.value)}
                          placeholder="Fim Votação"
                          className="px-2.5 py-1.5 rounded-lg border border-[var(--line)] bg-[var(--card)]"
                        />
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

                  {/* Julgamento de Candidaturas */}
                  <div className="space-y-2">
                    <h4 className="font-display text-sm font-bold">
                      Julgamento de Candidaturas ({(activeElection.candidates || []).length})
                    </h4>
                    {(activeElection.candidates || []).length === 0 ? (
                      <p className="text-xs text-[var(--ink-soft)]">Nenhum candidato inscrito neste pleito.</p>
                    ) : (
                      (activeElection.candidates || []).map((cand) => {
                        const st = cand.status || 'pending';
                        const meta = CANDIDATE_STATUS_META[st];
                        const key = `${activeElection.id}_${cand.userId}`;
                        return (
                          <div
                            key={cand.userId}
                            className="p-3 rounded-xl bg-[var(--paper)] border border-[var(--line)] space-y-2 text-xs"
                          >
                            <div className="flex flex-wrap items-center justify-between gap-2">
                              <div>
                                <span className="font-bold">{cand.politicalName}</span>{' '}
                                <span className="text-[var(--ink-soft)]">
                                  ({cand.party === 'IND' ? 'Sem Partido' : cand.party} · {cand.constituency})
                                </span>
                              </div>
                              <span className={`px-2 py-0.5 rounded text-[10px] font-bold ${meta.className}`}>
                                {meta.label}
                              </span>
                            </div>
                            {cand.judgmentReason && (
                              <div className="text-[11px] text-amber-200">
                                <strong>Decisão ({cand.judgedBy || 'Comissão Eleitoral'}):</strong> {cand.judgmentReason}
                              </div>
                            )}
                            {canManageElections && (
                              <div className="space-y-1.5 pt-1">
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
                                    onClick={() => handleJudgeCand(cand.userId, 'approved')}
                                    className="px-2.5 py-1 rounded bg-emerald-600 text-white font-bold"
                                  >
                                    Deferir
                                  </button>
                                  <button
                                    type="button"
                                    disabled={busy}
                                    onClick={() => handleJudgeCand(cand.userId, 'rejected')}
                                    className="px-2.5 py-1 rounded bg-rose-600 text-white font-bold"
                                  >
                                    Indeferir
                                  </button>
                                  <button
                                    type="button"
                                    disabled={busy}
                                    onClick={() => handleJudgeCand(cand.userId, 'revoked')}
                                    className="px-2.5 py-1 rounded bg-amber-600 text-white font-bold"
                                  >
                                    Cassar Candidatura
                                  </button>
                                </div>
                              </div>
                            )}
                          </div>
                        );
                      })
                    )}
                  </div>
                </div>
              ) : null}

              {/* Comissão Eleitoral — Decisões e Boletim Oficial */}
              <div className="bg-[var(--card)] border border-[var(--line)] rounded-2xl p-5 space-y-3">
                <div className="flex items-center gap-2">
                  <FileText className="w-4 h-4 text-sky-300" />
                  <h3 className="font-display text-base font-bold">
                    Comissão Eleitoral — Decisões e Boletim Oficial ({commissionBulletin.length})
                  </h3>
                </div>
                {canManageElections && (
                  <form onSubmit={handlePostBulletin} className="space-y-2 pb-3 border-b border-[var(--line)]">
                    <input
                      type="text"
                      required
                      value={bulletinTitle}
                      onChange={(e) => setBulletinTitle(e.target.value)}
                      placeholder="Título da resolução ou comunicado oficial"
                      className="w-full px-3 py-2 rounded-xl border border-[var(--line)] bg-[var(--paper)] text-xs"
                    />
                    <textarea
                      rows={2}
                      required
                      value={bulletinBody}
                      onChange={(e) => setBulletinBody(e.target.value)}
                      placeholder="Texto oficial publicado no Boletim da Comissão Eleitoral..."
                      className="w-full px-3 py-2 rounded-xl border border-[var(--line)] bg-[var(--paper)] text-xs"
                    />
                    <button
                      type="submit"
                      disabled={busy}
                      className="px-3.5 py-2 rounded-xl bg-sky-600 hover:bg-sky-500 text-white text-xs font-bold"
                    >
                      Publicar no Boletim Oficial
                    </button>
                  </form>
                )}
                {commissionBulletin.length === 0 ? (
                  <p className="text-xs text-[var(--ink-soft)]">
                    Nenhuma decisão ou boletim eleitoral publicado ainda.
                  </p>
                ) : (
                  <div className="space-y-2 max-h-60 overflow-y-auto">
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

      {/* 5. TRIBUNAL DE CONTAS NACIONAL (Auditoria + Análise do Orçamento) */}
      {organTab === 'audit_office' && (
        <div className="space-y-5">
          <InstitutionBanner
            src={UK_ASSETS.nationalAudit}
            alt="Tribunal de Contas Nacional do Reino Unido"
            subtitle="Controle Externo · Auditoria & Parecer Orçamentário"
            title="Tribunal de Contas Nacional"
          />

          {renderOrganHeaderAndSabatina(
            'auditOffice',
            world.auditOffice || [],
            INSTITUTION_CAPACITIES.auditOffice,
            false,
            'Audita contas públicas, contratos e secretarias ministeriais e emite parecer técnico oficial sobre a sustentabilidade fiscal do Orçamento do Governo.'
          )}

          {/* Análise & Parecer sobre o Orçamento (ex-OBR incorporado) */}
          <div className="bg-[var(--card)] border border-[var(--line)] rounded-2xl p-5 space-y-3">
            <h3 className="font-display text-lg font-bold">
              Parecer Técnico sobre o Orçamento do Mandato ({budgets.length})
            </h3>
            <p className="text-xs text-[var(--ink-soft)]">
              O Tribunal de Contas Nacional analisa a responsabilidade fiscal, os repasses e o equilíbrio das contas nos Orçamentos enviados pelo Governo.
            </p>
            {budgets.length === 0 ? (
              <p className="text-xs text-[var(--ink-soft)]">
                Nenhum Orçamento protocolado em 10 Downing Street para análise até o momento.
              </p>
            ) : (
              <div className="space-y-3">
                {budgets.map((b) => (
                  <div key={b.id} className="p-4 rounded-xl bg-[var(--paper)] border border-[var(--line)] space-y-2.5 text-xs">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div>
                        <span className="font-bold text-sm">{b.title}</span>{' '}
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
                        className={`p-3 rounded-lg border text-xs ${
                          b.auditOpinion.verdict === 'favorable'
                            ? 'bg-emerald-500/15 border-emerald-400/40 text-emerald-100'
                            : b.auditOpinion.verdict === 'reservations'
                            ? 'bg-amber-500/15 border-amber-400/40 text-amber-100'
                            : 'bg-rose-500/15 border-rose-400/40 text-rose-100'
                        }`}
                      >
                        <strong>
                          Parecer do Tribunal de Contas (
                          {b.auditOpinion.verdict === 'favorable'
                            ? 'Favorável'
                            : b.auditOpinion.verdict === 'reservations'
                            ? 'Com Ressalvas'
                            : 'Contrário'}
                          · {b.auditOpinion.auditorName}):
                        </strong>{' '}
                        {b.auditOpinion.summary}
                      </div>
                    ) : (
                      <div className="text-[11px] text-[var(--ink-soft)]">
                        Ainda sem parecer técnico emitido pelo Tribunal de Contas Nacional.
                      </div>
                    )}

                    {isAuditMember && (
                      <div className="flex flex-wrap items-center gap-2 pt-1">
                        <select
                          value={budgetOpinionVerdicts[b.id] || 'favorable'}
                          onChange={(e) =>
                            setBudgetOpinionVerdicts((p) => ({
                              ...p,
                              [b.id]: e.target.value as BudgetAuditOpinion['verdict'],
                            }))
                          }
                          className="px-3 py-1.5 rounded-lg border border-[var(--line)] bg-[var(--card)] text-xs"
                        >
                          <option value="favorable">Parecer Favorável</option>
                          <option value="reservations">Favorável com Ressalvas</option>
                          <option value="unfavorable">Parecer Contrário (Risco Fiscal)</option>
                        </select>
                        <input
                          type="text"
                          value={budgetOpinionNotes[b.id] || ''}
                          onChange={(e) =>
                            setBudgetOpinionNotes((p) => ({ ...p, [b.id]: e.target.value }))
                          }
                          placeholder="Fundamentação técnica e análise fiscal do orçamento..."
                          className="flex-1 min-w-[200px] px-3 py-1.5 rounded-lg border border-[var(--line)] bg-[var(--card)] text-xs"
                        />
                        <button
                          type="button"
                          disabled={busy}
                          onClick={() => handleBudgetOpinion(b.id)}
                          className="px-3.5 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white font-bold"
                        >
                          Emitir Parecer
                        </button>
                      </div>
                    )}
                  </div>
                ))}
              </div>
            )}
          </div>

          {/* Auditar Contas & Ministérios */}
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
            <form
              onSubmit={handleCreateAudit}
              className="lg:col-span-5 bg-[var(--card)] border border-[var(--line)] rounded-2xl p-5 space-y-3 h-fit"
            >
              <h3 className="font-display text-lg font-bold">Auditar Contas & Ministérios</h3>
              {isAuditMember ? (
                <>
                  <select
                    value={auditTargetType}
                    onChange={(e) => setAuditTargetType(e.target.value as 'ministry' | 'treasury' | 'tender')}
                    className="w-full px-3 py-2 rounded-xl border border-[var(--line)] bg-[var(--paper)] text-xs"
                  >
                    <option value="ministry">Secretaria de Estado (Ministério)</option>
                    <option value="treasury">Tesouro Real da União</option>
                    <option value="tender">Licitações & Contratos Públicos</option>
                  </select>

                  {auditTargetType === 'ministry' ? (
                    <select
                      value={auditMinistryId}
                      onChange={(e) => {
                        setAuditMinistryId(e.target.value);
                        const found = UK_MINISTRIES.find((m) => m.id === e.target.value);
                        if (found) setAuditTargetLabel(found.department);
                      }}
                      className="w-full px-3 py-2 rounded-xl border border-[var(--line)] bg-[var(--paper)] text-xs"
                    >
                      {UK_MINISTRIES.map((m) => (
                        <option key={m.id} value={m.id}>{m.department}</option>
                      ))}
                    </select>
                  ) : (
                    <input
                      type="text"
                      value={auditTargetLabel}
                      onChange={(e) => setAuditTargetLabel(e.target.value)}
                      placeholder="Objeto auditado (ex: Contrato / Tesouro)"
                      className="w-full px-3 py-2 rounded-xl border border-[var(--line)] bg-[var(--paper)] text-xs"
                    />
                  )}

                  <div className="grid grid-cols-2 gap-2">
                    <select
                      value={auditVerdict}
                      onChange={(e) => setAuditVerdict(e.target.value as 'regular' | 'reservations' | 'irregular')}
                      className="px-3 py-2 rounded-xl border border-[var(--line)] bg-[var(--paper)] text-xs"
                    >
                      <option value="regular">Contas Regulares</option>
                      <option value="reservations">Aprovado com Ressalvas</option>
                      <option value="irregular">Irregularidades Apontadas</option>
                    </select>
                    <input
                      type="number"
                      min={0}
                      value={auditAmount}
                      onChange={(e) => setAuditAmount(e.target.value)}
                      placeholder="Montante auditado (£)"
                      className="px-3 py-2 rounded-xl border border-[var(--line)] bg-[var(--paper)] text-xs font-mono-num"
                    />
                  </div>
                  <textarea
                    rows={3}
                    required
                    value={auditSummary}
                    onChange={(e) => setAuditSummary(e.target.value)}
                    placeholder="Achados técnicos da auditoria e recomendações..."
                    className="w-full px-3 py-2 rounded-xl border border-[var(--line)] bg-[var(--paper)] text-xs"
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
                    className="w-full py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-bold"
                  >
                    Publicar Relatório de Auditoria
                  </button>
                </>
              ) : (
                <div className="p-3 rounded-xl bg-[var(--paper)] border border-[var(--line)] text-xs text-[var(--ink-soft)]">
                  Apenas auditores(as) do Tribunal de Contas Nacional realizam auditorias de contas e ministérios.
                </div>
              )}
            </form>

            <div className="lg:col-span-7 bg-[var(--card)] border border-[var(--line)] rounded-2xl p-5 space-y-3">
              <h3 className="font-display text-lg font-bold">
                Relatórios & Auditorias Publicadas ({auditReports.length})
              </h3>
              {auditReports.length === 0 ? (
                <p className="text-xs text-[var(--ink-soft)]">Nenhum relatório de auditoria emitido ainda.</p>
              ) : (
                <div className="space-y-2.5 max-h-[420px] overflow-y-auto">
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
        </div>
      )}

      {/* 6. ORDEM DOS ADVOGADOS DO REINO UNIDO */}
      {organTab === 'bar_association' && (
        <div className="space-y-5">
          <InstitutionBanner
            src={UK_ASSETS.barAssociation}
            alt="Ordem dos Advogados do Reino Unido"
            subtitle="Advocacia Britânica · Registro Profissional & Exame da Ordem"
            title="Ordem dos Advogados do Reino Unido"
          />

          {(() => {
            const licensedLawyers = nonRoyaltyCitizens.filter((c) => c.approvedBar);
            const barPres = world.barPresidentId
              ? citizens.find((c) => c.userId === world.barPresidentId)
              : undefined;
            const barVice = world.barVicePresidentId
              ? citizens.find((c) => c.userId === world.barVicePresidentId)
              : undefined;

            return (
              <>
                {/* Top Presidency & Vice-Presidency Highlight */}
                <div className="bg-[var(--card)] border border-[var(--line)] rounded-2xl p-5 space-y-3">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div>
                      <h3 className="font-display text-base font-bold">
                        Presidência & Vice-Presidência da Ordem dos Advogados do Reino Unido
                      </h3>
                      <p className="text-xs text-[var(--ink-soft)]">
                        Conselho diretivo corporativo e suprapartidário responsável pela advocacia britânica.
                      </p>
                    </div>
                    <span className="px-2.5 py-1 rounded-lg bg-amber-500/15 border border-amber-400/30 text-amber-300 text-xs font-bold font-mono-num">
                      {licensedLawyers.length} advogado(s) habilitado(s)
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

                        {!slot.uid && me.approvedBar && !isRoyalAdmin && (
                          <button
                            type="button"
                            disabled={busy}
                            onClick={() => handleLeadershipAction('barAssociation', slot.role)}
                            className="w-full py-1.5 rounded-lg bg-amber-400 hover:bg-amber-300 text-slate-950 text-xs font-bold disabled:opacity-50"
                          >
                            Assumir {slot.role === 'president' ? 'Presidência' : 'Vice-Presidência'}
                          </button>
                        )}
                        {canNominate && licensedLawyers.length > 0 && (
                          <select
                            value={slot.uid || ''}
                            disabled={busy}
                            onChange={(e) =>
                              handleLeadershipAction('barAssociation', slot.role, e.target.value || null)
                            }
                            className="w-full px-2.5 py-1.5 rounded-lg border border-[var(--line)] bg-[var(--paper)] text-xs"
                          >
                            <option value="">{slot.uid ? 'Desocupar cargo...' : 'Designar advogado(a)...'}</option>
                            {licensedLawyers.map((law) => (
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

                {/* Exam / Professional Registration + Active Roster */}
                <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
                  <div className="lg:col-span-6 h-fit">
                    <BarExamPanel
                      world={world}
                      me={me}
                      barExams={barExams}
                      isRoyalAdmin={isRoyalAdmin}
                      sessionToken={sessionToken}
                      onSnapshot={onSnapshot}
                      onNotify={onNotify}
                    />
                  </div>

                  <div className="lg:col-span-6 bg-[var(--card)] border border-[var(--line)] rounded-2xl p-5 space-y-3">
                    <h3 className="font-display text-lg font-bold">
                      Quadro Oficial de Advogados Habilitados ({licensedLawyers.length})
                    </h3>
                    <p className="text-xs text-[var(--ink-soft)]">
                      Relação oficial de profissionais com registro ativo na Ordem (exercício técnico suprapartidário).
                    </p>
                    {licensedLawyers.length === 0 ? (
                      <div className="p-4 rounded-xl bg-[var(--paper)] border border-[var(--line)] text-xs text-[var(--ink-soft)]">
                        Nenhum(a) advogado(a) habilitado(a) ainda. Realize o Exame da Ordem ao lado para inaugurar o quadro.
                      </div>
                    ) : (
                      <div className="space-y-2.5 max-h-[460px] overflow-y-auto pr-1">
                        {licensedLawyers.map((law) => {
                          const roleLabel =
                            world.barPresidentId === law.userId
                              ? 'Presidente da Ordem dos Advogados'
                              : world.barVicePresidentId === law.userId
                              ? 'Vice-Presidente da Ordem dos Advogados'
                              : 'Advogado(a) Habilitado(a)';
                          return (
                            <BarLicenseCard
                              key={law.userId}
                              citizen={law}
                              roleTitle={roleLabel}
                              compact
                            />
                          );
                        })}
                      </div>
                    )}
                  </div>
                </div>
              </>
            );
          })()}
        </div>
      )}
    </div>
  );
}
