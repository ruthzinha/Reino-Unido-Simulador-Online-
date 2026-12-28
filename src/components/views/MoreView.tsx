import React, { useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  ArrowLeft,
  Award,
  Baby,
  BadgeCheck,
  Banknote,
  BarChart3,
  BookOpen,
  Building2,
  Camera,
  CheckCircle2,
  CreditCard,
  Edit3,
  FileCheck2,
  FileText,
  GraduationCap,
  Heart,
  Home,
  Landmark,
  LineChart,
  LogOut,
  MapPin,
  Scale,
  Search,
  Sparkles,
  Ticket,
  Trash2,
  Trophy,
  User,
  UserX,
  Users,
} from 'lucide-react';
import {
  INSTITUTION_CAPACITIES,
  UK_ASSETS,
  UK_AVATARS,
  UK_NATIONS,
  UK_PROPERTIES_CATALOG,
  formatGBP,
  getNation,
  getNotaryFees,
  getParty,
  getPartyCodeOrLabel,
  getSeasonalGifts,
  getSectorLabel,
  getUkSeasonMode,
  hasUnifiedIdentityDoc,
  isLegacyRemovedNotaryDoc,
  isMonarchCitizen,
  isUnaffiliatedParty,
  parseFlexibleDecimal,
  type NationId,
  type SeasonalPreviewMode,
} from '../../data/ukData';
import type {
  ApprovalRating,
  BankTransaction,
  Bill,
  ChristmasClaim,
  Citizen,
  Company,
  GameSnapshot,
  GazetteEntry,
  IncorporationCertificate,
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
  buyListedProperty,
  buyProperty,
  chargePropertyRent,
  createFictionalPerson,
  createNotaryDoc,
  createOpinionPoll,
  deleteFictionalPerson,
  deleteMyAccount,
  deleteNotaryCertificate,
  divorceCivilMarriage,
  evictPropertyTenant,
  leaveOfficialResidence,
  leaveRentedProperty,
  managePropertyRental,
  managePropertySale,
  moveIntoProperty,
  notarySignDoc,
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
  royalSignNotaryDoc,
  submitApprovalRating,
  updateMyProfile,
  updateNotaryFees,
  voteOpinionPoll,
} from '../../services/worldService';
import {
  BIRTH_MONTH_OPTIONS,
  buildBirthCertificateViewData,
  buildIntelligentBirthCertificateCopy,
  formatParentRoleLabel,
  getNotaryAuthority,
} from '../../utils/birthCertificate';
import {
  getCitizenCommercialAccounts,
  isBrokerageCompany,
  isCommercialBankCompany,
  isPropertyMortgagedByLoan,
} from '../../utils/banking';
import {
  formatRelativeTime,
  getCitizenOffices,
  getResignableOffices,
  getPartyBadgeInlineStyle,
  getProfileTitleBadgeClass,
  getUniqueProfileBadges,
} from '../../utils/citizenOffices';
import {
  GENDER_OPTIONS,
  type GenderType,
  getGenderLabel,
  getGenderedCitizenNoun,
  getGenderedMaritalStatus,
  normalizeGender,
  resolveFamilyRoleLabel,
} from '../../utils/gender';
import { resizeAvatarToDataUrl, resizeCoverToDataUrl } from '../../utils/imageUpload';
import { getCitizenLinkedNotaryDocs, isDocLinkedToCitizen } from '../../utils/notaryDocumentMatcher';
import { AttachmentBadges, AttachmentPicker } from '../AttachmentControls';
import { ProfileDocumentsSection, type ProfileCredentialsTab } from '../ProfileDocumentsSection';
import {
  ExpandedUkIdentityCardModal,
  OfficialCertificateModal,
  UkIdentityCard,
} from '../UkIdentityCard';
import {
  CitizenAvatar,
  CrimsonWaxSealSvg,
  CrownSvg,
  GiftBoxSvg,
  RoyalCoatOfArmsSvg,
  VectorAvatarIcon,
} from '../UkSymbols';
import { BritishPassportModal } from '../BritishPassportModal';
import { BirthCertificateModal } from '../BirthCertificateModal';
import { getPassportNumber } from '../../utils/passport';
import { BankingView } from './BankingView';
import { StockExchangeView } from './StockExchangeView';
import { CompaniesView } from './CompaniesView';
import { PartyView } from './PartyView';
import { RoyalAdminView } from './RoyalAdminView';
import { UniversitiesPanel } from './UniversitiesPanel';

export type NotaryServiceId =
  | 'nascimento'
  | 'casamento_divorcio'
  | 'identidade'
  | 'passaporte'
  | 'irmandade'
  | 'lavratura';

