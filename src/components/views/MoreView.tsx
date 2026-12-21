import React, { useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  ArrowLeft,
  Award,
  BadgeCheck,
  Banknote,
  BarChart3,
  BookOpen,
  Briefcase,
  Building2,
  Camera,
  CheckCircle2,
  Edit3,
  FileCheck2,
  FileText,
  GraduationCap,
  Heart,
  Home,
  Landmark,
  LineChart,
  Lock,
  LogOut,
  MapPin,
  Search,
  ShieldAlert,
  ShieldCheck,
  Sparkles,
  Ticket,
  Trash2,
  TrendingUp,
  User,
  Users,
  XCircle,
} from 'lucide-react';
import {
  COMPANY_SECTORS,
  INSTITUTION_CAPACITIES,
  UK_ASSETS,
  UK_AVATARS,
  UK_NATIONS,
  UK_PARTIES,
  UK_PROPERTIES_CATALOG,
  formatGBP,
  getNation,
  getNotaryFees,
  getParty,
  getPartyCodeOrLabel,
  getSeasonalGifts,
  getSectorLabel,
  getUkSeasonMode,
  isUnaffiliatedParty,
  type NationId,
  type SeasonalPreviewMode,
} from '../../data/ukData';
import type {
  ApprovalRating,
  BankAccount,
  BankLoanRequest,
  BankTransaction,
  Bill,
  ChristmasClaim,
  Citizen,
  Company,
  CompanyLegalType,
  CompanyPartner,
  CompanySector,
  GameSnapshot,
  GazetteEntry,
  LotteryTicket,
  NotaryDocument,
  NotaryFeesConfig,
  OpinionPoll,
  PropertyRentalListing,
  WorldState,
} from '../../types/game';
import {
  affiliateParty,
  appointNotaryStaff,
  authorizeCompany,
  bankLoanAction,
  centralBankAuditCommercialBank,
  centralBankToggleBankLicense,
  configureBankParameters,
  requestBankLoan,
  reviewBankLoanRequest,
  buyListedProperty,
  buyProperty,
  candidatePartyBoard,
  chargePropertyRent,
  closePartyBoardElection,
  companySaleAction,
  createCompany,
  createFictionalPerson,
  requestIncorporationCertificate,
  authorizeIncorporationCertificate,
  createNotaryDoc,
  createOpinionPoll,
  deleteFictionalPerson,
  deleteMyAccount,
  depositCompanyCash,
  distributeCompanyDividends,
  divorceCivilMarriage,
  executeCompanyAction,
  launchCompanyIPO,
  leaveRentedProperty,
  manageCompanyEmployee,
  managePropertyRental,
  managePropertySale,
  moveIntoProperty,
  moveSavingsGilts,
  openBankAccount,
  openPartyBoardElection,
  placeLotteryBet,
  proposeMarriage,
  registerBirthCertificate,
  registerFamilySurname,
  registerFiliation,
  rentListedProperty,
  requestSibling,
  resignOffice,
  respondMarriage,
  respondSibling,
  sendBankTransfer,
  setPrimaryBankAccount,
  submitApprovalRating,
  submitTenderProposal,
  togglePartyAlliance,
  tradeStock,
  updateBrokerageFees,
  updateCompanySharesOffer,
  updateMyProfile,
  updateNotaryFees,
  voteOpinionPoll,
  votePartyBoard,
} from '../../services/worldService';
import {
  BIRTH_MONTH_OPTIONS,
  buildIntelligentBirthCertificateCopy,
  formatParentRoleLabel,
  getNotaryAuthority,
} from '../../utils/birthCertificate';
import { formatRelativeTime, getCitizenOffices, getResignableOffices } from '../../utils/citizenOffices';
import {
  GENDER_OPTIONS,
  type GenderType,
  getGenderLabel,
  getGenderedCitizenNoun,
  getGenderedMaritalStatus,
  normalizeGender,
  resolveFamilyRoleLabel,
} from '../../utils/gender';
import { resizeImageToDataUrl } from '../../utils/imageUpload';
import { AttachmentBadges, AttachmentPicker } from '../AttachmentControls';
import { ProfileDocumentsSection, type ProfileCredentialsTab } from '../ProfileDocumentsSection';
import { OfficialCertificateModal, UkIdentityCard } from '../UkIdentityCard';
import { CitizenAvatar, CrownSvg, GiftBoxSvg, RoyalCoatOfArmsSvg, VectorAvatarIcon } from '../UkSymbols';
import { RoyalAdminView } from './RoyalAdminView';
import { UniversitiesPanel } from './UniversitiesPanel';

interface MoreViewProps {
  initialSub?: string;
  world: WorldState;
  me: Citizen;
  citizens: Citizen[];
  companies: Company[];
  transactions: BankTransaction[];
  notaryDocs: NotaryDocument[];
  approvals: ApprovalRating[];
  polls: OpinionPoll[];
  lotteryTickets: LotteryTicket[];
  claims: ChristmasClaim[];
  bills: Bill[];
  gazette?: GazetteEntry[];
  isRoyalAdmin: boolean;
  isRealRoyalOwner: boolean;
  citizenPreviewMode: boolean;
  snapshot: GameSnapshot | null;
  firebaseReady: boolean;
  sessionToken: string | null;
  recoveryCode: string | null;
  seasonalPreviewMode?: SeasonalPreviewMode;
  onSeasonalPreviewChange?: (mode: SeasonalPreviewMode) => void;
  onSnapshot: (snap: GameSnapshot) => void;
  onFirebaseConnected: () => void;
  onFirebaseDisconnected: () => void;
  onLogout: () => void;
  onTogglePreviewMode: () => void;
  onOpenTutorial: () => void;
  onClaimGift: (giftKey: string, label: string, rewardGBP: number) => Promise<void>;
  onNotify: (msg: string) => void;
}

type MoreSub =
  | 'hub'
  | 'bank'
  | 'stock_exchange'
  | 'lottery'
  | 'companies'
  | 'properties'
  | 'parties'
  | 'notary'
  | 'education'
  | 'polls'
  | 'rankings'
  | 'profile'
  | 'royal_admin';

type StockTab = 'painel' | 'acoes' | 'carteira' | 'corretoras';

function StockLineChart({ points, height = 84 }: { points: number[]; height?: number }) {
  const safe = points.length >= 2 ? points : [points[0] || 100, points[0] || 100];
  const min = Math.min(...safe);
  const max = Math.max(...safe);
  const span = max - min || 1;
  const width = 320;
  const coords = safe.map((v, i) => {
    const x = (i / (safe.length - 1)) * width;
    const y = height - 8 - ((v - min) / span) * (height - 16);
    return `${x.toFixed(1)},${y.toFixed(1)}`;
  });
  const rising = safe[safe.length - 1] >= safe[0];
  const stroke = rising ? '#34D399' : '#FB7185';
  return (
    <svg viewBox={`0 0 ${width} ${height}`} className="w-full overflow-visible">
      <polyline
        fill="none"
        stroke={stroke}
        strokeWidth="2.5"
        strokeLinecap="round"
        strokeLinejoin="round"
        points={coords.join(' ')}
      />
    </svg>
  );
}

