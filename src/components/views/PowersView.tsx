import React, { useEffect, useState } from 'react';
import {
  ArrowDownLeft,
  ArrowUpRight,
  Award,
  Building2,
  CalendarClock,
  CheckCircle2,
  Compass,
  Crown,
  FileCheck2,
  Landmark,
  Lock,
  Scale,
  ScrollText,
  ShieldCheck,
  TrendingUp,
  Users,
  Wallet,
  XCircle,
} from 'lucide-react';
import {
  COMMONS_SEATS_CAPACITY,
  INSTITUTION_CAPACITIES,
  LORDS_SEATS_CAPACITY,
  MINUTA_TYPES,
  REGIONAL_PARLIAMENT_IDS,
  ROYAL_TITLES,
  UK_ASSETS,
  UK_MINISTRIES,
  UK_NATIONS,
  formatGBP,
  formatRealAccessShortDate,
  getNation,
  getParty,
  getPartyCodeOrLabel,
  getSeasonalGifts,
  getUkSeasonMode,
  isPeerageTitle,
  isUnaffiliatedParty,
  parseFlexibleDecimal,
  type DevolvedNationId,
  type NationId,
} from '../../data/ukData';
import type {
  BankTransaction,
  Bill,
  ChristmasClaim,
  Citizen,
  Company,
  CourtCase,
  Election,
  GameSnapshot,
  GazetteEntry,
  InternalElection,
  LegalArticle,
  LegislativeHouseId,
  MinutaType,
  OpenContract,
  ParliamentaryCPI,
  SabatinaEntry,
  WorldState,
} from '../../types/game';
import {
  acceptPrimeMinisterInvite,
  appointCabinetMinister,
  appointDeputyPM,
  appointNotaryStaff,
  awardPublicTender,
  claimHouseSpeaker,
  claimOrAssignOrganLeadership,
  closeSessionAndGenerateMinutes,
  configureBankParameters,
  createCPI,
  createExecutiveDecree,
  createLegislativeSession,
  createMinuta,
  createPublicTender,
  crownInvitePrimeMinister,
  markSessionAttendance,
  nominateSabatina,
  openSessionVoting,
  payBudgetPayroll,
  proposeBill,
  proposeGovernmentBudget,
  publishCentralBankMinute,
  resignOffice,
  reviewMinuta,
  revokeExecutiveDecree,
  royalUpdateCitizen,
  setBankRate,
  supportCPI,
  updateBillStatus,
  voteGovernmentBudget,
  voteSabatina,
} from '../../services/worldService';
import { getNotaryAuthority } from '../../utils/birthCertificate';
import { getResignableOffices } from '../../utils/citizenOffices';
import { getGenderedMinistryTitle } from '../../utils/gender';
import { formatLegalDocumentText } from '../../utils/legalDocument';
import { getOfficeMandateInfo } from '../../utils/mandates';
import { getSabatinaDiplomaRequirement, hasRequiredUniversityDiploma } from '../../utils/universityHelpers';
import {
  NSI_COMPANY_ID,
  NSI_OFFICIAL_LOGO_URL,
  NSI_OFFICIAL_NAME,
  formatClientCountLabel,
  getCitizenCommercialAccounts,
  getInstitutionClientCount,
  isCommercialBankCompany,
  isNsICompany,
} from '../../utils/banking';
import { AttachmentBadges, AttachmentPicker } from '../AttachmentControls';
import { HemicycleBar } from '../HemicycleBar';
import { InstitutionInternalElectionBanner } from '../InternalElectionPanel';
import { LiveSessionPanel } from '../LiveSessionPanel';
import { LegalDocumentEditor, LegalDocumentView } from '../LegalDocumentEditor';
import { CitizenAvatar, CrownSvg, GiftBoxSvg, InstitutionBanner } from '../UkSymbols';
import { InstitutionLogo } from '../InstitutionLogo';
import { DevolvedExecutivePanel } from './DevolvedExecutivePanel';
import { DevolvedLegislaturePanel } from './DevolvedLegislaturePanel';
import { JudiciaryOrgansPanel, type OrganSubTab } from './JudiciaryOrgansPanel';

interface PowersViewProps {
  initialSub?: string;
  world: WorldState;
  me: Citizen;
  citizens: Citizen[];
  bills: Bill[];
  cpis: ParliamentaryCPI[];
  elections?: Election[];
  internalElections?: InternalElection[];
  gazette?: GazetteEntry[];
  courtCases: CourtCase[];
  claims: ChristmasClaim[];
  companies?: Company[];
  treasuryTransactions?: BankTransaction[];
  openContracts?: OpenContract[];
  barExams?: import('../../types/game').BarExam[];
  isRoyalAdmin: boolean;
  sessionToken: string | null;
  onSnapshot: (snap: GameSnapshot) => void;
  onVoteBill: (bill: Bill, choice: 'aye' | 'no' | 'abstain') => Promise<void>;
  onClaimGift: (giftKey: string, label: string, rewardGBP: number) => Promise<void>;
  onOpenRoyalAdmin: () => void;
  onNavigate?: (tab: 'home' | 'comms' | 'powers' | 'elections' | 'gazette' | 'more', sub?: string) => void;
  onNotify: (msg: string) => void;
}

type PowerSub = 'crown' | 'executive' | 'bank' | 'commons' | 'lords' | 'devolved' | 'judiciary';

function normalizeSub(raw?: string): PowerSub {
  if (raw === 'parliament') return 'commons';
  if (raw === 'legislation') return 'crown';
  if (raw === 'bank' || raw === 'banco' || raw === 'central_bank' || raw === 'nsi') return 'bank';
  if (raw && raw.startsWith('judiciary:')) return 'judiciary';
  if (raw && raw.startsWith('devolved:')) return 'devolved';
  if (
    raw === 'crown' ||
    raw === 'executive' ||
    raw === 'bank' ||
    raw === 'commons' ||
    raw === 'lords' ||
    raw === 'devolved' ||
    raw === 'judiciary'
  ) {
    return raw;
  }
  return 'commons';
}

function extractDevolvedNation(raw?: string): NationId | undefined {
  if (!raw || !raw.startsWith('devolved:')) return undefined;
  const candidate = raw.slice('devolved:'.length);
  if (candidate === 'scotland' || candidate === 'wales' || candidate === 'northern_ireland') {
    return candidate;
  }
  return undefined;
}

function extractOrganTab(raw?: string): OrganSubTab | undefined {
  if (!raw || !raw.startsWith('judiciary:')) return undefined;
  const candidate = raw.slice('judiciary:'.length);
  if (
    candidate === 'supreme_court' ||
    candidate === 'cps' ||
    candidate === 'scotland_yard' ||
    candidate === 'electoral_commission' ||
    candidate === 'audit_office' ||
    candidate === 'bar_association'
  ) {
    return candidate;
  }
  return undefined;
}

const SALARY_OFFICES: { key: string; label: string; defaultGBP: number }[] = [
  { key: 'pm', label: 'Primeiro-Ministro(a)', defaultGBP: 900 },
  { key: 'ministers', label: 'Secretários(as) de Estado', defaultGBP: 600 },
  { key: 'speakerCommons', label: 'Presidência dos Comuns', defaultGBP: 550 },
  { key: 'lordSpeaker', label: 'Presidência dos Lordes', defaultGBP: 500 },
  { key: 'commons', label: 'Deputados dos Comuns', defaultGBP: 400 },
  { key: 'lords', label: 'Pares dos Lordes', defaultGBP: 350 },
  { key: 'supremeCourt', label: 'Juízes da Suprema Corte', defaultGBP: 650 },
  { key: 'centralBank', label: 'Diretoria do Banco Central', defaultGBP: 600 },
  { key: 'nsiDirector', label: 'Diretor(a)-Geral da NS&I', defaultGBP: 550 },
  { key: 'electoralCommission', label: 'Comissão Eleitoral', defaultGBP: 450 },
  { key: 'cps', label: 'Promotoria da Coroa', defaultGBP: 450 },
  { key: 'scotlandYard', label: 'Polícia Metropolitana', defaultGBP: 450 },
];

const SABATINA_ORGAN_LABELS: Record<SabatinaEntry['organ'], string> = {
  supremeCourt: 'Suprema Corte do Reino Unido',
  electoralCommission: 'Comissão Eleitoral do Reino Unido',
  monetaryCommittee: 'Banco Central · Comitê Monetário',
  cps: 'Promotoria da Coroa',
  scotlandYard: 'Polícia Metropolitana',
  auditOffice: 'Tribunal de Contas Nacional',
  stateCompanyPresident: 'Presidência de Empresa Estatal',
};