interface MoreViewProps {
  initialSub?: string;
  embeddedNotary?: boolean;
  initialNotaryService?: NotaryServiceId;
  incorporationCertificates?: IncorporationCertificate[];
  world: WorldState;
  me: Citizen;
  citizens: Citizen[];
  companies: Company[];
  transactions?: BankTransaction[];
  notaryDocs: NotaryDocument[];
  approvals?: ApprovalRating[];
  polls?: OpinionPoll[];
  lotteryTickets?: LotteryTicket[];
  claims?: ChristmasClaim[];
  bills?: Bill[];
  gazette?: GazetteEntry[];
  isRoyalAdmin: boolean;
  isRealRoyalOwner?: boolean;
  citizenPreviewMode?: boolean;
  snapshot: GameSnapshot | null;
  firebaseReady?: boolean;
  sessionToken: string | null;
  recoveryCode?: string | null;
  seasonalPreviewMode?: SeasonalPreviewMode;
  onSeasonalPreviewChange?: (mode: SeasonalPreviewMode) => void;
  onSnapshot: (snap: GameSnapshot) => void;
  onFirebaseConnected?: () => void;
  onFirebaseDisconnected?: () => void;
  onLogout?: () => void;
  onTogglePreviewMode?: () => void;
  onOpenTutorial?: () => void;
  onClaimGift?: (giftKey: string, label: string, rewardGBP: number) => Promise<void>;
  onNavigate?: (tab: 'home' | 'comms' | 'powers' | 'elections' | 'gazette' | 'more', sub?: string) => void;
  onHideGlobalBack?: (hide: boolean) => void;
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

export function MoreView({
  initialSub,
  embeddedNotary = false,
  initialNotaryService,
  incorporationCertificates: incorporationCertificatesProp,
  world,
  me,
  citizens,
  companies,
  transactions = [],
  notaryDocs,
  approvals = [],
  polls = [],
  lotteryTickets = [],
  claims = [],
  bills = [],
  gazette = [],
  isRoyalAdmin,
  isRealRoyalOwner = false,
  citizenPreviewMode = false,
  snapshot,
  firebaseReady = false,
  sessionToken,
  recoveryCode = null,
  seasonalPreviewMode,
  onSeasonalPreviewChange,
  onSnapshot,
  onFirebaseConnected = () => {},
  onFirebaseDisconnected = () => {},
  onLogout = () => {},
  onTogglePreviewMode = () => {},
  onOpenTutorial = () => {},
  onClaimGift = async () => {},
  onNavigate,
  onHideGlobalBack,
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
  const selectedCompanyId = initialSub?.startsWith('companies:')
    ? initialSub.slice('companies:'.length)
    : undefined;
  const resolvedInitialSub: MoreSub = embeddedNotary
    ? 'notary'
    : initialSub === 'oxford'
    ? 'education'
    : initialSub === 'profile_edit'
    ? 'profile'
    : initialSub === 'notary_atos'
    ? 'notary'
    : initialSub === 'royal_admin' && !isRoyalAdmin
    ? 'hub'
    : initialSub?.startsWith('companies:')
    ? 'companies'
    : validSubs.has(initialSub as MoreSub)
    ? (initialSub as MoreSub)
    : 'hub';
  const [sub, setSub] = useState<MoreSub>(resolvedInitialSub);
  useEffect(() => {
    if (embeddedNotary) {
      setSub('notary');
      return;
    }
    if (sub === 'royal_admin' && !isRoyalAdmin) {
      setSub('hub');
    }
  }, [sub, isRoyalAdmin, embeddedNotary]);
  function goSub(nextSub: MoreSub) {
    if (onNavigate) {
      onNavigate('more', nextSub);
    } else {
      setSub(nextSub);
    }
  }
  const [searchQuery, setSearchQuery] = useState('');

  // Properties, Rentals & Sales state
  const [propertySubTab, setPropertySubTab] = useState<'mine' | 'for_rent' | 'for_sale' | 'rented_out'>('mine');
  const [rentPriceDrafts, setRentPriceDrafts] = useState<Record<string, string>>({});
  const [rentIntervalDrafts, setRentIntervalDrafts] = useState<Record<string, string>>({});
  const [salePriceDrafts, setSalePriceDrafts] = useState<Record<string, number>>({});

  // Lottery state
  const [lotNums, setLotNums] = useState<number[]>([3, 7, 14]);

  const incorporationCerts =
    incorporationCertificatesProp ?? snapshot?.incorporationCertificates ?? [];

  // Notary & Civil Registry state
  const [notarySubTab, setNotarySubTab] = useState<'civil' | 'gestao'>('civil');
  const [notaryService, setNotaryService] = useState<NotaryServiceId>(() => {
    if (initialNotaryService) return initialNotaryService;
    if (initialSub === 'notary_atos') return 'lavratura';
    return 'nascimento';
  });
  useEffect(() => {
    if (initialNotaryService) {
      setNotaryService(initialNotaryService);
      setNotarySubTab('civil');
    } else if (initialSub === 'notary_atos') {
      setNotaryService('lavratura');
      setNotarySubTab('civil');
    }
  }, [initialNotaryService, initialSub]);
  const [confirmDivorceModal, setConfirmDivorceModal] = useState(false);
  const [confirmDeleteNotaryDoc, setConfirmDeleteNotaryDoc] = useState<NotaryDocument | null>(null);
  const [deletingNotaryDocId, setDeletingNotaryDocId] = useState<string | null>(null);
  const [expandedNotaryIdDoc, setExpandedNotaryIdDoc] = useState<NotaryDocument | null>(null);
  const [expandedBirthCertDoc, setExpandedBirthCertDoc] = useState<NotaryDocument | null>(null);
  const [signingPassportId, setSigningPassportId] = useState<string | null>(null);
  const [signingBirthNotaryId, setSigningBirthNotaryId] = useState<string | null>(null);
  const [royalSigningBirthId, setRoyalSigningBirthId] = useState<string | null>(null);

  async function handleRoyalSignPassport(docId: string) {
    setSigningPassportId(docId);
    try {
      const next = await royalSignNotaryDoc(docId, sessionToken);
      onSnapshot(next);
      const updated = (next.notaryDocs || []).find((d) => d.id === docId);
      if (updated && expandedNotaryIdDoc?.id === docId) {
        setExpandedNotaryIdDoc(updated);
      }
      onNotify('Passaporte Britânico assinado e chancelado oficialmente pela Monarca!');
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Erro ao chancelar passaporte.');
    } finally {
      setSigningPassportId(null);
    }
  }

  async function handleNotarySignBirthCert(docId: string) {
    setSigningBirthNotaryId(docId);
    try {
      const next = await notarySignDoc(docId, sessionToken);
      onSnapshot(next);
      if (docId !== '__ALL__') {
        const updated = (next.notaryDocs || []).find((d) => d.id === docId);
        if (updated && expandedBirthCertDoc?.id === docId) {
          setExpandedBirthCertDoc(updated);
        }
      }
      onNotify(
        docId === '__ALL__'
          ? 'Todas as certidões pendentes receberam assinatura do Responsável pelo Cartório!'
          : 'Certidão de Nascimento assinada e liberada pelo Responsável pelo Cartório!'
      );
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Erro ao assinar certidão pelo Cartório.');
    } finally {
      setSigningBirthNotaryId(null);
    }
  }

  async function handleRoyalSignBirthCert(docId: string) {
    setRoyalSigningBirthId(docId);
    try {
      const next = await royalSignNotaryDoc(docId, sessionToken);
      onSnapshot(next);
      const updated = (next.notaryDocs || []).find((d) => d.id === docId);
      if (updated && expandedBirthCertDoc?.id === docId) {
        setExpandedBirthCertDoc(updated);
      }
      onNotify('Certidão de Nascimento assinada e chancelada pela Monarca!');
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Erro ao chancelar certidão.');
    } finally {
      setRoyalSigningBirthId(null);
    }
  }
  const [notType, setNotType] = useState<NotaryDocument['type']>('identidade_eleitoral');
  const [notTitle, setNotTitle] = useState(
    () => `Documento Oficial de Identidade e Registro Eleitoral · ${me.politicalName}`
  );
  const [notParties, setNotParties] = useState(me.politicalName);
  const [notHolderUid, setNotHolderUid] = useState(me.userId);
  useEffect(() => {
    if (notaryService === 'lavratura' && (notType === 'identidade_eleitoral' || notType === 'passaporte')) {
      setNotType('procuracao');
      setNotTitle('');
      setNotBody('');
    }
  }, [notaryService, notType]);
  const [notTargetUid, setNotTargetUid] = useState('');
  const [notBody, setNotBody] = useState(
    () =>
      `Solicitação formal de emissão do Documento Oficial de Identidade e Registro Eleitoral perante a Chancelaria da Coroa para ${me.politicalName}, circunscrição eleitoral de ${me.constituency || getNation(me.nation).capital} (${getNation(me.nation).name}).`
  );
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
  // Trava estrita: somente o Primeiro-Ministro ativo (ou Admin em caso de vacância de PM) pode nomear/gerenciar tabelas.
  const canAppointNotaryInMore =
    (!me.isRoyalty && world.pmUserId === me.userId) ||
    (Boolean(isRoyalAdmin) && !world.pmUserId);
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
  const [profCoverUrl, setProfCoverUrl] = useState(me.coverUrl || '');
  const [profRemoveAvatar, setProfRemoveAvatar] = useState(false);
  const [profRemoveCover, setProfRemoveCover] = useState(false);
  const [confirmResign, setConfirmResign] = useState(false);
  const [deleteStep, setDeleteStep] = useState<0 | 1 | 2>(0);
  const [deleteText, setDeleteText] = useState('');

  // Sincroniza o formulário apenas ao trocar de usuário ou entrar em "Editar Perfil" (evita resets por heartbeat)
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
    setProfCoverUrl(me.coverUrl || '');
    setProfRemoveAvatar(false);
    setProfRemoveCover(false);
  }, [me.userId, profileSubTab === 'edit']);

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
      avatarUrl: profRemoveAvatar ? '' : (profAvatarUrl || me.avatarUrl || ''),
      coverUrl: profRemoveCover ? '' : (profCoverUrl || me.coverUrl || ''),
    }),
    [
      me,
      profName,
      profGender,
      profHandle,
      profNation,
      profConst,
      profSlogan,
      profBio,
      profAvatar,
      profAvatarUrl,
      profCoverUrl,
      profRemoveAvatar,
      profRemoveCover,
    ]
  );

  const [busy, setBusy] = useState(false);

  const seasonMode = getUkSeasonMode(world.christmasMode);
  const seasonalGifts = getSeasonalGifts(seasonMode);
  const bankGift = seasonalGifts[6];
  const compGift = seasonalGifts[7];
  const todayClaimKeys = new Set(claims.filter((c) => c.day === world.day).map((c) => c.giftKey));

  const isPM = world.pmUserId === me.userId && !isRoyalAdmin;
  const myOffices = getCitizenOffices(me, world);
  const resignableOffices = getResignableOffices(me, world, companies);

  const authorizedCompanies = useMemo(
    () => companies.filter((c) => c.authorized),
    [companies]
  );
  const listedCompanies = useMemo(
    () => authorizedCompanies.filter((c) => Boolean(c.ipoActive)),
    [authorizedCompanies]
  );
  const commercialBanks = useMemo(
    () => authorizedCompanies.filter((c) => isCommercialBankCompany(c)),
    [authorizedCompanies]
  );
  const brokerages = useMemo(
    () => authorizedCompanies.filter((c) => isBrokerageCompany(c)),
    [authorizedCompanies]
  );
  const myBankAccounts = useMemo(
    () => getCitizenCommercialAccounts(me, companies),
    [me, companies]
  );
  const primaryBankAccount = myBankAccounts.find((a) => a.isPrimary) || myBankAccounts[0] || null;

  const propertyRentals: PropertyRentalListing[] = useMemo(
    () => (Array.isArray(snapshot?.propertyRentals) ? snapshot.propertyRentals : []),
    [snapshot?.propertyRentals]
  );
  const openTenders = (world.tenders || []).filter((t) => t.status === 'open');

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
          desc: `Saldo ${formatGBP(me.balanceGBP)} · ${commercialBanks.length} banco(s) · Extrato`,
          icon: Landmark,
          tone: 'from-emerald-500 to-green-700 shadow-emerald-900/40',
        },
        {
          id: 'stock_exchange' as const,
          title: 'Bolsa de Valores de Londres',
          desc: `Índice ${lseIndexNow} pts · ${listedCompanies.length} ações · ${brokerages.length} corretora(s)`,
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
          title: 'Meu Partido',
          desc: isUnaffiliatedParty(me.party)
            ? 'Sem partido · Escolha sua legenda'
            : `${getParty(me.party).shortName} · Mesa, Filiados & Alianças`,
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
  async function handleAffiliateParty(partyCode: string) {
    if (isMonarchCitizen(me) || me.isRoyalty) {
      onNotify('O Monarca permanece suprapartidário e não pode se filiar a legendas políticas.');
      return;
    }
    if (partyCode !== 'IND' && !hasUnifiedIdentityDoc(me, notaryDocs)) {
      onNotify('Para se filiar a um partido político, emita primeiro o Documento Oficial de Identidade e Registro Eleitoral no Cartório Real.');
      return;
    }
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
      setConfirmDivorceModal(false);
      onNotify('Divórcio civil averbado no Cartório e atualizado no perfil de ambos os cônjuges.');
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Erro ao registrar divórcio.');
    } finally {
      setBusy(false);
    }
  }

  async function handleDeleteNotaryCert(doc: NotaryDocument) {
    setDeletingNotaryDocId(doc.id);
    setBusy(true);
    try {
      const next = await deleteNotaryCertificate(doc.id, sessionToken);
      onSnapshot(next);
      setConfirmDeleteNotaryDoc(null);
      onNotify(
        doc.type === 'nascimento'
          ? 'Certidão de Nascimento excluída e vínculos familiares removidos de todos os perfis envolvidos.'
          : 'Certidão de Irmandade excluída e vínculo removido de ambos os perfis.'
      );
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Erro ao excluir certidão.');
    } finally {
      setDeletingNotaryDocId(null);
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
      onNotify(
        notaryAuth.canManage
          ? 'Certidão de Nascimento emitida, assinada pelo Cartório e vinculada ao perfil dos envolvidos!'
          : 'Solicitação de Certidão de Nascimento protocolada! Aguardando assinatura e liberação do Responsável pelo Cartório.'
      );
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Erro ao registrar Certidão de Nascimento.');
    } finally {
      setBusy(false);
    }
  }

  async function handleSaveNotaryFees(e: React.FormEvent) {
    e.preventDefault();
    const keys: Array<keyof NotaryFeesConfig> = [
      'surnameGBP',
      'birthCertGBP',
      'marriageGBP',
      'divorceGBP',
      'siblingGBP',
      'procuracaoGBP',
      'certidaoGBP',
      'contratoGBP',
    ];
    const parsed: Partial<NotaryFeesConfig> = {};
    for (const k of keys) {
      const n = parseFlexibleDecimal(feeDraft[k]);
      if (!Number.isFinite(n) || n < 0) {
        onNotify('Informe valores válidos (maiores ou iguais a £0) para todas as taxas do Cartório.');
        return;
      }
      parsed[k] = Math.round(n * 100) / 100;
    }
    setBusy(true);
    try {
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

  async function handleBuyProperty(propId: string) {
    if (busy) return;
    if (!primaryBankAccount) {
      onNotify('É necessário abrir uma conta no banco para comprar imóveis.');
      return;
    }
    setBusy(true);
    try {
      const next = await buyProperty(propId, sessionToken);
      onSnapshot(next);
      onNotify('Casa comprada com sucesso! O imóvel já está disponível na aba "Meus Imóveis". Clique em "Morar aqui" se desejar torná-lo sua residência oficial.');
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
      onNotify('Casa alugada com sucesso! O aluguel inicial foi pago à conta principal do proprietário e o imóvel já está disponível na aba "Meus Imóveis".');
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
      const afterListing = (next.propertyRentals || []).find((r) => r.id === listingId);
      if (afterListing && !afterListing.tenantId) {
        onNotify('O inquilino não possuía saldo suficiente. O contrato foi encerrado e a região dele retornou ao local original.');
      } else {
        onNotify('Aluguel do ciclo cobrado e creditado na sua conta bancária principal!');
      }
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Erro ao cobrar aluguel.');
    } finally {
      setBusy(false);
    }
  }

  async function handleLeaveOfficialResidence() {
    if (busy) return;
    setBusy(true);
    try {
      const next = await leaveOfficialResidence(sessionToken);
      onSnapshot(next);
      const natName = next.currentUser ? getNation(next.currentUser.nation).name : '';
      onNotify(`Você saiu da residência oficial. Sua região ativa voltou para ${natName}.`);
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Erro ao sair da casa.');
    } finally {
      setBusy(false);
    }
  }

  async function handleEvictPropertyTenant(listingId: string, tenantName?: string | null) {
    if (busy) return;
    setBusy(true);
    try {
      const next = await evictPropertyTenant(listingId, sessionToken);
      onSnapshot(next);
      onNotify(`Contrato encerrado! ${tenantName || 'O inquilino'} foi removido do imóvel e retornou à região original.`);
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Erro ao expulsar inquilino.');
    } finally {
      setBusy(false);
    }
  }

  async function handleManagePropertySale(propertyId: string, forSale: boolean, salePriceGBP: number) {
    if (busy) return;
    if (forSale && me.residencePropertyId === propertyId) {
      onNotify('Você não pode colocar à venda um imóvel onde está morando. Clique em "Sair da Casa" primeiro.');
      return;
    }
    const exactPrice = Number.isFinite(salePriceGBP) ? Math.round(salePriceGBP) : 0;
    if (exactPrice < 100 || exactPrice > 50_000_000) {
      onNotify('Informe um preço de venda válido entre £100 e £50.000.000.');
      return;
    }
    setBusy(true);
    try {
      const next = await managePropertySale(propertyId, { forSale, salePriceGBP: exactPrice }, sessionToken);
      onSnapshot(next);
      onNotify(
        forSale
          ? `Casa colocada à venda por ${formatGBP(exactPrice)}!`
          : 'Casa retirada do anúncio de venda.'
      );
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Erro ao configurar venda.');
    } finally {
      setBusy(false);
    }
  }

  async function handleBuyListedProperty(listingId: string) {
    if (busy) return;
    if (!primaryBankAccount) {
      onNotify('É necessário abrir uma conta no banco para comprar imóveis.');
      return;
    }
    setBusy(true);
    try {
      const next = await buyListedProperty(listingId, sessionToken);
      onSnapshot(next);
      onNotify('Casa comprada com sucesso! A posse definitiva foi transferida para sua conta e o imóvel já está disponível na aba "Meus Imóveis".');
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
      const natName = next.currentUser ? getNation(next.currentUser.nation).name : '';
      onNotify(`Contrato de aluguel encerrado. Sua região ativa é ${natName}.`);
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
        notType === 'identidade_eleitoral' || notType === 'passaporte';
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
        notType === 'identidade_eleitoral'
          ? 'Documento Oficial de Identidade e Registro Eleitoral emitido! Emolumento creditado ao Tesouro do Reino Unido.'
          : 'Documento protocolado no Cartório Real! Emolumento creditado ao Tesouro do Reino Unido.'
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
      const dataUrl = await resizeAvatarToDataUrl(file, 256, 0.82);
      setProfAvatarUrl(dataUrl);
      setProfRemoveAvatar(false);
      onNotify('Foto de perfil carregada! Clique em "Salvar Alterações" para gravar permanentemente.');
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Erro ao processar foto.');
    } finally {
      e.target.value = '';
    }
  }

  async function handleProfileCoverPick(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const dataUrl = await resizeCoverToDataUrl(file, 800, 300, 0.82);
      setProfCoverUrl(dataUrl);
      setProfRemoveCover(false);
      onNotify('Foto de capa carregada! Clique em "Salvar Alterações" para gravar permanentemente.');
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Erro ao processar imagem de capa.');
    } finally {
      e.target.value = '';
    }
  }

  async function handleSaveProfile(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    try {
      const avatarChanged = !profRemoveAvatar && profAvatarUrl && profAvatarUrl !== (me.avatarUrl || '');
      const coverChanged = !profRemoveCover && profCoverUrl && profCoverUrl !== (me.coverUrl || '');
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
          ...(profRemoveAvatar ? { avatarUrl: '', removeAvatar: true } : avatarChanged ? { avatarUrl: profAvatarUrl } : {}),
          ...(profRemoveCover ? { coverUrl: '', removeCover: true } : coverChanged ? { coverUrl: profCoverUrl } : {}),
        },
        sessionToken
      );
      setProfRemoveAvatar(false);
      setProfRemoveCover(false);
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
      {/* HUB DIRECTORY (6 Governa Blocks) */}
      {sub === 'hub' && (
        <div className="space-y-6">
          <div className="rounded-3xl bg-gradient-to-r from-[#121F46] via-[#172554] to-[#560B1E] text-white p-5 sm:p-6 flex flex-wrap items-center justify-between gap-4 shadow-sm border border-amber-300/20">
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
                onClick={() => goSub('profile')}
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
                          else goSub(item.id);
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

      {/* SISTEMA BANCÁRIO PESSOAL */}
      {sub === 'bank' && (
        <BankingView
          initialTab="minha_conta"
          world={world}
          me={me}
          citizens={citizens}
          companies={companies}
          transactions={transactions}
          propertyRentals={propertyRentals}
          isRoyalAdmin={isRoyalAdmin}
          sessionToken={sessionToken}
          onSnapshot={onSnapshot}
          onSubScreenActive={onHideGlobalBack}
          onNotify={onNotify}
        />
      )}

      {/* BOLSA DE VALORES DE LONDRES (LSE) */}
      {sub === 'stock_exchange' && (
        <StockExchangeView
          world={world}
          me={me}
          companies={companies}
          sessionToken={sessionToken}
          onSnapshot={onSnapshot}
          onSubScreenActive={onHideGlobalBack}
          onNotify={onNotify}
        />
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

      {/* EMPRESAS DO REINO UNIDO (MINHAS EMPRESAS, TODAS AS EMPRESAS, JUNTA COMERCIAL & FICHAS) */}
      {sub === 'companies' && (
        <CompaniesView
          selectedCompanyId={selectedCompanyId}
          world={world}
          me={me}
          citizens={citizens}
          companies={companies}
          transactions={transactions}
          incorporationCertificates={incorporationCerts}
          propertyRentals={propertyRentals}
          isRoyalAdmin={isRoyalAdmin}
          sessionToken={sessionToken}
          onSnapshot={onSnapshot}
          onNotify={onNotify}
          onNavigate={onNavigate}
        />
      )}

      {/* IMÓVEIS, MORADIA, VENDA & ALUGUÉIS */}
      {sub === 'properties' && (() => {
        const myOwnedIds = me.ownedProperties || [];
        const hasActiveBankAccount = Boolean(primaryBankAccount);
        const myRentedListings = propertyRentals.filter((r) => r.tenantId === me.userId);
        const marketRentalListings = propertyRentals.filter(
          (r) => r.forRent && !r.tenantId && (Boolean(r.ownerCompanyId) || r.ownerId !== me.userId)
        );
        const marketSaleListings = propertyRentals.filter(
          (r) => r.forSale && (r.salePriceGBP || 0) >= 100
        );
        const activeRentedContracts = propertyRentals.filter((r) => Boolean(r.tenantId));
        const activeNationObj = getNation(me.nation);
        const originalNationObj = getNation(me.originalNation || me.nation);
        const nowTs = Date.now();
        const myPropertiesCount = myOwnedIds.length + myRentedListings.length;

        const propTabs: Array<{ id: 'mine' | 'for_rent' | 'for_sale' | 'rented_out'; label: string; count: number }> = [
          { id: 'mine', label: 'Meus Imóveis', count: myPropertiesCount },
          { id: 'for_rent', label: 'Para Alugar', count: marketRentalListings.length },
          { id: 'for_sale', label: 'À Venda', count: marketSaleListings.length },
          { id: 'rented_out', label: 'Casas Alugadas', count: activeRentedContracts.length },
        ];

        return (
          <div className="space-y-5">
            {/* Cabeçalho + 2 Cards Principais */}
            <div className="bg-[var(--card)] border border-[var(--line)] rounded-2xl p-5 space-y-4">
              <div>
                <h3 className="font-display text-lg font-bold text-white">
                  Casas, Moradia Oficial, Venda & Aluguéis
                </h3>
                <p className="text-xs text-[var(--ink-soft)] mt-0.5">
                  Compre, venda ou alugue imóveis de outros jogadores. Ao alugar ou clicar em <strong>Morar aqui</strong>, a casa torna-se sua residência oficial e ativa sua região nos Poderes.
                </p>
              </div>

              {!hasActiveBankAccount && (
                <div className="p-3.5 rounded-xl bg-amber-500/15 border border-amber-400/45 flex flex-wrap items-center justify-between gap-3 text-xs">
                  <div className="text-amber-100">
                    <strong>Conta bancária obrigatória:</strong> É necessário abrir uma conta no banco para comprar, alugar ou anunciar imóveis.
                  </div>
                  <button
                    type="button"
                    onClick={() => goSub('bank')}
                    className="px-3 py-1.5 rounded-lg bg-[#d4af37] hover:bg-[#e5c453] text-[#071124] font-bold whitespace-nowrap"
                  >
                    Abrir Conta no Banco
                  </button>
                </div>
              )}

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
                      <div className="text-[10px] text-[var(--ink-soft)] mt-0.5">
                        Região original de registro: <strong className="text-slate-200">{originalNationObj.name}</strong>
                      </div>
                    </div>
                  </div>
                  {me.residencePropertyId && (
                    <button
                      type="button"
                      disabled={busy}
                      onClick={handleLeaveOfficialResidence}
                      className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-rose-400/40 text-rose-200 hover:bg-rose-500/15 text-[11px] font-bold whitespace-nowrap shrink-0 disabled:opacity-50"
                    >
                      <LogOut className="w-3.5 h-3.5" />
                      <span>Sair da Casa</span>
                    </button>
                  )}
                </div>

                <div className="p-3.5 rounded-xl bg-[var(--paper)] border border-[var(--line)] flex items-center justify-between gap-3">
                  <div className="flex items-center gap-3 min-w-0">
                    <Banknote className="w-5 h-5 text-emerald-300 shrink-0" />
                    <div className="min-w-0">
                      <div className="text-[11px] text-[var(--ink-soft)]">Conta Bancária Principal para Vendas & Aluguéis</div>
                      <div className="font-bold text-white truncate">
                        {primaryBankAccount
                          ? `${primaryBankAccount.bankName} · Ag ${primaryBankAccount.branchCode} · Conta ${primaryBankAccount.accountNumber}`
                          : 'Nenhuma conta aberta'}
                      </div>
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => goSub('bank')}
                    className="px-3 py-1.5 rounded-lg bg-white/10 hover:bg-white/15 border border-[var(--line)] text-[11px] font-bold text-white whitespace-nowrap shrink-0"
                  >
                    {primaryBankAccount ? 'Gerenciar Banco' : 'Abrir Conta'}
                  </button>
                </div>
              </div>
            </div>

            {/* Menu Horizontal de 4 Sub-abas */}
            <div className="flex items-center gap-2 overflow-x-auto pb-1 border-b border-[var(--line)]">
              {propTabs.map((tab) => {
                const active = propertySubTab === tab.id;
                return (
                  <button
                    key={tab.id}
                    type="button"
                    onClick={() => setPropertySubTab(tab.id)}
                    className={`inline-flex items-center gap-2 px-4 py-2.5 rounded-t-xl text-xs font-bold whitespace-nowrap transition-colors border-b-2 ${
                      active
                        ? 'bg-[var(--card)] border-[#D4AF37] text-[#F3D87C]'
                        : 'border-transparent text-[var(--ink-soft)] hover:text-white hover:bg-white/5'
                    }`}
                  >
                    <span>{tab.label}</span>
                    <span
                      className={`px-1.5 py-0.5 rounded-md font-mono-num text-[10px] ${
                        active ? 'bg-[#D4AF37]/20 text-[#F3D87C]' : 'bg-white/10 text-slate-300'
                      }`}
                    >
                      {tab.count}
                    </span>
                  </button>
                );
              })}
            </div>

            {/* ABA 1: MEUS IMÓVEIS */}
            {propertySubTab === 'mine' && (
              <div className="space-y-4">
                {myOwnedIds.length === 0 && myRentedListings.length === 0 ? (
                  <div className="p-6 rounded-2xl bg-[var(--card)] border border-[var(--line)] text-center space-y-3">
                    <Home className="w-8 h-8 text-[var(--ink-soft)] mx-auto" />
                    <div className="text-sm font-bold text-white">Você ainda não possui nem aluga nenhum imóvel.</div>
                    <p className="text-xs text-[var(--ink-soft)] max-w-md mx-auto">
                      Explore casas disponíveis para alugar ou compre seu primeiro imóvel na aba <strong>À Venda</strong>.
                    </p>
                    <div className="flex flex-wrap items-center justify-center gap-2">
                      <button
                        type="button"
                        onClick={() => setPropertySubTab('for_rent')}
                        className="px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-bold"
                      >
                        Ver Casas para Alugar
                      </button>
                      <button
                        type="button"
                        onClick={() => setPropertySubTab('for_sale')}
                        className="px-4 py-2 rounded-xl bg-[#D4AF37] hover:bg-[#e5c453] text-[#071124] text-xs font-bold"
                      >
                        Ver Imóveis à Venda
                      </button>
                    </div>
                  </div>
                ) : (
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                    {myOwnedIds.map((pid) => {
                      const catalogMatch = UK_PROPERTIES_CATALOG.find((item) => item.id === pid);
                      const listing = propertyRentals.find(
                        (r) => r.ownerId === me.userId && r.propertyId === pid && !r.ownerCompanyId
                      );
                      const p = catalogMatch
                        ? catalogMatch
                        : listing
                        ? {
                            id: listing.propertyId,
                            name: listing.propertyName,
                            location: listing.location,
                            nation: listing.nation,
                            priceGBP: listing.estimatedValueGBP || listing.salePriceGBP || 1500,
                            tier: listing.tier,
                          }
                        : null;
                      if (!p) return null;
                      const nat = getNation(p.nation);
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
                        salePriceDrafts[p.id] ?? (listing?.salePriceGBP ?? p.priceGBP);
                      const parsedSalePrice = Number.isFinite(draftSalePrice)
                        ? Math.round(draftSalePrice)
                        : 0;

                      const intervalDays = Math.max(1, listing?.rentIntervalDays || 20);
                      const lastCharged = listing?.lastRentChargedAt || listing?.rentedAt || 0;
                      const nextDueAt = lastCharged + intervalDays * 86_400_000;
                      const msRemaining = Math.max(0, nextDueAt - nowTs);
                      const daysRemaining = Math.ceil(msRemaining / 86_400_000);
                      const canChargeNow = Boolean(listing?.tenantId && msRemaining <= 0);
                      const mortgagedLoan = isPropertyMortgagedByLoan(me.userId, p.id, companies);

                      return (
                        <div
                          key={`own_${p.id}`}
                          className={`bg-[var(--card)] border rounded-2xl p-4 space-y-3 ${
                            mortgagedLoan
                              ? 'border-rose-400/50'
                              : isLivingHere
                              ? 'border-amber-400/60'
                              : 'border-[var(--line)]'
                          }`}
                        >
                          <div className="flex items-start justify-between gap-2">
                            <div>
                              <div className="text-[11px] font-semibold text-emerald-300">
                                Imóvel Próprio · {nat.name} · {p.tier}
                              </div>
                              <div className="font-bold text-sm text-white mt-0.5">{p.name}</div>
                              <div className="text-xs text-[var(--ink-soft)]">{p.location}</div>
                              {mortgagedLoan && (
                                <div className="mt-1 inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-rose-500/15 border border-rose-400/35 text-[10px] font-bold text-rose-200">
                                  Garantia Ativa · {mortgagedLoan.bankName}
                                </div>
                              )}
                            </div>
                            <div className="flex flex-col items-end gap-1.5 shrink-0">
                              {isLivingHere ? (
                                <>
                                  <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-[#D4AF37] text-[#071124] text-[11px] font-bold whitespace-nowrap">
                                    <CheckCircle2 className="w-3 h-3" />
                                    <span>Residência Atual</span>
                                  </span>
                                  <button
                                    type="button"
                                    disabled={busy}
                                    onClick={handleLeaveOfficialResidence}
                                    className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg border border-rose-400/40 text-rose-200 hover:bg-rose-500/15 text-[11px] font-bold whitespace-nowrap disabled:opacity-50"
                                  >
                                    <LogOut className="w-3 h-3" />
                                    <span>Sair da Casa</span>
                                  </button>
                                </>
                              ) : (
                                <button
                                  type="button"
                                  disabled={busy}
                                  onClick={() => handleMoveIntoProperty(p.id)}
                                  className="px-3 py-1.5 rounded-lg bg-amber-400 hover:bg-amber-300 text-slate-950 text-xs font-bold whitespace-nowrap"
                                >
                                  Morar aqui
                                </button>
                              )}
                            </div>
                          </div>

                          {/* Bloco Independente de Aluguel (permitido mesmo morando no imóvel) */}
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
                              <div className="p-2.5 rounded-xl bg-[var(--paper)] border border-sky-400/30 space-y-2">
                                <div className="flex flex-wrap items-center justify-between gap-2 text-[11px]">
                                  <span className="text-sky-100">
                                    Inquilino atual: <strong className="text-white">{listing.tenantName}</strong>
                                  </span>
                                  {canChargeNow ? (
                                    <span className="inline-flex items-center gap-1 font-bold text-emerald-300">
                                      <CheckCircle2 className="w-3.5 h-3.5" />
                                      <span>Cobrança liberada!</span>
                                    </span>
                                  ) : (
                                    <span className="text-sky-200">
                                      Próxima cobrança em <strong className="font-mono-num text-white">{daysRemaining} dia(s)</strong> (ciclo {intervalDays}d)
                                    </span>
                                  )}
                                </div>
                                <div className="flex flex-wrap items-center gap-2">
                                  <button
                                    type="button"
                                    disabled={busy || !canChargeNow}
                                    onClick={() => handleChargePropertyRent(listing.id)}
                                    className={`flex-1 px-3 py-1.5 rounded-lg text-[11px] font-bold whitespace-nowrap ${
                                      canChargeNow
                                        ? 'bg-emerald-600 hover:bg-emerald-500 text-white'
                                        : 'bg-slate-700/70 text-slate-400 cursor-not-allowed'
                                    }`}
                                  >
                                    Cobrar Aluguel ({formatGBP(listing.rentPriceGBP)})
                                  </button>
                                  <button
                                    type="button"
                                    disabled={busy}
                                    onClick={() => handleEvictPropertyTenant(listing.id, listing.tenantName)}
                                    className="inline-flex items-center justify-center gap-1 px-3 py-1.5 rounded-lg border border-rose-400/45 text-rose-200 hover:bg-rose-500/15 text-[11px] font-bold whitespace-nowrap disabled:opacity-50"
                                  >
                                    <UserX className="w-3.5 h-3.5" />
                                    <span>Expulsar Inquilino</span>
                                  </button>
                                </div>
                              </div>
                            )}
                          </div>

                          {/* Bloco Independente de Venda (bloqueado se morando na casa) */}
                          <div className="pt-3 border-t border-[var(--line)] space-y-2 text-xs">
                            <div className="flex items-center justify-between gap-2">
                              <span className="font-semibold text-[var(--ink-soft)]">Venda Direta:</span>
                              <span className="font-bold text-white">
                                {mortgagedLoan
                                  ? 'Bloqueada por Hipoteca'
                                  : listing?.forSale
                                  ? `À venda por ${formatGBP(listing.salePriceGBP || parsedSalePrice)}`
                                  : isLivingHere
                                  ? 'Desocupe para vender'
                                  : 'Não está à venda'}
                              </span>
                            </div>
                            {mortgagedLoan ? (
                              <div className="p-2.5 rounded-xl bg-rose-500/10 border border-rose-400/30 text-[11px] text-rose-200">
                                Este imóvel está vinculado como garantia de empréstimo ativo no{' '}
                                <strong className="text-white">{mortgagedLoan.bankName}</strong>. Venda e
                                transferência permanecem bloqueadas até a quitação da dívida.
                              </div>
                            ) : isLivingHere && !listing?.forSale ? (
                              <div className="p-2.5 rounded-xl bg-amber-500/10 border border-amber-400/35 flex flex-wrap items-center justify-between gap-2 text-[11px] text-amber-100">
                                <span>
                                  Você está morando aqui. Clique em <strong>Sair da Casa</strong> primeiro para liberar a opção de venda.
                                </span>
                                <button
                                  type="button"
                                  disabled
                                  className="px-2.5 py-1.5 rounded-lg bg-slate-700/70 text-slate-400 text-[11px] font-bold whitespace-nowrap cursor-not-allowed"
                                >
                                  Colocar à Venda
                                </button>
                              </div>
                            ) : (
                              <div className="flex flex-wrap items-center gap-2">
                                <label className="text-[11px] text-[var(--ink-soft)] shrink-0">
                                  Preço:
                                </label>
                                <div className="inline-flex items-center rounded-lg bg-[var(--paper)] border border-[var(--line)] px-2 py-1">
                                  <span className="text-[11px] font-bold text-amber-300 mr-1">£</span>
                                  <input
                                    type="text"
                                    inputMode="numeric"
                                    value={draftSalePrice > 0 ? draftSalePrice.toLocaleString('pt-BR') : ''}
                                    placeholder="0"
                                    onChange={(e) => {
                                      const digits = e.target.value.replace(/\D/g, '');
                                      const nextNum = digits ? Math.min(50_000_000, Number.parseInt(digits, 10) || 0) : 0;
                                      setSalePriceDrafts((prev) => ({ ...prev, [p.id]: nextNum }));
                                    }}
                                    className="w-24 bg-transparent font-mono-num text-white text-xs outline-none"
                                  />
                                </div>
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
                                  className="px-2.5 py-1.5 rounded-lg bg-indigo-600 hover:bg-indigo-500 text-white text-[11px] font-bold whitespace-nowrap disabled:opacity-50"
                                >
                                  {busy ? 'Processando...' : 'Salvar Preço'}
                                </button>
                                <button
                                  type="button"
                                  disabled={busy}
                                  onClick={() =>
                                    handleManagePropertySale(p.id, !listing?.forSale, parsedSalePrice)
                                  }
                                  className={`px-2.5 py-1.5 rounded-lg text-[11px] font-bold whitespace-nowrap disabled:opacity-50 ${
                                    listing?.forSale
                                      ? 'bg-rose-600/80 hover:bg-rose-600 text-white'
                                      : 'bg-amber-500 hover:bg-amber-400 text-slate-950'
                                  }`}
                                >
                                  {busy
                                    ? 'Processando...'
                                    : listing?.forSale
                                    ? 'Retirar da Venda'
                                    : 'Colocar à Venda'}
                                </button>
                              </div>
                            )}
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
                                Imóvel Alugado (Inquilino) · {nat.name} · Senhorio: {r.ownerName}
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

                          <div className="pt-2 border-t border-[var(--line)] flex flex-wrap justify-end gap-2">
                            {isLivingHere && (
                              <button
                                type="button"
                                disabled={busy}
                                onClick={handleLeaveOfficialResidence}
                                className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg border border-amber-400/40 text-amber-200 hover:bg-amber-500/15 text-[11px] font-bold whitespace-nowrap"
                              >
                                <LogOut className="w-3.5 h-3.5" />
                                <span>Sair da Casa</span>
                              </button>
                            )}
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
                )}
              </div>
            )}

            {/* ABA 2: PARA ALUGAR */}
            {propertySubTab === 'for_rent' && (
              <div className="space-y-3">
                <h4 className="font-display text-base font-bold text-white">
                  Casas Disponíveis para Alugar ({marketRentalListings.length})
                </h4>
                {marketRentalListings.length === 0 ? (
                  <div className="p-5 rounded-2xl bg-[var(--card)] border border-[var(--line)] text-xs text-[var(--ink-soft)]">
                    Nenhum proprietário anunciou casas para aluguel no momento.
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
                              {r.ownerCompanyId ? 'Imobiliária:' : 'Proprietário:'}{' '}
                              <strong className="text-white">{r.ownerName}</strong> · Ciclo: {intervalDays} dias
                            </div>
                          </div>
                          {!hasActiveBankAccount ? (
                            <button
                              type="button"
                              onClick={() =>
                                onNotify('É necessário abrir uma conta no banco para alugar imóveis.')
                              }
                              className="w-full py-2 rounded-xl bg-slate-700/80 hover:bg-slate-700 text-amber-200 text-xs font-bold whitespace-nowrap"
                            >
                              Abra uma conta no banco para alugar
                            </button>
                          ) : (
                            <button
                              type="button"
                              disabled={busy}
                              onClick={() => handleRentListedProperty(r.id)}
                              className="w-full py-2 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-bold whitespace-nowrap disabled:opacity-50"
                            >
                              {busy ? 'Processando...' : `Alugar Casa (${formatGBP(r.rentPriceGBP)})`}
                            </button>
                          )}
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>
            )}

            {/* ABA 3: À VENDA */}
            {propertySubTab === 'for_sale' && (
              <div className="space-y-6">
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
                        const sellerComp = r.ownerCompanyId
                          ? companies.find((c) => c.id === r.ownerCompanyId) || null
                          : null;
                        const sellerIsBank = Boolean(sellerComp && isCommercialBankCompany(sellerComp));
                        const isOwner =
                          r.ownerId === me.userId ||
                          Boolean(
                            r.ownerCompanyId &&
                              companies.some((c) => c.id === r.ownerCompanyId && c.ownerId === me.userId)
                          );
                        const alreadyOwned = myOwnedIds.includes(r.propertyId);
                        const exactSalePrice = Math.round(Number(r.salePriceGBP) || 0);
                        const hasFunds = me.balanceGBP >= exactSalePrice;
                        return (
                          <div key={`sale_${r.id}`} className="bg-[var(--card)] border border-amber-400/35 rounded-2xl p-4 space-y-3">
                            <div className="flex items-center justify-between gap-2 text-[11px]">
                              <span className="font-bold text-amber-300">{nat.name} · {r.tier}</span>
                              <span className="font-mono-num font-bold text-emerald-300">
                                {formatGBP(exactSalePrice)}
                              </span>
                            </div>
                            <div>
                              <div className="font-bold text-sm text-white">{r.propertyName}</div>
                              <div className="text-xs text-[var(--ink-soft)]">{r.location}</div>
                              <div className="text-[11px] text-[var(--ink-soft)] mt-1">
                                {sellerIsBank ? 'Banco Credor:' : r.ownerCompanyId ? 'Imobiliária:' : 'Vendedor:'}{' '}
                                <strong className="text-white">{r.ownerName}</strong>
                                {r.seizedFromName ? (
                                  <span className="ml-1.5 text-[10px] font-semibold text-rose-300">
                                    · Imóvel Retomado
                                  </span>
                                ) : r.isCompanyBuilt ? (
                                  <span className="ml-1.5 text-[10px] font-semibold text-amber-300">
                                    · Obra Nova
                                  </span>
                                ) : null}
                              </div>
                            </div>
                            {isOwner ? (
                              <div className="w-full py-2 px-3 text-center rounded-xl bg-white/5 border border-white/10 text-[11px] font-bold text-amber-200">
                                Seu imóvel anunciado à venda
                              </div>
                            ) : !hasActiveBankAccount ? (
                              <button
                                type="button"
                                onClick={() =>
                                  onNotify('É necessário abrir uma conta no banco para comprar imóveis.')
                                }
                                className="w-full py-2 rounded-xl bg-slate-700/80 hover:bg-slate-700 text-amber-200 text-xs font-bold whitespace-nowrap"
                              >
                                Abra uma conta no banco para comprar
                              </button>
                            ) : (
                              <button
                                type="button"
                                disabled={busy || alreadyOwned || !hasFunds}
                                onClick={() => handleBuyListedProperty(r.id)}
                                className="w-full py-2 rounded-xl bg-amber-500 hover:bg-amber-400 text-slate-950 text-xs font-bold whitespace-nowrap disabled:opacity-50"
                              >
                                {busy
                                  ? 'Processando...'
                                  : alreadyOwned
                                  ? 'Você já possui este modelo'
                                  : !hasFunds
                                  ? `Saldo insuficiente (${formatGBP(exactSalePrice)})`
                                  : `Comprar Imóvel (${formatGBP(exactSalePrice)})`}
                              </button>
                            )}
                          </div>
                        );
                      })}
                    </div>
                  )}
                </div>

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
                          ) : !hasActiveBankAccount ? (
                            <button
                              type="button"
                              onClick={() =>
                                onNotify('É necessário abrir uma conta no banco para comprar imóveis.')
                              }
                              className="w-full py-2 rounded-xl bg-slate-700/80 hover:bg-slate-700 text-amber-200 text-xs font-bold"
                            >
                              Abra uma conta no banco para comprar
                            </button>
                          ) : (
                            <button
                              type="button"
                              disabled={busy || me.balanceGBP < p.priceGBP}
                              onClick={() => handleBuyProperty(p.id)}
                              className="w-full py-2 rounded-xl bg-[#012169] hover:bg-[#172554] text-white text-xs font-bold disabled:opacity-50"
                            >
                              {busy
                                ? 'Processando...'
                                : me.balanceGBP < p.priceGBP
                                ? `Saldo insuficiente (${formatGBP(p.priceGBP)})`
                                : `Comprar por ${formatGBP(p.priceGBP)}`}
                            </button>
                          )}
                        </div>
                      );
                    })}
                  </div>
                </div>
              </div>
            )}

            {/* ABA 4: CASAS ALUGADAS (CONTRATOS ATIVOS) */}
            {propertySubTab === 'rented_out' && (
              <div className="space-y-3">
                <h4 className="font-display text-base font-bold text-white">
                  Casas com Contrato de Aluguel Ativo ({activeRentedContracts.length})
                </h4>
                {activeRentedContracts.length === 0 ? (
                  <div className="p-5 rounded-2xl bg-[var(--card)] border border-[var(--line)] text-xs text-[var(--ink-soft)]">
                    Nenhum contrato de aluguel ativo no momento.
                  </div>
                ) : (
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                    {activeRentedContracts.map((r) => {
                      const nat = getNation(r.nation);
                      const ownerComp = r.ownerCompanyId
                        ? companies.find((c) => c.id === r.ownerCompanyId)
                        : undefined;
                      const isOwnerOrAdmin =
                        r.ownerId === me.userId ||
                        Boolean(ownerComp && ownerComp.ownerId === me.userId) ||
                        Boolean(me.isRoyalty);
                      const isTenant = r.tenantId === me.userId;
                      const intervalDays = Math.max(1, r.rentIntervalDays || 20);
                      const lastCharged = r.lastRentChargedAt || r.rentedAt || 0;
                      const msRemaining = Math.max(0, lastCharged + intervalDays * 86_400_000 - nowTs);
                      const daysRemaining = Math.ceil(msRemaining / 86_400_000);
                      const canChargeNow = msRemaining <= 0;

                      return (
                        <div
                          key={`active_rent_${r.id}`}
                          className="bg-[var(--card)] border border-sky-400/35 rounded-2xl p-4 space-y-3"
                        >
                          <div className="flex items-start justify-between gap-2">
                            <div>
                              <div className="text-[11px] font-bold text-sky-300">
                                {nat.name} · {r.tier}
                              </div>
                              <div className="font-bold text-sm text-white mt-0.5">{r.propertyName}</div>
                              <div className="text-xs text-[var(--ink-soft)]">{r.location}</div>
                            </div>
                            <span className="font-mono-num text-xs font-bold text-emerald-300 shrink-0">
                              {formatGBP(r.rentPriceGBP)} / {intervalDays}d
                            </span>
                          </div>

                          <div className="p-3 rounded-xl bg-[var(--paper)] border border-[var(--line)] space-y-1 text-xs">
                            <div className="flex items-center justify-between gap-2">
                              <span className="text-[var(--ink-soft)]">Proprietário:</span>
                              <strong className="text-white">{r.ownerName}</strong>
                            </div>
                            <div className="flex items-center justify-between gap-2">
                              <span className="text-[var(--ink-soft)]">Inquilino:</span>
                              <strong className="text-sky-200">{r.tenantName || '—'}</strong>
                            </div>
                            <div className="flex items-center justify-between gap-2 text-[11px]">
                              <span className="text-[var(--ink-soft)]">Renovação:</span>
                              <span className={canChargeNow ? 'font-bold text-emerald-300' : 'text-sky-200'}>
                                {canChargeNow
                                  ? 'Cobrança liberada'
                                  : `Em ${daysRemaining} dia(s) (ciclo ${intervalDays}d)`}
                              </span>
                            </div>
                          </div>

                          {isOwnerOrAdmin && (
                            <div className="flex flex-wrap items-center gap-2">
                              {r.ownerId === me.userId && !r.ownerCompanyId && (
                                <button
                                  type="button"
                                  disabled={busy || !canChargeNow}
                                  onClick={() => handleChargePropertyRent(r.id)}
                                  className={`flex-1 px-3 py-2 rounded-xl text-xs font-bold whitespace-nowrap ${
                                    canChargeNow
                                      ? 'bg-emerald-600 hover:bg-emerald-500 text-white'
                                      : 'bg-slate-700/70 text-slate-400 cursor-not-allowed'
                                  }`}
                                >
                                  Cobrar Aluguel ({formatGBP(r.rentPriceGBP)})
                                </button>
                              )}
                              <button
                                type="button"
                                disabled={busy}
                                onClick={() => handleEvictPropertyTenant(r.id, r.tenantName)}
                                className="inline-flex items-center justify-center gap-1.5 flex-1 px-3 py-2 rounded-xl border border-rose-400/45 text-rose-200 hover:bg-rose-500/15 text-xs font-bold whitespace-nowrap disabled:opacity-50"
                              >
                                <UserX className="w-3.5 h-3.5" />
                                <span>Expulsar Inquilino</span>
                              </button>
                            </div>
                          )}

                          {isTenant && (
                            <div className="flex justify-end">
                              <button
                                type="button"
                                disabled={busy}
                                onClick={() => handleLeaveRentedProperty(r.id)}
                                className="px-3 py-1.5 rounded-xl border border-rose-400/40 text-rose-200 hover:bg-rose-500/15 text-xs font-bold whitespace-nowrap"
                              >
                                Encerrar Aluguel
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
        );
      })()}

      {/* MEU PARTIDO, MESAS DIRETORAS & ALIANÇAS */}
      {sub === 'parties' && (
        <PartyView
          world={world}
          me={me}
          citizens={citizens}
          elections={snapshot?.elections || []}
          notaryDocs={notaryDocs}
          sessionToken={sessionToken}
          onSnapshot={onSnapshot}
          onOpenNotary={() => {
            setNotaryService('lavratura');
            if (onNavigate) onNavigate('more', 'notary_atos');
            else setSub('notary');
          }}
          onNotify={onNotify}
        />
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
              notType === 'identidade_eleitoral' ||
              notType === 'passaporte'
            ? notaryFees.certidaoGBP
            : notType === 'contrato'
            ? notaryFees.contratoGBP
            : 0;

        const visibleNotaryDocs = notaryDocs.filter((d) => !isLegacyRemovedNotaryDoc(d));

        const nonRoyaltyCitizensList = citizens.filter((c) => !c.isRoyalty);

        return (
          <div className="space-y-4">
            {/* Banner Institucional do Cartório Público */}
            <div className="bg-gradient-to-r from-[#172554] via-[#012169] to-[#16346B] border border-[#D4AF37]/35 rounded-2xl p-4 sm:p-5 text-white shadow-sm space-y-3">
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div>
                  <div className="inline-flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-wider text-[#D4AF37]">
                    <Landmark className="w-3.5 h-3.5" />
                    <span>Instituição Pública do Reino Unido · Não Empresarial</span>
                  </div>
                  <h2 className="font-display text-xl sm:text-2xl font-bold mt-0.5">
                    Cartório Público Civil &amp; Família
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
                    <span className="px-3 py-1.5 rounded-xl bg-[#172554] border border-[#D4AF37]/40 text-[#D4AF37] font-bold">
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
                <div className="p-2.5 rounded-xl bg-[#121F46]/45 border border-white/10">
                  <span className="text-[10px] uppercase tracking-wider text-blue-200/75 block">Responsável Atual</span>
                  <strong className="text-white">
                    {notaryAuth.hasAppointedStaff
                      ? `${notaryAuth.headName} (Nomeado pelo PM)`
                      : 'Administração do Jogo (Assume automaticamente enquanto vago)'}
                  </strong>
                </div>
                <div className="p-2.5 rounded-xl bg-[#121F46]/45 border border-white/10">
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
            <div className="flex items-center gap-1.5 p-1.5 rounded-2xl bg-[#172554] border border-[#1E3560] overflow-x-auto no-scrollbar">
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
                {/* Grade compacta de 6 serviços modulares do Cartório (3 colunas x 2 linhas) */}
                <div className="grid grid-cols-3 gap-2.5">
                  {(
                    [
                      {
                        id: 'nascimento' as NotaryServiceId,
                        label: 'Nascimento',
                        icon: Baby,
                        iconColor: 'text-rose-300',
                        bgTint: 'bg-rose-500/15',
                      },
                      {
                        id: 'casamento_divorcio' as NotaryServiceId,
                        label: 'Casamento & Divórcio',
                        icon: Heart,
                        iconColor: 'text-red-300',
                        bgTint: 'bg-red-500/15',
                      },
                      {
                        id: 'identidade' as NotaryServiceId,
                        label: 'Identidade',
                        icon: CreditCard,
                        iconColor: 'text-sky-300',
                        bgTint: 'bg-sky-500/15',
                      },
                      {
                        id: 'passaporte' as NotaryServiceId,
                        label: 'Passaporte',
                        icon: BookOpen,
                        iconColor: 'text-indigo-300',
                        bgTint: 'bg-indigo-500/15',
                      },
                      {
                        id: 'irmandade' as NotaryServiceId,
                        label: 'Irmandade',
                        icon: Users,
                        iconColor: 'text-emerald-300',
                        bgTint: 'bg-emerald-500/15',
                      },
                      {
                        id: 'lavratura' as NotaryServiceId,
                        label: 'Lavratura',
                        icon: FileText,
                        iconColor: 'text-amber-300',
                        bgTint: 'bg-amber-500/15',
                      },
                    ] as const
                  ).map((tile) => {
                    const Icon = tile.icon;
                    const active = notaryService === tile.id;
                    return (
                      <button
                        key={tile.id}
                        type="button"
                        onClick={() => {
                          setNotaryService(tile.id);
                          if (tile.id === 'identidade') {
                            const targetCit = citizens.find((x) => x.userId === (notHolderUid || me.userId)) || me;
                            setNotType('identidade_eleitoral');
                            setNotTitle(
                              `Documento Oficial de Identidade e Registro Eleitoral · ${targetCit.politicalName}`
                            );
                            setNotParties(targetCit.politicalName);
                            setNotBody(
                              `Solicitação formal de emissão do Documento Oficial de Identidade e Registro Eleitoral perante a Chancelaria da Coroa para ${targetCit.politicalName}, circunscrição eleitoral de ${targetCit.constituency || getNation(targetCit.nation).capital} (${getNation(targetCit.nation).name}).`
                            );
                          } else if (tile.id === 'passaporte') {
                            const targetCit = citizens.find((x) => x.userId === (notHolderUid || me.userId)) || me;
                            setNotType('passaporte');
                            setNotTitle(`Passaporte Britânico Oficial · ${targetCit.politicalName}`);
                            setNotParties(targetCit.politicalName);
                            setNotBody(
                              `Solicitação de Passaporte Oficial de Sua Majestade para ${targetCit.politicalName}, cidadão(ã) de ${getNation(targetCit.nation).name}, válido para deslocamentos e representações oficiais.`
                            );
                          } else if (tile.id === 'lavratura') {
                            if (notType === 'identidade_eleitoral' || notType === 'passaporte') {
                              setNotType('procuracao');
                              setNotTitle('');
                              setNotParties(me.politicalName);
                              setNotBody('');
                            }
                          }
                        }}
                        className={`flex flex-col items-center justify-center gap-1.5 px-2 py-2.5 rounded-2xl border text-center transition-all ${
                          active
                            ? 'bg-[#172554] border-[#d4af37] shadow-[0_0_0_1px_rgba(212,175,55,0.45)]'
                            : 'bg-[#172554]/85 border-[#1e3560] hover:border-[#d4af37]/50 hover:bg-[#172554]/70'
                        }`}
                      >
                        <div className={`w-8 h-8 rounded-xl flex items-center justify-center ${tile.bgTint}`}>
                          <Icon className={`w-4 h-4 ${tile.iconColor}`} />
                        </div>
                        <span
                          className={`text-[10.5px] sm:text-[11px] font-bold leading-tight ${
                            active ? 'text-[#f2d388]' : 'text-slate-200'
                          }`}
                        >
                          {tile.label}
                        </span>
                      </button>
                    );
                  })}
                </div>

                {notaryService === 'nascimento' && (() => {
                  const pendingBirthReleaseDocs = visibleNotaryDocs.filter(
                    (d) => d.type === 'nascimento' && d.notarySignatureStatus === 'pending'
                  );
                  return (
                  <div className="space-y-5">
                {pendingBirthReleaseDocs.length > 0 && (
                  <div className="bg-[#121F46] border border-[#D4AF37]/50 rounded-2xl p-4 sm:p-5 space-y-3 text-xs">
                    <div className="flex flex-wrap items-center justify-between gap-2 border-b border-white/15 pb-2.5">
                      <div>
                        <div className="text-[10px] font-bold uppercase tracking-wider text-[#F2D388]">
                          Solicitações Pendentes de Liberação · Registro Civil
                        </div>
                        <h3 className="font-display text-base font-bold text-white">
                          Aguardando Assinatura do Responsável pelo Cartório ({pendingBirthReleaseDocs.length})
                        </h3>
                      </div>
                      {notaryAuth.canManage && pendingBirthReleaseDocs.length > 1 && (
                        <button
                          type="button"
                          disabled={Boolean(signingBirthNotaryId)}
                          onClick={() => handleNotarySignBirthCert('__ALL__')}
                          className="px-3 py-1.5 rounded-xl bg-[#D4AF37] hover:bg-[#E8C966] disabled:opacity-50 text-[#071124] text-xs font-bold"
                        >
                          {signingBirthNotaryId === '__ALL__'
                            ? 'Assinando todas...'
                            : `Assinar & Liberar Todas (${pendingBirthReleaseDocs.length})`}
                        </button>
                      )}
                    </div>
                    <div className="space-y-2 max-h-64 overflow-y-auto pr-1">
                      {pendingBirthReleaseDocs.map((pDoc) => {
                        const bv = buildBirthCertificateViewData({
                          doc: pDoc,
                          citizens,
                          fictionalPeople: fictionalPeopleList,
                          notaryDocs,
                          world,
                          monarchName: world.monarchName,
                        });
                        return (
                          <div
                            key={pDoc.id}
                            className="p-3 rounded-xl bg-[#172554] border border-white/15 flex flex-wrap items-center justify-between gap-2.5"
                          >
                            <div className="min-w-0 flex-1">
                              <div className="font-bold text-white truncate">
                                {bv.childFullNameUpper}
                              </div>
                              <div className="text-[11px] text-blue-100/80 truncate">
                                Solicitado por {pDoc.authorName} · {bv.birthInWords} ·{' '}
                                <span className="text-amber-300 font-semibold">
                                  [AGUARDANDO ASSINATURA DO RESPONSÁVEL PELO CARTÓRIO]
                                </span>
                              </div>
                            </div>
                            <div className="flex flex-wrap items-center gap-2 shrink-0">
                              <button
                                type="button"
                                onClick={() => setExpandedBirthCertDoc(pDoc)}
                                className="px-3 py-1.5 rounded-lg bg-white/10 hover:bg-white/20 text-white text-[11px] font-semibold"
                              >
                                Visualizar
                              </button>
                              {notaryAuth.canManage && (
                                <button
                                  type="button"
                                  disabled={signingBirthNotaryId === pDoc.id}
                                  onClick={() => handleNotarySignBirthCert(pDoc.id)}
                                  className="px-3 py-1.5 rounded-lg bg-[#D4AF37] hover:bg-[#E8C966] disabled:opacity-50 text-[#071124] text-[11px] font-bold"
                                >
                                  {signingBirthNotaryId === pDoc.id
                                    ? 'Assinando...'
                                    : 'Assinar & Liberar Certidão'}
                                </button>
                              )}
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  </div>
                )}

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
                    {notaryAuth.canManage
                      ? `Emitir & Assinar Certidão de Nascimento (${formatGBP(notaryFees.birthCertGBP)})`
                      : `Solicitar Certidão de Nascimento (${formatGBP(notaryFees.birthCertGBP)})`}
                  </button>
                </form>

                {/* Averbação Rápida de Filiação & Árvore Familiar */}
                <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
                  <div className="lg:col-span-6">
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
                  </div>

                  <div className="lg:col-span-6">
                    <div className="bg-[var(--card)] border border-[var(--line)] rounded-2xl p-5 space-y-2.5 text-xs">
                      <h3 className="font-display text-base font-bold">
                        Minha Árvore &amp; Vínculos Familiares ({(me.familyLinks || []).length})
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
                </div>
                  );
                })()}

                {notaryService === 'casamento_divorcio' && (() => {
                  const divorceDocs = notaryDocs
                    .filter((d) => d.type === 'divorcio')
                    .sort((a, b) => (b.createdAt || 0) - (a.createdAt || 0));
                  const isMarried = me.maritalStatus === 'casado';
                  return (
                    <div className="space-y-5">
                      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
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
                            onClick={() => {
                              const el = document.getElementById('cartorio-divorcio-section');
                              el?.scrollIntoView({ behavior: 'smooth', block: 'start' });
                            }}
                            className="px-4 py-2 rounded-xl bg-rose-600 hover:bg-rose-500 text-white font-bold"
                          >
                            Ir para Divórcio ({formatGBP(notaryFees.divorceGBP)})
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
                        </div>

                        <div id="cartorio-divorcio-section" className="lg:col-span-6 space-y-4">
                          <div className="rounded-2xl bg-[var(--card)] border border-[#D4AF37]/35 p-5 space-y-4">
                            <div className="flex flex-wrap items-start justify-between gap-3 border-b border-[var(--line)] pb-3">
                              <div className="space-y-1">
                                <h3 className="font-display text-lg font-bold text-white">
                                  Divórcio Civil · Cartório Público
                                </h3>
                                <p className="text-xs text-[var(--ink-soft)] leading-relaxed">
                                  Dissolve o vínculo matrimonial, atualiza automaticamente o estado civil para divorciado(a) no perfil de ambos os cônjuges e publica a averbação no acervo público.
                                </p>
                              </div>
                              <span className="px-3 py-1 rounded-xl bg-[#D4AF37]/15 border border-[#D4AF37]/40 text-[#F5D77A] font-bold font-mono-num text-xs shrink-0">
                                Taxa: {formatGBP(notaryFees.divorceGBP)}
                              </span>
                            </div>

                            {isMarried ? (
                              <div className="p-4 rounded-2xl bg-[var(--paper)] border border-rose-400/35 space-y-3 text-xs">
                                <div className="flex flex-wrap items-center justify-between gap-2">
                                  <div>
                                    <div className="text-[10px] font-bold uppercase tracking-wider text-rose-300">
                                      Casamento Ativo Identificado
                                    </div>
                                    <div className="text-sm font-bold text-white mt-0.5">
                                      {me.politicalName} &amp; {me.spouseName || 'Cônjuge'}
                                    </div>
                                    <div className="text-[var(--ink-soft)] mt-0.5">
                                      Estado civil atual: <strong>{getGenderedMaritalStatus(me.maritalStatus, me.gender, me.spouseName)}</strong>
                                    </div>
                                  </div>
                                  <button
                                    type="button"
                                    disabled={busy}
                                    onClick={() => setConfirmDivorceModal(true)}
                                    className="px-4 py-2.5 rounded-xl bg-rose-600 hover:bg-rose-500 text-white font-bold text-xs transition-colors disabled:opacity-50"
                                  >
                                    Solicitar e Averbar Divórcio ({formatGBP(notaryFees.divorceGBP)})
                                  </button>
                                </div>
                              </div>
                            ) : (
                              <div className="p-4 rounded-2xl bg-[var(--paper)] border border-[var(--line)] space-y-1 text-xs">
                                <div className="font-bold text-white">Nenhum casamento civil ativo</div>
                                <p className="text-[var(--ink-soft)]">
                                  Seu estado civil atual é <strong>{getGenderedMaritalStatus(me.maritalStatus, me.gender, me.spouseName)}</strong>. Apenas cidadãos casados podem solicitar averbação de divórcio.
                                </p>
                              </div>
                            )}
                          </div>
                        </div>
                      </div>

                      <div className="rounded-2xl bg-[var(--card)] border border-[var(--line)] p-5 space-y-3">
                        <h4 className="font-display text-base font-bold text-white">
                          Registro Público de Divórcios Averbados ({divorceDocs.length})
                        </h4>
                        {divorceDocs.length === 0 ? (
                          <p className="text-xs text-[var(--ink-soft)]">
                            Nenhuma averbação de divórcio registrada até o momento.
                          </p>
                        ) : (
                          <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5">
                            {divorceDocs.map((d) => {
                              const isRoyalSigned = d.signatureStatus === 'signed';
                              return (
                                <div
                                  key={d.id}
                                  className="rounded-xl p-[6px] shadow-md"
                                  style={{
                                    background:
                                      'repeating-linear-gradient(45deg, #F3DDD9 0px, #F3DDD9 3px, #C87B78 3px, #C87B78 4.5px, #E6B5B0 4.5px, #E6B5B0 7px, #B54C4E 7px, #B54C4E 8px)',
                                  }}
                                >
                                  <div className="relative bg-[#FBF7EC] border-2 border-[#C5A059] p-4 text-[#111827] space-y-2.5 text-xs overflow-hidden">
                                    <div className="pointer-events-none absolute inset-1.5 border border-[#B54C4E]/30" />
                                    <div className="relative z-10 flex items-center justify-between gap-2 border-b border-[#D8C59B] pb-2">
                                      <div className="flex items-center gap-2 min-w-0">
                                        <RoyalCoatOfArmsSvg className="w-7 h-7 shrink-0" />
                                        <span className="text-[10px] font-bold uppercase tracking-wider text-[#6F1D1B] font-mono-num truncate">
                                          {d.crownNumber || d.protocol}
                                        </span>
                                      </div>
                                      <span
                                        className={`px-2 py-0.5 rounded text-[9px] font-bold uppercase border shrink-0 ${
                                          isRoyalSigned
                                            ? 'bg-emerald-700/15 border-emerald-700/35 text-emerald-900'
                                            : 'bg-amber-700/15 border-amber-700/35 text-[#6F1D1B]'
                                        }`}
                                      >
                                        {isRoyalSigned ? 'Selo Real' : 'Aguardando Real'}
                                      </span>
                                    </div>
                                    <div
                                      className="relative z-10 font-bold text-sm text-[#0F172A]"
                                      style={{ fontFamily: "'Fraunces', Georgia, serif" }}
                                    >
                                      {d.title}
                                    </div>
                                    <div className="relative z-10 text-[#374151]">
                                      Partes: <strong>{d.parties}</strong>
                                    </div>
                                    <div className="relative z-10 pt-2 border-t border-[#D8C59B] flex items-center justify-between gap-2">
                                      <div className="flex items-center gap-1.5 text-[11px] text-[#4B5563]">
                                        <CrimsonWaxSealSvg className="w-6 h-6 shrink-0" />
                                        <span>Averbado em {new Date(d.createdAt).toLocaleDateString('pt-BR')}</span>
                                      </div>
                                      <button
                                        type="button"
                                        onClick={() =>
                                          setCertPreview({
                                            title: d.title,
                                            subtitle: 'Chancelaria da Coroa · Averbação de Divórcio Civil',
                                            protocol: d.protocol,
                                            crownNumber: d.crownNumber,
                                            issuedAt: d.createdAt,
                                            parties: d.parties,
                                            body: d.body,
                                            signatureStatus: d.signatureStatus || 'pending_royal',
                                            royalSignedBy: d.royalSignedBy,
                                            royalSignedAt: d.royalSignedAt,
                                            royalSealCode: d.royalSealCode,
                                          })
                                        }
                                        className="px-2.5 py-1 rounded-lg bg-[#6F1D1B] hover:bg-[#8A2522] text-[#FBF7EC] text-[10px] font-bold shrink-0"
                                      >
                                        Visualizar Averbação
                                      </button>
                                    </div>
                                  </div>
                                </div>
                              );
                            })}
                          </div>
                        )}
                      </div>
                    </div>
                  );
                })()}

                {notaryService === 'irmandade' && (() => {
                  const siblingLinks = (me.familyLinks || []).filter((l) => l.relation === 'irmao');
                  return (
                    <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
                      <div className="lg:col-span-6 space-y-4">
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

                      <div className="lg:col-span-6">
                        <div className="bg-[var(--card)] border border-[var(--line)] rounded-2xl p-5 space-y-3 text-xs">
                          <h3 className="font-display text-base font-bold">
                            Vínculos de Irmandade Registrados ({siblingLinks.length})
                          </h3>
                          {siblingLinks.length === 0 ? (
                            <p className="text-[var(--ink-soft)]">
                              Nenhum vínculo de irmandade civil registrado ainda.
                            </p>
                          ) : (
                            <div className="space-y-2">
                              {siblingLinks.map((link) => {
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
                                          title: 'Certidão de Irmandade',
                                          protocol: `REG-${link.id.slice(-6).toUpperCase()}`,
                                          issuedAt: link.createdAt,
                                          parties: `${me.politicalName} · ${link.targetName}`,
                                          body: `Averbação oficial de vínculo de irmandade (${roleLabel}, modalidade ${link.type}) entre ${me.politicalName} e ${link.targetName}${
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
                  );
                })()}

                {notaryService === 'identidade' && (() => {
                  const hasMyId = hasUnifiedIdentityDoc(me, notaryDocs);
                  const idDocs = visibleNotaryDocs
                    .filter((d) => d.type === 'identidade_eleitoral')
                    .sort((a, b) => (b.createdAt || 0) - (a.createdAt || 0));
                  const myIdDocs = idDocs.filter(
                    (d) =>
                      d.holderUserId === me.userId ||
                      d.authorId === me.userId ||
                      (d.involvedUserIds || []).includes(me.userId)
                  );
                  const displayIdDocs = notaryAuth.canManage ? idDocs : myIdDocs;
                  return (
                    <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
                      <form onSubmit={handleCreateNotary} className="lg:col-span-5 bg-[var(--card)] border border-[var(--line)] rounded-2xl p-5 space-y-3 h-fit text-xs">
                        <div className="flex items-center justify-between gap-2">
                          <h3 className="font-display text-lg font-bold">Identidade Nacional</h3>
                          <span className="font-mono-num text-amber-300 font-bold">
                            Taxa: {formatGBP(notaryFees.certidaoGBP)}
                          </span>
                        </div>
                        <p className="text-[11px] text-[var(--ink-soft)] leading-relaxed">
                          Emita e consulte o Documento Nacional de Identidade e Registro Eleitoral unificado do Reino Unido.
                        </p>
                        {notaryAuth.canManage && (
                          <label className="block">
                            <span className="text-[11px] text-[var(--ink-soft)] block mb-1">
                              Titular do Documento de Identidade
                            </span>
                            <select
                              value={notHolderUid}
                              onChange={(e) => {
                                const uid = e.target.value;
                                setNotHolderUid(uid);
                                const c = citizens.find((x) => x.userId === uid);
                                if (c) {
                                  setNotType('identidade_eleitoral');
                                  setNotParties(c.politicalName);
                                  setNotTitle(
                                    `Documento Oficial de Identidade e Registro Eleitoral · ${c.politicalName}`
                                  );
                                  setNotBody(
                                    `Solicitação formal de emissão do Documento Oficial de Identidade e Registro Eleitoral perante a Chancelaria da Coroa para ${c.politicalName}, circunscrição eleitoral de ${c.constituency || getNation(c.nation).capital} (${getNation(c.nation).name}).`
                                  );
                                }
                              }}
                              className="w-full px-3 py-2 rounded-xl border border-[var(--line)] bg-[var(--paper)]"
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
                        <div className="p-3.5 rounded-xl bg-[#121F46]/60 border border-[#D4AF37]/35 space-y-1.5 text-[11px] text-amber-50/90">
                          <div className="font-bold text-[#F2D388]">
                            Cartão Oficial Unificado
                          </div>
                          <p className="leading-relaxed">
                            Unifica Identidade Civil e Registro Eleitoral, gerando seu Nº de Registro Oficial único e habilitando voto e candidatura.
                          </p>
                          <p className="text-amber-200/80">
                            Emolumento: <strong className="font-mono-num">{formatGBP(notaryFees.certidaoGBP)}</strong> (recolhido ao Tesouro).
                          </p>
                        </div>
                        <button
                          type="submit"
                          disabled={busy}
                          onClick={() => {
                            const targetCit = citizens.find((x) => x.userId === (notHolderUid || me.userId)) || me;
                            setNotType('identidade_eleitoral');
                            setNotParties(targetCit.politicalName);
                            setNotTitle(
                              `Documento Oficial de Identidade e Registro Eleitoral · ${targetCit.politicalName}`
                            );
                            if (!notBody) {
                              setNotBody(
                                `Solicitação formal de emissão do Documento Oficial de Identidade e Registro Eleitoral perante a Chancelaria da Coroa para ${targetCit.politicalName}, circunscrição eleitoral de ${targetCit.constituency || getNation(targetCit.nation).capital} (${getNation(targetCit.nation).name}).`
                              );
                            }
                          }}
                          className="w-full py-2.5 rounded-xl bg-[#012169] hover:bg-[#0B2D7A] border border-[#D4AF37]/45 text-[#F2D388] font-bold transition-colors"
                        >
                          Emitir Identidade &amp; Registro Eleitoral ({formatGBP(notaryFees.certidaoGBP)})
                        </button>
                      </form>

                      <div className="lg:col-span-7 space-y-4">
                        <div className="bg-[var(--card)] border border-[var(--line)] rounded-2xl p-5 space-y-3">
                          <h3 className="font-display text-base font-bold text-white">
                            Meu Cartão Oficial de Identidade
                          </h3>
                          {hasMyId ? (
                            <UkIdentityCard citizen={me} />
                          ) : (
                            <p className="text-xs text-[var(--ink-soft)]">
                              Você ainda não emitiu seu Documento Oficial de Identidade e Registro Eleitoral. Use o formulário ao lado para solicitar a emissão.
                            </p>
                          )}
                        </div>

                        <div className="bg-[var(--card)] border border-[var(--line)] rounded-2xl p-5 space-y-3 text-xs">
                          <h4 className="font-display text-base font-bold text-white">
                            {notaryAuth.canManage
                              ? `Identidades Emitidas (${displayIdDocs.length})`
                              : `Minhas Identidades Emitidas (${displayIdDocs.length})`}
                          </h4>
                          {displayIdDocs.length === 0 ? (
                            <p className="text-[var(--ink-soft)]">
                              Nenhum documento de identidade emitido ainda.
                            </p>
                          ) : (
                            <div className="space-y-2.5 max-h-80 overflow-y-auto">
                              {displayIdDocs.map((d) => {
                                const isRoyalSigned = d.signatureStatus === 'signed';
                                return (
                                  <div
                                    key={d.id}
                                    className="p-3.5 rounded-xl bg-gradient-to-br from-[#121F46] via-[#172554] to-[#122E6B] border border-[#D4AF37]/45 space-y-2 text-white"
                                  >
                                    <div className="flex items-center justify-between gap-2 pb-2 border-b border-white/15">
                                      <div className="flex items-center gap-2 min-w-0">
                                        <RoyalCoatOfArmsSvg className="w-7 h-7 shrink-0" />
                                        <div className="min-w-0">
                                          <div className="text-[10px] font-bold uppercase tracking-wider text-[#F2D388] font-mono-num">
                                            Chancelaria da Coroa · {d.crownNumber || d.protocol}
                                          </div>
                                          <div className="text-[11px] text-blue-100/80 truncate">
                                            Emissão: {new Date(d.createdAt).toLocaleDateString('pt-BR')}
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
                                        {isRoyalSigned ? 'Selo Real' : 'Aguardando Real'}
                                      </span>
                                    </div>
                                    <div className="text-sm font-bold">{d.title}</div>
                                    <div className="text-blue-100/85">Titular: {d.parties}</div>
                                    <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-white/15">
                                      <button
                                        type="button"
                                        onClick={() => setExpandedNotaryIdDoc(d)}
                                        className="px-3 py-1 rounded-lg bg-[#D4AF37] hover:bg-[#F2D388] text-[#071124] text-[10px] font-bold"
                                      >
                                        Visualizar Documento
                                      </button>
                                      <span className="font-serif italic text-[11px] text-amber-200/90">
                                        {isRoyalSigned
                                          ? `${d.royalSignedBy || 'Monarca R.'} · Selo Real Validado`
                                          : 'Aguardando Assinatura Real'}
                                      </span>
                                    </div>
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

                {notaryService === 'passaporte' && (() => {
                  const passportDocs = visibleNotaryDocs
                    .filter((d) => d.type === 'passaporte')
                    .sort((a, b) => (b.createdAt || 0) - (a.createdAt || 0));
                  const myPassportDocs = passportDocs.filter(
                    (d) =>
                      d.holderUserId === me.userId ||
                      d.authorId === me.userId ||
                      (d.involvedUserIds || []).includes(me.userId)
                  );
                  const displayPassports = notaryAuth.canManage ? passportDocs : myPassportDocs;
                  return (
                    <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
                      <form onSubmit={handleCreateNotary} className="lg:col-span-5 bg-[var(--card)] border border-[var(--line)] rounded-2xl p-5 space-y-3 h-fit text-xs">
                        <div className="flex items-center justify-between gap-2">
                          <h3 className="font-display text-lg font-bold">Passaporte Britânico</h3>
                          <span className="font-mono-num text-amber-300 font-bold">
                            Taxa: {formatGBP(notaryFees.certidaoGBP)}
                          </span>
                        </div>
                        <p className="text-[11px] text-[var(--ink-soft)] leading-relaxed">
                          Emissão e consulta do Passaporte Oficial de Sua Majestade para deslocamentos internacionais e representações oficiais.
                        </p>
                        {notaryAuth.canManage && (
                          <label className="block">
                            <span className="text-[11px] text-[var(--ink-soft)] block mb-1">
                              Titular do Passaporte
                            </span>
                            <select
                              value={notHolderUid}
                              onChange={(e) => {
                                const uid = e.target.value;
                                setNotHolderUid(uid);
                                const c = citizens.find((x) => x.userId === uid);
                                if (c) {
                                  setNotType('passaporte');
                                  setNotParties(c.politicalName);
                                  setNotTitle(`Passaporte Britânico Oficial · ${c.politicalName}`);
                                  setNotBody(
                                    `Solicitação de Passaporte Oficial de Sua Majestade para ${c.politicalName}, cidadão(ã) de ${getNation(c.nation).name}, válido para deslocamentos e representações oficiais.`
                                  );
                                }
                              }}
                              className="w-full px-3 py-2 rounded-xl border border-[var(--line)] bg-[var(--paper)]"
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
                        <div className="p-3.5 rounded-xl bg-[#121F46]/60 border border-[#D4AF37]/35 space-y-1.5 text-[11px] text-amber-50/90">
                          <div className="font-bold text-[#F2D388]">
                            Passaporte Oficial de Sua Majestade
                          </div>
                          <p className="leading-relaxed">
                            Registra seu passaporte britânico no acervo da Chancelaria da Coroa para deslocamentos e representações oficiais.
                          </p>
                          <p className="text-amber-200/80">
                            Emolumento: <strong className="font-mono-num">{formatGBP(notaryFees.certidaoGBP)}</strong> (recolhido ao Tesouro).
                          </p>
                        </div>
                        <button
                          type="submit"
                          disabled={busy}
                          onClick={() => {
                            const targetCit = citizens.find((x) => x.userId === (notHolderUid || me.userId)) || me;
                            setNotType('passaporte');
                            setNotParties(targetCit.politicalName);
                            setNotTitle(`Passaporte Britânico Oficial · ${targetCit.politicalName}`);
                            setNotBody(
                              `Solicitação de Passaporte Oficial de Sua Majestade para ${targetCit.politicalName}, cidadão(ã) de ${getNation(targetCit.nation).name}, válido para deslocamentos e representações oficiais.`
                            );
                          }}
                          className="w-full py-2.5 rounded-xl bg-[#012169] hover:bg-[#0B2D7A] border border-[#D4AF37]/45 text-[#F2D388] font-bold transition-colors"
                        >
                          Emitir Passaporte Britânico ({formatGBP(notaryFees.certidaoGBP)})
                        </button>
                      </form>

                      <div className="lg:col-span-7 bg-[var(--card)] border border-[var(--line)] rounded-2xl p-5 space-y-3 text-xs h-fit">
                        <h4 className="font-display text-base font-bold text-white">
                          {notaryAuth.canManage
                            ? `Passaportes Emitidos (${displayPassports.length})`
                            : `Meus Passaportes Emitidos (${displayPassports.length})`}
                        </h4>
                        {displayPassports.length === 0 ? (
                          <p className="text-[var(--ink-soft)]">
                            Nenhum passaporte britânico emitido ainda.
                          </p>
                        ) : (
                          <div className="space-y-2.5 max-h-96 overflow-y-auto">
                            {displayPassports.map((d) => {
                              const isRoyalSigned = d.signatureStatus === 'signed';
                              return (
                                <div
                                  key={d.id}
                                  className="p-3.5 rounded-xl bg-gradient-to-br from-[#121F46] via-[#172554] to-[#122E6B] border border-[#D4AF37]/45 space-y-2 text-white"
                                >
                                  <div className="flex items-center justify-between gap-2 pb-2 border-b border-white/15">
                                    <div className="flex items-center gap-2 min-w-0">
                                      <RoyalCoatOfArmsSvg className="w-7 h-7 shrink-0" />
                                      <div className="min-w-0">
                                        <div className="text-[10px] font-bold uppercase tracking-wider text-[#F2D388] font-mono-num">
                                          Chancelaria da Coroa · {getPassportNumber(d, me, notaryDocs)}
                                        </div>
                                        <div className="text-[11px] text-blue-100/80 truncate">
                                          Emissão: {new Date(d.createdAt).toLocaleDateString('pt-BR')}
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
                                      {isRoyalSigned ? 'Selo Real' : 'Aguardando Real'}
                                    </span>
                                  </div>
                                  <div className="text-sm font-bold">{d.title}</div>
                                  <div className="text-blue-100/85">Titular: {d.parties}</div>
                                  <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-white/15">
                                    <div className="flex flex-wrap items-center gap-2">
                                      <button
                                        type="button"
                                        onClick={() => setExpandedNotaryIdDoc(d)}
                                        className="px-3 py-1 rounded-lg bg-[#D4AF37] hover:bg-[#F2D388] text-[#071124] text-[10px] font-bold"
                                      >
                                        Visualizar Documento
                                      </button>
                                      {(isRoyalAdmin || Boolean(me.isRoyalty)) && !isRoyalSigned && (
                                        <button
                                          type="button"
                                          disabled={signingPassportId === d.id}
                                          onClick={() => handleRoyalSignPassport(d.id)}
                                          className="px-3 py-1 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white text-[10px] font-bold disabled:opacity-50"
                                        >
                                          {signingPassportId === d.id
                                            ? 'Chancelando...'
                                            : 'Assinar e Chancelar Passaporte'}
                                        </button>
                                      )}
                                    </div>
                                    <span className="font-serif italic text-[11px] text-amber-200/90">
                                      {isRoyalSigned
                                        ? `${d.royalSignedBy || 'Monarca R.'} · Selo Real Validado`
                                        : 'Aguardando Assinatura Real'}
                                    </span>
                                  </div>
                                </div>
                              );
                            })}
                          </div>
                        )}
                      </div>
                    </div>
                  );
                })()}

                {notaryService === 'lavratura' && (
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
                    value={notType === 'identidade_eleitoral' || notType === 'passaporte' ? 'procuracao' : notType}
                    onChange={(e) => {
                      const nextType = e.target.value as NotaryDocument['type'];
                      setNotType(nextType);
                    }}
                    className="w-full px-3 py-2 rounded-xl border border-[var(--line)] bg-[var(--paper)] text-xs"
                  >
                    <option value="procuracao">Procuração Pública ({formatGBP(notaryFees.procuracaoGBP)})</option>
                    <option value="certidao">Certidão Oficial Avulsa ({formatGBP(notaryFees.certidaoGBP)})</option>
                    <option value="contrato">Contrato Civil / Escritura Pública ({formatGBP(notaryFees.contratoGBP)})</option>
                  </select>
                  {(notType === 'identidade_eleitoral' || notType === 'passaporte') &&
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
                  {notType === 'identidade_eleitoral' ? (
                    <div className="p-3.5 rounded-xl bg-[#121F46]/60 border border-[#D4AF37]/35 space-y-1.5 text-[11px] text-amber-50/90">
                      <div className="font-bold text-[#F2D388]">
                        Emissão do Cartão Oficial Unificado
                      </div>
                      <p className="leading-relaxed">
                        Este documento unifica Identidade Civil e Registro Eleitoral, gerando automaticamente seu <strong>Nº de Registro Oficial único</strong> e habilitando voto e candidatura nas eleições.
                      </p>
                      <p className="text-amber-200/80">
                        O emolumento de <strong className="font-mono-num">{formatGBP(activeNotaryFee)}</strong> será debitado da sua conta e repassado integralmente ao <strong>Tesouro do Reino Unido</strong>.
                      </p>
                    </div>
                  ) : (
                    <>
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
                    </>
                  )}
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
                  <button type="submit" disabled={busy} className="w-full py-2.5 rounded-xl bg-[#012169] hover:bg-[#0B2D7A] border border-[#D4AF37]/45 text-[#F2D388] text-xs font-bold transition-colors">
                    {notType === 'identidade_eleitoral'
                      ? `Emitir Documento Oficial de Identidade e Registro Eleitoral (${formatGBP(activeNotaryFee)})`
                      : `Protocolar no Cartório Real (${formatGBP(activeNotaryFee)})`}
                  </button>
                </form>

                <div className="lg:col-span-7 bg-[var(--card)] border border-[var(--line)] rounded-2xl p-5 space-y-3">
                  <h3 className="font-display text-lg font-bold">Atos &amp; Certidões Lavradas ({visibleNotaryDocs.length})</h3>
                  {visibleNotaryDocs.length === 0 ? (
                    <p className="text-xs text-[var(--ink-soft)]">Nenhum documento lavrado ainda.</p>
                  ) : (
                    <div className="space-y-2.5 max-h-[32rem] overflow-y-auto">
                      {visibleNotaryDocs.map((d) => {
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
                        const isIdentityCardDoc = d.type === 'identidade_eleitoral';
                        if (isIdentityCardDoc) {
                          return (
                            <div
                              key={d.id}
                              className="p-3.5 rounded-xl bg-gradient-to-br from-[#121F46] via-[#172554] to-[#122E6B] border border-[#D4AF37]/45 text-xs space-y-2 text-white"
                            >
                              <div className="flex items-center justify-between gap-2 pb-2 border-b border-white/15">
                                <div className="flex items-center gap-2 min-w-0">
                                  <RoyalCoatOfArmsSvg className="w-7 h-7 shrink-0" />
                                  <div className="min-w-0">
                                    <div className="text-[10px] font-bold uppercase tracking-wider text-[#F2D388] font-mono-num">
                                      Chancelaria da Coroa · {d.crownNumber || d.protocol}
                                    </div>
                                    <div className="text-[11px] text-blue-100/80 truncate">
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
                              <div className="text-blue-100/85">Titular: {displayParties}</div>
                              <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-white/15">
                                <button
                                  type="button"
                                  onClick={() => setExpandedNotaryIdDoc(d)}
                                  className="px-3 py-1 rounded-lg bg-[#D4AF37] hover:bg-[#F2D388] text-[#071124] text-[10px] font-bold"
                                >
                                  Visualizar Cartão Oficial
                                </button>
                                <span className="font-serif italic text-[11px] text-amber-200/90">
                                  {isRoyalSigned
                                    ? `${d.royalSignedBy || 'Elizabeth II, Regina'} · Selo Real Validado`
                                    : 'Aguardando Assinatura Real da Monarca'}
                                </span>
                              </div>
                            </div>
                          );
                        }
                        if (d.type === 'nascimento') {
                          const bv = buildBirthCertificateViewData({
                            doc: d,
                            citizens,
                            fictionalPeople: fictionalPeopleList,
                            notaryDocs,
                            world,
                            monarchName: world.monarchName,
                          });
                          return (
                            <div
                              key={d.id}
                              className="rounded-xl p-[6px] shadow-md"
                              style={{
                                background:
                                  'repeating-linear-gradient(45deg, rgba(155, 35, 53, 0.9) 0px, rgba(155, 35, 53, 0.9) 2px, #EDF4FB 2px, #EDF4FB 6px, rgba(20, 47, 99, 0.92) 6px, rgba(20, 47, 99, 0.92) 8px, #EDF4FB 8px, #EDF4FB 12px)',
                              }}
                            >
                              <div className="relative bg-[#F0F6FC] border-[1.5px] border-[#142F63] p-4 text-[#0E234B] text-xs space-y-2.5 overflow-hidden">
                                <div className="pointer-events-none absolute inset-1.5 border border-[#183461]/30" />
                                <div className="relative z-10 flex items-center justify-between gap-2 pb-2 border-b border-[#183461]/25">
                                  <div className="flex items-center gap-2 min-w-0">
                                    <RoyalCoatOfArmsSvg className="w-7 h-7 shrink-0" />
                                    <div className="min-w-0">
                                      <div className="text-[10px] font-bold uppercase tracking-wider text-[#142F63] font-mono-num">
                                        Registro Civil · {bv.declaracaoNumero} · {bv.sexoUpper}
                                      </div>
                                      <div className="text-[10.5px] text-[#2B4878] truncate">
                                        Matrícula: <span className="font-mono-num font-semibold">{bv.matriculaFormatted}</span>
                                      </div>
                                    </div>
                                  </div>
                                  <span
                                    className={`px-2 py-0.5 rounded text-[9px] font-bold uppercase shrink-0 border ${
                                      bv.notaryPending
                                        ? 'bg-rose-700/10 border-rose-700/35 text-[#8C1D2D]'
                                        : 'bg-sky-700/12 border-[#142F63]/35 text-[#142F63]'
                                    }`}
                                  >
                                    {bv.notaryPending ? 'Aguardando Cartório' : 'Registrado e Conferido'}
                                  </span>
                                </div>

                                <div
                                  className="relative z-10 text-sm font-bold text-[#0B1E42]"
                                  style={{ fontFamily: "'Fraunces', Georgia, serif" }}
                                >
                                  CERTIDÃO DE NASCIMENTO · {bv.childFullNameUpper}
                                </div>

                                <div className="relative z-10 text-[11px] text-[#17325C] space-y-0.5">
                                  <div>
                                    Nascimento: <strong>{bv.birthInWords}</strong> ({bv.birthDay2}/{bv.birthMonth2}) · Naturalidade:{' '}
                                    <strong>{bv.naturalidade}</strong>
                                  </div>
                                  {bv.filiationParents.length > 0 && (
                                    <div>
                                      Filiação:{' '}
                                      <strong>
                                        {bv.filiationParents.map((p) => `${p.label}: ${p.fullName}`).join(' | ')}
                                      </strong>
                                    </div>
                                  )}
                                  <div>
                                    Cartório:{' '}
                                    {bv.notaryPending ? (
                                      <strong className="text-[#9B2335]">
                                        [AGUARDANDO ASSINATURA DO RESPONSÁVEL PELO CARTÓRIO]
                                      </strong>
                                    ) : (
                                      <strong>{bv.notarySignerDisplay}</strong>
                                    )}
                                  </div>
                                </div>

                                <div className="relative z-10 flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-[#183461]/25">
                                  <div className="flex flex-wrap items-center gap-2">
                                    <button
                                      type="button"
                                      onClick={() => setExpandedBirthCertDoc(d)}
                                      className="px-3 py-1.5 rounded-lg bg-[#142F63] hover:bg-[#1D4085] text-white text-[10.5px] font-bold"
                                    >
                                      Visualizar Certidão de Nascimento
                                    </button>
                                    {bv.notaryPending && notaryAuth.canManage && (
                                      <button
                                        type="button"
                                        disabled={signingBirthNotaryId === d.id}
                                        onClick={() => handleNotarySignBirthCert(d.id)}
                                        className="px-2.5 py-1.5 rounded-lg bg-[#D4AF37] hover:bg-[#E8C966] disabled:opacity-50 text-[#071124] text-[10.5px] font-bold"
                                      >
                                        {signingBirthNotaryId === d.id
                                          ? 'Assinando...'
                                          : 'Assinar pelo Cartório'}
                                      </button>
                                    )}
                                    {(notaryAuth.canManage ||
                                      d.holderUserId === me.userId ||
                                      d.authorId === me.userId ||
                                      (d.involvedUserIds || []).includes(me.userId) ||
                                      Boolean(
                                        d.birthDetails &&
                                          (d.birthDetails.childUserId === me.userId ||
                                            d.birthDetails.parents.some((p) => p.userId === me.userId))
                                      )) && (
                                      <button
                                        type="button"
                                        disabled={deletingNotaryDocId === d.id}
                                        onClick={() => setConfirmDeleteNotaryDoc(d)}
                                        className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-rose-700/12 hover:bg-rose-700/22 border border-rose-700/35 text-rose-900 text-[10px] font-bold disabled:opacity-50"
                                      >
                                        <Trash2 className="w-3 h-3" />
                                        <span>{deletingNotaryDocId === d.id ? 'Excluindo...' : 'Excluir Certidão'}</span>
                                      </button>
                                    )}
                                  </div>
                                  <span
                                    className={`text-[11px] font-bold ${
                                      bv.monarchSigned ? 'text-[#0E234B]' : 'text-[#9B2335]'
                                    }`}
                                    style={
                                      bv.monarchSigned
                                        ? { fontFamily: "'Dancing Script', Georgia, cursive", fontSize: '15px' }
                                        : undefined
                                    }
                                  >
                                    {bv.monarchSigned ? bv.monarchSignatureText : 'Aguardando Assinatura Real'}
                                  </span>
                                </div>
                              </div>
                            </div>
                          );
                        }
                        return (
                          <div
                            key={d.id}
                            className="rounded-xl p-[6px] shadow-md"
                            style={{
                              background:
                                'repeating-linear-gradient(45deg, #F3DDD9 0px, #F3DDD9 3px, #C87B78 3px, #C87B78 4.5px, #E6B5B0 4.5px, #E6B5B0 7px, #B54C4E 7px, #B54C4E 8px)',
                            }}
                          >
                            <div className="relative bg-[#FBF7EC] border-2 border-[#C5A059] p-4 text-[#111827] text-xs space-y-2.5 overflow-hidden">
                              <div className="pointer-events-none absolute inset-1.5 border border-[#B54C4E]/30" />
                              <div className="relative z-10 flex items-center justify-between gap-2 pb-2 border-b border-[#D8C59B]">
                                <div className="flex items-center gap-2 min-w-0">
                                  <RoyalCoatOfArmsSvg className="w-7 h-7 shrink-0" />
                                  <div className="min-w-0">
                                    <div className="text-[10px] font-bold uppercase tracking-wider text-[#6F1D1B] font-mono-num">
                                      Chancelaria da Coroa · {d.crownNumber || d.protocol} · {d.type.toUpperCase()}
                                    </div>
                                    <div className="text-[11px] text-[#4B5563] truncate">
                                      Lavrado por {d.authorName} · Emissão: {new Date(d.createdAt).toLocaleDateString('pt-BR')}
                                      {typeof d.feePaidGBP === 'number' && d.feePaidGBP > 0 ? ` · Taxa £${d.feePaidGBP}` : ''}
                                    </div>
                                  </div>
                                </div>
                                <span
                                  className={`px-2 py-0.5 rounded text-[9px] font-bold uppercase shrink-0 border ${
                                    isRoyalSigned
                                      ? 'bg-emerald-700/15 border-emerald-700/35 text-emerald-900'
                                      : 'bg-amber-700/15 border-amber-700/35 text-[#6F1D1B]'
                                  }`}
                                >
                                  {isRoyalSigned ? 'Selo Real Aplicado' : 'Aguardando Assinatura Real'}
                                </span>
                              </div>
                              <div
                                className="relative z-10 text-sm font-bold text-[#0F172A]"
                                style={{ fontFamily: "'Fraunces', Georgia, serif" }}
                              >
                                {d.title}
                              </div>
                              <div className="relative z-10 text-[#374151]">
                                Partes: <strong>{displayParties}</strong>
                              </div>
                              {birthDayMonthLabel && (
                                <div className="relative z-10 text-[11px] text-[#6F1D1B]">
                                  Data de Nascimento: <strong>{birthDayMonthLabel}</strong> · Data de Emissão:{' '}
                                  <span className="font-mono-num">{new Date(d.createdAt).toLocaleDateString('pt-BR')}</span>
                                </div>
                              )}
                              <p
                                className="relative z-10 whitespace-pre-line text-[#1F2937] leading-relaxed"
                                style={{ fontFamily: "'Source Serif 4', Georgia, serif" }}
                              >
                                {displayBody}
                              </p>
                              <AttachmentBadges docUrl={d.docUrl} pdfName={d.pdfName} pdfDataUrl={d.pdfDataUrl} />
                              <div className="relative z-10 flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-[#D8C59B]">
                                <div className="flex flex-wrap items-center gap-2">
                                  <button
                                    type="button"
                                    onClick={() => {
                                      setCertPreview({
                                        title: d.title,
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
                                      });
                                    }}
                                    className="px-2.5 py-1 rounded-lg bg-[#6F1D1B] hover:bg-[#8A2522] text-[#FBF7EC] text-[10px] font-bold"
                                  >
                                    Visualizar Pergaminho Oficial
                                  </button>
                                  {d.type === 'irmandade' &&
                                    (notaryAuth.canManage ||
                                      d.holderUserId === me.userId ||
                                      d.authorId === me.userId ||
                                      (d.involvedUserIds || []).includes(me.userId)) && (
                                      <button
                                        type="button"
                                        disabled={deletingNotaryDocId === d.id}
                                        onClick={() => setConfirmDeleteNotaryDoc(d)}
                                        className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-rose-700/15 hover:bg-rose-700/25 border border-rose-700/35 text-rose-900 text-[10px] font-bold disabled:opacity-50"
                                      >
                                        <Trash2 className="w-3 h-3" />
                                        <span>{deletingNotaryDocId === d.id ? 'Excluindo...' : 'Excluir Certidão'}</span>
                                      </button>
                                    )}
                                </div>
                                <div className="flex items-center gap-1.5">
                                  <CrimsonWaxSealSvg className="w-6 h-6 shrink-0" />
                                  <span
                                    className={`font-serif italic text-[11px] ${
                                      isRoyalSigned ? 'text-emerald-900' : 'text-[#6F1D1B]'
                                    }`}
                                  >
                                    {isRoyalSigned
                                      ? `${d.royalSignedBy || 'Elizabeth II, Regina'} · Selo Real Validado`
                                      : 'Aguardando Assinatura Real da Monarca'}
                                  </span>
                                </div>
                              </div>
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

                  {canAppointNotaryInMore && (
                    <form onSubmit={handleAppointNotaryInView} className="p-3.5 rounded-xl bg-[var(--paper)] border border-[var(--line)] space-y-2.5">
                      <div className="font-bold text-amber-300">Nomear Responsável / Tabelião(ã)</div>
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
                            {canAppointNotaryInMore && (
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
                                type="text"
                                inputMode="decimal"
                                value={feeDraft[k]}
                                onChange={(e) => setFeeDraft((prev) => ({ ...prev, [k]: e.target.value }))}
                                placeholder="0,00"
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

            <ExpandedUkIdentityCardModal
              open={Boolean(expandedNotaryIdDoc && expandedNotaryIdDoc.type !== 'passaporte')}
              onClose={() => setExpandedNotaryIdDoc(null)}
              citizen={
                expandedNotaryIdDoc
                  ? citizens.find(
                      (c) =>
                        c.userId ===
                        (expandedNotaryIdDoc.holderUserId ||
                          expandedNotaryIdDoc.involvedUserIds?.[0] ||
                          expandedNotaryIdDoc.authorId)
                    ) || me
                  : null
              }
              doc={expandedNotaryIdDoc}
              notaryDocs={notaryDocs}
            />

            <BritishPassportModal
              open={Boolean(expandedNotaryIdDoc && expandedNotaryIdDoc.type === 'passaporte')}
              onClose={() => setExpandedNotaryIdDoc(null)}
              citizen={
                expandedNotaryIdDoc
                  ? citizens.find(
                      (c) =>
                        c.userId ===
                        (expandedNotaryIdDoc.holderUserId ||
                          expandedNotaryIdDoc.involvedUserIds?.[0] ||
                          expandedNotaryIdDoc.authorId)
                    ) || me
                  : null
              }
              doc={expandedNotaryIdDoc}
              notaryDocs={notaryDocs}
              monarchName={world.monarchName}
              canSign={isRoyalAdmin || Boolean(me.isRoyalty)}
              signing={Boolean(expandedNotaryIdDoc && signingPassportId === expandedNotaryIdDoc.id)}
              onSign={handleRoyalSignPassport}
            />

            <BirthCertificateModal
              open={Boolean(expandedBirthCertDoc)}
              onClose={() => setExpandedBirthCertDoc(null)}
              doc={expandedBirthCertDoc}
              citizens={citizens}
              fictionalPeople={fictionalPeopleList}
              notaryDocs={notaryDocs}
              world={world}
              monarchName={world.monarchName}
              canNotarySign={notaryAuth.canManage}
              onNotarySign={handleNotarySignBirthCert}
              notarySigning={Boolean(
                expandedBirthCertDoc && signingBirthNotaryId === expandedBirthCertDoc.id
              )}
              canRoyalSign={isRoyalAdmin || Boolean(me.isRoyalty)}
              onRoyalSign={handleRoyalSignBirthCert}
              royalSigning={Boolean(
                expandedBirthCertDoc && royalSigningBirthId === expandedBirthCertDoc.id
              )}
            />

            {/* Modal de Confirmação de Divórcio Civil */}
            {confirmDivorceModal && (
              <div
                className="fixed inset-0 z-50 flex items-center justify-center bg-[#0F1A3B]/75 backdrop-blur-xs p-4"
                role="dialog"
                aria-modal="true"
              >
                <div className="w-full max-w-md rounded-2xl bg-[#121F46] border border-[#d4af37]/45 p-5 space-y-4 text-white shadow-2xl">
                  <div className="space-y-1.5">
                    <h4 className="font-display text-lg font-bold text-[#F5D77A]">
                      Confirmar Averbação de Divórcio
                    </h4>
                    <p className="text-xs text-slate-300 leading-relaxed">
                      Deseja dissolver o casamento civil com <strong>{me.spouseName || 'seu cônjuge'}</strong>?
                      O estado civil será alterado para <strong>divorciado(a)</strong> no perfil de ambos e será cobrada a taxa cartorial de <strong>{formatGBP(notaryFees.divorceGBP)}</strong>.
                    </p>
                  </div>
                  <div className="flex items-center justify-end gap-2 pt-2 border-t border-white/10">
                    <button
                      type="button"
                      disabled={busy}
                      onClick={() => setConfirmDivorceModal(false)}
                      className="px-4 py-2 rounded-xl border border-white/20 text-xs font-bold text-slate-200 hover:bg-white/10"
                    >
                      Cancelar
                    </button>
                    <button
                      type="button"
                      disabled={busy}
                      onClick={handleDivorce}
                      className="px-4 py-2 rounded-xl bg-rose-600 hover:bg-rose-500 text-white text-xs font-bold disabled:opacity-50"
                    >
                      {busy ? 'Averbando...' : 'Confirmar Divórcio'}
                    </button>
                  </div>
                </div>
              </div>
            )}

            {/* Modal de Confirmação de Exclusão de Certidão no Cartório */}
            {confirmDeleteNotaryDoc && (
              <div
                className="fixed inset-0 z-50 flex items-center justify-center bg-[#0F1A3B]/75 backdrop-blur-xs p-4"
                role="dialog"
                aria-modal="true"
              >
                <div className="w-full max-w-md rounded-2xl bg-[#121F46] border border-[#d4af37]/45 p-5 space-y-4 text-white shadow-2xl">
                  <div className="flex items-start gap-3">
                    <div className="w-10 h-10 rounded-xl bg-rose-500/20 border border-rose-400/40 flex items-center justify-center shrink-0">
                      <Trash2 className="w-5 h-5 text-rose-300" />
                    </div>
                    <div className="space-y-1">
                      <h4 className="font-display text-lg font-bold text-[#F5D77A]">
                        Excluir {confirmDeleteNotaryDoc.type === 'nascimento' ? 'Certidão de Nascimento' : 'Certidão de Irmandade'}
                      </h4>
                      <p className="text-xs text-slate-300 leading-relaxed">
                        Deseja excluir <strong>{confirmDeleteNotaryDoc.title}</strong> do acervo do Cartório? O vínculo familiar também será desfeito <strong>em todos os perfis envolvidos</strong>.
                      </p>
                    </div>
                  </div>
                  <div className="flex items-center justify-end gap-2 pt-2 border-t border-white/10">
                    <button
                      type="button"
                      disabled={deletingNotaryDocId === confirmDeleteNotaryDoc.id}
                      onClick={() => setConfirmDeleteNotaryDoc(null)}
                      className="px-4 py-2 rounded-xl border border-white/20 text-xs font-bold text-slate-200 hover:bg-white/10"
                    >
                      Cancelar
                    </button>
                    <button
                      type="button"
                      disabled={deletingNotaryDocId === confirmDeleteNotaryDoc.id}
                      onClick={() => handleDeleteNotaryCert(confirmDeleteNotaryDoc)}
                      className="px-4 py-2 rounded-xl bg-rose-600 hover:bg-rose-500 text-white text-xs font-bold disabled:opacity-50"
                    >
                      {deletingNotaryDocId === confirmDeleteNotaryDoc.id ? 'Excluindo...' : 'Confirmar Exclusão'}
                    </button>
                  </div>
                </div>
              </div>
            )}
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
          onOpenCompanies={() => goSub('companies')}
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
                      onClick={() => goSub('companies')}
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

      {/* RANKINGS FORBES & POPULARIDADE */}
      {sub === 'rankings' && (() => {
        const propertyPriceById = new Map(UK_PROPERTIES_CATALOG.map((p) => [p.id, p.priceGBP]));
        const forbesList = citizens
          .map((c) => {
            const cash = Number(c.balanceGBP) || 0;
            const savings = Number(c.savingsGBP) || 0;
            const propertiesVal = (c.ownedProperties || []).reduce(
              (sum, pid) => sum + (propertyPriceById.get(pid) || 0),
              0
            );
            const companiesVal = companies
              .filter((co) => co.authorized && co.ownerId === c.userId)
              .reduce(
                (sum, co) => sum + (co.ipoActive ? co.totalShares * co.sharePriceGBP : co.capitalGBP || 0),
                0
              );
            const totalFortune = Math.max(0, cash + savings + propertiesVal + companiesVal);
            return {
              citizen: c,
              totalFortune,
              companiesVal,
              propertiesVal,
            };
          })
          .sort((a, b) => b.totalFortune - a.totalFortune);

        const rankedCompanies = [...companies]
          .filter((c) => c.authorized)
          .sort((a, b) => {
            const valA = a.ipoActive ? a.totalShares * a.sharePriceGBP : a.capitalGBP;
            const valB = b.ipoActive ? b.totalShares * b.sharePriceGBP : b.capitalGBP;
            return valB - valA;
          });

        const rankedLeaders = [...citizens].sort(
          (a, b) => (b.popularity || 0) - (a.popularity || 0)
        );

        const podium = forbesList.slice(0, 3);
        const podiumOrder =
          podium.length === 3 ? [podium[1], podium[0], podium[2]] : podium;

        return (
          <div className="space-y-5">
            {/* Cabeçalho Rankings Forbes & Popularidade */}
            <div className="rounded-3xl bg-gradient-to-br from-[#172554] via-[#172554] to-[#172554] border border-[#D4AF37]/45 p-5 shadow-lg space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div className="flex items-center gap-3 min-w-0">
                  <div className="w-11 h-11 rounded-2xl bg-gradient-to-br from-[#F3D479] via-[#D4AF37] to-[#9E7614] text-[#071124] flex items-center justify-center shadow-md shrink-0">
                    <Trophy className="w-6 h-6" strokeWidth={2.2} />
                  </div>
                  <div className="min-w-0">
                    <div className="text-[10px] font-bold uppercase tracking-wider text-[#D4AF37]">
                      Classificação Oficial · Reino Unido
                    </div>
                    <h2 className="font-display text-lg sm:text-2xl font-bold text-white leading-tight">
                      Rankings Forbes & Popularidade
                    </h2>
                    <p className="text-xs text-slate-300">
                      Maiores fortunas estimadas, valor de mercado corporativo e lideranças mais populares.
                    </p>
                  </div>
                </div>
                <div className="flex items-center gap-2 text-[11px]">
                  <span className="px-2.5 py-1 rounded-xl bg-[#172554] border border-[#D4AF37]/30 text-amber-200 font-semibold font-mono-num">
                    {forbesList.length} cidadão(s)
                  </span>
                  <span className="px-2.5 py-1 rounded-xl bg-[#172554] border border-emerald-400/30 text-emerald-200 font-semibold font-mono-num">
                    {rankedCompanies.length} empresa(s)
                  </span>
                </div>
              </div>

              {/* Pódio Top 3 Maiores Fortunas */}
              {podium.length > 0 && (
                <div className="grid grid-cols-3 gap-2 sm:gap-3 pt-1 items-end">
                  {podiumOrder.map((entry) => {
                    const pos = forbesList.indexOf(entry) + 1;
                    const isFirst = pos === 1;
                    const isSecond = pos === 2;
                    const medalCls = isFirst
                      ? 'border-[#D4AF37] bg-[#D4AF37]/15 text-[#F5D77A]'
                      : isSecond
                      ? 'border-slate-300/60 bg-slate-300/10 text-slate-200'
                      : 'border-amber-600/60 bg-amber-700/15 text-amber-300';
                    return (
                      <div
                        key={entry.citizen.userId}
                        className={`rounded-2xl border p-2.5 sm:p-3.5 text-center space-y-1.5 ${medalCls} ${
                          isFirst ? 'sm:py-4 shadow-md' : ''
                        }`}
                      >
                        <div className="text-[10px] font-bold uppercase tracking-wider font-mono-num">
                          {pos}º Lugar
                        </div>
                        <div className="flex justify-center">
                          <CitizenAvatar
                            avatarUrl={entry.citizen.avatarUrl}
                            avatar={entry.citizen.avatar}
                            name={entry.citizen.politicalName}
                            partyColor={getParty(entry.citizen.party).color}
                            sizeClass={isFirst ? 'w-11 h-11 sm:w-14 sm:h-14' : 'w-9 h-9 sm:w-11 sm:h-11'}
                            textClass="text-base"
                            roundedClass="rounded-full"
                          />
                        </div>
                        <div className="text-[11px] sm:text-xs font-bold text-white truncate">
                          {entry.citizen.politicalName}
                        </div>
                        <div className="text-[10px] sm:text-xs font-mono-num font-bold">
                          {formatGBP(entry.totalFortune)}
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>

            {/* Ranking Forbes Completo — Maiores Fortunas */}
            <div className="bg-[#172554] border border-[#D4AF37]/35 rounded-2xl p-4 sm:p-5 space-y-3 shadow-md">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <Trophy className="w-4 h-4 text-[#D4AF37]" />
                  <h3 className="font-display text-base sm:text-lg font-bold text-white">
                    Ranking Forbes · Maiores Fortunas do Reino Unido
                  </h3>
                </div>
                <span className="text-[10px] text-slate-300">
                  Saldo + Poupança + Imóveis + Empresas
                </span>
              </div>
              {forbesList.length === 0 ? (
                <p className="text-xs text-slate-300">Nenhum cidadão registrado ainda.</p>
              ) : (
                <div className="space-y-2">
                  {forbesList.slice(0, 25).map((entry, idx) => {
                    const c = entry.citizen;
                    const medalColor =
                      idx === 0
                        ? 'text-[#F5D77A]'
                        : idx === 1
                        ? 'text-slate-200'
                        : idx === 2
                        ? 'text-amber-500'
                        : 'text-slate-400';
                    return (
                      <div
                        key={c.userId}
                        className={`p-3 rounded-xl bg-[#172554] border flex items-center justify-between gap-2.5 text-xs ${
                          idx === 0 ? 'border-[#D4AF37]/50' : 'border-blue-400/20'
                        }`}
                      >
                        <div className="flex items-center gap-2.5 min-w-0">
                          <span className={`font-mono-num font-bold w-6 text-center shrink-0 ${medalColor}`}>
                            #{idx + 1}
                          </span>
                          <CitizenAvatar
                            avatarUrl={c.avatarUrl}
                            avatar={c.avatar}
                            name={c.politicalName}
                            partyColor={getParty(c.party).color}
                            sizeClass="w-9 h-9"
                            textClass="text-sm"
                            roundedClass="rounded-xl"
                          />
                          <div className="min-w-0">
                            <div className="font-bold text-white truncate">
                              {c.politicalName}
                            </div>
                            <div className="text-[10px] text-slate-400 truncate">
                              {getPartyCodeOrLabel(c.party)} · {getNation(c.nation).name}
                              {c.royalTitle ? ` · ${c.royalTitle}` : ''}
                            </div>
                          </div>
                        </div>
                        <div className="text-right shrink-0">
                          <div className="font-mono-num font-bold text-[#F3D479]">
                            {formatGBP(entry.totalFortune)}
                          </div>
                          {(entry.companiesVal > 0 || entry.propertiesVal > 0) && (
                            <div className="text-[9px] text-slate-400 font-mono-num">
                              {entry.companiesVal > 0 ? `Emp. ${formatGBP(entry.companiesVal)}` : ''}
                              {entry.companiesVal > 0 && entry.propertiesVal > 0 ? ' · ' : ''}
                              {entry.propertiesVal > 0 ? `Imóv. ${formatGBP(entry.propertiesVal)}` : ''}
                            </div>
                          )}
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>

            {/* Grade: Popularidade Política & Empresas */}
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
              <div className="bg-[#172554] border border-blue-400/25 rounded-2xl p-4 sm:p-5 space-y-3 shadow-md">
                <div className="flex items-center gap-2">
                  <Award className="w-4 h-4 text-emerald-400" />
                  <h3 className="font-display text-base sm:text-lg font-bold text-white">
                    Ranking de Popularidade & Lideranças
                  </h3>
                </div>
                <div className="space-y-2">
                  {rankedLeaders.slice(0, 20).map((c, idx) => (
                    <div
                      key={c.userId}
                      className="p-3 rounded-xl bg-[#172554] border border-blue-400/20 flex items-center justify-between gap-2 text-xs"
                    >
                      <div className="flex items-center gap-2.5 min-w-0">
                        <span className="font-mono-num font-bold text-slate-400 w-6 text-center shrink-0">
                          #{idx + 1}
                        </span>
                        <CitizenAvatar
                          avatarUrl={c.avatarUrl}
                          avatar={c.avatar}
                          name={c.politicalName}
                          partyColor={getParty(c.party).color}
                          sizeClass="w-8 h-8"
                          textClass="text-sm"
                          roundedClass="rounded-lg"
                        />
                        <div className="min-w-0">
                          <div className="font-bold text-white truncate">{c.politicalName}</div>
                          <div className="text-[10px] text-slate-400 truncate">
                            {getPartyCodeOrLabel(c.party)} · {getNation(c.nation).name}
                          </div>
                        </div>
                      </div>
                      <span className="font-mono-num font-bold text-emerald-300 shrink-0">
                        {c.popularity || 0} pts
                      </span>
                    </div>
                  ))}
                </div>
              </div>

              <div className="bg-[#172554] border border-blue-400/25 rounded-2xl p-4 sm:p-5 space-y-3 shadow-md">
                <div className="flex items-center gap-2">
                  <Building2 className="w-4 h-4 text-sky-400" />
                  <h3 className="font-display text-base sm:text-lg font-bold text-white">
                    Ranking de Empresas & Valor de Mercado
                  </h3>
                </div>
                <div className="space-y-2">
                  {rankedCompanies.length === 0 ? (
                    <p className="text-xs text-slate-300">
                      Nenhuma empresa autorizada registrada ainda.
                    </p>
                  ) : (
                    rankedCompanies.slice(0, 20).map((c, idx) => {
                      const marketVal = c.ipoActive ? c.totalShares * c.sharePriceGBP : c.capitalGBP;
                      return (
                        <div
                          key={c.id}
                          className="p-3 rounded-xl bg-[#172554] border border-blue-400/20 flex items-center justify-between gap-2 text-xs"
                        >
                          <div className="min-w-0">
                            <div className="flex items-center gap-2">
                              <span className="font-mono-num font-bold text-slate-400 w-6 text-center shrink-0">
                                #{idx + 1}
                              </span>
                              <span className="font-bold text-white truncate">{c.name}</span>
                            </div>
                            <div className="text-[10px] text-slate-400 truncate pl-8">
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
            </div>
          </div>
        );
      })()}

      {/* MEU PERFIL, DOCUMENTOS & DIPLOMAS */}
      {sub === 'profile' && (() => {
        const myLinkedDocsCount = getCitizenLinkedNotaryDocs(liveMe, notaryDocs, {
          citizens,
          fictionalPeople: world.fictionalPeople,
        }).length;
        const canDeleteProfileDoc = (doc: NotaryDocument) =>
          isDocLinkedToCitizen(doc, liveMe, {
            citizens,
            fictionalPeople: world.fictionalPeople,
            notaryDocs,
          });

        const profileParty = getParty(liveMe.party);
        const profileNation = getNation(liveMe.nation);
        const uniqueBadges = getUniqueProfileBadges(liveMe, world);

        return (
          <div className="space-y-4">
            {/* Cartão Superior com Foto de Capa em Tela Cheia no Bloco */}
            <div className="relative overflow-hidden rounded-3xl bg-gradient-to-br from-[#172554] via-[#132B5E] to-[#3A0E20] border border-[#D4AF37]/35 text-white shadow-xl">
              {liveMe.coverUrl ? (
                <>
                  <img
                    src={liveMe.coverUrl}
                    alt={`Capa de ${liveMe.politicalName}`}
                    className="absolute inset-0 w-full h-full object-cover object-center pointer-events-none select-none"
                  />
                  <div
                    className="absolute inset-0 bg-gradient-to-b from-[#071124]/55 via-[#071124]/68 to-[#071124]/92 pointer-events-none"
                    aria-hidden="true"
                  />
                </>
              ) : (
                <div
                  className="absolute inset-0 bg-gradient-to-b from-[#071124]/25 via-transparent to-[#071124]/60 pointer-events-none"
                  aria-hidden="true"
                />
              )}
              <div className="relative z-10 p-4 sm:p-6 space-y-3.5">
              {/* Foto à esquerda + Nome, Verificado/Coroa, @usuario e Região */}
              <div className="flex items-center gap-3.5 min-w-0">
                <CitizenAvatar
                  avatarUrl={liveMe.avatarUrl}
                  avatar={liveMe.avatar}
                  name={liveMe.politicalName}
                  partyColor={profileParty.color}
                  sizeClass="w-14 h-14 sm:w-16 sm:h-16"
                  textClass="text-2xl"
                  roundedClass="rounded-full"
                />
                <div className="min-w-0 flex-1">
                  <div className="flex items-center gap-1.5 flex-wrap">
                    <h2 className="font-display text-xl sm:text-2xl font-bold text-white leading-tight truncate drop-shadow-xs">
                      {liveMe.politicalName}
                      {liveMe.familySurname ? ` ${liveMe.familySurname}` : ''}
                    </h2>
                    {liveMe.verified && (
                      <BadgeCheck className="w-4 h-4 text-sky-400 shrink-0 drop-shadow-xs" aria-label="Perfil verificado" />
                    )}
                    {(liveMe.isRoyalty || liveMe.isRoyalMember) && (
                      <CrownSvg className="w-4 h-4 shrink-0" />
                    )}
                  </div>
                  <div className="text-xs text-blue-100/90 truncate mt-0.5 drop-shadow-xs">
                    @{liveMe.handle || liveMe.userId.slice(0, 8)} ·{' '}
                    {profileNation.name} ({liveMe.constituency || profileNation.capital})
                  </div>
                </div>
              </div>

              {/* Badges/Tags de Títulos e Partido Lado a Lado */}
              <div className="flex flex-wrap items-center gap-2">
                {uniqueBadges.map((cargo) => (
                  <span
                    key={cargo}
                    className={`inline-flex items-center gap-1 px-2.5 py-0.5 rounded-lg text-[11px] font-bold border ${getProfileTitleBadgeClass(cargo)}`}
                  >
                    {cargo}
                  </span>
                ))}
                {!isUnaffiliatedParty(liveMe.party) ? (
                  <span
                    className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-lg text-[11px] font-bold border backdrop-blur-xs"
                    style={getPartyBadgeInlineStyle(profileParty.color)}
                  >
                    <span
                      className="w-2 h-2 rounded-full shrink-0"
                      style={{ backgroundColor: profileParty.color }}
                      aria-hidden="true"
                    />
                    <span>{profileParty.shortName}</span>
                  </span>
                ) : (
                  <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-lg text-[11px] font-semibold border bg-slate-500/25 border-slate-400/40 text-slate-200 backdrop-blur-xs">
                    Sem Partido
                  </span>
                )}
              </div>

              {/* Único Botão Discreto: Editar Perfil (+ Renunciar se aplicável) */}
              <div className="flex flex-wrap items-center gap-2 pt-0.5">
                {profileSubTab === 'edit' ? (
                  <button
                    type="button"
                    onClick={() => setProfileSubTab('docs')}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-[#071124]/60 hover:bg-[#071124]/80 border border-white/25 text-white text-[11px] font-bold backdrop-blur-xs transition-colors"
                  >
                    <ArrowLeft className="w-3.5 h-3.5" />
                    <span>Voltar ao Perfil</span>
                  </button>
                ) : (
                  <button
                    type="button"
                    onClick={() => setProfileSubTab('edit')}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-[#071124]/60 hover:bg-[#071124]/80 border border-[#D4AF37]/50 text-[#F5D77A] text-[11px] font-bold backdrop-blur-xs transition-colors"
                  >
                    <Edit3 className="w-3.5 h-3.5" />
                    <span>Editar Perfil</span>
                  </button>
                )}

                {!isRoyalAdmin && resignableOffices.length > 0 && profileSubTab !== 'edit' && !confirmResign && (
                  <button
                    type="button"
                    onClick={() => setConfirmResign(true)}
                    className="px-3 py-1.5 rounded-xl bg-amber-500/20 hover:bg-amber-500/30 border border-amber-400/50 text-amber-200 text-[11px] font-bold backdrop-blur-xs transition-colors"
                  >
                    Renunciar ao Cargo
                  </button>
                )}
              </div>

              {confirmResign && !isRoyalAdmin && resignableOffices.length > 0 && (
                <div className="p-3 rounded-2xl bg-[#121F46]/55 border border-amber-400/40 space-y-2 text-xs">
                  <p className="text-[11px] text-amber-100">
                    Confirma sua renúncia de <strong>{resignableOffices.join(', ')}</strong>? O cargo ficará vago imediatamente e uma nota será publicada na Gazeta Oficial do Reino Unido.
                  </p>
                  <div className="flex flex-wrap gap-2">
                    <button
                      type="button"
                      disabled={busy}
                      onClick={handleResignOffice}
                      className="px-3.5 py-1.5 rounded-lg bg-rose-600 hover:bg-rose-500 text-white text-[11px] font-bold"
                    >
                      Confirmar Renúncia
                    </button>
                    <button
                      type="button"
                      onClick={() => setConfirmResign(false)}
                      className="px-3.5 py-1.5 rounded-lg border border-white/20 text-white text-[11px]"
                    >
                      Cancelar
                    </button>
                  </div>
                </div>
              )}
              </div>
            </div>

            {/* Dados Civis & Biografia Integrados Diretamente no Corpo do Perfil */}
            {profileSubTab !== 'edit' && (
              <div className="bg-[var(--card)] border border-[var(--line)] rounded-3xl p-4 sm:p-5 space-y-3.5">
                {(liveMe.slogan || liveMe.bio) && (
                  <div className="space-y-1 pb-3 border-b border-[var(--line)]">
                    {liveMe.slogan && (
                      <p className="text-xs italic text-[#F5D77A]">“{liveMe.slogan}”</p>
                    )}
                    <p className="text-xs text-[var(--ink-soft)] leading-relaxed whitespace-pre-line">
                      {liveMe.bio?.trim() || 'Nenhuma biografia cadastrada ainda.'}
                    </p>
                  </div>
                )}

                {!liveMe.slogan && !liveMe.bio && (
                  <p className="text-xs text-[var(--ink-soft)] pb-3 border-b border-[var(--line)]">
                    Nenhuma biografia cadastrada ainda. Use o botão &quot;Editar Perfil&quot; para adicionar seu lema e apresentação.
                  </p>
                )}

                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2.5 text-xs">
                  <div className="p-3 rounded-2xl bg-[var(--paper)] border border-[var(--line)] space-y-0.5">
                    <div className="text-[10px] font-bold uppercase tracking-wider text-slate-400">
                      Registro Civil
                    </div>
                    <div className="font-mono-num font-bold text-white truncate">
                      {liveMe.ukIdNumber || 'Aguardando emissão no Cartório'}
                    </div>
                  </div>
                  <div className="p-3 rounded-2xl bg-[var(--paper)] border border-[var(--line)] space-y-0.5">
                    <div className="text-[10px] font-bold uppercase tracking-wider text-slate-400">
                      Estado Civil
                    </div>
                    <div className="font-bold text-white">
                      {getGenderedMaritalStatus(liveMe.maritalStatus, liveMe.gender, liveMe.spouseName)}
                    </div>
                  </div>
                  <div className="p-3 rounded-2xl bg-[var(--paper)] border border-[var(--line)] space-y-0.5">
                    <div className="text-[10px] font-bold uppercase tracking-wider text-slate-400">
                      Gênero
                    </div>
                    <div className="font-bold text-white">{getGenderLabel(liveMe.gender)}</div>
                  </div>
                  <div className="p-3 rounded-2xl bg-[var(--paper)] border border-[var(--line)] space-y-0.5">
                    <div className="text-[10px] font-bold uppercase tracking-wider text-slate-400">
                      Filiação Partidária
                    </div>
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-bold text-white truncate">
                        {isUnaffiliatedParty(liveMe.party) ? 'Sem Partido' : profileParty.name}
                      </span>
                      <button
                        type="button"
                        onClick={() => goSub('parties')}
                        className="text-[11px] font-bold text-[#F5D77A] hover:underline shrink-0"
                      >
                        Partidos →
                      </button>
                    </div>
                  </div>
                </div>

                {(liveMe.familyLinks || []).length > 0 && (
                  <div className="pt-2 border-t border-[var(--line)] space-y-1.5">
                    <div className="text-[10px] font-bold uppercase tracking-wider text-[#F5D77A]">
                      Vínculos Familiares Registrados ({(liveMe.familyLinks || []).length})
                    </div>
                    <div className="flex flex-wrap gap-1.5">
                      {(liveMe.familyLinks || []).map((l) => (
                        <span
                          key={l.id}
                          className="px-2.5 py-1 rounded-xl bg-[var(--paper)] border border-[var(--line)] text-[11px] text-white"
                        >
                          <strong className="text-[#F5D77A]">
                            {l.relation === 'pai_mae'
                              ? 'Filiação'
                              : l.relation === 'filho'
                              ? 'Filho(a)'
                              : 'Irmão/Irmã'}
                            :
                          </strong>{' '}
                          {l.targetName}
                        </span>
                      ))}
                    </div>
                  </div>
                )}
              </div>
            )}

            {/* Apenas 2 Abas Principais: Documentos / Cartório e Certificados & Diplomas */}
            {profileSubTab !== 'edit' && (
              <div
                className="flex flex-nowrap items-center gap-1.5 overflow-x-auto scrollbar-hide p-1.5 rounded-2xl bg-[#121F46] border border-[#d4af37]/25"
                role="tablist"
                aria-label="Seções do Perfil"
              >
                {[
                  { id: 'docs' as const, label: `Documentos / Cartório (${myLinkedDocsCount})`, icon: FileCheck2 },
                  { id: 'diplomas' as const, label: 'Certificados & Diplomas', icon: GraduationCap },
                ].map((item) => {
                  const Icon = item.icon;
                  const active = profileSubTab === item.id;
                  return (
                    <button
                      key={item.id}
                      type="button"
                      role="tab"
                      aria-selected={active}
                      onClick={() => setProfileSubTab(item.id)}
                      className={`inline-flex items-center gap-2 px-4 py-2 rounded-xl text-xs font-bold whitespace-nowrap shrink-0 transition-colors border ${
                        active
                          ? 'bg-[#D4AF37] text-[#071124] border-[#F5D77A] shadow-xs'
                          : 'bg-transparent border-transparent text-slate-300 hover:text-white hover:bg-white/5'
                      }`}
                    >
                      <Icon className="w-3.5 h-3.5 shrink-0" />
                      <span>{item.label}</span>
                    </button>
                  );
                })}
              </div>
            )}

            {/* ABA 1: DOCUMENTOS / CARTÓRIO */}
            {profileSubTab === 'docs' && (
              <div className="bg-[var(--card)] border border-[var(--line)] rounded-3xl p-5 sm:p-6">
                <ProfileDocumentsSection
                  citizen={liveMe}
                  citizens={citizens}
                  fictionalPeople={world.fictionalPeople}
                  companies={companies}
                  notaryDocs={notaryDocs}
                  incorporationCertificates={incorporationCerts}
                  world={world}
                  barExams={snapshot?.barExams || []}
                  monarchName={world.monarchName}
                  activeTab="docs"
                  onTabChange={(nextTab) => setProfileSubTab(nextTab === 'diplomas' ? 'diplomas' : 'docs')}
                  showTabsBar={false}
                  variant="page"
                  canDeleteDoc={canDeleteProfileDoc}
                  onDeleteCertificate={handleDeleteNotaryCert}
                  deletingDocId={deletingNotaryDocId}
                  onOpenNotary={() => {
                    if (onNavigate) {
                      onNavigate('more', 'notary_atos');
                    } else {
                      setNotType('identidade_eleitoral');
                      setNotaryService('identidade');
                      setSub('notary');
                    }
                  }}
                  viewerUserId={liveMe.userId}
                  sessionToken={sessionToken}
                  onSnapshot={onSnapshot}
                  onNotify={onNotify}
                />
              </div>
            )}

            {/* ABA 2: CERTIFICADOS & DIPLOMAS */}
            {profileSubTab === 'diplomas' && (
              <div className="bg-[var(--card)] border border-[var(--line)] rounded-3xl p-5 sm:p-6">
                <ProfileDocumentsSection
                  citizen={liveMe}
                  citizens={citizens}
                  fictionalPeople={world.fictionalPeople}
                  companies={companies}
                  notaryDocs={notaryDocs}
                  incorporationCertificates={incorporationCerts}
                  world={world}
                  barExams={snapshot?.barExams || []}
                  monarchName={world.monarchName}
                  activeTab="diplomas"
                  onTabChange={(nextTab) => setProfileSubTab(nextTab === 'docs' ? 'docs' : 'diplomas')}
                  showTabsBar={false}
                  variant="page"
                  viewerUserId={liveMe.userId}
                  sessionToken={sessionToken}
                  onSnapshot={onSnapshot}
                  onNotify={onNotify}
                />
              </div>
            )}

            {/* Sessão & Segurança (Compacto no rodapé do perfil) */}
            {profileSubTab !== 'edit' && (
              <div className="bg-[var(--card)] border border-[var(--line)] rounded-3xl p-4 sm:p-5 space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2.5">
                  <span className="text-xs font-bold uppercase tracking-wider text-slate-300">
                    Sessão &amp; Segurança
                  </span>
                  <div className="flex flex-wrap items-center gap-2">
                    {isRealRoyalOwner && (
                      <button
                        type="button"
                        onClick={onTogglePreviewMode}
                        className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-[#1B4299] hover:bg-[#2352BA] text-white text-xs font-bold"
                      >
                        <CrownSvg className="w-3.5 h-3.5" />
                        <span>{citizenPreviewMode ? 'Voltar ao Modo Coroa Admin' : 'Simular Visão de Cidadão'}</span>
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={onLogout}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl border border-amber-300/40 text-amber-200 text-xs font-bold hover:bg-amber-400/15"
                    >
                      <LogOut className="w-3.5 h-3.5" />
                      <span>Sair da Sessão</span>
                    </button>
                    {!isRealRoyalOwner && deleteStep === 0 && (
                      <button
                        type="button"
                        onClick={() => setDeleteStep(1)}
                        className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl border border-rose-400/45 text-rose-200 hover:bg-rose-600/20 text-xs font-bold"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                        <span>Excluir Conta</span>
                      </button>
                    )}
                  </div>
                </div>

                {!isRealRoyalOwner && deleteStep === 1 && (
                  <div className="p-3 rounded-xl bg-rose-500/15 border border-rose-400/40 space-y-2 text-xs">
                    <p className="text-[11px] text-rose-100">
                      Tem certeza? Todos os seus cargos serão liberados e seus dados removidos permanentemente.
                    </p>
                    <div className="flex gap-2">
                      <button
                        type="button"
                        onClick={() => setDeleteStep(2)}
                        className="px-3.5 py-1.5 rounded-lg bg-rose-600 text-white font-bold"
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

                {!isRealRoyalOwner && deleteStep === 2 && (
                  <div className="p-3 rounded-xl bg-rose-500/15 border border-rose-400/40 space-y-2 text-xs">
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
                        className="px-3.5 py-1.5 rounded-lg bg-rose-600 text-white font-bold disabled:opacity-45"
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

            {/* TELA FOCADA DE EDIÇÃO DE PERFIL (aberta pelo botão único "Editar Perfil" no topo) */}
            {profileSubTab === 'edit' && (
              <form
                onSubmit={async (e) => {
                  await handleSaveProfile(e);
                  setProfileSubTab('docs');
                }}
                className="bg-[var(--card)] border border-[#D4AF37]/30 rounded-3xl p-5 sm:p-7 space-y-5 max-w-3xl mx-auto"
              >
                <div className="flex items-center justify-between gap-2 border-b border-[var(--line)] pb-3">
                  <h3 className="font-display text-xl font-bold text-white">Editar Perfil</h3>
                  <button
                    type="button"
                    onClick={() => setProfileSubTab('docs')}
                    className="text-xs font-bold text-slate-300 hover:text-white"
                  >
                    Cancelar
                  </button>
                </div>

                <div className="p-4 rounded-2xl bg-[var(--paper)] border border-[var(--line)] space-y-4">
                  <div className="flex flex-wrap items-center justify-between gap-3">
                    <div className="flex items-center gap-3.5">
                      <CitizenAvatar
                        avatarUrl={profRemoveAvatar ? '' : profAvatarUrl}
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
                      <label className="cursor-pointer inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-[#012169] hover:bg-[#172554] text-white text-xs font-bold">
                        <Camera className="w-3.5 h-3.5" />
                        <span>{!profRemoveAvatar && profAvatarUrl ? 'Mudar Foto de Perfil' : 'Colocar Foto de Perfil'}</span>
                        <input
                          type="file"
                          accept="image/*"
                          onChange={handleProfilePhotoPick}
                          className="hidden"
                        />
                      </label>
                      {!profRemoveAvatar && profAvatarUrl && (
                        <button
                          type="button"
                          onClick={() => {
                            setProfAvatarUrl('');
                            setProfRemoveAvatar(true);
                          }}
                          className="px-3 py-2 rounded-xl border border-[var(--line)] text-xs font-semibold hover:bg-[var(--paper-2)]"
                        >
                          Remover Foto
                        </button>
                      )}
                    </div>
                  </div>

                  {/* Foto de Capa do Perfil (800×300) */}
                  <div className="pt-3 border-t border-[var(--line)] space-y-2">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <span className="text-xs font-bold text-[var(--ink-soft)]">Foto de Capa (Banner do Perfil)</span>
                      <div className="flex flex-wrap items-center gap-2">
                        <label className="cursor-pointer inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-[#172554] hover:bg-[#012169] text-white text-xs font-bold">
                          <Camera className="w-3.5 h-3.5" />
                          <span>{!profRemoveCover && profCoverUrl ? 'Mudar Capa' : 'Colocar Capa'}</span>
                          <input
                            type="file"
                            accept="image/*"
                            onChange={handleProfileCoverPick}
                            className="hidden"
                          />
                        </label>
                        {!profRemoveCover && profCoverUrl && (
                          <button
                            type="button"
                            onClick={() => {
                              setProfCoverUrl('');
                              setProfRemoveCover(true);
                            }}
                            className="px-3 py-1.5 rounded-xl border border-[var(--line)] text-xs font-semibold hover:bg-[var(--paper-2)]"
                          >
                            Remover Capa
                          </button>
                        )}
                      </div>
                    </div>
                    {!profRemoveCover && profCoverUrl ? (
                      <div className="rounded-xl overflow-hidden border border-[var(--line)] h-24 w-full bg-[#0b1938]">
                        <img
                          src={profCoverUrl}
                          alt="Prévia da capa do perfil"
                          className="w-full h-full object-cover"
                        />
                      </div>
                    ) : (
                      <div className="rounded-xl border border-dashed border-[var(--line)] h-16 w-full flex items-center justify-center text-[11px] text-[var(--ink-soft)] bg-gradient-to-r from-[#172554]/20 to-[#3A0E20]/20">
                        Nenhuma foto de capa selecionada (proporção recomendada 800×300)
                      </div>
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
                    <span className="text-xs text-[var(--ink-soft)]">Gênero (Flexão de Títulos &amp; Documentos)</span>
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
                          onClick={() => goSub('parties')}
                          className="text-sky-300 font-bold hover:underline"
                        >
                          Partidos →
                        </button>
                      </div>
                    </div>
                  </div>
                  <label className="block">
                    <span className="text-xs text-[var(--ink-soft)]">Nação &amp; Capital</span>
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
                            : 'border-[#1E3560] bg-[#172554] text-slate-400 hover:text-slate-200'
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
                <div className="flex items-center justify-end gap-2 pt-2 border-t border-[var(--line)]">
                  <button
                    type="button"
                    onClick={() => setProfileSubTab('docs')}
                    className="px-4 py-2.5 rounded-xl border border-[var(--line)] text-xs font-bold text-slate-200 hover:bg-white/5"
                  >
                    Cancelar
                  </button>
                  <button
                    type="submit"
                    disabled={busy}
                    className="px-5 py-2.5 rounded-xl bg-[#D4AF37] hover:bg-[#F5D77A] text-[#071124] text-xs font-bold disabled:opacity-50"
                  >
                    {busy ? 'Salvando...' : 'Salvar Alterações'}
                  </button>
                </div>
              </form>
            )}
          </div>
        );
      })()}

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