export function MoreView({
  initialSub,
  world,
  me,
  citizens,
  companies,
  transactions,
  notaryDocs,
  approvals,
  polls,
  lotteryTickets,
  claims,
  bills,
  gazette = [],
  isRoyalAdmin,
  isRealRoyalOwner,
  citizenPreviewMode,
  snapshot,
  firebaseReady,
  sessionToken,
  recoveryCode,
  seasonalPreviewMode,
  onSeasonalPreviewChange,
  onSnapshot,
  onFirebaseConnected,
  onFirebaseDisconnected,
  onLogout,
  onTogglePreviewMode,
  onOpenTutorial,
  onClaimGift,
  onNotify,
}: MoreViewProps) {
  const validSubs = new Set<MoreSub>([
    'hub',
    'bank',
    'stock_exchange',
    'lottery',
    'companies',
    'properties',
    'parties',
    'notary',
    'education',
    'polls',
    'rankings',
    'profile',
    'royal_admin',
  ]);
  const resolvedInitialSub: MoreSub =
    initialSub === 'oxford'
      ? 'education'
      : initialSub === 'profile_edit'
      ? 'profile'
      : initialSub === 'royal_admin' && !isRoyalAdmin
      ? 'hub'
      : validSubs.has(initialSub as MoreSub)
      ? (initialSub as MoreSub)
      : 'hub';
  const [sub, setSub] = useState<MoreSub>(resolvedInitialSub);
  useEffect(() => {
    if (sub === 'royal_admin' && !isRoyalAdmin) {
      setSub('hub');
    }
  }, [sub, isRoyalAdmin]);
  const [searchQuery, setSearchQuery] = useState('');

  // Stock Exchange state
  const [stockTab, setStockTab] = useState<StockTab>('painel');
  const [expandedTickerId, setExpandedTickerId] = useState<string | null>(null);
  const [tradeQty, setTradeQty] = useState('5');
  const [brokerFeeDrafts, setBrokerFeeDrafts] = useState<
    Record<string, { comm: string; open: string }>
  >({});

  // Bank state
  const [transferTo, setTransferTo] = useState('');
  const [transferAmount, setTransferAmount] = useState('100');
  const [transferDesc, setTransferDesc] = useState('');
  const [giltsAmount, setGiltsAmount] = useState('250');
  const [loanAmount, setLoanAmount] = useState('500');

  // Commercial Bank & Bank of England state
  const [loanBankId, setLoanBankId] = useState('');
  const [loanReqAmount, setLoanReqAmount] = useState('1000');
  const [loanReqReason, setLoanReqReason] = useState('');
  const [bankParamsDrafts, setBankParamsDrafts] = useState<
    Record<string, { loanRate: string; savingsRate: string; transferFee: string; openFee: string }>
  >({});
  const [loanRejectReasons, setLoanRejectReasons] = useState<Record<string, string>>({});
  const [cbAuditNotes, setCbAuditNotes] = useState<Record<string, string>>({});
  const [cbAuditVerdicts, setCbAuditVerdicts] = useState<
    Record<string, 'regular' | 'reservations' | 'warning'>
  >({});

  // Properties, Rentals & Sales state
  const [rentPriceDrafts, setRentPriceDrafts] = useState<Record<string, string>>({});
  const [rentIntervalDrafts, setRentIntervalDrafts] = useState<Record<string, string>>({});
  const [salePriceDrafts, setSalePriceDrafts] = useState<Record<string, string>>({});

  // Lottery state
  const [lotNums, setLotNums] = useState<number[]>([3, 7, 14]);

  // Companies & Universities state
  const [compName, setCompName] = useState('');
  const [compLegalType, setCompLegalType] = useState<CompanyLegalType>('ltda');
  const [founderPct, setFounderPct] = useState('100');
  const [partnerRows, setPartnerRows] = useState<CompanyPartner[]>([]);
  const [partnerSearch, setPartnerSearch] = useState('');
  const [partnerPickUid, setPartnerPickUid] = useState('');
  const [partnerPickPct, setPartnerPickPct] = useState('25');
  const [compSector, setCompSector] = useState<CompanySector>('bank');
  const [certSector, setCertSector] = useState<CompanySector>('real_estate');
  const [selectedCertId, setSelectedCertId] = useState('');
  const [expandedCompId, setExpandedCompId] = useState<string | null>(null);
  const incorporationCerts = snapshot?.incorporationCertificates || [];
  const myCerts = incorporationCerts.filter((c) => c.userId === me.userId);
  const myApprovedCerts = myCerts.filter((c) => c.status === 'approved');
  const pendingCerts = incorporationCerts.filter((c) => c.status === 'pending');
  const isTradeMinister = world.cabinet?.trade?.userId === me.userId;
  const canAuthorizeCerts = isTradeMinister || me.isRoyalty;
  const [cashDrafts, setCashDrafts] = useState<Record<string, string>>({});
  const [divDrafts, setDivDrafts] = useState<Record<string, string>>({});
  const [saleDrafts, setSaleDrafts] = useState<Record<string, string>>({});
  const [sharesOfferDrafts, setSharesOfferDrafts] = useState<Record<string, string>>({});
  const [ipoDrafts, setIpoDrafts] = useState<
    Record<string, { ticker: string; total: string; price: string; sale: string }>
  >({});
  const [hireDrafts, setHireDrafts] = useState<
    Record<string, { uid: string; role: string; salary: string }>
  >({});
  const [tenderBidDrafts, setTenderBidDrafts] = useState<
    Record<string, { compId: string; bid: string; note: string }>
  >({});
  const [serviceActionDrafts, setServiceActionDrafts] = useState<
    Record<string, { title: string; amount: string }>
  >({});

  // Parties state
  const [boardDurationDrafts, setBoardDurationDrafts] = useState<Record<string, string>>({});
  const [boardEndAtDrafts, setBoardEndAtDrafts] = useState<Record<string, string>>({});
  const [allianceTargetDrafts, setAllianceTargetDrafts] = useState<Record<string, string>>({});

  // Notary & Civil Registry state
  const [notarySubTab, setNotarySubTab] = useState<'civil' | 'gestao'>('civil');
  const [notaryCivilSection, setNotaryCivilSection] = useState<'fam' | 'atos'>('fam');
  const [notType, setNotType] = useState<NotaryDocument['type']>('procuracao');
  const [notTitle, setNotTitle] = useState('');
  const [notParties, setNotParties] = useState(me.politicalName);
  const [notHolderUid, setNotHolderUid] = useState(me.userId);
  const [notTargetUid, setNotTargetUid] = useState('');
  const [notBody, setNotBody] = useState('');
  const [notDocUrl, setNotDocUrl] = useState('');
  const [notPdfName, setNotPdfName] = useState('');
  const [notPdfDataUrl, setNotPdfDataUrl] = useState('');
  const [surnameInput, setSurnameInput] = useState(me.familySurname || '');
  const [marriageTargetUid, setMarriageTargetUid] = useState('');
  const [filiationTargetUid, setFiliationTargetUid] = useState('');
  const [filiationType, setFiliationType] = useState<'biologico' | 'adotivo' | 'afetivo'>('afetivo');
  const [filiationRole, setFiliationRole] = useState<'filho' | 'pai_mae'>('pai_mae');
  const [filiationInheritSurname, setFiliationInheritSurname] = useState(true);
  const [siblingTargetUid, setSiblingTargetUid] = useState('');
  const [birthChildUid, setBirthChildUid] = useState('');
  const [birthDay, setBirthDay] = useState('1');
  const [birthMonth, setBirthMonth] = useState<string>('Janeiro');
  const [birthParent1Uid, setBirthParent1Uid] = useState('');
  const [birthParent1Type, setBirthParent1Type] = useState<'biologico' | 'adotivo'>('biologico');
  const [birthParent2Uid, setBirthParent2Uid] = useState('');
  const [birthParent2Type, setBirthParent2Type] = useState<'biologico' | 'adotivo'>('biologico');
  const [birthInheritedSurname, setBirthInheritedSurname] = useState('');
  const [birthParent1NewSurname, setBirthParent1NewSurname] = useState('');
  const [birthParent2NewSurname, setBirthParent2NewSurname] = useState('');
  const [notaryAppointUid, setNotaryAppointUid] = useState('');
  const [notaryAppointRole, setNotaryAppointRole] = useState<'appoint_head' | 'appoint_staff'>('appoint_head');
  const notaryFees = getNotaryFees(world.notaryFees);
  const notaryAuth = getNotaryAuthority(world, me);
  const isPMInMore = world.pmUserId === me.userId && !me.isRoyalty;
  const [feeDraft, setFeeDraft] = useState<Record<keyof NotaryFeesConfig, string>>(() => ({
    surnameGBP: String(notaryFees.surnameGBP),
    birthCertGBP: String(notaryFees.birthCertGBP),
    marriageGBP: String(notaryFees.marriageGBP),
    divorceGBP: String(notaryFees.divorceGBP),
    siblingGBP: String(notaryFees.siblingGBP),
    procuracaoGBP: String(notaryFees.procuracaoGBP),
    certidaoGBP: String(notaryFees.certidaoGBP),
    contratoGBP: String(notaryFees.contratoGBP),
  }));
  useEffect(() => {
    const cur = getNotaryFees(world.notaryFees);
    setFeeDraft({
      surnameGBP: String(cur.surnameGBP),
      birthCertGBP: String(cur.birthCertGBP),
      marriageGBP: String(cur.marriageGBP),
      divorceGBP: String(cur.divorceGBP),
      siblingGBP: String(cur.siblingGBP),
      procuracaoGBP: String(cur.procuracaoGBP),
      certidaoGBP: String(cur.certidaoGBP),
      contratoGBP: String(cur.contratoGBP),
    });
  }, [world.notaryFees]);
  const [certPreview, setCertPreview] = useState<{
    title: string;
    subtitle?: string;
    protocol: string;
    crownNumber?: string;
    issuedAt: number;
    body: string;
    parties?: string;
    metadata?: { label: string; value: string; fullWidth?: boolean }[];
    signatureStatus?: NotaryDocument['signatureStatus'];
    royalSignedBy?: string;
    royalSignedAt?: number;
    royalSealCode?: string;
    citizenIdentity?: Citizen;
  } | null>(null);

  // Approval & Polls
  const [myApprovalStance, setMyApprovalStance] = useState<'aprovo' | 'reprovo' | 'abstenho'>('aprovo');
  const [myComment, setMyComment] = useState('');
  const [pollTitle, setPollTitle] = useState('');
  const [pollInstituteId, setPollInstituteId] = useState('');
  const [pollQuestionsDraft, setPollQuestionsDraft] = useState<
    Array<{ id: string; prompt: string; options: string[] }>
  >([
    {
      id: 'q_1',
      prompt: '',
      options: ['Aprovo', 'Reprovo', 'Indeciso'],
    },
  ]);
  const [pollAnswerDrafts, setPollAnswerDrafts] = useState<Record<string, Record<string, number>>>({});

  // Profile state
  const [profileSubTab, setProfileSubTab] = useState<'docs' | 'diplomas' | 'edit'>(
    initialSub === 'profile_edit' ? 'edit' : 'docs'
  );
  const [profName, setProfName] = useState(me.politicalName);
  const [profGender, setProfGender] = useState<GenderType>(me.gender || 'masculino');
  const [profHandle, setProfHandle] = useState(me.handle || '');
  const [profNation, setProfNation] = useState<NationId>(me.nation);
  const [profConst, setProfConst] = useState(me.constituency || 'Westminster & Londres');
  const [profSlogan, setProfSlogan] = useState(me.slogan || '');
  const [profBio, setProfBio] = useState(me.bio || '');
  const [profAvatar, setProfAvatar] = useState(me.avatar || '🇬🇧');
  const [profAvatarUrl, setProfAvatarUrl] = useState(me.avatarUrl || '');
  const [confirmResign, setConfirmResign] = useState(false);
  const [deleteStep, setDeleteStep] = useState<0 | 1 | 2>(0);
  const [deleteText, setDeleteText] = useState('');

  useEffect(() => {
    setProfName(me.politicalName);
    setProfGender(me.gender || 'masculino');
    setProfHandle(me.handle || '');
    setProfNation(me.nation);
    setProfConst(me.constituency || 'Westminster & Londres');
    setProfSlogan(me.slogan || '');
    setProfBio(me.bio || '');
    setProfAvatar(me.avatar || '🇬🇧');
    setProfAvatarUrl(me.avatarUrl || '');
  }, [me.userId, me.updatedAt, me.nation]);

  const liveMe: Citizen = useMemo(
    () => ({
      ...me,
      politicalName: profName.trim() || me.politicalName,
      gender: profGender,
      handle: profHandle || me.handle,
      nation: profNation,
      constituency: profConst,
      slogan: profSlogan,
      bio: profBio,
      avatar: profAvatar,
      avatarUrl: profAvatarUrl,
    }),
    [me, profName, profGender, profHandle, profNation, profConst, profSlogan, profBio, profAvatar, profAvatarUrl]
  );

  const [busy, setBusy] = useState(false);

  const seasonMode = getUkSeasonMode(world.christmasMode);
  const seasonalGifts = getSeasonalGifts(seasonMode);
  const bankGift = seasonalGifts[6];
  const compGift = seasonalGifts[7];
  const todayClaimKeys = new Set(claims.filter((c) => c.day === world.day).map((c) => c.giftKey));

  const isPM = world.pmUserId === me.userId && !isRoyalAdmin;
  const foundationFee = world.companyFoundationFeeGBP || 500;
  const myOffices = getCitizenOffices(me, world);
  const resignableOffices = getResignableOffices(me, world, companies);

  const authorizedCompanies = useMemo(
    () => companies.filter((c) => c.authorized),
    [companies]
  );
  const pendingCompanies = useMemo(
    () => companies.filter((c) => !c.authorized && !c.rejected),
    [companies]
  );
  const listedCompanies = useMemo(
    () => authorizedCompanies.filter((c) => c.ipoActive || c.ticker),
    [authorizedCompanies]
  );
  const brokerages = useMemo(
    () =>
      authorizedCompanies.filter(
        (c) => c.sector === 'bank' || c.sector === 'brokerage' || c.sector === 'finance'
      ),
    [authorizedCompanies]
  );
  const myBankAccounts: BankAccount[] = useMemo(() => {
    const arr = Array.isArray(me.bankAccounts)
      ? me.bankAccounts.filter((a) => a && a.bankId && a.accountNumber)
      : [];
    if (arr.length > 0) {
      const hasP = arr.some((a) => a.isPrimary);
      return arr.map((a, idx) => ({ ...a, isPrimary: hasP ? Boolean(a.isPrimary) : idx === 0 }));
    }
    if (me.bankId && me.bankAccountNumber) {
      return [
        {
          id: me.bankId,
          bankId: me.bankId,
          bankName: me.bankName || 'Banco Parceiro',
          accountNumber: me.bankAccountNumber,
          isPrimary: true,
          openedAt: me.createdAt || Date.now(),
        },
      ];
    }
    return [];
  }, [me.bankAccounts, me.bankId, me.bankName, me.bankAccountNumber, me.createdAt]);
  const primaryBankAccount = myBankAccounts.find((a) => a.isPrimary) || myBankAccounts[0] || null;
  const myBrokerage = brokerages.find((b) => b.id === (primaryBankAccount?.bankId || me.bankId || me.brokerageId)) || null;

  const isCentralBankGov =
    world.centralBankGovernorId === me.userId ||
    world.centralBankViceGovernorId === me.userId ||
    isRoyalAdmin;

  const myManagedBanks = useMemo(() => {
    return brokerages.filter(
      (b) => b.ownerId === me.userId || b.presidentId === me.userId || isRoyalAdmin
    );
  }, [brokerages, me.userId, isRoyalAdmin]);

  const myLoanRequests = useMemo(() => {
    const list: BankLoanRequest[] = [];
    for (const b of brokerages) {
      for (const r of b.loanRequests || []) {
        if (r.borrowerId === me.userId) list.push(r);
      }
    }
    return list.sort((a, b) => b.requestedAt - a.requestedAt);
  }, [brokerages, me.userId]);

  const propertyRentals: PropertyRentalListing[] = useMemo(
    () => (Array.isArray(snapshot?.propertyRentals) ? snapshot.propertyRentals : []),
    [snapshot?.propertyRentals]
  );
  const myOwnedAuthorizedCompanies = useMemo(
    () => authorizedCompanies.filter((c) => c.ownerId === me.userId),
    [authorizedCompanies, me.userId]
  );
  const myEmployedCompanies = useMemo(
    () =>
      authorizedCompanies.filter(
        (c) => c.ownerId !== me.userId && (c.employees || []).some((e) => e.userId === me.userId)
      ),
    [authorizedCompanies, me.userId]
  );
  const openTenders = (world.tenders || []).filter((t) => t.status === 'open');
  const marketFacts = world.marketFacts || [];

  const lseIndexHistory = useMemo(() => {
    if (listedCompanies.length === 0) return [1000, 1005, 1002, 1010];
    const maxLen = Math.max(
      4,
      ...listedCompanies.map((c) => (c.priceHistory || []).length)
    );
    const series: number[] = [];
    for (let i = 0; i < maxLen; i++) {
      let sum = 0;
      for (const c of listedCompanies) {
        const hist = c.priceHistory || [];
        const pt = hist[Math.min(i, Math.max(0, hist.length - 1))];
        sum += pt ? pt.price * 8 : c.sharePriceGBP * 8;
      }
      series.push(Math.round(1000 + sum / listedCompanies.length));
    }
    return series;
  }, [listedCompanies]);

  const lseIndexNow = lseIndexHistory[lseIndexHistory.length - 1] || 1000;

  const myPortfolio = useMemo(() => {
    return listedCompanies
      .filter((c) => (c.shareholders?.[me.userId] || 0) > 0)
      .map((c) => {
        const shares = c.shareholders?.[me.userId] || 0;
        const avgCost = c.costBasis?.[me.userId] || c.sharePriceGBP;
        const marketVal = shares * c.sharePriceGBP;
        const costVal = shares * avgCost;
        const pnl = marketVal - costVal;
        return { company: c, shares, avgCost, marketVal, pnl };
      });
  }, [listedCompanies, me.userId]);

  const hubGroups = [
    {
      title: 'Você',
      items: [
        {
          id: 'profile' as const,
          title: 'Meu Perfil Político',
          desc: `${me.politicalName} · @${me.handle || me.userId.slice(0, 8)}`,
          icon: User,
          tone: 'from-blue-500 to-indigo-600 shadow-blue-900/40',
        },
        {
          id: 'tutorial' as const,
          title: 'Como Jogar (Tutorial)',
          desc: 'Guia das Instituições, Rede Britânia e Bolsa de Londres',
          icon: BookOpen,
          tone: 'from-amber-500 to-orange-600 shadow-amber-900/40',
        },
      ],
    },
    {
      title: 'Dinheiro',
      items: [
        {
          id: 'bank' as const,
          title: 'Banco Central & Bancos (£)',
          desc: `Saldo ${formatGBP(me.balanceGBP)} · Títulos Públicos · Empréstimos`,
          icon: Landmark,
          tone: 'from-emerald-500 to-green-700 shadow-emerald-900/40',
        },
        {
          id: 'stock_exchange' as const,
          title: 'Bolsa de Valores de Londres',
          desc: `Índice ${lseIndexNow} pts · ${listedCompanies.length} ações · ${brokerages.length} banco(s)`,
          icon: LineChart,
          tone: 'from-violet-500 to-purple-600 shadow-purple-900/40',
        },
        {
          id: 'lottery' as const,
          title: 'Loteria Real do Reino Unido',
          desc: `Prêmio acumulado: ${formatGBP(world.lotteryJackpotGBP || 5000)}`,
          icon: Ticket,
          tone: 'from-amber-400 to-yellow-600 shadow-amber-900/40',
        },
      ],
    },
    {
      title: 'Negócios',
      items: [
        {
          id: 'companies' as const,
          title: 'Empresas, Estatais & Licitações',
          desc: `${authorizedCompanies.length} ativas · ${openTenders.length} licitação(ões) aberta(s)`,
          icon: Building2,
          tone: 'from-sky-500 to-cyan-600 shadow-sky-900/40',
        },
        {
          id: 'properties' as const,
          title: 'Imóveis & Aluguéis',
          desc: `${me.ownedProperties?.length || 0} imóvel(is) · moradia e aluguel`,
          icon: Home,
          tone: 'from-rose-500 to-pink-600 shadow-rose-900/40',
        },
      ],
    },
    {
      title: 'Serviços',
      items: [
        {
          id: 'education' as const,
          title: 'Universidades do Reino Unido',
          desc: 'Oxford, Cambridge, Edimburgo, LSE, Privadas & Diplomas',
          icon: GraduationCap,
          tone: 'from-indigo-500 to-violet-700 shadow-indigo-900/40',
        },
        {
          id: 'notary' as const,
          title: 'Cartório Público Civil & Família',
          desc: `Certidão de Nascimento, Sobrenome, Casamento & ${notaryDocs.length} ato(s)`,
          icon: FileText,
          tone: 'from-teal-500 to-emerald-600 shadow-teal-900/40',
        },
      ],
    },
    {
      title: 'Dados e Comunidade',
      items: [
        {
          id: 'parties' as const,
          title: 'Partidos, Mesas & Alianças',
          desc: `Filiação atual: ${getParty(me.party).shortName}`,
          icon: Users,
          tone: 'from-red-500 to-rose-700 shadow-red-900/40',
        },
        {
          id: 'polls' as const,
          title: 'Aprovação & Pesquisas',
          desc: `${polls.length} enquete(s) · Avalie o Governo`,
          icon: BarChart3,
          tone: 'from-cyan-500 to-blue-600 shadow-cyan-900/40',
        },
        {
          id: 'rankings' as const,
          title: 'Rankings Forbes & Popularidade',
          desc: 'Maiores fortunas e lideranças',
          icon: Award,
          tone: 'from-yellow-500 to-amber-600 shadow-amber-900/40',
        },
      ],
    },
    ...(isRoyalAdmin
      ? [
          {
            title: 'Gestão',
            items: [
              {
                id: 'royal_admin' as const,
                title: 'Painel da Coroa (Admin)',
                desc: 'Aceitar contas, Títulos, Selo Verificado, Mandatos & Sanção',
                icon: Sparkles,
                tone: 'from-[#D4AF37] to-amber-600 shadow-amber-900/50',
              },
            ],
          },
        ]
      : []),
  ];

  // Handlers
  async function handleTransfer(e: React.FormEvent) {
    e.preventDefault();
    const amt = Number(transferAmount);
    if (!transferTo || !Number.isFinite(amt) || amt <= 0) return;
    setBusy(true);
    try {
      const next = await sendBankTransfer(transferTo, amt, transferDesc, sessionToken);
      onSnapshot(next);
      setTransferAmount('100');
      setTransferDesc('');
      onNotify(`Transferência de ${formatGBP(amt)} enviada!`);
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Erro na transferência.');
    } finally {
      setBusy(false);
    }
  }

  async function handleGilts(delta: number) {
    setBusy(true);
    try {
      const next = await moveSavingsGilts(delta, sessionToken);
      onSnapshot(next);
      onNotify(delta > 0 ? 'Aplicação em Títulos Públicos realizada!' : 'Resgate realizado!');
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Operação falhou.');
    } finally {
      setBusy(false);
    }
  }

  async function handleLoan(action: 'borrow' | 'repay') {
    const amt = Number(loanAmount);
    if (!Number.isFinite(amt) || amt <= 0) return;
    setBusy(true);
    try {
      const next = await bankLoanAction(action, amt, sessionToken);
      onSnapshot(next);
      onNotify(action === 'borrow' ? `Empréstimo de ${formatGBP(amt)} liberado!` : 'Parcela quitada!');
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Erro na operação de crédito.');
    } finally {
      setBusy(false);
    }
  }

  async function handleConfigureBankParams(bankId: string) {
    const draft = bankParamsDrafts[bankId];
    if (!draft) return;
    setBusy(true);
    try {
      const next = await configureBankParameters(
        bankId,
        {
          loanInterestRatePct: draft.loanRate ? Number(draft.loanRate) : undefined,
          savingsInterestRatePct: draft.savingsRate ? Number(draft.savingsRate) : undefined,
          transferFeeGBP: draft.transferFee ? Number(draft.transferFee) : undefined,
          openingFeeGBP: draft.openFee ? Number(draft.openFee) : undefined,
        },
        sessionToken
      );
      onSnapshot(next);
      onNotify('Parâmetros e taxas do banco atualizados com sucesso!');
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Erro ao configurar parâmetros do banco.');
    } finally {
      setBusy(false);
    }
  }

  async function handleRequestBankLoan(e: React.FormEvent) {
    e.preventDefault();
    const amt = Number(loanReqAmount);
    if (!loanBankId) {
      onNotify('Selecione o banco comercial desejado.');
      return;
    }
    if (!Number.isFinite(amt) || amt <= 0) {
      onNotify('Informe um valor de empréstimo válido.');
      return;
    }
    if (!loanReqReason.trim()) {
      onNotify('Informe o motivo do pedido de empréstimo.');
      return;
    }
    setBusy(true);
    try {
      const next = await requestBankLoan(loanBankId, amt, loanReqReason.trim(), sessionToken);
      onSnapshot(next);
      setLoanReqReason('');
      onNotify('Solicitação de empréstimo enviada com sucesso para a mesa de crédito do banco!');
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Erro ao solicitar empréstimo.');
    } finally {
      setBusy(false);
    }
  }

  async function handleReviewBankLoan(
    bankId: string,
    requestId: string,
    decision: 'approved' | 'rejected'
  ) {
    const rejectReason = loanRejectReasons[requestId] || '';
    setBusy(true);
    try {
      const next = await reviewBankLoanRequest(bankId, requestId, decision, rejectReason, sessionToken);
      onSnapshot(next);
      onNotify(decision === 'approved' ? 'Empréstimo APROVADO com sucesso!' : 'Solicitação RECUSADA.');
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Erro ao revisar empréstimo.');
    } finally {
      setBusy(false);
    }
  }

  async function handleToggleBankLicense(bankId: string, status: 'licensed' | 'suspended') {
    setBusy(true);
    try {
      const next = await centralBankToggleBankLicense(bankId, status, undefined, sessionToken);
      onSnapshot(next);
      onNotify(
        status === 'licensed'
          ? 'Licença bancária regular concedida pelo Banco da Inglaterra!'
          : 'Operações bancárias suspensas por ordem do Banco da Inglaterra!'
      );
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Erro ao alterar licença bancária.');
    } finally {
      setBusy(false);
    }
  }

  async function handleAuditCommercialBank(bankId: string) {
    const notes = cbAuditNotes[bankId] || '';
    const verdict = cbAuditVerdicts[bankId] || 'regular';
    if (!notes.trim()) {
      onNotify('Redija as observações da fiscalização do Banco da Inglaterra antes de publicar.');
      return;
    }
    setBusy(true);
    try {
      const next = await centralBankAuditCommercialBank(bankId, verdict, notes.trim(), sessionToken);
      onSnapshot(next);
      setCbAuditNotes((p) => ({ ...p, [bankId]: '' }));
      onNotify('Parecer de auditoria prudencial do Banco da Inglaterra emitido!');
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Erro ao emitir auditoria.');
    } finally {
      setBusy(false);
    }
  }

  async function handleAffiliateParty(partyCode: string) {
    setBusy(true);
    try {
      const next = await affiliateParty(partyCode, sessionToken);
      onSnapshot(next);
      onNotify(
        partyCode === 'IND'
          ? 'Você saiu do partido e voltou à condição Sem Partido.'
          : `Filiação confirmada no ${getParty(partyCode).shortName}!`
      );
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Erro ao atualizar filiação partidária.');
    } finally {
      setBusy(false);
    }
  }

  async function handleOpenBoardElection(partyCode: string) {
    const mins = Math.max(2, Number(boardDurationDrafts[partyCode] || 15));
    const endIso = boardEndAtDrafts[partyCode];
    const customEndsAt = endIso ? new Date(endIso).getTime() : undefined;
    if (customEndsAt && (!Number.isFinite(customEndsAt) || customEndsAt <= Date.now() + 60_000)) {
      onNotify('Escolha uma data e horário futuros para encerramento da eleição.');
      return;
    }
    setBusy(true);
    try {
      const next = await openPartyBoardElection(partyCode, mins, sessionToken, customEndsAt);
      onSnapshot(next);
      onNotify('Eleição da Mesa Diretora aberta para os filiados!');
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Erro ao abrir eleição da Mesa Diretora.');
    } finally {
      setBusy(false);
    }
  }

  async function handleCandidateBoard(
    partyCode: string,
    role: 'president' | 'vicePresident' | 'secretaryGeneral'
  ) {
    setBusy(true);
    try {
      const next = await candidatePartyBoard(partyCode, role, sessionToken);
      onSnapshot(next);
      onNotify('Candidatura registrada na Mesa Diretora!');
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Erro ao lançar candidatura.');
    } finally {
      setBusy(false);
    }
  }

  async function handleVoteBoard(
    partyCode: string,
    role: 'president' | 'vicePresident' | 'secretaryGeneral',
    candidateId: string
  ) {
    setBusy(true);
    try {
      const next = await votePartyBoard(partyCode, role, candidateId, sessionToken);
      onSnapshot(next);
      onNotify('Voto na Mesa Diretora computado!');
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Erro ao votar na Mesa Diretora.');
    } finally {
      setBusy(false);
    }
  }

  async function handleCloseBoardElection(partyCode: string) {
    setBusy(true);
    try {
      const next = await closePartyBoardElection(partyCode, sessionToken);
      onSnapshot(next);
      onNotify('Eleição da Mesa Diretora encerrada e diretoria proclamada!');
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Erro ao encerrar eleição.');
    } finally {
      setBusy(false);
    }
  }

  async function handleToggleAlliance(partyCode: string, targetPartyCode: string) {
    if (!targetPartyCode) return;
    setBusy(true);
    try {
      const next = await togglePartyAlliance(partyCode, targetPartyCode, sessionToken);
      onSnapshot(next);
      onNotify('Aliança política atualizada!');
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Erro ao gerenciar aliança partidária.');
    } finally {
      setBusy(false);
    }
  }

  async function handleExecuteCompanyAction(compId: string, presetTitle?: string, presetAmount?: number) {
    const draft = serviceActionDrafts[compId] || { title: '', amount: '120' };
    const title = (presetTitle || draft.title).trim();
    const amt = presetAmount ?? (Number(draft.amount) || 0);
    if (!title) {
      onNotify('Informe o nome do serviço ou operação da empresa.');
      return;
    }
    setBusy(true);
    try {
      const next = await executeCompanyAction(compId, title, amt, sessionToken);
      onSnapshot(next);
      if (!presetTitle) {
        setServiceActionDrafts((p) => ({ ...p, [compId]: { title: '', amount: draft.amount } }));
      }
      onNotify(`Operação "${title}" registrada com sucesso!`);
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Erro ao executar operação empresarial.');
    } finally {
      setBusy(false);
    }
  }

  async function handleSaveSurname(e: React.FormEvent) {
    e.preventDefault();
    if (!surnameInput.trim()) return;
    setBusy(true);
    try {
      const next = await registerFamilySurname(surnameInput.trim(), sessionToken);
      onSnapshot(next);
      onNotify(`Sobrenome "${surnameInput.trim()}" averbado no Cartório Civil!`);
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Erro ao registrar sobrenome.');
    } finally {
      setBusy(false);
    }
  }

  async function handleProposeMarriage(e: React.FormEvent) {
    e.preventDefault();
    if (!marriageTargetUid) return;
    setBusy(true);
    try {
      const next = await proposeMarriage(marriageTargetUid, sessionToken);
      onSnapshot(next);
      setMarriageTargetUid('');
      onNotify('Pedido de casamento civil enviado!');
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Erro ao enviar pedido de casamento.');
    } finally {
      setBusy(false);
    }
  }

  async function handleRespondMarriage(proposalId: string, accept: boolean, adoptSpouseSurname = false) {
    setBusy(true);
    try {
      const next = await respondMarriage(proposalId, accept, adoptSpouseSurname, sessionToken);
      onSnapshot(next);
      onNotify(accept ? 'Casamento civil registrado no Cartório!' : 'Pedido de casamento recusado.');
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Erro ao responder casamento.');
    } finally {
      setBusy(false);
    }
  }

  async function handleDivorce() {
    setBusy(true);
    try {
      const next = await divorceCivilMarriage(sessionToken);
      onSnapshot(next);
      onNotify('Divórcio civil averbado no Cartório.');
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Erro ao registrar divórcio.');
    } finally {
      setBusy(false);
    }
  }

  async function handleRegisterFiliation(e: React.FormEvent) {
    e.preventDefault();
    if (!filiationTargetUid) return;
    setBusy(true);
    try {
      const next = await registerFiliation(
        filiationTargetUid,
        filiationType,
        filiationRole,
        filiationInheritSurname,
        sessionToken
      );
      onSnapshot(next);
      setFiliationTargetUid('');
      onNotify('Vínculo de filiação registrado no Cartório Civil!');
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Erro ao registrar filiação.');
    } finally {
      setBusy(false);
    }
  }

  async function handleRequestSibling(e: React.FormEvent) {
    e.preventDefault();
    if (!siblingTargetUid) return;
    setBusy(true);
    try {
      const next = await requestSibling(siblingTargetUid, sessionToken);
      onSnapshot(next);
      setSiblingTargetUid('');
      onNotify('Pedido de reconhecimento de irmandade enviado!');
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Erro ao enviar pedido de irmandade.');
    } finally {
      setBusy(false);
    }
  }

  async function handleRespondSibling(reqId: string, accept: boolean) {
    setBusy(true);
    try {
      const next = await respondSibling(reqId, accept, sessionToken);
      onSnapshot(next);
      onNotify(accept ? 'Irmandade registrada e Certidão emitida no Cartório!' : 'Solicitação de irmandade recusada.');
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Erro ao responder pedido de irmandade.');
    } finally {
      setBusy(false);
    }
  }

  async function handleRegisterBirthCertificate(e: React.FormEvent) {
    e.preventDefault();
    if (!birthChildUid || !birthParent1Uid) return;
    setBusy(true);
    try {
      const next = await registerBirthCertificate(
        {
          childUserId: birthChildUid,
          parent1UserId: birthParent1Uid,
          parent1Type: birthParent1Type,
          parent2UserId: birthParent2Uid || undefined,
          parent2Type: birthParent2Uid ? birthParent2Type : undefined,
          birthDay: Number(birthDay) || 1,
          birthMonth,
          inheritedSurname: birthInheritedSurname.trim() || undefined,
          parent1NewSurname: birthParent1NewSurname.trim() || undefined,
          parent2NewSurname: birthParent2NewSurname.trim() || undefined,
        },
        sessionToken
      );
      onSnapshot(next);
      setBirthChildUid('');
      setBirthDay('1');
      setBirthMonth('Janeiro');
      setBirthParent1Uid('');
      setBirthParent2Uid('');
      setBirthInheritedSurname('');
      setBirthParent1NewSurname('');
      setBirthParent2NewSurname('');
      onNotify('Certidão de Nascimento emitida e vinculada ao perfil dos envolvidos!');
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Erro ao registrar Certidão de Nascimento.');
    } finally {
      setBusy(false);
    }
  }

  async function handleSaveNotaryFees(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    try {
      const parsed: Partial<NotaryFeesConfig> = {
        surnameGBP: Math.max(0, Number(feeDraft.surnameGBP) || 0),
        birthCertGBP: Math.max(0, Number(feeDraft.birthCertGBP) || 0),
        marriageGBP: Math.max(0, Number(feeDraft.marriageGBP) || 0),
        divorceGBP: Math.max(0, Number(feeDraft.divorceGBP) || 0),
        siblingGBP: Math.max(0, Number(feeDraft.siblingGBP) || 0),
        procuracaoGBP: Math.max(0, Number(feeDraft.procuracaoGBP) || 0),
        certidaoGBP: Math.max(0, Number(feeDraft.certidaoGBP) || 0),
        contratoGBP: Math.max(0, Number(feeDraft.contratoGBP) || 0),
      };
      const next = await updateNotaryFees(parsed, sessionToken);
      onSnapshot(next);
      onNotify('Tabela de taxas do Cartório Público atualizada!');
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Erro ao salvar taxas.');
    } finally {
      setBusy(false);
    }
  }

  async function handleAppointNotaryInView(e: React.FormEvent) {
    e.preventDefault();
    if (!notaryAppointUid) return;
    setBusy(true);
    try {
      const next = await appointNotaryStaff(
        { userId: notaryAppointUid, action: notaryAppointRole },
        sessionToken
      );
      onSnapshot(next);
      setNotaryAppointUid('');
      onNotify('Nomeação no Cartório Público concluída!');
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Erro ao nomear servidor do Cartório.');
    } finally {
      setBusy(false);
    }
  }

  async function handleNotaryStaffActionInView(userId: string, action: 'appoint_head' | 'dismiss') {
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

  async function handleLotteryBet(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    try {
      const next = await placeLotteryBet(lotNums, sessionToken);
      onSnapshot(next);
      onNotify('Bilhete da Loteria Real registrado!');
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Erro na aposta.');
    } finally {
      setBusy(false);
    }
  }

  async function handleRequestCert(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    try {
      const next = await requestIncorporationCertificate(certSector, sessionToken);
      onSnapshot(next);
      onNotify('Solicitação de Certificado de Incorporação enviada à Companies House (£150)!');
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Erro ao solicitar certificado.');
    } finally {
      setBusy(false);
    }
  }

  async function handleAuthorizeCert(certId: string, decision: 'approve' | 'reject') {
    setBusy(true);
    try {
      const next = await authorizeIncorporationCertificate(certId, decision, sessionToken);
      onSnapshot(next);
      onNotify(decision === 'approve' ? 'Certificado de Incorporação aprovado!' : 'Certificado recusado e taxa estornada.');
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Erro ao autorizar certificado.');
    } finally {
      setBusy(false);
    }
  }

  async function handleCreateCompany(e: React.FormEvent) {
    e.preventDefault();
    if (!compName.trim() || !selectedCertId) {
      onNotify('Informe o nome da empresa e selecione um Certificado Oficial de Registro Empresarial aprovado.');
      return;
    }
    const cleanFounderPct = Math.max(0, Math.min(100, Math.round((Number(founderPct) || 0) * 100) / 100));
    const allPartners: CompanyPartner[] = [
      ...(cleanFounderPct > 0
        ? [{ userId: me.userId, name: me.politicalName, percentage: cleanFounderPct }]
        : []),
      ...partnerRows,
    ];
    const sumPct = Math.round(allPartners.reduce((s, p) => s + Number(p.percentage || 0), 0) * 100) / 100;
    if (Math.abs(sumPct - 100) > 0.05) {
      onNotify(`A soma do Quadro Societário deve ser exatamente 100% (atual: ${sumPct}%).`);
      return;
    }
    setBusy(true);
    try {
      const next = await createCompany(compName, selectedCertId, sessionToken, {
        legalType: compLegalType,
        partners: allPartners,
      });
      onSnapshot(next);
      setCompName('');
      setSelectedCertId('');
      setCompLegalType('ltda');
      setFounderPct('100');
      setPartnerRows([]);
      setPartnerSearch('');
      setPartnerPickUid('');
      onNotify('Empresa registrada com sucesso na Junta Comercial do Reino Unido!');
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Erro ao fundar empresa.');
    } finally {
      setBusy(false);
    }
  }

  async function handleAuthorizeComp(compId: string, decision: 'approve' | 'reject') {
    setBusy(true);
    try {
      const next = await authorizeCompany(compId, decision, sessionToken);
      onSnapshot(next);
      onNotify(decision === 'approve' ? 'Alvará concedido!' : 'Registro recusado e taxa estornada.');
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Erro ao autorizar.');
    } finally {
      setBusy(false);
    }
  }

  async function handleDepositCash(compId: string) {
    const amt = Number(cashDrafts[compId] || 0);
    if (amt <= 0) return;
    setBusy(true);
    try {
      const next = await depositCompanyCash(compId, amt, sessionToken);
      onSnapshot(next);
      setCashDrafts((p) => ({ ...p, [compId]: '' }));
      onNotify(`Aporte de ${formatGBP(amt)} no caixa realizado!`);
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Erro no aporte.');
    } finally {
      setBusy(false);
    }
  }

  async function handleLaunchIPO(compId: string) {
    const d = ipoDrafts[compId] || { ticker: '', total: '100', price: '10', sale: '40' };
    setBusy(true);
    try {
      const next = await launchCompanyIPO(
        compId,
        {
          ticker: d.ticker,
          totalShares: Number(d.total),
          initialPriceGBP: Number(d.price),
          sharesForSale: Number(d.sale),
        },
        sessionToken
      );
      onSnapshot(next);
      onNotify('Abertura de capital registrada na Bolsa de Valores de Londres!');
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Erro ao abrir capital.');
    } finally {
      setBusy(false);
    }
  }

  async function handleUpdateSharesOffer(compId: string) {
    const shares = Number(sharesOfferDrafts[compId]);
    if (!Number.isFinite(shares) || shares < 0) return;
    setBusy(true);
    try {
      const next = await updateCompanySharesOffer(compId, shares, sessionToken);
      onSnapshot(next);
      onNotify('Oferta de ações na Bolsa atualizada!');
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Erro ao atualizar ações.');
    } finally {
      setBusy(false);
    }
  }

  async function handleDividends(compId: string) {
    const amt = Number(divDrafts[compId] || 0);
    if (amt <= 0) return;
    setBusy(true);
    try {
      const next = await distributeCompanyDividends(compId, amt, sessionToken);
      onSnapshot(next);
      setDivDrafts((p) => ({ ...p, [compId]: '' }));
      onNotify('Dividendos distribuídos proporcionalmente nas contas bancárias dos sócios e acionistas!');
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Erro ao pagar dividendos.');
    } finally {
      setBusy(false);
    }
  }

  async function handleHireEmployee(compId: string) {
    const d = hireDrafts[compId];
    if (!d?.uid || !Number(d.salary)) return;
    setBusy(true);
    try {
      const next = await manageCompanyEmployee(
        compId,
        { action: 'hire', userId: d.uid, role: d.role || 'Analista', salaryGBP: Number(d.salary) },
        sessionToken
      );
      onSnapshot(next);
      onNotify('Funcionário contratado!');
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Erro na contratação.');
    } finally {
      setBusy(false);
    }
  }

  async function handlePayroll(compId: string) {
    setBusy(true);
    try {
      const next = await manageCompanyEmployee(compId, { action: 'payroll' }, sessionToken);
      onSnapshot(next);
      onNotify('Folha salarial paga com sucesso!');
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Erro ao pagar folha.');
    } finally {
      setBusy(false);
    }
  }

  async function handleFireEmployee(compId: string, uid: string) {
    setBusy(true);
    try {
      const next = await manageCompanyEmployee(
        compId,
        { action: 'fire', userId: uid },
        sessionToken
      );
      onSnapshot(next);
      onNotify('Colaborador desligado.');
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Erro ao desligar.');
    } finally {
      setBusy(false);
    }
  }

  async function handleCompanySale(
    compId: string,
    action: 'list' | 'unlist' | 'buy',
    priceGBP?: number
  ) {
    setBusy(true);
    try {
      const next = await companySaleAction(compId, { action, priceGBP }, sessionToken);
      onSnapshot(next);
      onNotify(
        action === 'buy'
          ? 'Empresa adquirida! Você agora é o novo proprietário.'
          : action === 'list'
          ? 'Empresa colocada à venda!'
          : 'Anúncio de venda removido.'
      );
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Erro na operação de venda.');
    } finally {
      setBusy(false);
    }
  }

  async function handleSubmitTenderBid(tenderId: string) {
    const d = tenderBidDrafts[tenderId];
    if (!d?.compId || !Number(d.bid)) return;
    setBusy(true);
    try {
      const next = await submitTenderProposal(
        tenderId,
        { companyId: d.compId, bidGBP: Number(d.bid), note: d.note || '' },
        sessionToken
      );
      onSnapshot(next);
      onNotify('Proposta enviada para a licitação pública!');
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Erro ao enviar proposta.');
    } finally {
      setBusy(false);
    }
  }

  async function handleOpenBrokerage(compId: string) {
    setBusy(true);
    try {
      const next = await openBankAccount(compId, sessionToken);
      onSnapshot(next);
      onNotify('Conta bancária aberta com sucesso!');
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Erro ao abrir conta bancária.');
    } finally {
      setBusy(false);
    }
  }

  async function handleSetPrimaryBankAccount(accountId: string) {
    setBusy(true);
    try {
      const next = await setPrimaryBankAccount(accountId, sessionToken);
      onSnapshot(next);
      onNotify('Conta Bancária Principal atualizada! Aluguéis e recebimentos irão direto para ela.');
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Erro ao definir conta principal.');
    } finally {
      setBusy(false);
    }
  }

  async function handleSaveBrokerFees(compId: string) {
    const d = brokerFeeDrafts[compId];
    if (!d) return;
    setBusy(true);
    try {
      const next = await updateBrokerageFees(
        compId,
        { commissionPct: Number(d.comm), openingFeeGBP: Number(d.open) },
        sessionToken
      );
      onSnapshot(next);
      onNotify('Taxas bancárias atualizadas!');
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Erro ao atualizar taxas.');
    } finally {
      setBusy(false);
    }
  }

  async function handleStockTrade(compId: string, side: 'buy' | 'sell') {
    const qty = Math.max(1, Math.floor(Number(tradeQty) || 1));
    setBusy(true);
    try {
      const next = await tradeStock(compId, side, qty, sessionToken);
      onSnapshot(next);
      onNotify(
        side === 'buy'
          ? `${qty} ação(ões) compradas na Bolsa de Londres!`
          : `${qty} ação(ões) vendidas na Bolsa de Londres!`
      );
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Ordem recusada na Bolsa.');
    } finally {
      setBusy(false);
    }
  }

  async function handleBuyProperty(propId: string) {
    setBusy(true);
    try {
      const next = await buyProperty(propId, sessionToken);
      onSnapshot(next);
      onNotify('Escritura de imóvel registrada! Clique em "Morar aqui" se desejar torná-lo sua residência oficial.');
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Erro na aquisição.');
    } finally {
      setBusy(false);
    }
  }

  async function handleMoveIntoProperty(propertyId: string, listingId?: string) {
    setBusy(true);
    try {
      const next = await moveIntoProperty(propertyId, listingId, sessionToken);
      onSnapshot(next);
      const natName = next.currentUser ? getNation(next.currentUser.nation).name : '';
      onNotify(`Residência oficial atualizada! Sua região ativa agora é ${natName}.`);
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Erro ao definir residência.');
    } finally {
      setBusy(false);
    }
  }

  async function handleManagePropertyRental(
    propertyId: string,
    forRent: boolean,
    priceGBP: number,
    intervalDays: number
  ) {
    setBusy(true);
    try {
      const next = await managePropertyRental(
        propertyId,
        { forRent, rentPriceGBP: priceGBP, rentIntervalDays: intervalDays },
        sessionToken
      );
      onSnapshot(next);
      onNotify(
        forRent
          ? `Imóvel anunciado para aluguel por ${formatGBP(priceGBP)} (ciclo de ${intervalDays} dias)!`
          : 'Imóvel removido do mercado de aluguel.'
      );
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Erro ao configurar aluguel.');
    } finally {
      setBusy(false);
    }
  }

  async function handleRentListedProperty(listingId: string) {
    setBusy(true);
    try {
      const next = await rentListedProperty(listingId, sessionToken);
      onSnapshot(next);
      onNotify('Casa alugada com sucesso! O aluguel inicial foi pago à conta principal do proprietário e você já é morador desta residência.');
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Erro ao alugar casa.');
    } finally {
      setBusy(false);
    }
  }

  async function handleChargePropertyRent(listingId: string) {
    setBusy(true);
    try {
      const next = await chargePropertyRent(listingId, sessionToken);
      onSnapshot(next);
      onNotify('Aluguel do ciclo cobrado e creditado na sua conta bancária principal!');
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Erro ao cobrar aluguel.');
    } finally {
      setBusy(false);
    }
  }

  async function handleManagePropertySale(propertyId: string, forSale: boolean, salePriceGBP: number) {
    setBusy(true);
    try {
      const next = await managePropertySale(propertyId, { forSale, salePriceGBP }, sessionToken);
      onSnapshot(next);
      onNotify(
        forSale
          ? `Casa colocada à venda por ${formatGBP(salePriceGBP)}!`
          : 'Casa retirada do anúncio de venda.'
      );
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Erro ao configurar venda.');
    } finally {
      setBusy(false);
    }
  }

  async function handleBuyListedProperty(listingId: string) {
    setBusy(true);
    try {
      const next = await buyListedProperty(listingId, sessionToken);
      onSnapshot(next);
      onNotify('Imóvel comprado com sucesso! A posse definitiva foi transferida para sua conta.');
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Erro ao comprar imóvel.');
    } finally {
      setBusy(false);
    }
  }

  async function handleLeaveRentedProperty(listingId: string) {
    setBusy(true);
    try {
      const next = await leaveRentedProperty(listingId, sessionToken);
      onSnapshot(next);
      onNotify('Contrato de aluguel encerrado.');
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Erro ao encerrar aluguel.');
    } finally {
      setBusy(false);
    }
  }

  async function handleCreateNotary(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    try {
      const isOfficialHolderDoc =
        notType === 'identidade' ||
        notType === 'cidadania' ||
        notType === 'titulo_eleitoral' ||
        notType === 'passaporte';
      const holderId = isOfficialHolderDoc ? notHolderUid || me.userId : me.userId;
      const involved = Array.from(
        new Set([me.userId, holderId, ...(notTargetUid ? [notTargetUid] : [])])
      );
      const next = await createNotaryDoc(
        {
          type: notType,
          title: notTitle,
          parties: notParties,
          body: notBody,
          holderUserId: holderId,
          docUrl: notDocUrl.trim() || undefined,
          pdfName: notPdfName || undefined,
          pdfDataUrl: notPdfDataUrl || undefined,
          involvedUserIds: involved,
        },
        sessionToken
      );
      onSnapshot(next);
      setNotTitle('');
      setNotBody('');
      setNotTargetUid('');
      setNotHolderUid(me.userId);
      setNotDocUrl('');
      setNotPdfName('');
      setNotPdfDataUrl('');
      onNotify(
        'Documento protocolado no Cartório Real com status "Aguardando Assinatura Real" até a firma da Monarca.'
      );
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Erro ao lavrar documento.');
    } finally {
      setBusy(false);
    }
  }

  async function handleApprovalSubmit(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    try {
      const next = await submitApprovalRating(myApprovalStance, myComment, sessionToken);
      onSnapshot(next);
      setMyComment('');
      onNotify('Avaliação do Governo registrada!');
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Erro ao avaliar.');
    } finally {
      setBusy(false);
    }
  }

  async function handleCreatePoll(e: React.FormEvent) {
    e.preventDefault();
    const cleanedQuestions = pollQuestionsDraft
      .map((q) => ({
        prompt: q.prompt.trim(),
        options: q.options.map((o) => o.trim()).filter(Boolean),
      }))
      .filter((q) => q.prompt && q.options.length >= 2);
    if (!pollTitle.trim() || cleanedQuestions.length === 0) {
      onNotify('Informe o título da pesquisa e pelo menos uma pergunta com 2 ou mais opções.');
      return;
    }
    setBusy(true);
    try {
      const next = await createOpinionPoll(
        pollTitle.trim(),
        cleanedQuestions,
        pollInstituteId || undefined,
        sessionToken
      );
      onSnapshot(next);
      setPollTitle('');
      setPollQuestionsDraft([
        { id: `q_${Date.now()}`, prompt: '', options: ['Aprovo', 'Reprovo', 'Indeciso'] },
      ]);
      onNotify('Pesquisa publicada pelo Instituto de Pesquisa!');
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Erro ao criar pesquisa.');
    } finally {
      setBusy(false);
    }
  }

  async function handleVotePoll(poll: OpinionPoll) {
    const qs =
      poll.questions && poll.questions.length > 0
        ? poll.questions
        : [{ id: 'q0', prompt: poll.question, options: poll.options, votes: poll.votes }];
    const chosenMap = pollAnswerDrafts[poll.id] || {};
    const allAnswered = qs.every((q) => typeof chosenMap[q.id] === 'number');
    if (!allAnswered) {
      onNotify('Selecione uma opção em todas as perguntas antes de enviar sua resposta.');
      return;
    }
    setBusy(true);
    try {
      const next =
        poll.questions && poll.questions.length > 0
          ? await voteOpinionPoll(poll.id, chosenMap, sessionToken)
          : await voteOpinionPoll(poll.id, chosenMap['q0'] ?? 0, sessionToken);
      onSnapshot(next);
      onNotify('Sua resposta foi registrada na pesquisa!');
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Erro ao responder pesquisa.');
    } finally {
      setBusy(false);
    }
  }

  async function handleProfilePhotoPick(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const dataUrl = await resizeImageToDataUrl(file, 192, true, 0.82);
      setProfAvatarUrl(dataUrl);
      onNotify('Foto carregada! Clique em "Salvar Alterações" para aplicar.');
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Erro ao processar foto.');
    }
  }

  async function handleSaveProfile(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    try {
      const next = await updateMyProfile(
        {
          politicalName: profName,
          gender: profGender,
          handle: profHandle,
          party: me.party,
          nation: profNation,
          constituency: profConst,
          slogan: profSlogan,
          bio: profBio,
          avatar: profAvatar,
          avatarUrl: profAvatarUrl,
        },
        sessionToken
      );
      onSnapshot(next);
      onNotify('Perfil e documento de identidade atualizados!');
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Erro ao salvar perfil.');
    } finally {
      setBusy(false);
    }
  }

  async function handleResignOffice() {
    setBusy(true);
    try {
      const next = await resignOffice(sessionToken);
      onSnapshot(next);
      setConfirmResign(false);
      onNotify('Renúncia ao cargo registrada e publicada na Gazeta Oficial do Reino Unido.');
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Erro ao renunciar ao cargo.');
    } finally {
      setBusy(false);
    }
  }

  async function handleDeleteAccount() {
    if (deleteText.trim().toUpperCase() !== 'EXCLUIR') {
      onNotify('Digite EXCLUIR para confirmar a exclusão definitiva da sua conta.');
      return;
    }
    setBusy(true);
    try {
      await deleteMyAccount(sessionToken);
      onNotify('Sua conta foi excluída permanentemente e seus cargos foram liberados.');
      onLogout();
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Erro ao excluir conta.');
    } finally {
      setBusy(false);
    }
  }

  const normalizedQuery = searchQuery.trim().toLowerCase();

  return (
    <div className="space-y-5">
      {/* Back button when inside any sub-module */}
      {sub !== 'hub' && (
        <div className="flex flex-wrap items-center justify-between gap-3">
          <button
            type="button"
            onClick={() => setSub('hub')}
            className="inline-flex items-center gap-2 px-3.5 py-2 rounded-xl bg-[var(--card)] border border-[var(--line)] hover:bg-[var(--paper-2)] text-xs font-bold shadow-xs"
          >
            <ArrowLeft className="w-4 h-4" />
            <span>Voltar à Central Mais</span>
          </button>
        </div>
      )}

      {/* HUB DIRECTORY (6 Governa Blocks) */}
      {sub === 'hub' && (
        <div className="space-y-6">
          <div className="rounded-3xl bg-gradient-to-r from-[#07142E] via-[#0B2358] to-[#560B1E] text-white p-5 sm:p-6 flex flex-wrap items-center justify-between gap-4 shadow-sm border border-amber-300/20">
            <div className="flex items-center gap-4">
              <CitizenAvatar
                avatarUrl={me.avatarUrl}
                avatar={me.avatar}
                name={me.politicalName}
                partyColor={getParty(me.party).color}
                sizeClass="w-14 h-14"
                textClass="text-3xl"
              />
              <div>
                <div className="text-xs font-bold text-amber-300">
                  {me.royalTitle || me.royalHouseRole || me.roleBadge || 'Cidadão do Reino Unido'}
                </div>
                <h2 className="font-display text-xl sm:text-2xl font-bold">{me.politicalName}</h2>
                <div className="text-xs text-blue-100 font-mono-num">
                  {formatGBP(me.balanceGBP)} disponíveis · {me.popularity} pts de popularidade
                </div>
              </div>
            </div>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => setSub('profile')}
                className="px-4 py-2 rounded-xl bg-white/15 hover:bg-white/25 text-xs font-bold"
              >
                Meu Perfil
              </button>
              <button
                type="button"
                onClick={onLogout}
                className="px-4 py-2 rounded-xl bg-rose-600 hover:bg-rose-700 text-xs font-bold"
              >
                Sair
              </button>
            </div>
          </div>

          <div className="relative">
            <Search className="w-4 h-4 text-[var(--ink-soft)] absolute left-3.5 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Buscar no Reino Unido (Bolsa de Londres, Bancos, Empresas, Universidades, Cartório...)"
              className="w-full pl-10 pr-4 py-3 rounded-2xl bg-[var(--card)] border border-[var(--line)] text-xs text-white shadow-xs"
            />
          </div>

          {hubGroups.map((grp) => {
            const visibleItems = grp.items.filter(
              (item) =>
                !normalizedQuery ||
                item.title.toLowerCase().includes(normalizedQuery) ||
                item.desc.toLowerCase().includes(normalizedQuery)
            );
            if (visibleItems.length === 0) return null;
            return (
              <section key={grp.title} className="space-y-3">
                <h3 className="font-display text-base font-bold text-[var(--ink)]">{grp.title}</h3>
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
                  {visibleItems.map((item) => {
                    const Icon = item.icon;
                    return (
                      <button
                        key={item.id}
                        type="button"
                        onClick={() => {
                          if (item.id === 'tutorial') onOpenTutorial();
                          else setSub(item.id);
                        }}
                        className="text-left p-4 rounded-2xl bg-[var(--card)] border border-[var(--line)] hover:border-[#D4AF37]/70 hover:shadow-sm transition-all flex items-center gap-3.5 group"
                      >
                        <div
                          className={`w-11 h-11 rounded-xl bg-gradient-to-br ${item.tone} text-white flex items-center justify-center shrink-0 shadow-md ring-1 ring-white/20 group-hover:scale-105 transition-transform`}
                        >
                          <Icon className="w-5 h-5" strokeWidth={2} />
                        </div>
                        <div className="min-w-0">
                          <div className="font-bold text-sm truncate group-hover:text-white transition-colors">{item.title}</div>
                          <div className="text-xs text-[var(--ink-soft)] truncate">{item.desc}</div>
                        </div>
                      </button>
                    );
                  })}
                </div>
              </section>
            );
          })}
        </div>
      )}

      {/* BOLSA DE VALORES DE LONDRES & BANCOS */}
      {sub === 'stock_exchange' && (
        <div className="space-y-5">
          <div className="rounded-3xl bg-gradient-to-r from-[#064E3B] via-[#0B3B5A] to-[#081736] border border-emerald-400/30 p-5 flex flex-wrap items-center justify-between gap-4 text-white">
            <div>
              <div className="text-[11px] font-bold uppercase tracking-wider text-emerald-300">
                Mercado de Capitais do Reino Unido
              </div>
              <h2 className="font-display text-2xl font-bold mt-0.5">
                Bolsa de Valores de Londres
              </h2>
              <p className="text-xs text-blue-100/80 mt-0.5">
                {myBrokerage
                  ? `Conta ativa em: ${myBrokerage.name} (Comissão ${(myBrokerage.commissionPct || 1.5).toFixed(1)}%)`
                  : 'Abra conta em um Banco / Instituição Financeira na aba Bancos para operar ações.'}
              </p>
            </div>
            <div className="text-right">
              <div className="text-[11px] text-emerald-200">Índice Geral</div>
              <div className="font-mono-num text-3xl font-bold text-emerald-300">
                {lseIndexNow} <span className="text-sm font-normal">pts</span>
              </div>
            </div>
          </div>

          {/* 4 Sub-tabs: Painel | Ações | Carteira | Bancos */}
          <div className="grid grid-cols-4 gap-1.5 p-1.5 rounded-2xl bg-[var(--card)] border border-[var(--line)]">
            {[
              { id: 'painel', label: 'Painel' },
              { id: 'acoes', label: `Ações (${listedCompanies.length})` },
              { id: 'carteira', label: `Carteira (${myPortfolio.length})` },
              { id: 'corretoras', label: `Bancos (${brokerages.length})` },
            ].map((t) => (
              <button
                key={t.id}
                type="button"
                onClick={() => setStockTab(t.id as StockTab)}
                className={`py-2 px-2 rounded-xl text-xs font-bold transition-all truncate ${
                  stockTab === t.id
                    ? 'bg-emerald-500 text-slate-950'
                    : 'text-[var(--ink-soft)] hover:text-white'
                }`}
              >
                {t.label}
              </button>
            ))}
          </div>

          {stockTab === 'painel' && (
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
              <div className="lg:col-span-7 bg-[var(--card)] border border-[var(--line)] rounded-2xl p-5 space-y-3">
                <div className="flex items-center justify-between">
                  <div>
                    <h3 className="font-display text-lg font-bold">Desempenho da Bolsa de Londres</h3>
                    <div className="text-xs text-[var(--ink-soft)]">
                      Média ponderada das empresas com capital aberto
                    </div>
                  </div>
                  <TrendingUp className="w-5 h-5 text-emerald-400" />
                </div>
                <div className="p-4 rounded-2xl bg-[#071530] border border-[var(--line)]">
                  <StockLineChart points={lseIndexHistory} height={120} />
                </div>
                <div className="grid grid-cols-3 gap-2 text-xs">
                  <div className="p-3 rounded-xl bg-[var(--paper-2)]">
                    <div className="text-[10px] text-[var(--ink-soft)]">Listadas</div>
                    <div className="font-mono-num font-bold text-base">{listedCompanies.length}</div>
                  </div>
                  <div className="p-3 rounded-xl bg-[var(--paper-2)]">
                    <div className="text-[10px] text-[var(--ink-soft)]">Saldo em Conta</div>
                    <div className="font-mono-num font-bold text-base text-emerald-300">
                      {formatGBP(me.balanceGBP)}
                    </div>
                  </div>
                  <div className="p-3 rounded-xl bg-[var(--paper-2)]">
                    <div className="text-[10px] text-[var(--ink-soft)]">Minha Carteira</div>
                    <div className="font-mono-num font-bold text-base text-amber-300">
                      {formatGBP(myPortfolio.reduce((s, p) => s + p.marketVal, 0))}
                    </div>
                  </div>
                </div>
              </div>

              <div className="lg:col-span-5 bg-[var(--card)] border border-[var(--line)] rounded-2xl p-5 space-y-3">
                <h3 className="font-display text-lg font-bold">Fatos Relevantes & Pregão</h3>
                {marketFacts.length === 0 ? (
                  <p className="text-xs text-[var(--ink-soft)]">
                    Nenhum fato relevante registrado ainda. Abra capital na Bolsa ou negocie ações!
                  </p>
                ) : (
                  <div className="space-y-2.5 max-h-72 overflow-y-auto">
                    {marketFacts.slice(0, 12).map((f) => (
                      <div key={f.id} className="p-3 rounded-xl bg-[var(--paper-2)] border border-[var(--line)] text-xs space-y-1">
                        <div className="flex items-center justify-between">
                          <span className="font-mono-num font-bold text-amber-300">{f.ticker}</span>
                          <span
                            className={`font-mono-num font-bold ${
                              f.changePct >= 0 ? 'text-emerald-300' : 'text-rose-300'
                            }`}
                          >
                            {f.changePct >= 0 ? `+${f.changePct}%` : `${f.changePct}%`}
                          </span>
                        </div>
                        <div className="text-blue-100">{f.text}</div>
                        <div className="text-[10px] text-[var(--ink-soft)]">
                          {formatRelativeTime(f.createdAt)}
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>
          )}

          {stockTab === 'acoes' && (
            <div className="space-y-3">
              {!myBrokerage && (
                <div className="p-4 rounded-2xl bg-amber-500/15 border border-amber-400/40 flex flex-wrap items-center justify-between gap-3 text-xs">
                  <span className="text-amber-100">
                    Para comprar ou vender ações na Bolsa de Londres, abra conta em um <strong>Banco / Instituição Financeira</strong>.
                  </span>
                  <button
                    type="button"
                    onClick={() => setStockTab('corretoras')}
                    className="px-3.5 py-2 rounded-xl bg-amber-400 text-slate-950 font-bold"
                  >
                    Escolher Banco
                  </button>
                </div>
              )}

              {listedCompanies.length === 0 ? (
                <div className="bg-[var(--card)] border border-[var(--line)] rounded-2xl p-6 text-center text-xs text-[var(--ink-soft)]">
                  Nenhuma empresa abriu capital na Bolsa ainda. Vá em <strong>Empresas</strong> para lançar ações!
                </div>
              ) : (
                <div className="space-y-3">
                  {listedCompanies.map((c) => {
                    const expanded = expandedTickerId === c.id;
                    const prices = (c.priceHistory || []).map((p) => p.price);
                    const safePrices = prices.length ? prices : [c.sharePriceGBP];
                    const min24 = Math.min(...safePrices);
                    const max24 = Math.max(...safePrices);
                    const myShares = c.shareholders?.[me.userId] || 0;
                    const qtyNum = Math.max(1, Math.floor(Number(tradeQty) || 1));
                    const gross = qtyNum * c.sharePriceGBP;
                    const commFee = Math.round(gross * ((myBrokerage?.commissionPct || 1.5) / 100));

                    return (
                      <div key={c.id} className="bg-[var(--card)] border border-[var(--line)] rounded-2xl overflow-hidden">
                        <button
                          type="button"
                          onClick={() => setExpandedTickerId(expanded ? null : c.id)}
                          className="w-full p-4 flex flex-wrap items-center justify-between gap-3 text-left hover:bg-white/5"
                        >
                          <div className="flex items-center gap-3 min-w-0">
                            <div className="px-2.5 py-1.5 rounded-xl bg-[#071530] border border-emerald-400/35 font-mono-num text-xs font-bold text-amber-300">
                              {c.ticker || c.companyNumber}
                            </div>
                            <div className="min-w-0">
                              <div className="font-bold text-sm text-white truncate">{c.name}</div>
                              <div className="text-[11px] text-[var(--ink-soft)]">
                                {getSectorLabel(c.sector)} · Disponíveis: {c.availableShares} ações
                              </div>
                            </div>
                          </div>
                          <div className="text-right font-mono-num">
                            <div className="text-base font-bold text-emerald-300">
                              {formatGBP(c.sharePriceGBP)}
                            </div>
                            <div className="text-[11px] text-[var(--ink-soft)]">
                              Você possui: {myShares}
                            </div>
                          </div>
                        </button>

                        {expanded && (
                          <div className="p-4 pt-0 border-t border-[var(--line)]/60 space-y-4">
                            <div className="pt-3 grid grid-cols-1 md:grid-cols-12 gap-4">
                              <div className="md:col-span-6 p-3.5 rounded-2xl bg-[#071530] border border-[var(--line)] space-y-2">
                                <StockLineChart points={safePrices} height={90} />
                                <div className="flex justify-between text-[11px] font-mono-num text-[var(--ink-soft)]">
                                  <span>Mín: {formatGBP(min24)}</span>
                                  <span>Caixa: {formatGBP(c.cashGBP || 0)}</span>
                                  <span>Máx: {formatGBP(max24)}</span>
                                </div>
                              </div>

                              <div className="md:col-span-6 space-y-3">
                                <div className="grid grid-cols-2 gap-2 text-xs">
                                  <div className="p-2.5 rounded-xl bg-[var(--paper-2)]">
                                    <div className="text-[10px] text-[var(--ink-soft)]">Total de Ações</div>
                                    <div className="font-mono-num font-bold">{c.totalShares}</div>
                                  </div>
                                  <div className="p-2.5 rounded-xl bg-[var(--paper-2)]">
                                    <div className="text-[10px] text-[var(--ink-soft)]">Acionistas</div>
                                    <div className="font-mono-num font-bold">
                                      {Object.keys(c.shareholders || {}).length}
                                    </div>
                                  </div>
                                </div>

                                <div className="flex items-center gap-2">
                                  <input
                                    type="number"
                                    min={1}
                                    value={tradeQty}
                                    onChange={(e) => setTradeQty(e.target.value)}
                                    className="w-24 px-3 py-2 rounded-xl border border-[var(--line)] bg-[var(--paper-2)] text-xs font-mono-num text-white"
                                  />
                                  <button
                                    type="button"
                                    disabled={busy || !myBrokerage}
                                    onClick={() => handleStockTrade(c.id, 'buy')}
                                    className="flex-1 py-2 px-3 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-bold disabled:opacity-45"
                                  >
                                    Comprar ({formatGBP(gross + commFee)})
                                  </button>
                                  <button
                                    type="button"
                                    disabled={busy || !myBrokerage || myShares < qtyNum}
                                    onClick={() => handleStockTrade(c.id, 'sell')}
                                    className="flex-1 py-2 px-3 rounded-xl bg-rose-600 hover:bg-rose-500 text-white text-xs font-bold disabled:opacity-45"
                                  >
                                    Vender
                                  </button>
                                </div>
                              </div>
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

          {stockTab === 'carteira' && (
            <div className="bg-[var(--card)] border border-[var(--line)] rounded-2xl p-5 space-y-3">
              <div className="flex items-center justify-between">
                <h3 className="font-display text-lg font-bold">Minha Carteira de Ações</h3>
                <span className="font-mono-num text-xs font-bold text-emerald-300">
                  Saldo: {formatGBP(me.balanceGBP)}
                </span>
              </div>

              {myPortfolio.length === 0 ? (
                <p className="text-xs text-[var(--ink-soft)] py-4">
                  Você ainda não possui ações em carteira. Explore a aba <strong>Ações</strong>!
                </p>
              ) : (
                <div className="space-y-2.5">
                  {myPortfolio.map(({ company, shares, avgCost, marketVal, pnl }) => (
                    <div
                      key={company.id}
                      className="p-3.5 rounded-xl bg-[var(--paper-2)] border border-[var(--line)] flex flex-wrap items-center justify-between gap-3 text-xs"
                    >
                      <div>
                        <div className="font-bold text-sm">
                          <span className="font-mono-num text-amber-300 mr-2">
                            {company.ticker || company.companyNumber}
                          </span>
                          {company.name}
                        </div>
                        <div className="text-[var(--ink-soft)] font-mono-num mt-0.5">
                          {shares} ações · Preço médio {formatGBP(avgCost)} · Atual {formatGBP(company.sharePriceGBP)}
                        </div>
                      </div>

                      <div className="flex items-center gap-3">
                        <div className="text-right font-mono-num">
                          <div className="font-bold text-sm">{formatGBP(marketVal)}</div>
                          <div className={pnl >= 0 ? 'text-emerald-300' : 'text-rose-300'}>
                            {pnl >= 0 ? `+${formatGBP(pnl)}` : formatGBP(pnl)}
                          </div>
                        </div>
                        <button
                          type="button"
                          disabled={busy || !myBrokerage}
                          onClick={() => handleStockTrade(company.id, 'sell')}
                          className="px-3 py-1.5 rounded-lg bg-rose-600 text-white font-bold disabled:opacity-45"
                        >
                          Vender {tradeQty}
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}

          {stockTab === 'corretoras' && (
            <div className="space-y-4">
              {brokerages.length === 0 ? (
                <div className="bg-[var(--card)] border border-[var(--line)] rounded-2xl p-6 text-center text-xs text-[var(--ink-soft)]">
                  Nenhum banco ou instituição financeira autorizada no momento. Crie uma empresa do setor <strong>Banco & Instituição Financeira</strong>!
                </div>
              ) : (
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  {brokerages.map((b) => {
                    const isActive = (me.bankId || me.brokerageId) === b.id;
                    const isOwner = b.ownerId === me.userId;
                    const draft = brokerFeeDrafts[b.id] || {
                      comm: String(b.commissionPct ?? 1.5),
                      open: String(b.openingFeeGBP ?? 25),
                    };
                    return (
                      <div key={b.id} className="bg-[var(--card)] border border-[var(--line)] rounded-2xl p-5 space-y-3">
                        <div className="flex items-start justify-between gap-2">
                          <div>
                            <div className="flex items-center gap-1.5">
                              <span className="text-[11px] font-bold text-amber-300 uppercase">
                                {b.isPublicUniversity
                                  ? 'Instituição Pública'
                                  : b.isStateOwned
                                  ? 'Empresa Estatal'
                                  : 'Banco Comercial Autorizado'}
                              </span>
                              {b.bankLicenseStatus === 'suspended' && (
                                <span className="px-1.5 py-0.5 rounded text-[9px] font-bold bg-rose-500/20 text-rose-300 border border-rose-400/30">
                                  Licença Suspensa
                                </span>
                              )}
                            </div>
                            <h4 className="font-display text-lg font-bold">{b.name}</h4>
                            <div className="text-xs text-[var(--ink-soft)]">
                              Gestão: {b.ownerName} · {(b.clients || []).length} correntista(s)
                            </div>
                          </div>
                          {isActive && (
                            <span className="px-2.5 py-1 rounded-full bg-emerald-500/20 border border-emerald-400/40 text-emerald-200 text-[10px] font-bold">
                              Seu Banco
                            </span>
                          )}
                        </div>

                        <div className="grid grid-cols-3 gap-2 text-xs font-mono-num">
                          <div className="p-2 rounded-xl bg-[var(--paper-2)]">
                            <div className="text-[10px] text-[var(--ink-soft)]">Juros Empréstimo</div>
                            <div className="font-bold text-amber-300">{(b.loanInterestRatePct ?? 8.5).toFixed(1)}%</div>
                          </div>
                          <div className="p-2 rounded-xl bg-[var(--paper-2)]">
                            <div className="text-[10px] text-[var(--ink-soft)]">Poupança</div>
                            <div className="font-bold text-emerald-300">{(b.savingsInterestRatePct ?? 4.0).toFixed(1)}%</div>
                          </div>
                          <div className="p-2 rounded-xl bg-[var(--paper-2)]">
                            <div className="text-[10px] text-[var(--ink-soft)]">Abertura</div>
                            <div className="font-bold">{formatGBP(b.openingFeeGBP ?? 25)}</div>
                          </div>
                        </div>

                        {!isActive && (
                          <button
                            type="button"
                            disabled={busy}
                            onClick={() => handleOpenBrokerage(b.id)}
                            className="w-full py-2 rounded-xl bg-amber-400 hover:bg-amber-300 text-slate-950 text-xs font-bold"
                          >
                            Abrir Conta ({formatGBP(b.openingFeeGBP ?? 25)})
                          </button>
                        )}

                        {isOwner && (
                          <div className="pt-2 border-t border-[var(--line)] space-y-2 text-xs">
                            <div className="font-bold text-sky-200">Configurar Taxas (Dono)</div>
                            <div className="grid grid-cols-2 gap-2">
                              <input
                                type="number"
                                step="0.1"
                                min={0.1}
                                max={15}
                                value={draft.comm}
                                onChange={(e) =>
                                  setBrokerFeeDrafts((p) => ({
                                    ...p,
                                    [b.id]: { ...draft, comm: e.target.value },
                                  }))
                                }
                                placeholder="Comissão %"
                                className="px-2.5 py-1.5 rounded-lg bg-[var(--paper-2)] border border-[var(--line)] font-mono-num text-white"
                              />
                              <input
                                type="number"
                                min={0}
                                max={500}
                                value={draft.open}
                                onChange={(e) =>
                                  setBrokerFeeDrafts((p) => ({
                                    ...p,
                                    [b.id]: { ...draft, open: e.target.value },
                                  }))
                                }
                                placeholder="Taxa Abertura £"
                                className="px-2.5 py-1.5 rounded-lg bg-[var(--paper-2)] border border-[var(--line)] font-mono-num text-white"
                              />
                            </div>
                            <button
                              type="button"
                              disabled={busy}
                              onClick={() => handleSaveBrokerFees(b.id)}
                              className="w-full py-1.5 rounded-lg bg-blue-600 text-white font-bold"
                            >
                              Salvar Taxas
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
        </div>
      )}

      {/* BANCO CENTRAL (BANCO DA INGLATERRA) & SISTEMA BANCÁRIO COMERCIAL */}
      {sub === 'bank' && (
        <div className="space-y-6">
          {/* 1. BANCO DA INGLATERRA (BANK OF ENGLAND) - BANNER & INSTITUIÇÃO PÚBLICA */}
          <div className="rounded-2xl border border-[var(--line)] bg-[var(--card)] overflow-hidden shadow-sm">
            <div className="relative h-32 sm:h-44 overflow-hidden">
              <img
                src={UK_ASSETS.bankEngland}
                alt="Banco da Inglaterra"
                className="w-full h-full object-cover brightness-[0.78]"
              />
              <div className="absolute inset-0 bg-gradient-to-t from-[var(--card)] via-transparent to-black/50" />
              <div className="absolute bottom-3 left-4 right-4 flex flex-wrap items-end justify-between gap-3">
                <div>
                  <span className="px-2.5 py-0.5 rounded-md bg-amber-400 text-slate-950 text-[10px] font-bold uppercase tracking-wider">
                    Instituição Pública · Banco Central do Reino Unido
                  </span>
                  <h3 className="font-display text-xl sm:text-2xl font-bold text-white drop-shadow mt-1">
                    Banco da Inglaterra (Bank of England)
                  </h3>
                  <p className="text-xs text-amber-100/90 drop-shadow">
                    Fundado em 1694 · Threadneedle Street, Cidade de Londres · Autoridade Monetária e Regulatória Soberana
                  </p>
                </div>
                {isCentralBankGov ? (
                  <span className="px-3 py-1 rounded-xl bg-emerald-500/90 border border-emerald-300 text-white text-xs font-bold drop-shadow flex items-center gap-1.5">
                    <ShieldCheck className="w-4 h-4" /> Diretoria do Banco da Inglaterra
                  </span>
                ) : (
                  <span className="px-3 py-1 rounded-xl bg-black/60 border border-white/20 text-white text-[11px] font-semibold backdrop-blur-sm flex items-center gap-1.5">
                    <Lock className="w-3.5 h-3.5 text-amber-300" /> Órgão Técnico Suprapartidário
                  </span>
                )}
              </div>
            </div>

            {/* Indicadores Macroeconômicos & Conta do Tesouro */}
            <div className="p-4 sm:p-5 grid grid-cols-2 lg:grid-cols-4 gap-3 bg-[var(--paper)]">
              <div className="p-3 rounded-xl bg-[var(--card)] border border-[var(--line)]">
                <div className="text-[10px] font-bold uppercase text-amber-300">Taxa Básica (Bank Rate)</div>
                <div className="font-mono-num text-lg sm:text-xl font-bold mt-0.5 text-white">
                  {world.bankRate.toFixed(2)}% <span className="text-xs text-[var(--ink-soft)] font-normal">a.a.</span>
                </div>
                <div className="text-[10px] text-[var(--ink-soft)] mt-0.5">Definida pelo Comitê Monetário</div>
              </div>
              <div className="p-3 rounded-xl bg-[var(--card)] border border-[var(--line)]">
                <div className="text-[10px] font-bold uppercase text-rose-300">Inflação Anual</div>
                <div className="font-mono-num text-lg sm:text-xl font-bold mt-0.5 text-white">
                  {world.inflation.toFixed(1)}% <span className="text-xs text-[var(--ink-soft)] font-normal">IPCA</span>
                </div>
                <div className="text-[10px] text-[var(--ink-soft)] mt-0.5">Meta Oficial: 2.0% ao ano</div>
              </div>
              <div className="p-3 rounded-xl bg-[var(--card)] border border-[var(--line)]">
                <div className="text-[10px] font-bold uppercase text-sky-300">Câmbio Oficial Soberano</div>
                <div className="font-mono-num text-sm sm:text-base font-bold mt-0.5 text-white">
                  £1.00 = $1.28 <span className="text-xs text-[var(--ink-soft)]">USD</span>
                </div>
                <div className="text-[10px] text-[var(--ink-soft)] mt-0.5">£1.00 = €1.17 EUR (Estável)</div>
              </div>
              <div className="p-3 rounded-xl bg-[var(--card)] border border-emerald-400/30">
                <div className="text-[10px] font-bold uppercase text-emerald-300">Conta do Tesouro Real</div>
                <div className="font-mono-num text-lg sm:text-xl font-bold mt-0.5 text-emerald-300">
                  {formatGBP(world.lotteryJackpotGBP ? world.lotteryJackpotGBP * 12 : 125000)}
                </div>
                <div className="text-[10px] text-[var(--ink-soft)] mt-0.5">Reservas Nacionais no Banco Central</div>
              </div>
            </div>

            {/* Painel Exclusivo de Supervisão e Licenciamento do Banco da Inglaterra */}
            {isCentralBankGov && (
              <div className="p-5 border-t border-[var(--line)] space-y-4 bg-slate-950/40">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <ShieldAlert className="w-5 h-5 text-amber-300" />
                    <div>
                      <h4 className="font-display text-sm font-bold text-white">
                        Supervisão e Fiscalização Prudencial dos Bancos Comerciais
                      </h4>
                      <p className="text-[11px] text-[var(--ink-soft)]">
                        Painel privativo do Governador e Vice-Governador do Banco da Inglaterra para licenciar e auditar a solidez dos bancos.
                      </p>
                    </div>
                  </div>
                  <span className="px-2.5 py-1 rounded-lg bg-amber-400/20 text-amber-200 border border-amber-400/30 text-[10px] font-bold">
                    {brokerages.length} Instituição(ões) Cadastrada(s)
                  </span>
                </div>

                <div className="grid grid-cols-1 md:grid-cols-2 gap-3 text-xs">
                  {brokerages.map((bk) => {
                    const isLicensed = bk.bankLicenseStatus !== 'suspended';
                    const auditNoteDraft = cbAuditNotes[bk.id] || '';
                    const auditVerdictDraft = cbAuditVerdicts[bk.id] || 'regular';
                    const pendingLoansCount = (bk.loanRequests || []).filter((r) => r.status === 'pending').length;

                    return (
                      <div
                        key={bk.id}
                        className={`p-4 rounded-xl border space-y-3 ${
                          isLicensed
                            ? 'bg-[var(--card)] border-[var(--line)]'
                            : 'bg-rose-950/20 border-rose-500/40'
                        }`}
                      >
                        <div className="flex flex-wrap items-start justify-between gap-2">
                          <div>
                            <div className="flex items-center gap-1.5">
                              <span className="font-bold text-white text-sm">{bk.name}</span>
                              <span
                                className={`px-2 py-0.5 rounded text-[10px] font-bold uppercase ${
                                  isLicensed
                                    ? 'bg-emerald-500/20 text-emerald-300 border border-emerald-400/30'
                                    : 'bg-rose-500/20 text-rose-300 border border-rose-400/30'
                                }`}
                              >
                                {isLicensed ? 'Licenciado / Regular' : 'Licença Suspensa'}
                              </span>
                            </div>
                            <div className="text-[11px] text-[var(--ink-soft)] mt-0.5">
                              Gestor: <strong className="text-white">{bk.ownerName}</strong> · CNPJ: {bk.companyNumber}
                            </div>
                          </div>
                          <button
                            type="button"
                            disabled={busy}
                            onClick={() => handleToggleBankLicense(bk.id, isLicensed ? 'suspended' : 'licensed')}
                            className={`px-2.5 py-1 rounded-lg text-[10px] font-bold ${
                              isLicensed
                                ? 'bg-rose-600/80 hover:bg-rose-600 text-white'
                                : 'bg-emerald-600/80 hover:bg-emerald-600 text-white'
                            }`}
                          >
                            {isLicensed ? 'Suspender Licença' : 'Reativar Licença'}
                          </button>
                        </div>

                        <div className="grid grid-cols-3 gap-2 text-center font-mono-num text-[11px]">
                          <div className="p-2 rounded-lg bg-[var(--paper)]">
                            <div className="text-[10px] text-[var(--ink-soft)]">Caixa Reserva</div>
                            <div className="font-bold text-emerald-300">{formatGBP(bk.cashGBP || 0)}</div>
                          </div>
                          <div className="p-2 rounded-lg bg-[var(--paper)]">
                            <div className="text-[10px] text-[var(--ink-soft)]">Correntistas</div>
                            <div className="font-bold text-white">{(bk.clients || []).length}</div>
                          </div>
                          <div className="p-2 rounded-lg bg-[var(--paper)]">
                            <div className="text-[10px] text-[var(--ink-soft)]">Fila Crédito</div>
                            <div className="font-bold text-amber-300">{pendingLoansCount} ped.</div>
                          </div>
                        </div>

                        {bk.bankAuditNotes && (
                          <div className="p-2.5 rounded-lg bg-[var(--paper-2)] border border-[var(--line)] text-[11px] text-amber-200/90">
                            <strong>Parecer Anterior:</strong> {bk.bankAuditNotes}
                          </div>
                        )}

                        {/* Formulário de Auditoria Prudencial */}
                        <div className="pt-2 border-t border-[var(--line)] space-y-2">
                          <div className="flex items-center justify-between text-[11px]">
                            <span className="font-bold text-sky-200">Fiscalização do Banco Central:</span>
                            <select
                              value={auditVerdictDraft}
                              onChange={(e) =>
                                setCbAuditVerdicts((p) => ({
                                  ...p,
                                  [bk.id]: e.target.value as 'regular' | 'reservations' | 'warning',
                                }))
                              }
                              className="px-2 py-0.5 rounded bg-[var(--paper)] border border-[var(--line)] text-[10px]"
                            >
                              <option value="regular">Conformidade Regular</option>
                              <option value="reservations">Com Ressalvas</option>
                              <option value="warning">Alerta de Liquidez</option>
                            </select>
                          </div>
                          <div className="flex gap-1.5">
                            <input
                              type="text"
                              value={auditNoteDraft}
                              onChange={(e) =>
                                setCbAuditNotes((p) => ({ ...p, [bk.id]: e.target.value }))
                              }
                              placeholder="Observações da inspeção técnica..."
                              className="flex-1 px-2.5 py-1 rounded-lg bg-[var(--paper)] border border-[var(--line)] text-[11px]"
                            />
                            <button
                              type="button"
                              disabled={busy || !auditNoteDraft.trim()}
                              onClick={() => handleAuditCommercialBank(bk.id)}
                              className="px-2.5 py-1 rounded-lg bg-sky-600 hover:bg-sky-500 disabled:opacity-50 text-white font-bold text-[10px] whitespace-nowrap"
                            >
                              Publicar Parecer
                            </button>
                          </div>
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>
            )}
          </div>

          {/* 2. MINHA SITUAÇÃO BANCÁRIA: SALDOS, TÍTULOS E PONTUAÇÃO */}
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
            <div className="rounded-2xl p-4 bg-gradient-to-br from-blue-600 to-indigo-700 text-white">
              <div className="text-[11px] text-blue-100">Conta Corrente</div>
              <div className="font-mono-num text-xl font-bold mt-1">{formatGBP(me.balanceGBP)}</div>
            </div>
            <div className="rounded-2xl p-4 bg-gradient-to-br from-emerald-600 to-teal-700 text-white">
              <div className="text-[11px] text-emerald-100">Títulos Públicos do Tesouro</div>
              <div className="font-mono-num text-xl font-bold mt-1">{formatGBP(me.savingsGBP)}</div>
            </div>
            <div className="rounded-2xl p-4 bg-gradient-to-br from-rose-600 to-red-700 text-white">
              <div className="text-[11px] text-rose-100">Empréstimo Ativo</div>
              <div className="font-mono-num text-xl font-bold mt-1">{formatGBP(me.loanGBP || 0)}</div>
            </div>
            <div className="rounded-2xl p-4 bg-gradient-to-br from-amber-500 to-orange-600 text-white">
              <div className="text-[11px] text-amber-100">Score de Crédito · Juros Base</div>
              <div className="font-mono-num text-xl font-bold mt-1">
                {me.creditScore} pts · {world.bankRate.toFixed(2)}%
              </div>
            </div>
          </div>

          {/* Minha Conta Bancária Principal & Contas Abertas */}
          <div className="rounded-2xl bg-[var(--card)] border border-[var(--line)] p-5 space-y-4 text-xs">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="flex items-center gap-3">
                <Banknote className="w-5 h-5 text-amber-300 shrink-0" />
                <div>
                  <div className="font-bold text-white text-sm">
                    {primaryBankAccount
                      ? `Conta Bancária Principal: ${primaryBankAccount.bankName}`
                      : 'Você ainda não possui conta em banco privado'}
                  </div>
                  <div className="text-[var(--ink-soft)] font-mono-num mt-0.5">
                    {primaryBankAccount
                      ? `Conta ${primaryBankAccount.accountNumber} · Créditos de salários, aluguéis e vendas caem automaticamente nesta conta`
                      : 'Escolha um banco autorizado abaixo para emitir seu número de conta e definir sua conta principal.'}
                  </div>
                </div>
              </div>
            </div>

            {myBankAccounts.length > 0 && (
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
                {myBankAccounts.map((acc) => (
                  <div
                    key={acc.id}
                    className={`p-3.5 rounded-xl border flex flex-col justify-between gap-2 ${
                      acc.isPrimary
                        ? 'bg-emerald-500/12 border-emerald-400/50'
                        : 'bg-[var(--paper)] border-[var(--line)]'
                    }`}
                  >
                    <div>
                      <div className="flex items-center justify-between gap-2">
                        <span className="font-bold text-white truncate">{acc.bankName}</span>
                        {acc.isPrimary && (
                          <span className="px-2 py-0.5 rounded-md bg-emerald-600 text-white text-[10px] font-bold shrink-0">
                            Conta Principal
                          </span>
                        )}
                      </div>
                      <div className="font-mono-num text-[11px] text-[var(--ink-soft)] mt-1">
                        {acc.accountNumber}
                      </div>
                    </div>
                    {!acc.isPrimary && (
                      <button
                        type="button"
                        disabled={busy}
                        onClick={() => handleSetPrimaryBankAccount(acc.id)}
                        className="w-full py-1.5 rounded-lg bg-amber-400 hover:bg-amber-300 text-slate-950 text-[11px] font-bold whitespace-nowrap"
                      >
                        Definir como Conta Principal
                      </button>
                    )}
                  </div>
                ))}
              </div>
            )}

            {brokerages.length > 0 && (
              <div className="pt-3 border-t border-[var(--line)] space-y-2">
                <div className="text-[11px] font-semibold text-[var(--ink-soft)]">
                  Bancos Comerciais Autorizados para Abertura de Conta
                </div>
                <div className="flex flex-wrap gap-2">
                  {brokerages.map((bk) => {
                    const alreadyOpened = myBankAccounts.some((a) => a.bankId === bk.id);
                    return (
                      <button
                        key={bk.id}
                        type="button"
                        disabled={busy || alreadyOpened}
                        onClick={() => handleOpenBrokerage(bk.id)}
                        className={`px-3 py-1.5 rounded-xl text-[11px] font-bold whitespace-nowrap ${
                          alreadyOpened
                            ? 'bg-emerald-600/25 border border-emerald-400/40 text-emerald-200'
                            : 'bg-amber-400 hover:bg-amber-300 text-slate-950'
                        }`}
                      >
                        {alreadyOpened ? (
                          <span className="inline-flex items-center gap-1">
                            <CheckCircle2 className="w-3.5 h-3.5" />
                            <span>Conta aberta: {bk.name}</span>
                          </span>
                        ) : (
                          `Abrir Conta: ${bk.name} (${formatGBP(bk.openingFeeGBP ?? 0)})`
                        )}
                      </button>
                    );
                  })}
                </div>
              </div>
            )}
          </div>

          {/* 3. SISTEMA BANCÁRIO COMERCIAL AVANÇADO (PAINEL DO DONO / GESTOR DO BANCO) */}
          {myManagedBanks.length > 0 && (
            <div className="rounded-2xl bg-[var(--card)] border border-amber-400/35 p-5 space-y-5 text-xs">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div className="flex items-center gap-2.5">
                  <div className="w-10 h-10 rounded-xl bg-amber-400 text-slate-950 flex items-center justify-center font-bold">
                    <Building2 className="w-5 h-5" />
                  </div>
                  <div>
                    <div className="text-[10px] font-bold uppercase tracking-wider text-amber-300">
                      Painel do Banqueiro & Gestão de Crédito
                    </div>
                    <h3 className="font-display text-lg font-bold text-white">
                      Gestão Bancária & Fila de Empréstimos
                    </h3>
                  </div>
                </div>
                <span className="text-xs text-[var(--ink-soft)]">
                  Gerenciando {myManagedBanks.length} banco(s) comercial(is)
                </span>
              </div>

              {myManagedBanks.map((mb) => {
                const draft = bankParamsDrafts[mb.id] || {
                  loanRate: String(mb.loanInterestRatePct ?? 8.5),
                  savingsRate: String(mb.savingsInterestRatePct ?? 4.0),
                  transferFee: String(mb.transferFeeGBP ?? 5),
                  openFee: String(mb.openingFeeGBP ?? 25),
                };
                const allReqs = mb.loanRequests || [];
                const pendingReqs = allReqs.filter((r) => r.status === 'pending');
                const historyReqs = allReqs.filter((r) => r.status !== 'pending');

                return (
                  <div
                    key={mb.id}
                    className="p-4 rounded-xl bg-[var(--paper)] border border-[var(--line)] space-y-4"
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div>
                        <h4 className="font-display text-base font-bold text-white flex items-center gap-2">
                          {mb.name}
                          <span className="text-[11px] font-normal font-mono-num text-[var(--ink-soft)]">
                            ({mb.companyNumber})
                          </span>
                        </h4>
                        <div className="text-[11px] text-[var(--ink-soft)] mt-0.5">
                          Caixa do Banco: <strong className="font-mono-num text-emerald-300">{formatGBP(mb.cashGBP || 0)}</strong> · {(mb.clients || []).length} correntista(s)
                        </div>
                      </div>
                      <span className="px-2.5 py-1 rounded-full bg-amber-400/20 text-amber-200 border border-amber-400/35 text-[10px] font-bold">
                        {pendingReqs.length} solicitação(ões) pendente(s)
                      </span>
                    </div>

                    {/* Bloco 1: Configurar Taxas do Banco */}
                    <div className="p-3.5 rounded-xl bg-[var(--card)] border border-[var(--line)] space-y-3">
                      <div className="font-bold text-amber-300 text-xs flex items-center justify-between">
                        <span>Configurar Taxas da Instituição (Juros, Poupança e Tarifas)</span>
                        <span className="text-[10px] text-[var(--ink-soft)] font-normal">
                          Configurado pelo Dono / Diretor
                        </span>
                      </div>
                      <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
                        <div>
                          <label className="block text-[10px] text-[var(--ink-soft)] mb-1">
                            Juros Empréstimo (%/ciclo)
                          </label>
                          <input
                            type="number"
                            step="0.5"
                            min={0.5}
                            max={50}
                            value={draft.loanRate}
                            onChange={(e) =>
                              setBankParamsDrafts((p) => ({
                                ...p,
                                [mb.id]: { ...draft, loanRate: e.target.value },
                              }))
                            }
                            className="w-full px-2.5 py-1.5 rounded-lg bg-[var(--paper)] border border-[var(--line)] font-mono-num"
                          />
                        </div>
                        <div>
                          <label className="block text-[10px] text-[var(--ink-soft)] mb-1">
                            Remuneração Poupança (%)
                          </label>
                          <input
                            type="number"
                            step="0.5"
                            min={0.1}
                            max={25}
                            value={draft.savingsRate}
                            onChange={(e) =>
                              setBankParamsDrafts((p) => ({
                                ...p,
                                [mb.id]: { ...draft, savingsRate: e.target.value },
                              }))
                            }
                            className="w-full px-2.5 py-1.5 rounded-lg bg-[var(--paper)] border border-[var(--line)] font-mono-num"
                          />
                        </div>
                        <div>
                          <label className="block text-[10px] text-[var(--ink-soft)] mb-1">
                            Tarifa Transferência (£)
                          </label>
                          <input
                            type="number"
                            min={0}
                            max={100}
                            value={draft.transferFee}
                            onChange={(e) =>
                              setBankParamsDrafts((p) => ({
                                ...p,
                                [mb.id]: { ...draft, transferFee: e.target.value },
                              }))
                            }
                            className="w-full px-2.5 py-1.5 rounded-lg bg-[var(--paper)] border border-[var(--line)] font-mono-num"
                          />
                        </div>
                        <div>
                          <label className="block text-[10px] text-[var(--ink-soft)] mb-1">
                            Taxa Abertura Conta (£)
                          </label>
                          <input
                            type="number"
                            min={0}
                            max={500}
                            value={draft.openFee}
                            onChange={(e) =>
                              setBankParamsDrafts((p) => ({
                                ...p,
                                [mb.id]: { ...draft, openFee: e.target.value },
                              }))
                            }
                            className="w-full px-2.5 py-1.5 rounded-lg bg-[var(--paper)] border border-[var(--line)] font-mono-num"
                          />
                        </div>
                      </div>
                      <button
                        type="button"
                        disabled={busy}
                        onClick={() => handleConfigureBankParams(mb.id)}
                        className="px-3 py-1.5 rounded-lg bg-amber-400 hover:bg-amber-300 text-slate-950 text-xs font-bold"
                      >
                        Salvar Parâmetros do Banco
                      </button>
                    </div>

                    {/* Bloco 2: Fila de Solicitações Pendentes (Gestão de Crédito) */}
                    <div className="space-y-3">
                      <div className="font-bold text-white flex items-center justify-between text-xs">
                        <span className="text-amber-300">
                          Fila de Solicitações Pendentes ({pendingReqs.length})
                        </span>
                        <span className="text-[10px] text-[var(--ink-soft)]">
                          Privacidade Bancária: Saldo do requerente protegido por lei
                        </span>
                      </div>

                      {pendingReqs.length === 0 ? (
                        <div className="p-3.5 rounded-xl bg-[var(--card)] border border-[var(--line)] text-center text-xs text-[var(--ink-soft)]">
                          Nenhuma solicitação de empréstimo pendente neste banco no momento.
                        </div>
                      ) : (
                        <div className="space-y-2.5">
                          {pendingReqs.map((req) => {
                            const rejNote = loanRejectReasons[req.id] || '';
                            return (
                              <div
                                key={req.id}
                                className="p-3.5 rounded-xl bg-[var(--card)] border border-amber-400/40 space-y-2.5 text-xs"
                              >
                                <div className="flex flex-wrap items-start justify-between gap-2">
                                  <div>
                                    <div className="font-bold text-white text-sm">
                                      {req.borrowerName}
                                    </div>
                                    <div className="text-[11px] text-[var(--ink-soft)] flex flex-wrap items-center gap-x-3 gap-y-1 mt-0.5">
                                      <span>
                                        Pontuação de Crédito: <strong className="text-amber-300">{req.borrowerCreditScore} pts</strong>
                                      </span>
                                      <span>
                                        Taxa Contratada: <strong className="text-sky-300">{req.interestRatePct}%</strong>
                                      </span>
                                      <span>{new Date(req.requestedAt).toLocaleString('pt-BR')}</span>
                                    </div>
                                  </div>
                                  <div className="text-right">
                                    <div className="text-[10px] text-[var(--ink-soft)]">Valor Solicitado</div>
                                    <div className="font-mono-num font-bold text-base text-emerald-300">
                                      {formatGBP(req.amountGBP)}
                                    </div>
                                  </div>
                                </div>

                                <div className="p-2.5 rounded-lg bg-[var(--paper)] border border-[var(--line)] text-[11px]">
                                  <span className="text-[var(--ink-soft)]">Finalidade / Motivo declarado:</span>{' '}
                                  <span className="text-white font-medium">{req.reason}</span>
                                </div>

                                <div className="flex flex-wrap items-center gap-2 pt-1 border-t border-[var(--line)]">
                                  <button
                                    type="button"
                                    disabled={busy || (mb.cashGBP || 0) < req.amountGBP}
                                    onClick={() => handleReviewBankLoan(mb.id, req.id, 'approved')}
                                    className="inline-flex items-center gap-1 px-3.5 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-500 disabled:opacity-50 text-white font-bold text-xs whitespace-nowrap"
                                  >
                                    <CheckCircle2 className="w-3.5 h-3.5" />
                                    <span>Aprovar Empréstimo ({formatGBP(req.amountGBP)})</span>
                                  </button>

                                  <input
                                    type="text"
                                    value={rejNote}
                                    onChange={(e) =>
                                      setLoanRejectReasons((p) => ({ ...p, [req.id]: e.target.value }))
                                    }
                                    placeholder="Motivo da recusa (opcional)..."
                                    className="flex-1 min-w-[150px] px-2.5 py-1.5 rounded-lg bg-[var(--paper)] border border-[var(--line)] text-[11px]"
                                  />

                                  <button
                                    type="button"
                                    disabled={busy}
                                    onClick={() => handleReviewBankLoan(mb.id, req.id, 'rejected')}
                                    className="inline-flex items-center gap-1 px-3.5 py-1.5 rounded-lg bg-rose-600 hover:bg-rose-500 text-white font-bold text-xs whitespace-nowrap"
                                  >
                                    <XCircle className="w-3.5 h-3.5" />
                                    <span>Recusar Empréstimo</span>
                                  </button>
                                </div>
                              </div>
                            );
                          })}
                        </div>
                      )}
                    </div>

                    {/* Bloco 3: Histórico de Empréstimos Concedidos e Recusados */}
                    {historyReqs.length > 0 && (
                      <div className="pt-2 border-t border-[var(--line)] space-y-2">
                        <div className="text-[11px] font-bold text-[var(--ink-soft)] uppercase tracking-wider">
                          Histórico Recente de Crédito ({historyReqs.length})
                        </div>
                        <div className="space-y-1.5 max-h-40 overflow-y-auto">
                          {historyReqs.slice(0, 6).map((hr) => (
                            <div
                              key={hr.id}
                              className="p-2.5 rounded-lg bg-[var(--card)] border border-[var(--line)] flex items-center justify-between text-[11px]"
                            >
                              <div>
                                <span className="font-bold text-white">{hr.borrowerName}</span> ·{' '}
                                <span className="font-mono-num">{formatGBP(hr.amountGBP)}</span>
                                {hr.rejectionReason && (
                                  <span className="text-[var(--ink-soft)] ml-1">({hr.rejectionReason})</span>
                                )}
                              </div>
                              <span
                                className={`px-2 py-0.5 rounded text-[10px] font-bold uppercase ${
                                  hr.status === 'approved'
                                    ? 'bg-emerald-500/20 text-emerald-300'
                                    : 'bg-rose-500/20 text-rose-300'
                                }`}
                              >
                                {hr.status === 'approved' ? 'Aprovado' : 'Recusado'}
                              </span>
                            </div>
                          ))}
                        </div>
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          )}

          {/* 4. MESA DE CRÉDITO DO CIDADÃO: SOLICITAR EMPRÉSTIMO & MINHAS SOLICITAÇÕES */}
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
            {/* Solicitar Empréstimo Comercial */}
            <form
              onSubmit={handleRequestBankLoan}
              className="lg:col-span-6 bg-[var(--card)] border border-[var(--line)] rounded-2xl p-5 space-y-3.5 text-xs"
            >
              <div className="flex items-center gap-2">
                <Landmark className="w-4 h-4 text-amber-300" />
                <h3 className="font-display text-base font-bold text-white">
                  Solicitar Empréstimo em Banco Comercial
                </h3>
              </div>
              <p className="text-[11px] text-[var(--ink-soft)]">
                Seu pedido é enviado para a fila de crédito do banco selecionado com seu Score ({me.creditScore} pts).
                O banco avalia seu perfil sem ver seu saldo em conta.
              </p>

              <div>
                <label className="block text-[11px] text-[var(--ink-soft)] mb-1">
                  Selecione o Banco Comercial
                </label>
                <select
                  required
                  value={loanBankId}
                  onChange={(e) => setLoanBankId(e.target.value)}
                  className="w-full px-3 py-2 rounded-xl border border-[var(--line)] bg-[var(--paper)] text-xs"
                >
                  <option value="">Selecione o banco...</option>
                  {brokerages.map((b) => (
                    <option key={b.id} value={b.id}>
                      {b.name} (Juros: {b.loanInterestRatePct ?? 8.5}% · Caixa: {formatGBP(b.cashGBP || 0)})
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block text-[11px] text-[var(--ink-soft)] mb-1">
                  Valor Desejado (£)
                </label>
                <input
                  type="number"
                  min={100}
                  max={100000}
                  step={50}
                  required
                  value={loanReqAmount}
                  onChange={(e) => setLoanReqAmount(e.target.value)}
                  placeholder="Valor (£)"
                  className="w-full px-3 py-2 rounded-xl border border-[var(--line)] bg-[var(--paper)] text-xs font-mono-num"
                />
              </div>

              <div>
                <label className="block text-[11px] text-[var(--ink-soft)] mb-1">
                  Finalidade / Motivo da Solicitação
                </label>
                <input
                  type="text"
                  required
                  value={loanReqReason}
                  onChange={(e) => setLoanReqReason(e.target.value)}
                  placeholder="Ex: Capital de giro para empresa, compra de residência..."
                  className="w-full px-3 py-2 rounded-xl border border-[var(--line)] bg-[var(--paper)] text-xs"
                />
              </div>

              <button
                type="submit"
                disabled={busy || !loanBankId || !loanReqReason.trim()}
                className="w-full py-2.5 rounded-xl bg-amber-400 hover:bg-amber-300 disabled:opacity-50 text-slate-950 font-bold"
              >
                Enviar Solicitação de Empréstimo
              </button>
            </form>

            {/* Minhas Solicitações de Empréstimo & Quitação de Dívida */}
            <div className="lg:col-span-6 bg-[var(--card)] border border-[var(--line)] rounded-2xl p-5 space-y-4 text-xs">
              <div>
                <h3 className="font-display text-base font-bold text-white mb-1">
                  Minhas Solicitações de Empréstimo ({myLoanRequests.length})
                </h3>
                {myLoanRequests.length === 0 ? (
                  <p className="text-[11px] text-[var(--ink-soft)]">
                    Você ainda não enviou solicitações de empréstimo para bancos comerciais.
                  </p>
                ) : (
                  <div className="space-y-2 max-h-44 overflow-y-auto">
                    {myLoanRequests.map((req) => (
                      <div
                        key={req.id}
                        className="p-3 rounded-xl bg-[var(--paper)] border border-[var(--line)] space-y-1"
                      >
                        <div className="flex items-center justify-between gap-2">
                          <span className="font-bold text-white">{req.bankName}</span>
                          <span
                            className={`px-2 py-0.5 rounded text-[10px] font-bold uppercase ${
                              req.status === 'approved'
                                ? 'bg-emerald-500/20 text-emerald-300'
                                : req.status === 'rejected'
                                ? 'bg-rose-500/20 text-rose-300'
                                : 'bg-amber-500/20 text-amber-300'
                            }`}
                          >
                            {req.status === 'approved'
                              ? 'Aprovado'
                              : req.status === 'rejected'
                              ? 'Recusado'
                              : 'Em Análise'}
                          </span>
                        </div>
                        <div className="text-[11px] flex justify-between font-mono-num text-[var(--ink-soft)]">
                          <span>{req.reason}</span>
                          <span className="font-bold text-white">{formatGBP(req.amountGBP)}</span>
                        </div>
                        {req.rejectionReason && (
                          <div className="text-[10px] text-rose-300">Motivo: {req.rejectionReason}</div>
                        )}
                      </div>
                    ))}
                  </div>
                )}
              </div>

              {/* Quitar ou Amortizar Empréstimo Ativo */}
              <div className="pt-3 border-t border-[var(--line)] space-y-2">
                <div className="flex items-center justify-between">
                  <span className="font-bold text-white">Quitar Empréstimo Ativo</span>
                  <span className="font-mono-num font-bold text-rose-300">
                    Dívida: {formatGBP(me.loanGBP || 0)}
                  </span>
                </div>
                <div className="flex gap-2">
                  <input
                    type="number"
                    min={1}
                    value={loanAmount}
                    onChange={(e) => setLoanAmount(e.target.value)}
                    placeholder="Valor a quitar (£)"
                    className="flex-1 px-3 py-2 rounded-xl border border-[var(--line)] bg-[var(--paper)] font-mono-num"
                  />
                  <button
                    type="button"
                    disabled={busy || (me.loanGBP || 0) <= 0}
                    onClick={() => handleLoan('repay')}
                    className="px-4 py-2 rounded-xl bg-[#012169] hover:bg-[#13388A] disabled:opacity-50 text-white font-bold whitespace-nowrap"
                  >
                    Quitar Parcela
                  </button>
                </div>
              </div>
            </div>
          </div>

          {/* 5. TRANSFERÊNCIAS, POUPANÇA EM TÍTULOS (GILTS) E EXTRATO */}
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
            <form onSubmit={handleTransfer} className="lg:col-span-4 bg-[var(--card)] border border-[var(--line)] rounded-2xl p-5 space-y-3">
              <h3 className="font-display text-lg font-bold">Transferência Instantânea</h3>
              <select
                required
                value={transferTo}
                onChange={(e) => setTransferTo(e.target.value)}
                className="w-full px-3 py-2 rounded-xl border border-[var(--line)] bg-[var(--paper)] text-xs"
              >
                <option value="">Selecionar cidadão...</option>
                {citizens.filter((c) => c.userId !== me.userId).map((c) => (
                  <option key={c.userId} value={c.userId}>{c.politicalName} ({getPartyCodeOrLabel(c.party)})</option>
                ))}
              </select>
              <input
                type="number"
                min={1}
                required
                value={transferAmount}
                onChange={(e) => setTransferAmount(e.target.value)}
                placeholder="Valor (£)"
                className="w-full px-3 py-2 rounded-xl border border-[var(--line)] bg-[var(--paper)] text-xs font-mono-num"
              />
              <input
                type="text"
                value={transferDesc}
                onChange={(e) => setTransferDesc(e.target.value)}
                placeholder="Descrição"
                className="w-full px-3 py-2 rounded-xl border border-[var(--line)] bg-[var(--paper)] text-xs"
              />
              <button type="submit" disabled={busy || !transferTo} className="w-full py-2.5 rounded-xl bg-[#012169] text-white text-xs font-bold">
                Enviar Libras (£)
              </button>
            </form>

            <div className="lg:col-span-4 bg-[var(--card)] border border-[var(--line)] rounded-2xl p-5 space-y-4">
              <div className="space-y-2">
                <h3 className="font-display text-base font-bold">Poupança em Títulos do Tesouro</h3>
                <input
                  type="number"
                  min={1}
                  value={giltsAmount}
                  onChange={(e) => setGiltsAmount(e.target.value)}
                  className="w-full px-3 py-2 rounded-xl border border-[var(--line)] bg-[var(--paper)] text-xs font-mono-num"
                />
                <div className="grid grid-cols-2 gap-2">
                  <button type="button" disabled={busy} onClick={() => handleGilts(Number(giltsAmount))} className="py-2 rounded-xl bg-emerald-600 text-white text-xs font-bold">
                    Aplicar
                  </button>
                  <button type="button" disabled={busy} onClick={() => handleGilts(-Number(giltsAmount))} className="py-2 rounded-xl border border-[var(--line)] text-xs font-bold">
                    Resgatar
                  </button>
                </div>
              </div>

              <div className="pt-3 border-t border-[var(--line)] text-xs text-[var(--ink-soft)] space-y-1">
                <p>
                  Títulos do Tesouro Real remuneram com base na Taxa do Banco da Inglaterra (<strong>{world.bankRate.toFixed(2)}%</strong>).
                </p>
              </div>
            </div>

            <div className="lg:col-span-4 bg-[var(--card)] border border-[var(--line)] rounded-2xl p-5 space-y-3">
              <h3 className="font-display text-base font-bold">Extrato Recente ({transactions.length})</h3>
              <div className="space-y-1.5 max-h-56 overflow-y-auto text-xs">
                {transactions.length === 0 ? (
                  <p className="text-xs text-[var(--ink-soft)]">Nenhuma transação bancária registrada ainda.</p>
                ) : (
                  transactions.slice(0, 10).map((tx) => (
                    <div key={tx.id} className="flex justify-between gap-2 p-2 rounded-lg bg-[var(--paper)]">
                      <span className="truncate">{tx.description}</span>
                      <span className="font-mono-num font-bold shrink-0">{formatGBP(tx.amountGBP)}</span>
                    </div>
                  ))
                )}
              </div>
            </div>
          </div>
        </div>
      )}

      {/* LOTERIA REAL */}
      {sub === 'lottery' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
          <form onSubmit={handleLotteryBet} className="lg:col-span-5 bg-[var(--card)] border border-[var(--line)] rounded-2xl p-5 space-y-4">
            <h3 className="font-display text-xl font-bold">Loteria Real do Reino Unido</h3>
            <p className="text-xs text-[var(--ink-soft)]">
              Prêmio acumulado atual: <strong className="font-mono-num text-purple-300">{formatGBP(world.lotteryJackpotGBP || 5000)}</strong>. Bilhete: £25.
            </p>
            <div className="grid grid-cols-3 gap-2">
              {lotNums.map((num, idx) => (
                <input
                  key={idx}
                  type="number"
                  min={1}
                  max={20}
                  value={num}
                  onChange={(e) => {
                    const next = [...lotNums];
                    next[idx] = Math.min(20, Math.max(1, Number(e.target.value) || 1));
                    setLotNums(next);
                  }}
                  className="px-3 py-2.5 rounded-xl border border-[var(--line)] bg-[var(--paper)] text-center font-mono-num font-bold text-sm"
                />
              ))}
            </div>
            <button type="submit" disabled={busy} className="w-full py-2.5 rounded-xl bg-purple-700 text-white text-xs font-bold">
              Comprar Bilhete (£25)
            </button>
          </form>

          <div className="lg:col-span-7 bg-[var(--card)] border border-[var(--line)] rounded-2xl p-5 space-y-3">
            <h3 className="font-display text-lg font-bold">Bilhetes Registrados ({lotteryTickets.length})</h3>
            {lotteryTickets.length === 0 ? (
              <p className="text-xs text-[var(--ink-soft)]">Nenhum bilhete apostado ainda.</p>
            ) : (
              <div className="space-y-2">
                {lotteryTickets.slice(0, 12).map((t) => (
                  <div key={t.id} className="p-3 rounded-xl bg-[var(--paper)] border border-[var(--line)] flex items-center justify-between text-xs">
                    <span className="font-bold">{t.playerName} (Dia {t.day})</span>
                    <div className="flex gap-1.5 font-mono-num">
                      {t.numbers.map((n, i) => (
                        <span key={i} className="w-7 h-7 rounded-lg bg-purple-600 text-white flex items-center justify-center font-bold">
                          {n}
                        </span>
                      ))}
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      )}

      {/* EMPRESAS, GESTÃO, IPO & LICITAÇÕES */}
      {sub === 'companies' && (
        <div className="space-y-5">
          <div className="bg-[var(--card)] border border-[var(--line)] rounded-2xl p-5 space-y-4">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div>
                      <h3 className="font-display text-lg font-bold flex items-center gap-2">
                        <Building2 className="w-5 h-5 text-amber-400" /> Junta Comercial do Reino Unido
                      </h3>
                      <p className="text-xs text-[var(--ink-soft)] mt-0.5">
                        Antes de fundar uma empresa, solicite o Certificado Oficial de Registro Empresarial (Taxa: £150) escolhendo o setor obrigatório. Após aprovação do(a) Secretário(a) de Negócios &amp; Habitação, o número CRN é emitido para constituir a companhia.
                      </p>
                    </div>
                  </div>

                  {canAuthorizeCerts && pendingCerts.length > 0 && (
                    <div className="p-4 rounded-xl bg-amber-500/15 border border-amber-400/40 space-y-3">
                      <div className="text-xs font-bold text-amber-200">
                        Certificados Oficiais Aguardando Aprovação ({pendingCerts.length})
                      </div>
                      <div className="space-y-2">
                        {pendingCerts.map((cert) => (
                          <div key={cert.id} className="p-3 rounded-xl bg-[var(--paper)] border border-[var(--line)] flex flex-wrap items-center justify-between gap-2 text-xs">
                            <div>
                              <div className="font-bold text-sm font-mono-num">{cert.crn} — {cert.userName}</div>
                              <div className="text-[var(--ink-soft)]">
                                Setor: {getSectorLabel(cert.sector)} · Solicitado em {new Date(cert.createdAt).toLocaleDateString()}
                              </div>
                            </div>
                            <div className="flex gap-2">
                              <button
                                type="button"
                                disabled={busy}
                                onClick={() => handleAuthorizeCert(cert.id, 'approve')}
                                className="px-3 py-1.5 rounded-lg bg-emerald-600 text-white font-bold flex items-center gap-1"
                              >
                                <CheckCircle2 className="w-3.5 h-3.5" /> Aprovar (CRN)
                              </button>
                              <button
                                type="button"
                                disabled={busy}
                                onClick={() => handleAuthorizeCert(cert.id, 'reject')}
                                className="px-3 py-1.5 rounded-lg bg-rose-600 text-white font-bold flex items-center gap-1"
                              >
                                <XCircle className="w-3.5 h-3.5" /> Rejeitar & Estornar (£150)
                              </button>
                            </div>
                          </div>
                        ))}
                      </div>
                    </div>
                  )}

                  <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                    <form onSubmit={handleRequestCert} className="p-4 rounded-xl bg-[var(--paper)] border border-[var(--line)] space-y-3">
                      <div className="font-bold text-sm">Solicitar Certificado Oficial de Registro Empresarial</div>
                      <p className="text-[11px] text-[var(--ink-soft)]">
                        Custo de emissão: <strong>£150</strong>. Setores disponíveis: Habitação (Imobiliária), Mídia e Comunicação (Jornal), Área Financeira (Banco), Área Jurídica (Escritório de Advocacia), Educação Superior (Universidade).
                      </p>
                      <div>
                        <label className="text-[11px] text-[var(--ink-soft)] block mb-1">Setor Obrigatório</label>
                        <select
                          value={certSector}
                          onChange={(e) => setCertSector(e.target.value as CompanySector)}
                          className="w-full px-3 py-2 rounded-xl border border-[var(--line)] bg-[var(--paper-2)] text-xs font-bold"
                        >
                          <option value="real_estate">Habitação (Imobiliária)</option>
                          <option value="media">Mídia e Comunicação (Jornal)</option>
                          <option value="bank">Área Financeira (Banco / Corretora)</option>
                          <option value="law_firm">Área Jurídica (Escritório de Advocacia)</option>
                          <option value="education">Educação Superior (Universidade)</option>
                        </select>
                      </div>
                      <button
                        type="submit"
                        disabled={busy}
                        className="w-full py-2.5 rounded-xl bg-[#012169] hover:bg-[#13388A] text-white text-xs font-bold disabled:opacity-50"
                      >
                        Solicitar Certificado na Companies House (£150)
                      </button>
                    </form>

                    <div className="p-4 rounded-xl bg-[var(--paper)] border border-[var(--line)] space-y-3">
                      <div className="font-bold text-sm">Meus Certificados de Incorporação ({myCerts.length})</div>
                      {myCerts.length === 0 ? (
                        <p className="text-xs text-[var(--ink-soft)]">Você não possui certificados solicitados.</p>
                      ) : (
                        <div className="space-y-2 max-h-48 overflow-y-auto">
                          {myCerts.map((cert) => (
                            <div key={cert.id} className="p-2.5 rounded-lg bg-[var(--card)] border border-[var(--line)] text-xs flex items-center justify-between">
                              <div>
                                <div className="font-mono-num font-bold text-amber-300">{cert.crn}</div>
                                <div className="text-[var(--ink-soft)]">{getSectorLabel(cert.sector)}</div>
                              </div>
                              <div>
                                {cert.status === 'approved' && (
                                  <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-emerald-500/20 text-emerald-200 text-[10px] font-bold">
                                    <CheckCircle2 className="w-3 h-3" />
                                    <span>Aprovado</span>
                                  </span>
                                )}
                                {cert.status === 'used' && (
                                  <span className="px-2 py-0.5 rounded bg-sky-500/20 text-sky-200 text-[10px] font-bold">
                                    Utilizado · {cert.companyName || 'Empresa Fundada'}
                                  </span>
                                )}
                                {cert.status === 'pending' && (
                                  <span className="px-2 py-0.5 rounded bg-amber-500/20 text-amber-200 text-[10px] font-bold">
                                    Em Análise
                                  </span>
                                )}
                                {cert.status === 'rejected' && (
                                  <span className="px-2 py-0.5 rounded bg-rose-500/20 text-rose-200 text-[10px] font-bold">
                                    Recusado (Estornado)
                                  </span>
                                )}
                              </div>
                            </div>
                          ))}
                        </div>
                      )}
                    </div>
                  </div>
                </div>

                <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
                  <form onSubmit={handleCreateCompany} className="lg:col-span-4 bg-[var(--card)] border border-[var(--line)] rounded-2xl p-5 space-y-3 h-fit">
                    <div className="flex items-center justify-between">
                      <div>
                        <div className="text-[10px] font-bold uppercase tracking-wider text-amber-300">
                          Junta Comercial do Reino Unido
                        </div>
                        <h3 className="font-display text-lg font-bold">Fundar Empresa</h3>
                      </div>
                      <span className="font-mono-num text-xs font-bold text-amber-300">
                        Taxa: {formatGBP(foundationFee)}
                      </span>
                    </div>
                    <p className="text-[11px] text-[var(--ink-soft)]">
                      Emita o Certificado Oficial de Registro Empresarial com Natureza Jurídica e Quadro Societário (soma obrigatória de 100%).
                    </p>
                    <input
                      type="text"
                      required
                      value={compName}
                      onChange={(e) => setCompName(e.target.value)}
                      placeholder="Nome da Companhia / Jornal / Banco"
                      className="w-full px-3 py-2 rounded-xl border border-[var(--line)] bg-[var(--paper)] text-xs"
                    />
                    <div>
                      <label className="text-[11px] text-[var(--ink-soft)] block mb-1">
                        Natureza Jurídica
                      </label>
                      <select
                        value={compLegalType}
                        onChange={(e) => setCompLegalType(e.target.value as CompanyLegalType)}
                        className="w-full px-3 py-2 rounded-xl border border-[var(--line)] bg-[var(--paper)] text-xs font-bold"
                      >
                        <option value="ltda">Sociedade Limitada (Capital Fechado)</option>
                        <option value="sa">Sociedade Anônima (Capital Aberto)</option>
                      </select>
                      <p className="text-[10px] text-[var(--ink-soft)] mt-1">
                        {compLegalType === 'sa'
                          ? 'Habilitada para abrir capital (IPO) na Bolsa de Valores de Londres.'
                          : 'Empresa privada com 1 ou mais sócios, sem negociação na Bolsa.'}
                      </p>
                    </div>
                    <div>
                      <label className="text-[11px] text-[var(--ink-soft)] block mb-1">Certificado Oficial Aprovado</label>
                      {myApprovedCerts.length === 0 ? (
                        <div className="p-2.5 rounded-xl bg-amber-500/15 border border-amber-400/40 text-[11px] text-amber-200">
                          Nenhum certificado aprovado. Solicite na Junta Comercial acima.
                        </div>
                      ) : (
                        <select
                          value={selectedCertId}
                          onChange={(e) => setSelectedCertId(e.target.value)}
                          required
                          className="w-full px-3 py-2 rounded-xl border border-[var(--line)] bg-[var(--paper)] text-xs font-bold"
                        >
                          <option value="">Selecione o Certificado / CRN...</option>
                          {myApprovedCerts.map((c) => (
                            <option key={c.id} value={c.id}>
                              {c.crn} — {getSectorLabel(c.sector)}
                            </option>
                          ))}
                        </select>
                      )}
                    </div>

                    {/* Quadro Societário */}
                    <div className="p-3 rounded-xl bg-[var(--paper-2)] border border-[var(--line)] space-y-2 text-xs">
                      {(() => {
                        const fPct = Math.max(0, Math.min(100, Number(founderPct) || 0));
                        const totalPct = Math.round((fPct + partnerRows.reduce((s, p) => s + Number(p.percentage || 0), 0)) * 100) / 100;
                        const pctValid = Math.abs(totalPct - 100) <= 0.05;
                        const availableCitizens = citizens.filter((ct) => {
                          if (ct.userId === me.userId) return false;
                          if (partnerRows.some((p) => p.userId === ct.userId)) return false;
                          if (!partnerSearch.trim()) return true;
                          return ct.politicalName.toLowerCase().includes(partnerSearch.trim().toLowerCase());
                        });
                        return (
                          <>
                            <div className="flex items-center justify-between">
                              <span className="font-bold text-amber-300">Quadro Societário</span>
                              <span className={`font-mono-num text-[11px] font-bold ${pctValid ? 'text-emerald-300' : 'text-rose-300'}`}>
                                Total: {totalPct}% / 100%
                              </span>
                            </div>
                            <div className="flex items-center justify-between gap-2 p-2 rounded-lg bg-[var(--paper)] border border-[var(--line)]">
                              <span className="truncate text-[11px]">
                                <strong>{me.politicalName}</strong> (Fundador)
                              </span>
                              <div className="flex items-center gap-1 shrink-0">
                                <input
                                  type="number"
                                  min={0}
                                  max={100}
                                  value={founderPct}
                                  onChange={(e) => setFounderPct(e.target.value)}
                                  className="w-16 px-2 py-1 rounded bg-[var(--card)] border border-[var(--line)] font-mono-num text-[11px] text-right"
                                />
                                <span className="text-[11px] text-[var(--ink-soft)]">%</span>
                              </div>
                            </div>

                            {partnerRows.map((p) => (
                              <div key={p.userId} className="flex items-center justify-between gap-2 p-2 rounded-lg bg-[var(--paper)] border border-[var(--line)]">
                                <span className="truncate text-[11px]">{p.name}</span>
                                <div className="flex items-center gap-1.5 shrink-0">
                                  <input
                                    type="number"
                                    min={1}
                                    max={99}
                                    value={String(p.percentage)}
                                    onChange={(e) => {
                                      const v = Math.max(0, Math.min(100, Number(e.target.value) || 0));
                                      setPartnerRows((prev) =>
                                        prev.map((row) =>
                                          row.userId === p.userId ? { ...row, percentage: v } : row
                                        )
                                      );
                                    }}
                                    className="w-14 px-1.5 py-1 rounded bg-[var(--card)] border border-[var(--line)] font-mono-num text-[11px] text-right"
                                  />
                                  <span className="text-[11px] text-[var(--ink-soft)]">%</span>
                                  <button
                                    type="button"
                                    onClick={() => setPartnerRows((prev) => prev.filter((row) => row.userId !== p.userId))}
                                    className="text-rose-400 hover:text-rose-300 font-bold text-xs px-1"
                                    title="Remover sócio"
                                  >
                                    ×
                                  </button>
                                </div>
                              </div>
                            ))}

                            <div className="space-y-1.5 pt-1 border-t border-[var(--line)]">
                              <input
                                type="text"
                                value={partnerSearch}
                                onChange={(e) => setPartnerSearch(e.target.value)}
                                placeholder="Buscar sócio no diretório..."
                                className="w-full px-2.5 py-1.5 rounded-lg bg-[var(--paper)] border border-[var(--line)] text-[11px]"
                              />
                              <div className="flex gap-1.5">
                                <select
                                  value={partnerPickUid}
                                  onChange={(e) => setPartnerPickUid(e.target.value)}
                                  className="flex-1 min-w-0 px-2 py-1.5 rounded-lg bg-[var(--paper)] border border-[var(--line)] text-[11px]"
                                >
                                  <option value="">Adicionar sócio...</option>
                                  {availableCitizens.slice(0, 40).map((ct) => (
                                    <option key={ct.userId} value={ct.userId}>
                                      {ct.politicalName}
                                    </option>
                                  ))}
                                </select>
                                <input
                                  type="number"
                                  min={1}
                                  max={99}
                                  value={partnerPickPct}
                                  onChange={(e) => setPartnerPickPct(e.target.value)}
                                  placeholder="%"
                                  className="w-14 px-2 py-1.5 rounded-lg bg-[var(--paper)] border border-[var(--line)] font-mono-num text-[11px]"
                                />
                                <button
                                  type="button"
                                  onClick={() => {
                                    const target = citizens.find((ct) => ct.userId === partnerPickUid);
                                    const pct = Math.max(1, Math.min(99, Math.round((Number(partnerPickPct) || 0) * 100) / 100));
                                    if (!target || pct <= 0) return;
                                    setPartnerRows((prev) => [
                                      ...prev,
                                      { userId: target.userId, name: target.politicalName, percentage: pct },
                                    ]);
                                    setFounderPct((cur) => String(Math.max(0, Math.round(((Number(cur) || 0) - pct) * 100) / 100)));
                                    setPartnerPickUid('');
                                  }}
                                  className="px-2.5 py-1.5 rounded-lg bg-sky-600 hover:bg-sky-500 text-white font-bold text-[11px] shrink-0"
                                >
                                  + Sócio
                                </button>
                              </div>
                            </div>
                          </>
                        );
                      })()}
                    </div>

                    <button
                      type="submit"
                      disabled={busy || myApprovedCerts.length === 0 || !selectedCertId}
                      className="w-full py-2.5 rounded-xl bg-amber-400 hover:bg-amber-300 text-slate-950 text-xs font-bold disabled:opacity-45"
                    >
                      Fundar Empresa ({formatGBP(foundationFee)})
                    </button>

                    <button
                      type="button"
                      onClick={() => setSub('stock_exchange')}
                      className="w-full py-2 rounded-xl border border-emerald-400/40 text-emerald-300 text-xs font-bold hover:bg-emerald-500/15"
                    >
                      Ir para Bolsa de Londres →
                    </button>
                  </form>

                  {/* Authorized Companies Cards + Owner Management Sheet */}
                  <div className="lg:col-span-8 space-y-4">
                    <div className="bg-[var(--card)] border border-[var(--line)] rounded-2xl p-5 space-y-3">
                <h3 className="font-display text-lg font-bold">
                  Registro Comercial do Reino Unido ({authorizedCompanies.length})
                </h3>
                {authorizedCompanies.length === 0 ? (
                  <p className="text-xs text-[var(--ink-soft)]">Nenhuma empresa autorizada ainda.</p>
                ) : (
                  <div className="space-y-3">
                    {authorizedCompanies.map((c) => {
                      const isOwner = c.ownerId === me.userId || c.presidentId === me.userId || me.isRoyalty;
                      const expanded = expandedCompId === c.id;
                      const ipoDraft = ipoDrafts[c.id] || {
                        ticker: c.ticker || c.name.slice(0, 4).toUpperCase(),
                        total: String(c.totalShares || 100),
                        price: String(c.sharePriceGBP || 10),
                        sale: '40',
                      };
                      const hireDraft = hireDrafts[c.id] || {
                        uid: citizens.find((ct) => ct.userId !== me.userId)?.userId || '',
                        role: 'Diretor Executivo',
                        salary: '80',
                      };

                      return (
                        <div key={c.id} className="rounded-2xl bg-[var(--paper)] border border-[var(--line)] overflow-hidden">
                          <div className="p-4 flex flex-wrap items-center justify-between gap-3">
                            <div className="min-w-0">
                              <div className="flex flex-wrap items-center gap-2">
                                <span className="font-mono-num text-[11px] text-amber-300 font-bold">
                                  {c.ticker || c.companyNumber}
                                </span>
                                <span className="px-2 py-0.5 rounded bg-blue-500/20 text-sky-200 text-[10px] font-bold">
                                  {getSectorLabel(c.sector)}
                                </span>
                                {c.isPublicUniversity ? (
                                  <span className="px-2 py-0.5 rounded bg-amber-400/20 border border-amber-400/40 text-amber-200 text-[10px] font-bold">
                                    Instituição Pública
                                  </span>
                                ) : c.isStateOwned ? (
                                  <span className="px-2 py-0.5 rounded bg-amber-400/20 border border-amber-400/40 text-amber-200 text-[10px] font-bold">
                                    Empresa Estatal
                                  </span>
                                ) : null}
                                <span className="px-2 py-0.5 rounded bg-amber-500/15 border border-amber-400/30 text-amber-200 text-[10px] font-bold">
                                  {c.legalType === 'sa' ? 'Sociedade Anônima (S.A.)' : 'Sociedade Limitada (Ltda.)'}
                                </span>
                                {c.ipoActive && (
                                  <span className="px-2 py-0.5 rounded bg-emerald-500/20 text-emerald-200 text-[10px] font-bold">
                                    Na Bolsa de Londres
                                  </span>
                                )}
                                {c.forSalePriceGBP ? (
                                  <span className="px-2 py-0.5 rounded bg-rose-500/20 text-rose-200 text-[10px] font-bold">
                                    À Venda: {formatGBP(c.forSalePriceGBP)}
                                  </span>
                                ) : null}
                              </div>
                              <div className="font-bold text-base mt-1">{c.name}</div>
                              <div className="text-xs text-[var(--ink-soft)]">
                                {c.isStateOwned
                                  ? `Presidência: ${c.presidentName || 'A indicar via Sabatina'}`
                                  : `Proprietário: ${c.ownerName}`}{' '}
                                · Caixa: <strong className="font-mono-num text-emerald-300">{formatGBP(c.cashGBP || 0)}</strong> · {(c.employees || []).length} funcionário(s)
                              </div>
                              {Array.isArray(c.partners) && c.partners.length > 0 && (
                                <div className="mt-1.5 flex flex-wrap items-center gap-1.5 text-[10px] text-blue-100/85">
                                  <span className="font-bold text-amber-300">Quadro Societário:</span>
                                  {c.partners.map((p) => (
                                    <span
                                      key={p.userId}
                                      className="px-1.5 py-0.5 rounded bg-white/5 border border-white/10"
                                    >
                                      {p.name}: <strong className="font-mono-num">{p.percentage}%</strong>
                                    </span>
                                  ))}
                                </div>
                              )}
                            </div>

                            <div className="flex items-center gap-2 shrink-0">
                              {c.forSalePriceGBP && !isOwner && (
                                <button
                                  type="button"
                                  disabled={busy}
                                  onClick={() => handleCompanySale(c.id, 'buy')}
                                  className="px-3 py-1.5 rounded-xl bg-amber-400 text-slate-950 text-xs font-bold"
                                >
                                  Comprar Empresa
                                </button>
                              )}
                              {isOwner && (
                                <button
                                  type="button"
                                  onClick={() => setExpandedCompId(expanded ? null : c.id)}
                                  className="px-3 py-1.5 rounded-xl bg-[#012169] hover:bg-[#13388A] text-white text-xs font-bold"
                                >
                                  {expanded ? 'Fechar Gestão' : 'Gerenciar'}
                                </button>
                              )}
                            </div>
                          </div>

                          {isOwner && expanded && (
                            <div className="p-4 border-t border-[var(--line)] bg-[var(--card)] space-y-4 text-xs">
                              {/* Cash & Dividends */}
                              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                                <div className="p-3 rounded-xl bg-[var(--paper-2)] space-y-2">
                                  <div className="font-bold text-emerald-300">Aporte de Caixa</div>
                                  <div className="flex gap-2">
                                    <input
                                      type="number"
                                      min={10}
                                      value={cashDrafts[c.id] || ''}
                                      onChange={(e) => setCashDrafts((p) => ({ ...p, [c.id]: e.target.value }))}
                                      placeholder="Valor £"
                                      className="flex-1 px-2.5 py-1.5 rounded-lg bg-[var(--paper)] border border-[var(--line)] font-mono-num"
                                    />
                                    <button
                                      type="button"
                                      disabled={busy}
                                      onClick={() => handleDepositCash(c.id)}
                                      className="px-3 py-1.5 rounded-lg bg-emerald-600 text-white font-bold"
                                    >
                                      Aportar
                                    </button>
                                  </div>
                                </div>

                                <div className="p-3 rounded-xl bg-[var(--paper-2)] space-y-2">
                                  <div className="font-bold text-amber-300">Distribuir Dividendos</div>
                                  <div className="flex gap-2">
                                    <input
                                      type="number"
                                      min={10}
                                      value={divDrafts[c.id] || ''}
                                      onChange={(e) => setDivDrafts((p) => ({ ...p, [c.id]: e.target.value }))}
                                      placeholder="Total £"
                                      className="flex-1 px-2.5 py-1.5 rounded-lg bg-[var(--paper)] border border-[var(--line)] font-mono-num"
                                    />
                                    <button
                                      type="button"
                                      disabled={busy}
                                      onClick={() => handleDividends(c.id)}
                                      className="px-3 py-1.5 rounded-lg bg-amber-400 text-slate-950 font-bold"
                                    >
                                      Pagar
                                    </button>
                                  </div>
                                </div>
                              </div>

                              {/* IPO or Edit Shares Offer — restrito a Sociedade Anônima (Capital Aberto) ou Admin */}
                              {!c.ipoActive ? (
                                c.legalType === 'sa' || me.isRoyalty ? (
                                <div className="p-3 rounded-xl bg-[var(--paper-2)] space-y-2">
                                  <div className="font-bold text-sky-300">Abrir Capital na Bolsa de Valores</div>
                                  <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                                    <input
                                      type="text"
                                      maxLength={5}
                                      value={ipoDraft.ticker}
                                      onChange={(e) =>
                                        setIpoDrafts((p) => ({
                                          ...p,
                                          [c.id]: { ...ipoDraft, ticker: e.target.value.toUpperCase() },
                                        }))
                                      }
                                      placeholder="Código (ex: ALBA)"
                                      className="px-2.5 py-1.5 rounded-lg bg-[var(--paper)] border border-[var(--line)] font-mono-num"
                                    />
                                    <input
                                      type="number"
                                      min={10}
                                      value={ipoDraft.total}
                                      onChange={(e) =>
                                        setIpoDrafts((p) => ({
                                          ...p,
                                          [c.id]: { ...ipoDraft, total: e.target.value },
                                        }))
                                      }
                                      placeholder="Total ações"
                                      className="px-2.5 py-1.5 rounded-lg bg-[var(--paper)] border border-[var(--line)] font-mono-num"
                                    />
                                    <input
                                      type="number"
                                      min={1}
                                      value={ipoDraft.price}
                                      onChange={(e) =>
                                        setIpoDrafts((p) => ({
                                          ...p,
                                          [c.id]: { ...ipoDraft, price: e.target.value },
                                        }))
                                      }
                                      placeholder="Preço £"
                                      className="px-2.5 py-1.5 rounded-lg bg-[var(--paper)] border border-[var(--line)] font-mono-num"
                                    />
                                    <input
                                      type="number"
                                      min={1}
                                      value={ipoDraft.sale}
                                      onChange={(e) =>
                                        setIpoDrafts((p) => ({
                                          ...p,
                                          [c.id]: { ...ipoDraft, sale: e.target.value },
                                        }))
                                      }
                                      placeholder="À venda"
                                      className="px-2.5 py-1.5 rounded-lg bg-[var(--paper)] border border-[var(--line)] font-mono-num"
                                    />
                                  </div>
                                  <button
                                    type="button"
                                    disabled={busy}
                                    onClick={() => handleLaunchIPO(c.id)}
                                    className="px-4 py-1.5 rounded-lg bg-emerald-600 text-white font-bold"
                                  >
                                    Lançar Ações na Bolsa
                                  </button>
                                </div>
                                ) : (
                                <div className="p-3 rounded-xl bg-[var(--paper-2)] border border-[var(--line)] text-[11px] text-[var(--ink-soft)]">
                                  <strong className="text-amber-300">Sociedade Limitada (Capital Fechado):</strong> apenas empresas constituídas como <strong>Sociedade Anônima (Capital Aberto)</strong> podem abrir capital na Bolsa de Valores de Londres.
                                </div>
                                )
                              ) : (
                                <div className="p-3 rounded-xl bg-[var(--paper-2)] flex flex-wrap items-center justify-between gap-2">
                                  <span>
                                    Ações à venda na Bolsa: <strong className="font-mono-num">{c.availableShares}</strong>
                                  </span>
                                  <div className="flex gap-2">
                                    <input
                                      type="number"
                                      min={0}
                                      value={sharesOfferDrafts[c.id] ?? String(c.availableShares)}
                                      onChange={(e) => setSharesOfferDrafts((p) => ({ ...p, [c.id]: e.target.value }))}
                                      className="w-24 px-2.5 py-1 rounded-lg bg-[var(--paper)] border border-[var(--line)] font-mono-num"
                                    />
                                    <button
                                      type="button"
                                      disabled={busy}
                                      onClick={() => handleUpdateSharesOffer(c.id)}
                                      className="px-3 py-1 rounded-lg bg-sky-600 text-white font-bold"
                                    >
                                      Atualizar Oferta
                                    </button>
                                  </div>
                                </div>
                              )}

                              {/* Employees & Payroll */}
                              <div className="p-3 rounded-xl bg-[var(--paper-2)] space-y-2">
                                <div className="flex items-center justify-between">
                                  <span className="font-bold">Equipe & Folha Salarial</span>
                                  {(c.employees || []).length > 0 && (
                                    <button
                                      type="button"
                                      disabled={busy}
                                      onClick={() => handlePayroll(c.id)}
                                      className="px-3 py-1 rounded-lg bg-indigo-600 text-white font-bold"
                                    >
                                      Pagar Folha
                                    </button>
                                  )}
                                </div>
                                <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                                  <select
                                    value={hireDraft.uid}
                                    onChange={(e) =>
                                      setHireDrafts((p) => ({
                                        ...p,
                                        [c.id]: { ...hireDraft, uid: e.target.value },
                                      }))
                                    }
                                    className="px-2.5 py-1.5 rounded-lg bg-[var(--paper)] border border-[var(--line)]"
                                  >
                                    {citizens.map((ct) => (
                                      <option key={ct.userId} value={ct.userId}>
                                        {ct.politicalName}
                                      </option>
                                    ))}
                                  </select>
                                  <input
                                    type="text"
                                    value={hireDraft.role}
                                    onChange={(e) =>
                                      setHireDrafts((p) => ({
                                        ...p,
                                        [c.id]: { ...hireDraft, role: e.target.value },
                                      }))
                                    }
                                    placeholder="Cargo"
                                    className="px-2.5 py-1.5 rounded-lg bg-[var(--paper)] border border-[var(--line)]"
                                  />
                                  <div className="flex gap-1.5">
                                    <input
                                      type="number"
                                      min={10}
                                      value={hireDraft.salary}
                                      onChange={(e) =>
                                        setHireDrafts((p) => ({
                                          ...p,
                                          [c.id]: { ...hireDraft, salary: e.target.value },
                                        }))
                                      }
                                      placeholder="Salário £"
                                      className="w-24 px-2.5 py-1.5 rounded-lg bg-[var(--paper)] border border-[var(--line)] font-mono-num"
                                    />
                                    <button
                                      type="button"
                                      disabled={busy}
                                      onClick={() => handleHireEmployee(c.id)}
                                      className="flex-1 px-2.5 py-1.5 rounded-lg bg-emerald-600 text-white font-bold"
                                    >
                                      Contratar
                                    </button>
                                  </div>
                                </div>
                                {(c.employees || []).map((emp) => (
                                  <div key={emp.userId} className="flex items-center justify-between pt-1">
                                    <span>
                                      {emp.nome} · {emp.role} (<span className="font-mono-num">{formatGBP(emp.salaryGBP)}</span>)
                                    </span>
                                    <button
                                      type="button"
                                      onClick={() => handleFireEmployee(c.id, emp.userId)}
                                      className="text-rose-300 hover:underline"
                                    >
                                      Desligar
                                    </button>
                                  </div>
                                ))}
                              </div>

                                <div className="p-3 rounded-xl bg-[var(--paper-2)] flex flex-wrap items-center justify-between gap-2">
                                  <span className="font-bold">Venda da Empresa</span>
                                  {c.forSalePriceGBP ? (
                                    <button
                                      type="button"
                                      disabled={busy}
                                      onClick={() => handleCompanySale(c.id, 'unlist')}
                                      className="px-3 py-1 rounded-lg bg-rose-600 text-white font-bold"
                                    >
                                      Retirar da Venda ({formatGBP(c.forSalePriceGBP)})
                                    </button>
                                  ) : (
                                    <div className="flex gap-2">
                                      <input
                                        type="number"
                                        min={100}
                                        value={saleDrafts[c.id] || ''}
                                        onChange={(e) => setSaleDrafts((p) => ({ ...p, [c.id]: e.target.value }))}
                                        placeholder="Preço £"
                                        className="w-28 px-2.5 py-1 rounded-lg bg-[var(--paper)] border border-[var(--line)] font-mono-num"
                                      />
                                      <button
                                        type="button"
                                        disabled={busy}
                                        onClick={() => handleCompanySale(c.id, 'list', Number(saleDrafts[c.id] || 1000))}
                                        className="px-3 py-1 rounded-lg bg-amber-400 text-slate-950 font-bold"
                                      >
                                        Anunciar Venda
                                      </button>
                                    </div>
                                  )}
                                </div>

                                {/* Sector Operational Functions */}
                                {(() => {
                                  const actDraft = serviceActionDrafts[c.id] || { title: '', amount: '120' };
                                  const sectorPresetMap: Partial<Record<CompanySector, { label: string; amount: number }>> = {
                                    real_estate: { label: 'Incorporação & Venda de Imóvel', amount: 240 },
                                    bank: { label: 'Operação de Crédito & Câmbio', amount: 220 },
                                    law_firm: { label: 'Parecer Jurídico & Defesa', amount: 200 },
                                    polling: { label: 'Enquete & Pesquisa Contratada', amount: 160 },
                                    media: { label: 'Venda de Edição & Anúncios', amount: 150 },
                                    education: { label: 'Aula Inaugural & Taxa Acadêmica', amount: 140 },
                                    finance: { label: 'Consultoria Financeira', amount: 180 },
                                    brokerage: { label: 'Corretagem Institucional', amount: 220 },
                                    tech: { label: 'Contrato Comercial', amount: 190 },
                                  };
                                  const preset = sectorPresetMap[c.sector] || { label: 'Serviço Comercial', amount: 150 };
                                  return (
                                    <div className="p-3 rounded-xl bg-[var(--paper-2)] space-y-2.5">
                                      <div className="flex flex-wrap items-center justify-between gap-2">
                                        <span className="font-bold text-cyan-300">
                                          Operações do Setor ({getSectorLabel(c.sector)})
                                        </span>
                                        <div className="flex flex-wrap gap-1.5">
                                          <button
                                            type="button"
                                            disabled={busy}
                                            onClick={() => handleExecuteCompanyAction(c.id, preset.label, preset.amount)}
                                            className="px-2.5 py-1 rounded-lg bg-cyan-600 text-white font-bold text-[11px]"
                                          >
                                            {preset.label} (+{formatGBP(preset.amount)})
                                          </button>
                                          {c.sector === 'education' && (
                                            <button
                                              type="button"
                                              onClick={() => setSub('education')}
                                              className="px-2.5 py-1 rounded-lg border border-indigo-400/50 text-indigo-200 font-bold text-[11px]"
                                            >
                                              Gerir Cursos em Universidades →
                                            </button>
                                          )}
                                        </div>
                                      </div>

                                      <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                                        <input
                                          type="text"
                                          value={actDraft.title}
                                          onChange={(e) =>
                                            setServiceActionDrafts((p) => ({
                                              ...p,
                                              [c.id]: { ...actDraft, title: e.target.value },
                                            }))
                                          }
                                          placeholder="Serviço / operação executada..."
                                          className="sm:col-span-2 px-2.5 py-1.5 rounded-lg bg-[var(--paper)] border border-[var(--line)]"
                                        />
                                        <div className="flex gap-1.5">
                                          <input
                                            type="number"
                                            min={10}
                                            value={actDraft.amount}
                                            onChange={(e) =>
                                              setServiceActionDrafts((p) => ({
                                                ...p,
                                                [c.id]: { ...actDraft, amount: e.target.value },
                                              }))
                                            }
                                            placeholder="Receita £"
                                            className="w-24 px-2.5 py-1.5 rounded-lg bg-[var(--paper)] border border-[var(--line)] font-mono-num"
                                          />
                                          <button
                                            type="button"
                                            disabled={busy}
                                            onClick={() => handleExecuteCompanyAction(c.id)}
                                            className="flex-1 px-2.5 py-1.5 rounded-lg bg-emerald-600 text-white font-bold"
                                          >
                                            Faturar
                                          </button>
                                        </div>
                                      </div>

                                      {(c.serviceLogs || []).length > 0 && (
                                        <div className="pt-1.5 border-t border-[var(--line)] space-y-1 max-h-28 overflow-y-auto text-[11px]">
                                          {(c.serviceLogs || []).slice(0, 5).map((log) => (
                                            <div key={log.id} className="flex justify-between gap-2 text-[var(--ink-soft)]">
                                              <span className="truncate">{log.title} · {log.actorName}</span>
                                              <span className="font-mono-num text-emerald-300 shrink-0">+{formatGBP(log.amountGBP)}</span>
                                            </div>
                                          ))}
                                        </div>
                                      )}
                                    </div>
                                  );
                                })()}
                              </div>
                            )}
                          </div>
                        );
                      })}
                    </div>
                  )}
                </div>

                {/* Companies where the player is an employee */}
                {myEmployedCompanies.length > 0 && (
                  <div className="bg-[var(--card)] border border-[var(--line)] rounded-2xl p-5 space-y-3">
                    <h3 className="font-display text-lg font-bold">
                      Empresas onde sou Funcionário(a) ({myEmployedCompanies.length})
                    </h3>
                    <div className="space-y-3">
                      {myEmployedCompanies.map((c) => {
                        const myJob = (c.employees || []).find((e) => e.userId === me.userId);
                        const actDraft = serviceActionDrafts[c.id] || { title: '', amount: '100' };
                        return (
                          <div key={c.id} className="p-4 rounded-2xl bg-[var(--paper)] border border-[var(--line)] space-y-2.5 text-xs">
                            <div className="flex flex-wrap items-center justify-between gap-2">
                              <div>
                                <span className="font-bold text-sm">{c.name}</span>{' '}
                                <span className="text-sky-300">· {getSectorLabel(c.sector)}</span>
                                <div className="text-[11px] text-[var(--ink-soft)]">
                                  Seu cargo: <strong>{myJob?.role || 'Colaborador'}</strong> · Salário: {formatGBP(myJob?.salaryGBP || 0)}
                                </div>
                              </div>
                              {c.sector === 'education' && (
                                <button
                                  type="button"
                                  onClick={() => setSub('education')}
                                  className="px-3 py-1.5 rounded-lg bg-indigo-600 text-white font-bold"
                                >
                                  Criar Cursos em Universidades →
                                </button>
                              )}
                            </div>

                            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                              <input
                                type="text"
                                value={actDraft.title}
                                onChange={(e) =>
                                  setServiceActionDrafts((p) => ({
                                    ...p,
                                    [c.id]: { ...actDraft, title: e.target.value },
                                  }))
                                }
                                placeholder="Registrar atendimento / matéria / operação..."
                                className="sm:col-span-2 px-2.5 py-1.5 rounded-lg bg-[var(--card)] border border-[var(--line)]"
                              />
                              <div className="flex gap-1.5">
                                <input
                                  type="number"
                                  min={10}
                                  value={actDraft.amount}
                                  onChange={(e) =>
                                    setServiceActionDrafts((p) => ({
                                      ...p,
                                      [c.id]: { ...actDraft, amount: e.target.value },
                                    }))
                                  }
                                  className="w-24 px-2.5 py-1.5 rounded-lg bg-[var(--card)] border border-[var(--line)] font-mono-num"
                                />
                                <button
                                  type="button"
                                  disabled={busy}
                                  onClick={() => handleExecuteCompanyAction(c.id)}
                                  className="flex-1 px-2.5 py-1.5 rounded-lg bg-emerald-600 text-white font-bold"
                                >
                                  Executar
                                </button>
                              </div>
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  </div>
                )}

              {/* Public Tenders (Licitações Públicas) */}
              <div className="bg-[var(--card)] border border-[var(--line)] rounded-2xl p-5 space-y-3">
                <div className="flex items-center gap-2">
                  <Briefcase className="w-5 h-5 text-amber-300" />
                  <h3 className="font-display text-lg font-bold">
                    Licitações Públicas Abertas ({openTenders.length})
                  </h3>
                </div>
                {openTenders.length === 0 ? (
                  <p className="text-xs text-[var(--ink-soft)]">
                    Nenhuma licitação aberta por 10 Downing Street no momento.
                  </p>
                ) : (
                  <div className="space-y-3">
                    {openTenders.map((t) => {
                      const draft = tenderBidDrafts[t.id] || {
                        compId: myOwnedAuthorizedCompanies[0]?.id || '',
                        bid: String(Math.round(t.budgetGBP * 0.85)),
                        note: '',
                      };
                      return (
                        <div key={t.id} className="p-4 rounded-xl bg-[var(--paper)] border border-[var(--line)] space-y-2 text-xs">
                          <div className="flex items-center justify-between">
                            <span className="font-bold text-sm">{t.title}</span>
                            <span className="font-mono-num font-bold text-emerald-300">
                              Teto: {formatGBP(t.budgetGBP)}
                            </span>
                          </div>
                          <p className="text-[var(--ink-soft)]">{t.description}</p>
                          <div className="text-[11px] text-amber-200">
                            Propostas enviadas: {t.proposals.length}
                          </div>

                          {myOwnedAuthorizedCompanies.length > 0 && (
                            <div className="pt-2 border-t border-[var(--line)] grid grid-cols-1 sm:grid-cols-3 gap-2">
                              <select
                                value={draft.compId}
                                onChange={(e) =>
                                  setTenderBidDrafts((p) => ({
                                    ...p,
                                    [t.id]: { ...draft, compId: e.target.value },
                                  }))
                                }
                                className="px-2.5 py-1.5 rounded-lg bg-[var(--card)] border border-[var(--line)]"
                              >
                                {myOwnedAuthorizedCompanies.map((mc) => (
                                  <option key={mc.id} value={mc.id}>
                                    {mc.name}
                                  </option>
                                ))}
                              </select>
                              <input
                                type="number"
                                min={1}
                                max={t.budgetGBP}
                                value={draft.bid}
                                onChange={(e) =>
                                  setTenderBidDrafts((p) => ({
                                    ...p,
                                    [t.id]: { ...draft, bid: e.target.value },
                                  }))
                                }
                                placeholder="Lance £"
                                className="px-2.5 py-1.5 rounded-lg bg-[var(--card)] border border-[var(--line)] font-mono-num"
                              />
                              <button
                                type="button"
                                disabled={busy}
                                onClick={() => handleSubmitTenderBid(t.id)}
                                className="px-3 py-1.5 rounded-lg bg-amber-400 text-slate-950 font-bold"
                              >
                                Enviar Proposta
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
        </div>
      )}

      {/* IMÓVEIS, MORADIA, VENDA & ALUGUÉIS */}
      {sub === 'properties' && (() => {
        const myOwnedIds = me.ownedProperties || [];
        const myRentedListings = propertyRentals.filter((r) => r.tenantId === me.userId);
        const marketRentalListings = propertyRentals.filter(
          (r) => r.forRent && !r.tenantId && r.ownerId !== me.userId
        );
        const marketSaleListings = propertyRentals.filter(
          (r) => r.forSale && (r.salePriceGBP || 0) >= 100 && r.ownerId !== me.userId
        );
        const activeNationObj = getNation(me.nation);
        const nowTs = Date.now();

        return (
          <div className="space-y-6">
            {/* Cabeçalho + Residência Atual */}
            <div className="bg-[var(--card)] border border-[var(--line)] rounded-2xl p-5 space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div>
                  <h3 className="font-display text-lg font-bold text-white">
                    Casas, Moradia Oficial, Venda & Aluguéis
                  </h3>
                  <p className="text-xs text-[var(--ink-soft)]">
                    Compre, venda ou alugue imóveis de outros jogadores. Ao alugar ou clicar em <strong>Morar aqui</strong>, a casa torna-se sua residência oficial e ativa sua região nos Poderes.
                  </p>
                </div>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-3 text-xs">
                <div className="p-3.5 rounded-xl bg-[var(--paper)] border border-amber-400/35 flex items-center justify-between gap-3">
                  <div className="flex items-center gap-3 min-w-0">
                    <Home className="w-5 h-5 text-amber-300 shrink-0" />
                    <div className="min-w-0">
                      <div className="text-[11px] text-[var(--ink-soft)]">Minha Residência Oficial</div>
                      <div className="font-bold text-white truncate">
                        {me.residencePropertyName || 'Nenhuma residência selecionada'}
                      </div>
                      <div className="text-[11px] text-amber-200 mt-0.5">
                        Região ativa nos Poderes: <strong>{activeNationObj.name}</strong>
                      </div>
                    </div>
                  </div>
                </div>

                <div className="p-3.5 rounded-xl bg-[var(--paper)] border border-[var(--line)] flex items-center justify-between gap-3">
                  <div className="flex items-center gap-3 min-w-0">
                    <Banknote className="w-5 h-5 text-emerald-300 shrink-0" />
                    <div className="min-w-0">
                      <div className="text-[11px] text-[var(--ink-soft)]">Conta Bancária Principal para Vendas & Aluguéis</div>
                      <div className="font-bold text-white truncate">
                        {primaryBankAccount
                          ? `${primaryBankAccount.bankName} · ${primaryBankAccount.accountNumber}`
                          : 'Nenhuma conta principal definida'}
                      </div>
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => setSub('bank')}
                    className="px-3 py-1.5 rounded-lg bg-white/10 hover:bg-white/15 border border-[var(--line)] text-[11px] font-bold text-white whitespace-nowrap shrink-0"
                  >
                    {primaryBankAccount ? 'Gerenciar Banco' : 'Definir Conta'}
                  </button>
                </div>
              </div>
            </div>

            {/* Minhas Casas (Adquiridas e Alugadas) */}
            {(myOwnedIds.length > 0 || myRentedListings.length > 0) && (
              <div className="space-y-3">
                <h4 className="font-display text-base font-bold text-white">
                  Minhas Casas & Residências ({myOwnedIds.length + myRentedListings.length})
                </h4>
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  {myOwnedIds.map((pid) => {
                    const p = UK_PROPERTIES_CATALOG.find((item) => item.id === pid);
                    if (!p) return null;
                    const nat = getNation(p.nation);
                    const listing = propertyRentals.find(
                      (r) => r.ownerId === me.userId && r.propertyId === p.id
                    );
                    const isLivingHere = me.residencePropertyId === p.id;
                    const draftPrice =
                      rentPriceDrafts[p.id] ?? String(listing?.rentPriceGBP ?? 50);
                    const parsedPrice = Math.max(10, Math.round(Number(draftPrice) || 50));
                    const draftInterval =
                      rentIntervalDrafts[p.id] ?? String(listing?.rentIntervalDays ?? 20);
                    const parsedInterval = Math.max(
                      1,
                      Math.min(365, Math.round(Number(draftInterval) || 20))
                    );
                    const draftSalePrice =
                      salePriceDrafts[p.id] ?? String(listing?.salePriceGBP ?? p.priceGBP);
                    const parsedSalePrice = Math.max(100, Math.round(Number(draftSalePrice) || p.priceGBP));

                    const intervalDays = Math.max(1, listing?.rentIntervalDays || 20);
                    const lastCharged = listing?.lastRentChargedAt || listing?.rentedAt || 0;
                    const nextDueAt = lastCharged + intervalDays * 86_400_000;
                    const msRemaining = Math.max(0, nextDueAt - nowTs);
                    const daysRemaining = Math.ceil(msRemaining / 86_400_000);
                    const canChargeNow = Boolean(listing?.tenantId && msRemaining <= 0);

                    return (
                      <div
                        key={`own_${p.id}`}
                        className={`bg-[var(--card)] border rounded-2xl p-4 space-y-3 ${
                          isLivingHere ? 'border-amber-400/60' : 'border-[var(--line)]'
                        }`}
                      >
                        <div className="flex items-start justify-between gap-2">
                          <div>
                            <div className="text-[11px] font-semibold text-emerald-300">
                              Imóvel Próprio · {nat.name} · {p.tier}
                            </div>
                            <div className="font-bold text-sm text-white mt-0.5">{p.name}</div>
                            <div className="text-xs text-[var(--ink-soft)]">{p.location}</div>
                          </div>
                          {isLivingHere ? (
                            <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-[#D4AF37] text-[#071124] text-[11px] font-bold whitespace-nowrap shrink-0">
                              <CheckCircle2 className="w-3 h-3" />
                              <span>Residência Atual</span>
                            </span>
                          ) : (
                            <button
                              type="button"
                              disabled={busy}
                              onClick={() => handleMoveIntoProperty(p.id)}
                              className="px-3 py-1.5 rounded-lg bg-amber-400 hover:bg-amber-300 text-slate-950 text-xs font-bold whitespace-nowrap shrink-0"
                            >
                              Morar aqui
                            </button>
                          )}
                        </div>

                        {/* Bloco Independente de Aluguel */}
                        <div className="pt-3 border-t border-[var(--line)] space-y-2.5 text-xs">
                          <div className="flex items-center justify-between gap-2">
                            <span className="font-semibold text-[var(--ink-soft)]">Locação (Aluguel):</span>
                            <span className="font-bold text-white">
                              {listing?.tenantId
                                ? `Alugado por ${listing.tenantName}`
                                : listing?.forRent
                                ? `Anunciado (${formatGBP(listing.rentPriceGBP)} / ${intervalDays}d)`
                                : 'Não anunciado'}
                            </span>
                          </div>

                          <div className="flex flex-wrap items-center gap-2">
                            <label className="text-[11px] text-[var(--ink-soft)] shrink-0">
                              Valor (£):
                            </label>
                            <input
                              type="number"
                              min={10}
                              max={1000000}
                              value={draftPrice}
                              onChange={(e) =>
                                setRentPriceDrafts((prev) => ({ ...prev, [p.id]: e.target.value }))
                              }
                              className="w-24 px-2 py-1.5 rounded-lg bg-[var(--paper)] border border-[var(--line)] font-mono-num text-white text-xs"
                            />
                            <label className="text-[11px] text-[var(--ink-soft)] shrink-0">
                              Período (dias):
                            </label>
                            <input
                              type="number"
                              min={1}
                              max={365}
                              value={draftInterval}
                              onChange={(e) =>
                                setRentIntervalDrafts((prev) => ({ ...prev, [p.id]: e.target.value }))
                              }
                              className="w-16 px-2 py-1.5 rounded-lg bg-[var(--paper)] border border-[var(--line)] font-mono-num text-white text-xs"
                            />
                            <button
                              type="button"
                              disabled={busy}
                              onClick={() =>
                                handleManagePropertyRental(
                                  p.id,
                                  Boolean(listing?.forRent),
                                  parsedPrice,
                                  parsedInterval
                                )
                              }
                              className="px-2.5 py-1.5 rounded-lg bg-blue-600 hover:bg-blue-500 text-white text-[11px] font-bold whitespace-nowrap"
                            >
                              Salvar Aluguel
                            </button>
                            <button
                              type="button"
                              disabled={busy}
                              onClick={() =>
                                handleManagePropertyRental(
                                  p.id,
                                  !listing?.forRent,
                                  parsedPrice,
                                  parsedInterval
                                )
                              }
                              className={`px-2.5 py-1.5 rounded-lg text-[11px] font-bold whitespace-nowrap ${
                                listing?.forRent
                                  ? 'bg-rose-600/80 hover:bg-rose-600 text-white'
                                  : 'bg-emerald-600 hover:bg-emerald-500 text-white'
                              }`}
                            >
                              {listing?.forRent ? 'Remover do Aluguel' : 'Colocar para Alugar'}
                            </button>
                          </div>

                          {listing?.tenantId && (
                            <div className="p-2.5 rounded-xl bg-[var(--paper)] border border-sky-400/30 flex flex-wrap items-center justify-between gap-2">
                              <div className="text-[11px]">
                                {canChargeNow ? (
                                  <span className="inline-flex items-center gap-1 font-bold text-emerald-300">
                                    <CheckCircle2 className="w-3.5 h-3.5" />
                                    <span>Período de {intervalDays} dia(s) concluído! Cobrança liberada.</span>
                                  </span>
                                ) : (
                                  <span className="text-sky-200">
                                    Próxima cobrança em <strong className="font-mono-num text-white">{daysRemaining} dia(s)</strong> (ciclo {intervalDays}d)
                                  </span>
                                )}
                              </div>
                              <button
                                type="button"
                                disabled={busy || !canChargeNow}
                                onClick={() => handleChargePropertyRent(listing.id)}
                                className={`px-3 py-1.5 rounded-lg text-[11px] font-bold whitespace-nowrap ${
                                  canChargeNow
                                    ? 'bg-emerald-600 hover:bg-emerald-500 text-white'
                                    : 'bg-slate-700/70 text-slate-400 cursor-not-allowed'
                                }`}
                              >
                                Cobrar Aluguel ({formatGBP(listing.rentPriceGBP)})
                              </button>
                            </div>
                          )}
                        </div>

                        {/* Bloco Independente de Venda */}
                        <div className="pt-3 border-t border-[var(--line)] space-y-2 text-xs">
                          <div className="flex items-center justify-between gap-2">
                            <span className="font-semibold text-[var(--ink-soft)]">Venda Direta (Independente):</span>
                            <span className="font-bold text-white">
                              {listing?.forSale
                                ? `À venda por ${formatGBP(listing.salePriceGBP || parsedSalePrice)}`
                                : 'Não está à venda'}
                            </span>
                          </div>
                          <div className="flex flex-wrap items-center gap-2">
                            <label className="text-[11px] text-[var(--ink-soft)] shrink-0">
                              Preço (£):
                            </label>
                            <input
                              type="number"
                              min={100}
                              max={50000000}
                              value={draftSalePrice}
                              onChange={(e) =>
                                setSalePriceDrafts((prev) => ({ ...prev, [p.id]: e.target.value }))
                              }
                              className="w-28 px-2.5 py-1.5 rounded-lg bg-[var(--paper)] border border-[var(--line)] font-mono-num text-white text-xs"
                            />
                            <button
                              type="button"
                              disabled={busy}
                              onClick={() =>
                                handleManagePropertySale(
                                  p.id,
                                  Boolean(listing?.forSale),
                                  parsedSalePrice
                                )
                              }
                              className="px-2.5 py-1.5 rounded-lg bg-indigo-600 hover:bg-indigo-500 text-white text-[11px] font-bold whitespace-nowrap"
                            >
                              Salvar Preço
                            </button>
                            <button
                              type="button"
                              disabled={busy}
                              onClick={() =>
                                handleManagePropertySale(p.id, !listing?.forSale, parsedSalePrice)
                              }
                              className={`px-2.5 py-1.5 rounded-lg text-[11px] font-bold whitespace-nowrap ${
                                listing?.forSale
                                  ? 'bg-rose-600/80 hover:bg-rose-600 text-white'
                                  : 'bg-amber-500 hover:bg-amber-400 text-slate-950'
                              }`}
                            >
                              {listing?.forSale ? 'Retirar da Venda' : 'Colocar à Venda'}
                            </button>
                          </div>
                        </div>
                      </div>
                    );
                  })}

                  {myRentedListings.map((r) => {
                    const nat = getNation(r.nation);
                    const isLivingHere = me.residencePropertyId === r.id;
                    const intervalDays = Math.max(1, r.rentIntervalDays || 20);
                    const lastCharged = r.lastRentChargedAt || r.rentedAt || 0;
                    const daysLeft = Math.max(
                      0,
                      Math.ceil((lastCharged + intervalDays * 86_400_000 - nowTs) / 86_400_000)
                    );
                    return (
                      <div
                        key={`rent_${r.id}`}
                        className={`bg-[var(--card)] border rounded-2xl p-4 space-y-3 ${
                          isLivingHere ? 'border-amber-400/60' : 'border-[var(--line)]'
                        }`}
                      >
                        <div className="flex items-start justify-between gap-2">
                          <div>
                            <div className="text-[11px] font-semibold text-sky-300">
                              Casa Alugada · {nat.name} · Senhorio: {r.ownerName}
                            </div>
                            <div className="font-bold text-sm text-white mt-0.5">{r.propertyName}</div>
                            <div className="text-xs text-[var(--ink-soft)]">
                              {r.location} · Valor: <span className="font-mono-num text-emerald-300">{formatGBP(r.rentPriceGBP)}</span> / {intervalDays}d
                            </div>
                            <div className="text-[11px] text-sky-200 mt-0.5">
                              {daysLeft > 0
                                ? `Próxima cobrança liberada em ${daysLeft} dia(s)`
                                : 'Período vencido — sujeito a cobrança pelo proprietário'}
                            </div>
                          </div>
                          {isLivingHere ? (
                            <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-[#D4AF37] text-[#071124] text-[11px] font-bold whitespace-nowrap shrink-0">
                              <CheckCircle2 className="w-3 h-3" />
                              <span>Residência Atual</span>
                            </span>
                          ) : (
                            <button
                              type="button"
                              disabled={busy}
                              onClick={() => handleMoveIntoProperty(r.propertyId, r.id)}
                              className="px-3 py-1.5 rounded-lg bg-amber-400 hover:bg-amber-300 text-slate-950 text-xs font-bold whitespace-nowrap shrink-0"
                            >
                              Morar aqui
                            </button>
                          )}
                        </div>

                        <div className="pt-2 border-t border-[var(--line)] flex justify-end">
                          <button
                            type="button"
                            disabled={busy}
                            onClick={() => handleLeaveRentedProperty(r.id)}
                            className="px-3 py-1.5 rounded-lg border border-rose-400/40 text-rose-200 hover:bg-rose-500/15 text-[11px] font-bold whitespace-nowrap"
                          >
                            Encerrar Aluguel
                          </button>
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>
            )}

            {/* Casas à Venda por Jogadores */}
            <div className="space-y-3">
              <h4 className="font-display text-base font-bold text-white">
                Casas à Venda por Jogadores ({marketSaleListings.length})
              </h4>
              {marketSaleListings.length === 0 ? (
                <div className="p-4 rounded-2xl bg-[var(--card)] border border-[var(--line)] text-xs text-[var(--ink-soft)]">
                  Nenhum jogador anunciou imóveis para venda direta no momento.
                </div>
              ) : (
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
                  {marketSaleListings.map((r) => {
                    const nat = getNation(r.nation);
                    const alreadyOwned = myOwnedIds.includes(r.propertyId);
                    return (
                      <div key={`sale_${r.id}`} className="bg-[var(--card)] border border-amber-400/35 rounded-2xl p-4 space-y-3">
                        <div className="flex items-center justify-between gap-2 text-[11px]">
                          <span className="font-bold text-amber-300">{nat.name} · {r.tier}</span>
                          <span className="font-mono-num font-bold text-emerald-300">
                            {formatGBP(r.salePriceGBP || 0)}
                          </span>
                        </div>
                        <div>
                          <div className="font-bold text-sm text-white">{r.propertyName}</div>
                          <div className="text-xs text-[var(--ink-soft)]">{r.location}</div>
                          <div className="text-[11px] text-[var(--ink-soft)] mt-1">
                            Vendedor: <strong className="text-white">{r.ownerName}</strong>
                          </div>
                        </div>
                        <button
                          type="button"
                          disabled={busy || alreadyOwned}
                          onClick={() => handleBuyListedProperty(r.id)}
                          className="w-full py-2 rounded-xl bg-amber-500 hover:bg-amber-400 text-slate-950 text-xs font-bold whitespace-nowrap disabled:opacity-50"
                        >
                          {alreadyOwned
                            ? 'Você já possui este modelo'
                            : `Comprar Imóvel (${formatGBP(r.salePriceGBP || 0)})`}
                        </button>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>

            {/* Casas Disponíveis para Alugar (Mercado entre Jogadores) */}
            <div className="space-y-3">
              <h4 className="font-display text-base font-bold text-white">
                Casas Disponíveis para Alugar ({marketRentalListings.length})
              </h4>
              {marketRentalListings.length === 0 ? (
                <div className="p-4 rounded-2xl bg-[var(--card)] border border-[var(--line)] text-xs text-[var(--ink-soft)]">
                  Nenhum proprietário anunciou casas para aluguel no momento. Você também pode comprar um imóvel abaixo e anunciá-lo para aluguel.
                </div>
              ) : (
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
                  {marketRentalListings.map((r) => {
                    const nat = getNation(r.nation);
                    const intervalDays = Math.max(1, r.rentIntervalDays || 20);
                    return (
                      <div key={r.id} className="bg-[var(--card)] border border-[var(--line)] rounded-2xl p-4 space-y-3">
                        <div className="flex items-center justify-between gap-2 text-[11px]">
                          <span className="font-bold text-sky-300">{nat.name} · {r.tier}</span>
                          <span className="font-mono-num font-bold text-emerald-300">
                            {formatGBP(r.rentPriceGBP)} / {intervalDays}d
                          </span>
                        </div>
                        <div>
                          <div className="font-bold text-sm text-white">{r.propertyName}</div>
                          <div className="text-xs text-[var(--ink-soft)]">{r.location}</div>
                          <div className="text-[11px] text-[var(--ink-soft)] mt-1">
                            Proprietário: <strong className="text-white">{r.ownerName}</strong> · Ciclo: {intervalDays} dias
                          </div>
                        </div>
                        <button
                          type="button"
                          disabled={busy}
                          onClick={() => handleRentListedProperty(r.id)}
                          className="w-full py-2 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-bold whitespace-nowrap"
                        >
                          Alugar Casa ({formatGBP(r.rentPriceGBP)})
                        </button>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>

            {/* Catálogo para Compra */}
            <div className="space-y-3">
              <h4 className="font-display text-base font-bold text-white">
                Catálogo Imobiliário para Compra
              </h4>
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
                {UK_PROPERTIES_CATALOG.map((p) => {
                  const owned = myOwnedIds.includes(p.id);
                  const isLivingHere = me.residencePropertyId === p.id;
                  const nat = getNation(p.nation);
                  return (
                    <div key={p.id} className="bg-[var(--card)] border border-[var(--line)] rounded-2xl p-4 space-y-3">
                      <div className="flex items-center justify-between">
                        <span className="text-[11px] font-bold text-emerald-300">{nat.name} · {p.tier}</span>
                      </div>
                      <div>
                        <div className="font-bold text-sm text-white">{p.name}</div>
                        <div className="text-xs text-[var(--ink-soft)]">{p.location}</div>
                      </div>
                      {owned ? (
                        <div className="flex items-center gap-2">
                          <div className="flex-1 py-2 text-center rounded-xl bg-emerald-500/20 border border-emerald-400/40 text-emerald-200 text-xs font-bold">
                            Imóvel Adquirido
                          </div>
                          {!isLivingHere && (
                            <button
                              type="button"
                              disabled={busy}
                              onClick={() => handleMoveIntoProperty(p.id)}
                              className="px-3 py-2 rounded-xl bg-amber-400 hover:bg-amber-300 text-slate-950 text-xs font-bold whitespace-nowrap shrink-0"
                            >
                              Morar aqui
                            </button>
                          )}
                        </div>
                      ) : (
                        <button
                          type="button"
                          disabled={busy}
                          onClick={() => handleBuyProperty(p.id)}
                          className="w-full py-2 rounded-xl bg-[#012169] hover:bg-[#0B2358] text-white text-xs font-bold"
                        >
                          Comprar por {formatGBP(p.priceGBP)}
                        </button>
                      )}
                    </div>
                  );
                })}
              </div>
            </div>
          </div>
        );
      })()}

      {/* PARTIDOS POLÍTICOS, MESAS DIRETORAS & ALIANÇAS */}
      {sub === 'parties' && (
        <div className="space-y-4">
          <div className="bg-[var(--card)] border border-[var(--line)] rounded-2xl p-4 flex flex-wrap items-center justify-between gap-3 text-xs">
            <div>
              <div className="font-display text-base font-bold">
                Partidos da União & Partidos Regionais
              </div>
              <p className="text-[var(--ink-soft)] mt-0.5">
                Cidadãos iniciam como <strong>Sem Partido</strong>. Filie-se para eleger a Mesa Diretora (Presidente, Vice-Presidente e Secretário-Geral) e formar alianças entre partidos da União e Regionais.
              </p>
            </div>
            {me.party !== 'IND' && !me.isRoyalty && (
              <button
                type="button"
                disabled={busy}
                onClick={() => handleAffiliateParty('IND')}
                className="px-3.5 py-2 rounded-xl border border-rose-400/50 text-rose-200 font-bold"
              >
                Desfiliar-se (Sem Partido)
              </button>
            )}
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
            {UK_PARTIES.filter((p) => p.code !== 'IND').map((p) => {
              const members = citizens.filter((c) => c.party === p.code);
              const isMine = me.party === p.code;
              const rec = world.parties?.[p.code];
              const boardValid = Boolean(
                rec?.boardValid && rec?.presidentId && rec?.vicePresidentId && rec?.secretaryGeneralId
              );
              const election = rec?.boardElection;
              const isElectionOpen = election?.status === 'open';
              const isBoardOfficer =
                rec?.presidentId === me.userId ||
                rec?.vicePresidentId === me.userId ||
                rec?.secretaryGeneralId === me.userId;
              const complementaryParties = UK_PARTIES.filter(
                (other) =>
                  other.code !== 'IND' &&
                  other.code !== p.code &&
                  (p.scope === 'union' ? other.scope === 'regional' : p.scope === 'regional' ? other.scope === 'union' : false)
              );
              const targetAlliance =
                allianceTargetDrafts[p.code] || complementaryParties[0]?.code || '';

              return (
                <div key={p.code} className="bg-[var(--card)] border border-[var(--line)] rounded-2xl overflow-hidden flex flex-col">
                  <div className="p-4 text-white flex flex-wrap items-center justify-between gap-2" style={{ backgroundColor: p.color }}>
                    <div>
                      <div className="flex items-center gap-2 text-[11px] font-bold uppercase">
                        <span>{p.code}</span>
                        <span className="px-2 py-0.5 rounded bg-black/25">
                          {p.scope === 'union'
                            ? 'União (Reino Unido)'
                            : p.scope === 'regional'
                            ? `Regional · ${getNation(p.nationScope).name}`
                            : 'Sem Vinculação'}
                        </span>
                      </div>
                      <div className="font-display text-lg font-bold">{p.shortName}</div>
                    </div>

                    <div className="flex items-center gap-2">
                      <span className="font-mono-num text-xs font-bold bg-black/25 px-2.5 py-1 rounded-lg">
                        {members.length} filiado(s)
                      </span>
                      {!me.isRoyalty && p.code !== 'IND' && (
                        isMine ? (
                          <div className="flex items-center gap-1.5">
                            <span className="px-2.5 py-1 rounded-lg bg-white text-slate-950 text-[11px] font-bold">
                              Seu Partido
                            </span>
                            <button
                              type="button"
                              disabled={busy}
                              onClick={() => handleAffiliateParty('IND')}
                              className="px-2.5 py-1 rounded-lg bg-black/35 hover:bg-black/55 text-white text-[11px] font-bold"
                            >
                              Desfiliar-se
                            </button>
                          </div>
                        ) : (
                          <button
                            type="button"
                            disabled={busy}
                            onClick={() => handleAffiliateParty(p.code)}
                            className="px-3 py-1.5 rounded-lg bg-white/95 hover:bg-white text-slate-950 text-[11px] font-bold"
                          >
                            Filiar-se
                          </button>
                        )
                      )}
                    </div>
                  </div>

                  <div className="p-4 space-y-3 text-xs flex-1">
                    <div>
                      <div className="font-semibold text-sm">{p.name}</div>
                      <div className="text-[var(--ink-soft)]">Ideologia: {p.ideology}</div>
                    </div>

                    {p.code !== 'IND' && (
                      <>
                        {/* Mesa Diretora */}
                        <div className="p-3 rounded-xl bg-[var(--paper)] border border-[var(--line)] space-y-2">
                          <div className="flex items-center justify-between">
                            <span className="font-bold text-amber-300">Mesa Diretora</span>
                            <span className={`text-[10px] font-bold px-2 py-0.5 rounded ${boardValid ? 'bg-emerald-600 text-white' : 'bg-amber-500/20 text-amber-200'}`}>
                              {boardValid ? 'Regularizada' : 'Vacância / Pendente'}
                            </span>
                          </div>
                          <div className="grid grid-cols-3 gap-2 text-[11px]">
                            <div className="p-2 rounded-lg bg-[var(--card)]">
                              <div className="text-[var(--ink-soft)]">Presidente</div>
                              <div className="font-bold truncate">{rec?.presidentName || 'Vago'}</div>
                            </div>
                            <div className="p-2 rounded-lg bg-[var(--card)]">
                              <div className="text-[var(--ink-soft)]">Vice-Pres.</div>
                              <div className="font-bold truncate">{rec?.vicePresidentName || 'Vago'}</div>
                            </div>
                            <div className="p-2 rounded-lg bg-[var(--card)]">
                              <div className="text-[var(--ink-soft)]">Sec.-Geral</div>
                              <div className="font-bold truncate">{rec?.secretaryGeneralName || 'Vago'}</div>
                            </div>
                          </div>

                          {/* Open Board Election if not regular (minimum 3 members required) */}
                          {!boardValid && !isElectionOpen && isMine && (
                            members.length < 3 ? (
                              <div className="pt-2 border-t border-[var(--line)] text-[11px] text-amber-200 font-semibold">
                                Mínimo de 3 filiados para abrir eleição da Mesa Diretora ({members.length}/3 filiados atuais).
                              </div>
                            ) : (
                              <div className="pt-2 border-t border-[var(--line)] space-y-2">
                                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 items-center">
                                  <div className="flex items-center gap-2">
                                    <input
                                      type="number"
                                      min={2}
                                      max={1440}
                                      value={boardDurationDrafts[p.code] || '15'}
                                      onChange={(e) =>
                                        setBoardDurationDrafts((prev) => ({ ...prev, [p.code]: e.target.value }))
                                      }
                                      className="w-20 px-2 py-1 rounded-lg bg-[var(--card)] border border-[var(--line)] font-mono-num"
                                      title="Duração em minutos"
                                    />
                                    <span className="text-[11px] text-[var(--ink-soft)]">min (ou defina data/hora)</span>
                                  </div>
                                  <input
                                    type="datetime-local"
                                    value={boardEndAtDrafts[p.code] || ''}
                                    onChange={(e) =>
                                      setBoardEndAtDrafts((prev) => ({ ...prev, [p.code]: e.target.value }))
                                    }
                                    className="px-2.5 py-1 rounded-lg bg-[var(--card)] border border-[var(--line)] text-[11px] text-white"
                                  />
                                </div>
                                <button
                                  type="button"
                                  disabled={busy}
                                  onClick={() => handleOpenBoardElection(p.code)}
                                  className="w-full px-3 py-1.5 rounded-lg bg-[#012169] text-white font-bold"
                                >
                                  Abrir Eleição da Mesa Diretora
                                </button>
                              </div>
                            )
                          )}

                          {/* Active Board Election */}
                          {isElectionOpen && election && (
                            <div className="pt-2 border-t border-[var(--line)] space-y-2.5">
                              <div className="flex items-center justify-between text-[11px] text-emerald-300 font-bold">
                                <span>Eleição da Mesa em Andamento</span>
                                <span>
                                  Término: {new Date(election.endsAt).toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' })}
                                </span>
                              </div>

                              {(
                                [
                                  { role: 'president', label: 'Presidente' },
                                  { role: 'vicePresident', label: 'Vice-Presidente' },
                                  { role: 'secretaryGeneral', label: 'Secretário-Geral' },
                                ] as const
                              ).map(({ role, label }) => {
                                const cands = election.candidates?.[role] || [];
                                const myVote = election.votes?.[role]?.[me.userId];
                                return (
                                  <div key={role} className="p-2.5 rounded-lg bg-[var(--card)] border border-[var(--line)] space-y-1.5">
                                    <div className="flex items-center justify-between">
                                      <span className="font-bold">{label}</span>
                                      {isMine && !cands.some((c) => c.userId === me.userId) && (
                                        <button
                                          type="button"
                                          disabled={busy}
                                          onClick={() => handleCandidateBoard(p.code, role)}
                                          className="px-2 py-0.5 rounded bg-amber-400 text-slate-950 font-bold text-[10px]"
                                        >
                                          Candidatar-se
                                        </button>
                                      )}
                                    </div>
                                    {cands.length === 0 ? (
                                      <div className="text-[11px] text-[var(--ink-soft)]">Sem candidatos ainda.</div>
                                    ) : (
                                      <div className="flex flex-wrap gap-1.5">
                                        {cands.map((cand) => {
                                          const count = Object.values(election.votes?.[role] || {}).filter(
                                            (v) => v === cand.userId
                                          ).length;
                                          const selected = myVote === cand.userId;
                                          return (
                                            <button
                                              key={cand.userId}
                                              type="button"
                                              disabled={busy || !isMine}
                                              onClick={() => handleVoteBoard(p.code, role, cand.userId)}
                                              className={`px-2.5 py-1 rounded-lg border text-[11px] font-semibold ${
                                                selected
                                                  ? 'bg-emerald-600 text-white border-emerald-500'
                                                  : 'bg-[var(--paper)] border-[var(--line)] hover:border-amber-400'
                                              }`}
                                            >
                                              {cand.nome} ({count})
                                            </button>
                                          );
                                        })}
                                      </div>
                                    )}
                                  </div>
                                );
                              })}

                              {isMine && (
                                <button
                                  type="button"
                                  disabled={busy}
                                  onClick={() => handleCloseBoardElection(p.code)}
                                  className="w-full py-1.5 rounded-lg bg-rose-600 text-white font-bold"
                                >
                                  Encerrar & Proclamar Mesa Diretora
                                </button>
                              )}
                            </div>
                          )}
                        </div>

                        {/* Political Alliances (União <-> Regional) */}
                        <div className="p-3 rounded-xl bg-[var(--paper)] border border-[var(--line)] space-y-2">
                          <div className="font-bold text-sky-300">
                            Alianças Políticas ({p.scope === 'union' ? 'com Regionais' : 'com Partidos da União'})
                          </div>
                          {(rec?.alliances || []).length === 0 && (rec?.pendingAlliances || []).length === 0 ? (
                            <div className="text-[11px] text-[var(--ink-soft)]">Nenhuma aliança firmada ainda.</div>
                          ) : (
                            <div className="flex flex-wrap gap-1.5">
                              {(rec?.alliances || []).map((code) => (
                                <span
                                  key={code}
                                  className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-emerald-500/20 border border-emerald-400/40 text-emerald-200 text-[11px] font-bold"
                                >
                                  <CheckCircle2 className="w-3 h-3" />
                                  <span>Aliança com {getParty(code).shortName}</span>
                                </span>
                              ))}
                              {(rec?.pendingAlliances || []).map((code) => (
                                <span
                                  key={code}
                                  className="px-2 py-0.5 rounded bg-amber-500/20 border border-amber-400/40 text-amber-200 text-[11px]"
                                >
                                  Aguardando {getParty(code).shortName}
                                </span>
                              ))}
                            </div>
                          )}

                          {isMine && (isBoardOfficer || !boardValid) && complementaryParties.length > 0 && (
                            <div className="flex gap-2 pt-1">
                              <select
                                value={targetAlliance}
                                onChange={(e) =>
                                  setAllianceTargetDrafts((prev) => ({ ...prev, [p.code]: e.target.value }))
                                }
                                className="flex-1 px-2.5 py-1.5 rounded-lg bg-[var(--card)] border border-[var(--line)]"
                              >
                                {complementaryParties.map((cp) => (
                                  <option key={cp.code} value={cp.code}>
                                    {cp.shortName} ({cp.scope === 'union' ? 'União' : getNation(cp.nationScope).name})
                                  </option>
                                ))}
                              </select>
                              <button
                                type="button"
                                disabled={busy || !targetAlliance}
                                onClick={() => handleToggleAlliance(p.code, targetAlliance)}
                                className="px-3 py-1.5 rounded-lg bg-sky-600 text-white font-bold"
                              >
                                Apoiar / Alternar
                              </button>
                            </div>
                          )}
                        </div>
                      </>
                    )}

                    {members.length > 0 && (
                      <div className="pt-2 border-t border-[var(--line)] text-[11px] text-[var(--ink-soft)]">
                        Filiados: {members.map((m) => m.politicalName).join(', ')}
                      </div>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* CARTÓRIO PÚBLICO CIVIL & FAMÍLIA */}
      {sub === 'notary' && (() => {
        const fictionalPeopleList = world.fictionalPeople || [];
        const allRegistrySubjects = [
          ...citizens.map((c) => ({
            isFictional: false as const,
            userId: c.userId,
            politicalName: c.politicalName,
            gender: c.gender,
            familySurname: c.familySurname || '',
            ukIdNumber: c.ukIdNumber,
            nation: c.nation,
            constituency: c.constituency,
            createdAt: c.createdAt,
          })),
          ...fictionalPeopleList.map((f) => ({
            isFictional: true as const,
            userId: f.id,
            politicalName: f.name,
            gender: f.gender,
            familySurname: f.familySurname || '',
            ukIdNumber: `REG-${f.id.slice(-6).toUpperCase()}`,
            nation: 'england' as NationId,
            constituency: 'Registro Civil Britânico',
            createdAt: f.createdAt,
          })),
        ];

        const birthChild = allRegistrySubjects.find((c) => c.userId === birthChildUid);
        const birthP1 = allRegistrySubjects.find((c) => c.userId === birthParent1Uid);
        const birthP2 = allRegistrySubjects.find((c) => c.userId === birthParent2Uid);
        const p1EffectiveSurname = birthParent1NewSurname.trim() || birthP1?.familySurname || '';
        const p2EffectiveSurname = birthParent2NewSurname.trim() || birthP2?.familySurname || '';
        const combinedEffectiveSurname =
          p1EffectiveSurname && p2EffectiveSurname && p1EffectiveSurname !== p2EffectiveSurname
            ? `${p1EffectiveSurname} ${p2EffectiveSurname}`.slice(0, 40)
            : p1EffectiveSurname || p2EffectiveSurname;
        const effectiveInheritedSurname =
          birthInheritedSurname.trim() || birthChild?.familySurname || combinedEffectiveSurname || '';

        const birthPreview =
          birthChild && birthP1
            ? buildIntelligentBirthCertificateCopy({
                childName: birthChild.politicalName,
                childGender: birthChild.gender,
                childSurname: effectiveInheritedSurname,
                childUserId: birthChild.userId,
                childCreatedAt: birthChild.createdAt,
                birthDay: Number(birthDay) || 1,
                birthMonth,
                childUkIdNumber: birthChild.ukIdNumber,
                nationId: birthChild.nation,
                constituency: birthChild.constituency,
                parents: [
                  {
                    userId: birthP1.userId,
                    name: birthP1.politicalName,
                    gender: normalizeGender(birthP1.gender),
                    relationType: birthParent1Type,
                    familySurname: p1EffectiveSurname || undefined,
                  },
                  ...(birthP2
                    ? [
                        {
                          userId: birthP2.userId,
                          name: birthP2.politicalName,
                          gender: normalizeGender(birthP2.gender),
                          relationType: birthParent2Type,
                          familySurname: p2EffectiveSurname || undefined,
                        },
                      ]
                    : []),
                ],
                inheritedSurname: effectiveInheritedSurname || undefined,
              })
            : null;

        const canSubmitBirthCert =
          Boolean(birthChild && birthP1) &&
          (notaryAuth.canManage ||
            me.userId === birthParent1Uid ||
            me.userId === birthParent2Uid ||
            me.userId === birthChildUid);

        const activeNotaryFee =
          notType === 'procuracao'
            ? notaryFees.procuracaoGBP
            : notType === 'certidao' ||
              notType === 'identidade' ||
              notType === 'cidadania' ||
              notType === 'titulo_eleitoral' ||
              notType === 'passaporte'
            ? notaryFees.certidaoGBP
            : notType === 'contrato'
            ? notaryFees.contratoGBP
            : 0;

        const nonRoyaltyCitizensList = citizens.filter((c) => !c.isRoyalty);

        return (
          <div className="space-y-4">
            {/* Banner Institucional do Cartório Público */}
            <div className="bg-gradient-to-r from-[#0F234A] via-[#012169] to-[#16346B] border border-[#D4AF37]/35 rounded-2xl p-4 sm:p-5 text-white shadow-sm space-y-3">
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div>
                  <div className="inline-flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-wider text-[#D4AF37]">
                    <Landmark className="w-3.5 h-3.5" />
                    <span>Instituição Pública do Reino Unido · Não Empresarial</span>
                  </div>
                  <h2 className="font-display text-xl sm:text-2xl font-bold mt-0.5">
                    Cartório Público Civil & Registro de Família
                  </h2>
                  <p className="text-xs text-blue-100/85 mt-0.5">
                    Nomeações sob responsabilidade do Primeiro-Ministro ({notaryAuth.staff.length}/{INSTITUTION_CAPACITIES.notary} tabeliães). Todas as taxas são recolhidas ao Tesouro do Reino Unido.
                  </p>
                </div>

                <div className="flex flex-wrap gap-2 text-xs">
                  {notaryAuth.isHead && (
                    <span className="px-3 py-1.5 rounded-xl bg-[#D4AF37] text-[#071124] font-bold">
                      Você é o(a) Responsável pelo Cartório
                    </span>
                  )}
                  {!notaryAuth.isHead && notaryAuth.isStaff && (
                    <span className="px-3 py-1.5 rounded-xl bg-[#0B1C3D] border border-[#D4AF37]/40 text-[#D4AF37] font-bold">
                      Tabelião(ã) Público(a) Nomeado(a)
                    </span>
                  )}
                  {notaryAuth.isAdminFallback && (
                    <span className="px-3 py-1.5 rounded-xl bg-[#D4AF37]/20 border border-[#D4AF37]/50 text-[#E8C966] font-bold">
                      Administração em Exercício Automático (Cargo Vago)
                    </span>
                  )}
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 text-xs pt-1 border-t border-white/15">
                <div className="p-2.5 rounded-xl bg-black/25 border border-white/10">
                  <span className="text-[10px] uppercase tracking-wider text-blue-200/75 block">Responsável Atual</span>
                  <strong className="text-white">
                    {notaryAuth.hasAppointedStaff
                      ? `${notaryAuth.headName} (Nomeado pelo PM)`
                      : 'Administração do Jogo (Assume automaticamente enquanto vago)'}
                  </strong>
                </div>
                <div className="p-2.5 rounded-xl bg-black/25 border border-white/10">
                  <span className="text-[10px] uppercase tracking-wider text-blue-200/75 block">
                    Tabeliães / Funcionários Nomeados ({notaryAuth.staff.length}/{INSTITUTION_CAPACITIES.notary})
                  </span>
                  {notaryAuth.hasAppointedStaff ? (
                    <div className="flex flex-wrap gap-1.5 mt-1">
                      {notaryAuth.staff.map((s) => (
                        <span
                          key={s.userId}
                          className={`px-2 py-0.5 rounded text-[10px] font-bold ${
                            s.userId === notaryAuth.headId
                              ? 'bg-[#D4AF37] text-[#071124]'
                              : 'bg-white/15 text-white'
                          }`}
                        >
                          {s.nome} {s.userId === notaryAuth.headId ? '· Chefe' : ''}
                        </span>
                      ))}
                    </div>
                  ) : (
                    <span className="text-[#E8C966]">
                      Vagas abertas — aguardando nomeação pelo Primeiro-Ministro
                    </span>
                  )}
                </div>
              </div>
            </div>

            {/* Sub-abas do Cartório (Monocromático Marinho & Dourado) */}
            <div className="flex items-center gap-1.5 p-1.5 rounded-2xl bg-[#0D1D3A] border border-[#1E3560] overflow-x-auto no-scrollbar">
              <button
                type="button"
                onClick={() => setNotarySubTab('civil')}
                className={`px-3 py-1.5 rounded-xl text-xs font-bold whitespace-nowrap shrink-0 transition-colors border ${
                  notarySubTab === 'civil'
                    ? 'bg-[#D4AF37] text-[#071124] border-[#E8C966]'
                    : 'bg-transparent border-transparent text-slate-400 hover:text-white'
                }`}
              >
                Registros & Certidões
              </button>
              <button
                type="button"
                onClick={() => setNotarySubTab('gestao')}
                className={`px-3 py-1.5 rounded-xl text-xs font-bold whitespace-nowrap shrink-0 transition-colors border ${
                  notarySubTab === 'gestao'
                    ? 'bg-[#D4AF37] text-[#071124] border-[#E8C966]'
                    : 'bg-transparent border-transparent text-slate-400 hover:text-white'
                }`}
              >
                Tabeliães & Taxas (£)
              </button>
            </div>

            {notarySubTab === 'civil' && (
              <div className="space-y-5">
                {/* Seletor interno de Registros & Certidões */}
                <div className="flex items-center gap-2 border-b border-[var(--line)] pb-2 text-xs overflow-x-auto no-scrollbar">
                  <button
                    type="button"
                    onClick={() => setNotaryCivilSection('fam')}
                    className={`px-3 py-1.5 rounded-xl font-bold transition-colors whitespace-nowrap ${
                      notaryCivilSection === 'fam'
                        ? 'bg-[#012169] text-white border border-[#D4AF37]/40 shadow-xs'
                        : 'text-slate-400 hover:text-white'
                    }`}
                  >
                    Certidões Civis, Nascimento & Família
                  </button>
                  <button
                    type="button"
                    onClick={() => setNotaryCivilSection('atos')}
                    className={`px-3 py-1.5 rounded-xl font-bold transition-colors whitespace-nowrap ${
                      notaryCivilSection === 'atos'
                        ? 'bg-[#012169] text-white border border-[#D4AF37]/40 shadow-xs'
                        : 'text-slate-400 hover:text-white'
                    }`}
                  >
                    Atos, Identidade & Acervo Oficial ({notaryDocs.length})
                  </button>
                </div>

                {notaryCivilSection === 'fam' && (
                  <>
                {/* Sistema Inteligente de Certidão de Nascimento e Filiação */}
                <form
                  onSubmit={handleRegisterBirthCertificate}
                  className="bg-[var(--card)] border border-[#D4AF37]/35 rounded-2xl p-5 space-y-4 text-xs"
                >
                  <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[var(--line)] pb-3">
                    <div>
                      <div className="flex items-center gap-2">
                        <FileCheck2 className="w-4 h-4 text-[#D4AF37]" />
                        <h3 className="font-display text-lg font-bold">
                          Sistema Inteligente de Certidão de Nascimento & Filiação
                        </h3>
                      </div>
                      <p className="text-[var(--ink-soft)] mt-0.5">
                        Lê automaticamente o gênero do perfil do(a) filho(a) e dos responsáveis selecionados, aplica vínculo biológico ou adotivo e herda o sobrenome familiar.
                      </p>
                    </div>
                    <span className="px-3 py-1 rounded-xl bg-[#D4AF37]/15 border border-[#D4AF37]/40 text-[#D4AF37] font-bold font-mono-num">
                      Taxa: {formatGBP(notaryFees.birthCertGBP)}
                    </span>
                  </div>

                  <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
                    {/* Filho(a) */}
                    <div className="p-3.5 rounded-xl bg-[var(--paper)] border border-[var(--line)] space-y-2">
                      <div className="font-bold text-[#D4AF37] uppercase tracking-wider text-[10px]">
                        1. Filho(a) Registrado(a)
                      </div>
                      <select
                        required
                        value={birthChildUid}
                        onChange={(e) => {
                          setBirthChildUid(e.target.value);
                          const c = allRegistrySubjects.find((x) => x.userId === e.target.value);
                          if (c?.familySurname && !birthInheritedSurname) {
                            setBirthInheritedSurname(c.familySurname);
                          }
                        }}
                        className="w-full px-3 py-2 rounded-xl border border-[var(--line)] bg-[var(--card)]"
                      >
                        <option value="">Selecionar filho(a)...</option>
                        {citizens.map((c) => (
                          <option key={c.userId} value={c.userId}>
                            {c.politicalName} {c.familySurname ? `(${c.familySurname})` : ''} · {getGenderLabel(c.gender)}
                          </option>
                        ))}
                        {fictionalPeopleList.map((f) => (
                          <option key={f.id} value={f.id}>
                            {f.name} {f.familySurname ? `(${f.familySurname})` : ''} · {getGenderLabel(f.gender)}
                          </option>
                        ))}
                      </select>
                      {birthChild && (
                        <div className="text-[11px] text-blue-100/85">
                          Gênero: <strong className="text-white">{getGenderLabel(birthChild.gender)}</strong> · Sobrenome:{' '}
                          <strong>{birthChild.familySurname || 'Sem sobrenome'}</strong>
                        </div>
                      )}
                    </div>

                    {/* Responsável / Genitor 1 */}
                    <div className="p-3.5 rounded-xl bg-[var(--paper)] border border-[var(--line)] space-y-2">
                      <div className="font-bold text-[#D4AF37] uppercase tracking-wider text-[10px]">
                        2. Responsável / Genitor(a) 1 (Obrigatório)
                      </div>
                      <select
                        required
                        value={birthParent1Uid}
                        onChange={(e) => setBirthParent1Uid(e.target.value)}
                        className="w-full px-3 py-2 rounded-xl border border-[var(--line)] bg-[var(--card)]"
                      >
                        <option value="">Selecionar 1º responsável...</option>
                        {citizens
                          .filter((c) => c.userId !== birthChildUid && c.userId !== birthParent2Uid)
                          .map((c) => (
                            <option key={c.userId} value={c.userId}>
                              {c.politicalName} {c.familySurname ? `(${c.familySurname})` : ''} · {getGenderLabel(c.gender)}
                            </option>
                          ))}
                        {fictionalPeopleList
                          .filter((f) => f.id !== birthChildUid && f.id !== birthParent2Uid)
                          .map((f) => (
                            <option key={f.id} value={f.id}>
                              {f.name} {f.familySurname ? `(${f.familySurname})` : ''} · {getGenderLabel(f.gender)}
                            </option>
                          ))}
                      </select>
                      <select
                        value={birthParent1Type}
                        onChange={(e) => setBirthParent1Type(e.target.value as 'biologico' | 'adotivo')}
                        className="w-full px-3 py-2 rounded-xl border border-[var(--line)] bg-[var(--card)]"
                      >
                        <option value="biologico">Vínculo Biológico(a)</option>
                        <option value="adotivo">Vínculo Adotivo(a)</option>
                      </select>
                      {birthP1 && (
                        <>
                          <div className="text-[11px] text-[#E8C966]">
                            Papel na certidão: <strong>{formatParentRoleLabel(birthP1.gender, birthParent1Type)}</strong>
                          </div>
                          <input
                            type="text"
                            value={birthParent1NewSurname}
                            onChange={(e) => setBirthParent1NewSurname(e.target.value)}
                            placeholder={
                              birthP1.familySurname
                                ? `Sobrenome atual: ${birthP1.familySurname}`
                                : 'Definir sobrenome familiar deste responsável (opcional)'
                            }
                            className="w-full px-3 py-1.5 rounded-lg border border-[var(--line)] bg-[var(--card)] text-[11px]"
                          />
                        </>
                      )}
                    </div>

                    {/* Responsável / Genitor 2 */}
                    <div className="p-3.5 rounded-xl bg-[var(--paper)] border border-[var(--line)] space-y-2">
                      <div className="font-bold text-[#D4AF37] uppercase tracking-wider text-[10px]">
                        3. Responsável / Genitor(a) 2 (Opcional)
                      </div>
                      <select
                        value={birthParent2Uid}
                        onChange={(e) => setBirthParent2Uid(e.target.value)}
                        className="w-full px-3 py-2 rounded-xl border border-[var(--line)] bg-[var(--card)]"
                      >
                        <option value="">Apenas 1 responsável (não informar 2º)</option>
                        {citizens
                          .filter((c) => c.userId !== birthChildUid && c.userId !== birthParent1Uid)
                          .map((c) => (
                            <option key={c.userId} value={c.userId}>
                              {c.politicalName} {c.familySurname ? `(${c.familySurname})` : ''} · {getGenderLabel(c.gender)}
                            </option>
                          ))}
                        {fictionalPeopleList
                          .filter((f) => f.id !== birthChildUid && f.id !== birthParent1Uid)
                          .map((f) => (
                            <option key={f.id} value={f.id}>
                              {f.name} {f.familySurname ? `(${f.familySurname})` : ''} · {getGenderLabel(f.gender)}
                            </option>
                          ))}
                      </select>
                      {birthParent2Uid && (
                        <>
                          <select
                            value={birthParent2Type}
                            onChange={(e) => setBirthParent2Type(e.target.value as 'biologico' | 'adotivo')}
                            className="w-full px-3 py-2 rounded-xl border border-[var(--line)] bg-[var(--card)]"
                          >
                            <option value="biologico">Vínculo Biológico(a)</option>
                            <option value="adotivo">Vínculo Adotivo(a)</option>
                          </select>
                          {birthP2 && (
                            <>
                              <div className="text-[11px] text-[#E8C966]">
                                Papel na certidão: <strong>{formatParentRoleLabel(birthP2.gender, birthParent2Type)}</strong>
                              </div>
                              <input
                                type="text"
                                value={birthParent2NewSurname}
                                onChange={(e) => setBirthParent2NewSurname(e.target.value)}
                                placeholder={
                                  birthP2.familySurname
                                    ? `Sobrenome atual: ${birthP2.familySurname}`
                                    : 'Definir sobrenome familiar deste responsável (opcional)'
                                }
                                className="w-full px-3 py-1.5 rounded-lg border border-[var(--line)] bg-[var(--card)] text-[11px]"
                              />
                            </>
                          )}
                        </>
                      )}
                    </div>
                  </div>

                  {/* Data de Nascimento (Dia e Mês apenas — sem ano) */}
                  <div className="p-3.5 rounded-xl bg-[var(--paper)] border border-[var(--line)] space-y-2">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <span className="font-bold text-xs text-amber-300">
                        Data de Nascimento na Certidão (Dia e Mês)
                      </span>
                      <span className="text-[11px] text-[var(--ink-soft)]">
                        Apenas Dia e Mês (sem ano de nascimento)
                      </span>
                    </div>
                    <div className="grid grid-cols-2 gap-2.5">
                      <label className="block">
                        <span className="text-[11px] text-[var(--ink-soft)]">Dia</span>
                        <select
                          required
                          value={birthDay}
                          onChange={(e) => setBirthDay(e.target.value)}
                          className="mt-1 w-full px-3 py-2 rounded-xl border border-[var(--line)] bg-[var(--card)]"
                        >
                          {Array.from({ length: 31 }, (_, idx) => idx + 1).map((d) => (
                            <option key={d} value={String(d)}>
                              {d}
                            </option>
                          ))}
                        </select>
                      </label>
                      <label className="block">
                        <span className="text-[11px] text-[var(--ink-soft)]">Mês</span>
                        <select
                          required
                          value={birthMonth}
                          onChange={(e) => setBirthMonth(e.target.value)}
                          className="mt-1 w-full px-3 py-2 rounded-xl border border-[var(--line)] bg-[var(--card)]"
                        >
                          {BIRTH_MONTH_OPTIONS.map((m) => (
                            <option key={m} value={m}>
                              {m}
                            </option>
                          ))}
                        </select>
                      </label>
                    </div>
                  </div>

                  {/* Herança de Sobrenome Familiar */}
                  <div className="p-3.5 rounded-xl bg-[var(--paper)] border border-[var(--line)] space-y-2.5">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <span className="font-bold text-xs">Herança de Sobrenome Familiar do(a) Filho(a)</span>
                      <div className="flex flex-wrap gap-1.5">
                        {p1EffectiveSurname && (
                          <button
                            type="button"
                            onClick={() => setBirthInheritedSurname(p1EffectiveSurname)}
                            className="px-2.5 py-1 rounded-lg bg-emerald-500/15 border border-emerald-400/40 text-emerald-200 text-[11px] font-bold"
                          >
                            Herdar de {birthP1?.politicalName.split(' ')[0]} ({p1EffectiveSurname})
                          </button>
                        )}
                        {p2EffectiveSurname && (
                          <button
                            type="button"
                            onClick={() => setBirthInheritedSurname(p2EffectiveSurname)}
                            className="px-2.5 py-1 rounded-lg bg-sky-500/15 border border-sky-400/40 text-sky-200 text-[11px] font-bold"
                          >
                            Herdar de {birthP2?.politicalName.split(' ')[0]} ({p2EffectiveSurname})
                          </button>
                        )}
                        {p1EffectiveSurname && p2EffectiveSurname && p1EffectiveSurname !== p2EffectiveSurname && (
                          <button
                            type="button"
                            onClick={() =>
                              setBirthInheritedSurname(`${p1EffectiveSurname} ${p2EffectiveSurname}`.slice(0, 40))
                            }
                            className="px-2.5 py-1 rounded-lg bg-amber-400/20 border border-amber-400/40 text-amber-200 text-[11px] font-bold"
                          >
                            Combinar ({p1EffectiveSurname} {p2EffectiveSurname})
                          </button>
                        )}
                      </div>
                    </div>
                    <input
                      type="text"
                      value={birthInheritedSurname}
                      onChange={(e) => setBirthInheritedSurname(e.target.value)}
                      placeholder="Sobrenome familiar herdado/registrado para o(a) filho(a) (ex: Windsor, Lancaster)..."
                      className="w-full px-3 py-2 rounded-xl border border-[var(--line)] bg-[var(--card)]"
                    />
                  </div>

                  {/* Pré-visualização automática adaptada ao gênero */}
                  {birthPreview && (
                    <div className="p-3.5 rounded-xl bg-amber-500/10 border border-amber-400/40 space-y-1.5">
                      <div className="text-[10px] font-bold uppercase tracking-wider text-amber-300">
                        Pré-visualização da Certidão (Leitura Automática de Gênero)
                      </div>
                      <div className="font-bold text-white">{birthPreview.title}</div>
                      <p className="text-blue-100/90 leading-relaxed">{birthPreview.body}</p>
                    </div>
                  )}

                  {!canSubmitBirthCert && birthChild && birthP1 && (
                    <div className="p-3 rounded-xl bg-rose-500/15 border border-rose-400/40 text-rose-200">
                      Somente o(a) Tabelião(ã)/Responsável do Cartório, o Administrador (quando vago) ou um dos genitores/registrado pode emitir esta certidão.
                    </div>
                  )}

                  <button
                    type="submit"
                    disabled={busy || !canSubmitBirthCert}
                    className="w-full py-2.5 px-4 rounded-xl bg-amber-400 hover:bg-amber-300 text-slate-950 font-bold disabled:opacity-50"
                  >
                    Emitir Certidão de Nascimento & Registrar Filiação ({formatGBP(notaryFees.birthCertGBP)})
                  </button>
                </form>

                <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
                  {/* Sobrenome Familiar, Casamento & Irmandade */}
                  <div className="lg:col-span-6 space-y-4">
                    <form onSubmit={handleSaveSurname} className="bg-[var(--card)] border border-[var(--line)] rounded-2xl p-5 space-y-3">
                      <div className="flex items-center justify-between gap-2">
                        <div className="flex items-center gap-2">
                          <Heart className="w-4 h-4 text-rose-400" />
                          <h3 className="font-display text-lg font-bold">Sobrenome Familiar & Estado Civil</h3>
                        </div>
                        <span className="text-[11px] font-mono-num text-amber-300 font-bold">
                          Taxa: {formatGBP(notaryFees.surnameGBP)}
                        </span>
                      </div>
                      <div className="text-xs text-[var(--ink-soft)]">
                        Sobrenome atual: <strong>{me.familySurname || 'Não registrado'}</strong> · Estado civil:{' '}
                        <strong>{getGenderedMaritalStatus(me.maritalStatus, me.gender, me.spouseName)}</strong>
                      </div>
                      <div className="flex gap-2">
                        <input
                          type="text"
                          required
                          value={surnameInput}
                          onChange={(e) => setSurnameInput(e.target.value)}
                          placeholder="Ex: Windsor, Almeida, Lancaster..."
                          className="flex-1 px-3 py-2 rounded-xl border border-[var(--line)] bg-[var(--paper)] text-xs"
                        />
                        <button type="submit" disabled={busy} className="px-4 py-2 rounded-xl bg-[#012169] text-white text-xs font-bold">
                          Averbar ({formatGBP(notaryFees.surnameGBP)})
                        </button>
                      </div>
                    </form>

                    {/* Pending Marriage Proposals */}
                    {(me.marriageProposals || []).length > 0 && (
                      <div className="bg-rose-500/15 border border-rose-400/40 rounded-2xl p-4 space-y-2.5 text-xs">
                        <div className="font-bold text-rose-200">
                          Pedidos de Casamento Civil Recebidos ({(me.marriageProposals || []).length}) · Taxa: {formatGBP(notaryFees.marriageGBP)}
                        </div>
                        {(me.marriageProposals || []).map((prop) => (
                          <div key={prop.id} className="p-3 rounded-xl bg-[var(--card)] border border-[var(--line)] space-y-2">
                            <div>
                              <strong>{prop.fromName}</strong>
                              {prop.fromSurname ? ` (${prop.fromSurname})` : ''} convidou você para casamento civil igualitário.
                            </div>
                            <div className="flex flex-wrap gap-2">
                              <button
                                type="button"
                                disabled={busy}
                                onClick={() => handleRespondMarriage(prop.id, true, true)}
                                className="px-3 py-1.5 rounded-lg bg-emerald-600 text-white font-bold"
                              >
                                Aceitar c/ Sobrenome do Cônjuge
                              </button>
                              <button
                                type="button"
                                disabled={busy}
                                onClick={() => handleRespondMarriage(prop.id, true, false)}
                                className="px-3 py-1.5 rounded-lg bg-sky-600 text-white font-bold"
                              >
                                Aceitar Mantendo Sobrenome
                              </button>
                              <button
                                type="button"
                                disabled={busy}
                                onClick={() => handleRespondMarriage(prop.id, false, false)}
                                className="px-3 py-1.5 rounded-lg bg-rose-600 text-white font-bold"
                              >
                                Recusar
                              </button>
                            </div>
                          </div>
                        ))}
                      </div>
                    )}

                    {me.maritalStatus === 'casado' ? (
                      <div className="bg-[var(--card)] border border-[var(--line)] rounded-2xl p-5 space-y-3 text-xs">
                        <div className="flex items-center justify-between gap-2">
                          <div className="font-bold text-sm">Certidão de Casamento Civil</div>
                          <span className="text-[11px] font-mono-num text-rose-300 font-bold">
                            Divórcio: {formatGBP(notaryFees.divorceGBP)}
                          </span>
                        </div>
                        <p className="text-[var(--ink-soft)]">
                          Estado civil: <strong>{getGenderedMaritalStatus(me.maritalStatus, me.gender, me.spouseName)}</strong>.
                        </p>
                        <div className="flex flex-wrap gap-2">
                          <button
                            type="button"
                            onClick={() =>
                              setCertPreview({
                                title: 'Certidão de Casamento Civil',
                                protocol: `CAS-${me.userId.slice(0, 6).toUpperCase()}`,
                                issuedAt: Date.now(),
                                parties: `${me.politicalName} & ${me.spouseName || 'Cônjuge'}`,
                                body: `Certificamos que ${me.politicalName} encontra-se oficialmente ${getGenderedMaritalStatus(
                                  me.maritalStatus,
                                  me.gender,
                                  me.spouseName
                                )} perante o Cartório Público do Reino Unido.`,
                              })
                            }
                            className="px-4 py-2 rounded-xl bg-amber-400 text-slate-950 font-bold"
                          >
                            Visualizar Certidão
                          </button>
                          <button
                            type="button"
                            disabled={busy}
                            onClick={handleDivorce}
                            className="px-4 py-2 rounded-xl bg-rose-600 text-white font-bold"
                          >
                            Averbar Divórcio ({formatGBP(notaryFees.divorceGBP)})
                          </button>
                        </div>
                      </div>
                    ) : (
                      <form onSubmit={handleProposeMarriage} className="bg-[var(--card)] border border-[var(--line)] rounded-2xl p-5 space-y-3 text-xs">
                        <div className="flex items-center justify-between gap-2">
                          <h3 className="font-display text-base font-bold">Casamento Civil Igualitário</h3>
                          <span className="text-[11px] font-mono-num text-rose-300 font-bold">
                            Taxa na celebração: {formatGBP(notaryFees.marriageGBP)}
                          </span>
                        </div>
                        <select
                          required
                          value={marriageTargetUid}
                          onChange={(e) => setMarriageTargetUid(e.target.value)}
                          className="w-full px-3 py-2 rounded-xl border border-[var(--line)] bg-[var(--paper)]"
                        >
                          <option value="">Selecionar cônjuge...</option>
                          {citizens
                            .filter((c) => c.userId !== me.userId && c.maritalStatus !== 'casado')
                            .map((c) => (
                              <option key={c.userId} value={c.userId}>
                                {c.politicalName} {c.familySurname ? `(${c.familySurname})` : ''}
                              </option>
                            ))}
                        </select>
                        <button type="submit" disabled={busy || !marriageTargetUid} className="w-full py-2.5 rounded-xl bg-rose-600 text-white font-bold">
                          Enviar Pedido de Casamento Civil
                        </button>
                      </form>
                    )}

                    {/* Pending Sibling Requests */}
                    {(me.siblingRequests || []).length > 0 && (
                      <div className="bg-sky-500/15 border border-sky-400/40 rounded-2xl p-4 space-y-2.5 text-xs">
                        <div className="font-bold text-sky-200">
                          Pedidos de Irmandade Recebidos ({(me.siblingRequests || []).length}) · Taxa: {formatGBP(notaryFees.siblingGBP)}
                        </div>
                        {(me.siblingRequests || []).map((req) => (
                          <div key={req.id} className="p-3 rounded-xl bg-[var(--card)] border border-[var(--line)] flex flex-wrap items-center justify-between gap-2">
                            <span>
                              <strong>{req.fromName}</strong>
                              {req.fromSurname ? ` (${req.fromSurname})` : ''} solicitou registro de irmandade civil.
                            </span>
                            <div className="flex gap-2">
                              <button
                                type="button"
                                disabled={busy}
                                onClick={() => handleRespondSibling(req.id, true)}
                                className="px-3 py-1 rounded-lg bg-emerald-600 text-white font-bold"
                              >
                                Aceitar ({formatGBP(notaryFees.siblingGBP)})
                              </button>
                              <button
                                type="button"
                                disabled={busy}
                                onClick={() => handleRespondSibling(req.id, false)}
                                className="px-3 py-1 rounded-lg bg-rose-600 text-white font-bold"
                              >
                                Recusar
                              </button>
                            </div>
                          </div>
                        ))}
                      </div>
                    )}

                    {/* Direct Sibling Link Request */}
                    <form onSubmit={handleRequestSibling} className="bg-[var(--card)] border border-[var(--line)] rounded-2xl p-5 space-y-3 text-xs">
                      <div className="flex items-center justify-between gap-2">
                        <h3 className="font-display text-base font-bold">Reconhecimento de Irmandade</h3>
                        <span className="text-[11px] font-mono-num text-sky-300 font-bold">
                          Taxa: {formatGBP(notaryFees.siblingGBP)}
                        </span>
                      </div>
                      <select
                        required
                        value={siblingTargetUid}
                        onChange={(e) => setSiblingTargetUid(e.target.value)}
                        className="w-full px-3 py-2 rounded-xl border border-[var(--line)] bg-[var(--paper)]"
                      >
                        <option value="">Selecionar irmão(ã)...</option>
                        {citizens
                          .filter((c) => c.userId !== me.userId)
                          .map((c) => (
                            <option key={c.userId} value={c.userId}>
                              {c.politicalName} {c.familySurname ? `(${c.familySurname})` : ''}
                            </option>
                          ))}
                      </select>
                      <button type="submit" disabled={busy || !siblingTargetUid} className="w-full py-2.5 rounded-xl bg-sky-700 text-white font-bold">
                        Enviar Pedido de Irmandade
                      </button>
                    </form>
                  </div>

                  {/* Filiação Direta & Árvore Familiar */}
                  <div className="lg:col-span-6 space-y-4">
                    <form onSubmit={handleRegisterFiliation} className="bg-[var(--card)] border border-[var(--line)] rounded-2xl p-5 space-y-3 text-xs">
                      <div className="flex items-center justify-between gap-2">
                        <h3 className="font-display text-lg font-bold">Averbação Rápida de Filiação</h3>
                        <span className="text-[11px] font-mono-num text-amber-300 font-bold">
                          Taxa: {formatGBP(notaryFees.birthCertGBP)}
                        </span>
                      </div>
                      <select
                        required
                        value={filiationTargetUid}
                        onChange={(e) => setFiliationTargetUid(e.target.value)}
                        className="w-full px-3 py-2 rounded-xl border border-[var(--line)] bg-[var(--paper)]"
                      >
                        <option value="">Selecionar familiar...</option>
                        {citizens
                          .filter((c) => c.userId !== me.userId)
                          .map((c) => (
                            <option key={c.userId} value={c.userId}>
                              {c.politicalName} {c.familySurname ? `(${c.familySurname})` : ''}
                            </option>
                          ))}
                        {fictionalPeopleList.map((f) => (
                          <option key={f.id} value={f.id}>
                            {f.name} {f.familySurname ? `(${f.familySurname})` : ''}
                          </option>
                        ))}
                      </select>
                      <div className="grid grid-cols-2 gap-2">
                        <select
                          value={filiationType}
                          onChange={(e) => setFiliationType(e.target.value as 'biologico' | 'adotivo' | 'afetivo')}
                          className="px-3 py-2 rounded-xl border border-[var(--line)] bg-[var(--paper)]"
                        >
                          <option value="biologico">Biológica</option>
                          <option value="adotivo">Adotiva</option>
                          <option value="afetivo">Socioafetiva</option>
                        </select>
                        <select
                          value={filiationRole}
                          onChange={(e) => setFiliationRole(e.target.value as 'filho' | 'pai_mae')}
                          className="px-3 py-2 rounded-xl border border-[var(--line)] bg-[var(--paper)]"
                        >
                          <option value="filho">Esta pessoa é meu filho / minha filha</option>
                          <option value="pai_mae">Esta pessoa é meu pai / minha mãe</option>
                        </select>
                      </div>
                      <label className="flex items-center gap-2 cursor-pointer">
                        <input
                          type="checkbox"
                          checked={filiationInheritSurname}
                          onChange={(e) => setFiliationInheritSurname(e.target.checked)}
                        />
                        <span>Herdar / compartilhar sobrenome de família no registro</span>
                      </label>
                      <button type="submit" disabled={busy || !filiationTargetUid} className="w-full py-2.5 rounded-xl bg-[#012169] text-white font-bold">
                        Averbar Filiação Civil ({formatGBP(notaryFees.birthCertGBP)})
                      </button>
                    </form>

                    <div className="bg-[var(--card)] border border-[var(--line)] rounded-2xl p-5 space-y-2.5 text-xs">
                      <h3 className="font-display text-base font-bold">
                        Minha Árvore & Vínculos Familiares ({(me.familyLinks || []).length})
                      </h3>
                      {(me.familyLinks || []).length === 0 ? (
                        <p className="text-[var(--ink-soft)]">Nenhum vínculo familiar registrado ainda.</p>
                      ) : (
                        <div className="space-y-2">
                          {(me.familyLinks || []).map((link) => {
                            const roleLabel = resolveFamilyRoleLabel(
                              link,
                              me,
                              citizens,
                              fictionalPeopleList,
                              notaryDocs
                            );
                            return (
                              <div key={link.id} className="p-3 rounded-xl bg-[var(--paper)] border border-[var(--line)] flex items-center justify-between gap-2">
                                <div>
                                  <div className="font-bold">{link.targetName}</div>
                                  <div className="text-[11px] text-[var(--ink-soft)]">
                                    {roleLabel} · Vínculo {link.type}
                                    {link.adoptedSurname ? ` · Sobrenome: ${link.adoptedSurname}` : ''}
                                  </div>
                                </div>
                                <button
                                  type="button"
                                  onClick={() =>
                                    setCertPreview({
                                      title: `Certidão de ${
                                        link.relation === 'irmao' ? 'Irmandade' : 'Nascimento & Filiação'
                                      }`,
                                      protocol: `REG-${link.id.slice(-6).toUpperCase()}`,
                                      issuedAt: link.createdAt,
                                      parties: `${me.politicalName} · ${link.targetName}`,
                                      body: `Averbação oficial de vínculo familiar (${roleLabel}, modalidade ${link.type}) entre ${me.politicalName} e ${link.targetName}${
                                        link.adoptedSurname ? `, com sobrenome familiar ${link.adoptedSurname}` : ''
                                      }.`,
                                    })
                                  }
                                  className="px-2.5 py-1 rounded-lg bg-amber-400/20 border border-amber-400/40 text-amber-200 text-[10px] font-bold shrink-0"
                                >
                                  Certidão
                                </button>
                              </div>
                            );
                          })}
                        </div>
                      )}
                    </div>
                  </div>
                </div>
                </>
              )}

              {notaryCivilSection === 'atos' && (
                <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
                <form onSubmit={handleCreateNotary} className="lg:col-span-5 bg-[var(--card)] border border-[var(--line)] rounded-2xl p-5 space-y-3 h-fit">
                  <div className="flex items-center justify-between gap-2">
                    <h3 className="font-display text-lg font-bold">Solicitar / Lavrar Documento</h3>
                    <span className="text-xs font-mono-num text-amber-300 font-bold">
                      Taxa: {formatGBP(activeNotaryFee)}
                    </span>
                  </div>
                  <p className="text-[11px] text-[var(--ink-soft)] leading-relaxed">
                    Todo documento lavrado no Cartório Real recebe numeração da Chancelaria da Coroa e permanece com status{' '}
                    <strong className="text-amber-200">Aguardando Assinatura Real</strong> até a assinatura oficial da Monarca.
                  </p>
                  <select
                    value={notType}
                    onChange={(e) => {
                      const nextType = e.target.value as NotaryDocument['type'];
                      setNotType(nextType);
                      const targetCit = citizens.find((x) => x.userId === (notHolderUid || me.userId)) || me;
                      if (nextType === 'identidade') {
                        setNotTitle(`Documento Oficial de Identidade Britânica · ${targetCit.politicalName}`);
                        setNotParties(targetCit.politicalName);
                        setNotBody(
                          `Solicitação formal de emissão de Cédula Oficial de Identidade do Reino Unido perante a Chancelaria da Coroa para ${targetCit.politicalName}, domiciliado(a) em ${getNation(targetCit.nation).name} (${targetCit.constituency}).`
                        );
                      } else if (nextType === 'cidadania') {
                        setNotTitle(`Certidão de Cidadania Britânica · ${targetCit.politicalName}`);
                        setNotParties(targetCit.politicalName);
                        setNotBody(
                          `Certidão solene de cidadania plena e nacionalidade britânica registrada nos arquivos da Chancelaria da Coroa para ${targetCit.politicalName} (${getNation(targetCit.nation).name}).`
                        );
                      } else if (nextType === 'titulo_eleitoral') {
                        setNotTitle(`Título Eleitoral do Reino Unido · ${targetCit.politicalName}`);
                        setNotParties(targetCit.politicalName);
                        setNotBody(
                          `Habilitação oficial de eleitor(a) perante a Comissão Eleitoral e a Chancelaria da Coroa, vinculada ao distrito eleitoral de ${targetCit.constituency} (${getNation(targetCit.nation).name}).`
                        );
                      } else if (nextType === 'passaporte') {
                        setNotTitle(`Passaporte Britânico Oficial · ${targetCit.politicalName}`);
                        setNotParties(targetCit.politicalName);
                        setNotBody(
                          `Solicitação de Passaporte Oficial de Sua Majestade para ${targetCit.politicalName}, cidadão(ã) de ${getNation(targetCit.nation).name}, válido para deslocamentos e representações oficiais.`
                        );
                      }
                    }}
                    className="w-full px-3 py-2 rounded-xl border border-[var(--line)] bg-[var(--paper)] text-xs"
                  >
                    <option value="identidade">Documento Oficial de Identidade ({formatGBP(notaryFees.certidaoGBP)})</option>
                    <option value="cidadania">Certidão de Cidadania Britânica ({formatGBP(notaryFees.certidaoGBP)})</option>
                    <option value="titulo_eleitoral">Título Eleitoral do Reino Unido ({formatGBP(notaryFees.certidaoGBP)})</option>
                    <option value="passaporte">Passaporte Britânico Oficial ({formatGBP(notaryFees.certidaoGBP)})</option>
                    <option value="procuracao">Procuração Pública ({formatGBP(notaryFees.procuracaoGBP)})</option>
                    <option value="certidao">Certidão Oficial Avulsa ({formatGBP(notaryFees.certidaoGBP)})</option>
                    <option value="contrato">Contrato Civil / Escritura Pública ({formatGBP(notaryFees.contratoGBP)})</option>
                  </select>
                  {(notType === 'identidade' ||
                    notType === 'cidadania' ||
                    notType === 'titulo_eleitoral' ||
                    notType === 'passaporte') &&
                    notaryAuth.canManage && (
                      <label className="block">
                        <span className="text-[11px] text-[var(--ink-soft)] block mb-1">
                          Titular do Documento Oficial
                        </span>
                        <select
                          value={notHolderUid}
                          onChange={(e) => {
                            const uid = e.target.value;
                            setNotHolderUid(uid);
                            const c = citizens.find((x) => x.userId === uid);
                            if (c) setNotParties(c.politicalName);
                          }}
                          className="w-full px-3 py-2 rounded-xl border border-[var(--line)] bg-[var(--paper)] text-xs"
                        >
                          {citizens
                            .filter((c) => !c.isRoyalty || c.userId === me.userId)
                            .map((c) => (
                              <option key={c.userId} value={c.userId}>
                                {c.politicalName} ({getNation(c.nation).name})
                              </option>
                            ))}
                        </select>
                      </label>
                    )}
                  {(notType === 'procuracao' || notType === 'certidao' || notType === 'contrato') && (
                    <select
                      value={notTargetUid}
                      onChange={(e) => {
                        setNotTargetUid(e.target.value);
                        const c = citizens.find((x) => x.userId === e.target.value);
                        if (c) setNotParties(`${me.politicalName} & ${c.politicalName}`);
                      }}
                      className="w-full px-3 py-2 rounded-xl border border-[var(--line)] bg-[var(--paper)] text-xs"
                    >
                      <option value="">Vincular ao perfil de outro cidadão (opcional)...</option>
                      {citizens
                        .filter((c) => c.userId !== me.userId)
                        .map((c) => (
                          <option key={c.userId} value={c.userId}>
                            {c.politicalName} {c.familySurname ? `(${c.familySurname})` : ''}
                          </option>
                        ))}
                    </select>
                  )}
                  <input
                    type="text"
                    required
                    value={notTitle}
                    onChange={(e) => setNotTitle(e.target.value)}
                    placeholder="Título do documento"
                    className="w-full px-3 py-2 rounded-xl border border-[var(--line)] bg-[var(--paper)] text-xs"
                  />
                  <input
                    type="text"
                    required
                    value={notParties}
                    onChange={(e) => setNotParties(e.target.value)}
                    placeholder="Partes envolvidas"
                    className="w-full px-3 py-2 rounded-xl border border-[var(--line)] bg-[var(--paper)] text-xs"
                  />
                  <textarea
                    rows={3}
                    required
                    value={notBody}
                    onChange={(e) => setNotBody(e.target.value)}
                    placeholder="Termos, qualificação civil e cláusulas..."
                    className="w-full px-3 py-2 rounded-xl border border-[var(--line)] bg-[var(--paper)] text-xs"
                  />
                  <AttachmentPicker
                    compact
                    docUrl={notDocUrl}
                    pdfName={notPdfName}
                    pdfDataUrl={notPdfDataUrl}
                    onChangeDocUrl={setNotDocUrl}
                    onChangePdf={(name, data) => {
                      setNotPdfName(name);
                      setNotPdfDataUrl(data);
                    }}
                    onError={onNotify}
                  />
                  <button type="submit" disabled={busy} className="w-full py-2.5 rounded-xl bg-[#012169] text-white text-xs font-bold">
                    Protocolar no Cartório Real ({formatGBP(activeNotaryFee)})
                  </button>
                </form>

                <div className="lg:col-span-7 bg-[var(--card)] border border-[var(--line)] rounded-2xl p-5 space-y-3">
                  <h3 className="font-display text-lg font-bold">Atos & Certidões Lavradas ({notaryDocs.length})</h3>
                  {notaryDocs.length === 0 ? (
                    <p className="text-xs text-[var(--ink-soft)]">Nenhum documento lavrado ainda.</p>
                  ) : (
                    <div className="space-y-2.5 max-h-[32rem] overflow-y-auto">
                      {notaryDocs.map((d) => {
                        let displayBody = d.body;
                        let displayParties = d.parties;
                        let birthDayMonthLabel: string | null = null;
                        let displayFiliation: string | null = null;
                        let birthRows: { label: string; value: string; fullWidth?: boolean }[] | null = null;
                        if (d.type === 'nascimento' && d.birthDetails) {
                          const targetChild = citizens.find((c) => c.userId === d.birthDetails!.childUserId);
                          const ficChild = !targetChild
                            ? fictionalPeopleList.find((f) => f.id === d.birthDetails!.childUserId)
                            : undefined;
                          const liveParents = d.birthDetails.parents.map((p) => {
                            const liveP = citizens.find((c) => c.userId === p.userId);
                            const ficP = !liveP ? fictionalPeopleList.find((f) => f.id === p.userId) : undefined;
                            return {
                              ...p,
                              name: liveP?.politicalName || ficP?.name || p.name,
                              gender: normalizeGender(liveP?.gender || ficP?.gender || p.gender),
                              familySurname: liveP?.familySurname || ficP?.familySurname || p.familySurname,
                            };
                          });
                          const childName = targetChild?.politicalName || ficChild?.name || d.birthDetails.childName;
                          const childSurname =
                            targetChild?.familySurname ||
                            ficChild?.familySurname ||
                            d.birthDetails.inheritedSurname;
                          const childFullName = `${childName}${childSurname ? ` ${childSurname}` : ''}`;
                          const childGender = targetChild?.gender || ficChild?.gender || d.birthDetails.childGender;
                          const childNation = getNation(targetChild?.nation || 'england');
                          const childPlace =
                            targetChild?.constituency || (targetChild ? childNation.capital : 'Londres');
                          const dyn = buildIntelligentBirthCertificateCopy({
                            childName,
                            childGender,
                            childSurname,
                            childUserId: targetChild?.userId || d.birthDetails.childUserId,
                            childCreatedAt: targetChild?.createdAt || ficChild?.createdAt || d.createdAt,
                            birthDay: d.birthDetails.birthDay,
                            birthMonth: d.birthDetails.birthMonth,
                            birthDayMonth: d.birthDetails.birthDayMonth,
                            childUkIdNumber: targetChild?.ukIdNumber,
                            nationId: targetChild?.nation || 'england',
                            constituency: childPlace,
                            parents: liveParents,
                            inheritedSurname: childSurname,
                          });
                          displayBody =
                            'Certificamos que o presente documento é uma cópia fiel e autêntica do assento oficial de nascimento lavrado nos livros de Registro Civil do Cartório Público do Reino Unido, devidamente averbado nos arquivos da Coroa e validado para todos os efeitos civis e legais no território do Reino Unido da Grã-Bretanha e Irlanda do Norte.';
                          displayParties = dyn.parties;
                          birthDayMonthLabel = dyn.birthDayMonthLabel;
                          displayFiliation = dyn.filiationText;

                          const fatherEntries = liveParents.filter((p) => p.gender === 'masculino');
                          const motherEntries = liveParents.filter((p) => p.gender === 'feminino');
                          const neutralEntries = liveParents.filter(
                            (p) => p.gender !== 'masculino' && p.gender !== 'feminino'
                          );
                          const formatP = (p: (typeof liveParents)[number]) =>
                            `${p.name}${p.familySurname ? ` ${p.familySurname}` : ''} (${formatParentRoleLabel(
                              p.gender,
                              p.relationType
                            )})`;
                          const parentRows: { label: string; value: string; fullWidth?: boolean }[] = [];
                          if (fatherEntries.length > 0 && motherEntries.length > 0) {
                            parentRows.push({ label: 'Pai (Filiação)', value: fatherEntries.map(formatP).join(' / ') });
                            parentRows.push({ label: 'Mãe (Filiação)', value: motherEntries.map(formatP).join(' / ') });
                          } else if (fatherEntries.length > 0) {
                            parentRows.push({
                              label: fatherEntries.length > 1 ? 'Pais (Filiação)' : 'Pai (Filiação)',
                              value: fatherEntries.map(formatP).join(' e '),
                              fullWidth: true,
                            });
                          } else if (motherEntries.length > 0) {
                            parentRows.push({
                              label: motherEntries.length > 1 ? 'Mães (Filiação)' : 'Mãe (Filiação)',
                              value: motherEntries.map(formatP).join(' e '),
                              fullWidth: true,
                            });
                          }
                          if (neutralEntries.length > 0) {
                            parentRows.push({
                              label: 'Responsável (Filiação)',
                              value: neutralEntries.map(formatP).join(' e '),
                              fullWidth: true,
                            });
                          }
                          if (parentRows.length === 0) {
                            parentRows.push({
                              label: 'Filiação',
                              value: 'Registro Civil Originário da Coroa Britânica',
                              fullWidth: true,
                            });
                          }
                          birthRows = [
                            {
                              label: 'Data e Local de Nascimento',
                              value: `${dyn.birthDayMonthLabel} · ${childPlace}, ${childNation.name}`,
                              fullWidth: true,
                            },
                            { label: 'Nome Completo', value: childFullName },
                            { label: 'Sexo', value: getGenderLabel(childGender) },
                            ...parentRows,
                            { label: 'Registrador / Cartório', value: `Cartório Real · ${d.authorName}`, fullWidth: true },
                            {
                              label: 'Data de Emissão',
                              value: new Date(d.createdAt).toLocaleString('pt-BR', {
                                day: '2-digit',
                                month: 'long',
                                year: 'numeric',
                                hour: '2-digit',
                                minute: '2-digit',
                                second: '2-digit',
                              }),
                            },
                            {
                              label: 'Chancela Real',
                              value:
                                d.signatureStatus === 'signed'
                                  ? d.royalSealCode || 'Assinado por Sua Majestade'
                                  : 'Aguardando Assinatura Real',
                            },
                          ];
                        }
                        const isRoyalSigned = d.signatureStatus === 'signed';
                        const holderCitizen = d.holderUserId
                          ? citizens.find((c) => c.userId === d.holderUserId)
                          : undefined;
                        return (
                          <div
                            key={d.id}
                            className={`p-3.5 rounded-xl bg-[var(--paper)] border text-xs space-y-2 ${
                              isRoyalSigned ? 'border-emerald-400/40' : 'border-amber-400/40'
                            }`}
                          >
                            <div className="flex items-center justify-between gap-2 pb-2 border-b border-white/10">
                              <div className="flex items-center gap-2 min-w-0">
                                <RoyalCoatOfArmsSvg className="w-7 h-7 shrink-0" />
                                <div className="min-w-0">
                                  <div className="text-[10px] font-bold uppercase tracking-wider text-amber-300 font-mono-num">
                                    Chancelaria da Coroa · {d.crownNumber || d.protocol} · {d.type.toUpperCase()}
                                  </div>
                                  <div className="text-[11px] text-[var(--ink-soft)] truncate">
                                    Lavrado por {d.authorName} · Emissão: {new Date(d.createdAt).toLocaleDateString('pt-BR')}
                                    {typeof d.feePaidGBP === 'number' && d.feePaidGBP > 0 ? ` · Taxa £${d.feePaidGBP}` : ''}
                                  </div>
                                </div>
                              </div>
                              <span
                                className={`px-2 py-0.5 rounded text-[9px] font-bold uppercase shrink-0 border ${
                                  isRoyalSigned
                                    ? 'bg-emerald-500/20 border-emerald-400/40 text-emerald-200'
                                    : 'bg-amber-500/20 border-amber-400/40 text-amber-200'
                                }`}
                              >
                                {isRoyalSigned ? 'Selo Real Aplicado' : 'Aguardando Assinatura Real'}
                              </span>
                            </div>
                            <div className="text-sm font-bold text-white">{d.title}</div>
                            <div className="text-[var(--ink-soft)]">Partes: {displayParties}</div>
                            {birthDayMonthLabel && (
                              <div className="text-[11px] text-[#E8C966]">
                                Data de Nascimento: <strong>{birthDayMonthLabel}</strong> · Data de Emissão:{' '}
                                <span className="font-mono-num">{new Date(d.createdAt).toLocaleDateString('pt-BR')}</span>
                              </div>
                            )}
                            <p className="whitespace-pre-line">{displayBody}</p>
                            <AttachmentBadges docUrl={d.docUrl} pdfName={d.pdfName} pdfDataUrl={d.pdfDataUrl} />
                            <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-white/10">
                              <button
                                type="button"
                                onClick={() =>
                                  setCertPreview({
                                    title: d.type === 'nascimento' ? 'CERTIDÃO DE NASCIMENTO' : d.title,
                                    subtitle: `Chancelaria da Coroa · Cartório Real (${d.type.toUpperCase()})`,
                                    protocol: d.protocol,
                                    crownNumber: d.crownNumber,
                                    issuedAt: d.createdAt,
                                    parties: displayParties,
                                    body: displayBody,
                                    metadata: birthRows || [
                                      { label: 'Nº Registro Oficial', value: d.crownNumber || `CHC-${d.protocol}` },
                                      { label: 'Partes / Titular', value: displayParties, fullWidth: true },
                                      ...(displayFiliation ? [{ label: 'Filiação', value: displayFiliation, fullWidth: true }] : []),
                                      ...(birthDayMonthLabel
                                        ? [{ label: 'Data de Nascimento', value: birthDayMonthLabel }]
                                        : []),
                                      { label: 'Data de Emissão', value: new Date(d.createdAt).toLocaleDateString('pt-BR') },
                                      { label: 'Registrador / Cartório', value: `Cartório Real · ${d.authorName}` },
                                    ],
                                    signatureStatus: d.signatureStatus || 'pending_royal',
                                    royalSignedBy: d.royalSignedBy,
                                    royalSignedAt: d.royalSignedAt,
                                    royalSealCode: d.royalSealCode,
                                    citizenIdentity: holderCitizen,
                                  })
                                }
                                className="px-2.5 py-1 rounded-lg bg-amber-400/20 border border-amber-400/40 text-amber-200 text-[10px] font-bold"
                              >
                                Visualizar Documento Oficial
                              </button>
                              <span
                                className={`font-serif italic text-[11px] ${
                                  isRoyalSigned ? 'text-emerald-200' : 'text-amber-200/90'
                                }`}
                              >
                                {isRoyalSigned
                                  ? `${d.royalSignedBy || 'Elizabeth II, Regina'} · Selo Real Validado`
                                  : 'Aguardando Assinatura Real da Monarca'}
                              </span>
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  )}
                </div>
              </div>
            )}
          </div>
        )}

            {notarySubTab === 'gestao' && (
              <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 text-xs">
                {/* Vagas e Nomeações do Primeiro-Ministro */}
                <div className="lg:col-span-6 bg-[var(--card)] border border-[var(--line)] rounded-2xl p-5 space-y-4">
                  <div>
                    <h3 className="font-display text-lg font-bold">
                      Quadro de Tabeliães & Nomeações ({notaryAuth.staff.length}/{INSTITUTION_CAPACITIES.notary})
                    </h3>
                    <p className="text-[var(--ink-soft)] mt-0.5">
                      O Primeiro-Ministro nomeia o(a) Responsável e até {INSTITUTION_CAPACITIES.notary} tabeliães públicos. Na ausência de funcionários nomeados, a Administração assume automaticamente as funções do Cartório.
                    </p>
                  </div>

                  {isPMInMore ? (
                    <form onSubmit={handleAppointNotaryInView} className="p-3.5 rounded-xl bg-[var(--paper)] border border-[var(--line)] space-y-2.5">
                      <div className="font-bold text-amber-300">Nomear Servidor(a) Público(a) do Cartório</div>
                      <select
                        value={notaryAppointUid}
                        onChange={(e) => setNotaryAppointUid(e.target.value)}
                        className="w-full px-3 py-2 rounded-xl border border-[var(--line)] bg-[var(--card)]"
                      >
                        <option value="">Selecionar cidadão...</option>
                        {nonRoyaltyCitizensList.map((c) => (
                          <option key={c.userId} value={c.userId}>
                            {c.politicalName} ({getPartyCodeOrLabel(c.party)})
                          </option>
                        ))}
                      </select>
                      <select
                        value={notaryAppointRole}
                        onChange={(e) => setNotaryAppointRole(e.target.value as 'appoint_head' | 'appoint_staff')}
                        className="w-full px-3 py-2 rounded-xl border border-[var(--line)] bg-[var(--card)]"
                      >
                        <option value="appoint_head">Responsável pelo Cartório (Tabelião-Chefe)</option>
                        <option value="appoint_staff">Tabelião(ã) / Funcionário(a)</option>
                      </select>
                      <button
                        type="submit"
                        disabled={busy || !notaryAppointUid}
                        className="w-full py-2 rounded-xl bg-[#012169] text-white font-bold disabled:opacity-50"
                      >
                        Confirmar Nomeação
                      </button>
                    </form>
                  ) : (
                    <div className="p-3 rounded-xl bg-[var(--paper)] border border-[var(--line)] text-[var(--ink-soft)]">
                      {world.pmName
                        ? `Nomeações exclusivas do(a) Primeiro-Ministro(a): ${world.pmName}.`
                        : 'Aguardando eleição do Primeiro-Ministro para nomeação de tabeliães.'}
                    </div>
                  )}

                  <div className="space-y-2">
                    {!notaryAuth.hasAppointedStaff ? (
                      <div className="p-3.5 rounded-xl bg-amber-500/10 border border-amber-400/40 text-amber-100">
                        Nenhum funcionário nomeado. O Administrador do jogo responde automaticamente pelo Cartório até que o Primeiro-Ministro nomeie alguém.
                      </div>
                    ) : (
                      notaryAuth.staff.map((member) => {
                        const isHeadMember = member.userId === notaryAuth.headId;
                        return (
                          <div
                            key={member.userId}
                            className="p-3 rounded-xl bg-[var(--paper)] border border-[var(--line)] flex flex-wrap items-center justify-between gap-2"
                          >
                            <div>
                              <div className="font-bold text-white flex items-center gap-2">
                                <span>{member.nome}</span>
                                <span
                                  className={`px-2 py-0.5 rounded text-[10px] font-bold ${
                                    isHeadMember ? 'bg-amber-400 text-slate-950' : 'bg-white/10 text-blue-100'
                                  }`}
                                >
                                  {isHeadMember ? 'Responsável' : 'Tabelião'}
                                </span>
                              </div>
                              <div className="text-[11px] text-[var(--ink-soft)]">
                                {isUnaffiliatedParty(member.party) ? 'Sem partido' : `Partido ${member.party}`} · Nomeado no Dia {member.appointedDay}
                              </div>
                            </div>
                            {isPMInMore && (
                              <div className="flex gap-1.5">
                                {!isHeadMember && (
                                  <button
                                    type="button"
                                    disabled={busy}
                                    onClick={() => handleNotaryStaffActionInView(member.userId, 'appoint_head')}
                                    className="px-2.5 py-1 rounded-lg bg-amber-400/20 border border-amber-400/40 text-amber-200 text-[10px] font-bold"
                                  >
                                    Promover a Responsável
                                  </button>
                                )}
                                <button
                                  type="button"
                                  disabled={busy}
                                  onClick={() => handleNotaryStaffActionInView(member.userId, 'dismiss')}
                                  className="px-2.5 py-1 rounded-lg bg-rose-600/20 border border-rose-400/40 text-rose-200 text-[10px] font-bold"
                                >
                                  Exonerar
                                </button>
                              </div>
                            )}
                          </div>
                        );
                      })
                    )}
                  </div>
                </div>

                {/* Tabela & Configuração de Taxas do Cartório */}
                <div className="lg:col-span-6 bg-[var(--card)] border border-[var(--line)] rounded-2xl p-5 space-y-4">
                  <div>
                    <h3 className="font-display text-lg font-bold">
                      Tabela de Taxas do Cartório Público (£)
                    </h3>
                    <p className="text-[var(--ink-soft)] mt-0.5">
                      {notaryAuth.canConfigureFees
                        ? 'Você possui autoridade para ajustar os preços cobrados em cada serviço e documento emitido.'
                        : `Somente ${
                            notaryAuth.hasAppointedStaff ? notaryAuth.headName : 'o Administrador (cargo vago)'
                          } pode alterar os valores das taxas.`}
                    </p>
                  </div>

                  <form onSubmit={handleSaveNotaryFees} className="space-y-3">
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                      {[
                        { key: 'birthCertGBP', label: 'Certidão de Nascimento & Filiação (£)' },
                        { key: 'surnameGBP', label: 'Registro de Sobrenome Familiar (£)' },
                        { key: 'marriageGBP', label: 'Certidão de Casamento Civil (£)' },
                        { key: 'divorceGBP', label: 'Averbação de Divórcio (£)' },
                        { key: 'siblingGBP', label: 'Certidão de Irmandade (£)' },
                        { key: 'procuracaoGBP', label: 'Procuração Pública (£)' },
                        { key: 'certidaoGBP', label: 'Certidão Oficial Avulsa (£)' },
                        { key: 'contratoGBP', label: 'Contrato Civil / Escritura Pública (£)' },
                      ].map((item) => {
                        const k = item.key as keyof NotaryFeesConfig;
                        return (
                          <label key={k} className="block p-2.5 rounded-xl bg-[var(--paper)] border border-[var(--line)]">
                            <span className="text-[11px] text-[var(--ink-soft)] block mb-1">{item.label}</span>
                            {notaryAuth.canConfigureFees ? (
                              <input
                                type="number"
                                min={0}
                                step={1}
                                value={feeDraft[k]}
                                onChange={(e) => setFeeDraft((prev) => ({ ...prev, [k]: e.target.value }))}
                                className="w-full px-2.5 py-1.5 rounded-lg border border-[var(--line)] bg-[var(--card)] font-mono-num font-bold"
                              />
                            ) : (
                              <div className="font-mono-num font-bold text-sm text-amber-300">
                                {formatGBP(notaryFees[k])}
                              </div>
                            )}
                          </label>
                        );
                      })}
                    </div>

                    {notaryAuth.canConfigureFees && (
                      <button
                        type="submit"
                        disabled={busy}
                        className="w-full py-2.5 rounded-xl bg-[#D4AF37] hover:bg-[#E8C966] text-[#071124] font-bold disabled:opacity-50"
                      >
                        Salvar Novas Taxas do Cartório
                      </button>
                    )}
                  </form>
                </div>
              </div>
            )}

            <OfficialCertificateModal
              open={Boolean(certPreview)}
              onClose={() => setCertPreview(null)}
              title={certPreview?.title || ''}
              subtitle={certPreview?.subtitle || 'Governo de Sua Majestade · Chancelaria da Coroa'}
              protocol={certPreview?.protocol || ''}
              crownNumber={certPreview?.crownNumber}
              issuedAt={certPreview?.issuedAt || Date.now()}
              parties={certPreview?.parties}
              metadata={certPreview?.metadata}
              body={certPreview?.body || ''}
              signer="Cartório Real · Registro Civil do Reino Unido"
              signatureStatus={certPreview?.signatureStatus}
              royalSignedBy={certPreview?.royalSignedBy}
              royalSignedAt={certPreview?.royalSignedAt}
              royalSealCode={certPreview?.royalSealCode}
              citizenIdentity={certPreview?.citizenIdentity}
            />
          </div>
        );
      })()}

      {/* UNIVERSIDADES DO REINO UNIDO */}
      {sub === 'education' && (
        <UniversitiesPanel
          world={world}
          me={me}
          citizens={citizens}
          companies={companies}
          busy={busy}
          setBusy={setBusy}
          sessionToken={sessionToken}
          onSnapshot={onSnapshot}
          onNotify={onNotify}
          onOpenCompanies={() => setSub('companies')}
        />
      )}

      {/* APROVAÇÃO & PESQUISAS DE OPINIÃO */}
      {sub === 'polls' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
          <div className="lg:col-span-5 space-y-4">
            <form onSubmit={handleApprovalSubmit} className="bg-[var(--card)] border border-[var(--line)] rounded-2xl p-5 space-y-3">
              <h3 className="font-display text-lg font-bold">Avaliação do Governo</h3>
              {(() => {
                const total = approvals.length;
                const aprovoCount = approvals.filter((a) => a.stance === 'aprovo' || (!a.stance && a.stars >= 4)).length;
                const reprovoCount = approvals.filter((a) => a.stance === 'reprovo' || (!a.stance && a.stars <= 2)).length;
                const abstenhoCount = Math.max(0, total - aprovoCount - reprovoCount);
                const pct = (n: number) => (total > 0 ? Math.round((n / total) * 100) : 0);
                return (
                  <div className="space-y-2 text-xs">
                    <div className="grid grid-cols-3 gap-2 text-center font-mono-num">
                      <div className="p-2 rounded-xl bg-emerald-500/15 border border-emerald-400/35 text-emerald-200">
                        <div className="font-bold text-sm">{pct(aprovoCount)}%</div>
                        <div className="text-[10px]">Aprovam ({aprovoCount})</div>
                      </div>
                      <div className="p-2 rounded-xl bg-rose-500/15 border border-rose-400/35 text-rose-200">
                        <div className="font-bold text-sm">{pct(reprovoCount)}%</div>
                        <div className="text-[10px]">Reprovam ({reprovoCount})</div>
                      </div>
                      <div className="p-2 rounded-xl bg-slate-500/20 border border-slate-400/35 text-slate-200">
                        <div className="font-bold text-sm">{pct(abstenhoCount)}%</div>
                        <div className="text-[10px]">Abstenção ({abstenhoCount})</div>
                      </div>
                    </div>
                  </div>
                );
              })()}
              <div className="grid grid-cols-3 gap-2 text-xs">
                {(
                  [
                    { id: 'aprovo', label: 'Aprovo', cls: 'bg-emerald-600 text-white border-emerald-500' },
                    { id: 'reprovo', label: 'Reprovo', cls: 'bg-rose-600 text-white border-rose-500' },
                    { id: 'abstenho', label: 'Me Abstenho', cls: 'bg-slate-600 text-white border-slate-500' },
                  ] as const
                ).map((opt) => (
                  <button
                    key={opt.id}
                    type="button"
                    onClick={() => setMyApprovalStance(opt.id)}
                    className={`py-2 px-2 rounded-xl border font-bold ${
                      myApprovalStance === opt.id
                        ? opt.cls
                        : 'border-[var(--line)] bg-[var(--paper)] text-[var(--ink-soft)]'
                    }`}
                  >
                    {opt.label}
                  </button>
                ))}
              </div>
              <input
                type="text"
                value={myComment}
                onChange={(e) => setMyComment(e.target.value)}
                placeholder="Justificativa curta (opcional)"
                className="w-full px-3 py-2 rounded-xl border border-[var(--line)] bg-[var(--paper)] text-xs"
              />
              <button type="submit" disabled={busy} className="w-full py-2 rounded-xl bg-[#012169] text-white text-xs font-bold">
                Registrar Avaliação
              </button>
            </form>

            {(() => {
              const myPollingInstitutes = companies.filter(
                (c) =>
                  c.sector === 'polling' &&
                  c.authorized &&
                  (c.ownerId === me.userId ||
                    c.presidentId === me.userId ||
                    (c.employees || []).some(
                      (e) => e.userId === me.userId && /diretor/i.test(e.role)
                    ))
              );
              if (myPollingInstitutes.length === 0) {
                return (
                  <div className="bg-[var(--card)] border border-[var(--line)] rounded-2xl p-5 space-y-2.5">
                    <h3 className="font-display text-lg font-bold">
                      Criação Exclusiva de Institutos de Pesquisa
                    </h3>
                    <p className="text-xs text-[var(--ink-soft)] leading-relaxed">
                      Somente empresas registradas e autorizadas do setor{' '}
                      <strong className="text-white">Instituto de Pesquisa</strong> (através de seu proprietário ou diretor) podem criar e publicar novas pesquisas eleitorais ou de opinião pública.
                    </p>
                    <button
                      type="button"
                      onClick={() => setSub('companies')}
                      className="w-full py-2 rounded-xl border border-amber-400/40 bg-amber-500/10 hover:bg-amber-500/20 text-amber-200 text-xs font-bold"
                    >
                      Gerenciar ou Fundar Instituto de Pesquisa →
                    </button>
                  </div>
                );
              }
              return (
                <form
                  onSubmit={handleCreatePoll}
                  className="bg-[var(--card)] border border-[var(--line)] rounded-2xl p-5 space-y-3"
                >
                  <div className="flex items-center justify-between gap-2">
                    <h3 className="font-display text-lg font-bold">
                      Publicar Pesquisa Oficial
                    </h3>
                    <span className="px-2 py-0.5 rounded bg-emerald-500/15 text-emerald-300 text-[10px] font-bold">
                      Instituto Autorizado
                    </span>
                  </div>
                  <select
                    value={pollInstituteId || myPollingInstitutes[0]?.id || ''}
                    onChange={(e) => setPollInstituteId(e.target.value)}
                    className="w-full px-3 py-2 rounded-xl border border-[var(--line)] bg-[var(--paper)] text-xs font-semibold"
                  >
                    {myPollingInstitutes.map((inst) => (
                      <option key={inst.id} value={inst.id}>
                        {inst.name} ({inst.companyNumber})
                      </option>
                    ))}
                  </select>
                  <input
                    type="text"
                    required
                    value={pollTitle}
                    onChange={(e) => setPollTitle(e.target.value)}
                    placeholder="Título da pesquisa (ex: Intenção de Voto · Eleições Gerais)"
                    className="w-full px-3 py-2 rounded-xl border border-[var(--line)] bg-[var(--paper)] text-xs"
                  />

                  <div className="space-y-3">
                    {pollQuestionsDraft.map((q, qIdx) => (
                      <div
                        key={q.id}
                        className="p-3 rounded-xl bg-[var(--paper)] border border-[var(--line)] space-y-2"
                      >
                        <div className="flex items-center justify-between gap-2">
                          <span className="text-[11px] font-bold text-amber-300">
                            Pergunta {qIdx + 1}
                          </span>
                          {pollQuestionsDraft.length > 1 && (
                            <button
                              type="button"
                              onClick={() =>
                                setPollQuestionsDraft((prev) =>
                                  prev.filter((item) => item.id !== q.id)
                                )
                              }
                              className="text-[10px] text-rose-300 hover:underline font-bold"
                            >
                              Remover pergunta
                            </button>
                          )}
                        </div>
                        <input
                          type="text"
                          required
                          value={q.prompt}
                          onChange={(e) =>
                            setPollQuestionsDraft((prev) =>
                              prev.map((item) =>
                                item.id === q.id ? { ...item, prompt: e.target.value } : item
                              )
                            )
                          }
                          placeholder="Digite a pergunta..."
                          className="w-full px-2.5 py-1.5 rounded-lg border border-[var(--line)] bg-[var(--card)] text-xs"
                        />
                        <div className="space-y-1.5">
                          <div className="text-[10px] font-semibold text-[var(--ink-soft)]">
                            Opções de Resposta:
                          </div>
                          {q.options.map((opt, optIdx) => (
                            <div key={optIdx} className="flex items-center gap-1.5">
                              <input
                                type="text"
                                required
                                value={opt}
                                onChange={(e) =>
                                  setPollQuestionsDraft((prev) =>
                                    prev.map((item) =>
                                      item.id === q.id
                                        ? {
                                            ...item,
                                            options: item.options.map((o, i) =>
                                              i === optIdx ? e.target.value : o
                                            ),
                                          }
                                        : item
                                    )
                                  )
                                }
                                placeholder={`Opção ${optIdx + 1}`}
                                className="flex-1 px-2.5 py-1 rounded-lg border border-[var(--line)] bg-[var(--card)] text-xs"
                              />
                              {q.options.length > 2 && (
                                <button
                                  type="button"
                                  onClick={() =>
                                    setPollQuestionsDraft((prev) =>
                                      prev.map((item) =>
                                        item.id === q.id
                                          ? {
                                              ...item,
                                              options: item.options.filter((_, i) => i !== optIdx),
                                            }
                                          : item
                                      )
                                    )
                                  }
                                  className="px-2 py-1 rounded bg-rose-500/20 text-rose-200 text-[10px] font-bold"
                                >
                                  ×
                                </button>
                              )}
                            </div>
                          ))}
                          {q.options.length < 8 && (
                            <button
                              type="button"
                              onClick={() =>
                                setPollQuestionsDraft((prev) =>
                                  prev.map((item) =>
                                    item.id === q.id
                                      ? { ...item, options: [...item.options, ''] }
                                      : item
                                  )
                                )
                              }
                              className="text-[11px] text-sky-300 font-bold hover:underline"
                            >
                              + Adicionar opção de resposta
                            </button>
                          )}
                        </div>
                      </div>
                    ))}
                    {pollQuestionsDraft.length < 10 && (
                      <button
                        type="button"
                        onClick={() =>
                          setPollQuestionsDraft((prev) => [
                            ...prev,
                            {
                              id: `q_${Date.now()}_${prev.length}`,
                              prompt: '',
                              options: ['Sim', 'Não', 'Não sei'],
                            },
                          ])
                        }
                        className="w-full py-1.5 rounded-xl border border-dashed border-[var(--line)] text-xs font-bold text-amber-300 hover:bg-[var(--paper)]"
                      >
                        + Adicionar Nova Pergunta
                      </button>
                    )}
                  </div>

                  <button
                    type="submit"
                    disabled={busy}
                    className="w-full py-2.5 rounded-xl bg-rose-600 hover:bg-rose-500 text-white text-xs font-bold"
                  >
                    Publicar Pesquisa do Instituto
                  </button>
                </form>
              );
            })()}
          </div>

          <div className="lg:col-span-7 bg-[var(--card)] border border-[var(--line)] rounded-2xl p-5 space-y-3">
            <h3 className="font-display text-lg font-bold">Pesquisas Abertas ({polls.length})</h3>
            {polls.length === 0 ? (
              <p className="text-xs text-[var(--ink-soft)]">Nenhuma pesquisa criada ainda.</p>
            ) : (
              <div className="space-y-4">
                {polls.map((poll) => {
                  const voted = poll.votedBy.includes(me.userId);
                  const questions =
                    poll.questions && poll.questions.length > 0
                      ? poll.questions
                      : [{ id: 'q0', prompt: poll.question, options: poll.options, votes: poll.votes }];
                  const myDraft = pollAnswerDrafts[poll.id] || {};
                  return (
                    <div key={poll.id} className="p-4 rounded-xl bg-[var(--paper)] border border-[var(--line)] space-y-3">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div className="text-[11px] text-[var(--ink-soft)]">
                          Instituto: <strong className="text-amber-300">{poll.companyName || poll.authorName}</strong> · {poll.votedBy.length} participante(s)
                        </div>
                        {voted && (
                          <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-emerald-500/20 text-emerald-300 text-[10px] font-bold">
                            <CheckCircle2 className="w-3 h-3" />
                            <span>Respondida</span>
                          </span>
                        )}
                      </div>
                      <div className="font-display font-bold text-base text-white">
                        {poll.title || poll.question}
                      </div>

                      <div className="space-y-3">
                        {questions.map((q, qIdx) => {
                          const qVotes = q.votes || {};
                          const total = Object.values(qVotes).reduce((a, b) => a + b, 0);
                          return (
                            <div key={q.id} className="p-3 rounded-xl bg-[var(--card)] border border-[var(--line)] space-y-2">
                              <div className="text-xs font-bold text-white">
                                {questions.length > 1 ? `${qIdx + 1}. ` : ''}
                                {q.prompt}
                              </div>
                              <div className="space-y-1.5">
                                {q.options.map((opt, idx) => {
                                  const count = qVotes[String(idx)] || 0;
                                  const pct = total > 0 ? Math.round((count / total) * 100) : 0;
                                  const selected = myDraft[q.id] === idx;
                                  return (
                                    <button
                                      key={idx}
                                      type="button"
                                      disabled={busy || voted}
                                      onClick={() =>
                                        setPollAnswerDrafts((prev) => ({
                                          ...prev,
                                          [poll.id]: { ...(prev[poll.id] || {}), [q.id]: idx },
                                        }))
                                      }
                                      className={`w-full text-left p-2.5 rounded-xl border text-xs space-y-1 transition-colors ${
                                        selected
                                          ? 'border-amber-400 bg-amber-500/15'
                                          : 'border-[var(--line)] bg-[var(--paper)] hover:bg-[var(--paper-2)]'
                                      }`}
                                    >
                                      <div className="flex justify-between font-semibold">
                                        <span>{opt}</span>
                                        <span className="font-mono-num">{count} ({pct}%)</span>
                                      </div>
                                      <div className="w-full h-1.5 rounded-full bg-[var(--line)] overflow-hidden">
                                        <div className="h-full bg-rose-600" style={{ width: `${pct}%` }} />
                                      </div>
                                    </button>
                                  );
                                })}
                              </div>
                            </div>
                          );
                        })}
                      </div>

                      {!voted && (
                        <button
                          type="button"
                          disabled={busy}
                          onClick={() => handleVotePoll(poll)}
                          className="w-full py-2 rounded-xl bg-rose-600 hover:bg-rose-500 text-white text-xs font-bold disabled:opacity-50"
                        >
                          Enviar Resposta da Pesquisa
                        </button>
                      )}
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </div>
      )}

      {/* RANKINGS CORPORATIVO & POPULARIDADE */}
      {sub === 'rankings' && (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
          <div className="bg-[var(--card)] border border-[var(--line)] rounded-2xl p-5 space-y-3">
            <div>
              <h3 className="font-display text-lg font-bold">Ranking de Empresas & Valor de Mercado</h3>
              <p className="text-[11px] text-[var(--ink-soft)] mt-0.5">
                Saldos bancários individuais são protegidos por sigilo bancário. Exibição restrita a capital corporativo.
              </p>
            </div>
            <div className="space-y-2">
              {companies.filter((c) => c.authorized).length === 0 ? (
                <p className="text-xs text-[var(--ink-soft)]">Nenhuma empresa autorizada registrada ainda.</p>
              ) : (
                [...companies]
                  .filter((c) => c.authorized)
                  .sort((a, b) => {
                    const valA = a.ipoActive ? a.totalShares * a.sharePriceGBP : a.capitalGBP;
                    const valB = b.ipoActive ? b.totalShares * b.sharePriceGBP : b.capitalGBP;
                    return valB - valA;
                  })
                  .slice(0, 15)
                  .map((c, idx) => {
                    const marketVal = c.ipoActive ? c.totalShares * c.sharePriceGBP : c.capitalGBP;
                    return (
                      <div key={c.id} className="p-3 rounded-xl bg-[var(--paper)] border border-[var(--line)] flex items-center justify-between gap-2 text-xs">
                        <div className="min-w-0">
                          <div className="flex items-center gap-2">
                            <span className="font-mono-num font-bold text-[var(--ink-soft)]">#{idx + 1}</span>
                            <span className="font-bold truncate">{c.name}</span>
                          </div>
                          <div className="text-[10px] text-[var(--ink-soft)] truncate">
                            {getSectorLabel(c.sector)} · Titular: {c.ownerName}
                          </div>
                        </div>
                        <span className="font-mono-num font-bold text-amber-300 shrink-0">
                          {formatGBP(marketVal)}
                        </span>
                      </div>
                    );
                  })
              )}
            </div>
          </div>

          <div className="bg-[var(--card)] border border-[var(--line)] rounded-2xl p-5 space-y-3">
            <h3 className="font-display text-lg font-bold">Ranking de Popularidade Política</h3>
            <div className="space-y-2">
              {[...citizens]
                .sort((a, b) => (b.popularity || 0) - (a.popularity || 0))
                .slice(0, 15)
                .map((c, idx) => (
                  <div key={c.userId} className="p-3 rounded-xl bg-[var(--paper)] border border-[var(--line)] flex items-center justify-between gap-2 text-xs">
                    <div className="flex items-center gap-2.5 min-w-0">
                      <span className="font-mono-num font-bold text-[var(--ink-soft)]">#{idx + 1}</span>
                      <CitizenAvatar
                        avatarUrl={c.avatarUrl}
                        avatar={c.avatar}
                        name={c.politicalName}
                        partyColor={getParty(c.party).color}
                        sizeClass="w-8 h-8"
                        textClass="text-sm"
                        roundedClass="rounded-lg"
                      />
                      <span className="font-bold truncate">
                        {c.politicalName} ({getPartyCodeOrLabel(c.party)})
                      </span>
                    </div>
                    <span className="font-mono-num font-bold text-emerald-300 shrink-0">
                      {c.popularity || 0} pts
                    </span>
                  </div>
                ))}
            </div>
          </div>
        </div>
      )}

      {/* MEU PERFIL, DOCUMENTOS & DIPLOMAS */}
      {sub === 'profile' && (
        <div className="space-y-5">
          {/* Profile Hero Summary */}
          <div className="rounded-3xl bg-gradient-to-br from-[#0B1E45] via-[#132B5E] to-[#4A1025] border border-amber-300/30 p-5 sm:p-6 text-white shadow-lg space-y-4">
            <div className="flex flex-wrap items-start justify-between gap-4">
              <div className="flex items-center gap-4 min-w-0">
                <CitizenAvatar
                  avatarUrl={liveMe.avatarUrl}
                  avatar={liveMe.avatar}
                  name={liveMe.politicalName}
                  partyColor={getParty(liveMe.party).color}
                  sizeClass="w-16 h-16 sm:w-20 sm:h-20"
                  textClass="text-3xl sm:text-4xl"
                  roundedClass="rounded-2xl"
                />
                <div className="min-w-0 space-y-1">
                  <div className="flex items-center gap-1.5">
                    <h2 className="font-display text-xl sm:text-2xl font-bold truncate">
                      {liveMe.politicalName}
                      {liveMe.familySurname ? ` ${liveMe.familySurname}` : ''}
                    </h2>
                    {liveMe.verified && <BadgeCheck className="w-4 h-4 text-sky-400 shrink-0" />}
                    {(liveMe.isRoyalty || liveMe.isRoyalMember) && (
                      <CrownSvg className="w-4 h-4 shrink-0" />
                    )}
                  </div>
                  <div className="text-xs font-mono-num text-amber-200/85 truncate">
                    @{liveMe.handle || liveMe.userId.slice(0, 8)} ·{' '}
                    {liveMe.ukIdNumber || 'Sem Registro Civil'} ·{' '}
                    {getGenderLabel(liveMe.gender)}
                  </div>
                  <div className="flex flex-wrap items-center gap-2 text-xs text-blue-100/90">
                    {!isUnaffiliatedParty(liveMe.party) ? (
                      <span
                        className="px-2 py-0.5 rounded text-[10px] font-bold text-white"
                        style={{ backgroundColor: getParty(liveMe.party).color }}
                      >
                        {getParty(liveMe.party).shortName}
                      </span>
                    ) : (
                      <span className="text-xs text-blue-200/80 font-medium">
                        Sem partido
                      </span>
                    )}
                    <span>·</span>
                    <span className="inline-flex items-center gap-1">
                      <MapPin className="w-3.5 h-3.5 text-amber-300" />
                      {getNation(liveMe.nation).name} ({liveMe.constituency || getNation(liveMe.nation).capital})
                    </span>
                  </div>
                </div>
              </div>

              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={() => setProfileSubTab(profileSubTab === 'edit' ? 'docs' : 'edit')}
                  className="px-3.5 py-2 rounded-xl bg-white/15 hover:bg-white/25 border border-white/20 text-xs font-bold inline-flex items-center gap-1.5 transition-colors"
                >
                  <Edit3 className="w-3.5 h-3.5" />
                  <span>{profileSubTab === 'edit' ? 'Ver Meus Documentos' : 'Editar Perfil'}</span>
                </button>
              </div>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-3 pt-2 border-t border-white/10 text-xs">
              <div className="text-blue-100">
                <span className="text-blue-200/75">Cargo / Título Atual:</span>{' '}
                <strong className="text-white">{myOffices[0] || getGenderedCitizenNoun(liveMe.gender)}</strong>
                {liveMe.slogan && (
                  <span className="ml-2 italic text-amber-200/90">· “{liveMe.slogan}”</span>
                )}
              </div>
              <div className="font-mono-num text-amber-200 font-semibold">
                {formatGBP((liveMe.balanceGBP || 0) + (liveMe.savingsGBP || 0))} · {liveMe.popularity} pts
              </div>
            </div>

            {/* Abas do Perfil: Documentos | Certificados e Diplomas | Editar Perfil & Conta */}
            <div className="flex flex-wrap items-center gap-2 pt-2 border-t border-white/15" role="tablist">
              <button
                type="button"
                role="tab"
                aria-selected={profileSubTab === 'docs'}
                onClick={() => setProfileSubTab('docs')}
                className={`px-4 py-2 rounded-xl text-xs font-bold inline-flex items-center gap-2 whitespace-nowrap shrink-0 transition-colors border ${
                  profileSubTab === 'docs'
                    ? 'bg-amber-400 text-slate-950 border-amber-300 shadow-xs'
                    : 'bg-black/25 text-blue-100/85 border-white/15 hover:bg-white/10 hover:text-white'
                }`}
              >
                <FileCheck2 className="w-3.5 h-3.5" />
                <span>Documentos</span>
              </button>

              <button
                type="button"
                role="tab"
                aria-selected={profileSubTab === 'diplomas'}
                onClick={() => setProfileSubTab('diplomas')}
                className={`px-4 py-2 rounded-xl text-xs font-bold inline-flex items-center gap-2 whitespace-nowrap shrink-0 transition-colors border ${
                  profileSubTab === 'diplomas'
                    ? 'bg-amber-400 text-slate-950 border-amber-300 shadow-xs'
                    : 'bg-black/25 text-blue-100/85 border-white/15 hover:bg-white/10 hover:text-white'
                }`}
              >
                <GraduationCap className="w-3.5 h-3.5" />
                <span>Certificados e Diplomas</span>
              </button>

              <button
                type="button"
                role="tab"
                aria-selected={profileSubTab === 'edit'}
                onClick={() => setProfileSubTab('edit')}
                className={`px-4 py-2 rounded-xl text-xs font-bold inline-flex items-center gap-2 whitespace-nowrap shrink-0 transition-colors border ${
                  profileSubTab === 'edit'
                    ? 'bg-amber-400 text-slate-950 border-amber-300 shadow-xs'
                    : 'bg-black/25 text-blue-100/85 border-white/15 hover:bg-white/10 hover:text-white'
                }`}
              >
                <Edit3 className="w-3.5 h-3.5" />
                <span>Editar Perfil & Conta</span>
              </button>
            </div>
          </div>

          {/* Conteúdo das Abas Documentos / Certificados e Diplomas */}
          {(profileSubTab === 'docs' || profileSubTab === 'diplomas') && (
            <div className="bg-[var(--card)] border border-[var(--line)] rounded-3xl p-5 sm:p-6">
              <ProfileDocumentsSection
                citizen={liveMe}
                citizens={citizens}
                fictionalPeople={world.fictionalPeople}
                companies={companies}
                notaryDocs={notaryDocs}
                incorporationCertificates={incorporationCerts}
                activeTab={profileSubTab as ProfileCredentialsTab}
                onTabChange={(nextTab) => setProfileSubTab(nextTab)}
                showTabsBar={false}
                variant="page"
              />
            </div>
          )}

          {/* Aba Editar Perfil & Conta */}
          {profileSubTab === 'edit' && (
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
              <form onSubmit={handleSaveProfile} className="lg:col-span-7 bg-[var(--card)] border border-[var(--line)] rounded-2xl p-5 space-y-4">
                <h3 className="font-display text-lg font-bold">Editar Meu Perfil Político</h3>

                <div className="p-4 rounded-2xl bg-[var(--paper)] border border-[var(--line)] flex flex-wrap items-center justify-between gap-3">
                  <div className="flex items-center gap-3.5">
                    <CitizenAvatar
                      avatarUrl={profAvatarUrl}
                      avatar={profAvatar}
                      name={profName}
                      partyColor={getParty(me.party).color}
                      sizeClass="w-16 h-16"
                      textClass="text-3xl"
                    />
                    <div>
                      <div className="font-bold text-sm">{profName || me.politicalName}</div>
                      <div className="text-xs text-[var(--ink-soft)]">
                        @{profHandle || me.handle || me.userId.slice(0, 8)} · {getNation(profNation).name} · {getGenderLabel(profGender)}
                      </div>
                    </div>
                  </div>
                  <div className="flex flex-wrap items-center gap-2">
                    <label className="cursor-pointer inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-[#012169] hover:bg-[#0B2358] text-white text-xs font-bold">
                      <Camera className="w-3.5 h-3.5" />
                      <span>{profAvatarUrl ? 'Mudar Foto de Perfil' : 'Colocar Foto de Perfil'}</span>
                      <input
                        type="file"
                        accept="image/*"
                        onChange={handleProfilePhotoPick}
                        className="hidden"
                      />
                    </label>
                    {profAvatarUrl && (
                      <button
                        type="button"
                        onClick={() => setProfAvatarUrl('')}
                        className="px-3 py-2 rounded-xl border border-[var(--line)] text-xs font-semibold hover:bg-[var(--paper-2)]"
                      >
                        Remover Foto
                      </button>
                    )}
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <label className="block">
                    <span className="text-xs text-[var(--ink-soft)]">Nome no Jogo</span>
                    <input
                      type="text"
                      required
                      value={profName}
                      onChange={(e) => setProfName(e.target.value)}
                      className="mt-1 w-full px-3 py-2 rounded-xl border border-[var(--line)] bg-[var(--paper)] text-xs"
                    />
                  </label>
                  <label className="block">
                    <span className="text-xs text-[var(--ink-soft)]">Gênero (Flexão de Títulos & Documentos)</span>
                    <select
                      value={profGender}
                      onChange={(e) => setProfGender(e.target.value as GenderType)}
                      className="mt-1 w-full px-3 py-2 rounded-xl border border-[var(--line)] bg-[var(--paper)] text-xs"
                    >
                      {GENDER_OPTIONS.map((g) => (
                        <option key={g.value} value={g.value}>
                          {g.label}
                        </option>
                      ))}
                    </select>
                  </label>
                  <label className="block">
                    <span className="text-xs text-[var(--ink-soft)]">@Nome de Usuário na Rede Britânia</span>
                    <input
                      type="text"
                      value={profHandle}
                      onChange={(e) => setProfHandle(e.target.value.toLowerCase().replace(/[^a-z0-9_]/g, ''))}
                      placeholder="ex: ruth_uk"
                      className="mt-1 w-full px-3 py-2 rounded-xl border border-[var(--line)] bg-[var(--paper)] text-xs font-mono-num"
                    />
                  </label>
                  <div className="block">
                    <span className="text-xs text-[var(--ink-soft)]">Filiação Partidária</span>
                    <div className="mt-1 flex items-center justify-between gap-2 px-3 py-2 rounded-xl border border-[var(--line)] bg-[var(--paper)] text-xs">
                      <span className="font-bold truncate">
                        {isUnaffiliatedParty(me.party) ? 'Sem partido' : getParty(me.party).name}
                      </span>
                      <div className="flex items-center gap-2 shrink-0">
                        {!isUnaffiliatedParty(me.party) && !me.isRoyalty && (
                          <button
                            type="button"
                            disabled={busy}
                            onClick={() => handleAffiliateParty('IND')}
                            className="text-rose-300 font-bold hover:underline"
                          >
                            Desfiliar
                          </button>
                        )}
                        <button
                          type="button"
                          onClick={() => setSub('parties')}
                          className="text-sky-300 font-bold hover:underline"
                        >
                          Partidos →
                        </button>
                      </div>
                    </div>
                  </div>
                  <label className="block">
                    <span className="text-xs text-[var(--ink-soft)]">Nação & Capital</span>
                    <select
                      value={profNation}
                      onChange={(e) => {
                        const nextNat = e.target.value as NationId;
                        setProfNation(nextNat);
                        const natObj = getNation(nextNat);
                        if (natObj.defaultConstituencies.length > 0) {
                          setProfConst(natObj.defaultConstituencies[0]);
                        }
                      }}
                      className="mt-1 w-full px-3 py-2 rounded-xl border border-[var(--line)] bg-[var(--paper)] text-xs"
                    >
                      {UK_NATIONS.map((n) => (
                        <option key={n.id} value={n.id}>
                          {n.name} ({n.capital})
                        </option>
                      ))}
                    </select>
                  </label>
                  <label className="block">
                    <span className="text-xs text-[var(--ink-soft)]">Distrito Eleitoral</span>
                    <select
                      value={profConst}
                      onChange={(e) => setProfConst(e.target.value)}
                      className="mt-1 w-full px-3 py-2 rounded-xl border border-[var(--line)] bg-[var(--paper)] text-xs"
                    >
                      {getNation(profNation).defaultConstituencies.map((c) => (
                        <option key={c} value={c}>
                          {c}
                        </option>
                      ))}
                    </select>
                  </label>
                </div>
                <input
                  type="text"
                  value={profSlogan}
                  onChange={(e) => setProfSlogan(e.target.value)}
                  placeholder="Slogan político"
                  className="w-full px-3 py-2 rounded-xl border border-[var(--line)] bg-[var(--paper)] text-xs"
                />
                <textarea
                  rows={3}
                  value={profBio}
                  onChange={(e) => setProfBio(e.target.value)}
                  placeholder="Biografia..."
                  className="w-full px-3 py-2 rounded-xl border border-[var(--line)] bg-[var(--paper)] text-xs"
                />
                <div>
                  <span className="text-xs text-[var(--ink-soft)] block mb-1.5">Emblema alternativo</span>
                  <div className="flex flex-wrap gap-1.5">
                    {UK_AVATARS.map((av) => (
                      <button
                        key={av}
                        type="button"
                        onClick={() => setProfAvatar(av)}
                        className={`w-9 h-9 rounded-xl border flex items-center justify-center transition-colors ${
                          profAvatar === av
                            ? 'border-[#D4AF37] bg-[#D4AF37]/15 text-[#D4AF37]'
                            : 'border-[#1E3560] bg-[#081530] text-slate-400 hover:text-slate-200'
                        }`}
                      >
                        <VectorAvatarIcon
                          code={av}
                          className={`w-4 h-4 ${profAvatar === av ? 'text-[#D4AF37]' : 'text-slate-400'}`}
                        />
                      </button>
                    ))}
                  </div>
                </div>
                <button type="submit" disabled={busy} className="px-5 py-2.5 rounded-xl bg-[#012169] hover:bg-[#0B2358] text-white text-xs font-bold">
                  Salvar Alterações
                </button>
              </form>

              <div className="lg:col-span-5 space-y-4">
                {notaryDocs.some(
                  (d) =>
                    d.type === 'identidade' &&
                    (d.holderUserId === liveMe.userId ||
                      d.authorId === liveMe.userId ||
                      (d.involvedUserIds || []).includes(liveMe.userId))
                ) ? (
                  <UkIdentityCard citizen={liveMe} isSelf onClick={() => setProfileSubTab('docs')} />
                ) : (
                  <div className="rounded-2xl border border-dashed border-[var(--line)] bg-[var(--card)] p-4 text-xs text-[var(--ink-soft)] space-y-2">
                    <div className="font-bold text-white">Documento de Identidade Não Emitido</div>
                    <p>
                      Nenhum documento oficial aparece automaticamente no perfil. Solicite sua cédula de identidade ou certidões no Cartório Real.
                    </p>
                    <button
                      type="button"
                      onClick={() => {
                        setNotarySubTab('civil');
                        setNotaryCivilSection('atos');
                        setSub('notary');
                      }}
                      className="px-3 py-1.5 rounded-lg bg-[#012169] text-white text-[11px] font-bold"
                    >
                      Ir para o Cartório Real
                    </button>
                  </div>
                )}

                <div className="bg-[var(--card)] border border-[var(--line)] rounded-2xl p-5 space-y-4">
                  <h3 className="font-display text-lg font-bold">Credenciais, Cargo & Conta</h3>
                  <div className="text-xs space-y-2">
                    <div>
                      <strong>Cargo / Título Atual:</strong>{' '}
                      {myOffices[0] || getGenderedCitizenNoun(liveMe.gender)}
                    </div>
                    {me.isRoyalMember && (
                      <div><strong>Casa Real:</strong> {me.royalHouseRole || 'Membro da Família Real'} (pode outorgar títulos)</div>
                    )}
                    <div><strong>Formação:</strong> {me.universityDegree || 'Nenhuma concluída ainda'}</div>
                    <div><strong>Ordem dos Advogados:</strong> {me.approvedBar ? 'Habilitado(a)' : 'Não habilitado(a)'}</div>
                    {me.bankName && (
                      <div><strong>Banco:</strong> {me.bankName} ({me.bankAccountNumber})</div>
                    )}
                  </div>

                  <div className="flex flex-wrap gap-2">
                    <button
                      type="button"
                      onClick={() => setProfileSubTab('docs')}
                      className="flex-1 py-2 px-3 rounded-xl bg-white/10 hover:bg-white/15 border border-white/15 text-xs font-bold"
                    >
                      Ver Documentos
                    </button>
                    <button
                      type="button"
                      onClick={() => setProfileSubTab('diplomas')}
                      className="flex-1 py-2 px-3 rounded-xl bg-white/10 hover:bg-white/15 border border-white/15 text-xs font-bold"
                    >
                      Ver Diplomas ({(me.universityDiplomas || []).length})
                    </button>
                  </div>

                  {!isRoyalAdmin && resignableOffices.length > 0 && (
                    <div className="p-3 rounded-xl bg-amber-500/15 border border-amber-400/35 space-y-2 text-xs">
                      <div className="font-bold text-amber-200">Renunciar ao Cargo Público</div>
                      {!confirmResign ? (
                        <button
                          type="button"
                          onClick={() => setConfirmResign(true)}
                          className="w-full py-2 rounded-lg bg-amber-500 text-slate-950 font-bold"
                        >
                          Renunciar ao Cargo
                        </button>
                      ) : (
                        <div className="space-y-2">
                          <p className="text-[11px] text-amber-100">
                            Confirma sua renúncia de <strong>{resignableOffices.join(', ')}</strong>? O cargo ficará vago imediatamente no banco e uma nota será publicada na Gazeta Oficial do Reino Unido.
                          </p>
                          <div className="flex gap-2">
                            <button
                              type="button"
                              disabled={busy}
                              onClick={handleResignOffice}
                              className="flex-1 py-1.5 rounded-lg bg-rose-600 text-white font-bold"
                            >
                              Confirmar Renúncia
                            </button>
                            <button
                              type="button"
                              onClick={() => setConfirmResign(false)}
                              className="px-3 py-1.5 rounded-lg border border-[var(--line)] text-white"
                            >
                              Cancelar
                            </button>
                          </div>
                        </div>
                      )}
                    </div>
                  )}

                  {isRealRoyalOwner && (
                    <div className="p-3.5 rounded-xl bg-amber-500/15 border border-amber-400/40 space-y-2 text-xs">
                      <div className="font-bold flex items-center gap-1.5 text-amber-200">
                        <CrownSvg className="w-4 h-4" /> Modo de Visualização
                      </div>
                      <button
                        type="button"
                        onClick={onTogglePreviewMode}
                        className="px-3 py-1.5 rounded-lg bg-[#1B4299] hover:bg-[#2352BA] text-white font-bold"
                      >
                        {citizenPreviewMode ? 'Voltar ao Modo Coroa Admin' : 'Simular Visão de Cidadão Comum'}
                      </button>
                    </div>
                  )}

                  <button
                    type="button"
                    onClick={onLogout}
                    className="w-full py-2.5 rounded-xl border border-amber-300/40 text-amber-200 font-bold text-xs hover:bg-amber-400/15 flex items-center justify-center gap-1.5"
                  >
                    <LogOut className="w-3.5 h-3.5" />
                    <span>Sair da Sessão</span>
                  </button>

                  {!isRealRoyalOwner && (
                    <div className="p-3 rounded-xl bg-rose-500/15 border border-rose-400/40 space-y-2 text-xs">
                      <div className="font-bold text-rose-200 flex items-center gap-1.5">
                        <AlertTriangle className="w-4 h-4" /> Excluir Minha Conta
                      </div>
                      {deleteStep === 0 && (
                        <button
                          type="button"
                          onClick={() => setDeleteStep(1)}
                          className="w-full py-2 rounded-lg border border-rose-400/50 text-rose-200 hover:bg-rose-600/20 font-bold flex items-center justify-center gap-1.5"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                          <span>Excluir Minha Conta</span>
                        </button>
                      )}
                      {deleteStep === 1 && (
                        <div className="space-y-2">
                          <p className="text-[11px] text-rose-100">
                            Tem certeza? Todos os seus cargos serão liberados e seus dados removidos permanentemente.
                          </p>
                          <div className="flex gap-2">
                            <button
                              type="button"
                              onClick={() => setDeleteStep(2)}
                              className="flex-1 py-1.5 rounded-lg bg-rose-600 text-white font-bold"
                            >
                              Sim, Prosseguir
                            </button>
                            <button
                              type="button"
                              onClick={() => setDeleteStep(0)}
                              className="px-3 py-1.5 rounded-lg border border-[var(--line)]"
                            >
                              Voltar
                            </button>
                          </div>
                        </div>
                      )}
                      {deleteStep === 2 && (
                        <div className="space-y-2">
                          <p className="text-[11px] text-rose-100">
                            Segunda confirmação: digite <strong>EXCLUIR</strong> abaixo para confirmar.
                          </p>
                          <input
                            type="text"
                            value={deleteText}
                            onChange={(e) => setDeleteText(e.target.value)}
                            placeholder="Digite EXCLUIR"
                            className="w-full px-2.5 py-1.5 rounded-lg bg-[var(--paper)] border border-rose-400/50 text-white"
                          />
                          <div className="flex gap-2">
                            <button
                              type="button"
                              disabled={busy || deleteText.trim().toUpperCase() !== 'EXCLUIR'}
                              onClick={handleDeleteAccount}
                              className="flex-1 py-1.5 rounded-lg bg-rose-600 text-white font-bold disabled:opacity-45"
                            >
                              Confirmar Exclusão Definitiva
                            </button>
                            <button
                              type="button"
                              onClick={() => {
                                setDeleteStep(0);
                                setDeleteText('');
                              }}
                              className="px-3 py-1.5 rounded-lg border border-[var(--line)]"
                            >
                              Cancelar
                            </button>
                          </div>
                        </div>
                      )}
                    </div>
                  )}
                </div>
              </div>
            </div>
          )}
        </div>
      )}

      {/* PAINEL DA COROA (ADMIN) */}
      {sub === 'royal_admin' && isRoyalAdmin && (
        <RoyalAdminView
          world={world}
          me={me}
          citizens={citizens}
          bills={bills}
          companies={companies}
          notaryDocs={notaryDocs}
          gazette={gazette}
          snapshot={snapshot}
          firebaseReady={firebaseReady}
          sessionToken={sessionToken}
          recoveryCode={recoveryCode}
          seasonalPreviewMode={seasonalPreviewMode}
          onSeasonalPreviewChange={onSeasonalPreviewChange}
          onSnapshot={onSnapshot}
          onFirebaseConnected={onFirebaseConnected}
          onFirebaseDisconnected={onFirebaseDisconnected}
          onNotify={onNotify}
        />
      )}
    </div>
  );
}