export function PowersView({
  initialSub,
  world,
  me,
  citizens,
  bills,
  cpis,
  elections = [],
  internalElections = [],
  gazette = [],
  courtCases,
  claims,
  companies = [],
  treasuryTransactions = [],
  openContracts = [],
  barExams = [],
  isRoyalAdmin,
  sessionToken,
  onSnapshot,
  onVoteBill,
  onClaimGift,
  onOpenRoyalAdmin,
  onNavigate,
  onNotify,
}: PowersViewProps) {
  const [sub, setSub] = useState<PowerSub>(normalizeSub(initialSub));
  const initialOrganTab = extractOrganTab(initialSub);

  const [crownSub, setCrownSub] = useState<'casa_real' | 'sancao' | 'arquivo'>('casa_real');
  const [execSub, setExecSub] = useState<'gabinete' | 'cartorio' | 'decretos' | 'orcamento'>('gabinete');
  const [commonsSub, setCommonsSub] = useState<'plenario' | 'bancadas' | 'pauta' | 'sessoes'>('plenario');
  const [lordsSub, setLordsSub] = useState<'plenario' | 'bancadas' | 'revisao' | 'sessoes'>('plenario');

  useEffect(() => {
    if (initialSub) {
      setSub(normalizeSub(initialSub));
      if (initialSub === 'legislation') {
        setCrownSub('arquivo');
      }
    }
  }, [initialSub]);

  // Propose bill state
  const [billTitle, setBillTitle] = useState('');
  const [billSummary, setBillSummary] = useState('');
  const [billArticles, setBillArticles] = useState<LegalArticle[]>([]);
  const [billCategory, setBillCategory] = useState<Bill['category']>('economy');
  const [billScope, setBillScope] = useState<'uk' | NationId>('uk');
  const [billDocUrl, setBillDocUrl] = useState('');
  const [billPdfName, setBillPdfName] = useState('');
  const [billPdfDataUrl, setBillPdfDataUrl] = useState('');

  // Legislative Session state
  const [sessTitle, setSessTitle] = useState('');
  const [sessDate, setSessDate] = useState(() => new Date().toISOString().slice(0, 10));
  const [sessTime, setSessTime] = useState('20:00');
  const [sessNotes, setSessNotes] = useState('');
  const [sessBillIds, setSessBillIds] = useState<string[]>([]);
  const [sessDocUrl, setSessDocUrl] = useState('');
  const [sessPdfName, setSessPdfName] = useState('');
  const [sessPdfDataUrl, setSessPdfDataUrl] = useState('');
  const isEnglandResident = !isRoyalAdmin && me.nation === 'england';
  const lockedDevolvedRegion: NationId | null =
    !isRoyalAdmin && me.nation !== 'england' ? me.nation : null;

  const initialDevolvedNation = extractDevolvedNation(initialSub);
  const [devolvedHousePick, setDevolvedHousePick] = useState<NationId>(() =>
    initialDevolvedNation || (me.nation !== 'england' ? me.nation : 'scotland')
  );
  const [devolvedBranchTab, setDevolvedBranchTab] = useState<'legislative' | 'executive'>('legislative');

  useEffect(() => {
    if (initialDevolvedNation) {
      setDevolvedHousePick(initialDevolvedNation);
      setDevolvedBranchTab('legislative');
      return;
    }
    if (!isRoyalAdmin && me.nation !== 'england') {
      setDevolvedHousePick(me.nation);
    }
  }, [initialDevolvedNation, isRoyalAdmin, me.nation]);

  // CPI state
  const [cpiTitle, setCpiTitle] = useState('');
  const [cpiTarget, setCpiTarget] = useState('');
  const [cpiReason, setCpiReason] = useState('');

  // Cabinet & Notary appointment state (PM only)
  const [selectedMinistry, setSelectedMinistry] = useState(UK_MINISTRIES[0].id);
  const [appointeeUid, setAppointeeUid] = useState('');
  const [notaryAppointeeUid, setNotaryAppointeeUid] = useState('');
  const [notaryRoleChoice, setNotaryRoleChoice] = useState<'appoint_head' | 'appoint_staff'>('appoint_head');

  // Minutas state (Cabinet & PM)
  const myCabinetMinistryId = Object.entries(world.cabinet || {}).find(([, e]) => e.userId === me.userId)?.[0];
  const [minutaType, setMinutaType] = useState<MinutaType>('bill_draft');
  const [minutaMinistryId, setMinutaMinistryId] = useState<string>(myCabinetMinistryId || UK_MINISTRIES[0].id);
  const [minutaTitle, setMinutaTitle] = useState('');
  const [minutaBody, setMinutaBody] = useState('');
  const [minutaScope, setMinutaScope] = useState<'uk' | NationId>('uk');
  const [minutaTargetUid, setMinutaTargetUid] = useState('');
  const [minutaDocUrl, setMinutaDocUrl] = useState('');
  const [minutaPdfName, setMinutaPdfName] = useState('');
  const [minutaPdfDataUrl, setMinutaPdfDataUrl] = useState('');
  const [minutaNotesDraft, setMinutaNotesDraft] = useState<Record<string, string>>({});

  // Decrees & Tenders (Executive)
  const [decTitle, setDecTitle] = useState('');
  const [decBody, setDecBody] = useState('');
  const [decArticles, setDecArticles] = useState<LegalArticle[]>([]);
  const [decScope, setDecScope] = useState<'uk' | NationId>('uk');
  const [decDocUrl, setDecDocUrl] = useState('');
  const [decPdfName, setDecPdfName] = useState('');
  const [decPdfDataUrl, setDecPdfDataUrl] = useState('');

  // Royal Decrees (Monarch)
  const [royalDecTitle, setRoyalDecTitle] = useState('');
  const [royalDecBody, setRoyalDecBody] = useState('');
  const [royalDecArticles, setRoyalDecArticles] = useState<LegalArticle[]>([]);
  const [royalDecScope, setRoyalDecScope] = useState<'uk' | NationId>('uk');
  const [royalDecDocUrl, setRoyalDecDocUrl] = useState('');
  const [royalDecPdfName, setRoyalDecPdfName] = useState('');
  const [royalDecPdfDataUrl, setRoyalDecPdfDataUrl] = useState('');

  const [tenTitle, setTenTitle] = useState('');
  const [tenDesc, setTenDesc] = useState('');
  const [tenBudget, setTenBudget] = useState('1500');

  // Mandate Budget state (PM or Treasury Secretary)
  const [budgetTitle, setBudgetTitle] = useState(() => `Orçamento do Mandato — ${formatRealAccessShortDate()}`);
  const [budgetSummary, setBudgetSummary] = useState('Alocação para educação, justiça, comércio, salários públicos e repasses às estatais.');
  const [budgetTaxRate, setBudgetTaxRate] = useState('20');
  const [eduAlloc, setEduAlloc] = useState('30000');
  const [justAlloc, setJustAlloc] = useState('25000');
  const [tradeAlloc, setTradeAlloc] = useState('25000');
  const [devolvedAlloc, setDevolvedAlloc] = useState('20000');
  const [debtAlloc, setDebtAlloc] = useState('15000');
  const [officeSalariesDraft, setOfficeSalariesDraft] = useState<Record<string, string>>(() =>
    Object.fromEntries(SALARY_OFFICES.map((o) => [o.key, String(o.defaultGBP)]))
  );
  const [stateTransfersDraft, setStateTransfersDraft] = useState<Record<string, string>>({});
  const [budgetDocUrl, setBudgetDocUrl] = useState('');
  const [budgetPdfName, setBudgetPdfName] = useState('');
  const [budgetPdfDataUrl, setBudgetPdfDataUrl] = useState('');
  const [reviseBudgetId, setReviseBudgetId] = useState<string | undefined>(undefined);

  // Central Bank Rate & Minutes state
  const [bankRateDraft, setBankRateDraft] = useState(String(world.bankRate ?? 4.75));
  const [cbMinuteTitle, setCbMinuteTitle] = useState('');
  const [cbMinuteSummary, setCbMinuteSummary] = useState('');
  const [cbMinuteDocUrl, setCbMinuteDocUrl] = useState('');
  const [cbMinutePdfName, setCbMinutePdfName] = useState('');
  const [cbMinutePdfDataUrl, setCbMinutePdfDataUrl] = useState('');

  // Sabatina nomination in Downing Street (Banco Central & Estatais)
  const [sabatinaOrgan, setSabatinaOrgan] = useState<'monetaryCommittee' | 'stateCompanyPresident' | 'nsiDirector'>('monetaryCommittee');
  const [sabatinaCompanyId, setSabatinaCompanyId] = useState('');
  const [sabatinaCandidateUid, setSabatinaCandidateUid] = useState('');
  const [nsiNomineeUid, setNsiNomineeUid] = useState('');
  const [nsiRateDraft, setNsiRateDraft] = useState('');

  // Royal Family title granting & Parliamentary PM invitation state
  const [royalTargetUid, setRoyalTargetUid] = useState('');
  const [royalTitlePick, setRoyalTitlePick] = useState(ROYAL_TITLES[1]);
  const [pmInviteTargetUid, setPmInviteTargetUid] = useState(world.pmNomination?.userId || '');
  const [deputyPmPick, setDeputyPmPick] = useState('');
  const [cbLeaderPick, setCbLeaderPick] = useState<{ president?: string; vice?: string }>({});

  const [confirmResignPowers, setConfirmResignPowers] = useState(false);
  const [busy, setBusy] = useState(false);

  const resignableOffices = getResignableOffices(me, world, companies);
  const isPM = world.pmUserId === me.userId && !isRoyalAdmin;
  const isTreasurySecretary = world.cabinet?.treasury?.userId === me.userId && !isRoyalAdmin;
  const isAnyMinister = Boolean(myCabinetMinistryId) && !isRoyalAdmin;
  const canProposeBudget = isPM || isTreasurySecretary;
  const isCommonsMP = (world.commonsSeats || []).some((s) => s.userId === me.userId);
  const isLordsPeer =
    (world.lordsSeats || []).some((s) => s.userId === me.userId) || isPeerageTitle(me.royalTitle);
  const isCentralBankOfficer =
    !isRoyalAdmin &&
    (world.centralBankGovernorId === me.userId ||
      world.centralBankViceGovernorId === me.userId ||
      (world.monetaryCommittee || []).some((m) => m.userId === me.userId));
  const canInspectBankClients = isCentralBankOfficer || isRoyalAdmin;
  const nsiCompany = companies.find((c) => isNsICompany(c)) || null;
  const isNsiDirector = Boolean(nsiCompany && nsiCompany.presidentId === me.userId);
  const canAdjustNsiRate = isPM || isNsiDirector || isRoyalAdmin;

  const isCommonsSpeaker = world.speakerCommonsUserId === me.userId;
  const isCommonsViceSpeaker = world.viceSpeakerCommonsUserId === me.userId;
  const isLordSpeaker = world.lordSpeakerUserId === me.userId;
  const isLordViceSpeaker = world.viceLordSpeakerUserId === me.userId;
  const myFirstMinisterNations = UK_NATIONS.filter(
    (n) => world.nations?.[n.id]?.firstMinisterId === me.userId
  );
  const canSignExecutiveDecree =
    !isRoyalAdmin && (isPM || myFirstMinisterNations.length > 0);
  const isLegislativeOrExecutiveMember =
    !isRoyalAdmin &&
    (isCommonsMP ||
      isLordsPeer ||
      isCommonsSpeaker ||
      isCommonsViceSpeaker ||
      isLordSpeaker ||
      isLordViceSpeaker ||
      isPM ||
      isAnyMinister ||
      myFirstMinisterNations.length > 0);

  const todayClaimKeys = new Set(
    claims.filter((c) => c.day === world.day).map((c) => c.giftKey)
  );

  const awaitingAssentBills = bills.filter(
    (b) => b.status === 'awaiting_royal_assent' && (b.nationScope === 'uk' || b.nationScope === 'england')
  );
  const commonsBills = bills.filter(
    (b) => b.status === 'commons_debate' && (b.nationScope === 'uk' || b.nationScope === 'england')
  );
  const lordsBills = bills.filter(
    (b) => b.status === 'lords_review' && (b.nationScope === 'uk' || b.nationScope === 'england')
  );
  const sanctionedLaws = bills.filter((b) => b.status === 'royal_assent_granted');
  const archivedBills = bills.filter(
    (b) => b.status === 'vetoed_by_crown' || b.status === 'rejected'
  );

  const seasonMode = getUkSeasonMode(world.christmasMode);
  const seasonalGifts = getSeasonalGifts(seasonMode);
  const downingGift = seasonalGifts[1];
  const westminsterGift = seasonalGifts[2];
  const courtGift = seasonalGifts[3];

  const nonRoyaltyCitizens = citizens.filter((c) => !c.isRoyalty);
  const stateCompanies = companies.filter((c) => c.isStateOwned);
  const budgets = world.budgets || [];
  const activeVotingBudget = budgets.find((b) => b.status === 'voting');
  const sessions = world.legislativeSessions || [];
  const sessionMinutes = world.sessionMinutes || [];
  const minutas = world.minutas || [];

  async function handleProposeBill(e: React.FormEvent) {
    e.preventDefault();
    if (!billTitle.trim() || !billSummary.trim()) return;
    setBusy(true);
    try {
      const scopeLabel = billScope === 'uk' ? 'Reino Unido' : getNation(billScope).name;
      const formattedText =
        billArticles.length > 0
          ? formatLegalDocumentText({
              kind: 'bill',
              title: billTitle,
              summary: billSummary,
              articles: billArticles,
              scopeLabel,
            })
          : undefined;
      const next = await proposeBill(
        {
          title: billTitle,
          summary: billSummary,
          category: billCategory,
          chamber: billScope === 'uk' ? 'commons' : 'devolved',
          nationScope: billScope,
          articles: billArticles.length > 0 ? billArticles : undefined,
          formattedText,
          docUrl: billDocUrl || undefined,
          pdfName: billPdfName || undefined,
          pdfDataUrl: billPdfDataUrl || undefined,
        },
        sessionToken
      );
      onSnapshot(next);
      setBillTitle('');
      setBillSummary('');
      setBillArticles([]);
      setBillDocUrl('');
      setBillPdfName('');
      setBillPdfDataUrl('');
      onNotify('Projeto de Lei protocolado com sucesso!');
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Erro ao protocolar projeto.');
    } finally {
      setBusy(false);
    }
  }

  async function handleCreateSession(e: React.FormEvent, house: LegislativeHouseId) {
    e.preventDefault();
    if (!sessTitle.trim() || !sessDate || !sessTime) return;
    setBusy(true);
    try {
      const next = await createLegislativeSession(
        {
          house,
          title: sessTitle,
          scheduledDate: sessDate,
          scheduledTime: sessTime,
          agendaBillIds: sessBillIds,
          agendaNotes: sessNotes || undefined,
          docUrl: sessDocUrl || undefined,
          pdfName: sessPdfName || undefined,
          pdfDataUrl: sessPdfDataUrl || undefined,
        },
        sessionToken
      );
      onSnapshot(next);
      setSessTitle('');
      setSessNotes('');
      setSessBillIds([]);
      setSessDocUrl('');
      setSessPdfName('');
      setSessPdfDataUrl('');
      onNotify('Sessão Legislativa convocada e publicada na Gazeta Oficial do Reino Unido!');
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Erro ao convocar sessão.');
    } finally {
      setBusy(false);
    }
  }

  async function handleMarkAttendance(sessionId: string) {
    setBusy(true);
    try {
      const next = await markSessionAttendance(sessionId, sessionToken);
      onSnapshot(next);
      onNotify('Presença registrada na sessão!');
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Erro ao registrar presença.');
    } finally {
      setBusy(false);
    }
  }

  async function handleOpenVoting(sessionId: string) {
    setBusy(true);
    try {
      const next = await openSessionVoting(sessionId, sessionToken);
      onSnapshot(next);
      onNotify('Quórum atingido! Votação aberta na sessão.');
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Erro ao abrir votação.');
    } finally {
      setBusy(false);
    }
  }

  async function handleCloseSession(sessionId: string) {
    setBusy(true);
    try {
      const next = await closeSessionAndGenerateMinutes(sessionId, sessionToken);
      onSnapshot(next);
      onNotify('Sessão encerrada! Ata oficial lavrada e publicada.');
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Erro ao encerrar sessão.');
    } finally {
      setBusy(false);
    }
  }

  async function handleAdvanceBill(bill: Bill, nextStatus: Bill['status']) {
    setBusy(true);
    try {
      const next = await updateBillStatus(bill.id, nextStatus, sessionToken);
      onSnapshot(next);
      if (nextStatus === 'royal_assent_granted') onNotify(`Sanção Real concedida ao ${bill.number}!`);
      else if (nextStatus === 'vetoed_by_crown') onNotify(`Veto Real aplicado ao ${bill.number}.`);
      else if (nextStatus === 'lords_review') onNotify(`${bill.number} aprovado nos Comuns e enviado aos Lordes!`);
      else if (nextStatus === 'awaiting_royal_assent') onNotify(`${bill.number} revisado pelos Lordes e enviado à Coroa!`);
      else onNotify('Situação do projeto atualizada.');
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Operação não permitida.');
    } finally {
      setBusy(false);
    }
  }

  async function handleClaimSpeaker(house: 'commons' | 'lords', role: 'president' | 'vice' = 'president') {
    setBusy(true);
    try {
      const next = await claimHouseSpeaker(house, role, sessionToken);
      onSnapshot(next);
      onNotify(
        house === 'commons'
          ? role === 'vice'
            ? 'Você assumiu a Vice-Presidência da Casa dos Comuns!'
            : 'Você assumiu a Presidência da Casa dos Comuns!'
          : role === 'vice'
          ? 'Você assumiu a Vice-Presidência da Casa dos Lordes!'
          : 'Você assumiu a Presidência da Casa dos Lordes!'
      );
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Não foi possível assumir o cargo de liderança.');
    } finally {
      setBusy(false);
    }
  }

  async function handleCrownInvitePM(targetUid?: string) {
    setBusy(true);
    try {
      const next = await crownInvitePrimeMinister(targetUid || undefined, sessionToken);
      onSnapshot(next);
      onNotify('Convite Real formal enviado para formação do Governo em 10 Downing Street!');
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Erro ao enviar Convite Real para Primeiro-Ministro.');
    } finally {
      setBusy(false);
    }
  }

  async function handleAcceptPMInvite() {
    setBusy(true);
    try {
      const next = await acceptPrimeMinisterInvite(sessionToken);
      onSnapshot(next);
      onNotify('Você aceitou o Convite Real e assumiu como Primeiro-Ministro do Reino Unido!');
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Não foi possível aceitar o Convite Real.');
    } finally {
      setBusy(false);
    }
  }

  async function handleAppointDeputyPM(userId: string | null) {
    setBusy(true);
    try {
      const next = await appointDeputyPM(userId, sessionToken);
      onSnapshot(next);
      setDeputyPmPick('');
      onNotify(
        userId
          ? 'Vice-Primeiro-Ministro(a) do Reino Unido nomeado(a) com sucesso!'
          : 'Vice-Primeiro-Ministro(a) exonerado(a).'
      );
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Erro ao atualizar Vice-Primeiro-Ministro.');
    } finally {
      setBusy(false);
    }
  }

  async function handleCbLeadership(role: 'president' | 'vice', targetUserId?: string | null) {
    setBusy(true);
    try {
      const next = await claimOrAssignOrganLeadership('monetaryCommittee', role, targetUserId, sessionToken);
      onSnapshot(next);
      setCbLeaderPick((p) => ({ ...p, [role]: '' }));
      onNotify(
        role === 'president'
          ? 'Presidência do Banco Central atualizada!'
          : 'Vice-Presidência do Banco Central atualizada!'
      );
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Erro ao atualizar liderança do Banco Central.');
    } finally {
      setBusy(false);
    }
  }

  async function handleCreateCPI(e: React.FormEvent) {
    e.preventDefault();
    if (!cpiTitle.trim() || !cpiTarget.trim()) return;
    setBusy(true);
    try {
      const next = await createCPI({ title: cpiTitle, target: cpiTarget, reason: cpiReason }, sessionToken);
      onSnapshot(next);
      setCpiTitle('');
      setCpiTarget('');
      setCpiReason('');
      onNotify('Requerimento de Comissão de Inquérito protocolado em Westminster!');
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Erro ao abrir comissão.');
    } finally {
      setBusy(false);
    }
  }

  async function handleSupportCPI(cpiId: string) {
    setBusy(true);
    try {
      const next = await supportCPI(cpiId, sessionToken);
      onSnapshot(next);
      onNotify('Apoio registrado na comissão de inquérito!');
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Erro ao apoiar comissão.');
    } finally {
      setBusy(false);
    }
  }

  async function handleAppointMinister(e: React.FormEvent) {
    e.preventDefault();
    if (!appointeeUid) return;
    setBusy(true);
    try {
      const next = await appointCabinetMinister(selectedMinistry, appointeeUid, sessionToken);
      onSnapshot(next);
      setAppointeeUid('');
      onNotify('Secretário(a) de Estado nomeado(a) em 10 Downing Street!');
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Erro na nomeação.');
    } finally {
      setBusy(false);
    }
  }

  async function handleAppointNotary(e: React.FormEvent) {
    e.preventDefault();
    if (!notaryAppointeeUid) return;
    setBusy(true);
    try {
      const next = await appointNotaryStaff(
        { userId: notaryAppointeeUid, action: notaryRoleChoice },
        sessionToken
      );
      onSnapshot(next);
      setNotaryAppointeeUid('');
      onNotify(
        notaryRoleChoice === 'appoint_head'
          ? 'Responsável pelo Cartório Público nomeado(a)!'
          : 'Tabelião(ã) nomeado(a) para o Cartório Público!'
      );
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Erro ao nomear servidor do Cartório.');
    } finally {
      setBusy(false);
    }
  }

  async function handleNotaryStaffAction(userId: string, action: 'appoint_head' | 'dismiss') {
    setBusy(true);
    try {
      const next = await appointNotaryStaff({ userId, action }, sessionToken);
      onSnapshot(next);
      onNotify(
        action === 'dismiss'
          ? 'Servidor exonerado do Cartório Público.'
          : 'Responsável pelo Cartório Público atualizado!'
      );
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Erro na gestão do Cartório.');
    } finally {
      setBusy(false);
    }
  }

  async function handleCreateMinuta(e: React.FormEvent) {
    e.preventDefault();
    if (!minutaTitle.trim() || !minutaBody.trim()) return;
    setBusy(true);
    try {
      const targetMinistry = isPM ? minutaMinistryId : myCabinetMinistryId || minutaMinistryId;
      const next = await createMinuta(
        {
          type: minutaType,
          ministryId: targetMinistry,
          title: minutaTitle,
          body: minutaBody,
          scope: minutaScope,
          targetUserId: minutaTargetUid || undefined,
          docUrl: minutaDocUrl || undefined,
          pdfName: minutaPdfName || undefined,
          pdfDataUrl: minutaPdfDataUrl || undefined,
        },
        sessionToken
      );
      onSnapshot(next);
      setMinutaTitle('');
      setMinutaBody('');
      setMinutaTargetUid('');
      setMinutaDocUrl('');
      setMinutaPdfName('');
      setMinutaPdfDataUrl('');
      onNotify('Minuta ministerial enviada ao Gabinete do Primeiro-Ministro!');
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Erro ao enviar minuta.');
    } finally {
      setBusy(false);
    }
  }

  async function handleReviewMinuta(minutaId: string, decision: 'approved' | 'rejected') {
    setBusy(true);
    try {
      const next = await reviewMinuta(minutaId, decision, minutaNotesDraft[minutaId], sessionToken);
      onSnapshot(next);
      onNotify(
        decision === 'approved'
          ? 'Minuta aprovada e encaminhada oficialmente!'
          : 'Minuta devolvida para revisão ministerial.'
      );
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Erro ao analisar minuta.');
    } finally {
      setBusy(false);
    }
  }

  async function handleCreateDecree(e: React.FormEvent, overrideScope?: 'uk' | NationId) {
    e.preventDefault();
    if (!decTitle.trim() || !decBody.trim()) return;
    setBusy(true);
    try {
      const effectiveScope =
        overrideScope ??
        (!isPM && myFirstMinisterNations.length > 0 && decScope === 'uk'
          ? myFirstMinisterNations[0].id
          : decScope);
      const scopeLabel = effectiveScope === 'uk' ? 'Reino Unido' : getNation(effectiveScope).name;
      const formattedText =
        decArticles.length > 0
          ? formatLegalDocumentText({
              kind: 'decree',
              title: decTitle,
              summary: decBody,
              articles: decArticles,
              scopeLabel,
            })
          : undefined;
      const next = await createExecutiveDecree(
        {
          title: decTitle,
          body: decBody,
          scope: effectiveScope,
          articles: decArticles.length > 0 ? decArticles : undefined,
          formattedText,
          docUrl: decDocUrl || undefined,
          pdfName: decPdfName || undefined,
          pdfDataUrl: decPdfDataUrl || undefined,
        },
        sessionToken
      );
      onSnapshot(next);
      setDecTitle('');
      setDecBody('');
      setDecArticles([]);
      setDecDocUrl('');
      setDecPdfName('');
      setDecPdfDataUrl('');
      onNotify('Decreto Executivo publicado com assinatura eletrônica oficial e arquivado na Coroa Real!');
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Erro ao editar decreto.');
    } finally {
      setBusy(false);
    }
  }

  async function handleCreateRoyalDecree(e: React.FormEvent) {
    e.preventDefault();
    if (!isRoyalAdmin || !royalDecTitle.trim() || !royalDecBody.trim()) return;
    setBusy(true);
    try {
      const scopeLabel = royalDecScope === 'uk' ? 'Reino Unido' : getNation(royalDecScope).name;
      const formattedText =
        royalDecArticles.length > 0
          ? formatLegalDocumentText({
              kind: 'royal_decree',
              title: royalDecTitle,
              summary: royalDecBody,
              articles: royalDecArticles,
              scopeLabel,
            })
          : undefined;
      const next = await createExecutiveDecree(
        {
          title: royalDecTitle,
          body: royalDecBody,
          scope: royalDecScope,
          articles: royalDecArticles.length > 0 ? royalDecArticles : undefined,
          formattedText,
          docUrl: royalDecDocUrl || undefined,
          pdfName: royalDecPdfName || undefined,
          pdfDataUrl: royalDecPdfDataUrl || undefined,
        },
        sessionToken
      );
      onSnapshot(next);
      setRoyalDecTitle('');
      setRoyalDecBody('');
      setRoyalDecArticles([]);
      setRoyalDecDocUrl('');
      setRoyalDecPdfName('');
      setRoyalDecPdfDataUrl('');
      onNotify('Decreto Real assinado com Assinatura Eletrônica e Selo Real da Coroa Britânica!');
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Erro ao assinar Decreto Real.');
    } finally {
      setBusy(false);
    }
  }

  async function handleRevokeDecree(decreeId: string) {
    setBusy(true);
    try {
      const next = await revokeExecutiveDecree(decreeId, sessionToken);
      onSnapshot(next);
      onNotify('Decreto revogado e publicado na Gazeta Oficial do Reino Unido!');
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Erro ao revogar decreto.');
    } finally {
      setBusy(false);
    }
  }

  async function handleCreateTender(e: React.FormEvent) {
    e.preventDefault();
    if (!tenTitle.trim() || !tenDesc.trim()) return;
    setBusy(true);
    try {
      const next = await createPublicTender(
        { title: tenTitle, description: tenDesc, budgetGBP: Number(tenBudget) || 1000, scope: 'uk' },
        sessionToken
      );
      onSnapshot(next);
      setTenTitle('');
      setTenDesc('');
      onNotify('Licitação Pública aberta pelo Governo!');
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Erro ao abrir licitação.');
    } finally {
      setBusy(false);
    }
  }

  async function handleAwardTender(tenderId: string, proposalId: string) {
    setBusy(true);
    try {
      const next = await awardPublicTender(tenderId, proposalId, sessionToken);
      onSnapshot(next);
      onNotify('Contrato homologado e pago pelo Tesouro Real!');
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Erro ao adjudicar licitação.');
    } finally {
      setBusy(false);
    }
  }

  async function handleProposeBudget(e: React.FormEvent) {
    e.preventDefault();
    if (!canProposeBudget) return;
    setBusy(true);
    try {
      const officeSalariesGBP: Record<string, number> = {};
      for (const o of SALARY_OFFICES) {
        officeSalariesGBP[o.key] = Math.max(0, Math.round(Number(officeSalariesDraft[o.key]) || 0));
      }
      const stateCompanyTransfersGBP: Record<string, number> = {};
      for (const comp of stateCompanies) {
        stateCompanyTransfersGBP[comp.id] = Math.max(0, Math.round(Number(stateTransfersDraft[comp.id]) || 0));
      }
      const parsedTaxRate = parseFlexibleDecimal(budgetTaxRate);
      if (!Number.isFinite(parsedTaxRate) || parsedTaxRate < 1 || parsedTaxRate > 80) {
        onNotify('Informe uma alíquota de imposto válida entre 1% e 80%.');
        setBusy(false);
        return;
      }
      const next = await proposeGovernmentBudget(
        {
          title: budgetTitle,
          summary: budgetSummary,
          taxRatePct: Math.round(parsedTaxRate * 100) / 100,
          educationGBP: Math.max(0, parseFlexibleDecimal(eduAlloc) || 0),
          justiceSecurityGBP: Math.max(0, parseFlexibleDecimal(justAlloc) || 0),
          tradeTechGBP: Math.max(0, parseFlexibleDecimal(tradeAlloc) || 0),
          devolvedTransfersGBP: Math.max(0, parseFlexibleDecimal(devolvedAlloc) || 0),
          publicDebtServiceGBP: Math.max(0, parseFlexibleDecimal(debtAlloc) || 0),
          officeSalariesGBP,
          stateCompanyTransfersGBP,
          docUrl: budgetDocUrl || undefined,
          pdfName: budgetPdfName || undefined,
          pdfDataUrl: budgetPdfDataUrl || undefined,
          reviseBudgetId,
        },
        sessionToken
      );
      onSnapshot(next);
      setReviseBudgetId(undefined);
      setBudgetDocUrl('');
      setBudgetPdfName('');
      setBudgetPdfDataUrl('');
      onNotify('Orçamento do Governo enviado à Casa dos Comuns!');
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Erro ao enviar orçamento.');
    } finally {
      setBusy(false);
    }
  }

  async function handleVoteBudget(budgetId: string, approve: boolean) {
    setBusy(true);
    try {
      const next = await voteGovernmentBudget(budgetId, approve, sessionToken);
      onSnapshot(next);
      onNotify(approve ? 'Voto favorável ao Orçamento registrado!' : 'Voto pela rejeição/revisão registrado!');
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Erro ao votar no orçamento.');
    } finally {
      setBusy(false);
    }
  }

  async function handlePayPayroll(budgetId: string) {
    setBusy(true);
    try {
      const next = await payBudgetPayroll(budgetId, sessionToken);
      onSnapshot(next);
      onNotify('Folha salarial pública e repasses às estatais pagos com sucesso!');
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Erro ao pagar folha salarial.');
    } finally {
      setBusy(false);
    }
  }

  async function handleUpdateBankRate(e: React.FormEvent) {
    e.preventDefault();
    const parsedRate = parseFlexibleDecimal(bankRateDraft);
    if (!Number.isFinite(parsedRate) || parsedRate < 0.25 || parsedRate > 25) {
      onNotify('Informe uma Taxa Básica de Juros válida entre 0,25% e 25%.');
      return;
    }
    setBusy(true);
    try {
      const next = await setBankRate(Math.round(parsedRate * 100) / 100, sessionToken);
      onSnapshot(next);
      onNotify('Taxa Básica de Juros atualizada pelo Banco Central do Reino Unido!');
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Erro ao atualizar juros.');
    } finally {
      setBusy(false);
    }
  }

  async function handlePublishCbMinute(e: React.FormEvent) {
    e.preventDefault();
    if (!cbMinuteTitle.trim() || !cbMinuteSummary.trim()) return;
    setBusy(true);
    try {
      const next = await publishCentralBankMinute(
        {
          title: cbMinuteTitle,
          summary: cbMinuteSummary,
          docUrl: cbMinuteDocUrl || undefined,
          pdfName: cbMinutePdfName || undefined,
          pdfDataUrl: cbMinutePdfDataUrl || undefined,
        },
        sessionToken
      );
      onSnapshot(next);
      setCbMinuteTitle('');
      setCbMinuteSummary('');
      setCbMinuteDocUrl('');
      setCbMinutePdfName('');
      setCbMinutePdfDataUrl('');
      onNotify('Ata do Comitê de Política Monetária publicada oficialmente!');
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Erro ao publicar ata do Banco Central.');
    } finally {
      setBusy(false);
    }
  }

  async function handleResignOfficePowers() {
    setBusy(true);
    try {
      const next = await resignOffice(sessionToken);
      onSnapshot(next);
      setConfirmResignPowers(false);
      onNotify('Renúncia confirmada! Cargo limpo no Firebase e vaga liberada.');
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Não foi possível renunciar ao cargo.');
    } finally {
      setBusy(false);
    }
  }

  async function handleNominateSabatina(e: React.FormEvent) {
    e.preventDefault();
    if (!sabatinaCandidateUid) return;
    setBusy(true);
    try {
      const targetOrgan: 'monetaryCommittee' | 'stateCompanyPresident' =
        sabatinaOrgan === 'nsiDirector' ? 'stateCompanyPresident' : sabatinaOrgan;
      const targetCompanyId =
        sabatinaOrgan === 'nsiDirector'
          ? nsiCompany?.id || NSI_COMPANY_ID
          : sabatinaOrgan === 'stateCompanyPresident'
            ? sabatinaCompanyId
            : undefined;
      const next = await nominateSabatina(
        sabatinaCandidateUid,
        targetOrgan,
        targetCompanyId,
        sessionToken
      );
      onSnapshot(next);
      setSabatinaCandidateUid('');
      onNotify('Indicação enviada para Sabatina no Parlamento!');
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Erro na indicação.');
    } finally {
      setBusy(false);
    }
  }

  async function handleNominateNsiDirector(e: React.FormEvent) {
    e.preventDefault();
    if (!nsiNomineeUid) return;
    setBusy(true);
    try {
      const next = await nominateSabatina(
        nsiNomineeUid,
        'stateCompanyPresident',
        nsiCompany?.id || NSI_COMPANY_ID,
        sessionToken
      );
      onSnapshot(next);
      setNsiNomineeUid('');
      onNotify('Indicação para Diretor-Executivo da NS&I enviada para Sabatina no Parlamento!');
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Erro ao indicar Diretor-Executivo da NS&I.');
    } finally {
      setBusy(false);
    }
  }

  async function handleSaveNsiRate(e: React.FormEvent) {
    e.preventDefault();
    const parsed = Number(nsiRateDraft || (nsiCompany?.savingsInterestRatePct ?? 4.25));
    if (!Number.isFinite(parsed) || parsed < 0 || parsed > 25) {
      onNotify('Informe uma taxa de rendimento anual válida entre 0% e 25%.');
      return;
    }
    setBusy(true);
    try {
      const next = await configureBankParameters(
        nsiCompany?.id || NSI_COMPANY_ID,
        { savingsInterestRatePct: Math.round(parsed * 100) / 100 },
        sessionToken
      );
      onSnapshot(next);
      setNsiRateDraft('');
      onNotify(`Taxa anual da Poupança Estatal (NS&I) atualizada para ${parsed.toFixed(2)}% a.a.!`);
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Erro ao atualizar taxa da Poupança NS&I.');
    } finally {
      setBusy(false);
    }
  }

  async function handleVoteSabatina(sabId: string, approve: boolean) {
    setBusy(true);
    try {
      const next = await voteSabatina(sabId, approve, sessionToken);
      onSnapshot(next);
      onNotify('Voto registrado na Sabatina Parlamentar!');
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Erro ao votar na sabatina.');
    } finally {
      setBusy(false);
    }
  }

  const royalHouseMembers = citizens.filter((c) => c.isRoyalty || c.isRoyalMember);
  const canGrantRoyalTitles = Boolean(me.isRoyalty || me.isRoyalMember);

  async function handleRoyalFamilyGrantTitle(e: React.FormEvent) {
    e.preventDefault();
    if (!royalTargetUid) return;
    setBusy(true);
    try {
      const next = await royalUpdateCitizen(
        { userId: royalTargetUid, royalTitle: royalTitlePick },
        sessionToken
      );
      onSnapshot(next);
      onNotify('Título de nobreza concedido e registrado na Gazeta Real!');
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Erro ao conceder título.');
    } finally {
      setBusy(false);
    }
  }

  function renderSessionPanel(
    house: LegislativeHouseId,
    houseLabel: string,
    houseBills: Bill[],
    canPreside: boolean,
    canAttend: boolean
  ) {
    const houseSessions = sessions.filter((s) => s.house === house);
    const houseMinutes = sessionMinutes.filter((m) => m.house === house);

    return (
      <div className="bg-[var(--card)] border border-[var(--line)] rounded-2xl p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <CalendarClock className="w-5 h-5 text-amber-300" />
            <div>
              <h3 className="font-display text-lg font-bold">
                Sessões Legislativas, Quórum & Atas · {houseLabel}
              </h3>
              <p className="text-xs text-[var(--ink-soft)]">
                A Presidência da Casa convoca a sessão com pauta e documentos. O quórum mínimo de presença libera a votação e o encerramento gera a Ata automática.
              </p>
            </div>
          </div>
          <span className="text-[11px] font-mono-num px-2.5 py-1 rounded-full bg-[var(--paper)] border border-[var(--line)]">
            {houseSessions.filter((s) => s.status !== 'closed').length} ativa(s) · {houseMinutes.length} ata(s)
          </span>
        </div>

        {canPreside && (
          <form
            onSubmit={(e) => handleCreateSession(e, house)}
            className="p-4 rounded-2xl bg-[var(--paper)] border border-[var(--line)] space-y-3"
          >
            <div className="text-xs font-bold text-amber-300">Convocar Nova Sessão em {houseLabel}</div>
            <div className="grid grid-cols-1 sm:grid-cols-12 gap-2">
              <input
                type="text"
                required
                value={sessTitle}
                onChange={(e) => setSessTitle(e.target.value)}
                placeholder="Título da Sessão (ex: 12ª Sessão Ordinária de Deliberação)"
                className="sm:col-span-6 px-3 py-2 rounded-xl border border-[var(--line)] bg-[var(--card)] text-xs"
              />
              <input
                type="date"
                required
                value={sessDate}
                onChange={(e) => setSessDate(e.target.value)}
                className="sm:col-span-3 px-3 py-2 rounded-xl border border-[var(--line)] bg-[var(--card)] text-xs font-mono-num"
              />
              <input
                type="time"
                required
                value={sessTime}
                onChange={(e) => setSessTime(e.target.value)}
                className="sm:col-span-3 px-3 py-2 rounded-xl border border-[var(--line)] bg-[var(--card)] text-xs font-mono-num"
              />
            </div>

            {houseBills.length > 0 && (
              <div className="space-y-1.5">
                <div className="text-[11px] text-[var(--ink-soft)]">Projetos na Ordem do Dia (Pauta):</div>
                <div className="flex flex-wrap gap-2">
                  {houseBills.map((b) => {
                    const checked = sessBillIds.includes(b.id);
                    return (
                      <label
                        key={b.id}
                        className={`cursor-pointer px-2.5 py-1 rounded-lg border text-[11px] flex items-center gap-1.5 ${
                          checked
                            ? 'bg-[#012169] border-amber-300 text-white font-semibold'
                            : 'bg-[var(--card)] border-[var(--line)] text-[var(--ink-soft)]'
                        }`}
                      >
                        <input
                          type="checkbox"
                          checked={checked}
                          onChange={(e) =>
                            setSessBillIds((prev) =>
                              e.target.checked ? [...prev, b.id] : prev.filter((x) => x !== b.id)
                            )
                          }
                          className="hidden"
                        />
                        <span>{b.number}: {b.title}</span>
                      </label>
                    );
                  })}
                </div>
              </div>
            )}

            <input
              type="text"
              value={sessNotes}
              onChange={(e) => setSessNotes(e.target.value)}
              placeholder="Instruções e notas da pauta (opcional)"
              className="w-full px-3 py-2 rounded-xl border border-[var(--line)] bg-[var(--card)] text-xs"
            />

            <AttachmentPicker
              docUrl={sessDocUrl}
              pdfName={sessPdfName}
              pdfDataUrl={sessPdfDataUrl}
              onChangeDocUrl={setSessDocUrl}
              onChangePdf={(n, d) => {
                setSessPdfName(n);
                setSessPdfDataUrl(d);
              }}
              onError={onNotify}
            />

            <button
              type="submit"
              disabled={busy}
              className="px-4 py-2 rounded-xl bg-amber-400 hover:bg-amber-300 text-slate-950 text-xs font-bold"
            >
              Convocar Sessão & Publicar no Diário
            </button>
          </form>
        )}

        {/* Active & Scheduled Sessions */}
        {houseSessions.length > 0 && (
          <div className="space-y-2.5">
            {houseSessions.slice(0, 6).map((s) => {
              const present = s.attendees.some((a) => a.userId === me.userId);
              const quorumMet = s.attendees.length >= s.quorumRequired;
              const pct = Math.min(100, Math.round((s.attendees.length / Math.max(1, s.quorumRequired)) * 100));
              return (
                <div key={s.id} className="p-4 rounded-xl bg-[var(--paper)] border border-[var(--line)] space-y-2.5 text-xs">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div>
                      <div className="font-bold text-sm">{s.title}</div>
                      <div className="text-[11px] text-[var(--ink-soft)]">
                        Data: {s.scheduledDate} às {s.scheduledTime} · Presidência: {s.presidingName}
                      </div>
                    </div>
                    <span
                      className={`px-2.5 py-0.5 rounded-full text-[10px] font-bold uppercase ${
                        s.status === 'voting'
                          ? 'bg-emerald-600 text-white'
                          : s.status === 'closed'
                          ? 'bg-slate-600 text-white'
                          : 'bg-amber-400 text-slate-950'
                      }`}
                    >
                      {s.status === 'voting'
                        ? 'Votação Liberada'
                        : s.status === 'closed'
                        ? 'Sessão Encerrada'
                        : 'Aguardando Quórum'}
                    </span>
                  </div>

                  {s.agendaNotes && <p className="text-[var(--ink-soft)]">{s.agendaNotes}</p>}

                  <div className="space-y-1">
                    <div className="flex items-center justify-between text-[11px] font-mono-num">
                      <span>Quórum de Presença: {s.attendees.length} / {s.quorumRequired}</span>
                      <span className={quorumMet ? 'text-emerald-300 font-bold' : 'text-amber-300'}>
                        {quorumMet ? 'Quórum atingido' : 'Aguardando presenças'}
                      </span>
                    </div>
                    <div className="w-full h-2 rounded-full bg-[var(--paper-2)] overflow-hidden">
                      <div
                        className={`h-full transition-all ${quorumMet ? 'bg-emerald-500' : 'bg-amber-400'}`}
                        style={{ width: `${pct}%` }}
                      />
                    </div>
                    <div className="text-[11px] text-[var(--ink-soft)]">
                      Presentes: {s.attendees.map((a) => `${a.nome} (${getPartyCodeOrLabel(a.party)})`).join(', ') || 'nenhum'}
                    </div>
                  </div>

                  <AttachmentBadges docUrl={s.docUrl} pdfName={s.pdfName} pdfDataUrl={s.pdfDataUrl} />

                  {s.status !== 'closed' && (
                    <div className="flex flex-wrap gap-2 pt-1">
                      {canAttend && !present && !isRoyalAdmin && (
                        <button
                          type="button"
                          disabled={busy}
                          onClick={() => handleMarkAttendance(s.id)}
                          className="px-3 py-1.5 rounded-lg bg-[#012169] text-white font-bold"
                        >
                          Registrar Presença
                        </button>
                      )}
                      {present && (
                        <span className="px-2.5 py-1.5 rounded-lg bg-emerald-500/20 text-emerald-300 font-bold">
                          Presença Confirmada
                        </span>
                      )}
                      {canPreside && !s.votingOpen && quorumMet && (
                        <button
                          type="button"
                          disabled={busy}
                          onClick={() => handleOpenVoting(s.id)}
                          className="px-3 py-1.5 rounded-lg bg-emerald-600 text-white font-bold"
                        >
                          Liberar Votação em Plenário
                        </button>
                      )}
                      {canPreside && (
                        <button
                          type="button"
                          disabled={busy}
                          onClick={() => handleCloseSession(s.id)}
                          className="px-3 py-1.5 rounded-lg bg-amber-400 text-slate-950 font-bold"
                        >
                          Encerrar Sessão & Gerar Ata
                        </button>
                      )}
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        )}

        {/* Auto-Generated Minutes */}
        {houseMinutes.length > 0 && (
          <div className="pt-2 border-t border-[var(--line)] space-y-2">
            <h4 className="text-xs font-bold uppercase tracking-wider text-amber-300">
              Atas Oficiais Lavradas ({houseMinutes.length})
            </h4>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-2.5">
              {houseMinutes.slice(0, 6).map((m) => (
                <div key={m.id} className="p-3 rounded-xl bg-[var(--paper)] border border-[var(--line)] text-xs space-y-1.5">
                  <div className="font-bold text-amber-200">{m.title}</div>
                  <div className="text-[11px] text-[var(--ink-soft)]">
                    {m.scheduledDate} às {m.scheduledTime} · Presidência: {m.presidingName}
                  </div>
                  <div className="text-[11px]">
                    <strong>Presentes ({m.attendees.length}):</strong> {m.attendees.join(', ')}
                  </div>
                  {m.agendaSummary.length > 0 && (
                    <ul className="list-disc list-inside text-[11px] text-[var(--ink-soft)] space-y-0.5">
                      {m.agendaSummary.map((line, i) => (
                        <li key={i}>{line}</li>
                      ))}
                    </ul>
                  )}
                  <AttachmentBadges docUrl={m.docUrl} pdfName={m.pdfName} pdfDataUrl={m.pdfDataUrl} />
                </div>
              ))}
            </div>
          </div>
        )}
      </div>
    );
  }

  return (
    <div className="space-y-5">
      {/* Sub-Navigation: Coroa Real separada + demais Poderes e Banco da Inglaterra sem cortes */}
      <div className="flex flex-wrap items-center gap-1.5 p-1.5 rounded-2xl bg-[#0a192f] border border-[#1E3560] shadow-xs">
        {[
          { id: 'crown' as const, label: 'Coroa Real', icon: Crown, separated: true },
          { id: 'executive' as const, label: '10 Downing Street', icon: Building2 },
          { id: 'bank' as const, label: 'Banco da Inglaterra', icon: Landmark },
          { id: 'commons' as const, label: 'Casa dos Comuns', icon: Landmark },
          { id: 'lords' as const, label: 'Casa dos Lordes', icon: ScrollText },
          ...(!isEnglandResident
            ? [
                {
                  id: 'devolved' as const,
                  label: lockedDevolvedRegion
                    ? `Região · ${getNation(lockedDevolvedRegion).name}`
                    : 'Nações & Regiões',
                  icon: Compass,
                },
              ]
            : []),
          { id: 'judiciary' as const, label: 'Justiça & Órgãos', icon: Scale },
        ].map((item) => {
          const Icon = item.icon;
          const active = sub === item.id;
          return (
            <React.Fragment key={item.id}>
              <button
                type="button"
                onClick={() => setSub(item.id)}
                className={`px-3.5 py-2 rounded-xl text-xs font-semibold transition-all whitespace-nowrap shrink-0 flex items-center gap-1.5 border ${
                  active
                    ? 'bg-[#122952] text-[#d4af37] border-[#d4af37]/70 shadow-xs'
                    : 'border-transparent text-slate-300 hover:text-white hover:bg-[#102447]'
                }`}
              >
                <Icon className={`w-3.5 h-3.5 shrink-0 ${active ? 'text-[#d4af37]' : 'text-slate-400'}`} />
                <span>{item.label}</span>
              </button>
              {item.separated && <span className="hidden sm:inline-block h-5 w-px bg-[#d4af37]/30 shrink-0 mx-0.5" aria-hidden="true" />}
            </React.Fragment>
          );
        })}
      </div>

      {!isRoyalAdmin && resignableOffices.length > 0 && (
        <div className="p-3.5 rounded-2xl bg-amber-500/12 border border-amber-400/35 flex flex-wrap items-center justify-between gap-3 text-xs">
          <div>
            <span className="font-bold text-amber-200">Seu(s) Cargo(s) Ativo(s): </span>
            <span className="text-[var(--ink)]">{resignableOffices.join(' · ')}</span>
          </div>
          {!confirmResignPowers ? (
            <button
              type="button"
              disabled={busy}
              onClick={() => setConfirmResignPowers(true)}
              className="px-3.5 py-1.5 rounded-xl bg-amber-500 hover:bg-amber-400 text-slate-950 font-bold shrink-0"
            >
              Renunciar ao Cargo
            </button>
          ) : (
            <div className="flex flex-wrap items-center gap-2">
              <span className="text-[11px] text-amber-100">Confirmar renúncia e liberar vaga?</span>
              <button
                type="button"
                disabled={busy}
                onClick={handleResignOfficePowers}
                className="px-3 py-1.5 rounded-xl bg-rose-600 hover:bg-rose-500 text-white font-bold"
              >
                Confirmar Renúncia
              </button>
              <button
                type="button"
                onClick={() => setConfirmResignPowers(false)}
                className="px-3 py-1.5 rounded-xl border border-[var(--line)] text-white"
              >
                Cancelar
              </button>
            </div>
          )}
        </div>
      )}

      {/* 1. A COROA & FAMÍLIA REAL */}
      {sub === 'crown' && (
        <div className="space-y-5">
          <InstitutionBanner
            src={UK_ASSETS.buckingham}
            alt="Palácio de Buckingham — Família Real"
            subtitle="Chefe de Estado · Sanção Real & Honrarias"
            title={world.monarchName}
            badge={
              isRoyalAdmin ? (
                <button
                  type="button"
                  onClick={onOpenRoyalAdmin}
                  className="px-3.5 py-2 rounded-xl bg-[#d4af37] hover:bg-amber-400 text-[#0a192f] text-xs font-bold flex items-center gap-1.5"
                >
                  <CrownSvg className="w-4 h-4" />
                  <span>Painel da Coroa</span>
                </button>
              ) : undefined
            }
          />

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
            {[
              {
                id: 'casa_real' as const,
                title: 'Casa Real',
                meta: `Convite Real & Família (${royalHouseMembers.length})`,
                icon: Crown,
              },
              {
                id: 'sancao' as const,
                title: 'Sanção & Decretos',
                meta: `${awaitingAssentBills.length} aguardando sanção`,
                icon: FileCheck2,
              },
              {
                id: 'arquivo' as const,
                title: 'Títulos & Arquivo',
                meta: `${sanctionedLaws.length} leis · ${(world.decrees || []).length} decretos`,
                icon: Award,
              },
            ].map((block) => {
              const Icon = block.icon;
              const active = crownSub === block.id;
              return (
                <button
                  key={block.id}
                  type="button"
                  onClick={() => setCrownSub(block.id)}
                  className={`group p-3.5 rounded-2xl border text-left transition-all flex items-start gap-3 ${
                    active
                      ? 'bg-[#10264a] border-[#d4af37] ring-1 ring-[#d4af37]/45 shadow-md'
                      : 'bg-[#0a192f] border-[#1E3560] hover:border-[#d4af37]/50 hover:bg-[#0e2140]'
                  }`}
                >
                  <div
                    className={`w-9 h-9 rounded-xl flex items-center justify-center shrink-0 border transition-colors ${
                      active
                        ? 'bg-[#d4af37]/20 border-[#d4af37]/65 text-[#d4af37]'
                        : 'bg-[#102447] border-[#d4af37]/25 text-[#d4af37]/85 group-hover:text-[#d4af37]'
                    }`}
                  >
                    <Icon className="w-4 h-4" />
                  </div>
                  <div className="min-w-0 flex-1">
                    <div className="text-xs sm:text-[13px] font-bold text-white leading-snug break-words">
                      {block.title}
                    </div>
                    <div className="text-[10px] font-mono-num text-[#d4af37]/90 mt-0.5 leading-snug">
                      {block.meta}
                    </div>
                  </div>
                </button>
              );
            })}
          </div>

          {crownSub === 'casa_real' && (
            <>
          <div className="p-4 rounded-2xl bg-[#0D1D3A] border border-[#D4AF37]/30 text-xs leading-relaxed text-slate-200">
            <strong className="text-[#D4AF37]">Separação de Poderes Multijogador:</strong> A Família Real não vota na Casa dos Comuns nem nos Lordes, não nomeia Ministros de Downing Street e não julga processos judiciais. Seu papel constitucional é o Discurso do Trono, o <strong>Convite Real ao Primeiro-Ministro</strong> indicado pela maioria parlamentar, a <strong>Sanção Real / Veto Real</strong> após a aprovação das duas Casas e a concessão de <strong>Títulos de Nobreza</strong>.
          </div>

          {/* Convite Real Parlamentar ao Primeiro-Ministro */}
          {(() => {
            const nom = world.pmNomination;
            const nomCit = nom ? citizens.find((c) => c.userId === nom.userId) : undefined;
            const nomPartyObj = nom ? getParty(nom.party) : null;
            const nomUnaffiliated = nom ? isUnaffiliatedParty(nom.party) : true;
            const effectiveInviteUid = pmInviteTargetUid || nom?.userId || '';
            return (
              <div className="bg-[var(--card)] border border-amber-400/40 rounded-2xl p-5 space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <CrownSvg className="w-5 h-5" />
                    <div>
                      <h3 className="font-display text-lg font-bold">
                        Convite Real para Formação de Governo (Primeiro-Ministro)
                      </h3>
                      <p className="text-xs text-[var(--ink-soft)]">
                        No sistema parlamentarista britânico, o líder da maioria ou coalizão na Casa dos Comuns é convidado pela Monarca e aceita o convite para assumir 10 Downing Street.
                      </p>
                    </div>
                  </div>
                  {nom && (
                    <span
                      className={`px-2.5 py-1 rounded-lg text-[10px] font-bold uppercase ${
                        nom.status === 'accepted'
                          ? 'bg-emerald-600 text-white'
                          : nom.status === 'invited'
                          ? 'bg-sky-600 text-white'
                          : 'bg-amber-400 text-slate-950'
                      }`}
                    >
                      {nom.status === 'accepted'
                        ? 'Convite Aceito · Empossado'
                        : nom.status === 'invited'
                        ? 'Convite Real Enviado · Aguardando Aceite'
                        : 'Maioria Definida · Aguardando Convite Real'}
                    </span>
                  )}
                </div>

                {nom ? (
                  <div className="p-3.5 rounded-xl bg-[var(--paper)] border border-[var(--line)] flex flex-wrap items-center justify-between gap-3 text-xs">
                    <div className="flex items-center gap-3 min-w-0">
                      <CitizenAvatar
                        avatarUrl={nomCit?.avatarUrl}
                        avatar={nomCit?.avatar}
                        name={nom.nome}
                        partyColor={nomUnaffiliated ? '#64748B' : nomPartyObj?.color}
                        sizeClass="w-11 h-11"
                        textClass="text-lg"
                        roundedClass="rounded-xl"
                      />
                      <div className="min-w-0">
                        <div className="text-[10px] font-bold uppercase text-amber-300">
                          Indicado(a) da Maioria / Coalizão
                        </div>
                        <div className="font-bold text-sm text-white truncate">{nom.nome}</div>
                        <div className="text-[11px] text-[var(--ink-soft)]">
                          {!nomUnaffiliated ? nomPartyObj?.shortName : 'Sem partido'} · {nom.reason}
                        </div>
                      </div>
                    </div>
                    {isRoyalAdmin && nom.status === 'awaiting_invite' && (
                      <button
                        type="button"
                        disabled={busy}
                        onClick={() => handleCrownInvitePM(nom.userId)}
                        className="px-4 py-2 rounded-xl bg-amber-400 hover:bg-amber-300 text-slate-950 font-bold whitespace-nowrap"
                      >
                        Enviar Convite Real ao Líder
                      </button>
                    )}
                  </div>
                ) : (
                  <p className="text-xs text-[var(--ink-soft)]">
                    Nenhuma indicação parlamentar pendente no momento. Primeiro-Ministro em exercício:{' '}
                    <strong className="text-white">{world.pmName || 'Cargo Vago'}</strong>.
                  </p>
                )}

                {isRoyalAdmin && (
                  <div className="flex flex-wrap items-center gap-2 pt-2 border-t border-[var(--line)] text-xs">
                    <select
                      value={effectiveInviteUid}
                      onChange={(e) => setPmInviteTargetUid(e.target.value)}
                      className="flex-1 min-w-[200px] px-3 py-2 rounded-xl border border-[var(--line)] bg-[var(--paper)]"
                    >
                      <option value="">Selecionar líder parlamentar para Convite Real...</option>
                      {nonRoyaltyCitizens.map((c) => (
                        <option key={c.userId} value={c.userId}>
                          {c.politicalName} ({getPartyCodeOrLabel(c.party)})
                        </option>
                      ))}
                    </select>
                    <button
                      type="button"
                      disabled={busy || !effectiveInviteUid}
                      onClick={() => handleCrownInvitePM(effectiveInviteUid)}
                      className="px-4 py-2 rounded-xl bg-[#012169] hover:bg-[#0B2D7A] text-white font-bold disabled:opacity-50 whitespace-nowrap"
                    >
                      Convidar para Formar Governo
                    </button>
                  </div>
                )}
              </div>
            );
          })()}

          <div className="bg-[var(--card)] border border-[var(--line)] rounded-2xl p-5 space-y-3">
            <div className="flex items-center gap-2">
              <CrownSvg className="w-5 h-5" />
              <h3 className="font-display text-lg font-bold">Casa Real · Família Real</h3>
            </div>
            <p className="text-xs text-[var(--ink-soft)]">
              O Monarca Administrador pode integrar príncipes, filhos e membros na Casa Real. Todos os membros da Família Real podem receber e outorgar títulos de nobreza na seção Títulos & Arquivo.
            </p>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-2.5">
              {royalHouseMembers.map((member) => (
                <div
                  key={member.userId}
                  className="p-3 rounded-xl bg-[var(--paper)] border border-[#d4af37]/35 flex items-center justify-between gap-3"
                >
                  <div className="flex items-center gap-3 min-w-0">
                    <div className="p-0.5 rounded-xl bg-gradient-to-br from-[#f5d77a] via-[#d4af37] to-[#8f620e] shrink-0">
                      <CitizenAvatar
                        avatarUrl={member.avatarUrl}
                        avatar={member.avatar}
                        name={member.politicalName}
                        partyColor="#d4af37"
                        sizeClass="w-10 h-10"
                        textClass="text-lg"
                        roundedClass="rounded-[10px]"
                      />
                    </div>
                    <div className="min-w-0">
                      <div className="text-xs font-bold text-white leading-snug break-words">{member.politicalName}</div>
                      <div className="text-[11px] text-[#d4af37] font-semibold leading-snug break-words">
                        {member.royalHouseRole || member.royalTitle || 'Casa Real'}
                      </div>
                    </div>
                  </div>
                  <span className="px-2 py-0.5 rounded bg-amber-500/20 text-amber-200 text-[10px] font-bold shrink-0">
                    {member.isRoyalty ? 'Monarca Admin' : 'Casa Real'}
                  </span>
                </div>
              ))}
            </div>
          </div>
            </>
          )}

          {crownSub === 'sancao' && (
            <>
          <div className="bg-[var(--card)] border border-[var(--line)] rounded-2xl p-5 space-y-4">
            <h3 className="font-display text-lg font-bold">
              Projetos Aguardando Sanção Real ({awaitingAssentBills.length})
            </h3>
            {awaitingAssentBills.length === 0 ? (
              <p className="text-xs text-[var(--ink-soft)]">
                Nenhum projeto aprovado pelas duas Casas aguarda Sanção Real no momento.
              </p>
            ) : (
              <div className="space-y-3">
                {awaitingAssentBills.map((bill) => (
                  <div key={bill.id} className="p-4 rounded-xl bg-[var(--paper)] border border-[var(--line)] space-y-3">
                    <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-3">
                      <div className="space-y-1">
                        <div className="text-xs font-bold text-amber-300">
                          {bill.number} · Autor: {bill.authorName} ({getPartyCodeOrLabel(bill.authorParty)})
                        </div>
                        <div className="font-semibold text-sm">{bill.title}</div>
                        <p className="text-xs text-[var(--ink-soft)]">{bill.summary}</p>
                        <AttachmentBadges docUrl={bill.docUrl} pdfName={bill.pdfName} pdfDataUrl={bill.pdfDataUrl} />
                      </div>
                      {isRoyalAdmin ? (
                        <div className="flex items-center gap-2 shrink-0">
                          <button
                            type="button"
                            disabled={busy}
                            onClick={() => handleAdvanceBill(bill, 'royal_assent_granted')}
                            className="px-3.5 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold"
                          >
                            Conceder Sanção Real
                          </button>
                          <button
                            type="button"
                            disabled={busy}
                            onClick={() => handleAdvanceBill(bill, 'vetoed_by_crown')}
                            className="px-3.5 py-2 rounded-xl bg-rose-600 hover:bg-rose-700 text-white text-xs font-bold"
                          >
                            Aplicar Veto Real
                          </button>
                        </div>
                      ) : (
                        <span className="text-xs font-medium text-amber-300 shrink-0">
                          Aguardando assinatura da Coroa
                        </span>
                      )}
                    </div>
                    <LegalDocumentView
                      articles={bill.articles}
                      formattedText={bill.formattedText}
                      compact
                    />
                  </div>
                ))}
              </div>
            )}
          </div>

          {isRoyalAdmin && (
            <form
              onSubmit={handleCreateRoyalDecree}
              className="bg-[var(--card)] border border-amber-400/40 rounded-2xl p-5 space-y-3"
            >
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <CrownSvg className="w-5 h-5" />
                  <h3 className="font-display text-lg font-bold text-amber-200">
                    Assinar Decreto Real da Coroa
                  </h3>
                </div>
                <span className="px-2.5 py-1 rounded-lg bg-amber-500/20 border border-amber-400/40 text-amber-200 text-[10px] font-bold">
                  Assinatura Eletrônica + Selo Real Dourado
                </span>
              </div>

              <label className="block">
                <span className="text-xs text-[var(--ink-soft)]">Abrangência do Decreto Real</span>
                <select
                  value={royalDecScope}
                  onChange={(e) => setRoyalDecScope(e.target.value as 'uk' | NationId)}
                  className="mt-1 w-full px-3 py-2 rounded-xl border border-[var(--line)] bg-[var(--paper)] text-xs"
                >
                  <option value="uk">Todo o Reino Unido</option>
                  {UK_NATIONS.map((n) => (
                    <option key={n.id} value={n.id}>
                      {n.name}
                    </option>
                  ))}
                </select>
              </label>

              <LegalDocumentEditor
                kind="royal_decree"
                title={royalDecTitle}
                onChangeTitle={setRoyalDecTitle}
                summary={royalDecBody}
                onChangeSummary={setRoyalDecBody}
                articles={royalDecArticles}
                onChangeArticles={setRoyalDecArticles}
                scopeLabel={royalDecScope === 'uk' ? 'Reino Unido' : getNation(royalDecScope).name}
                titlePlaceholder="Título do Decreto Real (ex: Proclamação Real de Honrarias)"
                summaryPlaceholder="Ementa e considerandos do Decreto Real..."
                summaryLabel="Ementa / Considerandos Reais"
              />

              <AttachmentPicker
                compact
                docUrl={royalDecDocUrl}
                pdfName={royalDecPdfName}
                pdfDataUrl={royalDecPdfDataUrl}
                onChangeDocUrl={setRoyalDecDocUrl}
                onChangePdf={(n, d) => {
                  setRoyalDecPdfName(n);
                  setRoyalDecPdfDataUrl(d);
                }}
                onError={onNotify}
              />

              <button
                type="submit"
                disabled={busy}
                className="w-full py-2.5 px-4 rounded-xl bg-gradient-to-r from-amber-500 to-yellow-500 hover:from-amber-400 hover:to-yellow-400 text-slate-950 text-xs font-bold"
              >
                Assinar e Selar Decreto Real
              </button>
            </form>
          )}
            </>
          )}

          {crownSub === 'arquivo' && (
            <>
          {/* Outorga de Títulos da Coroa & Arquivo Constitucional */}
          <div className="bg-[var(--card)] border border-[#d4af37]/35 rounded-2xl p-5 space-y-3">
            <div className="flex items-center gap-2">
              <Award className="w-5 h-5 text-[#d4af37]" />
              <h3 className="font-display text-lg font-bold">Outorgar Títulos da Coroa</h3>
            </div>
            {canGrantRoyalTitles ? (
              <form onSubmit={handleRoyalFamilyGrantTitle} className="grid grid-cols-1 md:grid-cols-12 gap-3 items-end">
                <label className="md:col-span-5 block">
                  <span className="text-xs text-[var(--ink-soft)]">Jogador Agraciado</span>
                  <select
                    required
                    value={royalTargetUid}
                    onChange={(e) => setRoyalTargetUid(e.target.value)}
                    className="mt-1 w-full px-3 py-2 rounded-xl border border-[var(--line)] bg-[var(--paper)] text-xs"
                  >
                    <option value="">Selecionar cidadão ou membro...</option>
                    {citizens
                      .filter((c) => me.isRoyalty || !c.isRoyalty)
                      .map((c) => (
                        <option key={c.userId} value={c.userId}>
                          {c.politicalName} ({getPartyCodeOrLabel(c.party)}) {c.royalTitle ? `· ${c.royalTitle}` : ''}
                        </option>
                      ))}
                  </select>
                </label>
                <label className="md:col-span-4 block">
                  <span className="text-xs text-[var(--ink-soft)]">Título Real / Nobreza</span>
                  <select
                    value={royalTitlePick}
                    onChange={(e) => setRoyalTitlePick(e.target.value)}
                    className="mt-1 w-full px-3 py-2 rounded-xl border border-[var(--line)] bg-[var(--paper)] text-xs"
                  >
                    {ROYAL_TITLES.map((t) => (
                      <option key={t || 'none'} value={t}>
                        {t || 'Remover título de nobreza'}
                      </option>
                    ))}
                  </select>
                </label>
                <button
                  type="submit"
                  disabled={busy || !royalTargetUid}
                  className="md:col-span-3 py-2 px-4 rounded-xl bg-[#d4af37] hover:bg-amber-400 text-[#0a192f] text-xs font-bold disabled:opacity-50"
                >
                  Conceder Título pela Casa Real
                </button>
              </form>
            ) : (
              <p className="text-xs text-[var(--ink-soft)]">
                Apenas o Monarca ou membros designados da Família Real (Príncipes, Princesas e Duques da Casa Real) podem conceder títulos de nobreza a outros jogadores.
              </p>
            )}
          </div>

          {/* Leis Sancionadas e Decretos (Coletânea Oficial na Coroa Real) */}
          <div className="p-5 rounded-3xl bg-gradient-to-r from-[#07142E] via-[#0B2358] to-[#1E3A8A] border border-amber-300/35 text-white flex flex-wrap items-center justify-between gap-4">
            <div className="space-y-1">
              <div className="text-[11px] font-bold uppercase tracking-wider text-amber-300">
                Arquivo Constitucional da Coroa Real · Reino Unido
              </div>
              <h3 className="font-display text-2xl font-bold">
                Leis Sancionadas & Decretos Oficiais
              </h3>
              <p className="text-xs text-blue-100/85">
                Todas as leis sancionadas pelo Monarca e os decretos assinados com assinatura eletrônica oficial e Selo Real da Coroa Britânica.
              </p>
            </div>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
            <div className="lg:col-span-6 bg-[var(--card)] border border-[var(--line)] rounded-2xl p-5 space-y-3">
              <h3 className="font-display text-lg font-bold">
                Leis Sancionadas em Vigor ({sanctionedLaws.length})
              </h3>
              {sanctionedLaws.length === 0 ? (
                <p className="text-xs text-[var(--ink-soft)]">
                  Nenhuma lei foi sancionada pela Coroa ainda neste mandato.
                </p>
              ) : (
                <div className="space-y-3">
                  {sanctionedLaws.map((law) => {
                    const effectiveSignature = law.electronicSignature || {
                      signerId: 'crown',
                      signerName: world.monarchName,
                      signerRole: 'Monarca do Reino Unido · Coroa Britânica',
                      signedAt: law.updatedAt || law.createdAt || Date.now(),
                      verificationCode: `ASSENT-${law.id.slice(-6).toUpperCase()}`,
                    };
                    const effectiveSeal = law.royalSeal || {
                      monarchName: world.monarchName,
                      titleLabel: 'SANÇÃO REAL',
                      stampedAt: law.updatedAt || law.createdAt || Date.now(),
                      actType: 'royal_assent' as const,
                      sealCode: `COROA-${law.id.slice(-6).toUpperCase()}`,
                    };
                    return (
                      <div key={law.id} className="p-4 rounded-xl bg-[var(--paper)] border border-amber-400/45 space-y-2 text-xs">
                        <div className="flex items-center justify-between gap-2">
                          <span className="font-bold text-emerald-300">{law.number}</span>
                          <span className="px-2 py-0.5 rounded bg-emerald-600 text-white text-[10px] font-bold">
                            Sancionada pelo Monarca
                          </span>
                        </div>
                        <div className="font-bold text-sm">{law.title}</div>
                        <p className="text-[var(--ink-soft)]">{law.summary}</p>
                        <div className="text-[11px] text-[var(--ink-soft)]">
                          Autoria: {law.authorName} ({getPartyCodeOrLabel(law.authorParty)}) · Esfera:{' '}
                          {law.nationScope === 'uk' ? 'Reino Unido' : getNation(law.nationScope).name}
                        </div>
                        <AttachmentBadges docUrl={law.docUrl} pdfName={law.pdfName} pdfDataUrl={law.pdfDataUrl} />
                        <LegalDocumentView
                          articles={law.articles}
                          formattedText={law.formattedText}
                          electronicSignature={effectiveSignature}
                          royalSeal={effectiveSeal}
                          compact
                        />
                      </div>
                    );
                  })}
                </div>
              )}
            </div>

            <div className="lg:col-span-6 bg-[var(--card)] border border-[var(--line)] rounded-2xl p-5 space-y-3">
              <h3 className="font-display text-lg font-bold">
                Decretos Reais & Executivos ({(world.decrees || []).length})
              </h3>
              {(world.decrees || []).length === 0 ? (
                <p className="text-xs text-[var(--ink-soft)]">Nenhum decreto publicado até o momento.</p>
              ) : (
                <div className="space-y-3">
                  {(world.decrees || []).map((d) => {
                    const canRevoke =
                      !d.revoked &&
                      (isPM || isCommonsMP || isCommonsSpeaker || isRoyalAdmin || d.authorId === me.userId);
                    const effectiveSignature = d.electronicSignature || {
                      signerId: d.authorId,
                      signerName: d.authorName,
                      signerRole: d.isRoyalDecree
                        ? 'Monarca do Reino Unido · Coroa Britânica'
                        : d.scope === 'uk'
                        ? 'Primeiro-Ministro do Reino Unido · 10 Downing Street'
                        : `Primeiro-Ministro Regional (${getNation(d.scope).name})`,
                      signedAt: d.createdAt || Date.now(),
                      verificationCode: `${d.isRoyalDecree ? 'REAL' : 'DEC'}-${d.id.slice(-6).toUpperCase()}`,
                    };
                    const effectiveSeal =
                      d.royalSeal ||
                      (d.isRoyalDecree
                        ? {
                            monarchName: d.authorName || world.monarchName,
                            titleLabel: 'DECRETO REAL',
                            stampedAt: d.createdAt || Date.now(),
                            actType: 'royal_decree' as const,
                            sealCode: `COROA-${d.id.slice(-6).toUpperCase()}`,
                          }
                        : undefined);
                    return (
                      <div key={d.id} className="p-4 rounded-xl bg-[var(--paper)] border border-[var(--line)] space-y-2 text-xs">
                        <div className="flex items-center justify-between gap-2">
                          <span className="font-bold text-amber-300">
                            {d.number} · {d.scope === 'uk' ? 'Todo o Reino Unido' : getNation(d.scope).name}
                          </span>
                          <div className="flex items-center gap-2">
                            <span
                              className={`px-2 py-0.5 rounded text-[10px] font-bold ${
                                d.revoked ? 'bg-rose-600 text-white' : 'bg-emerald-600 text-white'
                              }`}
                            >
                              {d.revoked ? 'Revogado' : 'Em Vigor'}
                            </span>
                            {canRevoke && (
                              <button
                                type="button"
                                disabled={busy}
                                onClick={() => handleRevokeDecree(d.id)}
                                className="px-2.5 py-0.5 rounded bg-rose-600 text-white text-[10px] font-bold"
                              >
                                Sustar / Revogar
                              </button>
                            )}
                          </div>
                        </div>
                        <div className="font-bold text-sm">{d.title}</div>
                        <p className="text-[var(--ink-soft)]">{d.body}</p>
                        <div className="text-[11px] text-[var(--ink-soft)]">
                          Assinado por: <strong>{d.authorName}</strong>
                        </div>
                        <AttachmentBadges docUrl={d.docUrl} pdfName={d.pdfName} pdfDataUrl={d.pdfDataUrl} />
                        <LegalDocumentView
                          articles={d.articles}
                          formattedText={d.formattedText}
                          electronicSignature={effectiveSignature}
                          royalSeal={effectiveSeal}
                          compact
                        />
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

      {/* 2. 10 DOWNING STREET (EXECUTIVO) */}
      {sub === 'executive' && (
        <div className="space-y-5">
          <InstitutionBanner
            src={UK_ASSETS.downingStreet}
            alt="10 Downing Street — Gabinete do Primeiro-Ministro"
            subtitle="Poder Executivo · Governo de Sua Majestade"
            title={`Primeiro-Ministro: ${world.pmName || 'Aguardando Eleição'}`}
          />

          <div className="grid grid-cols-2 lg:grid-cols-4 gap-2.5">
            {[
              {
                id: 'gabinete' as const,
                title: 'Gabinete & PM',
                meta: `${Object.keys(world.cabinet || {}).length}/5 pastas ocupadas`,
                icon: Building2,
              },
              {
                id: 'cartorio' as const,
                title: 'Cartório Público',
                meta: `${(world.notaryStaff || []).length}/${INSTITUTION_CAPACITIES.notary} tabeliães`,
                icon: ShieldCheck,
              },
              {
                id: 'decretos' as const,
                title: 'Minutas & Decretos',
                meta: `${minutas.filter((m) => m.status === 'pending_pm').length} minuta(s) · ${(world.decrees || []).length} decreto(s)`,
                icon: FileCheck2,
              },
              {
                id: 'orcamento' as const,
                title: 'Orçamento & Folha',
                meta: `Tesouro: ${formatGBP(world.treasuryBalance)}`,
                icon: Wallet,
              },
            ].map((block) => {
              const Icon = block.icon;
              const active = execSub === block.id;
              return (
                <button
                  key={block.id}
                  type="button"
                  onClick={() => setExecSub(block.id)}
                  className={`text-left p-3.5 rounded-2xl border transition-all flex items-start gap-3 ${
                    active
                      ? 'bg-[#122952] border-[#d4af37] shadow-md'
                      : 'bg-[#0a192f] border-[#1E3560] hover:border-[#d4af37]/50 hover:bg-[#102447]'
                  }`}
                >
                  <div
                    className={`w-9 h-9 rounded-xl flex items-center justify-center shrink-0 border ${
                      active
                        ? 'bg-[#d4af37]/15 border-[#d4af37]/70 text-[#d4af37]'
                        : 'bg-[#081325] border-[#1E3560] text-[#d4af37]/80'
                    }`}
                  >
                    <Icon className="w-4 h-4" />
                  </div>
                  <div className="min-w-0 flex-1">
                    <div className={`text-xs sm:text-sm font-bold leading-snug ${active ? 'text-[#d4af37]' : 'text-white'}`}>
                      {block.title}
                    </div>
                    <div className="text-[11px] text-slate-300/80 leading-snug mt-0.5 font-mono-num">
                      {block.meta}
                    </div>
                  </div>
                </button>
              );
            })}
          </div>

          {execSub === 'gabinete' && (
            <>
          <InstitutionInternalElectionBanner
            institutionKeys={['union_pm']}
            world={world}
            me={me}
            citizens={citizens}
            internalElections={internalElections}
            isRoyalAdmin={isRoyalAdmin}
            sessionToken={sessionToken}
            onSnapshot={onSnapshot}
            onNotify={onNotify}
          />

          {/* Convite Real Pendente para o Líder Parlamentar Aceitar */}
          {world.pmNomination?.status === 'invited' &&
            world.pmNomination.userId === me.userId &&
            !isRoyalAdmin && (
              <div className="p-4 sm:p-5 rounded-2xl bg-gradient-to-r from-amber-500/25 via-amber-400/15 to-[#012169]/40 border border-amber-400/60 flex flex-wrap items-center justify-between gap-3">
                <div className="space-y-1 text-xs">
                  <div className="font-bold text-amber-200 uppercase tracking-wider flex items-center gap-1.5">
                    <CrownSvg className="w-4 h-4" />
                    <span>Convite Real de Sua Majestade</span>
                  </div>
                  <div className="text-sm font-bold text-white">
                    A Coroa convidou você para formar o Governo em 10 Downing Street ({world.pmNomination.reason}).
                  </div>
                </div>
                <button
                  type="button"
                  disabled={busy}
                  onClick={handleAcceptPMInvite}
                  className="px-4 py-2.5 rounded-xl bg-amber-400 hover:bg-amber-300 text-slate-950 text-xs font-bold whitespace-nowrap shadow-xs"
                >
                  Aceitar Convite Real e Assumir Primeiro-Ministro
                </button>
              </div>
            )}

          {world.pmNomination && world.pmNomination.status !== 'accepted' && world.pmNomination.userId !== me.userId && (
            <div className="p-3.5 rounded-2xl bg-[var(--card)] border border-amber-400/35 text-xs text-amber-100">
              <strong>Transição Parlamentar em Andamento:</strong> {world.pmNomination.nome} ({getPartyCodeOrLabel(world.pmNomination.party)}) —{' '}
              {world.pmNomination.status === 'invited'
                ? 'Convite Real enviado pela Monarca; aguardando aceite para posse como Primeiro-Ministro do Reino Unido.'
                : 'Aguardando o Convite Real da Monarca para formar o Governo.'}
            </div>
          )}

          {/* Chefia do Governo em destaque (1º Primeiro-Ministro & 2º Vice-Primeiro-Ministro) */}
          {(() => {
            const pmCit = world.pmUserId ? citizens.find((c) => c.userId === world.pmUserId) : undefined;
            const pmParty = pmCit?.party || 'IND';
            const pmUnaffiliated = isUnaffiliatedParty(pmParty);
            const pmPartyObj = getParty(pmParty);

            const dpmCit = world.deputyPmUserId
              ? citizens.find((c) => c.userId === world.deputyPmUserId)
              : undefined;
            const dpmParty = dpmCit?.party || 'IND';
            const dpmUnaffiliated = isUnaffiliatedParty(dpmParty);
            const dpmPartyObj = getParty(dpmParty);

            return (
              <div className="bg-[var(--card)] border border-[var(--line)] rounded-2xl p-4 sm:p-5 space-y-3">
                <div className="text-[11px] font-bold uppercase tracking-wider text-[#d4af37]">
                  Chefia do Executivo Nacional · 10 Downing Street
                </div>
                <div className="grid grid-cols-1 md:grid-cols-2 gap-3 text-xs">
                  <div className="p-3.5 rounded-xl bg-[#0a192f] border border-[#d4af37]/50 flex items-center gap-3.5">
                    <div className="relative shrink-0">
                      {world.pmUserId && world.pmName ? (
                        <div className="p-0.5 rounded-xl bg-gradient-to-br from-[#f3d479] via-[#d4af37] to-[#8a6a12] shadow-md">
                          <CitizenAvatar
                            avatarUrl={pmCit?.avatarUrl}
                            avatar={pmCit?.avatar}
                            name={world.pmName}
                            partyColor={pmUnaffiliated ? '#64748B' : pmPartyObj.color}
                            sizeClass="w-12 h-12"
                            textClass="text-lg"
                            roundedClass="rounded-[10px]"
                          />
                        </div>
                      ) : (
                        <div className="w-13 h-13 rounded-xl border border-dashed border-[#d4af37]/60 bg-[#081325] flex items-center justify-center text-sm font-bold text-[#d4af37] shrink-0">
                          1º
                        </div>
                      )}
                      {world.pmUserId && world.pmName && (
                        <span className="absolute -top-1.5 -left-1.5 px-1.5 py-0.5 rounded-md bg-[#d4af37] text-[#0a192f] text-[10px] font-extrabold shadow-sm font-mono-num">
                          1º
                        </span>
                      )}
                    </div>
                    <div className="min-w-0 flex-1">
                      <div className="text-[10px] font-bold uppercase tracking-wider text-[#d4af37]">
                        1º · Primeiro-Ministro do Reino Unido
                      </div>
                      <div className="font-bold text-sm text-white leading-snug break-words mt-0.5">
                        {world.pmName || 'Cargo Vago (Aguardando Maioria & Convite Real)'}
                      </div>
                      {world.pmUserId && (
                        <div className="mt-1.5 space-y-1">
                          <div>
                            {!pmUnaffiliated ? (
                              <span
                                className="px-2 py-0.5 rounded text-[10px] font-bold text-white"
                                style={{ backgroundColor: pmPartyObj.color }}
                              >
                                {pmPartyObj.shortName}
                              </span>
                            ) : (
                              <span className="text-[10px] text-[var(--ink-soft)]">Sem partido</span>
                            )}
                          </div>
                          <div className="text-[10px] text-[#d4af37]/90 font-mono-num">
                            {getOfficeMandateInfo(world, 'pm', 'unionExecutiveDays').summaryLabel}
                          </div>
                        </div>
                      )}
                    </div>
                  </div>

                  <div className="p-3.5 rounded-xl bg-[#0a192f] border border-[#1E3560] space-y-2.5">
                    <div className="flex items-center gap-3.5">
                      <div className="relative shrink-0">
                        {world.deputyPmUserId && world.deputyPmName ? (
                          <div className="p-0.5 rounded-xl bg-gradient-to-br from-[#f3d479] via-[#d4af37] to-[#8a6a12] shadow-md">
                            <CitizenAvatar
                              avatarUrl={dpmCit?.avatarUrl}
                              avatar={dpmCit?.avatar}
                              name={world.deputyPmName}
                              partyColor={dpmUnaffiliated ? '#64748B' : dpmPartyObj.color}
                              sizeClass="w-12 h-12"
                              textClass="text-lg"
                              roundedClass="rounded-[10px]"
                            />
                          </div>
                        ) : (
                          <div className="w-13 h-13 rounded-xl border border-dashed border-[#d4af37]/45 bg-[#081325] flex items-center justify-center text-sm font-bold text-[#d4af37] shrink-0">
                            2º
                          </div>
                        )}
                        {world.deputyPmUserId && world.deputyPmName && (
                          <span className="absolute -top-1.5 -left-1.5 px-1.5 py-0.5 rounded-md bg-[#d4af37] text-[#0a192f] text-[10px] font-extrabold shadow-sm font-mono-num">
                            2º
                          </span>
                        )}
                      </div>
                      <div className="min-w-0 flex-1">
                        <div className="text-[10px] font-bold uppercase tracking-wider text-sky-300">
                          2º · Vice-Primeiro-Ministro do Reino Unido
                        </div>
                        <div className="font-bold text-sm text-white leading-snug break-words mt-0.5">
                          {world.deputyPmName || 'Cargo Vago'}
                        </div>
                        {world.deputyPmUserId && (
                          <div className="mt-1.5 space-y-1">
                            <div>
                              {!dpmUnaffiliated ? (
                                <span
                                  className="px-2 py-0.5 rounded text-[10px] font-bold text-white"
                                  style={{ backgroundColor: dpmPartyObj.color }}
                                >
                                  {dpmPartyObj.shortName}
                                </span>
                              ) : (
                                <span className="text-[10px] text-[var(--ink-soft)]">Sem partido</span>
                              )}
                            </div>
                            <div className="text-[10px] text-slate-300 font-mono-num">
                              {getOfficeMandateInfo(world, 'deputyPm', 'unionExecutiveDays').summaryLabel}
                            </div>
                          </div>
                        )}
                      </div>
                    </div>
                    {(isPM || isRoyalAdmin) && (
                      <div className="flex flex-wrap gap-1.5 pt-2 border-t border-white/10">
                        <select
                          value={deputyPmPick}
                          onChange={(e) => setDeputyPmPick(e.target.value)}
                          className="flex-1 min-w-[150px] px-2.5 py-1.5 rounded-lg border border-[var(--line)] bg-[var(--paper)] text-[11px]"
                        >
                          <option value="">Selecionar cidadão...</option>
                          {nonRoyaltyCitizens.map((c) => (
                            <option key={c.userId} value={c.userId}>
                              {c.politicalName} ({getPartyCodeOrLabel(c.party)})
                            </option>
                          ))}
                        </select>
                        <button
                          type="button"
                          disabled={busy || !deputyPmPick}
                          onClick={() => handleAppointDeputyPM(deputyPmPick)}
                          className="px-2.5 py-1.5 rounded-lg bg-[#d4af37] hover:bg-amber-400 text-[#0a192f] text-[11px] font-bold disabled:opacity-50"
                        >
                          Nomear Vice-PM
                        </button>
                        {world.deputyPmUserId && (
                          <button
                            type="button"
                            disabled={busy}
                            onClick={() => handleAppointDeputyPM(null)}
                            className="px-2.5 py-1.5 rounded-lg bg-rose-600/25 border border-rose-500/40 text-rose-200 text-[11px] font-bold"
                          >
                            Exonerar
                          </button>
                        )}
                      </div>
                    )}
                  </div>
                </div>
              </div>
            );
          })()}

          {/* Secretarias de Estado & Cota Orçamentária por Pasta */}
          {(() => {
            const refBudget =
              budgets.find((b) => b.status === 'approved') || budgets[0] || null;
            const getMinistryBudgetLimit = (minId: string): number => {
              if (!refBudget) return 0;
              if (minId === 'education') return refBudget.allocations.educationGBP || 0;
              if (minId === 'trade') return refBudget.allocations.tradeTechGBP || 0;
              if (minId === 'home' || minId === 'justice') {
                return Math.round((refBudget.allocations.justiceSecurityGBP || 0) / 2);
              }
              if (minId === 'treasury') return refBudget.allocations.publicDebtServiceGBP || 0;
              return 0;
            };
            const getMinistrySpentGBP = (minId: string, holderUid?: string): number => {
              const auditSpent = (world.auditReports || [])
                .filter((r) => r.targetType === 'ministry' && r.ministryId === minId)
                .reduce((sum, r) => sum + (r.amountAuditedGBP || 0), 0);
              const contractsSpent = holderUid
                ? openContracts
                    .filter((c) => c.authorId === holderUid)
                    .reduce((sum, c) => sum + (c.amountGBP || 0), 0)
                : 0;
              return auditSpent + contractsSpent;
            };

            return (
              <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
                {/* PM Cabinet Appointment Panel */}
                <div className="lg:col-span-4 bg-[var(--card)] border border-[var(--line)] rounded-2xl p-5 space-y-3 h-fit">
                  <h3 className="font-display text-lg font-bold">Nomear Secretários de Estado</h3>
                  <p className="text-xs text-[var(--ink-soft)]">
                    Somente o <strong>Primeiro-Ministro eleito</strong> em 10 Downing Street nomeia titulares das Secretarias de Estado. A Coroa não altera o Gabinete.
                  </p>
                  {isPM ? (
                    <form onSubmit={handleAppointMinister} className="space-y-3">
                      <label className="block">
                        <span className="text-xs text-[var(--ink-soft)]">Secretaria de Estado</span>
                        <select
                          value={selectedMinistry}
                          onChange={(e) => setSelectedMinistry(e.target.value)}
                          className="mt-1 w-full px-3 py-2 rounded-xl border border-[var(--line)] bg-[var(--paper)] text-xs"
                        >
                          {UK_MINISTRIES.map((m) => (
                            <option key={m.id} value={m.id}>{m.department}</option>
                          ))}
                        </select>
                      </label>
                      <label className="block">
                        <span className="text-xs text-[var(--ink-soft)]">Jogador Nomeado</span>
                        <select
                          value={appointeeUid}
                          onChange={(e) => setAppointeeUid(e.target.value)}
                          className="mt-1 w-full px-3 py-2 rounded-xl border border-[var(--line)] bg-[var(--paper)] text-xs"
                        >
                          <option value="">Selecionar cidadão...</option>
                          {nonRoyaltyCitizens.map((c) => (
                            <option key={c.userId} value={c.userId}>
                              {c.politicalName} ({getPartyCodeOrLabel(c.party)})
                            </option>
                          ))}
                        </select>
                      </label>
                      <button
                        type="submit"
                        disabled={busy || !appointeeUid}
                        className="w-full py-2.5 px-4 rounded-xl bg-[#012169] text-white text-xs font-bold disabled:opacity-50"
                      >
                        Nomear Secretário(a) de Estado
                      </button>
                    </form>
                  ) : (
                    <div className="p-3 rounded-xl bg-[var(--paper)] border border-[var(--line)] text-xs text-[var(--ink-soft)]">
                      {world.pmName
                        ? `Apenas ${world.pmName} (Primeiro-Ministro) altera o Gabinete.`
                        : 'Realize e encerre a Eleição para Primeiro-Ministro na aba Eleições para habilitar nomeações.'}
                    </div>
                  )}
                </div>

                {/* 5 Official Ministries Grid */}
                <div className="lg:col-span-8 grid grid-cols-1 sm:grid-cols-2 gap-3">
                  {UK_MINISTRIES.map((m) => {
                    const holder = world.cabinet?.[m.id];
                    const holderCit = holder ? citizens.find((c) => c.userId === holder.userId) : undefined;
                    const partyObj = holder ? getParty(holder.party) : null;
                    const unaffiliated = holder ? isUnaffiliatedParty(holder.party) : true;
                    const limitGBP = getMinistryBudgetLimit(m.id);
                    const spentGBP = getMinistrySpentGBP(m.id, holder?.userId);
                    const quotaPct = limitGBP > 0 ? Math.min(100, Math.round((spentGBP / limitGBP) * 100)) : 0;

                    return (
                      <div
                        key={m.id}
                        className="rounded-2xl bg-[var(--card)] border border-[var(--line)] p-4 flex flex-col justify-between gap-2.5 shadow-xs"
                      >
                        <div className="flex items-start justify-between gap-2">
                          <div>
                            <span
                              className="inline-block px-2 py-0.5 rounded text-[10px] font-bold text-white"
                              style={{ backgroundColor: m.color }}
                            >
                              {m.department}
                            </span>
                            <h4 className="font-semibold text-sm mt-1.5 leading-snug">
                              {getGenderedMinistryTitle(m.id, holderCit?.gender)}
                            </h4>
                          </div>
                        </div>

                        <div className="pt-2 border-t border-[var(--line)] flex items-center justify-between gap-2 text-xs">
                          {holder ? (
                            <>
                              <div className="flex items-center gap-2 min-w-0">
                                <CitizenAvatar
                                  avatarUrl={holderCit?.avatarUrl}
                                  avatar={holderCit?.avatar}
                                  name={holder.nome}
                                  partyColor={unaffiliated ? '#64748B' : partyObj?.color}
                                  sizeClass="w-8 h-8"
                                  textClass="text-sm"
                                  roundedClass="rounded-lg"
                                />
                                <span className="font-bold text-[var(--ink)] leading-snug break-words">{holder.nome}</span>
                              </div>
                              {unaffiliated ? (
                                <span className="text-[11px] font-medium text-[var(--ink-soft)] shrink-0">Sem partido</span>
                              ) : (
                                <span
                                  className="px-2 py-0.5 rounded text-[10px] font-bold text-white shrink-0"
                                  style={{ backgroundColor: partyObj?.color }}
                                >
                                  {holder.party}
                                </span>
                              )}
                            </>
                          ) : (
                            <span className="text-[var(--ink-soft)]">Pasta vaga — aguardando PM</span>
                          )}
                        </div>

                        {/* Barra de progresso discreta da cota orçamentária */}
                        <div className="space-y-1 pt-1.5 border-t border-white/10">
                          <div className="flex items-center justify-between gap-2 text-[10px] text-slate-300 font-mono-num">
                            <span className="text-slate-400">Cota Orçamentária</span>
                            <span>
                              gasto <strong className="text-white">{formatGBP(spentGBP)}</strong> / limite{' '}
                              <strong className="text-[#d4af37]">{formatGBP(limitGBP)}</strong>
                            </span>
                          </div>
                          <div className="h-1.5 w-full rounded-full bg-[#081325] overflow-hidden border border-white/10">
                            <div
                              className={`h-full rounded-full transition-all ${
                                quotaPct >= 90
                                  ? 'bg-rose-400'
                                  : quotaPct >= 60
                                  ? 'bg-amber-400'
                                  : 'bg-[#d4af37]'
                              }`}
                              style={{ width: `${quotaPct}%` }}
                            />
                          </div>
                        </div>

                        {holder && (
                          <div className="text-[10px] text-[#d4af37]/85 font-mono-num pt-1 border-t border-white/5">
                            {getOfficeMandateInfo(world, `cabinet:${m.id}`, 'unionExecutiveDays').summaryLabel}
                          </div>
                        )}
                      </div>
                    );
                  })}
                </div>
              </div>
            );
          })()}
            </>
          )}

          {execSub === 'cartorio' && (
            <>
          {/* Cartório Público · Nomeações do Primeiro-Ministro */}
          {(() => {
            const notaryAuth = getNotaryAuthority(world, me);
            return (
              <div className="bg-[var(--card)] border border-[var(--line)] rounded-2xl p-5 space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <h3 className="font-display text-lg font-bold">
                      Cartório Público · Nomeações do Primeiro-Ministro
                    </h3>
                    <p className="text-xs text-[var(--ink-soft)]">
                      Instituição pública com {INSTITUTION_CAPACITIES.notary} vagas de tabeliães. Enquanto não houver funcionários nomeados, a Administração do jogo assume automaticamente as funções e taxas do Cartório.
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => onNavigate?.('more', 'notary')}
                    className="px-3 py-1.5 rounded-xl bg-white/10 hover:bg-white/15 border border-white/15 text-xs font-bold"
                  >
                    Abrir Cartório Público
                  </button>
                </div>

                <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
                  <div className="lg:col-span-5 bg-[var(--paper)] border border-[var(--line)] rounded-xl p-4 space-y-3">
                    <div className="text-xs font-bold text-amber-300">
                      Nomear Responsável / Tabelião(ã) ({notaryAuth.staff.length}/{INSTITUTION_CAPACITIES.notary})
                    </div>
                    {isPM ? (
                      <form onSubmit={handleAppointNotary} className="space-y-2.5 text-xs">
                        <select
                          value={notaryAppointeeUid}
                          onChange={(e) => setNotaryAppointeeUid(e.target.value)}
                          className="w-full px-3 py-2 rounded-xl border border-[var(--line)] bg-[var(--card)]"
                        >
                          <option value="">Selecionar cidadão...</option>
                          {nonRoyaltyCitizens.map((c) => (
                            <option key={c.userId} value={c.userId}>
                              {c.politicalName} ({getPartyCodeOrLabel(c.party)})
                            </option>
                          ))}
                        </select>
                        <select
                          value={notaryRoleChoice}
                          onChange={(e) => setNotaryRoleChoice(e.target.value as 'appoint_head' | 'appoint_staff')}
                          className="w-full px-3 py-2 rounded-xl border border-[var(--line)] bg-[var(--card)]"
                        >
                          <option value="appoint_head">Responsável / Tabelião-Chefe (configura taxas)</option>
                          <option value="appoint_staff">Tabelião(ã) / Funcionário(a) Público(a)</option>
                        </select>
                        <button
                          type="submit"
                          disabled={busy || !notaryAppointeeUid}
                          className="w-full py-2 rounded-xl bg-[#012169] text-white font-bold disabled:opacity-50"
                        >
                          Confirmar Nomeação no Cartório
                        </button>
                      </form>
                    ) : (
                      <div className="text-xs text-[var(--ink-soft)]">
                        {world.pmName
                          ? `Somente ${world.pmName} (Primeiro-Ministro) pode nomear ou exonerar servidores do Cartório Público.`
                          : 'Aguardando eleição do Primeiro-Ministro para nomeações no Cartório.'}
                      </div>
                    )}
                  </div>

                  <div className="lg:col-span-7 space-y-2">
                    {!notaryAuth.hasAppointedStaff ? (
                      <div className="p-4 rounded-xl bg-amber-500/10 border border-amber-400/40 text-xs text-amber-100">
                        <strong>Vacância automática ativa:</strong> nenhum servidor nomeado ainda. O Administrador do jogo assume automaticamente a responsabilidade e as funções do Cartório até a primeira nomeação do Primeiro-Ministro.
                      </div>
                    ) : (
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                        {notaryAuth.staff.map((member) => {
                          const isHeadMember = member.userId === notaryAuth.headId;
                          const memCit = citizens.find((c) => c.userId === member.userId);
                          const memParty = getParty(member.party);
                          const memUnaffiliated = isUnaffiliatedParty(member.party);
                          return (
                            <div
                              key={member.userId}
                              className="p-3 rounded-xl bg-[var(--paper)] border border-[var(--line)] text-xs flex flex-col justify-between gap-2"
                            >
                              <div className="flex items-center justify-between gap-2">
                                <div className="flex items-center gap-2 min-w-0">
                                  <CitizenAvatar
                                    avatarUrl={memCit?.avatarUrl}
                                    avatar={memCit?.avatar}
                                    name={member.nome}
                                    partyColor={memUnaffiliated ? '#64748B' : memParty.color}
                                    sizeClass="w-8 h-8"
                                    textClass="text-sm"
                                    roundedClass="rounded-lg"
                                  />
                                  <div className="min-w-0">
                                    <div className="text-[10px] font-bold text-amber-300 leading-snug">
                                      {isHeadMember ? 'Responsável pelo Cartório' : 'Tabelião(ã)'}
                                    </div>
                                    <div className="font-bold text-white leading-snug break-words">{member.nome}</div>
                                    <div className="text-[10px] text-[var(--ink-soft)]">
                                      {memUnaffiliated ? 'Sem partido' : memParty.shortName} · Dia {member.appointedDay}
                                    </div>
                                  </div>
                                </div>
                              </div>
                              {isPM && (
                                <div className="flex flex-wrap gap-1.5 pt-1 border-t border-[var(--line)]">
                                  {!isHeadMember && (
                                    <button
                                      type="button"
                                      disabled={busy}
                                      onClick={() => handleNotaryStaffAction(member.userId, 'appoint_head')}
                                      className="px-2.5 py-1 rounded-lg bg-amber-400/20 border border-amber-400/40 text-amber-200 text-[10px] font-bold"
                                    >
                                      Tornar Responsável
                                    </button>
                                  )}
                                  <button
                                    type="button"
                                    disabled={busy}
                                    onClick={() => handleNotaryStaffAction(member.userId, 'dismiss')}
                                    className="px-2.5 py-1 rounded-lg bg-rose-600/20 border border-rose-400/40 text-rose-200 text-[10px] font-bold"
                                  >
                                    Exonerar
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
              </div>
            );
          })()}
            </>
          )}

          {execSub === 'decretos' && (
            <>
          {/* 7 Minutas Ministeriais */}
          <div className="bg-[var(--card)] border border-[var(--line)] rounded-2xl p-5 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <FileCheck2 className="w-5 h-5 text-amber-300" />
                <div>
                  <h3 className="font-display text-lg font-bold">
                    Minutas Ministeriais (7 Modelos Oficiais)
                  </h3>
                  <p className="text-xs text-[var(--ink-soft)]">
                    Os Secretários e Ministros redigem minutas ministeriais com anexos e enviam para aprovação do Primeiro-Ministro. A Minuta de Orçamento e Finanças é exclusiva do Tesouro de Sua Majestade.
                  </p>
                </div>
              </div>
              <span className="text-xs font-mono-num px-2.5 py-1 rounded-full bg-[var(--paper)] border border-[var(--line)]">
                {minutas.filter((m) => m.status === 'pending_pm').length} pendente(s)
              </span>
            </div>

            <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
              {(isAnyMinister || isPM) && (
                <form onSubmit={handleCreateMinuta} className="lg:col-span-5 p-4 rounded-2xl bg-[var(--paper)] border border-[var(--line)] space-y-2.5 h-fit">
                  <div className="text-xs font-bold text-amber-300">Redigir Nova Minuta Ministerial</div>
                  <select
                    value={minutaType}
                    onChange={(e) => setMinutaType(e.target.value as MinutaType)}
                    className="w-full px-3 py-2 rounded-xl border border-[var(--line)] bg-[var(--card)] text-xs"
                  >
                    {MINUTA_TYPES.map((mt) => (
                      <option key={mt.id} value={mt.id} disabled={mt.onlyTreasury && !isTreasurySecretary}>
                        {mt.label} {mt.onlyTreasury ? '(Exclusivo Tesouro de Sua Majestade)' : ''}
                      </option>
                    ))}
                  </select>

                  {isPM && (
                    <select
                      value={minutaMinistryId}
                      onChange={(e) => setMinutaMinistryId(e.target.value)}
                      className="w-full px-3 py-2 rounded-xl border border-[var(--line)] bg-[var(--card)] text-xs"
                    >
                      {UK_MINISTRIES.map((m) => (
                        <option key={m.id} value={m.id}>{m.department}</option>
                      ))}
                    </select>
                  )}

                  <input
                    type="text"
                    required
                    value={minutaTitle}
                    onChange={(e) => setMinutaTitle(e.target.value)}
                    placeholder="Título da Minuta"
                    className="w-full px-3 py-2 rounded-xl border border-[var(--line)] bg-[var(--card)] text-xs"
                  />

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                    <select
                      value={minutaScope}
                      onChange={(e) => setMinutaScope(e.target.value as 'uk' | NationId)}
                      className="px-3 py-2 rounded-xl border border-[var(--line)] bg-[var(--card)] text-xs"
                    >
                      <option value="uk">Todo o Reino Unido</option>
                      {UK_NATIONS.map((n) => (
                        <option key={n.id} value={n.id}>{n.name}</option>
                      ))}
                    </select>
                    {minutaType === 'appointment_dismissal' && (
                      <select
                        value={minutaTargetUid}
                        onChange={(e) => setMinutaTargetUid(e.target.value)}
                        className="px-3 py-2 rounded-xl border border-[var(--line)] bg-[var(--card)] text-xs"
                      >
                        <option value="">Cidadão destinatário (opcional)</option>
                        {nonRoyaltyCitizens.map((c) => (
                          <option key={c.userId} value={c.userId}>{c.politicalName}</option>
                        ))}
                      </select>
                    )}
                  </div>

                  <textarea
                    rows={3}
                    required
                    value={minutaBody}
                    onChange={(e) => setMinutaBody(e.target.value)}
                    placeholder="Texto integral da minuta ministerial..."
                    className="w-full px-3 py-2 rounded-xl border border-[var(--line)] bg-[var(--card)] text-xs"
                  />

                  <AttachmentPicker
                    docUrl={minutaDocUrl}
                    pdfName={minutaPdfName}
                    pdfDataUrl={minutaPdfDataUrl}
                    onChangeDocUrl={setMinutaDocUrl}
                    onChangePdf={(n, d) => {
                      setMinutaPdfName(n);
                      setMinutaPdfDataUrl(d);
                    }}
                    onError={onNotify}
                  />

                  <button
                    type="submit"
                    disabled={busy}
                    className="w-full py-2.5 rounded-xl bg-amber-400 hover:bg-amber-300 text-slate-950 text-xs font-bold"
                  >
                    Enviar Minuta ao Primeiro-Ministro
                  </button>
                </form>
              )}

              <div className={`${isAnyMinister || isPM ? 'lg:col-span-7' : 'lg:col-span-12'} space-y-2.5 max-h-[420px] overflow-y-auto`}>
                {minutas.length === 0 ? (
                  <p className="text-xs text-[var(--ink-soft)]">Nenhuma minuta ministerial redigida ainda.</p>
                ) : (
                  minutas.map((m) => {
                    const typeLabel = MINUTA_TYPES.find((t) => t.id === m.type)?.label || m.type;
                    return (
                      <div key={m.id} className="p-3.5 rounded-xl bg-[var(--paper)] border border-[var(--line)] text-xs space-y-2">
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <div>
                            <span className="font-bold text-amber-300">{typeLabel}</span>{' '}
                            <span className="text-[var(--ink-soft)]">· {m.ministryLabel}</span>
                          </div>
                          <span
                            className={`px-2 py-0.5 rounded-full text-[10px] font-bold uppercase ${
                              m.status === 'approved'
                                ? 'bg-emerald-600 text-white'
                                : m.status === 'rejected'
                                ? 'bg-rose-600 text-white'
                                : 'bg-amber-400 text-slate-950'
                            }`}
                          >
                            {m.status === 'approved'
                              ? 'Aprovada pelo PM'
                              : m.status === 'rejected'
                              ? 'Rejeitada'
                              : 'Aguardando PM'}
                          </span>
                        </div>
                        <div className="font-bold text-sm">{m.title}</div>
                        <p className="text-[var(--ink-soft)]">{m.body}</p>
                        <div className="text-[11px] text-[var(--ink-soft)]">
                          Autor: <strong>{m.authorName}</strong>
                          {m.targetUserName ? ` · Destinatário: ${m.targetUserName}` : ''}
                          {m.pmNote ? ` · Parecer do PM: ${m.pmNote}` : ''}
                        </div>
                        <AttachmentBadges docUrl={m.docUrl} pdfName={m.pdfName} pdfDataUrl={m.pdfDataUrl} />
                        {isPM && m.status === 'pending_pm' && (
                          <div className="flex flex-wrap items-center gap-2 pt-1">
                            <input
                              type="text"
                              value={minutaNotesDraft[m.id] || ''}
                              onChange={(e) => setMinutaNotesDraft((p) => ({ ...p, [m.id]: e.target.value }))}
                              placeholder="Despacho do PM (opcional)..."
                              className="flex-1 min-w-[160px] px-3 py-1.5 rounded-lg border border-[var(--line)] bg-[var(--card)] text-xs"
                            />
                            <button
                              type="button"
                              disabled={busy}
                              onClick={() => handleReviewMinuta(m.id, 'approved')}
                              className="px-3 py-1.5 rounded-lg bg-emerald-600 text-white font-bold"
                            >
                              Aprovar Minuta
                            </button>
                            <button
                              type="button"
                              disabled={busy}
                              onClick={() => handleReviewMinuta(m.id, 'rejected')}
                              className="px-3 py-1.5 rounded-lg bg-rose-600 text-white font-bold"
                            >
                              Rejeitar
                            </button>
                          </div>
                        )}
                      </div>
                    );
                  })
                )}
              </div>
            </div>
          </div>

          {/* Executive Decrees & Public Tenders */}
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
            <div className="lg:col-span-7 bg-[var(--card)] border border-[var(--line)] rounded-2xl p-5 space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h3 className="font-display text-lg font-bold">
                  Assinar Decreto Executivo
                </h3>
                {canSignExecutiveDecree && (
                  <span className="px-2 py-0.5 rounded bg-emerald-500/20 text-emerald-300 text-[10px] font-bold">
                    Assinatura Eletrônica Oficial Ativa
                  </span>
                )}
              </div>
              {canSignExecutiveDecree ? (
                <form onSubmit={handleCreateDecree} className="space-y-3 pb-3 border-b border-[var(--line)]">
                  <select
                    value={
                      !isPM && myFirstMinisterNations.length > 0 && decScope === 'uk'
                        ? myFirstMinisterNations[0].id
                        : decScope
                    }
                    onChange={(e) => setDecScope(e.target.value as 'uk' | NationId)}
                    className="w-full px-3 py-2 rounded-xl border border-[var(--line)] bg-[var(--paper)] text-xs"
                  >
                    {isPM && <option value="uk">Todo o Reino Unido</option>}
                    {(isPM ? UK_NATIONS : myFirstMinisterNations).map((n) => (
                      <option key={n.id} value={n.id}>
                        {n.name}
                      </option>
                    ))}
                  </select>
                  <LegalDocumentEditor
                    kind="decree"
                    title={decTitle}
                    onChangeTitle={setDecTitle}
                    summary={decBody}
                    onChangeSummary={setDecBody}
                    articles={decArticles}
                    onChangeArticles={setDecArticles}
                    scopeLabel={
                      (!isPM && myFirstMinisterNations.length > 0 && decScope === 'uk'
                        ? getNation(myFirstMinisterNations[0].id).name
                        : decScope === 'uk'
                        ? 'Reino Unido'
                        : getNation(decScope).name)
                    }
                    titlePlaceholder="Título do Decreto Executivo"
                    summaryPlaceholder="Ementa e exposição de motivos do decreto..."
                    summaryLabel="Ementa / Objeto do Decreto"
                  />
                  <AttachmentPicker
                    compact
                    docUrl={decDocUrl}
                    pdfName={decPdfName}
                    pdfDataUrl={decPdfDataUrl}
                    onChangeDocUrl={setDecDocUrl}
                    onChangePdf={(n, d) => {
                      setDecPdfName(n);
                      setDecPdfDataUrl(d);
                    }}
                    onError={onNotify}
                  />
                  <button
                    type="submit"
                    disabled={busy}
                    className="w-full py-2.5 rounded-xl bg-amber-400 hover:bg-amber-300 text-slate-950 text-xs font-bold"
                  >
                    Assinar Decreto Executivo com Assinatura Eletrônica
                  </button>
                </form>
              ) : (
                <p className="text-xs text-[var(--ink-soft)]">
                  Apenas o Primeiro-Ministro, Chefes Regionais ou o Monarca assinam decretos oficiais.
                </p>
              )}

              <div className="p-3.5 rounded-xl bg-[var(--paper)] border border-amber-400/30 flex flex-wrap items-center justify-between gap-3 text-xs">
                <div>
                  <div className="font-bold text-amber-200">
                    Acervo de Decretos na Coroa Real ({(world.decrees || []).length})
                  </div>
                  <div className="text-[11px] text-[var(--ink-soft)]">
                    Todos os decretos assinados e leis sancionadas com assinatura eletrônica e Selo Real ficam reunidos na aba Coroa Real.
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => {
                    setSub('crown');
                    setCrownSub('arquivo');
                  }}
                  className="px-3.5 py-2 rounded-xl bg-[#012169] hover:bg-[#0B2D7A] text-white font-bold shrink-0"
                >
                  Ver Decretos na Coroa Real →
                </button>
              </div>
            </div>

            <div className="lg:col-span-5 bg-[var(--card)] border border-[var(--line)] rounded-2xl p-5 space-y-3">
              <h3 className="font-display text-lg font-bold">
                Licitações Públicas ({(world.tenders || []).length})
              </h3>
              {isPM && (
                <form onSubmit={handleCreateTender} className="space-y-2 pb-3 border-b border-[var(--line)]">
                  <input
                    type="text"
                    required
                    value={tenTitle}
                    onChange={(e) => setTenTitle(e.target.value)}
                    placeholder="Objeto da licitação (ex: Portal Digital & Segurança)"
                    className="w-full px-3 py-2 rounded-xl border border-[var(--line)] bg-[var(--paper)] text-xs"
                  />
                  <div className="grid grid-cols-2 gap-2">
                    <input
                      type="number"
                      min={100}
                      value={tenBudget}
                      onChange={(e) => setTenBudget(e.target.value)}
                      placeholder="Orçamento £"
                      className="px-3 py-2 rounded-xl border border-[var(--line)] bg-[var(--paper)] text-xs font-mono-num"
                    />
                    <button
                      type="submit"
                      disabled={busy}
                      className="py-2 px-3 rounded-xl bg-emerald-600 text-white text-xs font-bold"
                    >
                      Abrir Licitação
                    </button>
                  </div>
                  <textarea
                    rows={2}
                    required
                    value={tenDesc}
                    onChange={(e) => setTenDesc(e.target.value)}
                    placeholder="Requisitos técnicos para empresas..."
                    className="w-full px-3 py-2 rounded-xl border border-[var(--line)] bg-[var(--paper)] text-xs"
                  />
                </form>
              )}
              {(world.tenders || []).length === 0 ? (
                <p className="text-xs text-[var(--ink-soft)]">
                  Nenhuma licitação publicada. Empresas concorrem na aba Mais → Empresas.
                </p>
              ) : (
                <div className="space-y-2.5 max-h-64 overflow-y-auto">
                  {(world.tenders || []).map((t) => (
                    <div key={t.id} className="p-3 rounded-xl bg-[var(--paper)] border border-[var(--line)] text-xs space-y-1.5">
                      <div className="flex items-center justify-between">
                        <span className="font-bold text-sm">{t.title}</span>
                        <span className="font-mono-num font-bold text-emerald-300">
                          {formatGBP(t.budgetGBP)}
                        </span>
                      </div>
                      <p className="text-[var(--ink-soft)]">{t.description}</p>
                      {t.status === 'awarded' ? (
                        <div className="text-amber-300 font-bold">
                          Vencedora: {t.winnerCompanyName}
                        </div>
                      ) : (
                        t.proposals.map((p) => (
                          <div key={p.id} className="p-2 rounded-lg bg-[var(--card)] flex items-center justify-between gap-2">
                            <span>
                              {p.companyName} · <strong className="font-mono-num">{formatGBP(p.bidGBP)}</strong>
                            </span>
                            {isPM && (
                              <button
                                type="button"
                                disabled={busy}
                                onClick={() => handleAwardTender(t.id, p.id)}
                                className="px-2.5 py-1 rounded bg-emerald-600 text-white font-bold"
                              >
                                Adjudicar
                              </button>
                            )}
                          </div>
                        ))
                      )}
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
            </>
          )}

          {execSub === 'orcamento' && (
            <>
          {/* Painel Unificado de Execução Fiscal: Tesouro da União + Gráfico Proporcional + Extrato + Comparativo */}
          {(() => {
            const activeBudget = budgets.find((b) => b.status === 'approved') || budgets[0] || null;
            const alloc = activeBudget?.allocations || {
              educationGBP: Math.max(0, parseFlexibleDecimal(eduAlloc) || 0),
              justiceSecurityGBP: Math.max(0, parseFlexibleDecimal(justAlloc) || 0),
              tradeTechGBP: Math.max(0, parseFlexibleDecimal(tradeAlloc) || 0),
              devolvedTransfersGBP: Math.max(0, parseFlexibleDecimal(devolvedAlloc) || 0),
              publicDebtServiceGBP: Math.max(0, parseFlexibleDecimal(debtAlloc) || 0),
            };
            const stateTransfersSum = activeBudget?.stateCompanyTransfersGBP
              ? Object.values(activeBudget.stateCompanyTransfersGBP).reduce((s, v) => s + (Number(v) || 0), 0)
              : 0;
            const budgetAreas = [
              { id: 'edu', label: 'Educação', amount: alloc.educationGBP || 0, color: '#D97706' },
              { id: 'jus', label: 'Justiça & Segurança', amount: alloc.justiceSecurityGBP || 0, color: '#B91C1C' },
              { id: 'trd', label: 'Comércio & Indústria', amount: alloc.tradeTechGBP || 0, color: '#0F766E' },
              { id: 'dev', label: 'Repasses Regionais', amount: alloc.devolvedTransfersGBP || 0, color: '#38BDF8' },
              { id: 'deb', label: 'Dívida Pública & Estatais', amount: (alloc.publicDebtServiceGBP || 0) + stateTransfersSum, color: '#d4af37' },
            ];
            const totalAreasGBP = budgetAreas.reduce((s, a) => s + a.amount, 0);
            const currentTaxPct = activeBudget?.taxRatePct ?? (parseFlexibleDecimal(budgetTaxRate) || 20);
            const nsiCurrentRate = nsiCompany?.savingsInterestRatePct ?? 4.25;

            const fallbackOps = [
              ...budgets
                .filter((b) => b.payrollPaidAt)
                .map((b) => ({
                  id: `bud_${b.id}`,
                  isInflow: false,
                  description: `Pagamento de Folha & Repasses · ${b.title}`,
                  amountGBP: b.totalGBP || 0,
                  createdAt: b.payrollPaidAt || b.updatedAt || b.createdAt || Date.now(),
                  actor: b.payrollPaidByName || 'Tesouro de Sua Majestade',
                })),
              ...(world.tenders || [])
                .filter((t) => t.status === 'awarded')
                .map((t) => ({
                  id: `ten_${t.id}`,
                  isInflow: false,
                  description: `Licitação Adjudicada · ${t.title}`,
                  amountGBP: t.budgetGBP || 0,
                  createdAt: t.createdAt || Date.now(),
                  actor: t.winnerCompanyName || 'Fornecedor Público',
                })),
              ...openContracts.map((c) => ({
                id: `ctr_${c.id}`,
                isInflow: false,
                description: `Contrato Aberto · ${c.title}`,
                amountGBP: c.amountGBP || 0,
                createdAt: c.createdAt || Date.now(),
                actor: c.companyName || c.authorName,
              })),
            ].sort((a, b) => b.createdAt - a.createdAt);

            const statementRows =
              treasuryTransactions.length > 0
                ? treasuryTransactions.slice(0, 8).map((tx) => {
                    const isInflow = tx.toId === 'treasury' || (tx.category === 'tax' && tx.fromId !== 'treasury');
                    return {
                      id: tx.id,
                      isInflow,
                      description: tx.description || tx.toName || tx.fromName || 'Movimentação do Tesouro',
                      amountGBP: tx.amountGBP || 0,
                      createdAt: tx.createdAt || Date.now(),
                      actor: isInflow ? tx.fromName : tx.toName,
                    };
                  })
                : fallbackOps.slice(0, 8);

            return (
              <div className="space-y-4">
                {/* Destaque Tesouro da União + Barra Proporcional por Área */}
                <div className="rounded-2xl bg-[#0a192f] border border-[#d4af37]/50 p-5 space-y-4 shadow-md">
                  <div className="flex flex-wrap items-center justify-between gap-3">
                    <div className="space-y-1">
                      <div className="text-[10px] font-bold uppercase tracking-wider text-[#d4af37]">
                        Tesouro de Sua Majestade · Conta Única da União
                      </div>
                      <div className="font-display text-2xl sm:text-3xl font-bold text-white font-mono-num">
                        {formatGBP(world.treasuryBalance)}
                      </div>
                      <div className="text-xs text-slate-300">
                        Alíquota vigente: <strong className="text-[#d4af37] font-mono-num">{currentTaxPct}%</strong>
                        {activeBudget ? (
                          <span>
                            {' '}· Referência:{' '}
                            <strong className="text-white">{activeBudget.title}</strong> ({activeBudget.status === 'approved' ? 'Aprovado' : 'Em tramitação'})
                          </span>
                        ) : (
                          <span> · Projeção base do mandato</span>
                        )}
                      </div>
                    </div>
                    <div className="text-right font-mono-num bg-[#081325] border border-[#1E3560] rounded-xl px-4 py-2.5">
                      <div className="text-[10px] uppercase tracking-wider text-slate-400">Dotação Orçamentária Total</div>
                      <div className="text-lg font-bold text-emerald-300">{formatGBP(totalAreasGBP)}</div>
                    </div>
                  </div>

                  {/* Barra Horizontal Proporcional de Divisão Orçamentária */}
                  <div className="space-y-2.5 pt-2 border-t border-white/10">
                    <div className="flex items-center justify-between text-[11px] font-bold uppercase tracking-wider text-slate-300">
                      <span>Divisão Orçamentária Proporcional por Área</span>
                      <span className="font-mono-num text-[#d4af37]">100%</span>
                    </div>
                    <div className="h-3.5 w-full rounded-full overflow-hidden flex bg-[#081325] border border-white/10">
                      {totalAreasGBP > 0 ? (
                        budgetAreas.map((area) => {
                          const pct = (area.amount / totalAreasGBP) * 100;
                          if (pct <= 0) return null;
                          return (
                            <div
                              key={area.id}
                              title={`${area.label}: ${formatGBP(area.amount)} (${pct.toFixed(1)}%)`}
                              style={{ width: `${pct}%`, backgroundColor: area.color }}
                              className="h-full transition-all first:rounded-l-full last:rounded-r-full"
                            />
                          );
                        })
                      ) : (
                        <div className="h-full w-full bg-slate-700/40" />
                      )}
                    </div>
                    <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-2 text-[11px]">
                      {budgetAreas.map((area) => {
                        const pct = totalAreasGBP > 0 ? (area.amount / totalAreasGBP) * 100 : 0;
                        return (
                          <div
                            key={area.id}
                            className="p-2 rounded-xl bg-[#081325] border border-[#1E3560] flex items-center justify-between gap-2"
                          >
                            <div className="flex items-center gap-1.5 min-w-0">
                              <span className="w-2.5 h-2.5 rounded-full shrink-0" style={{ backgroundColor: area.color }} />
                              <span className="text-slate-200 leading-tight break-words">{area.label}</span>
                            </div>
                            <div className="text-right font-mono-num shrink-0">
                              <div className="font-bold text-white">{formatGBP(area.amount)}</div>
                              <div className="text-[10px] text-[#d4af37]">{pct.toFixed(1)}%</div>
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  </div>
                </div>

                {/* Extrato Recente + Comparativo Banco da Inglaterra vs Executivo */}
                <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
                  {/* Extrato Recente de Arrecadação e Pagamentos */}
                  <div className="lg:col-span-6 rounded-2xl bg-[var(--card)] border border-[var(--line)] p-4 sm:p-5 space-y-3">
                    <div className="flex items-center justify-between gap-2">
                      <div className="text-xs font-bold uppercase tracking-wider text-[#d4af37]">
                        Extrato Recente · Arrecadação & Pagamentos
                      </div>
                      <span className="text-[10px] font-mono-num text-slate-400">
                        {statementRows.length} registro(s)
                      </span>
                    </div>
                    {statementRows.length === 0 ? (
                      <div className="p-4 rounded-xl bg-[#0a192f] border border-[#1E3560] text-xs text-slate-300">
                        Nenhuma movimentação registrada no Tesouro da União até o momento. Recolhimentos de impostos, emolumentos do Cartório e pagamentos de folha aparecerão aqui.
                      </div>
                    ) : (
                      <div className="space-y-2 max-h-64 overflow-y-auto pr-1">
                        {statementRows.map((row) => (
                          <div
                            key={row.id}
                            className="p-2.5 rounded-xl bg-[#0a192f] border border-[#1E3560] flex items-center justify-between gap-2.5 text-xs"
                          >
                            <div className="flex items-center gap-2.5 min-w-0">
                              <div
                                className={`w-7 h-7 rounded-lg flex items-center justify-center shrink-0 ${
                                  row.isInflow
                                    ? 'bg-emerald-500/20 text-emerald-300'
                                    : 'bg-rose-500/20 text-rose-300'
                                }`}
                              >
                                {row.isInflow ? (
                                  <ArrowDownLeft className="w-3.5 h-3.5" />
                                ) : (
                                  <ArrowUpRight className="w-3.5 h-3.5" />
                                )}
                              </div>
                              <div className="min-w-0">
                                <div className="font-semibold text-white leading-snug break-words">
                                  {row.description}
                                </div>
                                <div className="text-[10px] text-slate-400">
                                  {row.actor ? `${row.actor} · ` : ''}
                                  {row.createdAt ? new Date(row.createdAt).toLocaleDateString('pt-BR') : '—'}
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

                  {/* Dois Cards Comparativos Side-by-Side: Banco da Inglaterra vs. Executivo */}
                  <div className="lg:col-span-6 grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div className="rounded-2xl bg-[#0a192f] border border-[#d4af37]/45 p-4 flex flex-col justify-between gap-3 text-xs">
                      <div className="space-y-2">
                        <div className="flex items-center gap-2">
                          <Landmark className="w-4 h-4 text-[#d4af37] shrink-0" />
                          <span className="font-bold text-sm text-white leading-snug">Banco da Inglaterra</span>
                        </div>
                        <p className="text-[11px] text-slate-300 leading-relaxed">
                          Política monetária independente, supervisão de bancos comerciais e gestão da poupança estatal <strong>NS&I</strong>.
                        </p>
                        <div className="space-y-1 pt-1 border-t border-white/10 font-mono-num text-[11px]">
                          <div className="flex justify-between">
                            <span className="text-slate-400">Taxa Básica:</span>
                            <strong className="text-[#d4af37]">{world.bankRate}%</strong>
                          </div>
                          <div className="flex justify-between">
                            <span className="text-slate-400">Inflação:</span>
                            <strong className="text-rose-300">{world.inflation}%</strong>
                          </div>
                          <div className="flex justify-between">
                            <span className="text-slate-400">Poupança NS&I:</span>
                            <strong className="text-emerald-300">{nsiCurrentRate.toFixed(2)}% a.a.</strong>
                          </div>
                        </div>
                      </div>
                      <button
                        type="button"
                        onClick={() => setSub('bank')}
                        className="w-full py-2 px-3 rounded-xl bg-[#d4af37] hover:bg-amber-400 text-[#0a192f] font-bold text-xs transition-colors"
                      >
                        Gerir no Banco da Inglaterra →
                      </button>
                    </div>

                    <div className="rounded-2xl bg-[#0a192f] border border-[#1E3560] p-4 flex flex-col justify-between gap-3 text-xs">
                      <div className="space-y-2">
                        <div className="flex items-center gap-2">
                          <Building2 className="w-4 h-4 text-emerald-400 shrink-0" />
                          <span className="font-bold text-sm text-white leading-snug">Executivo · 10 Downing Street</span>
                        </div>
                        <p className="text-[11px] text-slate-300 leading-relaxed">
                          Política fiscal, proposta orçamentária, arrecadação tributária, folha salarial e repasses às pastas e estatais.
                        </p>
                        <div className="space-y-1 pt-1 border-t border-white/10 font-mono-num text-[11px]">
                          <div className="flex justify-between">
                            <span className="text-slate-400">Tesouro:</span>
                            <strong className="text-emerald-300">{formatGBP(world.treasuryBalance)}</strong>
                          </div>
                          <div className="flex justify-between">
                            <span className="text-slate-400">Imposto:</span>
                            <strong className="text-white">{currentTaxPct}%</strong>
                          </div>
                          <div className="flex justify-between">
                            <span className="text-slate-400">Orçamentos:</span>
                            <strong className="text-[#d4af37]">{budgets.length}</strong>
                          </div>
                        </div>
                      </div>
                      <div className="px-3 py-2 rounded-xl bg-[#081325] border border-emerald-500/30 text-[11px] text-emerald-300 font-semibold text-center">
                        Painel Fiscal Ativo Abaixo
                      </div>
                    </div>
                  </div>
                </div>
              </div>
            );
          })()}

          {/* Orçamento do Governo, Salários por Cargo, Repasses às Estatais & Pagamento Manual */}
          <div className="bg-[var(--card)] border border-[var(--line)] rounded-2xl p-5 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <Wallet className="w-5 h-5 text-emerald-400" />
                <div>
                  <h3 className="font-display text-lg font-bold">
                    Orçamento do Governo, Impostos & Folha Salarial
                  </h3>
                  <p className="text-xs text-[var(--ink-soft)]">
                    Defina a alíquota tributária, os salários de cada cargo e os repasses às estatais. Após aprovação nos Comuns, o titular do Tesouro de Sua Majestade executa o pagamento manual da folha.
                  </p>
                </div>
              </div>
              <span className="px-3 py-1 rounded-full bg-emerald-500/20 text-emerald-300 font-mono-num text-xs font-bold">
                Tesouro da União: {formatGBP(world.treasuryBalance)}
              </span>
            </div>

            {canProposeBudget && (
              <form onSubmit={handleProposeBudget} className="p-4 rounded-2xl bg-[var(--paper)] border border-[var(--line)] space-y-3">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs font-bold text-amber-300">
                    {reviseBudgetId ? 'Revisando Orçamento Reprovado' : 'Propor Novo Orçamento do Mandato'}
                  </span>
                  {reviseBudgetId && (
                    <button
                      type="button"
                      onClick={() => setReviseBudgetId(undefined)}
                      className="text-[11px] text-rose-300 underline"
                    >
                      Cancelar revisão
                    </button>
                  )}
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-12 gap-2.5">
                  <input
                    type="text"
                    required
                    value={budgetTitle}
                    onChange={(e) => setBudgetTitle(e.target.value)}
                    placeholder="Título do Orçamento"
                    className="sm:col-span-5 px-3 py-2 rounded-xl border border-[var(--line)] bg-[var(--card)] text-xs"
                  />
                  <input
                    type="text"
                    value={budgetSummary}
                    onChange={(e) => setBudgetSummary(e.target.value)}
                    placeholder="Diretrizes fiscais e metas"
                    className="sm:col-span-5 px-3 py-2 rounded-xl border border-[var(--line)] bg-[var(--card)] text-xs"
                  />
                  <label className="sm:col-span-2 flex items-center gap-1.5 px-3 py-1.5 rounded-xl border border-[var(--line)] bg-[var(--card)] text-xs">
                    <span className="text-[10px] text-[var(--ink-soft)]">Imposto %</span>
                    <input
                      type="text"
                      inputMode="decimal"
                      value={budgetTaxRate}
                      onChange={(e) => setBudgetTaxRate(e.target.value)}
                      placeholder="20"
                      className="w-full bg-transparent font-mono-num font-bold outline-none"
                    />
                  </label>
                </div>

                <div className="grid grid-cols-2 sm:grid-cols-5 gap-2">
                  <label className="block">
                    <span className="text-[10px] text-[var(--ink-soft)]">Educação (£)</span>
                    <input
                      type="number"
                      min={0}
                      value={eduAlloc}
                      onChange={(e) => setEduAlloc(e.target.value)}
                      className="mt-1 w-full px-2.5 py-1.5 rounded-lg border border-[var(--line)] bg-[var(--card)] text-xs font-mono-num"
                    />
                  </label>
                  <label className="block">
                    <span className="text-[10px] text-[var(--ink-soft)]">Justiça & Segurança (£)</span>
                    <input
                      type="number"
                      min={0}
                      value={justAlloc}
                      onChange={(e) => setJustAlloc(e.target.value)}
                      className="mt-1 w-full px-2.5 py-1.5 rounded-lg border border-[var(--line)] bg-[var(--card)] text-xs font-mono-num"
                    />
                  </label>
                  <label className="block">
                    <span className="text-[10px] text-[var(--ink-soft)]">Comércio & Indústria (£)</span>
                    <input
                      type="number"
                      min={0}
                      value={tradeAlloc}
                      onChange={(e) => setTradeAlloc(e.target.value)}
                      className="mt-1 w-full px-2.5 py-1.5 rounded-lg border border-[var(--line)] bg-[var(--card)] text-xs font-mono-num"
                    />
                  </label>
                  <label className="block">
                    <span className="text-[10px] text-[var(--ink-soft)]">Repasses Regionais (£)</span>
                    <input
                      type="number"
                      min={0}
                      value={devolvedAlloc}
                      onChange={(e) => setDevolvedAlloc(e.target.value)}
                      className="mt-1 w-full px-2.5 py-1.5 rounded-lg border border-[var(--line)] bg-[var(--card)] text-xs font-mono-num"
                    />
                  </label>
                  <label className="block">
                    <span className="text-[10px] text-[var(--ink-soft)]">Serviço da Dívida (£)</span>
                    <input
                      type="number"
                      min={0}
                      value={debtAlloc}
                      onChange={(e) => setDebtAlloc(e.target.value)}
                      className="mt-1 w-full px-2.5 py-1.5 rounded-lg border border-[var(--line)] bg-[var(--card)] text-xs font-mono-num"
                    />
                  </label>
                </div>

                {/* Salários por Cargo */}
                <div className="space-y-1.5 pt-1">
                  <div className="text-[11px] font-bold text-emerald-300">
                    Salários por Cargo Público (£ por ocupante)
                  </div>
                  <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                    {SALARY_OFFICES.map((off) => (
                      <label key={off.key} className="block">
                        <span className="text-[10px] text-[var(--ink-soft)] truncate block">{off.label}</span>
                        <input
                          type="number"
                          min={0}
                          value={officeSalariesDraft[off.key] || '0'}
                          onChange={(e) =>
                            setOfficeSalariesDraft((p) => ({ ...p, [off.key]: e.target.value }))
                          }
                          className="mt-0.5 w-full px-2.5 py-1 rounded-lg border border-[var(--line)] bg-[var(--card)] text-xs font-mono-num"
                        />
                      </label>
                    ))}
                  </div>
                </div>

                {/* Repasses às Estatais */}
                {stateCompanies.length > 0 && (
                  <div className="space-y-1.5 pt-1">
                    <div className="text-[11px] font-bold text-amber-300">
                      Repasses Orçamentários às Empresas Estatais (£)
                    </div>
                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                      {stateCompanies.map((sc) => (
                        <label key={sc.id} className="block">
                          <span className="text-[10px] text-[var(--ink-soft)] truncate block">{sc.name}</span>
                          <input
                            type="number"
                            min={0}
                            value={stateTransfersDraft[sc.id] || '0'}
                            onChange={(e) =>
                              setStateTransfersDraft((p) => ({ ...p, [sc.id]: e.target.value }))
                            }
                            className="mt-0.5 w-full px-2.5 py-1 rounded-lg border border-[var(--line)] bg-[var(--card)] text-xs font-mono-num"
                          />
                        </label>
                      ))}
                    </div>
                  </div>
                )}

                <AttachmentPicker
                  docUrl={budgetDocUrl}
                  pdfName={budgetPdfName}
                  pdfDataUrl={budgetPdfDataUrl}
                  onChangeDocUrl={setBudgetDocUrl}
                  onChangePdf={(n, d) => {
                    setBudgetPdfName(n);
                    setBudgetPdfDataUrl(d);
                  }}
                  onError={onNotify}
                />

                <button
                  type="submit"
                  disabled={busy}
                  className="px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-bold"
                >
                  {reviseBudgetId ? 'Reenviar Orçamento Revisado aos Comuns' : 'Enviar Orçamento à Casa dos Comuns'}
                </button>
              </form>
            )}

            {budgets.length === 0 ? (
              <p className="text-xs text-[var(--ink-soft)]">
                Nenhum Orçamento protocolado neste mandato ainda.
              </p>
            ) : (
              <div className="space-y-2.5">
                {budgets.map((b) => (
                  <div key={b.id} className="p-3.5 rounded-xl bg-[var(--paper)] border border-[var(--line)] space-y-2 text-xs">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div>
                        <span className="font-bold text-sm">{b.title}</span>{' '}
                        <span className="text-[var(--ink-soft)]">
                          · Rev. {b.revision} · por {b.authorName} · Imposto: {b.taxRatePct ?? 20}%
                        </span>
                      </div>
                      <span
                        className={`px-2.5 py-0.5 rounded-full text-[10px] font-bold uppercase ${
                          b.status === 'approved'
                            ? 'bg-emerald-600 text-white'
                            : b.status === 'rejected'
                            ? 'bg-rose-600 text-white'
                            : 'bg-amber-400 text-slate-950'
                        }`}
                      >
                        {b.status === 'approved'
                          ? 'Aprovado pelos Comuns'
                          : b.status === 'rejected'
                          ? 'Reprovado — Refazer'
                          : 'Em Votação nos Comuns'}
                      </span>
                    </div>
                    <p className="text-[var(--ink-soft)]">{b.summary}</p>
                    <div className="flex flex-wrap gap-2 text-[11px] font-mono-num">
                      <span className="px-2 py-0.5 rounded bg-[var(--card)]">Total: {formatGBP(b.totalGBP)}</span>
                      <span className="px-2 py-0.5 rounded bg-[var(--card)]">Educação: {formatGBP(b.allocations.educationGBP)}</span>
                      <span className="px-2 py-0.5 rounded bg-[var(--card)]">Justiça: {formatGBP(b.allocations.justiceSecurityGBP)}</span>
                      <span className="px-2 py-0.5 rounded bg-[var(--card)]">Comércio: {formatGBP(b.allocations.tradeTechGBP)}</span>
                      <span className="px-2 py-0.5 rounded bg-[var(--card)]">Regiões: {formatGBP(b.allocations.devolvedTransfersGBP)}</span>
                    </div>
                    <AttachmentBadges docUrl={b.docUrl} pdfName={b.pdfName} pdfDataUrl={b.pdfDataUrl} />
                    {b.auditOpinion && (
                      <div className="p-2.5 rounded-lg bg-[var(--card)] border border-emerald-500/35 text-[11px] space-y-1">
                        <div className="font-bold text-emerald-300">
                          Parecer do Tribunal de Contas Nacional:{' '}
                          {b.auditOpinion.verdict === 'favorable'
                            ? 'Favorável'
                            : b.auditOpinion.verdict === 'reservations'
                            ? 'Favorável com Ressalvas'
                            : 'Contrário / Irregularidades'}
                        </div>
                        <p className="text-[var(--ink-soft)]">
                          {b.auditOpinion.summary} — Relator(a): <strong>{b.auditOpinion.auditorName}</strong>
                        </p>
                      </div>
                    )}
                    <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
                      <span className="font-mono-num text-[11px] text-[var(--ink-soft)]">
                        Votos nos Comuns: Sim {b.yesVotes} · Reprovar {b.noVotes}
                      </span>
                      <div className="flex flex-wrap items-center gap-2">
                        {b.payrollPaidAt ? (
                          <span className="px-2.5 py-1 rounded-lg bg-emerald-500/20 text-emerald-300 text-[11px] font-bold">
                            Folha e Repasses Pagos ({b.payrollPaidByName || 'Tesouro de Sua Majestade'})
                          </span>
                        ) : (
                          b.status === 'approved' &&
                          isTreasurySecretary && (
                            <button
                              type="button"
                              disabled={busy}
                              onClick={() => handlePayPayroll(b.id)}
                              className="px-3.5 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white font-bold"
                            >
                              Efetuar Pagamento da Folha e Repasses
                            </button>
                          )
                        )}
                        {b.status === 'rejected' && canProposeBudget && (
                          <button
                            type="button"
                            onClick={() => {
                              setReviseBudgetId(b.id);
                              setBudgetTitle(b.title);
                              setBudgetSummary(b.summary);
                              setBudgetTaxRate(String(b.taxRatePct ?? 20));
                              setEduAlloc(String(b.allocations.educationGBP));
                              setJustAlloc(String(b.allocations.justiceSecurityGBP));
                              setTradeAlloc(String(b.allocations.tradeTechGBP));
                              setDevolvedAlloc(String(b.allocations.devolvedTransfersGBP));
                              setDebtAlloc(String(b.allocations.publicDebtServiceGBP));
                            }}
                            className="px-3 py-1.5 rounded-lg bg-amber-400 text-slate-950 font-bold"
                          >
                            Refazer & Reenviar Orçamento
                          </button>
                        )}
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
            </>
          )}
        </div>
      )}

      {/* 2B. BANCO DA INGLATERRA & NS&I */}
      {sub === 'bank' && (
        <div className="space-y-5">
          <InstitutionBanner
            src={UK_ASSETS.bankEngland}
            alt="Banco da Inglaterra"
            subtitle="Autoridade Monetária do Reino Unido · Threadneedle Street, Londres"
            title="Banco da Inglaterra"
            badge={
              isCentralBankOfficer ? (
                <span className="px-3 py-1 rounded-xl bg-emerald-500/80 border border-emerald-300 text-white text-xs font-bold drop-shadow">
                  Você integra o Banco da Inglaterra
                </span>
              ) : (
                <span className="px-3 py-1 rounded-xl bg-black/60 border border-white/20 text-white text-[11px] font-semibold inline-flex items-center gap-1.5 backdrop-blur-sm">
                  <Lock className="w-3.5 h-3.5 text-[#d4af37]" />
                  Suprapartidário · Indicação via Sabatina
                </span>
              )
            }
          />

          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
            <div className="p-3.5 rounded-2xl bg-[#0a192f] border border-[#d4af37]/40 text-xs">
              <div className="text-slate-300">Taxa Básica de Juros</div>
              <div className="font-display text-lg font-bold text-[#d4af37] font-mono-num">{world.bankRate}%</div>
            </div>
            <div className="p-3.5 rounded-2xl bg-[#0a192f] border border-[#1E3560] text-xs">
              <div className="text-slate-300">Inflação Anual</div>
              <div className="font-display text-lg font-bold text-rose-300 font-mono-num">{world.inflation}%</div>
            </div>
            <div className="p-3.5 rounded-2xl bg-[#0a192f] border border-[#1E3560] text-xs">
              <div className="text-slate-300">Desemprego</div>
              <div className="font-display text-lg font-bold text-sky-300 font-mono-num">{world.unemployment}%</div>
            </div>
            <div className="p-3.5 rounded-2xl bg-[#0a192f] border border-[#1E3560] text-xs">
              <div className="text-slate-300">Crescimento do PIB</div>
              <div className="font-display text-lg font-bold text-emerald-300 font-mono-num">+{world.gdpGrowth}%</div>
            </div>
          </div>

          {/* Liderança, Comitê Monetário & Taxa Básica */}
          <div className="bg-[var(--card)] border border-[var(--line)] rounded-2xl p-5 space-y-5">
            {(() => {
              const committee = world.monetaryCommittee || [];
              const govCit = world.centralBankGovernorId
                ? citizens.find((c) => c.userId === world.centralBankGovernorId)
                : undefined;
              const viceGovCit = world.centralBankViceGovernorId
                ? citizens.find((c) => c.userId === world.centralBankViceGovernorId)
                : undefined;
              const isCommitteeMember = !isRoyalAdmin && committee.some((m) => m.userId === me.userId);
              const canAssignCb = isRoyalAdmin || world.centralBankGovernorId === me.userId;

              return (
                <div className="grid grid-cols-1 md:grid-cols-2 gap-3 text-xs">
                  <div className="p-3.5 rounded-xl bg-[#0a192f] border border-[#d4af37]/50 space-y-2.5">
                    <div className="flex items-center justify-between gap-2">
                      <div className="flex items-center gap-3 min-w-0">
                        <div className="relative shrink-0">
                          {world.centralBankGovernorId && world.centralBankGovernorName ? (
                            <div className="p-0.5 rounded-xl bg-gradient-to-br from-[#f3d479] via-[#d4af37] to-[#8a6a12] shadow-md">
                              <CitizenAvatar
                                avatarUrl={govCit?.avatarUrl}
                                avatar={govCit?.avatar}
                                name={world.centralBankGovernorName}
                                partyColor="#D97706"
                                sizeClass="w-11 h-11"
                                textClass="text-base"
                                roundedClass="rounded-[10px]"
                              />
                            </div>
                          ) : (
                            <div className="w-12 h-12 rounded-xl border border-dashed border-[#d4af37]/55 bg-[#081325] flex items-center justify-center text-xs font-bold text-[#d4af37] shrink-0">
                              1º
                            </div>
                          )}
                          {world.centralBankGovernorId && world.centralBankGovernorName && (
                            <span className="absolute -top-1.5 -left-1.5 px-1.5 py-0.5 rounded-md bg-[#d4af37] text-[#0a192f] text-[10px] font-extrabold shadow-sm font-mono-num">
                              1º
                            </span>
                          )}
                        </div>
                        <div className="min-w-0">
                          <div className="text-[10px] font-bold uppercase tracking-wider text-[#d4af37]">
                            1º · Governador do Banco da Inglaterra
                          </div>
                          <div className="font-bold text-sm text-white leading-snug break-words mt-0.5">
                            {world.centralBankGovernorName || 'Cargo Vago'}
                          </div>
                          <div className="text-[10px] text-slate-400">Suprapartidário</div>
                        </div>
                      </div>
                      {!world.centralBankGovernorId && isCommitteeMember && (
                        <button
                          type="button"
                          disabled={busy}
                          onClick={() => handleCbLeadership('president')}
                          className="px-2.5 py-1.5 rounded-lg bg-[#d4af37] hover:bg-amber-400 text-[#0a192f] font-bold whitespace-nowrap"
                        >
                          Assumir
                        </button>
                      )}
                    </div>
                    {canAssignCb && committee.length > 0 && (
                      <div className="flex gap-1.5 pt-1.5 border-t border-white/10">
                        <select
                          value={cbLeaderPick.president || ''}
                          onChange={(e) => setCbLeaderPick((p) => ({ ...p, president: e.target.value }))}
                          className="flex-1 min-w-0 px-2 py-1 rounded-lg border border-[var(--line)] bg-[var(--paper)] text-[11px]"
                        >
                          <option value="">Designar membro...</option>
                          {committee.map((m) => (
                            <option key={m.userId} value={m.userId}>
                              {m.nome}
                            </option>
                          ))}
                        </select>
                        <button
                          type="button"
                          disabled={busy || !cbLeaderPick.president}
                          onClick={() => handleCbLeadership('president', cbLeaderPick.president)}
                          className="px-2.5 py-1 rounded-lg bg-[#d4af37] text-[#0a192f] font-bold disabled:opacity-50"
                        >
                          Definir
                        </button>
                      </div>
                    )}
                  </div>

                  <div className="p-3.5 rounded-xl bg-[#0a192f] border border-[#1E3560] space-y-2.5">
                    <div className="flex items-center justify-between gap-2">
                      <div className="flex items-center gap-3 min-w-0">
                        <div className="relative shrink-0">
                          {world.centralBankViceGovernorId && world.centralBankViceGovernorName ? (
                            <div className="p-0.5 rounded-xl bg-gradient-to-br from-[#f3d479] via-[#d4af37] to-[#8a6a12] shadow-md">
                              <CitizenAvatar
                                avatarUrl={viceGovCit?.avatarUrl}
                                avatar={viceGovCit?.avatar}
                                name={world.centralBankViceGovernorName}
                                partyColor="#0284C7"
                                sizeClass="w-11 h-11"
                                textClass="text-base"
                                roundedClass="rounded-[10px]"
                              />
                            </div>
                          ) : (
                            <div className="w-12 h-12 rounded-xl border border-dashed border-[#d4af37]/45 bg-[#081325] flex items-center justify-center text-xs font-bold text-[#d4af37] shrink-0">
                              2º
                            </div>
                          )}
                          {world.centralBankViceGovernorId && world.centralBankViceGovernorName && (
                            <span className="absolute -top-1.5 -left-1.5 px-1.5 py-0.5 rounded-md bg-[#d4af37] text-[#0a192f] text-[10px] font-extrabold shadow-sm font-mono-num">
                              2º
                            </span>
                          )}
                        </div>
                        <div className="min-w-0">
                          <div className="text-[10px] font-bold uppercase tracking-wider text-sky-300">
                            2º · Vice-Governador do Banco da Inglaterra
                          </div>
                          <div className="font-bold text-sm text-white leading-snug break-words mt-0.5">
                            {world.centralBankViceGovernorName || 'Cargo Vago'}
                          </div>
                          <div className="text-[10px] text-slate-400">Suprapartidário</div>
                        </div>
                      </div>
                      {!world.centralBankViceGovernorId && isCommitteeMember && (
                        <button
                          type="button"
                          disabled={busy}
                          onClick={() => handleCbLeadership('vice')}
                          className="px-2.5 py-1.5 rounded-lg bg-sky-500 hover:bg-sky-400 text-slate-950 font-bold whitespace-nowrap"
                        >
                          Assumir
                        </button>
                      )}
                    </div>
                    {canAssignCb && committee.length > 0 && (
                      <div className="flex gap-1.5 pt-1.5 border-t border-white/10">
                        <select
                          value={cbLeaderPick.vice || ''}
                          onChange={(e) => setCbLeaderPick((p) => ({ ...p, vice: e.target.value }))}
                          className="flex-1 min-w-0 px-2 py-1 rounded-lg border border-[var(--line)] bg-[var(--paper)] text-[11px]"
                        >
                          <option value="">Designar membro...</option>
                          {committee.map((m) => (
                            <option key={m.userId} value={m.userId}>
                              {m.nome}
                            </option>
                          ))}
                        </select>
                        <button
                          type="button"
                          disabled={busy || !cbLeaderPick.vice}
                          onClick={() => handleCbLeadership('vice', cbLeaderPick.vice)}
                          className="px-2.5 py-1 rounded-lg bg-sky-500 text-slate-950 font-bold disabled:opacity-50"
                        >
                          Definir
                        </button>
                      </div>
                    )}
                  </div>
                </div>
              );
            })()}

            {/* Membros do Comitê Monetário */}
            <div className="grid grid-cols-1 md:grid-cols-3 gap-2.5">
              {(world.monetaryCommittee || []).length === 0 ? (
                <div className="md:col-span-3 p-3 rounded-xl bg-[var(--paper)] border border-[var(--line)] text-xs text-[var(--ink-soft)]">
                  Comitê Monetário sem membros empossados no momento. Utilize a indicação para Sabatina abaixo (exige cidadão Sem partido).
                </div>
              ) : (
                (world.monetaryCommittee || []).map((m) => {
                  const memCit = citizens.find((c) => c.userId === m.userId);
                  return (
                    <div
                      key={m.userId}
                      className="p-3 rounded-xl bg-[var(--paper)] border border-[var(--line)] flex items-center gap-2.5 text-xs"
                    >
                      <CitizenAvatar
                        avatarUrl={memCit?.avatarUrl}
                        avatar={memCit?.avatar}
                        name={m.nome}
                        partyColor="#64748B"
                        sizeClass="w-9 h-9"
                        textClass="text-sm"
                        roundedClass="rounded-lg"
                      />
                      <div className="min-w-0">
                        <div className="text-[10px] text-amber-300 font-semibold leading-snug">
                          {m.roleTitle || 'Diretor(a) do Comitê Monetário'}
                        </div>
                        <div className="font-bold text-white leading-snug break-words">{m.nome}</div>
                        <div className="text-[10px] text-[var(--ink-soft)]">Suprapartidário</div>
                      </div>
                    </div>
                  );
                })
              )}
            </div>

            {isCentralBankOfficer && (
              <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 pt-1">
                <form
                  onSubmit={handleUpdateBankRate}
                  className="lg:col-span-4 p-4 rounded-2xl bg-[var(--paper)] border border-[var(--line)] space-y-2.5 h-fit"
                >
                  <div className="flex items-center gap-1.5 text-xs font-bold text-amber-300">
                    <Building2 className="w-4 h-4" />
                    <span>Alterar Taxa Básica de Juros</span>
                  </div>
                  <p className="text-[11px] text-[var(--ink-soft)]">
                    Taxa vigente: <strong className="font-mono-num text-amber-200">{world.bankRate}%</strong> · Inflação:{' '}
                    <strong className="font-mono-num text-rose-300">{world.inflation}%</strong>
                  </p>
                  <div className="flex items-center gap-2">
                    <input
                      type="text"
                      inputMode="decimal"
                      value={bankRateDraft}
                      onChange={(e) => setBankRateDraft(e.target.value)}
                      placeholder="4,75"
                      className="w-28 px-3 py-2 rounded-xl border border-[var(--line)] bg-[var(--card)] text-xs font-mono-num font-bold"
                    />
                    <button
                      type="submit"
                      disabled={busy}
                      className="flex-1 py-2 px-3 rounded-xl bg-amber-400 hover:bg-amber-300 text-slate-950 text-xs font-bold"
                    >
                      Aplicar Taxa (%)
                    </button>
                  </div>
                </form>

                <form
                  onSubmit={handlePublishCbMinute}
                  className="lg:col-span-8 p-4 rounded-2xl bg-[var(--paper)] border border-[var(--line)] space-y-2.5"
                >
                  <div className="text-xs font-bold text-amber-300">
                    Publicar Ata do Comitê de Política Monetária
                  </div>
                  <input
                    type="text"
                    required
                    value={cbMinuteTitle}
                    onChange={(e) => setCbMinuteTitle(e.target.value)}
                    placeholder="Título da Ata (ex: Ata da 14ª Reunião do Comitê Monetário)"
                    className="w-full px-3 py-2 rounded-xl border border-[var(--line)] bg-[var(--card)] text-xs"
                  />
                  <textarea
                    rows={2}
                    required
                    value={cbMinuteSummary}
                    onChange={(e) => setCbMinuteSummary(e.target.value)}
                    placeholder="Fundamentação técnica sobre juros, liquidez e projeção de inflação..."
                    className="w-full px-3 py-2 rounded-xl border border-[var(--line)] bg-[var(--card)] text-xs"
                  />
                  <AttachmentPicker
                    compact
                    docUrl={cbMinuteDocUrl}
                    pdfName={cbMinutePdfName}
                    pdfDataUrl={cbMinutePdfDataUrl}
                    onChangeDocUrl={setCbMinuteDocUrl}
                    onChangePdf={(n, d) => {
                      setCbMinutePdfName(n);
                      setCbMinutePdfDataUrl(d);
                    }}
                    onError={onNotify}
                  />
                  <button
                    type="submit"
                    disabled={busy}
                    className="px-4 py-2 rounded-xl bg-amber-400 hover:bg-amber-300 text-slate-950 text-xs font-bold"
                  >
                    Publicar Ata Oficial do Banco Central
                  </button>
                </form>
              </div>
            )}

            {/* Atas do Banco Central */}
            <div className="pt-2 border-t border-[var(--line)] space-y-2">
              <div className="text-xs font-bold uppercase tracking-wider text-amber-300">
                Atas do Comitê de Política Monetária ({(world.centralBankMinutes || []).length})
              </div>
              {(world.centralBankMinutes || []).length === 0 ? (
                <p className="text-xs text-[var(--ink-soft)]">
                  Nenhuma ata monetária publicada até o momento.
                </p>
              ) : (
                <div className="grid grid-cols-1 md:grid-cols-2 gap-2.5">
                  {(world.centralBankMinutes || []).slice(0, 8).map((min) => (
                    <div
                      key={min.id}
                      className="p-3 rounded-xl bg-[var(--paper)] border border-[var(--line)] text-xs space-y-1.5"
                    >
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <span className="font-bold text-amber-200">{min.title}</span>
                        <span className="px-2 py-0.5 rounded bg-amber-500/20 text-amber-300 font-mono-num text-[10px] font-bold">
                          Juros {min.ratePct}% · IPCA {min.inflationPct}%
                        </span>
                      </div>
                      <p className="text-[var(--ink-soft)]">{min.summary}</p>
                      <div className="text-[11px] text-[var(--ink-soft)]">
                        Relatoria: <strong>{min.authorName}</strong> ·{' '}
                        {new Date(min.createdAt).toLocaleDateString('pt-BR')}
                      </div>
                      <AttachmentBadges docUrl={min.docUrl} pdfName={min.pdfName} pdfDataUrl={min.pdfDataUrl} />
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>

          {/* Gestão Centralizada da NS&I (Poupança e Investimentos Nacionais) */}
          {(() => {
            const directorCit = nsiCompany?.presidentId
              ? citizens.find((c) => c.userId === nsiCompany.presidentId)
              : undefined;
            const currentNsiRate = nsiCompany?.savingsInterestRatePct ?? 4.25;
            return (
              <div className="bg-[#0a192f] border border-[#d4af37]/50 rounded-2xl p-5 space-y-4 shadow-md">
                <div className="flex flex-col sm:flex-row sm:items-center gap-4">
                  <img
                    src={nsiCompany?.logoUrl || NSI_OFFICIAL_LOGO_URL}
                    alt={NSI_OFFICIAL_NAME}
                    className="w-16 h-16 rounded-2xl object-cover border-2 border-[#d4af37]/70 shrink-0 shadow-md"
                  />
                  <div className="min-w-0 flex-1 space-y-1">
                    <div className="text-[10px] font-bold uppercase tracking-wider text-[#d4af37]">
                      Poupança Estatal · Garantia 100% do Tesouro Nacional
                    </div>
                    <h3 className="font-display text-base sm:text-lg font-bold text-white leading-snug">
                      {NSI_OFFICIAL_NAME}
                    </h3>
                    <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-slate-300">
                      <span>
                        Diretor-Executivo: <strong className="text-white">{nsiCompany?.presidentName || 'Cargo Vago'}</strong>
                      </span>
                      <span className="font-mono-num">
                        Rendimento: <strong className="text-emerald-300">{currentNsiRate.toFixed(2)}% a.a.</strong>
                      </span>
                      <span className="font-mono-num text-[#d4af37]">
                        {formatClientCountLabel(nsiCompany ? getInstitutionClientCount(nsiCompany) : 0)}
                      </span>
                    </div>
                  </div>
                  {directorCit && (
                    <div className="p-0.5 rounded-xl bg-gradient-to-br from-[#f3d479] via-[#d4af37] to-[#8a6a12] shrink-0 self-start sm:self-center">
                      <CitizenAvatar
                        avatarUrl={directorCit.avatarUrl}
                        avatar={directorCit.avatar}
                        name={directorCit.politicalName}
                        sizeClass="w-11 h-11"
                        textClass="text-sm"
                        roundedClass="rounded-[10px]"
                      />
                    </div>
                  )}
                </div>

                {(isPM || isRoyalAdmin || canAdjustNsiRate) && (
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-3 pt-3 border-t border-white/10">
                    {(isPM || isRoyalAdmin) && (
                      <form onSubmit={handleNominateNsiDirector} className="space-y-2">
                        <label className="block text-[11px] font-bold text-[#d4af37]">
                          Indicar Diretor-Executivo da NS&I (via Sabatina)
                        </label>
                        <div className="flex flex-wrap gap-2">
                          <select
                            required
                            value={nsiNomineeUid}
                            onChange={(e) => setNsiNomineeUid(e.target.value)}
                            className="flex-1 min-w-[160px] px-2.5 py-2 rounded-xl border border-[var(--line)] bg-[var(--paper)] text-xs"
                          >
                            <option value="">Selecionar cidadão...</option>
                            {nonRoyaltyCitizens.map((c) => (
                              <option key={c.userId} value={c.userId}>
                                {c.politicalName} ({getPartyCodeOrLabel(c.party)})
                              </option>
                            ))}
                          </select>
                          <button
                            type="submit"
                            disabled={busy || !nsiNomineeUid}
                            className="px-3 py-2 rounded-xl bg-[#d4af37] hover:bg-amber-400 disabled:opacity-45 text-[#0a192f] text-xs font-bold whitespace-nowrap"
                          >
                            Indicar para Sabatina
                          </button>
                        </div>
                      </form>
                    )}

                    {canAdjustNsiRate && (
                      <form onSubmit={handleSaveNsiRate} className="space-y-2">
                        <label className="block text-[11px] font-bold text-emerald-300">
                          Ajustar Taxa Anual da Poupança Estatal (% a.a.)
                        </label>
                        <div className="flex flex-wrap gap-2">
                          <input
                            type="number"
                            step="0.05"
                            min="0"
                            max="25"
                            value={nsiRateDraft}
                            onChange={(e) => setNsiRateDraft(e.target.value)}
                            placeholder={`Atual: ${currentNsiRate.toFixed(2)}%`}
                            className="flex-1 min-w-[120px] px-3 py-2 rounded-xl border border-[var(--line)] bg-[var(--paper)] text-xs font-mono-num"
                          />
                          <button
                            type="submit"
                            disabled={busy}
                            className="px-3 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-500 disabled:opacity-45 text-white text-xs font-bold whitespace-nowrap"
                          >
                            Salvar Taxa
                          </button>
                        </div>
                      </form>
                    )}
                  </div>
                )}
              </div>
            );
          })()}

          {/* Painel de Supervisão do Sistema Financeiro & Correntistas */}
          {(() => {
            const supervisedInstitutions = [
              ...(nsiCompany ? [nsiCompany] : []),
              ...companies.filter((c) => c.authorized && isCommercialBankCompany(c) && !isNsICompany(c)),
            ];
            const canSeeAnyHolders = canInspectBankClients || isNsiDirector;

            return (
              <div className="bg-[var(--card)] border border-[var(--line)] rounded-2xl p-5 space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-2 text-xs font-bold text-amber-300">
                    <Landmark className="w-4 h-4" />
                    <span>Supervisão do Sistema Financeiro & Correntistas</span>
                  </div>
                  <span className="inline-flex items-center gap-1 text-[10px] font-bold uppercase tracking-wider text-slate-300">
                    <Lock className="w-3 h-3 text-[#d4af37]" />
                    {canSeeAnyHolders ? 'Acesso Restrito Autorizado' : 'Sigilo Bancário Ativo'}
                  </span>
                </div>

                {/* Visão Pública: APENAS nome, logotipo, categoria e total de correntistas */}
                <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                  {supervisedInstitutions.map((inst) => {
                    const isNsi = isNsICompany(inst);
                    const clientCount = getInstitutionClientCount(inst);
                    return (
                      <div
                        key={inst.id}
                        className="p-3.5 rounded-xl bg-[#0a192f] border border-[#1E3560] flex items-center justify-between gap-3 text-xs"
                      >
                        <div className="flex items-center gap-3 min-w-0">
                          <InstitutionLogo
                            company={inst}
                            sizeClass="w-10 h-10"
                            roundedClass="rounded-xl"
                            borderClass="border border-[#d4af37]/45"
                            textClass="text-sm"
                          />
                          <div className="min-w-0">
                            <div className="text-[10px] font-bold uppercase tracking-wider text-[#d4af37]">
                              {isNsi ? 'Instituição Estatal' : 'Banco Comercial'}
                            </div>
                            <div className="font-bold text-white leading-snug break-words">{inst.name}</div>
                          </div>
                        </div>
                        <div className="text-right font-mono-num shrink-0">
                          <div className="text-sm font-bold text-emerald-300">
                            {formatClientCountLabel(clientCount)}
                          </div>
                        </div>
                      </div>
                    );
                  })}
                </div>

                {/* Visão Restrita: listagem nominal computada e exibida EXCLUSIVAMENTE para Autoridade Monetária / Direção NS&I / Admin */}
                {canSeeAnyHolders ? (
                  <div className="space-y-3 pt-2 border-t border-white/10">
                    <div className="text-[11px] font-bold uppercase tracking-wider text-amber-200">
                      Detalhamento Nominal de Correntistas (Sigilo Bancário)
                    </div>
                    <div className="space-y-2.5 max-h-80 overflow-y-auto pr-1">
                      {supervisedInstitutions
                        .filter((inst) => canInspectBankClients || (isNsiDirector && isNsICompany(inst)))
                        .map((inst) => {
                          const isNsi = isNsICompany(inst);
                          const holders = citizens
                            .map((cit) => {
                              const checkingAcc = isNsi
                                ? null
                                : getCitizenCommercialAccounts(cit, companies).find((a) => a.bankId === inst.id) || null;
                              const hasSavingsHere =
                                Boolean(cit.savingsAccount?.opened && cit.savingsAccount.bankId === inst.id);
                              if (!checkingAcc && !hasSavingsHere) return null;
                              return { cit, checkingAcc, hasSavingsHere };
                            })
                            .filter(Boolean) as Array<{
                            cit: Citizen;
                            checkingAcc: ReturnType<typeof getCitizenCommercialAccounts>[number] | null;
                            hasSavingsHere: boolean;
                          }>;

                          return (
                            <div
                              key={`audit_${inst.id}`}
                              className="p-3 rounded-xl bg-[#081736]/75 border border-[#d4af37]/25 space-y-2 text-xs"
                            >
                              <div className="flex items-center justify-between gap-2">
                                <span className="font-bold text-white leading-snug break-words">{inst.name}</span>
                                <span className="font-mono-num text-[10px] text-[#d4af37] shrink-0">
                                  {holders.length} titular(es) ativo(s)
                                </span>
                              </div>
                              {holders.length === 0 ? (
                                <div className="text-[11px] text-slate-400">
                                  Nenhum cliente com conta ativa nesta instituição.
                                </div>
                              ) : (
                                <div className="space-y-1.5">
                                  {holders.map(({ cit, checkingAcc, hasSavingsHere }) => (
                                    <div
                                      key={`${inst.id}_${cit.userId}`}
                                      className="p-2 rounded-lg bg-[#0b1120] border border-white/10 flex items-center justify-between gap-2"
                                    >
                                      <div className="flex items-center gap-2 min-w-0">
                                        <CitizenAvatar
                                          avatarUrl={cit.avatarUrl}
                                          avatar={cit.avatar}
                                          name={cit.politicalName}
                                          sizeClass="w-7 h-7"
                                          textClass="text-[10px]"
                                          roundedClass="rounded-lg"
                                        />
                                        <div className="min-w-0">
                                          <div className="font-bold text-white leading-snug break-words">
                                            {cit.politicalName}
                                          </div>
                                          <div className="text-[10px] text-slate-400">
                                            {checkingAcc ? `Conta Corrente ${checkingAcc.accountNumber}` : ''}
                                            {checkingAcc && hasSavingsHere ? ' · ' : ''}
                                            {hasSavingsHere ? `Poupança ${cit.savingsAccount?.accountNumber || ''}` : ''}
                                          </div>
                                        </div>
                                      </div>
                                      <div className="text-right font-mono-num text-[11px] shrink-0">
                                        {checkingAcc && (
                                          <div className="text-[#d4af37] font-bold">
                                            {formatGBP(cit.balanceGBP || 0)}
                                          </div>
                                        )}
                                        {hasSavingsHere && (
                                          <div className="text-emerald-300 text-[10px]">
                                            Poupança: {formatGBP(cit.savingsAccount?.balanceGBP || 0)}
                                          </div>
                                        )}
                                      </div>
                                    </div>
                                  ))}
                                </div>
                              )}
                            </div>
                          );
                        })}
                    </div>
                  </div>
                ) : (
                  <div className="p-3 rounded-xl bg-[#081736]/60 border border-white/10 text-[11px] text-slate-300 flex items-center gap-2">
                    <Lock className="w-3.5 h-3.5 text-[#d4af37] shrink-0" />
                    <span>
                      Sigilo Bancário protegido: nomes de titulares, saldos e chaves são exibidos exclusivamente ao Governador, Vice-Governador e membros do Comitê Monetário do Banco da Inglaterra.
                    </span>
                  </div>
                )}
              </div>
            );
          })()}

          {/* Sabatinas Econômicas, Banco Central & NS&I */}
          {(() => {
            const econSabatinas = (world.sabatinas || []).filter(
              (s) => s.organ === 'monetaryCommittee' || s.organ === 'stateCompanyPresident'
            );
            return (
              <div className="bg-[var(--card)] border border-[var(--line)] rounded-2xl p-5 grid grid-cols-1 lg:grid-cols-12 gap-4">
                <div className="lg:col-span-5 p-4 rounded-2xl bg-[var(--paper)] border border-[var(--line)] space-y-2.5 h-fit">
                  <div className="text-xs font-bold text-amber-300">
                    Indicar para Sabatina · Banco Central, NS&I & Estatais
                  </div>
                  {sabatinaOrgan === 'monetaryCommittee' && (
                    <div className="p-2.5 rounded-xl bg-amber-500/10 border border-amber-400/30 text-[11px] text-amber-200">
                      <strong>Requisito:</strong> Sem partido +{' '}
                      <strong>{getSabatinaDiplomaRequirement('monetaryCommittee').label}</strong> emitido por universidade britânica.
                    </div>
                  )}
                  {isPM || isRoyalAdmin ? (
                    <form onSubmit={handleNominateSabatina} className="space-y-2">
                      <select
                        value={sabatinaOrgan}
                        onChange={(e) =>
                          setSabatinaOrgan(
                            e.target.value as 'monetaryCommittee' | 'stateCompanyPresident' | 'nsiDirector'
                          )
                        }
                        className="w-full px-3 py-2 rounded-xl border border-[var(--line)] bg-[var(--card)] text-xs"
                      >
                        <option value="monetaryCommittee">
                          Banco Central · Comitê Monetário (Sem partido + Diploma Economia/Finanças)
                        </option>
                        <option value="nsiDirector">
                          Diretor-Executivo da {NSI_OFFICIAL_NAME}
                        </option>
                        <option value="stateCompanyPresident">Presidência de Empresa Estatal</option>
                      </select>

                      {sabatinaOrgan === 'stateCompanyPresident' && (
                        <select
                          required
                          value={sabatinaCompanyId}
                          onChange={(e) => setSabatinaCompanyId(e.target.value)}
                          className="w-full px-3 py-2 rounded-xl border border-[var(--line)] bg-[var(--card)] text-xs"
                        >
                          <option value="">Selecionar empresa estatal...</option>
                          {stateCompanies.map((sc) => (
                            <option key={sc.id} value={sc.id}>
                              {sc.name}
                            </option>
                          ))}
                        </select>
                      )}

                      {(() => {
                        const eligible = nonRoyaltyCitizens.filter(
                          (c) =>
                            sabatinaOrgan !== 'monetaryCommittee' ||
                            (c.party === 'IND' && hasRequiredUniversityDiploma(c, 'monetaryCommittee').ok)
                        );
                        return (
                          <>
                            <select
                              required
                              value={sabatinaCandidateUid}
                              onChange={(e) => setSabatinaCandidateUid(e.target.value)}
                              className="w-full px-3 py-2 rounded-xl border border-[var(--line)] bg-[var(--card)] text-xs"
                            >
                              <option value="">Selecionar cidadão indicado...</option>
                              {eligible.map((c) => (
                                <option key={c.userId} value={c.userId}>
                                  {c.politicalName} ({c.party === 'IND' ? 'Sem Partido' : c.party})
                                  {sabatinaOrgan === 'monetaryCommittee' ? ' · Diplomado' : ''}
                                </option>
                              ))}
                            </select>
                            {sabatinaOrgan === 'monetaryCommittee' && eligible.length === 0 && (
                              <p className="text-[11px] text-rose-300">
                                Nenhum cidadão Sem Partido possui Diploma em Economia ou Finanças no momento.
                              </p>
                            )}
                          </>
                        );
                      })()}

                      <button
                        type="submit"
                        disabled={
                          busy ||
                          !sabatinaCandidateUid ||
                          (sabatinaOrgan === 'stateCompanyPresident' && !sabatinaCompanyId)
                        }
                        className="w-full py-2 px-3 rounded-xl bg-amber-400 text-slate-950 text-xs font-bold disabled:opacity-50"
                      >
                        Encaminhar para Sabatina
                      </button>
                    </form>
                  ) : (
                    <p className="text-[11px] text-[var(--ink-soft)]">
                      Apenas o Primeiro-Ministro ou a Coroa podem indicar nomes ao Comitê Monetário, Diretoria da NS&I ou Presidência de Empresas Estatais.
                    </p>
                  )}
                </div>

                <div className="lg:col-span-7 p-4 rounded-2xl bg-[var(--paper)] border border-[var(--line)] space-y-2">
                  <div className="text-xs font-bold">
                    Sabatinas Econômicas, NS&I & Estatais ({econSabatinas.length})
                  </div>
                  {econSabatinas.length === 0 ? (
                    <p className="text-xs text-[var(--ink-soft)]">
                      Nenhuma sabatina do Banco Central, NS&I ou Estatal em andamento.
                    </p>
                  ) : (
                    <div className="space-y-2">
                      {econSabatinas.map((s) => {
                        const voted = s.votedBy.includes(me.userId);
                        return (
                          <div
                            key={s.id}
                            className="p-3 rounded-xl bg-[var(--card)] border border-[var(--line)] flex flex-wrap items-center justify-between gap-2 text-xs"
                          >
                            <div>
                              <div className="text-[11px] font-bold text-amber-300">
                                {SABATINA_ORGAN_LABELS[s.organ]}
                                {s.companyName ? ` · ${s.companyName}` : ''}
                              </div>
                              <div className="font-bold">
                                {s.nome} ({s.party === 'IND' ? 'Sem Partido' : s.party}) · por {s.nominatedBy}
                              </div>
                              <div className="text-[11px] text-[var(--ink-soft)] font-mono-num">
                                {s.status === 'pending'
                                  ? 'Em Votação Parlamentar'
                                  : s.status === 'approved'
                                  ? 'Aprovado'
                                  : 'Rejeitado'}{' '}
                                · Sim {s.yesVotes} / Não {s.noVotes}
                              </div>
                            </div>
                            {s.status === 'pending' && !isRoyalAdmin && !voted && (
                              <div className="flex gap-1.5">
                                <button
                                  type="button"
                                  disabled={busy}
                                  onClick={() => handleVoteSabatina(s.id, true)}
                                  className="px-2.5 py-1 rounded-lg bg-emerald-600 text-white text-[11px] font-bold flex items-center gap-1"
                                >
                                  <CheckCircle2 className="w-3.5 h-3.5" /> Aprovar
                                </button>
                                <button
                                  type="button"
                                  disabled={busy}
                                  onClick={() => handleVoteSabatina(s.id, false)}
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
          })()}
        </div>
      )}

      {/* 3. CASA DOS COMUNS (7 ASSENTOS) */}
      {sub === 'commons' && (
        <div className="space-y-5">
          <InstitutionBanner
            src={UK_ASSETS.westminster}
            alt="Palácio de Westminster — Casa dos Comuns"
            subtitle="Casa Baixa · Parlamento da União (Westminster)"
            title="Casa dos Comuns"
          />

          <div className="grid grid-cols-2 lg:grid-cols-4 gap-2.5">
            {[
              {
                id: 'plenario' as const,
                title: 'Plenário ao Vivo',
                meta: activeVotingBudget ? 'Orçamento em votação' : 'Debate e voz ao vivo',
                icon: Landmark,
              },
              {
                id: 'bancadas' as const,
                title: 'Bancadas & Mesa',
                meta: `${(world.commonsSeats || []).length}/${COMMONS_SEATS_CAPACITY} assentos`,
                icon: Users,
              },
              {
                id: 'pauta' as const,
                title: 'Pauta & Leis',
                meta: `${commonsBills.length} projeto(s) em debate`,
                icon: ScrollText,
              },
              {
                id: 'sessoes' as const,
                title: 'Sessões, Atas & CPIs',
                meta: `${cpis.length} CPI(s) · ${sessions.filter((s) => s.house === 'commons').length} sessão(ões)`,
                icon: CalendarClock,
              },
            ].map((block) => {
              const Icon = block.icon;
              const active = commonsSub === block.id;
              return (
                <button
                  key={block.id}
                  type="button"
                  onClick={() => setCommonsSub(block.id)}
                  className={`text-left p-3.5 rounded-2xl border transition-all flex items-start gap-3 ${
                    active
                      ? 'bg-[#122952] border-[#d4af37] shadow-md'
                      : 'bg-[#0a192f] border-[#1E3560] hover:border-[#d4af37]/50 hover:bg-[#102447]'
                  }`}
                >
                  <div
                    className={`w-9 h-9 rounded-xl flex items-center justify-center shrink-0 border ${
                      active
                        ? 'bg-[#d4af37]/15 border-[#d4af37]/70 text-[#d4af37]'
                        : 'bg-[#081325] border-[#1E3560] text-[#d4af37]/80'
                    }`}
                  >
                    <Icon className="w-4 h-4" />
                  </div>
                  <div className="min-w-0 flex-1">
                    <div className={`text-xs sm:text-sm font-bold leading-snug ${active ? 'text-[#d4af37]' : 'text-white'}`}>
                      {block.title}
                    </div>
                    <div className="text-[11px] text-slate-300/80 leading-snug mt-0.5 font-mono-num">
                      {block.meta}
                    </div>
                  </div>
                </button>
              );
            })}
          </div>

          {commonsSub === 'plenario' && (
            <>
          {activeVotingBudget && (
            <div className="p-4 rounded-2xl bg-gradient-to-r from-emerald-900/40 to-blue-900/40 border border-emerald-400/40 flex flex-wrap items-center justify-between gap-3">
              <div className="space-y-0.5 text-xs">
                <div className="font-bold text-emerald-300">
                  Orçamento em Votação na Casa dos Comuns · {activeVotingBudget.title}
                </div>
                <div className="text-[var(--ink-soft)] font-mono-num">
                  Total: {formatGBP(activeVotingBudget.totalGBP)} · Sim {activeVotingBudget.yesVotes} / Reprovar {activeVotingBudget.noVotes}
                </div>
                {activeVotingBudget.auditOpinion && (
                  <div className="text-[11px] text-emerald-200 pt-0.5">
                    Parecer do Tribunal de Contas Nacional:{' '}
                    <strong>
                      {activeVotingBudget.auditOpinion.verdict === 'favorable'
                        ? 'Favorável'
                        : activeVotingBudget.auditOpinion.verdict === 'reservations'
                        ? 'Com Ressalvas'
                        : 'Contrário'}
                    </strong>{' '}
                    — {activeVotingBudget.auditOpinion.summary}
                  </div>
                )}
              </div>
              {!isRoyalAdmin && !activeVotingBudget.votedBy.includes(me.userId) && (
                <div className="flex gap-2">
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() => handleVoteBudget(activeVotingBudget.id, true)}
                    className="px-3.5 py-1.5 rounded-xl bg-emerald-600 text-white text-xs font-bold"
                  >
                    Aprovar Orçamento
                  </button>
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() => handleVoteBudget(activeVotingBudget.id, false)}
                    className="px-3.5 py-1.5 rounded-xl bg-rose-600 text-white text-xs font-bold"
                  >
                    Reprovar (Refazer)
                  </button>
                </div>
              )}
            </div>
          )}

          <InstitutionInternalElectionBanner
            institutionKeys={['commons_leadership', 'union_pm']}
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
          )}

          {commonsSub === 'bancadas' && (
            <>
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5 text-xs">
            <div className="p-3 rounded-xl bg-[#0D1D3A] border border-[#1E3560]">
              <div className="text-[10px] font-bold uppercase text-[#D4AF37]">Mandato · Presidência da Casa</div>
              <div className="font-semibold text-white leading-snug break-words mt-0.5">{world.speakerCommonsName || 'Cargo Vago'}</div>
              <div className="text-[10px] text-slate-400 font-mono-num mt-0.5">
                {world.speakerCommonsUserId
                  ? getOfficeMandateInfo(world, 'speakerCommons', 'leadershipBoardDays').summaryLabel
                  : `Duração da Mesa: ${getOfficeMandateInfo(world, 'speakerCommons', 'leadershipBoardDays').durationDays} dias`}
              </div>
            </div>
            <div className="p-3 rounded-xl bg-[#0D1D3A] border border-[#1E3560]">
              <div className="text-[10px] font-bold uppercase text-[#D4AF37]">Mandato · Vice-Presidência</div>
              <div className="font-semibold text-white leading-snug break-words mt-0.5">{world.viceSpeakerCommonsName || 'Cargo Vago'}</div>
              <div className="text-[10px] text-slate-400 font-mono-num mt-0.5">
                {world.viceSpeakerCommonsUserId
                  ? getOfficeMandateInfo(world, 'viceSpeakerCommons', 'leadershipBoardDays').summaryLabel
                  : `Duração da Mesa: ${getOfficeMandateInfo(world, 'viceSpeakerCommons', 'leadershipBoardDays').durationDays} dias`}
              </div>
            </div>
            <div className="p-3 rounded-xl bg-[#0D1D3A] border border-[#1E3560]">
              <div className="text-[10px] font-bold uppercase text-[#D4AF37]">Legislatura da União</div>
              <div className="font-semibold text-white mt-0.5">
                Duração: {getOfficeMandateInfo(world, 'commons_legislature', 'unionLegislativeDays').durationDays} dias
              </div>
              <div className="text-[10px] text-slate-400 mt-0.5">
                Definida pela Comissão Eleitoral
              </div>
            </div>
          </div>

          <HemicycleBar
            title="Bancadas da Casa dos Comuns"
            subtitle={`Presidência: ${world.speakerCommonsName || 'Vaga'} · Vice-Presidência: ${world.viceSpeakerCommonsName || 'Vaga'}`}
            capacity={COMMONS_SEATS_CAPACITY}
            seats={world.commonsSeats || []}
            citizens={citizens}
            seatRoleLabel="Deputado(a) dos Comuns"
            president={{
              userId: world.speakerCommonsUserId,
              nome: world.speakerCommonsName,
              titleLabel: 'Presidente da Casa dos Comuns',
              emptyLabel: 'Vago — Deputados podem assumir',
            }}
            vicePresident={{
              userId: world.viceSpeakerCommonsUserId,
              nome: world.viceSpeakerCommonsName,
              titleLabel: 'Vice-Presidente da Casa dos Comuns',
              emptyLabel: 'Cargo Vago',
            }}
            canClaimLeadership={isCommonsMP && !isRoyalAdmin}
            onClaimPresident={() => handleClaimSpeaker('commons', 'president')}
            onClaimVice={() => handleClaimSpeaker('commons', 'vice')}
            accentColor="#047857"
          />

          {isCommonsMP && (!world.speakerCommonsUserId || !world.viceSpeakerCommonsUserId) && (
            <div className="p-4 rounded-2xl bg-emerald-500/15 border border-emerald-400/40 text-emerald-100 flex flex-wrap items-center justify-between gap-3">
              <div className="text-xs">
                <strong>Você ocupa um assento na Casa dos Comuns!</strong> Assuma um dos cargos vagos da Mesa Diretora para conduzir as sessões plenárias.
              </div>
              <div className="flex flex-wrap gap-2">
                {!world.speakerCommonsUserId && !isCommonsSpeaker && (
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() => handleClaimSpeaker('commons', 'president')}
                    className="px-3.5 py-2 rounded-xl bg-emerald-700 text-white text-xs font-bold whitespace-nowrap"
                  >
                    Assumir Presidência dos Comuns
                  </button>
                )}
                {!world.viceSpeakerCommonsUserId && !isCommonsViceSpeaker && (
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() => handleClaimSpeaker('commons', 'vice')}
                    className="px-3.5 py-2 rounded-xl bg-sky-600 text-white text-xs font-bold whitespace-nowrap"
                  >
                    Assumir Vice-Presidência dos Comuns
                  </button>
                )}
              </div>
            </div>
          )}
            </>
          )}

          {commonsSub === 'plenario' && (
            <>
          {/* Plenário & Sessão ao Vivo (Voz + Texto) — Casa dos Comuns */}
          <LiveSessionPanel
            institutionId="commons"
            institutionName="Casa dos Comuns"
            me={me}
            world={world}
            citizens={citizens}
            bills={bills}
            isRoyalAdmin={isRoyalAdmin}
            isPresident={world.speakerCommonsUserId === me.userId}
            isVicePresident={world.viceSpeakerCommonsUserId === me.userId}
            userRoleTitle={
              world.speakerCommonsUserId === me.userId
                ? 'Presidente da Casa dos Comuns'
                : world.viceSpeakerCommonsUserId === me.userId
                ? 'Vice-Presidente da Casa dos Comuns'
                : isCommonsMP
                ? 'Membro do Parlamento (Deputado)'
                : 'Cidadão Observador'
            }
            queueButtonLabel="Pedir a Palavra"
            onSnapshot={onSnapshot}
            onNotify={onNotify}
          />
            </>
          )}

          {commonsSub === 'pauta' && (
            <>
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
            {/* Propose Bill Form */}
            <form onSubmit={handleProposeBill} className="lg:col-span-6 bg-[var(--card)] border border-[var(--line)] rounded-2xl p-5 space-y-3 h-fit">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <Landmark className="w-5 h-5 text-emerald-600" />
                  <h3 className="font-display text-lg font-bold">Propor Projeto de Lei</h3>
                </div>
                {isLegislativeOrExecutiveMember && (
                  <span className="px-2 py-0.5 rounded bg-emerald-500/20 text-emerald-300 text-[10px] font-bold">
                    Legislativo / Executivo
                  </span>
                )}
              </div>

              {isRoyalAdmin ? (
                <div className="p-3 rounded-xl bg-amber-500/15 border border-amber-400/40 text-amber-100 text-xs">
                  A Família Real não apresenta projetos de lei — apenas sanciona ou veta leis aprovadas pelos jogadores nas duas Casas.
                </div>
              ) : (
                <>
                  <div className="grid grid-cols-2 gap-2">
                    <select
                      value={billCategory}
                      onChange={(e) => setBillCategory(e.target.value as Bill['category'])}
                      className="px-3 py-2 rounded-xl border border-[var(--line)] bg-[var(--paper)] text-xs"
                    >
                      <option value="economy">Economia & Impostos</option>
                      <option value="education">Educação & Universidades</option>
                      <option value="trade">Comércio & Indústria</option>
                      <option value="constitution">Constituição</option>
                      <option value="justice">Justiça</option>
                      <option value="budget">Orçamento</option>
                      <option value="devolution">Autonomia Regional</option>
                    </select>
                    <select
                      value={billScope}
                      onChange={(e) => setBillScope(e.target.value as 'uk' | NationId)}
                      className="px-3 py-2 rounded-xl border border-[var(--line)] bg-[var(--paper)] text-xs"
                    >
                      <option value="uk">Todo o Reino Unido</option>
                      <option value="england">Inglaterra (União / Westminster)</option>
                    </select>
                  </div>

                  <LegalDocumentEditor
                    kind="bill"
                    title={billTitle}
                    onChangeTitle={setBillTitle}
                    summary={billSummary}
                    onChangeSummary={setBillSummary}
                    articles={billArticles}
                    onChangeArticles={setBillArticles}
                    scopeLabel={billScope === 'uk' ? 'Reino Unido' : getNation(billScope).name}
                    titlePlaceholder="Título do Projeto de Lei (ex: Reforma Universitária)"
                    summaryPlaceholder="Ementa e justificativa do projeto de lei..."
                    summaryLabel="Ementa / Justificativa"
                  />

                  <AttachmentPicker
                    compact
                    docUrl={billDocUrl}
                    pdfName={billPdfName}
                    pdfDataUrl={billPdfDataUrl}
                    onChangeDocUrl={setBillDocUrl}
                    onChangePdf={(n, d) => {
                      setBillPdfName(n);
                      setBillPdfDataUrl(d);
                    }}
                    onError={onNotify}
                  />
                  <button
                    type="submit"
                    disabled={busy}
                    className="w-full py-2.5 px-4 rounded-xl bg-emerald-700 hover:bg-emerald-800 text-white text-xs font-bold"
                  >
                    Protocolar na Casa dos Comuns
                  </button>
                </>
              )}
            </form>

            {/* Active Commons Debate Bills */}
            <div className="lg:col-span-6 bg-[var(--card)] border border-[var(--line)] rounded-2xl p-5 space-y-3">
              <h3 className="font-display text-lg font-bold">Em Debate nos Comuns ({commonsBills.length})</h3>
              {commonsBills.length === 0 ? (
                <p className="text-xs text-[var(--ink-soft)]">Nenhum projeto em debate na Casa dos Comuns agora.</p>
              ) : (
                <div className="space-y-3">
                  {commonsBills.map((bill) => {
                    const hasVoted = bill.votedBy?.includes(me.userId);
                    const canAdvance = !isRoyalAdmin && (isCommonsSpeaker || isPM || bill.authorId === me.userId);
                    return (
                      <div key={bill.id} className="p-4 rounded-xl bg-[var(--paper)] border border-[var(--line)] space-y-2.5">
                        <div className="text-xs text-[var(--ink-soft)]">
                          <strong className="text-emerald-300">{bill.number}</strong> · por {bill.authorName} ({getPartyCodeOrLabel(bill.authorParty)})
                        </div>
                        <h4 className="font-semibold text-sm">{bill.title}</h4>
                        <p className="text-xs text-[var(--ink-soft)]">{bill.summary}</p>
                        <AttachmentBadges docUrl={bill.docUrl} pdfName={bill.pdfName} pdfDataUrl={bill.pdfDataUrl} />
                        <LegalDocumentView
                          articles={bill.articles}
                          formattedText={bill.formattedText}
                          compact
                        />
                        <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
                          <span className="text-xs font-mono-num">
                            Sim {bill.yesVotes} · Não {bill.noVotes} · Abst. {bill.abstainVotes}
                          </span>
                          <div className="flex flex-wrap gap-1.5">
                            {!isRoyalAdmin && !hasVoted && (
                              <>
                                <button type="button" onClick={() => onVoteBill(bill, 'aye')} className="px-3 py-1.5 rounded-lg bg-emerald-600 text-white text-xs font-bold">
                                  Sim
                                </button>
                                <button type="button" onClick={() => onVoteBill(bill, 'no')} className="px-3 py-1.5 rounded-lg bg-rose-600 text-white text-xs font-bold">
                                  Não
                                </button>
                                <button type="button" onClick={() => onVoteBill(bill, 'abstain')} className="px-2.5 py-1.5 rounded-lg border border-[var(--line)] text-xs font-medium">
                                  Abster
                                </button>
                              </>
                            )}
                            {hasVoted && <span className="text-xs text-emerald-600 font-semibold">Voto registrado</span>}
                            {canAdvance && (
                              <button
                                type="button"
                                disabled={busy}
                                onClick={() => handleAdvanceBill(bill, 'lords_review')}
                                className="px-3 py-1.5 rounded-lg bg-[#012169] text-white text-xs font-bold"
                              >
                                Enviar aos Lordes →
                              </button>
                            )}
                          </div>
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          </div>
            </>
          )}

          {commonsSub === 'sessoes' && (
            <>
          {renderSessionPanel(
            'commons',
            'Casa dos Comuns',
            commonsBills,
            !isRoyalAdmin && (isCommonsSpeaker || isPM || ((world.commonsSeats || []).length > 0 && isCommonsMP && !world.speakerCommonsUserId)),
            isCommonsMP
          )}

          {/* CPIs Section */}
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
            <form onSubmit={handleCreateCPI} className="lg:col-span-5 bg-[var(--card)] border border-[var(--line)] rounded-2xl p-5 space-y-3 h-fit">
              <h3 className="font-display text-lg font-bold">Abrir Comissão Parlamentar de Inquérito</h3>
              {isRoyalAdmin ? (
                <p className="text-xs text-[var(--ink-soft)]">Comissões de inquérito são instauradas por parlamentares e cidadãos.</p>
              ) : (
                <>
                  <input
                    type="text"
                    required
                    value={cpiTitle}
                    onChange={(e) => setCpiTitle(e.target.value)}
                    placeholder="Nome da Comissão Parlamentar de Inquérito"
                    className="w-full px-3 py-2 rounded-xl border border-[var(--line)] bg-[var(--paper)] text-xs"
                  />
                  <input
                    type="text"
                    required
                    value={cpiTarget}
                    onChange={(e) => setCpiTarget(e.target.value)}
                    placeholder="Órgão ou autoridade investigada"
                    className="w-full px-3 py-2 rounded-xl border border-[var(--line)] bg-[var(--paper)] text-xs"
                  />
                  <textarea
                    rows={2}
                    value={cpiReason}
                    onChange={(e) => setCpiReason(e.target.value)}
                    placeholder="Fato determinado da investigação..."
                    className="w-full px-3 py-2 rounded-xl border border-[var(--line)] bg-[var(--paper)] text-xs"
                  />
                  <button
                    type="submit"
                    disabled={busy}
                    className="w-full py-2 px-4 rounded-xl bg-rose-600 text-white text-xs font-bold"
                  >
                    Protocolar Comissão
                  </button>
                </>
              )}
            </form>

            <div className="lg:col-span-7 bg-[var(--card)] border border-[var(--line)] rounded-2xl p-5 space-y-3">
              <h3 className="font-display text-lg font-bold">Comissões de Inquérito ({cpis.length})</h3>
              {cpis.length === 0 ? (
                <p className="text-xs text-[var(--ink-soft)]">Nenhuma comissão de inquérito instaurada ainda.</p>
              ) : (
                <div className="space-y-2.5">
                  {cpis.map((cpi) => {
                    const signed = cpi.supporters.includes(me.userId);
                    return (
                      <div key={cpi.id} className="p-3.5 rounded-xl bg-[var(--paper)] border border-[var(--line)] flex items-center justify-between gap-3">
                        <div>
                          <div className="text-[11px] text-[var(--ink-soft)]">
                            {cpi.status === 'active' ? 'COMISSÃO INSTAURADA' : 'Coletando assinaturas'} · Alvo: {cpi.target}
                          </div>
                          <div className="text-sm font-bold">{cpi.title}</div>
                          <div className="text-xs text-[var(--ink-soft)]">{cpi.reason}</div>
                        </div>
                        <div className="flex items-center gap-2 shrink-0">
                          <span className="text-xs font-mono-num font-bold">{cpi.supporters.length}/3 assinaturas</span>
                          {!isRoyalAdmin && !signed && (
                            <button
                              type="button"
                              disabled={busy}
                              onClick={() => handleSupportCPI(cpi.id)}
                              className="px-3 py-1.5 rounded-lg bg-[#012169] text-white text-xs font-bold"
                            >
                              Assinar
                            </button>
                          )}
                        </div>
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

      {/* 4. CÂMARA DOS LORDES (7 ASSENTOS) */}
      {sub === 'lords' && (
        <div className="space-y-5">
          <InstitutionBanner
            src={UK_ASSETS.westminster}
            alt="Casa dos Lordes em Westminster"
            subtitle="Casa Alta · Revisão & Sabatinas"
            title="Casa dos Lordes"
          />

          <div className="grid grid-cols-2 lg:grid-cols-4 gap-2.5">
            {[
              {
                id: 'plenario' as const,
                title: 'Plenário ao Vivo',
                meta: 'Debate e voz ao vivo',
                icon: ScrollText,
              },
              {
                id: 'bancadas' as const,
                title: 'Bancadas & Mesa',
                meta: `${(world.lordsSeats || []).length}/${LORDS_SEATS_CAPACITY} pares`,
                icon: Users,
              },
              {
                id: 'revisao' as const,
                title: 'Revisão & Arquivo',
                meta: `${lordsBills.length} em revisão`,
                icon: FileCheck2,
              },
              {
                id: 'sessoes' as const,
                title: 'Sessões & Atas',
                meta: `${sessions.filter((s) => s.house === 'lords').length} sessão(ões)`,
                icon: CalendarClock,
              },
            ].map((block) => {
              const Icon = block.icon;
              const active = lordsSub === block.id;
              return (
                <button
                  key={block.id}
                  type="button"
                  onClick={() => setLordsSub(block.id)}
                  className={`text-left p-3.5 rounded-2xl border transition-all flex items-start gap-3 ${
                    active
                      ? 'bg-[#122952] border-[#d4af37] shadow-md'
                      : 'bg-[#0a192f] border-[#1E3560] hover:border-[#d4af37]/50 hover:bg-[#102447]'
                  }`}
                >
                  <div
                    className={`w-9 h-9 rounded-xl flex items-center justify-center shrink-0 border ${
                      active
                        ? 'bg-[#d4af37]/15 border-[#d4af37]/70 text-[#d4af37]'
                        : 'bg-[#081325] border-[#1E3560] text-[#d4af37]/80'
                    }`}
                  >
                    <Icon className="w-4 h-4" />
                  </div>
                  <div className="min-w-0 flex-1">
                    <div className={`text-xs sm:text-sm font-bold leading-snug ${active ? 'text-[#d4af37]' : 'text-white'}`}>
                      {block.title}
                    </div>
                    <div className="text-[11px] text-slate-300/80 leading-snug mt-0.5 font-mono-num">
                      {block.meta}
                    </div>
                  </div>
                </button>
              );
            })}
          </div>

          {lordsSub === 'plenario' && (
            <>
          {!isRoyalAdmin && !isLordsPeer && (
            <div className="p-4 rounded-2xl bg-amber-500/15 border border-amber-400/40 text-xs text-amber-100">
              <strong>Requisito de Nobreza:</strong> Para concorrer ou ocupar assento na Casa dos Lordes é obrigatório possuir <strong>Título de Nobreza</strong> (Barão/Baronesa, Visconde, Conde, Marquês ou Duque) concedido pela Família Real. Enquanto integrar a Casa Alta, o(a) Par não disputa outros cargos eletivos no mesmo mandato.
            </div>
          )}

          <InstitutionInternalElectionBanner
            institutionKeys={['lords_leadership']}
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
          )}

          {lordsSub === 'bancadas' && (
            <>
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5 text-xs">
            <div className="p-3 rounded-xl bg-[#0D1D3A] border border-[#1E3560]">
              <div className="text-[10px] font-bold uppercase text-[#D4AF37]">Mandato · Lorde Presidente</div>
              <div className="font-semibold text-white leading-snug break-words mt-0.5">{world.lordSpeakerName || 'Cargo Vago'}</div>
              <div className="text-[10px] text-slate-400 font-mono-num mt-0.5">
                {world.lordSpeakerUserId
                  ? getOfficeMandateInfo(world, 'lordSpeaker', 'leadershipBoardDays').summaryLabel
                  : `Duração da Mesa: ${getOfficeMandateInfo(world, 'lordSpeaker', 'leadershipBoardDays').durationDays} dias`}
              </div>
            </div>
            <div className="p-3 rounded-xl bg-[#0D1D3A] border border-[#1E3560]">
              <div className="text-[10px] font-bold uppercase text-[#D4AF37]">Mandato · Vice-Lorde Presidente</div>
              <div className="font-semibold text-white leading-snug break-words mt-0.5">{world.viceLordSpeakerName || 'Cargo Vago'}</div>
              <div className="text-[10px] text-slate-400 font-mono-num mt-0.5">
                {world.viceLordSpeakerUserId
                  ? getOfficeMandateInfo(world, 'viceLordSpeaker', 'leadershipBoardDays').summaryLabel
                  : `Duração da Mesa: ${getOfficeMandateInfo(world, 'viceLordSpeaker', 'leadershipBoardDays').durationDays} dias`}
              </div>
            </div>
            <div className="p-3 rounded-xl bg-[#0D1D3A] border border-[#1E3560]">
              <div className="text-[10px] font-bold uppercase text-[#D4AF37]">Legislatura da União</div>
              <div className="font-semibold text-white mt-0.5">
                Duração: {getOfficeMandateInfo(world, 'lords_legislature', 'unionLegislativeDays').durationDays} dias
              </div>
              <div className="text-[10px] text-slate-400 mt-0.5">
                Definida pela Comissão Eleitoral
              </div>
            </div>
          </div>

          <HemicycleBar
            title="Bancadas da Casa dos Lordes"
            subtitle={`Presidência: ${world.lordSpeakerName || 'Vaga'} · Vice-Presidência: ${world.viceLordSpeakerName || 'Vaga'}`}
            capacity={LORDS_SEATS_CAPACITY}
            seats={world.lordsSeats || []}
            citizens={citizens}
            seatRoleLabel="Par dos Lordes"
            president={{
              userId: world.lordSpeakerUserId,
              nome: world.lordSpeakerName,
              titleLabel: 'Presidente da Casa dos Lordes',
              emptyLabel: 'Vago — Pares nobres podem assumir',
            }}
            vicePresident={{
              userId: world.viceLordSpeakerUserId,
              nome: world.viceLordSpeakerName,
              titleLabel: 'Vice-Presidente da Casa dos Lordes',
              emptyLabel: 'Cargo Vago',
            }}
            canClaimLeadership={isLordsPeer && !isRoyalAdmin}
            onClaimPresident={() => handleClaimSpeaker('lords', 'president')}
            onClaimVice={() => handleClaimSpeaker('lords', 'vice')}
            accentColor="#B91C1C"
          />

          {isLordsPeer && (!world.lordSpeakerUserId || !world.viceLordSpeakerUserId) && (
            <div className="p-4 rounded-2xl bg-rose-500/15 border border-rose-400/40 text-rose-100 flex flex-wrap items-center justify-between gap-3">
              <div className="text-xs">
                <strong>Você integra a Casa dos Lordes!</strong> Assuma a Presidência ou Vice-Presidência vaga para conduzir a Casa Alta.
              </div>
              <div className="flex flex-wrap gap-2">
                {!world.lordSpeakerUserId && !isLordSpeaker && (
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() => handleClaimSpeaker('lords', 'president')}
                    className="px-3.5 py-2 rounded-xl bg-rose-700 text-white text-xs font-bold whitespace-nowrap"
                  >
                    Assumir Presidência dos Lordes
                  </button>
                )}
                {!world.viceLordSpeakerUserId && !isLordViceSpeaker && (
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() => handleClaimSpeaker('lords', 'vice')}
                    className="px-3.5 py-2 rounded-xl bg-sky-600 text-white text-xs font-bold whitespace-nowrap"
                  >
                    Assumir Vice-Presidência dos Lordes
                  </button>
                )}
              </div>
            </div>
          )}
            </>
          )}

          {lordsSub === 'plenario' && (
            <>
          {/* Plenário & Sessão ao Vivo (Voz + Texto) — Casa dos Lordes */}
          <LiveSessionPanel
            institutionId="lords"
            institutionName="Casa dos Lordes"
            me={me}
            world={world}
            citizens={citizens}
            bills={bills}
            isRoyalAdmin={isRoyalAdmin}
            isPresident={world.lordSpeakerUserId === me.userId}
            isVicePresident={world.viceLordSpeakerUserId === me.userId}
            userRoleTitle={
              world.lordSpeakerUserId === me.userId
                ? 'Lorde Presidente'
                : world.viceLordSpeakerUserId === me.userId
                ? 'Vice-Lorde Presidente'
                : isLordsPeer
                ? 'Lorde'
                : 'Cidadão'
            }
            queueButtonLabel="Pedir a Palavra"
            onSnapshot={onSnapshot}
            onNotify={onNotify}
          />
            </>
          )}

          {lordsSub === 'revisao' && (
            <>
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
            {/* Lords Bill Revision */}
            <div className="lg:col-span-7 bg-[var(--card)] border border-[var(--line)] rounded-2xl p-5 space-y-3">
              <h3 className="font-display text-lg font-bold">Em Revisão nos Lordes ({lordsBills.length})</h3>
              {lordsBills.length === 0 ? (
                <p className="text-xs text-[var(--ink-soft)]">Nenhum projeto em revisão na Casa dos Lordes.</p>
              ) : (
                <div className="space-y-3">
                  {lordsBills.map((bill) => {
                    const hasVoted = bill.votedBy?.includes(me.userId);
                    const canSendToCrown = !isRoyalAdmin && (isLordSpeaker || isPM || bill.authorId === me.userId);
                    return (
                      <div key={bill.id} className="p-4 rounded-xl bg-[var(--paper)] border border-[var(--line)] space-y-2.5">
                        <div className="text-xs font-bold text-rose-300">
                          {bill.number} · {bill.authorName} ({getPartyCodeOrLabel(bill.authorParty)})
                        </div>
                        <div className="font-semibold text-sm">{bill.title}</div>
                        <p className="text-xs text-[var(--ink-soft)]">{bill.summary}</p>
                        <AttachmentBadges docUrl={bill.docUrl} pdfName={bill.pdfName} pdfDataUrl={bill.pdfDataUrl} />
                        <LegalDocumentView
                          articles={bill.articles}
                          formattedText={bill.formattedText}
                          compact
                        />
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <span className="text-xs font-mono-num">
                            Sim {bill.yesVotes} · Não {bill.noVotes} · Abst. {bill.abstainVotes}
                          </span>
                          <div className="flex flex-wrap gap-1.5">
                            {!isRoyalAdmin && !hasVoted && (
                              <>
                                <button type="button" onClick={() => onVoteBill(bill, 'aye')} className="px-3 py-1.5 rounded-lg bg-emerald-600 text-white text-xs font-bold">
                                  Sim
                                </button>
                                <button type="button" onClick={() => onVoteBill(bill, 'no')} className="px-3 py-1.5 rounded-lg bg-rose-600 text-white text-xs font-bold">
                                  Não
                                </button>
                              </>
                            )}
                            {canSendToCrown && (
                              <button
                                type="button"
                                disabled={busy}
                                onClick={() => handleAdvanceBill(bill, 'awaiting_royal_assent')}
                                className="px-3 py-1.5 rounded-lg bg-amber-500 text-slate-950 text-xs font-bold"
                              >
                                Enviar para Sanção Real →
                              </button>
                            )}
                          </div>
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>

            {/* Archived / Vetoed Bills & link to Coroa Real */}
            <div className="lg:col-span-5 bg-[var(--card)] border border-[var(--line)] rounded-2xl p-5 space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h3 className="font-display text-lg font-bold">Arquivo & Vetados ({archivedBills.length})</h3>
                <button
                  type="button"
                  onClick={() => {
                    setSub('crown');
                    setCrownSub('arquivo');
                  }}
                  className="px-3 py-1 rounded-lg bg-amber-500/20 border border-amber-400/40 text-amber-200 text-[11px] font-bold"
                >
                  Leis Sancionadas ({sanctionedLaws.length}) →
                </button>
              </div>
              {archivedBills.length === 0 ? (
                <p className="text-xs text-[var(--ink-soft)]">
                  Nenhum projeto vetado ou arquivado até o momento. Leis sancionadas ficam disponíveis na aba Coroa Real.
                </p>
              ) : (
                <div className="space-y-2.5 max-h-[340px] overflow-y-auto">
                  {archivedBills.map((b) => (
                    <div key={b.id} className="p-3 rounded-xl bg-[var(--paper)] border border-[var(--line)] text-xs space-y-1">
                      <div className="flex items-center justify-between">
                        <span className="font-bold">{b.number}</span>
                        <span className="px-2 py-0.5 rounded text-[10px] font-bold bg-rose-600 text-white">
                          {b.status === 'vetoed_by_crown' ? 'Vetada pela Coroa' : 'Arquivada'}
                        </span>
                      </div>
                      <div className="font-semibold">{b.title}</div>
                      <AttachmentBadges docUrl={b.docUrl} pdfName={b.pdfName} pdfDataUrl={b.pdfDataUrl} />
                      <LegalDocumentView
                        articles={b.articles}
                        formattedText={b.formattedText}
                        electronicSignature={b.electronicSignature}
                        royalSeal={b.royalSeal}
                        compact
                      />
                      {b.royalNote && <div className="text-[var(--ink-soft)]">{b.royalNote}</div>}
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
            </>
          )}

          {lordsSub === 'sessoes' && (
            <>
          {renderSessionPanel(
            'lords',
            'Casa dos Lordes',
            lordsBills,
            !isRoyalAdmin && (isLordSpeaker || isPM || (isLordsPeer && !world.lordSpeakerUserId)),
            isLordsPeer
          )}
            </>
          )}
        </div>
      )}

      {/* 5. REGIÕES & PARLAMENTOS */}
      {sub === 'devolved' && isEnglandResident && (
        <div className="p-6 rounded-3xl bg-[var(--card)] border border-amber-400/35 space-y-4 text-center max-w-2xl mx-auto">
          <div className="text-[11px] font-bold uppercase tracking-wider text-amber-300">
            Residência Atual: Inglaterra
          </div>
          <h3 className="font-display text-xl font-bold text-white">
            Acesso Regional Restrito à Sua Região de Moradia
          </h3>
          <p className="text-xs text-[var(--ink-soft)] leading-relaxed">
            Você reside atualmente na <strong>Inglaterra</strong>
            {me.residencePropertyName ? ` (${me.residencePropertyName})` : ''}. A Inglaterra responde diretamente ao Governo da União em Westminster e não possui Parlamento ou Executivo Regional próprio. Para acessar o Parlamento e Governo da Escócia, País de Gales ou Irlanda do Norte, compre ou alugue um imóvel na região desejada e clique em <strong>Morar aqui</strong>.
          </p>
          <div className="flex flex-wrap items-center justify-center gap-2 pt-1">
            {onNavigate && (
              <button
                type="button"
                onClick={() => onNavigate('more', 'properties')}
                className="px-4 py-2 rounded-xl bg-amber-400 hover:bg-amber-300 text-slate-950 text-xs font-bold whitespace-nowrap"
              >
                Ir para Casas & Imóveis
              </button>
            )}
            <button
              type="button"
              onClick={() => setSub('commons')}
              className="px-4 py-2 rounded-xl bg-[#012169] hover:bg-[#0B2358] text-white text-xs font-bold whitespace-nowrap"
            >
              Ver Governo da União (Westminster)
            </button>
          </div>
        </div>
      )}

      {sub === 'devolved' && !isEnglandResident && (
        <div className="space-y-5">
          <div className="p-5 rounded-3xl bg-gradient-to-r from-[#07142E] via-[#0B2358] to-[#1E3A8A] border border-amber-300/25 text-white flex flex-wrap items-center justify-between gap-4">
            <div className="space-y-1">
              <div className="text-[11px] font-bold uppercase tracking-wider text-amber-300">
                {lockedDevolvedRegion
                  ? `Região da Sua Residência · ${getNation(lockedDevolvedRegion).name}`
                  : 'Parlamentos & Governos Regionais do Reino Unido'}
              </div>
              <h3 className="font-display text-xl font-bold">
                {lockedDevolvedRegion
                  ? getNation(lockedDevolvedRegion).legislatureName
                  : 'Escócia, País de Gales & Irlanda do Norte'}
              </h3>
              <p className="text-xs text-blue-100/85">
                {lockedDevolvedRegion
                  ? `Você tem acesso exclusivo ao Parlamento e Executivo de ${getNation(lockedDevolvedRegion).name} por residir nesta região${me.residencePropertyName ? ` (${me.residencePropertyName})` : ''}.`
                  : 'Selecione uma nação abaixo para exibir exclusivamente seu Parlamento Regional e seu Executivo Regional. A Inglaterra responde diretamente ao Governo da União em Westminster.'}
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              {onNavigate && (
                <button
                  type="button"
                  onClick={() => onNavigate('more', 'properties')}
                  className="px-3.5 py-2.5 rounded-xl bg-white/10 hover:bg-white/20 border border-white/20 text-white text-xs font-bold inline-flex items-center gap-1.5 shrink-0 whitespace-nowrap"
                >
                  <span>Minhas Casas →</span>
                </button>
              )}
              {onNavigate && (
                <button
                  type="button"
                  onClick={() => onNavigate('elections', 'map')}
                  className="px-4 py-2.5 rounded-xl bg-amber-400 hover:bg-amber-300 text-slate-950 text-xs font-bold inline-flex items-center gap-1.5 shrink-0 whitespace-nowrap"
                >
                  <Compass className="w-4 h-4" />
                  <span>Mapa de Apuração Eleitoral →</span>
                </button>
              )}
            </div>
          </div>

          {/* Sub-abas: Legislativo Regional & Executivo Regional + Seletor Exclusivo de Região */}
          <div className="flex flex-wrap items-center justify-between gap-3 p-2 rounded-2xl bg-[#0D1D3A] border border-[#1E3560]">
            <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar">
              <button
                type="button"
                onClick={() => setDevolvedBranchTab('legislative')}
                className={`px-4 py-2 rounded-xl text-xs font-bold flex items-center gap-1.5 transition-all whitespace-nowrap shrink-0 border ${
                  devolvedBranchTab === 'legislative'
                    ? 'bg-[#122952] text-[#D4AF37] border-[#D4AF37]/50 shadow-xs'
                    : 'border-transparent text-slate-400 hover:text-white hover:bg-[#102447]'
                }`}
              >
                <Landmark className={`w-4 h-4 ${devolvedBranchTab === 'legislative' ? 'text-[#D4AF37]' : 'text-slate-400'}`} />
                <span>Legislativo Regional</span>
              </button>
              <button
                type="button"
                onClick={() => setDevolvedBranchTab('executive')}
                className={`px-4 py-2 rounded-xl text-xs font-bold flex items-center gap-1.5 transition-all whitespace-nowrap shrink-0 border ${
                  devolvedBranchTab === 'executive'
                    ? 'bg-[#122952] text-[#D4AF37] border-[#D4AF37]/50 shadow-xs'
                    : 'border-transparent text-slate-400 hover:text-white hover:bg-[#102447]'
                }`}
              >
                <Building2 className={`w-4 h-4 ${devolvedBranchTab === 'executive' ? 'text-[#D4AF37]' : 'text-slate-400'}`} />
                <span>Executivo Regional</span>
              </button>
            </div>

            {lockedDevolvedRegion ? (
              <div className="px-3 py-1.5 rounded-xl bg-[#D4AF37] text-[#071124] text-xs font-bold whitespace-nowrap shrink-0">
                Região Ativa: {getNation(lockedDevolvedRegion).name}
              </div>
            ) : (
              <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar">
                {REGIONAL_PARLIAMENT_IDS.map((nId) => {
                  const nObj = getNation(nId);
                  const isActive = (devolvedHousePick === 'england' ? 'scotland' : devolvedHousePick) === nId;
                  return (
                    <button
                      key={nId}
                      type="button"
                      onClick={() => setDevolvedHousePick(nId)}
                      className={`px-3 py-1.5 rounded-xl text-xs font-bold transition-all whitespace-nowrap shrink-0 border ${
                        isActive
                          ? 'bg-[#D4AF37] text-[#071124] border-[#D4AF37] shadow-xs'
                          : 'bg-[#081327] border-[#1E3560] text-slate-300 hover:text-white'
                      }`}
                    >
                      {nObj.name}
                    </button>
                  );
                })}
              </div>
            )}
          </div>

          {(() => {
            const rawRegion = lockedDevolvedRegion || devolvedHousePick;
            const activeRegionId: DevolvedNationId =
              rawRegion === 'england' ? 'scotland' : rawRegion;

            if (devolvedBranchTab === 'legislative') {
              return (
                <DevolvedLegislaturePanel
                  key={`leg_${activeRegionId}`}
                  nationId={activeRegionId}
                  world={world}
                  me={me}
                  citizens={citizens}
                  bills={bills}
                  internalElections={internalElections}
                  isRoyalAdmin={isRoyalAdmin}
                  sessionToken={sessionToken}
                  onVoteBill={onVoteBill}
                  onSnapshot={onSnapshot}
                  onNotify={onNotify}
                  renderSessionPanel={renderSessionPanel}
                />
              );
            }

            return (
              <DevolvedExecutivePanel
                key={`exec_${activeRegionId}`}
                nationId={activeRegionId}
                world={world}
                me={me}
                citizens={citizens}
                bills={bills}
                companies={companies}
                gazette={gazette}
                internalElections={internalElections}
                isRoyalAdmin={isRoyalAdmin}
                sessionToken={sessionToken}
                onSnapshot={onSnapshot}
                onNotify={onNotify}
              />
            );
          })()}
        </div>
      )}

      {/* 6. JUSTIÇA & ÓRGÃOS (5 SUB-ABAS COM CAPA PRÓPRIA E FUNÇÕES REAIS) */}
      {sub === 'judiciary' && (
        <JudiciaryOrgansPanel
          initialOrganTab={initialOrganTab}
          world={world}
          me={me}
          citizens={citizens}
          bills={bills}
          elections={elections}
          internalElections={internalElections}
          gazette={gazette}
          courtCases={courtCases}
          barExams={barExams}
          isRoyalAdmin={isRoyalAdmin}
          sessionToken={sessionToken}
          seasonMode={seasonMode}
          courtGift={courtGift}
          todayClaimKeys={todayClaimKeys}
          onClaimGift={onClaimGift}
          onSnapshot={onSnapshot}
          onNotify={onNotify}
        />
      )}
    </div>
  );
}
