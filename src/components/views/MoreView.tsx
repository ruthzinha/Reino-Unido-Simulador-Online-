import React, { useMemo, useState } from 'react';
import {
  AlertTriangle,
  ArrowLeft,
  Award,
  Banknote,
  BarChart3,
  BookOpen,
  Briefcase,
  Building2,
  Camera,
  CheckCircle2,
  FileText,
  GraduationCap,
  Heart,
  Home,
  Landmark,
  LineChart,
  LogOut,
  Search,
  Sparkles,
  Ticket,
  Trash2,
  TrendingUp,
  User,
  Users,
  XCircle,
} from 'lucide-react';
import {
  BAR_EXAM_QUESTIONS,
  COMPANY_SECTORS,
  OXFORD_COURSES,
  PUBLIC_UNIVERSITIES_UK,
  UK_AVATARS,
  UK_NATIONS,
  UK_PARTIES,
  UK_PROPERTIES_CATALOG,
  formatGBP,
  getNation,
  getParty,
  getSeasonalGifts,
  getSectorLabel,
  getUkSeasonMode,
  type NationId,
} from '../../data/ukData';
import type {
  ApprovalRating,
  BankTransaction,
  Bill,
  ChristmasClaim,
  Citizen,
  Company,
  CompanySector,
  GameSnapshot,
  LotteryTicket,
  NotaryDocument,
  OpinionPoll,
  WorldState,
} from '../../types/game';
import {
  affiliateParty,
  authorizeCompany,
  bankLoanAction,
  buyProperty,
  candidatePartyBoard,
  closePartyBoardElection,
  collectPropertyRent,
  companySaleAction,
  completeAcademicCourse,
  createCompany,
  requestIncorporationCertificate,
  authorizeIncorporationCertificate,
  createNotaryDoc,
  createOpinionPoll,
  createUniversityCourse,
  deleteMyAccount,
  depositCompanyCash,
  distributeCompanyDividends,
  divorceCivilMarriage,
  enrollUniversityCourse,
  executeCompanyAction,
  finalizeUniversityCourse,
  gradeUniversityStudent,
  launchCompanyIPO,
  manageCompanyEmployee,
  moveSavingsGilts,
  openBankAccount,
  openPartyBoardElection,
  passBarExam,
  placeLotteryBet,
  proposeMarriage,
  registerFamilySurname,
  registerFiliation,
  requestSibling,
  resignOffice,
  respondMarriage,
  respondSibling,
  sendBankTransfer,
  submitApprovalRating,
  submitTenderProposal,
  togglePartyAlliance,
  tradeStock,
  updateBrokerageFees,
  updateCompanySharesOffer,
  updateMyProfile,
  voteOpinionPoll,
  votePartyBoard,
} from '../../services/worldService';
import { formatRelativeTime, getCitizenOffices, getResignableOffices } from '../../utils/citizenOffices';
import {
  GENDER_OPTIONS,
  type GenderType,
  getGenderLabel,
  getGenderedCitizenNoun,
  getGenderedFamilyRole,
  getGenderedMaritalStatus,
} from '../../utils/gender';
import { resizeImageToDataUrl } from '../../utils/imageUpload';
import { AttachmentBadges, AttachmentPicker } from '../AttachmentControls';
import { BritishDiplomaCard, OfficialCertificateModal, UkIdentityCard } from '../UkIdentityCard';
import { CitizenAvatar, CrownSvg, GiftBoxSvg } from '../UkSymbols';
import { RoyalAdminView } from './RoyalAdminView';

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
  isRoyalAdmin: boolean;
  isRealRoyalOwner: boolean;
  citizenPreviewMode: boolean;
  snapshot: GameSnapshot | null;
  firebaseReady: boolean;
  sessionToken: string | null;
  recoveryCode: string | null;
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
  isRoyalAdmin,
  isRealRoyalOwner,
  citizenPreviewMode,
  snapshot,
  firebaseReady,
  sessionToken,
  recoveryCode,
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
      : validSubs.has(initialSub as MoreSub)
      ? (initialSub as MoreSub)
      : 'hub';
  const [sub, setSub] = useState<MoreSub>(resolvedInitialSub);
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

  // Lottery state
  const [lotNums, setLotNums] = useState<number[]>([3, 7, 14]);

  // Companies & Universities state
  const [compName, setCompName] = useState('');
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
  const [courseDrafts, setCourseDrafts] = useState<
    Record<
      string,
      { title: string; duration: string; enrollFee: string; tuitionFee: string; endsAt: string; pop: string }
    >
  >({});

  // Parties state
  const [boardDurationDrafts, setBoardDurationDrafts] = useState<Record<string, string>>({});
  const [boardEndAtDrafts, setBoardEndAtDrafts] = useState<Record<string, string>>({});
  const [allianceTargetDrafts, setAllianceTargetDrafts] = useState<Record<string, string>>({});

  // Notary & Civil Registry state
  const [notarySubTab, setNotarySubTab] = useState<'civil' | 'docs'>('civil');
  const [notType, setNotType] = useState<NotaryDocument['type']>('contrato');
  const [notTitle, setNotTitle] = useState('');
  const [notParties, setNotParties] = useState(me.politicalName);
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
  const [certPreview, setCertPreview] = useState<{
    title: string;
    protocol: string;
    issuedAt: number;
    body: string;
    parties?: string;
  } | null>(null);

  // Bar exam answers
  const [barAnswers, setBarAnswers] = useState<Record<number, number>>({});

  // Approval & Polls
  const [myApprovalStance, setMyApprovalStance] = useState<'aprovo' | 'reprovo' | 'abstenho'>('aprovo');
  const [myComment, setMyComment] = useState('');
  const [pollQuestion, setPollQuestion] = useState('');
  const [pollOptsRaw, setPollOptsRaw] = useState('Aprovo, Reprovo, Indeciso');

  // Profile state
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
  const myBrokerage = brokerages.find((b) => b.id === (me.bankId || me.brokerageId)) || null;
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
  const privateUniversities = useMemo(
    () => authorizedCompanies.filter((c) => c.sector === 'education'),
    [authorizedCompanies]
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
          color: 'from-blue-600 to-indigo-700',
          icon: User,
        },
        {
          id: 'tutorial' as const,
          title: 'Como Jogar (Tutorial)',
          desc: 'Guia das Instituições, Rede Britânia e Bolsa de Londres',
          color: 'from-sky-500 to-blue-700',
          icon: BookOpen,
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
          color: 'from-amber-500 to-orange-600',
          icon: Landmark,
        },
        {
          id: 'stock_exchange' as const,
          title: 'Bolsa de Valores de Londres',
          desc: `Índice ${lseIndexNow} pts · ${listedCompanies.length} ações · ${brokerages.length} banco(s)`,
          color: 'from-emerald-500 to-teal-700',
          icon: LineChart,
        },
        {
          id: 'lottery' as const,
          title: 'Loteria Real do Reino Unido',
          desc: `Prêmio acumulado: ${formatGBP(world.lotteryJackpotGBP || 5000)}`,
          color: 'from-purple-600 to-fuchsia-700',
          icon: Ticket,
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
          color: 'from-cyan-600 to-blue-700',
          icon: Building2,
        },
        {
          id: 'properties' as const,
          title: 'Imóveis & Aluguéis',
          desc: `${me.ownedProperties?.length || 0} imóvel(is) · renda diária`,
          color: 'from-emerald-600 to-teal-700',
          icon: Home,
        },
      ],
    },
    {
      title: 'Serviços',
      items: [
        {
          id: 'education' as const,
          title: 'Universidades & Ordem dos Advogados',
          desc: me.approvedBar
            ? 'Oxford, Cambridge, Edimburgo, Privadas & Ordem dos Advogados'
            : 'Universidades Públicas, Privadas e Exame da Ordem',
          color: 'from-indigo-600 to-blue-700',
          icon: GraduationCap,
        },
        {
          id: 'notary' as const,
          title: 'Cartório Civil & Família',
          desc: `Sobrenome, Casamento, Irmãos, Filiação & ${notaryDocs.length} ato(s)`,
          color: 'from-slate-600 to-slate-800',
          icon: FileText,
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
          color: 'from-rose-600 to-red-700',
          icon: Users,
        },
        {
          id: 'polls' as const,
          title: 'Aprovação & Pesquisas',
          desc: `${polls.length} enquete(s) · Avalie o Governo`,
          color: 'from-pink-600 to-rose-700',
          icon: BarChart3,
        },
        {
          id: 'rankings' as const,
          title: 'Rankings Forbes & Popularidade',
          desc: 'Maiores fortunas e lideranças',
          color: 'from-yellow-500 to-amber-600',
          icon: Award,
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
                desc: 'Aceitar contas, Títulos, Selo Verificado, Ciclo & Sanção',
                color: 'from-amber-400 to-yellow-600',
                icon: Sparkles,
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

  async function handleCreateUniversityCourse(compId: string) {
    const d = courseDrafts[compId] || {
      title: '',
      duration: 'Formação Superior',
      enrollFee: '50',
      tuitionFee: '150',
      endsAt: '',
      pop: '15',
    };
    if (!d.title.trim()) return;
    const endsAtTs = d.endsAt ? new Date(d.endsAt).getTime() : undefined;
    setBusy(true);
    try {
      const next = await createUniversityCourse(
        compId,
        {
          title: d.title.trim(),
          durationLabel: d.duration.trim() || 'Curso Privado',
          enrollmentFeeGBP: Math.max(0, Number(d.enrollFee) || 0),
          tuitionFeeGBP: Math.max(0, Number(d.tuitionFee) || 0),
          endsAt: endsAtTs && Number.isFinite(endsAtTs) ? endsAtTs : undefined,
          bonusPopularity: Math.max(5, Math.min(40, Number(d.pop) || 15)),
        },
        sessionToken
      );
      onSnapshot(next);
      setCourseDrafts((p) => ({
        ...p,
        [compId]: { title: '', duration: 'Formação Superior', enrollFee: '50', tuitionFee: '150', endsAt: '', pop: '15' },
      }));
      onNotify('Novo curso lançado na Universidade Privada!');
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Erro ao criar curso universitário.');
    } finally {
      setBusy(false);
    }
  }

  async function handleEnrollUniversityCourse(compId: string, courseId: string) {
    setBusy(true);
    try {
      const next = await enrollUniversityCourse(compId, courseId, sessionToken);
      onSnapshot(next);
      onNotify('Matrícula efetuada! Aguarde a avaliação e finalização da turma para receber seu certificado.');
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Erro ao matricular no curso.');
    } finally {
      setBusy(false);
    }
  }

  async function handleGradeStudent(
    compId: string,
    courseId: string,
    studentUid: string,
    grade: 'aprovado' | 'reprovado'
  ) {
    setBusy(true);
    try {
      const next = await gradeUniversityStudent(compId, courseId, studentUid, grade, sessionToken);
      onSnapshot(next);
      onNotify(`Aluno marcado como ${grade}.`);
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Erro ao avaliar aluno.');
    } finally {
      setBusy(false);
    }
  }

  async function handleFinalizeCourse(compId: string, courseId: string) {
    setBusy(true);
    try {
      const next = await finalizeUniversityCourse(compId, courseId, sessionToken);
      onSnapshot(next);
      onNotify('Turma finalizada e Certificados Acadêmicos emitidos aos aprovados!');
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Erro ao finalizar turma.');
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
      onNotify('Informe o nome da empresa e selecione um Certificado de Incorporação aprovado.');
      return;
    }
    setBusy(true);
    try {
      const next = await createCompany(compName, selectedCertId, sessionToken);
      onSnapshot(next);
      setCompName('');
      setSelectedCertId('');
      onNotify('Empresa fundada com sucesso via Companies House!');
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
      onNotify('Dividendos distribuídos aos acionistas!');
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
      onNotify('Conta bancária e de investimentos aberta com sucesso!');
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Erro ao abrir conta bancária.');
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
      onNotify('Escritura de imóvel registrada!');
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Erro na aquisição.');
    } finally {
      setBusy(false);
    }
  }

  async function handleCollectRent() {
    setBusy(true);
    try {
      const next = await collectPropertyRent(sessionToken);
      onSnapshot(next);
      onNotify('Aluguéis do dia recolhidos!');
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Não há aluguéis disponíveis agora.');
    } finally {
      setBusy(false);
    }
  }

  async function handleCreateNotary(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    try {
      const next = await createNotaryDoc(
        {
          type: notType,
          title: notTitle,
          parties: notParties,
          body: notBody,
          docUrl: notDocUrl.trim() || undefined,
          pdfName: notPdfName || undefined,
          pdfDataUrl: notPdfDataUrl || undefined,
        },
        sessionToken
      );
      onSnapshot(next);
      setNotTitle('');
      setNotBody('');
      setNotDocUrl('');
      setNotPdfName('');
      setNotPdfDataUrl('');
      onNotify('Documento lavrado no Cartório Real!');
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Erro ao lavrar documento.');
    } finally {
      setBusy(false);
    }
  }

  async function handleCourse(courseId: string) {
    setBusy(true);
    try {
      const next = await completeAcademicCourse(courseId, sessionToken);
      onSnapshot(next);
      onNotify('Diploma registrado no seu currículo político!');
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Erro no curso.');
    } finally {
      setBusy(false);
    }
  }

  async function handleBarSubmit(e: React.FormEvent) {
    e.preventDefault();
    const allRight = BAR_EXAM_QUESTIONS.every((q, idx) => barAnswers[idx] === q.answerIndex);
    if (!allRight) {
      onNotify('Revise suas respostas do Exame da Ordem antes de enviar.');
      return;
    }
    setBusy(true);
    try {
      const next = await passBarExam(sessionToken);
      onSnapshot(next);
      onNotify('Parabéns! Você recebeu habilitação na Ordem dos Advogados!');
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Erro no exame.');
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
    const opts = pollOptsRaw
      .split(',')
      .map((s) => s.trim())
      .filter(Boolean);
    setBusy(true);
    try {
      const next = await createOpinionPoll(pollQuestion, opts, sessionToken);
      onSnapshot(next);
      setPollQuestion('');
      onNotify('Pesquisa de opinião publicada!');
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Erro ao criar pesquisa.');
    } finally {
      setBusy(false);
    }
  }

  async function handleVotePoll(pollId: string, idx: number) {
    setBusy(true);
    try {
      const next = await voteOpinionPoll(pollId, idx, sessionToken);
      onSnapshot(next);
      onNotify('Resposta registrada na pesquisa!');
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

          {sub === 'bank' && seasonMode !== 'regular' && !todayClaimKeys.has(bankGift.key) && (
            <button
              type="button"
              onClick={() => onClaimGift(bankGift.key, bankGift.label, bankGift.rewardGBP)}
              className="inline-flex items-center gap-2 px-3.5 py-2 rounded-xl bg-rose-600 text-white text-xs font-bold"
            >
              <GiftBoxSvg className="w-4 h-4" />
              <span>Presente do Banco (+{formatGBP(bankGift.rewardGBP)})</span>
            </button>
          )}
          {sub === 'companies' && seasonMode !== 'regular' && !todayClaimKeys.has(compGift.key) && (
            <button
              type="button"
              onClick={() => onClaimGift(compGift.key, compGift.label, compGift.rewardGBP)}
              className="inline-flex items-center gap-2 px-3.5 py-2 rounded-xl bg-rose-600 text-white text-xs font-bold"
            >
              <GiftBoxSvg className="w-4 h-4" />
              <span>{compGift.label} (+{formatGBP(compGift.rewardGBP)})</span>
            </button>
          )}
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
                        className="text-left p-4 rounded-2xl bg-[var(--card)] border border-[var(--line)] hover:border-amber-400/70 hover:shadow-sm transition-all flex items-center gap-3.5"
                      >
                        <div className={`w-11 h-11 rounded-xl bg-gradient-to-br ${item.color} text-white flex items-center justify-center shrink-0 shadow-xs`}>
                          <Icon className="w-5 h-5" />
                        </div>
                        <div className="min-w-0">
                          <div className="font-bold text-sm truncate">{item.title}</div>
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
                            <div className="text-[11px] font-bold text-amber-300 uppercase">
                              Banco & Instituição Autorizada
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

                        <div className="grid grid-cols-2 gap-2 text-xs font-mono-num">
                          <div className="p-2.5 rounded-xl bg-[var(--paper-2)]">
                            <div className="text-[10px] text-[var(--ink-soft)]">Comissão</div>
                            <div className="font-bold">{(b.commissionPct ?? 1.5).toFixed(1)}%</div>
                          </div>
                          <div className="p-2.5 rounded-xl bg-[var(--paper-2)]">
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

      {/* BANCO CENTRAL & CONTAS BANCÁRIAS */}
      {sub === 'bank' && (
        <div className="space-y-5">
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
              <div className="text-[11px] text-amber-100">Pontuação · Juros Base</div>
              <div className="font-mono-num text-xl font-bold mt-1">
                {me.creditScore} · {world.bankRate.toFixed(2)}%
              </div>
            </div>
          </div>

          <div className="rounded-2xl bg-[var(--card)] border border-[var(--line)] p-4 flex flex-wrap items-center justify-between gap-3 text-xs">
            <div className="flex items-center gap-3">
              <Banknote className="w-5 h-5 text-amber-300 shrink-0" />
              <div>
                <div className="font-bold text-white">
                  {me.bankName ? `Conta Bancária Ativa: ${me.bankName}` : 'Você ainda não possui conta em banco privado'}
                </div>
                <div className="text-[var(--ink-soft)] font-mono-num">
                  {me.bankAccountNumber
                    ? `Agência & Conta: ${me.bankAccountNumber}`
                    : 'Escolha um banco autorizado abaixo para emitir seu número de conta e operar na Bolsa.'}
                </div>
              </div>
            </div>
            {brokerages.length > 0 && (
              <div className="flex flex-wrap gap-2">
                {brokerages.map((bk) => {
                  const isMine = (me.bankId || me.brokerageId) === bk.id;
                  return (
                    <button
                      key={bk.id}
                      type="button"
                      disabled={busy || isMine}
                      onClick={() => handleOpenBrokerage(bk.id)}
                      className={`px-3 py-1.5 rounded-xl text-[11px] font-bold ${
                        isMine
                          ? 'bg-emerald-600/30 border border-emerald-400/50 text-emerald-200'
                          : 'bg-amber-400 hover:bg-amber-300 text-slate-950'
                      }`}
                    >
                      {isMine ? `✓ ${bk.name}` : `Abrir Conta: ${bk.name} (${formatGBP(bk.openingFeeGBP ?? 0)})`}
                    </button>
                  );
                })}
              </div>
            )}
          </div>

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
                  <option key={c.userId} value={c.userId}>{c.politicalName} ({c.party})</option>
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

              <div className="pt-3 border-t border-[var(--line)] space-y-2">
                <h3 className="font-display text-base font-bold">Crédito & Empréstimos</h3>
                <input
                  type="number"
                  min={1}
                  value={loanAmount}
                  onChange={(e) => setLoanAmount(e.target.value)}
                  className="w-full px-3 py-2 rounded-xl border border-[var(--line)] bg-[var(--paper)] text-xs font-mono-num"
                />
                <div className="grid grid-cols-2 gap-2">
                  <button type="button" disabled={busy} onClick={() => handleLoan('borrow')} className="py-2 rounded-xl bg-amber-500 text-slate-950 text-xs font-bold">
                    Tomar Empréstimo
                  </button>
                  <button type="button" disabled={busy} onClick={() => handleLoan('repay')} className="py-2 rounded-xl bg-[#012169] text-white text-xs font-bold">
                    Quitar Dívida
                  </button>
                </div>
              </div>
            </div>

            <div className="lg:col-span-4 bg-[var(--card)] border border-[var(--line)] rounded-2xl p-5 space-y-3">
              <h3 className="font-display text-base font-bold">Orçamento & Finanças Públicas</h3>
              <p className="text-xs text-[var(--ink-soft)]">
                O planejamento financeiro da União é definido pelo <strong>Orçamento do Mandato</strong> em <strong>Poderes → 10 Downing Street</strong> e executado manualmente pelo Tesouro de Sua Majestade.
              </p>

              <div className="pt-3 border-t border-[var(--line)]">
                <div className="text-xs font-bold mb-2">Extrato Recente ({transactions.length})</div>
                <div className="space-y-1.5 max-h-44 overflow-y-auto text-xs">
                  {transactions.slice(0, 8).map((tx) => (
                    <div key={tx.id} className="flex justify-between gap-2">
                      <span className="truncate">{tx.description}</span>
                      <span className="font-mono-num font-bold shrink-0">{formatGBP(tx.amountGBP)}</span>
                    </div>
                  ))}
                </div>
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
                        <Building2 className="w-5 h-5 text-amber-400" /> Companies House (Casa das Empresas do Reino Unido)
                      </h3>
                      <p className="text-xs text-[var(--ink-soft)] mt-0.5">
                        Antes de fundar uma empresa, solicite um Certificado de Incorporação (Taxa: £150) escolhendo o setor obrigatório. Após aprovação do(a) Secretário(a) de Negócios & Habitação, o número CRN é emitido para fundar a companhia.
                      </p>
                    </div>
                  </div>

                  {canAuthorizeCerts && pendingCerts.length > 0 && (
                    <div className="p-4 rounded-xl bg-amber-500/15 border border-amber-400/40 space-y-3">
                      <div className="text-xs font-bold text-amber-200">
                        Certificados de Incorporação Aguardando Aprovação ({pendingCerts.length})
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
                      <div className="font-bold text-sm">Solicitar Certificado de Incorporação</div>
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
                                  <span className="px-2 py-0.5 rounded bg-emerald-500/20 text-emerald-200 text-[10px] font-bold">
                                    Aprovado ✓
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
                      <h3 className="font-display text-lg font-bold">Fundar Empresa</h3>
                      <span className="font-mono-num text-xs font-bold text-amber-300">
                        Taxa: {formatGBP(foundationFee)}
                      </span>
                    </div>
                    <p className="text-[11px] text-[var(--ink-soft)]">
                      Selecione um Certificado de Incorporação aprovado na Companies House para fundar sua empresa com o CRN oficial.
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
                      <label className="text-[11px] text-[var(--ink-soft)] block mb-1">Certificado de Incorporação Aprovado</label>
                      {myApprovedCerts.length === 0 ? (
                        <div className="p-2.5 rounded-xl bg-amber-500/15 border border-amber-400/40 text-[11px] text-amber-200">
                          Nenhum certificado aprovado. Solicite na Companies House acima.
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
                      const isOwner = c.ownerId === me.userId || c.presidentId === me.userId;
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
                                {c.isStateOwned && (
                                  <span className="px-2 py-0.5 rounded bg-amber-400/20 border border-amber-400/40 text-amber-200 text-[10px] font-bold">
                                    Estatal Pública
                                  </span>
                                )}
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

                              {/* IPO or Edit Shares Offer */}
                              {!c.ipoActive ? (
                                <div className="p-3 rounded-xl bg-[var(--paper-2)] space-y-2">
                                  <div className="font-bold text-sky-300">Abrir Capital na Bolsa de Londres</div>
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

      {/* IMÓVEIS & ALUGUÉIS */}
      {sub === 'properties' && (
        <div className="space-y-4">
          <div className="bg-[var(--card)] border border-[var(--line)] rounded-2xl p-5 flex flex-wrap items-center justify-between gap-3">
            <div>
              <h3 className="font-display text-lg font-bold">Imóveis do Reino Unido</h3>
              <p className="text-xs text-[var(--ink-soft)]">
                Adquira propriedades em Londres, Edimburgo, Cardiff e Belfast e receba aluguel diário.
              </p>
            </div>
            {me.ownedProperties?.length > 0 && (
              <button
                type="button"
                disabled={busy}
                onClick={handleCollectRent}
                className="px-4 py-2.5 rounded-xl bg-emerald-600 text-white text-xs font-bold"
              >
                Recolher Aluguéis de Hoje
              </button>
            )}
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
            {UK_PROPERTIES_CATALOG.map((p) => {
              const owned = me.ownedProperties?.includes(p.id);
              return (
                <div key={p.id} className="bg-[var(--card)] border border-[var(--line)] rounded-2xl p-4 space-y-3">
                  <div className="flex items-center justify-between">
                    <span className="px-2 py-0.5 rounded bg-emerald-600 text-white text-[10px] font-bold">{p.tier}</span>
                    <span className="font-mono-num text-xs font-bold text-emerald-400">+{formatGBP(p.dailyRentGBP)}/dia</span>
                  </div>
                  <div>
                    <div className="font-bold text-sm">{p.name}</div>
                    <div className="text-xs text-[var(--ink-soft)]">{p.location}</div>
                  </div>
                  {owned ? (
                    <div className="py-2 text-center rounded-xl bg-emerald-500/20 border border-emerald-400/40 text-emerald-200 text-xs font-bold">
                      Imóvel Adquirido
                    </div>
                  ) : (
                    <button
                      type="button"
                      disabled={busy}
                      onClick={() => handleBuyProperty(p.id)}
                      className="w-full py-2 rounded-xl bg-[#012169] text-white text-xs font-bold"
                    >
                      Comprar por {formatGBP(p.priceGBP)}
                    </button>
                  )}
                </div>
              );
            })}
          </div>
        </div>
      )}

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
            {UK_PARTIES.map((p) => {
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
                          <span className="px-2.5 py-1 rounded-lg bg-white text-slate-950 text-[11px] font-bold">
                            Seu Partido
                          </span>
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
                                  className="px-2 py-0.5 rounded bg-emerald-500/20 border border-emerald-400/40 text-emerald-200 text-[11px] font-bold"
                                >
                                  ✓ Aliança com {getParty(code).shortName}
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

      {/* CARTÓRIO CIVIL & FAMÍLIA */}
      {sub === 'notary' && (
        <div className="space-y-4">
          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              onClick={() => setNotarySubTab('civil')}
              className={`px-4 py-2 rounded-xl text-xs font-bold border ${
                notarySubTab === 'civil'
                  ? 'bg-rose-600 text-white border-rose-500'
                  : 'bg-[var(--card)] border-[var(--line)] text-[var(--ink-soft)]'
              }`}
            >
              Registro Civil & Família
            </button>
            <button
              type="button"
              onClick={() => setNotarySubTab('docs')}
              className={`px-4 py-2 rounded-xl text-xs font-bold border ${
                notarySubTab === 'docs'
                  ? 'bg-[#012169] text-white border-blue-400/50'
                  : 'bg-[var(--card)] border-[var(--line)] text-[var(--ink-soft)]'
              }`}
            >
              Atos, Procurações & Certidões ({notaryDocs.length})
            </button>
          </div>

          {notarySubTab === 'civil' ? (
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
              {/* Surname & Marriage */}
              <div className="lg:col-span-6 space-y-4">
                <form onSubmit={handleSaveSurname} className="bg-[var(--card)] border border-[var(--line)] rounded-2xl p-5 space-y-3">
                  <div className="flex items-center gap-2">
                    <Heart className="w-4 h-4 text-rose-400" />
                    <h3 className="font-display text-lg font-bold">Sobrenome & Estado Civil</h3>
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
                      Averbar Sobrenome
                    </button>
                  </div>
                </form>

                {/* Pending Marriage Proposals */}
                {(me.marriageProposals || []).length > 0 && (
                  <div className="bg-rose-500/15 border border-rose-400/40 rounded-2xl p-4 space-y-2.5 text-xs">
                    <div className="font-bold text-rose-200">
                      Pedidos de Casamento Civil Recebidos ({(me.marriageProposals || []).length})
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
                    <div className="font-bold text-sm">Certidão de Casamento Civil</div>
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
                            )} perante o Cartório Civil do Reino Unido.`,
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
                        Averbar Divórcio Civil
                      </button>
                    </div>
                  </div>
                ) : (
                  <form onSubmit={handleProposeMarriage} className="bg-[var(--card)] border border-[var(--line)] rounded-2xl p-5 space-y-3 text-xs">
                    <h3 className="font-display text-base font-bold">Casamento Civil Igualitário</h3>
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
                      Pedidos de Irmandade Recebidos ({(me.siblingRequests || []).length})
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
                            Aceitar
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
                  <h3 className="font-display text-base font-bold">Reconhecimento de Irmandade</h3>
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

              {/* Filiation & Family Tree */}
              <div className="lg:col-span-6 space-y-4">
                <form onSubmit={handleRegisterFiliation} className="bg-[var(--card)] border border-[var(--line)] rounded-2xl p-5 space-y-3 text-xs">
                  <h3 className="font-display text-lg font-bold">Filiação (Biológica, Adotiva ou Afetiva)</h3>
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
                          {c.politicalName}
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
                    Averbar Filiação Civil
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
                        const targetCit = citizens.find((c) => c.userId === link.targetUserId);
                        const roleLabel = getGenderedFamilyRole(link.relation, targetCit?.gender);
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
          ) : (
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
              <form onSubmit={handleCreateNotary} className="lg:col-span-5 bg-[var(--card)] border border-[var(--line)] rounded-2xl p-5 space-y-3 h-fit">
                <h3 className="font-display text-lg font-bold">Lavrar Ato no Cartório</h3>
                <select
                  value={notType}
                  onChange={(e) => setNotType(e.target.value as NotaryDocument['type'])}
                  className="w-full px-3 py-2 rounded-xl border border-[var(--line)] bg-[var(--paper)] text-xs"
                >
                  <option value="contrato">Contrato Político / Aliança</option>
                  <option value="procuracao">Procuração Pública</option>
                  <option value="certidao">Certidão Oficial</option>
                </select>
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
                  placeholder="Termos e cláusulas..."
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
                  Registrar no Cartório
                </button>
              </form>

              <div className="lg:col-span-7 bg-[var(--card)] border border-[var(--line)] rounded-2xl p-5 space-y-3">
                <h3 className="font-display text-lg font-bold">Atos & Certidões Lavradas ({notaryDocs.length})</h3>
                {notaryDocs.length === 0 ? (
                  <p className="text-xs text-[var(--ink-soft)]">Nenhum documento lavrado ainda.</p>
                ) : (
                  <div className="space-y-2.5 max-h-[32rem] overflow-y-auto">
                    {notaryDocs.map((d) => (
                      <div key={d.id} className="p-3.5 rounded-xl bg-[var(--paper)] border border-[var(--line)] text-xs space-y-1.5">
                        <div className="flex justify-between font-bold">
                          <span>{d.protocol} · {d.type.toUpperCase()}</span>
                          <span>{d.authorName}</span>
                        </div>
                        <div className="text-sm font-bold">{d.title}</div>
                        <div className="text-[var(--ink-soft)]">Partes: {d.parties}</div>
                        <p>{d.body}</p>
                        <AttachmentBadges docUrl={d.docUrl} pdfName={d.pdfName} pdfDataUrl={d.pdfDataUrl} />
                        <div>
                          <button
                            type="button"
                            onClick={() =>
                              setCertPreview({
                                title: d.title,
                                protocol: d.protocol,
                                issuedAt: d.createdAt,
                                parties: d.parties,
                                body: d.body,
                              })
                            }
                            className="mt-1 px-2.5 py-1 rounded-lg bg-amber-400/20 border border-amber-400/40 text-amber-200 text-[10px] font-bold"
                          >
                            Visualizar Certidão Oficial
                          </button>
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>
          )}

          <OfficialCertificateModal
            open={Boolean(certPreview)}
            onClose={() => setCertPreview(null)}
            title={certPreview?.title || ''}
            protocol={certPreview?.protocol || ''}
            issuedAt={certPreview?.issuedAt || Date.now()}
            parties={certPreview?.parties}
            body={certPreview?.body || ''}
          />
        </div>
      )}

      {/* UNIVERSIDADES PÚBLICAS, PRIVADAS & ORDEM DOS ADVOGADOS */}
      {sub === 'education' && (
        <div className="space-y-5">
          {/* Public UK Universities Overview */}
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
            {PUBLIC_UNIVERSITIES_UK.map((uni) => (
              <div key={uni.id} className="bg-[var(--card)] border border-[var(--line)] rounded-2xl p-4 space-y-1">
                <div className="text-[11px] font-bold text-amber-300">{uni.city} · {getNation(uni.nation).name}</div>
                <div className="font-display text-sm font-bold">{uni.name}</div>
                <div className="text-[11px] text-[var(--ink-soft)]">{uni.prestige}</div>
              </div>
            ))}
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
            <div className="lg:col-span-6 space-y-4">
              <div className="bg-[var(--card)] border border-[var(--line)] rounded-2xl p-5 space-y-3">
                <h3 className="font-display text-lg font-bold">Cursos das Universidades Públicas do Reino Unido</h3>
                {OXFORD_COURSES.map((c) => {
                  const done = me.coursesCompleted?.includes(c.id);
                  return (
                    <div key={c.id} className="p-3.5 rounded-xl bg-[var(--paper)] border border-[var(--line)] flex items-center justify-between gap-3">
                      <div>
                        <div className="text-[10px] font-bold text-sky-300">{c.universityName}</div>
                        <div className="font-bold text-xs">{c.title}</div>
                        <div className="text-[11px] text-[var(--ink-soft)]">
                          {c.durationLabel} · +{c.bonusPopularity} popularidade
                        </div>
                      </div>
                      {done ? (
                        <span className="px-2.5 py-1 rounded-lg bg-emerald-600 text-white text-[11px] font-bold">Concluído</span>
                      ) : (
                        <button
                          type="button"
                          disabled={busy}
                          onClick={() => handleCourse(c.id)}
                          className="px-3 py-1.5 rounded-xl bg-[#012169] text-white text-xs font-bold whitespace-nowrap"
                        >
                          Cursar ({formatGBP(c.costGBP)})
                        </button>
                      )}
                    </div>
                  );
                })}
              </div>

              {/* Private Player-Owned Universities */}
              <div className="bg-[var(--card)] border border-[var(--line)] rounded-2xl p-5 space-y-3">
                <div className="flex items-center justify-between">
                  <h3 className="font-display text-lg font-bold">
                    Universidades Privadas ({privateUniversities.length})
                  </h3>
                  <button
                    type="button"
                    onClick={() => setSub('companies')}
                    className="text-[11px] font-bold text-amber-300 hover:underline"
                  >
                    Fundar Universidade →
                  </button>
                </div>

                {privateUniversities.length === 0 ? (
                  <p className="text-xs text-[var(--ink-soft)]">
                    Nenhuma universidade privada registrada ainda. Abra uma empresa no setor Educação & Universidade Privada em Empresas.
                  </p>
                ) : (
                  <div className="space-y-3">
                    {privateUniversities.map((uni) => {
                      const canManage =
                        uni.ownerId === me.userId ||
                        (uni.employees || []).some((e) => e.userId === me.userId);
                      const cDraft = courseDrafts[uni.id] || {
                        title: '',
                        duration: 'Formação Superior',
                        enrollFee: '50',
                        tuitionFee: '150',
                        endsAt: '',
                        pop: '15',
                      };
                      return (
                        <div key={uni.id} className="p-3.5 rounded-xl bg-[var(--paper)] border border-[var(--line)] space-y-2.5 text-xs">
                          <div className="flex items-center justify-between">
                            <div>
                              <div className="font-bold text-sm">{uni.name}</div>
                              <div className="text-[11px] text-[var(--ink-soft)]">Reitoria: {uni.ownerName}</div>
                            </div>
                            <span className="font-mono-num text-[11px] text-emerald-300">
                              {(uni.courses || []).length} curso(s)
                            </span>
                          </div>

                          {(uni.courses || []).map((course) => {
                            const enrolled = course.enrolledUserIds?.includes(me.userId);
                            const myGrade = course.studentGrades?.[me.userId];
                            const totalFee =
                              (course.enrollmentFeeGBP || 0) + (course.tuitionFeeGBP || 0) || course.costGBP;
                            return (
                              <div key={course.id} className="p-3 rounded-lg bg-[var(--card)] border border-[var(--line)] space-y-2">
                                <div className="flex flex-wrap items-center justify-between gap-2">
                                  <div>
                                    <div className="font-bold">{course.title}</div>
                                    <div className="text-[11px] text-[var(--ink-soft)]">
                                      {course.durationLabel} · Matrícula {formatGBP(course.enrollmentFeeGBP || 0)} + Mensalidade {formatGBP(course.tuitionFeeGBP ?? course.costGBP)} · {course.enrolledUserIds.length} aluno(s)
                                    </div>
                                    {course.endsAt && (
                                      <div className="text-[10px] text-amber-200">
                                        Encerramento: {new Date(course.endsAt).toLocaleString('pt-BR')} {course.finalized ? '· Turma Finalizada' : ''}
                                      </div>
                                    )}
                                  </div>
                                  {enrolled ? (
                                    <span
                                      className={`px-2 py-1 rounded text-white text-[10px] font-bold ${
                                        myGrade === 'aprovado'
                                          ? 'bg-emerald-600'
                                          : myGrade === 'reprovado'
                                          ? 'bg-rose-600'
                                          : 'bg-sky-600'
                                      }`}
                                    >
                                      {myGrade === 'aprovado'
                                        ? 'Aprovado(a)'
                                        : myGrade === 'reprovado'
                                        ? 'Reprovado(a)'
                                        : 'Cursando'}
                                    </span>
                                  ) : course.finalized ? (
                                    <span className="px-2 py-1 rounded bg-slate-700 text-slate-200 text-[10px] font-bold">
                                      Encerrado
                                    </span>
                                  ) : (
                                    <button
                                      type="button"
                                      disabled={busy}
                                      onClick={() => handleEnrollUniversityCourse(uni.id, course.id)}
                                      className="px-3 py-1 rounded-lg bg-indigo-600 text-white font-bold"
                                    >
                                      Matricular ({formatGBP(totalFee)})
                                    </button>
                                  )}
                                </div>

                                {canManage && course.enrolledUserIds.length > 0 && !course.finalized && (
                                  <div className="pt-2 border-t border-[var(--line)] space-y-1.5">
                                    <div className="text-[11px] font-bold text-amber-300">
                                      Avaliar Alunos & Emitir Certificados:
                                    </div>
                                    {course.enrolledUserIds.map((uid) => {
                                      const stu = citizens.find((c) => c.userId === uid);
                                      const stGrade = course.studentGrades?.[uid] || 'cursando';
                                      return (
                                        <div key={uid} className="flex flex-wrap items-center justify-between gap-2 text-[11px]">
                                          <span>
                                            {stu?.politicalName || uid} ({stGrade})
                                          </span>
                                          <div className="flex gap-1">
                                            <button
                                              type="button"
                                              disabled={busy}
                                              onClick={() => handleGradeStudent(uni.id, course.id, uid, 'aprovado')}
                                              className="px-2 py-0.5 rounded bg-emerald-600 text-white font-bold"
                                            >
                                              Aprovar
                                            </button>
                                            <button
                                              type="button"
                                              disabled={busy}
                                              onClick={() => handleGradeStudent(uni.id, course.id, uid, 'reprovado')}
                                              className="px-2 py-0.5 rounded bg-rose-600 text-white font-bold"
                                            >
                                              Reprovar
                                            </button>
                                          </div>
                                        </div>
                                      );
                                    })}
                                    <button
                                      type="button"
                                      disabled={busy}
                                      onClick={() => handleFinalizeCourse(uni.id, course.id)}
                                      className="w-full py-1.5 rounded-lg bg-emerald-600 text-white font-bold text-[11px]"
                                    >
                                      Finalizar Turma & Emitir Certificados
                                    </button>
                                  </div>
                                )}
                              </div>
                            );
                          })}

                          {canManage && (
                            <div className="pt-2 border-t border-[var(--line)] space-y-2">
                              <div className="font-bold text-indigo-300">Lançar Novo Curso (Direção / Docente)</div>
                              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                                <input
                                  type="text"
                                  value={cDraft.title}
                                  onChange={(e) =>
                                    setCourseDrafts((p) => ({
                                      ...p,
                                      [uni.id]: { ...cDraft, title: e.target.value },
                                    }))
                                  }
                                  placeholder="Nome do curso"
                                  className="sm:col-span-2 px-2.5 py-1.5 rounded-lg bg-[var(--card)] border border-[var(--line)]"
                                />
                                <input
                                  type="number"
                                  min={0}
                                  value={cDraft.enrollFee}
                                  onChange={(e) =>
                                    setCourseDrafts((p) => ({
                                      ...p,
                                      [uni.id]: { ...cDraft, enrollFee: e.target.value },
                                    }))
                                  }
                                  placeholder="Matrícula £"
                                  className="px-2.5 py-1.5 rounded-lg bg-[var(--card)] border border-[var(--line)] font-mono-num"
                                />
                                <input
                                  type="number"
                                  min={0}
                                  value={cDraft.tuitionFee}
                                  onChange={(e) =>
                                    setCourseDrafts((p) => ({
                                      ...p,
                                      [uni.id]: { ...cDraft, tuitionFee: e.target.value },
                                    }))
                                  }
                                  placeholder="Mensalidade £"
                                  className="px-2.5 py-1.5 rounded-lg bg-[var(--card)] border border-[var(--line)] font-mono-num"
                                />
                                <input
                                  type="datetime-local"
                                  value={cDraft.endsAt}
                                  onChange={(e) =>
                                    setCourseDrafts((p) => ({
                                      ...p,
                                      [uni.id]: { ...cDraft, endsAt: e.target.value },
                                    }))
                                  }
                                  className="sm:col-span-2 px-2.5 py-1.5 rounded-lg bg-[var(--card)] border border-[var(--line)] text-[11px] text-white"
                                />
                              </div>
                              <button
                                type="button"
                                disabled={busy}
                                onClick={() => handleCreateUniversityCourse(uni.id)}
                                className="w-full py-1.5 rounded-lg bg-indigo-600 text-white font-bold"
                              >
                                Publicar Curso na Universidade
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

            <div className="lg:col-span-6 space-y-4">
              {(me.universityDiplomas || []).length > 0 && (
                <div className="bg-[var(--card)] border border-[var(--line)] rounded-2xl p-5 space-y-3">
                  <h3 className="font-display text-lg font-bold">
                    Meus Certificados Acadêmicos Britânicos ({(me.universityDiplomas || []).length})
                  </h3>
                  <div className="space-y-2.5">
                    {(me.universityDiplomas || []).map((dip) => (
                      <BritishDiplomaCard key={dip.id} diploma={dip} citizen={me} />
                    ))}
                  </div>
                </div>
              )}

              <form onSubmit={handleBarSubmit} className="bg-[var(--card)] border border-[var(--line)] rounded-2xl p-5 space-y-4 h-fit">
                <h3 className="font-display text-lg font-bold">Exame da Ordem dos Advogados</h3>
                {me.approvedBar ? (
                  <div className="p-4 rounded-xl bg-emerald-500/20 border border-emerald-400/40 text-xs font-bold text-emerald-200">
                    Você está habilitado(a) na Ordem dos Advogados do Reino Unido e pode atuar como advogado(a) de acusação ou defesa na Suprema Corte e impetrar Habeas Corpus!
                  </div>
                ) : (
                  <>
                    {BAR_EXAM_QUESTIONS.map((q, qIdx) => (
                      <div key={qIdx} className="space-y-1.5 text-xs">
                        <div className="font-bold">{qIdx + 1}. {q.q}</div>
                        {q.options.map((opt, oIdx) => (
                          <label key={oIdx} className="flex items-center gap-2 cursor-pointer">
                            <input
                              type="radio"
                              name={`bar_${qIdx}`}
                              checked={barAnswers[qIdx] === oIdx}
                              onChange={() => setBarAnswers((p) => ({ ...p, [qIdx]: oIdx }))}
                            />
                            <span>{opt}</span>
                          </label>
                        ))}
                      </div>
                    ))}
                    <button type="submit" disabled={busy} className="w-full py-2.5 rounded-xl bg-indigo-700 text-white text-xs font-bold">
                      Enviar Exame da Ordem
                    </button>
                  </>
                )}
              </form>
            </div>
          </div>
        </div>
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

            <form onSubmit={handleCreatePoll} className="bg-[var(--card)] border border-[var(--line)] rounded-2xl p-5 space-y-3">
              <h3 className="font-display text-lg font-bold">Nova Pesquisa de Opinião</h3>
              <input
                type="text"
                required
                value={pollQuestion}
                onChange={(e) => setPollQuestion(e.target.value)}
                placeholder="Pergunta da enquete nacional..."
                className="w-full px-3 py-2 rounded-xl border border-[var(--line)] bg-[var(--paper)] text-xs"
              />
              <input
                type="text"
                required
                value={pollOptsRaw}
                onChange={(e) => setPollOptsRaw(e.target.value)}
                placeholder="Opções separadas por vírgula"
                className="w-full px-3 py-2 rounded-xl border border-[var(--line)] bg-[var(--paper)] text-xs"
              />
              <button type="submit" disabled={busy} className="w-full py-2 rounded-xl bg-rose-600 text-white text-xs font-bold">
                Publicar Enquete
              </button>
            </form>
          </div>

          <div className="lg:col-span-7 bg-[var(--card)] border border-[var(--line)] rounded-2xl p-5 space-y-3">
            <h3 className="font-display text-lg font-bold">Pesquisas Abertas ({polls.length})</h3>
            {polls.length === 0 ? (
              <p className="text-xs text-[var(--ink-soft)]">Nenhuma pesquisa criada ainda.</p>
            ) : (
              <div className="space-y-3">
                {polls.map((poll) => {
                  const voted = poll.votedBy.includes(me.userId);
                  const total = Object.values(poll.votes || {}).reduce((a, b) => a + b, 0);
                  return (
                    <div key={poll.id} className="p-4 rounded-xl bg-[var(--paper)] border border-[var(--line)] space-y-2.5">
                      <div className="text-xs text-[var(--ink-soft)]">Por {poll.authorName} · {total} voto(s)</div>
                      <div className="font-bold text-sm">{poll.question}</div>
                      <div className="space-y-1.5">
                        {poll.options.map((opt, idx) => {
                          const count = poll.votes?.[String(idx)] || 0;
                          const pct = total > 0 ? Math.round((count / total) * 100) : 0;
                          return (
                            <button
                              key={idx}
                              type="button"
                              disabled={busy || voted}
                              onClick={() => handleVotePoll(poll.id, idx)}
                              className="w-full text-left p-2.5 rounded-xl border border-[var(--line)] bg-[var(--card)] hover:bg-[var(--paper-2)] text-xs space-y-1"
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
            )}
          </div>
        </div>
      )}

      {/* RANKINGS FORBES & POPULARIDADE */}
      {sub === 'rankings' && (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
          <div className="bg-[var(--card)] border border-[var(--line)] rounded-2xl p-5 space-y-3">
            <h3 className="font-display text-lg font-bold">Lista Forbes Reino Unido (Patrimônio)</h3>
            <div className="space-y-2">
              {[...citizens]
                .sort((a, b) => b.balanceGBP + b.savingsGBP - (a.balanceGBP + a.savingsGBP))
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
                        {c.politicalName} ({c.party})
                      </span>
                    </div>
                    <span className="font-mono-num font-bold text-amber-300 shrink-0">
                      {formatGBP(c.balanceGBP + c.savingsGBP)}
                    </span>
                  </div>
                ))}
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
                        {c.politicalName} ({c.party})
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

      {/* MEU PERFIL & CARTEIRA DE IDENTIDADE */}
      {sub === 'profile' && (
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
                  <span className="font-bold truncate">{getParty(me.party).name}</span>
                  <button
                    type="button"
                    onClick={() => setSub('parties')}
                    className="text-sky-300 font-bold hover:underline shrink-0"
                  >
                    Partidos →
                  </button>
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
                    className={`w-9 h-9 rounded-xl border text-base ${profAvatar === av ? 'border-amber-400 bg-amber-400/20' : 'border-[var(--line)]'}`}
                  >
                    {av}
                  </button>
                ))}
              </div>
            </div>
            <button type="submit" disabled={busy} className="px-5 py-2.5 rounded-xl bg-[#012169] hover:bg-[#0B2358] text-white text-xs font-bold">
              Salvar Alterações
            </button>
          </form>

          <div className="lg:col-span-5 space-y-4">
            <UkIdentityCard citizen={me} />

            <div className="bg-[var(--card)] border border-[var(--line)] rounded-2xl p-5 space-y-4">
              <h3 className="font-display text-lg font-bold">Credenciais, Cargo & Conta</h3>
              <div className="text-xs space-y-2">
                <div>
                  <strong>Cargo / Título Atual:</strong>{' '}
                  {myOffices[0] || getGenderedCitizenNoun(me.gender)}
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

              {(me.universityDiplomas || []).length > 0 && (
                <div className="space-y-2">
                  {(me.universityDiplomas || []).slice(0, 2).map((dip) => (
                    <BritishDiplomaCard key={dip.id} diploma={dip} citizen={me} />
                  ))}
                </div>
              )}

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

      {/* PAINEL DA COROA (ADMIN) */}
      {sub === 'royal_admin' && isRoyalAdmin && (
        <RoyalAdminView
          world={world}
          me={me}
          citizens={citizens}
          bills={bills}
          companies={companies}
          snapshot={snapshot}
          firebaseReady={firebaseReady}
          sessionToken={sessionToken}
          recoveryCode={recoveryCode}
          onSnapshot={onSnapshot}
          onFirebaseConnected={onFirebaseConnected}
          onFirebaseDisconnected={onFirebaseDisconnected}
          onNotify={onNotify}
        />
      )}
    </div>
  );
}
