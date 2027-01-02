import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowDownLeft,
  ArrowLeftRight,
  Award,
  BadgeCheck,
  Banknote,
  Briefcase,
  Building2,
  Camera,
  Check,
  CheckCircle2,
  Coins,
  Copy,
  FileBadge2,
  FileCheck2,
  FilePlus2,
  FileSpreadsheet,
  FileText,
  GraduationCap,
  Home,
  Landmark,
  Layers,
  LineChart,
  Lock,
  MapPin,
  Newspaper,
  Percent,
  PieChart,
  Plus,
  Receipt,
  Repeat,
  Search,
  Send,
  ShieldCheck,
  Shuffle,
  Sparkles,
  Store,
  Tag,
  TrendingDown,
  TrendingUp,
  UserPlus,
  Users,
  Wallet,
  XCircle,
} from 'lucide-react';
import {
  RESIDENTIAL_PROJECTS_CATALOG,
  UK_NATIONS,
  formatGBP,
  formatUkPropertyLocation,
  getCitiesForNation,
  getNation,
  getParty,
  getSectorLabel,
  getStreetsForCity,
  isRealEstateSector,
  parseFlexibleDecimal,
  type NationId,
} from '../../data/ukData';
import type {
  BankTransaction,
  Citizen,
  Company,
  CompanyPartner,
  CompanySector,
  GameSnapshot,
  IncorporationCertificate,
  PropertyRentalListing,
  WorldState,
} from '../../types/game';
import {
  authorizeCompany,
  authorizeIncorporationCertificate,
  companyAddPartner,
  companyBuildProperty,
  companyChangeBank,
  companyCreditAction,
  companyCreateRole,
  companyIssueInvoice,
  companyManageProperty,
  companySaleAction,
  companyStockManage,
  companyTransferCash,
  configureBankParameters,
  createCompany,
  depositCompanyCash,
  distributeCompanyDividends,
  executeCompanyAction,
  executeLoanCollateral,
  launchCompanyIPO,
  manageCompanyEmployee,
  requestIncorporationCertificate,
  tradeStock,
  updateCompanyMedia,
  updateCompanySharesOffer,
} from '../../services/worldService';
import {
  NSI_OFFICIAL_LOGO_URL,
  isBrokerageCompany,
  isCommercialBankCompany,
  isNsICompany,
} from '../../utils/banking';
import { resizeImageToDataUrl } from '../../utils/imageUpload';
import { formatDateTimePtBR } from '../../utils/moderation';
import { isActiveBarLawyer } from '../../utils/barAssociation';
import { CitizenAvatar } from '../UkSymbols';
import { InstitutionLogo } from '../InstitutionLogo';
import { NotaryCrnPanel } from '../NotaryCrnPanel';

type HubTab = 'minhas' | 'todas' | 'junta';
type SheetTab = 'visao_geral' | 'dinheiro' | 'equipe' | 'acoes' | 'socios';
type SheetActionModal =
  | null
  | 'depositar'
  | 'transferir'
  | 'mudar_banco'
  | 'emitir_nota'
  | 'notas_fiscais'
  | 'dividendos'
  | 'pedir_credito'
  | 'extrato'
  | 'construir_imoveis'
  | 'gerenciar_taxas_banco'
  | 'garantias_banco'
  | 'negociar_bolsa'
  | 'acoes_venda'
  | 'emitir_acoes'
  | 'recomprar_acoes'
  | 'abrir_ipo'
  | 'contratar'
  | 'criar_cargo'
  | 'adicionar_socio';

interface CompaniesViewProps {
  selectedCompanyId?: string;
  world: WorldState;
  me: Citizen;
  citizens: Citizen[];
  companies: Company[];
  transactions: BankTransaction[];
  incorporationCertificates: IncorporationCertificate[];
  propertyRentals?: PropertyRentalListing[];
  isRoyalAdmin: boolean;
  sessionToken: string | null;
  onSnapshot: (snap: GameSnapshot) => void;
  onNotify: (msg: string) => void;
  onNavigate?: (
    tab: 'home' | 'comms' | 'powers' | 'elections' | 'gazette' | 'more',
    sub?: string
  ) => void;
}

function SparkLine({ points }: { points: number[] }) {
  const safe = points.length >= 2 ? points : [points[0] || 10, points[0] || 10];
  const min = Math.min(...safe);
  const max = Math.max(...safe);
  const span = max - min || 1;
  const width = 260;
  const height = 64;
  const coords = safe.map((v, i) => {
    const x = (i / (safe.length - 1)) * width;
    const y = height - 6 - ((v - min) / span) * (height - 12);
    return `${x.toFixed(1)},${y.toFixed(1)}`;
  });
  const rising = safe[safe.length - 1] >= safe[0];
  return (
    <svg viewBox={`0 0 ${width} ${height}`} className="w-full h-16 overflow-visible">
      <polyline
        fill="none"
        stroke={rising ? '#34D399' : '#FB7185'}
        strokeWidth="2.4"
        strokeLinecap="round"
        strokeLinejoin="round"
        points={coords.join(' ')}
      />
    </svg>
  );
}

export function CompaniesView({
  selectedCompanyId,
  world,
  me,
  citizens,
  companies,
  transactions,
  incorporationCertificates,
  propertyRentals = [],
  isRoyalAdmin,
  sessionToken,
  onSnapshot,
  onNotify,
  onNavigate,
}: CompaniesViewProps) {
  const [busy, setBusy] = useState(false);
  const [searchAll, setSearchAll] = useState('');
  const [localSelectedCompId, setLocalSelectedCompId] = useState<string | null>(selectedCompanyId || null);

  useEffect(() => {
    setLocalSelectedCompId(selectedCompanyId || null);
  }, [selectedCompanyId]);

  const activeCompId = selectedCompanyId ?? localSelectedCompId;

  function isMyCompany(c: Company): boolean {
    return (
      c.ownerId === me.userId ||
      c.presidentId === me.userId ||
      (c.partners || []).some((p) => p.userId === me.userId)
    );
  }

  const authorizedCompanies = useMemo(() => companies.filter((c) => c.authorized), [companies]);
  const pendingCompanies = useMemo(
    () => companies.filter((c) => !c.authorized && !c.rejected),
    [companies]
  );
  const myCompanies = useMemo(
    () => companies.filter((c) => !c.rejected && isMyCompany(c)),
    [companies, me.userId]
  );
  const myEmployedCompanies = useMemo(
    () =>
      authorizedCompanies.filter(
        (c) => !isMyCompany(c) && (c.employees || []).some((e) => e.userId === me.userId)
      ),
    [authorizedCompanies, me.userId]
  );

  const hasOwnCompanies = myCompanies.length > 0;
  const [hubTab, setHubTab] = useState<HubTab>(hasOwnCompanies ? 'minhas' : 'todas');
  const [revenueTab, setRevenueTab] = useState<'crn' | 'fundar'>('crn');

  // Junta Comercial state
  const [certSector, setCertSector] = useState<CompanySector>('real_estate');
  const [compName, setCompName] = useState('');
  const [compNation, setCompNation] = useState<NationId>(me.nation);
  const [selectedCertId, setSelectedCertId] = useState('');
  const [founderPct, setFounderPct] = useState('100');
  const [partnerRows, setPartnerRows] = useState<CompanyPartner[]>([]);
  const [partnerSearch, setPartnerSearch] = useState('');
  const [partnerPickUid, setPartnerPickUid] = useState('');
  const [partnerPickPct, setPartnerPickPct] = useState('25');

  const myCerts = useMemo(
    () => incorporationCertificates.filter((c) => c.userId === me.userId),
    [incorporationCertificates, me.userId]
  );
  const myApprovedCerts = useMemo(
    () => myCerts.filter((c) => c.status === 'approved'),
    [myCerts]
  );
  const pendingCerts = useMemo(
    () => incorporationCertificates.filter((c) => c.status === 'pending'),
    [incorporationCertificates]
  );
  const isTradeMinister = world.cabinet?.trade?.userId === me.userId;
  const isPM = world.pmUserId === me.userId;
  const isNotaryStaff = (world.notaryStaff || []).some((s) => s.userId === me.userId);
  const canAuthorizeCerts = isNotaryStaff || isTradeMinister || isPM || Boolean(me.isRoyalty);

  const foundationFee =
    world.companyFoundationFeeGBP && world.companyFoundationFeeGBP !== 500
      ? world.companyFoundationFeeGBP
      : 5000;

  // Company Sheet state
  const [sheetTab, setSheetTab] = useState<SheetTab>('visao_geral');
  const [activeAction, setActiveAction] = useState<SheetActionModal>(null);
  const [copiedCrn, setCopiedCrn] = useState(false);
  const logoInputRef = useRef<HTMLInputElement | null>(null);

  // Sheet Action Drafts
  const [depositAmt, setDepositAmt] = useState('1000');
  const [transferTarget, setTransferTarget] = useState('');
  const [transferAmt, setTransferAmt] = useState('250');
  const [transferDesc, setTransferDesc] = useState('');
  const [selectedBankId, setSelectedBankId] = useState('');
  const [invoiceDesc, setInvoiceDesc] = useState('');
  const [invoiceBuyer, setInvoiceBuyer] = useState('');
  const [invoiceAmt, setInvoiceAmt] = useState('500');
  const [dividendsAmt, setDividendsAmt] = useState('500');
  const [creditMode, setCreditMode] = useState<'boe_instant' | 'request_bank' | 'repay'>('boe_instant');
  const [creditBankId, setCreditBankId] = useState('');
  const [creditAmt, setCreditAmt] = useState('2000');
  const [creditReason, setCreditReason] = useState('');
  const [serviceTitle, setServiceTitle] = useState('');
  const [serviceAmt, setServiceAmt] = useState('150');
  const [salePriceInput, setSalePriceInput] = useState('15000');

  // Equipe drafts
  const [hireUid, setHireUid] = useState('');
  const [hireRole, setHireRole] = useState('Diretor(a) Executivo(a)');
  const [hireSalary, setHireSalary] = useState('200');
  const [newRoleTitle, setNewRoleTitle] = useState('');
  const [newRoleSalary, setNewRoleSalary] = useState('250');

  // Ações / IPO drafts
  const [ipoTicker, setIpoTicker] = useState('');
  const [ipoTotal, setIpoTotal] = useState('500');
  const [ipoPrice, setIpoPrice] = useState('10');
  const [ipoSale, setIpoSale] = useState('200');
  const [sharesOfferInput, setSharesOfferInput] = useState('200');
  const [stockManageQty, setStockManageQty] = useState('50');
  const [tradeSide, setTradeSide] = useState<'buy' | 'sell'>('buy');
  const [tradeShares, setTradeShares] = useState('10');

  // Sócios draft
  const [addPartnerUid, setAddPartnerUid] = useState('');
  const [addPartnerPct, setAddPartnerPct] = useState('15');
  const [addPartnerSearch, setAddPartnerSearch] = useState('');

  // Construção de Imóveis (exclusivo para Imobiliária & Construção Civil)
  const [buildProjectId, setBuildProjectId] = useState(RESIDENTIAL_PROJECTS_CATALOG[0].id);
  const [buildNation, setBuildNation] = useState<NationId>(me.nation || 'england');
  const [buildCity, setBuildCity] = useState(() => getCitiesForNation(me.nation || 'england')[0] || '');
  const [buildStreet, setBuildStreet] = useState(() => {
    const firstCity = getCitiesForNation(me.nation || 'england')[0] || '';
    return getStreetsForCity(firstCity)[0] || '';
  });
  const [buildNumber, setBuildNumber] = useState('14');
  const [buildCustomName, setBuildCustomName] = useState('');
  const [propSaleDrafts, setPropSaleDrafts] = useState<Record<string, number>>({});
  const [propRentDrafts, setPropRentDrafts] = useState<Record<string, string>>({});
  const [propIntervalDrafts, setPropIntervalDrafts] = useState<Record<string, string>>({});
  const [bankRatesDraft, setBankRatesDraft] = useState<{
    loanRate: string;
    savingsRate: string;
    transferFee: string;
  }>({ loanRate: '8.5', savingsRate: '4.0', transferFee: '5' });

  const selectedCompany = useMemo(
    () => (activeCompId ? companies.find((c) => c.id === activeCompId) || null : null),
    [activeCompId, companies]
  );

  // Reset sheet sub-panels when switching company
  useEffect(() => {
    setSheetTab('visao_geral');
    setActiveAction(null);
    if (selectedCompany) {
      setIpoTicker(selectedCompany.ticker || selectedCompany.name.replace(/[^A-Za-z]/g, '').slice(0, 4).toUpperCase() || 'UKC');
      setSharesOfferInput(String(selectedCompany.availableShares || 0));
      setSelectedBankId(selectedCompany.bankId || '');
      setBankRatesDraft({
        loanRate: String(selectedCompany.loanInterestRatePct ?? 8.5),
        savingsRate: String(selectedCompany.savingsInterestRatePct ?? 4.0),
        transferFee: String(selectedCompany.transferFeeGBP ?? 5),
      });
      const compNat = selectedCompany.nation || 'england';
      const firstCity = getCitiesForNation(compNat)[0] || '';
      setBuildNation(compNat);
      setBuildCity(firstCity);
      setBuildStreet(getStreetsForCity(firstCity)[0] || '');
      setBuildNumber(String(Math.floor(Math.random() * 180) + 1));
      setBuildCustomName('');
    }
  }, [selectedCompany?.id]);

  const commercialBanks = useMemo(
    () => authorizedCompanies.filter((c) => isCommercialBankCompany(c)),
    [authorizedCompanies]
  );

  const openTenders = useMemo(
    () => (world.tenders || []).filter((t) => t.status === 'open'),
    [world.tenders]
  );

  function openCompanySheet(compId: string) {
    if (onNavigate) {
      onNavigate('more', `companies:${compId}`);
    } else {
      setLocalSelectedCompId(compId);
    }
  }

  function closeCompanySheet() {
    if (onNavigate) {
      onNavigate('more', 'companies');
    } else {
      setLocalSelectedCompId(null);
    }
  }

  function toggleAction(modal: SheetActionModal, targetTab?: SheetTab) {
    if (targetTab) setSheetTab(targetTab);
    setActiveAction((prev) => (prev === modal ? null : modal));
  }

  // Junta Comercial Handlers
  async function handleRequestCert(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    try {
      const next = await requestIncorporationCertificate(certSector, sessionToken);
      onSnapshot(next);
      onNotify('Solicitação de CRN enviada à Junta Comercial (£150)!');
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
      onNotify(decision === 'approve' ? 'Certificado CRN aprovado!' : 'Certificado recusado e taxa estornada.');
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Erro ao analisar certificado.');
    } finally {
      setBusy(false);
    }
  }

  async function handleAuthorizeComp(compId: string, decision: 'approve' | 'reject') {
    setBusy(true);
    try {
      const next = await authorizeCompany(compId, decision, sessionToken);
      onSnapshot(next);
      onNotify(decision === 'approve' ? 'Alvará empresarial concedido!' : 'Registro recusado.');
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Erro ao autorizar.');
    } finally {
      setBusy(false);
    }
  }

  async function handleCreateCompany(e: React.FormEvent) {
    e.preventDefault();
    if (!compName.trim() || !selectedCertId) {
      onNotify('Informe o nome da empresa e selecione um certificado CRN aprovado.');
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
      onNotify(`A soma do Quadro Societário deve ser 100% (atual: ${sumPct}%).`);
      return;
    }
    setBusy(true);
    try {
      const next = await createCompany(compName, selectedCertId, sessionToken, {
        legalType: 'ltda',
        partners: allPartners,
        nation: compNation,
      });
      onSnapshot(next);
      const createdName = compName.trim().toLowerCase();
      const created =
        (next.companies || []).find(
          (c) => c.ownerId === me.userId && c.name.trim().toLowerCase() === createdName
        ) || (next.companies || [])[0];
      setCompName('');
      setSelectedCertId('');
      setFounderPct('100');
      setPartnerRows([]);
      setPartnerSearch('');
      setPartnerPickUid('');
      onNotify('Empresa fundada como Capital Fechado na Junta Comercial do Reino Unido!');
      if (created) {
        openCompanySheet(created.id);
      } else {
        setHubTab('minhas');
      }
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Erro ao fundar empresa.');
    } finally {
      setBusy(false);
    }
  }

  // Logo upload
  async function handleUploadLogo(e: React.ChangeEvent<HTMLInputElement>, comp: Company) {
    const file = e.target.files?.[0];
    if (!file) return;
    setBusy(true);
    try {
      const dataUrl = await resizeImageToDataUrl(file, 320, true, 0.82);
      const next = await updateCompanyMedia(comp.id, { logoUrl: dataUrl }, sessionToken);
      onSnapshot(next);
      onNotify('Foto/Logo da empresa atualizada!');
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Erro ao atualizar imagem.');
    } finally {
      setBusy(false);
      e.target.value = '';
    }
  }

  // Reusable Company Card renderer
  function renderCompanyCard(c: Company) {
    const nationInfo = getNation(c.nation);
    const isMine = isMyCompany(c);
    const isOpenCap = Boolean(c.ipoActive);
    const initials = c.name
      .split(' ')
      .filter(Boolean)
      .slice(0, 2)
      .map((w) => w[0]?.toUpperCase())
      .join('');

    return (
      <button
        key={c.id}
        type="button"
        onClick={() => openCompanySheet(c.id)}
        className="w-full text-left rounded-2xl bg-[#182C61]/85 hover:bg-[#101c3d] border border-[#d4af37]/35 hover:border-[#d4af37]/75 p-4 transition-all shadow-sm group"
      >
        <div className="flex items-start gap-3.5">
          <InstitutionLogo
            company={c}
            sizeClass="w-14 h-14"
            roundedClass="rounded-xl"
            borderClass="border border-[#d4af37]/50"
            textClass="text-lg"
          />

          <div className="min-w-0 flex-1 space-y-1.5">
            <div className="flex flex-wrap items-center gap-1.5">
              {isMine && (
                <span className="px-2 py-0.5 rounded bg-[#d4af37] text-[#0a1128] text-[10px] font-bold">
                  ★ Sua
                </span>
              )}
              <span className="px-2 py-0.5 rounded bg-blue-500/20 border border-blue-400/30 text-sky-200 text-[10px] font-semibold">
                {isNsICompany(c) ? 'Instituição Pública de Poupança' : getSectorLabel(c.sector)}
              </span>
              <span className="px-2 py-0.5 rounded bg-white/10 border border-white/15 text-slate-200 text-[10px] font-medium">
                {nationInfo.name}
              </span>
              <span
                className={`px-2 py-0.5 rounded text-[10px] font-bold border ${
                  isNsICompany(c)
                    ? 'bg-[#d4af37]/15 border-[#d4af37]/45 text-[#f5d77a]'
                    : isOpenCap
                      ? 'bg-emerald-500/15 border-emerald-400/40 text-emerald-300'
                      : 'bg-amber-500/10 border-amber-400/30 text-amber-200'
                }`}
              >
                {isNsICompany(c)
                  ? 'Garantia 100% do Tesouro'
                  : isOpenCap
                    ? 'Capital Aberto (PLC)'
                    : 'Capital Fechado'}
              </span>
            </div>

            <div className="font-display text-base sm:text-lg font-bold text-white group-hover:text-[#f5d77a] transition-colors truncate">
              {c.name}
            </div>

            <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-slate-300">
              <span className="font-mono-num text-[11px] text-[#d4af37]/90">
                {c.companyNumber}
                {c.ipoActive && c.ticker ? ` · ${c.ticker}` : ''}
              </span>
              <div className="flex items-center gap-3 font-mono-num text-xs">
                <span className="text-emerald-300 font-bold">{formatGBP(c.cashGBP || 0)}</span>
                <span className="text-slate-400">· {(c.employees || []).length} func.</span>
              </div>
            </div>
          </div>
        </div>
      </button>
    );
  }

  // =====================================================================
  // VIEW 1: FICHA DETALHADA DA EMPRESA
  // =====================================================================
  if (selectedCompany) {
    const comp = selectedCompany;
    const isOwnerOrPartner =
      comp.ownerId === me.userId ||
      comp.presidentId === me.userId ||
      (comp.partners || []).some((p) => p.userId === me.userId);
    const isStaff =
      isOwnerOrPartner || (comp.employees || []).some((e) => e.userId === me.userId);
    const canManage = isOwnerOrPartner || isRoyalAdmin;
    const isOpenCapital = Boolean(comp.ipoActive);
    const nationInfo = getNation(comp.nation);
    const ownerCit = citizens.find((ct) => ct.userId === comp.ownerId);

    // Price & variation calculation
    const history = (comp.priceHistory || []).map((p) => p.price);
    const currentPrice = Math.max(0.5, Number(comp.sharePriceGBP) || 10);
    const prevPrice = history.length >= 2 ? history[history.length - 2] : currentPrice;
    const priceDiffPct =
      prevPrice > 0 ? Math.round(((currentPrice - prevPrice) / prevPrice) * 1000) / 10 : 0;

    // Fiscal & Tax calculations
    const empCount = (comp.employees || []).length;
    const employmentDiscountPct = Math.min(20, empCount * 2);
    const baseRegionalTaxPct = world.nations?.[comp.nation]?.taxRate ?? 15;
    const effectiveTaxPct = Math.max(
      2,
      Math.round(baseRegionalTaxPct * (1 - employmentDiscountPct / 100) * 10) / 10
    );
    const isFiscalRegular = comp.fiscalStatus !== 'pendente' && (comp.taxDebtGBP || 0) <= 0;

    // 30-day revenue calculations
    const thirtyDaysAgo = Date.now() - 30 * 86_400_000;
    const invoicesList = comp.invoices || [];
    const invoiced30d = invoicesList
      .filter((inv) => inv.createdAt >= thirtyDaysAgo)
      .reduce((s, inv) => s + Number(inv.amountGBP || 0), 0);
    const uninvoiced30d = (comp.serviceLogs || [])
      .filter((log) => log.createdAt >= thirtyDaysAgo && log.amountGBP > 0)
      .reduce((s, log) => s + Number(log.amountGBP || 0), 0);

    // Capital backing ("Lastro do capital")
    const cashGBP = Math.max(0, Number(comp.cashGBP) || 0);
    const tetoLastroGBP = Math.max(1000, cashGBP * 2);
    const emAcoesGBP = Math.round((comp.totalShares || 0) * currentPrice);
    const lastroPct = Math.min(100, Math.round((emAcoesGBP / Math.max(1, tetoLastroGBP)) * 100));

    // Partners 100% list
    const partnersList: CompanyPartner[] =
      Array.isArray(comp.partners) && comp.partners.length > 0
        ? comp.partners
        : [{ userId: comp.ownerId, name: comp.ownerName, percentage: 100 }];

    // Shareholders rows
    const shareholderRows = Object.entries(comp.shareholders || {})
      .filter(([uid, qty]) => uid !== 'system' && Number(qty) > 0)
      .map(([uid, qty]) => {
        const cit = citizens.find((x) => x.userId === uid);
        const shares = Number(qty);
        const pct = comp.totalShares > 0 ? Math.round((shares / comp.totalShares) * 1000) / 10 : 0;
        const avgCost = comp.costBasis?.[uid] ?? currentPrice;
        return {
          uid,
          name: cit?.politicalName || 'Acionista',
          citizen: cit,
          shares,
          pct,
          avgCost,
        };
      })
      .sort((a, b) => b.shares - a.shares);

    // Company Statement (Extrato)
    const compTransactions = transactions
      .filter((tx) => tx.fromId === comp.id || tx.toId === comp.id)
      .sort((a, b) => (b.createdAt || 0) - (a.createdAt || 0));

    const initials = comp.name
      .split(' ')
      .filter(Boolean)
      .slice(0, 2)
      .map((w) => w[0]?.toUpperCase())
      .join('');

    const totalPayrollCost = (comp.employees || []).reduce(
      (s, e) => s + Math.max(0, Number(e.salaryGBP) || 0),
      0
    );

    const availablePartnerCandidates = citizens.filter((ct) => {
      if (partnersList.some((p) => p.userId === ct.userId)) return false;
      if (comp.sector === 'law_firm' && !isActiveBarLawyer(ct, world)) return false;
      if (!addPartnerSearch.trim()) return true;
      return ct.politicalName.toLowerCase().includes(addPartnerSearch.trim().toLowerCase());
    });

    const hireCandidates = citizens.filter((ct) => {
      if ((comp.employees || []).some((e) => e.userId === ct.userId)) return false;
      if (comp.sector === 'law_firm' && !isActiveBarLawyer(ct, world)) return false;
      return true;
    });

    const gridBtnCls =
      'flex flex-col items-center justify-center gap-1.5 p-3 rounded-2xl bg-[#182C61]/85 hover:bg-[#17254a] border border-[#d4af37]/30 hover:border-[#d4af37]/70 text-center transition-all group';
    const gridIconCls =
      'w-10 h-10 rounded-xl bg-gradient-to-br from-[#162d66] to-[#122354] border border-[#d4af37]/45 text-[#d4af37] flex items-center justify-center shadow-sm group-hover:scale-105 transition-transform';

    return (
      <div className="space-y-4">
        {/* Top bar to jump back to Empresas listing */}
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="text-xs text-slate-300 flex items-center gap-2">
            <button
              type="button"
              onClick={closeCompanySheet}
              className="text-[#d4af37] hover:underline font-bold"
            >
              Empresas do Reino Unido
            </button>
            <span className="text-slate-500">/</span>
            <span className="text-white font-semibold truncate">{comp.name}</span>
          </div>
          {comp.forSalePriceGBP && !isOwnerOrPartner && (
            <button
              type="button"
              disabled={busy}
              onClick={async () => {
                setBusy(true);
                try {
                  const next = await companySaleAction(comp.id, { action: 'buy' }, sessionToken);
                  onSnapshot(next);
                  onNotify(`Você adquiriu ${comp.name} por ${formatGBP(comp.forSalePriceGBP || 0)}!`);
                } catch (err) {
                  onNotify(err instanceof Error ? err.message : 'Erro ao comprar empresa.');
                } finally {
                  setBusy(false);
                }
              }}
              className="px-3.5 py-1.5 rounded-xl bg-[#d4af37] hover:bg-[#f5d77a] text-[#0a1128] text-xs font-bold"
            >
              Comprar Empresa ({formatGBP(comp.forSalePriceGBP)})
            </button>
          )}
        </div>

        {/* 1. CABEÇALHO DA FICHA DA EMPRESA */}
        <section className="rounded-3xl bg-gradient-to-br from-[#182C61] via-[#182C61] to-[#122354] border border-[#d4af37]/45 p-5 shadow-xl space-y-4">
          <div className="flex flex-col sm:flex-row sm:items-center gap-4">
            {/* Logo quadrada + ícone dourado de câmera para alterar foto */}
            <div className="relative w-20 h-20 shrink-0">
              <InstitutionLogo
                company={comp}
                sizeClass="w-20 h-20"
                roundedClass="rounded-2xl"
                borderClass="border-2 border-[#d4af37]/60"
                textClass="text-2xl"
                showShadow
              />
              {canManage && (
                <>
                  <input
                    ref={logoInputRef}
                    type="file"
                    accept="image/*"
                    className="hidden"
                    onChange={(e) => void handleUploadLogo(e, comp)}
                  />
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() => logoInputRef.current?.click()}
                    title="Alterar foto da empresa"
                    aria-label="Alterar foto da empresa"
                    className="absolute -bottom-1.5 -right-1.5 w-7 h-7 rounded-full bg-[#d4af37] hover:bg-[#f5d77a] text-[#0a1128] border-2 border-[#122354] flex items-center justify-center shadow-md transition-transform hover:scale-105"
                  >
                    <Camera className="w-3.5 h-3.5" />
                  </button>
                </>
              )}
            </div>

            {/* Nome serifado, setor, nação, regime, Sua, CRN */}
            <div className="min-w-0 flex-1 space-y-2">
              <div className="flex flex-wrap items-center gap-1.5">
                {isOwnerOrPartner && (
                  <span className="px-2.5 py-0.5 rounded-md bg-[#d4af37] text-[#0a1128] text-[10px] font-bold tracking-wide">
                    ★ Sua
                  </span>
                )}
                <span className="px-2.5 py-0.5 rounded-md bg-blue-500/20 border border-blue-400/35 text-sky-200 text-[10px] font-bold">
                  {isNsICompany(comp) ? 'Instituição Pública de Poupança' : getSectorLabel(comp.sector)}
                </span>
                <span className="px-2.5 py-0.5 rounded-md bg-white/10 border border-white/15 text-slate-200 text-[10px] font-semibold">
                  {nationInfo.name}
                </span>
                <span
                  className={`px-2.5 py-0.5 rounded-md border text-[10px] font-bold ${
                    isNsICompany(comp)
                      ? 'bg-[#d4af37]/15 border-[#d4af37]/45 text-[#f5d77a]'
                      : isOpenCapital
                        ? 'bg-emerald-500/15 border-emerald-400/45 text-emerald-300'
                        : 'bg-amber-500/15 border-[#d4af37]/40 text-amber-200'
                  }`}
                >
                  {isNsICompany(comp)
                    ? 'Garantia 100% do Tesouro'
                    : isOpenCapital
                      ? 'Capital Aberto (PLC)'
                      : 'Capital Fechado'}
                </span>
                <span className="px-2.5 py-0.5 rounded-md bg-[#122354]/60 border border-[#d4af37]/30 text-[#f5d77a] text-[10px] font-mono-num font-bold">
                  {comp.companyNumber}
                </span>
              </div>

              <h1 className="font-display text-2xl sm:text-3xl font-bold text-white leading-tight break-words">
                {comp.name}
              </h1>

              <div className="flex flex-wrap items-center gap-3 text-xs text-slate-300">
                <span>
                  {(() => {
                    const cleanPres =
                      comp.presidentName && !/\bsalih\b/i.test(comp.presidentName)
                        ? comp.presidentName
                        : '';
                    const cleanOwner =
                      comp.ownerName && !/\bsalih\b/i.test(comp.ownerName)
                        ? comp.ownerName
                        : 'Proprietário';
                    if (isNsICompany(comp)) {
                      return `Diretor(a)-Executivo(a): ${cleanPres || 'Cargo Vago'} · Vinculada ao Tesouro Nacional`;
                    }
                    if (comp.isStateOwned) {
                      return `Presidência: ${cleanPres || 'A indicar'}`;
                    }
                    return `Proprietário: ${cleanOwner}`;
                  })()}
                </span>
              </div>
            </div>
          </div>

          {/* 2. BARRA RESUMO DE 4 COLUNAS */}
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5 pt-1">
            <div className="rounded-2xl bg-[#122354] border border-[#d4af37]/35 px-3.5 py-2.5">
              <div className="text-[10px] font-bold uppercase tracking-wider text-slate-400">CAIXA</div>
              <div className="font-mono-num text-base sm:text-lg font-bold text-[#f5d77a] mt-0.5 truncate">
                {formatGBP(cashGBP)}
              </div>
            </div>

            <div className="rounded-2xl bg-[#122354] border border-[#d4af37]/35 px-3.5 py-2.5">
              <div className="text-[10px] font-bold uppercase tracking-wider text-slate-400">EQUIPE</div>
              <div className="font-mono-num text-base sm:text-lg font-bold text-white mt-0.5">
                {empCount} <span className="text-xs font-sans font-normal text-slate-400">pessoa(s)</span>
              </div>
            </div>

            <div className="rounded-2xl bg-[#122354] border border-[#d4af37]/35 px-3.5 py-2.5">
              <div className="text-[10px] font-bold uppercase tracking-wider text-slate-400">
                {isOpenCapital ? `BOLSA · ${comp.ticker || 'LSE'}` : 'BOLSA / CAPITAL'}
              </div>
              {isOpenCapital ? (
                <div className="flex items-center gap-1.5 mt-0.5 font-mono-num">
                  <span className="text-base sm:text-lg font-bold text-white">{formatGBP(currentPrice)}</span>
                  <span
                    className={`text-[11px] font-bold ${
                      priceDiffPct >= 0 ? 'text-emerald-300' : 'text-rose-300'
                    }`}
                  >
                    {priceDiffPct >= 0 ? `+${priceDiffPct}%` : `${priceDiffPct}%`}
                  </span>
                </div>
              ) : (
                <div className="text-sm sm:text-base font-bold text-amber-200 mt-0.5">
                  Cap. Fechado
                </div>
              )}
            </div>

            <div className="rounded-2xl bg-[#122354] border border-[#d4af37]/35 px-3.5 py-2.5">
              <div className="text-[10px] font-bold uppercase tracking-wider text-slate-400">FISCAL</div>
              <div
                className={`text-base sm:text-lg font-bold mt-0.5 flex items-center gap-1.5 ${
                  isFiscalRegular ? 'text-emerald-300' : 'text-rose-300'
                }`}
              >
                {isFiscalRegular ? (
                  <>
                    <CheckCircle2 className="w-4 h-4 shrink-0" />
                    <span>Regular</span>
                  </>
                ) : (
                  <>
                    <XCircle className="w-4 h-4 shrink-0" />
                    <span>Pendente</span>
                  </>
                )}
              </div>
            </div>
          </div>
        </section>

        {/* 3. ABAS INTERNAS HORIZONTAIS DA EMPRESA */}
        <div className="flex items-center gap-2 flex-nowrap overflow-x-auto no-scrollbar pb-1">
          {[
            { id: 'visao_geral' as const, label: 'Visão geral', icon: Building2 },
            { id: 'dinheiro' as const, label: 'Dinheiro', icon: Wallet },
            { id: 'equipe' as const, label: 'Equipe', icon: Users },
            { id: 'acoes' as const, label: 'Ações', icon: LineChart },
            { id: 'socios' as const, label: 'Sócios', icon: PieChart },
          ].map((t) => {
            const Icon = t.icon;
            const active = sheetTab === t.id;
            return (
              <button
                key={t.id}
                type="button"
                onClick={() => {
                  setSheetTab(t.id);
                  setActiveAction(null);
                }}
                className={`inline-flex items-center gap-2 px-4 py-2 rounded-xl text-xs font-bold whitespace-nowrap shrink-0 border transition-all ${
                  active
                    ? 'bg-[#d4af37] border-[#d4af37] text-[#0a1128] shadow-sm'
                    : 'bg-[#182C61]/85 border-[#d4af37]/30 text-slate-200 hover:border-[#d4af37]/70 hover:text-white'
                }`}
              >
                <Icon className="w-3.5 h-3.5" />
                <span>{t.label}</span>
              </button>
            );
          })}
        </div>

        {/* ============================================================== */}
        {/* SUB-PANELS INTERATIVOS (AÇÕES DA EMPRESA)                     */}
        {/* ============================================================== */}
        {activeAction === 'depositar' && (
          <form
            onSubmit={async (e) => {
              e.preventDefault();
              setBusy(true);
              try {
                const next = await depositCompanyCash(comp.id, Number(depositAmt), sessionToken);
                onSnapshot(next);
                setActiveAction(null);
                onNotify(`Aporte de ${formatGBP(Number(depositAmt))} realizado no caixa!`);
              } catch (err) {
                onNotify(err instanceof Error ? err.message : 'Erro no aporte.');
              } finally {
                setBusy(false);
              }
            }}
            className="rounded-2xl bg-[#182C61]/85 border border-[#d4af37]/55 p-4 space-y-3 text-xs"
          >
            <div className="flex items-center justify-between">
              <div className="font-bold text-sm text-[#f5d77a]">Depositar no Caixa da Empresa</div>
              <button type="button" onClick={() => setActiveAction(null)} className="text-slate-400 hover:text-white">
                Fechar
              </button>
            </div>
            <p className="text-slate-300">
              Seu saldo pessoal: <strong className="font-mono-num text-emerald-300">{formatGBP(me.balanceGBP)}</strong>
            </p>
            <div className="flex gap-2">
              <input
                type="number"
                min={10}
                value={depositAmt}
                onChange={(e) => setDepositAmt(e.target.value)}
                placeholder="Valor £"
                className="flex-1 px-3 py-2 rounded-xl bg-[#182C61]/85 border border-[#d4af37]/35 text-white font-mono-num"
              />
              <button
                type="submit"
                disabled={busy}
                className="px-4 py-2 rounded-xl bg-[#d4af37] hover:bg-[#f5d77a] text-[#0a1128] font-bold disabled:opacity-50"
              >
                Confirmar Depósito
              </button>
            </div>
          </form>
        )}

        {activeAction === 'transferir' && (
          <form
            onSubmit={async (e) => {
              e.preventDefault();
              setBusy(true);
              try {
                const next = await companyTransferCash(
                  comp.id,
                  { toUserIdOrKey: transferTarget, amountGBP: Number(transferAmt), description: transferDesc },
                  sessionToken
                );
                onSnapshot(next);
                setTransferTarget('');
                setTransferDesc('');
                setActiveAction(null);
                onNotify(`Transferência de ${formatGBP(Number(transferAmt))} enviada!`);
              } catch (err) {
                onNotify(err instanceof Error ? err.message : 'Erro na transferência.');
              } finally {
                setBusy(false);
              }
            }}
            className="rounded-2xl bg-[#182C61]/85 border border-[#d4af37]/55 p-4 space-y-3 text-xs"
          >
            <div className="flex items-center justify-between">
              <div className="font-bold text-sm text-[#f5d77a]">Transferência do Caixa Empresarial</div>
              <button type="button" onClick={() => setActiveAction(null)} className="text-slate-400 hover:text-white">
                Fechar
              </button>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
              <input
                type="text"
                required
                value={transferTarget}
                onChange={(e) => setTransferTarget(e.target.value)}
                placeholder="Chave Instantânea (£), @usuário ou CRN da empresa"
                className="px-3 py-2 rounded-xl bg-[#182C61]/85 border border-[#d4af37]/35 text-white"
              />
              <input
                type="number"
                min={1}
                required
                value={transferAmt}
                onChange={(e) => setTransferAmt(e.target.value)}
                placeholder="Valor £"
                className="px-3 py-2 rounded-xl bg-[#182C61]/85 border border-[#d4af37]/35 text-white font-mono-num"
              />
            </div>
            <div className="flex gap-2">
              <input
                type="text"
                value={transferDesc}
                onChange={(e) => setTransferDesc(e.target.value)}
                placeholder="Descrição ou motivo da transferência..."
                className="flex-1 px-3 py-2 rounded-xl bg-[#182C61]/85 border border-[#d4af37]/35 text-white"
              />
              <button
                type="submit"
                disabled={busy}
                className="px-4 py-2 rounded-xl bg-[#d4af37] hover:bg-[#f5d77a] text-[#0a1128] font-bold disabled:opacity-50"
              >
                Enviar Libras (£)
              </button>
            </div>
          </form>
        )}

        {activeAction === 'mudar_banco' && (
          <div className="rounded-2xl bg-[#182C61]/85 border border-[#d4af37]/55 p-4 space-y-3 text-xs">
            <div className="flex items-center justify-between">
              <div className="font-bold text-sm text-[#f5d77a]">Selecionar Banco da Conta Empresarial</div>
              <button type="button" onClick={() => setActiveAction(null)} className="text-slate-400 hover:text-white">
                Fechar
              </button>
            </div>
            {commercialBanks.length === 0 ? (
              <p className="text-slate-300">Nenhum Banco Comercial autorizado cadastrado no Reino Unido ainda.</p>
            ) : (
              <div className="flex flex-wrap gap-2">
                <select
                  value={selectedBankId || commercialBanks[0]?.id || ''}
                  onChange={(e) => setSelectedBankId(e.target.value)}
                  className="flex-1 min-w-[200px] px-3 py-2 rounded-xl bg-[#182C61]/85 border border-[#d4af37]/35 text-white font-semibold"
                >
                  {commercialBanks.map((b) => (
                    <option key={b.id} value={b.id}>
                      {b.name} ({b.companyNumber})
                    </option>
                  ))}
                </select>
                <button
                  type="button"
                  disabled={busy}
                  onClick={async () => {
                    const targetBank = selectedBankId || commercialBanks[0]?.id;
                    if (!targetBank) return;
                    setBusy(true);
                    try {
                      const next = await companyChangeBank(comp.id, targetBank, sessionToken);
                      onSnapshot(next);
                      setActiveAction(null);
                      onNotify('Banco comercial da empresa atualizado!');
                    } catch (err) {
                      onNotify(err instanceof Error ? err.message : 'Erro ao vincular banco.');
                    } finally {
                      setBusy(false);
                    }
                  }}
                  className="px-4 py-2 rounded-xl bg-[#d4af37] hover:bg-[#f5d77a] text-[#0a1128] font-bold"
                >
                  Vincular Banco
                </button>
              </div>
            )}
          </div>
        )}

        {activeAction === 'emitir_nota' && (
          <form
            onSubmit={async (e) => {
              e.preventDefault();
              setBusy(true);
              try {
                const next = await companyIssueInvoice(
                  comp.id,
                  { description: invoiceDesc, buyerName: invoiceBuyer, amountGBP: Number(invoiceAmt) },
                  sessionToken
                );
                onSnapshot(next);
                setInvoiceDesc('');
                setInvoiceBuyer('');
                setActiveAction(null);
                onNotify('Nota Fiscal emitida e imposto regional recolhido!');
              } catch (err) {
                onNotify(err instanceof Error ? err.message : 'Erro ao emitir nota fiscal.');
              } finally {
                setBusy(false);
              }
            }}
            className="rounded-2xl bg-[#182C61]/85 border border-[#d4af37]/55 p-4 space-y-3 text-xs"
          >
            <div className="flex items-center justify-between">
              <div className="font-bold text-sm text-[#f5d77a]">Emitir Nota Fiscal Oficial</div>
              <button type="button" onClick={() => setActiveAction(null)} className="text-slate-400 hover:text-white">
                Fechar
              </button>
            </div>
            <p className="text-slate-300">
              Alíquota aplicada em <strong>{nationInfo.name}</strong>:{' '}
              <span className="font-mono-num text-[#d4af37] font-bold">{effectiveTaxPct}%</span>{' '}
              {employmentDiscountPct > 0 && `(desconto de ${employmentDiscountPct}% pelo incentivo ao emprego)`}
            </p>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
              <input
                type="text"
                required
                value={invoiceDesc}
                onChange={(e) => setInvoiceDesc(e.target.value)}
                placeholder="Serviço ou venda faturada..."
                className="sm:col-span-2 px-3 py-2 rounded-xl bg-[#182C61]/85 border border-[#d4af37]/35 text-white"
              />
              <input
                type="number"
                min={10}
                required
                value={invoiceAmt}
                onChange={(e) => setInvoiceAmt(e.target.value)}
                placeholder="Valor Bruto £"
                className="px-3 py-2 rounded-xl bg-[#182C61]/85 border border-[#d4af37]/35 text-white font-mono-num"
              />
            </div>
            <div className="flex gap-2">
              <input
                type="text"
                value={invoiceBuyer}
                onChange={(e) => setInvoiceBuyer(e.target.value)}
                placeholder="Nome do cliente / tomador (opcional)"
                className="flex-1 px-3 py-2 rounded-xl bg-[#182C61]/85 border border-[#d4af37]/35 text-white"
              />
              <button
                type="submit"
                disabled={busy}
                className="px-4 py-2 rounded-xl bg-[#d4af37] hover:bg-[#f5d77a] text-[#0a1128] font-bold"
              >
                Emitir Nota (£{invoiceAmt || 0})
              </button>
            </div>
          </form>
        )}

        {activeAction === 'notas_fiscais' && (
          <div className="rounded-2xl bg-[#182C61]/85 border border-[#d4af37]/55 p-4 space-y-3 text-xs">
            <div className="flex items-center justify-between">
              <div className="font-bold text-sm text-[#f5d77a]">Notas Fiscais Emitidas ({invoicesList.length})</div>
              <button type="button" onClick={() => setActiveAction(null)} className="text-slate-400 hover:text-white">
                Fechar
              </button>
            </div>
            {invoicesList.length === 0 ? (
              <p className="text-slate-400">Nenhuma nota fiscal emitida ainda.</p>
            ) : (
              <div className="space-y-2 max-h-60 overflow-y-auto">
                {invoicesList.map((inv) => (
                  <div
                    key={inv.id}
                    className="p-3 rounded-xl bg-[#182C61]/85 border border-[#D4AF37]/40 flex flex-wrap items-center justify-between gap-2"
                  >
                    <div>
                      <div className="font-bold text-white">
                        <span className="font-mono-num text-[#d4af37] mr-2">{inv.number}</span>
                        {inv.description}
                      </div>
                      <div className="text-[11px] text-slate-400">
                        Cliente: {inv.buyerName || 'Geral'} · Imposto ({inv.taxRatePct}%): {formatGBP(inv.taxGBP)} ·{' '}
                        {formatDateTimePtBR(inv.createdAt)}
                      </div>
                    </div>
                    <div className="text-right font-mono-num">
                      <div className="font-bold text-emerald-300">+{formatGBP(inv.netGBP)} líq.</div>
                      <div className="text-[10px] text-slate-400">Bruto: {formatGBP(inv.amountGBP)}</div>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        )}

        {activeAction === 'dividendos' && (
          <form
            onSubmit={async (e) => {
              e.preventDefault();
              setBusy(true);
              try {
                const next = await distributeCompanyDividends(comp.id, Number(dividendsAmt), sessionToken);
                onSnapshot(next);
                setActiveAction(null);
                onNotify('Lucros/Dividendos distribuídos proporcionalmente aos sócios e acionistas!');
              } catch (err) {
                onNotify(err instanceof Error ? err.message : 'Erro ao distribuir lucros.');
              } finally {
                setBusy(false);
              }
            }}
            className="rounded-2xl bg-[#182C61]/85 border border-[#d4af37]/55 p-4 space-y-3 text-xs"
          >
            <div className="flex items-center justify-between">
              <div className="font-bold text-sm text-[#f5d77a]">Distribuir Lucros & Dividendos</div>
              <button type="button" onClick={() => setActiveAction(null)} className="text-slate-400 hover:text-white">
                Fechar
              </button>
            </div>
            <p className="text-slate-300">
              Caixa disponível: <strong className="font-mono-num text-emerald-300">{formatGBP(cashGBP)}</strong>. O valor é creditado diretamente nas contas dos sócios/acionistas.
            </p>
            <div className="flex gap-2">
              <input
                type="number"
                min={10}
                required
                value={dividendsAmt}
                onChange={(e) => setDividendsAmt(e.target.value)}
                placeholder="Total a distribuir £"
                className="flex-1 px-3 py-2 rounded-xl bg-[#182C61]/85 border border-[#d4af37]/35 text-white font-mono-num"
              />
              <button
                type="submit"
                disabled={busy}
                className="px-4 py-2 rounded-xl bg-[#d4af37] hover:bg-[#f5d77a] text-[#0a1128] font-bold"
              >
                Distribuir (£)
              </button>
            </div>
          </form>
        )}

        {activeAction === 'pedir_credito' && (
          <form
            onSubmit={async (e) => {
              e.preventDefault();
              setBusy(true);
              try {
                const targetBank = creditBankId || commercialBanks[0]?.id;
                const next = await companyCreditAction(
                  comp.id,
                  {
                    mode: creditMode,
                    bankId: creditMode === 'request_bank' ? targetBank : undefined,
                    amountGBP: Number(creditAmt),
                    reason: creditReason,
                  },
                  sessionToken
                );
                onSnapshot(next);
                setActiveAction(null);
                onNotify(
                  creditMode === 'repay'
                    ? 'Parcela de crédito empresarial quitada!'
                    : creditMode === 'boe_instant'
                    ? 'Linha de crédito creditada no caixa da empresa!'
                    : 'Solicitação de crédito enviada ao Banco Comercial!'
                );
              } catch (err) {
                onNotify(err instanceof Error ? err.message : 'Erro na operação de crédito.');
              } finally {
                setBusy(false);
              }
            }}
            className="rounded-2xl bg-[#182C61]/85 border border-[#d4af37]/55 p-4 space-y-3 text-xs"
          >
            <div className="flex items-center justify-between">
              <div className="font-bold text-sm text-[#f5d77a]">Crédito Empresarial</div>
              <button type="button" onClick={() => setActiveAction(null)} className="text-slate-400 hover:text-white">
                Fechar
              </button>
            </div>
            {(comp.loanDebtGBP || 0) > 0 && (
              <div className="p-2.5 rounded-xl bg-amber-500/15 border border-amber-400/35 text-amber-200 flex items-center justify-between">
                <span>Saldo devedor atual da empresa:</span>
                <strong className="font-mono-num">{formatGBP(comp.loanDebtGBP || 0)}</strong>
              </div>
            )}
            <div className="flex flex-wrap gap-2">
              <button
                type="button"
                onClick={() => setCreditMode('boe_instant')}
                className={`px-3 py-1.5 rounded-lg font-bold border ${
                  creditMode === 'boe_instant'
                    ? 'bg-[#d4af37] text-[#0a1128] border-[#d4af37]'
                    : 'bg-[#182C61]/85 text-slate-300 border-white/15'
                }`}
              >
                Linha Banco da Inglaterra
              </button>
              {commercialBanks.length > 0 && (
                <button
                  type="button"
                  onClick={() => setCreditMode('request_bank')}
                  className={`px-3 py-1.5 rounded-lg font-bold border ${
                    creditMode === 'request_bank'
                      ? 'bg-[#d4af37] text-[#0a1128] border-[#d4af37]'
                      : 'bg-[#182C61]/85 text-slate-300 border-white/15'
                  }`}
                >
                  Pedir a Banco Comercial
                </button>
              )}
              {(comp.loanDebtGBP || 0) > 0 && (
                <button
                  type="button"
                  onClick={() => setCreditMode('repay')}
                  className={`px-3 py-1.5 rounded-lg font-bold border ${
                    creditMode === 'repay'
                      ? 'bg-emerald-500 text-slate-950 border-emerald-400'
                      : 'bg-[#182C61]/85 text-slate-300 border-white/15'
                  }`}
                >
                  Quitar Dívida
                </button>
              )}
            </div>
            {creditMode === 'request_bank' && commercialBanks.length > 0 && (
              <select
                value={creditBankId || commercialBanks[0]?.id || ''}
                onChange={(e) => setCreditBankId(e.target.value)}
                className="w-full px-3 py-2 rounded-xl bg-[#182C61]/85 border border-[#d4af37]/35 text-white"
              >
                {commercialBanks.map((b) => (
                  <option key={b.id} value={b.id}>
                    {b.name} · Juros {(b.loanInterestRatePct ?? 8.5).toFixed(1)}%
                  </option>
                ))}
              </select>
            )}
            <div className="flex gap-2">
              <input
                type="number"
                min={10}
                required
                value={creditAmt}
                onChange={(e) => setCreditAmt(e.target.value)}
                placeholder="Valor £"
                className="w-36 px-3 py-2 rounded-xl bg-[#182C61]/85 border border-[#d4af37]/35 text-white font-mono-num"
              />
              {creditMode === 'request_bank' && (
                <input
                  type="text"
                  value={creditReason}
                  onChange={(e) => setCreditReason(e.target.value)}
                  placeholder="Finalidade..."
                  className="flex-1 px-3 py-2 rounded-xl bg-[#182C61]/85 border border-[#d4af37]/35 text-white"
                />
              )}
              <button
                type="submit"
                disabled={busy}
                className="px-4 py-2 rounded-xl bg-[#d4af37] hover:bg-[#f5d77a] text-[#0a1128] font-bold"
              >
                {creditMode === 'repay' ? 'Pagar' : creditMode === 'boe_instant' ? 'Contratar Crédito' : 'Solicitar'}
              </button>
            </div>
          </form>
        )}

        {activeAction === 'extrato' && (
          <div className="rounded-2xl bg-[#182C61]/85 border border-[#d4af37]/55 p-4 space-y-3 text-xs">
            <div className="flex items-center justify-between">
              <div className="font-bold text-sm text-[#f5d77a]">Extrato Bancário & Movimentações ({compTransactions.length})</div>
              <button type="button" onClick={() => setActiveAction(null)} className="text-slate-400 hover:text-white">
                Fechar
              </button>
            </div>
            {compTransactions.length === 0 ? (
              <p className="text-slate-400">Nenhuma movimentação registrada no extrato desta empresa ainda.</p>
            ) : (
              <div className="space-y-2 max-h-64 overflow-y-auto">
                {compTransactions.map((tx) => {
                  const isIn = tx.toId === comp.id;
                  return (
                    <div
                      key={tx.id}
                      className="p-2.5 rounded-xl bg-[#182C61]/85 border border-[#D4AF37]/40 flex items-center justify-between gap-2"
                    >
                      <div className="min-w-0">
                        <div className="font-semibold text-white truncate">{tx.description}</div>
                        <div className="text-[11px] text-slate-400">
                          {isIn ? `De: ${tx.fromName}` : `Para: ${tx.toName}`} · {formatDateTimePtBR(tx.createdAt)}
                        </div>
                      </div>
                      <span
                        className={`font-mono-num font-bold shrink-0 ${
                          isIn ? 'text-emerald-300' : 'text-rose-300'
                        }`}
                      >
                        {isIn ? '+' : '-'}
                        {formatGBP(tx.amountGBP)}
                      </span>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        )}

        {activeAction === 'construir_imoveis' && isRealEstateSector(comp.sector) && (() => {
          const selectedProject =
            RESIDENTIAL_PROJECTS_CATALOG.find((p) => p.id === buildProjectId) ||
            RESIDENTIAL_PROJECTS_CATALOG[0];
          const citiesForNation = getCitiesForNation(buildNation);
          const safeCity = citiesForNation.includes(buildCity) ? buildCity : citiesForNation[0] || '';
          const streetsForCity = getStreetsForCity(safeCity);
          const safeStreet = streetsForCity.includes(buildStreet) ? buildStreet : streetsForCity[0] || '';
          const fullAddress = `${buildNumber.trim() ? `${buildNumber.trim()} ` : ''}${safeStreet}`.trim();
          const locationPreview = formatUkPropertyLocation(fullAddress, safeCity, buildNation);
          const profitMarginGBP = selectedProject.estimatedMarketValueGBP - selectedProject.constructionCostGBP;
          const profitMarginPct = Math.round((profitMarginGBP / selectedProject.constructionCostGBP) * 100);
          const hasCash = (comp.cashGBP || 0) >= selectedProject.constructionCostGBP;
          const companyBuiltProps = propertyRentals.filter((r) => r.ownerCompanyId === comp.id);
          const nowTs = Date.now();

          return (
            <div className="rounded-2xl bg-[#182C61]/85 border border-[#d4af37]/55 p-4 sm:p-5 space-y-5 text-xs">
              <div className="flex items-start justify-between gap-3">
                <div>
                  <div className="text-[10px] font-bold uppercase tracking-widest text-[#d4af37]">
                    Incorporação &amp; Construção Civil
                  </div>
                  <div className="font-display text-lg font-bold text-white">
                    Construir Imóveis Habitacionais
                  </div>
                  <p className="text-[11px] text-slate-300 mt-0.5">
                    Escolha o projeto, a região, a cidade e o endereço. O custo da obra é debitado do caixa da empresa e o imóvel entra imediatamente no patrimônio da imobiliária.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setActiveAction(null)}
                  className="text-slate-400 hover:text-white text-xs shrink-0"
                >
                  Fechar
                </button>
              </div>

              {/* 1. Seleção do Projeto Residencial */}
              <div className="space-y-2">
                <div className="text-[11px] font-bold uppercase tracking-wider text-sky-200">
                  1. Projeto Habitacional
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                  {RESIDENTIAL_PROJECTS_CATALOG.map((proj) => {
                    const active = buildProjectId === proj.id;
                    const margin = proj.estimatedMarketValueGBP - proj.constructionCostGBP;
                    const pct = Math.round((margin / proj.constructionCostGBP) * 100);
                    return (
                      <button
                        key={proj.id}
                        type="button"
                        onClick={() => setBuildProjectId(proj.id)}
                        className={`text-left p-3.5 rounded-xl border transition-all space-y-2 ${
                          active
                            ? 'bg-[#13214a] border-[#d4af37] shadow-lg'
                            : 'bg-[#182C61]/85 border-white/10 hover:border-[#d4af37]/45'
                        }`}
                      >
                        <div className="flex items-start justify-between gap-2">
                          <div>
                            <div className="font-bold text-sm text-white">{proj.name}</div>
                            <div className="text-[10px] font-semibold uppercase text-[#d4af37]">
                              Padrão {proj.tier}
                            </div>
                          </div>
                          {active && <CheckCircle2 className="w-4 h-4 text-[#d4af37] shrink-0" />}
                        </div>
                        <p className="text-[11px] text-slate-300 leading-relaxed">{proj.description}</p>
                        <div className="grid grid-cols-3 gap-1.5 pt-1 font-mono-num text-[11px]">
                          <div className="p-2 rounded-lg bg-[#182C61]/85 border border-[#D4AF37]/40">
                            <div className="text-[9px] text-slate-400">Custo</div>
                            <div className="font-bold text-rose-300">{formatGBP(proj.constructionCostGBP)}</div>
                          </div>
                          <div className="p-2 rounded-lg bg-[#182C61]/85 border border-[#D4AF37]/40">
                            <div className="text-[9px] text-slate-400">Mercado</div>
                            <div className="font-bold text-emerald-300">{formatGBP(proj.estimatedMarketValueGBP)}</div>
                          </div>
                          <div className="p-2 rounded-lg bg-[#182C61]/85 border border-[#D4AF37]/40">
                            <div className="text-[9px] text-slate-400">Margem</div>
                            <div className="font-bold text-[#f5d77a]">+{pct}%</div>
                          </div>
                        </div>
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* 2. Localização em Cascata: Região -> Cidade -> Endereço */}
              <div className="space-y-3 p-4 rounded-xl bg-[#182C61]/85 border border-[#D4AF37]/40">
                <div className="flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-wider text-sky-200">
                  <MapPin className="w-3.5 h-3.5 text-[#d4af37]" />
                  <span>2. Localização e Endereço do Imóvel</span>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <label className="space-y-1">
                    <span className="text-[11px] text-slate-300 font-semibold">Nação / Região</span>
                    <select
                      value={buildNation}
                      onChange={(e) => {
                        const nextNat = e.target.value as NationId;
                        const nextCities = getCitiesForNation(nextNat);
                        const nextCity = nextCities[0] || '';
                        setBuildNation(nextNat);
                        setBuildCity(nextCity);
                        setBuildStreet(getStreetsForCity(nextCity)[0] || '');
                      }}
                      className="w-full px-3 py-2 rounded-xl bg-[#182C61]/85 border border-[#d4af37]/35 text-white text-xs"
                    >
                      {UK_NATIONS.map((n) => (
                        <option key={n.id} value={n.id}>
                          {n.name}
                        </option>
                      ))}
                    </select>
                  </label>

                  <label className="space-y-1">
                    <span className="text-[11px] text-slate-300 font-semibold">Cidade</span>
                    <select
                      value={safeCity}
                      onChange={(e) => {
                        const nextCity = e.target.value;
                        setBuildCity(nextCity);
                        setBuildStreet(getStreetsForCity(nextCity)[0] || '');
                      }}
                      className="w-full px-3 py-2 rounded-xl bg-[#182C61]/85 border border-[#d4af37]/35 text-white text-xs"
                    >
                      {citiesForNation.map((city) => (
                        <option key={city} value={city}>
                          {city}
                        </option>
                      ))}
                    </select>
                  </label>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-12 gap-3 items-end">
                  <label className="sm:col-span-6 space-y-1">
                    <span className="text-[11px] text-slate-300 font-semibold">Rua / Avenida</span>
                    <select
                      value={safeStreet}
                      onChange={(e) => setBuildStreet(e.target.value)}
                      className="w-full px-3 py-2 rounded-xl bg-[#182C61]/85 border border-[#d4af37]/35 text-white text-xs"
                    >
                      {streetsForCity.map((st) => (
                        <option key={st} value={st}>
                          {st}
                        </option>
                      ))}
                    </select>
                  </label>

                  <label className="sm:col-span-3 space-y-1">
                    <span className="text-[11px] text-slate-300 font-semibold">Número</span>
                    <input
                      type="text"
                      maxLength={12}
                      value={buildNumber}
                      onChange={(e) => setBuildNumber(e.target.value.replace(/[^0-9A-Za-z-]/g, ''))}
                      placeholder="Ex: 14"
                      className="w-full px-3 py-2 rounded-xl bg-[#182C61]/85 border border-[#d4af37]/35 text-white text-xs font-mono-num"
                    />
                  </label>

                  <button
                    type="button"
                    onClick={() => {
                      const pickStreet =
                        streetsForCity[Math.floor(Math.random() * streetsForCity.length)] || safeStreet;
                      const pickNum = String(Math.floor(Math.random() * 240) + 1);
                      setBuildStreet(pickStreet);
                      setBuildNumber(pickNum);
                    }}
                    className="sm:col-span-3 py-2 px-3 rounded-xl bg-[#162b5c] hover:bg-[#1e3a7a] border border-[#d4af37]/35 text-[#f5d77a] font-bold inline-flex items-center justify-center gap-1.5"
                  >
                    <Shuffle className="w-3.5 h-3.5" />
                    <span>Gerar endereço</span>
                  </button>
                </div>

                <label className="block space-y-1">
                  <span className="text-[11px] text-slate-300 font-semibold">
                    Nome do Empreendimento / Casa (opcional)
                  </span>
                  <input
                    type="text"
                    maxLength={100}
                    value={buildCustomName}
                    onChange={(e) => setBuildCustomName(e.target.value)}
                    placeholder={`${selectedProject.name} — ${fullAddress}`}
                    className="w-full px-3 py-2 rounded-xl bg-[#182C61]/85 border border-[#D4AF37]/40 text-white text-xs"
                  />
                </label>

                <div className="p-3 rounded-xl bg-[#182C61]/85 border border-[#d4af37]/25 flex flex-wrap items-center justify-between gap-2 text-[11px]">
                  <span className="text-slate-400">Endereço oficial no mercado:</span>
                  <strong className="text-white">{locationPreview}</strong>
                </div>
              </div>

              {/* 3. Resumo Financeiro e Confirmação */}
              <div className="p-4 rounded-xl bg-[#182C61]/85 border border-[#d4af37]/35 space-y-3">
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 font-mono-num">
                  <div>
                    <div className="text-[10px] text-slate-400">Caixa da Empresa</div>
                    <div className={`font-bold text-sm ${hasCash ? 'text-white' : 'text-rose-300'}`}>
                      {formatGBP(comp.cashGBP || 0)}
                    </div>
                  </div>
                  <div>
                    <div className="text-[10px] text-slate-400">Custo da Obra</div>
                    <div className="font-bold text-sm text-rose-300">
                      {formatGBP(selectedProject.constructionCostGBP)}
                    </div>
                  </div>
                  <div>
                    <div className="text-[10px] text-slate-400">Valor Estimado</div>
                    <div className="font-bold text-sm text-emerald-300">
                      {formatGBP(selectedProject.estimatedMarketValueGBP)}
                    </div>
                  </div>
                  <div>
                    <div className="text-[10px] text-slate-400">Margem Potencial</div>
                    <div className="font-bold text-sm text-[#f5d77a]">
                      +{formatGBP(profitMarginGBP)} ({profitMarginPct}%)
                    </div>
                  </div>
                </div>

                {!hasCash && (
                  <div className="text-[11px] text-rose-300 font-semibold">
                    Caixa insuficiente na empresa para iniciar esta obra. Deposite fundos na aba Dinheiro.
                  </div>
                )}

                <button
                  type="button"
                  disabled={busy || !hasCash || !fullAddress}
                  onClick={async () => {
                    setBusy(true);
                    try {
                      const next = await companyBuildProperty(
                        comp.id,
                        {
                          projectId: selectedProject.id,
                          nation: buildNation,
                          city: safeCity,
                          address: fullAddress,
                          customName: buildCustomName.trim() || undefined,
                        },
                        sessionToken
                      );
                      onSnapshot(next);
                      setBuildCustomName('');
                      setBuildNumber(String(Math.floor(Math.random() * 240) + 1));
                      onNotify(`Imóvel "${selectedProject.name}" construído em ${safeCity} e adicionado ao patrimônio da imobiliária!`);
                    } catch (err) {
                      onNotify(err instanceof Error ? err.message : 'Erro ao construir imóvel.');
                    } finally {
                      setBusy(false);
                    }
                  }}
                  className="w-full py-2.5 rounded-xl bg-[#d4af37] hover:bg-[#f5d77a] disabled:opacity-45 text-[#0a1128] font-bold text-xs transition-colors"
                >
                  Confirmar Obra e Pagar {formatGBP(selectedProject.constructionCostGBP)} do Caixa
                </button>
              </div>

              {/* 4. Imóveis Construídos pela Imobiliária (Venda / Aluguel) */}
              <div className="space-y-2.5 pt-2 border-t border-white/10">
                <div className="flex items-center justify-between gap-2">
                  <div className="text-[11px] font-bold uppercase tracking-wider text-[#d4af37] flex items-center gap-1.5">
                    <Tag className="w-3.5 h-3.5" />
                    <span>Imóveis da Imobiliária ({companyBuiltProps.length})</span>
                  </div>
                  {onNavigate && (
                    <button
                      type="button"
                      onClick={() => onNavigate('more', 'properties')}
                      className="text-[11px] text-sky-300 hover:text-sky-200 font-semibold"
                    >
                      Ver no Mercado Imobiliário →
                    </button>
                  )}
                </div>

                {companyBuiltProps.length === 0 ? (
                  <div className="p-4 rounded-xl bg-[#182C61]/85 border border-[#D4AF37]/40 text-[11px] text-slate-400">
                    Nenhum imóvel construído em estoque no momento. Inicie sua primeira obra acima para anunciar à venda ou para aluguel.
                  </div>
                ) : (
                  <div className="space-y-3">
                    {companyBuiltProps.map((prop) => {
                      const saleDraft =
                        propSaleDrafts[prop.id] ??
                        (prop.salePriceGBP || prop.estimatedValueGBP || 1500);
                      const parsedSale = Number.isFinite(saleDraft) ? Math.round(saleDraft) : 0;
                      const isPropOwner = prop.ownerId === me.userId || comp.ownerId === me.userId;
                      const rentDraft =
                        propRentDrafts[prop.id] ?? String(prop.rentPriceGBP || 100);
                      const parsedRent = Math.max(10, Math.round(Number(rentDraft) || 100));
                      const intDraft =
                        propIntervalDrafts[prop.id] ?? String(prop.rentIntervalDays || 20);
                      const parsedInt = Math.max(1, Math.min(365, Math.round(Number(intDraft) || 20)));
                      const intervalDays = Math.max(1, prop.rentIntervalDays || 20);
                      const lastCharged = prop.lastRentChargedAt || prop.rentedAt || 0;
                      const msRemaining = Math.max(0, lastCharged + intervalDays * 86_400_000 - nowTs);
                      const daysRemaining = Math.ceil(msRemaining / 86_400_000);
                      const canCharge = Boolean(prop.tenantId && msRemaining <= 0);

                      const handleCompanySaleUpdate = async (nextForSale: boolean) => {
                        if (busy) return;
                        if (!isPropOwner) {
                          onNotify('Apenas o atual proprietário deste imóvel pode colocar à venda ou editar o anúncio.');
                          return;
                        }
                        if (parsedSale < 100 || parsedSale > 50_000_000) {
                          onNotify('Informe um preço de venda válido entre £100 e £50.000.000.');
                          return;
                        }
                        setBusy(true);
                        try {
                          const next = await companyManageProperty(
                            comp.id,
                            prop.id,
                            { mode: 'sale', forSale: nextForSale, salePriceGBP: parsedSale },
                            sessionToken
                          );
                          onSnapshot(next);
                          onNotify(
                            nextForSale
                              ? `Imóvel anunciado à venda por ${formatGBP(parsedSale)}!`
                              : prop.forSale
                              ? 'Imóvel retirado da venda.'
                              : `Preço de venda salvo em ${formatGBP(parsedSale)}.`
                          );
                        } catch (err) {
                          onNotify(err instanceof Error ? err.message : 'Erro ao atualizar venda.');
                        } finally {
                          setBusy(false);
                        }
                      };

                      return (
                        <div
                          key={prop.id}
                          className="p-3.5 rounded-xl bg-[#182C61]/85 border border-[#d4af37]/25 space-y-3"
                        >
                          <div className="flex flex-wrap items-start justify-between gap-2">
                            <div>
                              <div className="text-[10px] font-bold uppercase text-[#d4af37]">
                                {getNation(prop.nation).name} · Padrão {prop.tier}
                              </div>
                              <div className="font-bold text-sm text-white">{prop.propertyName}</div>
                              <div className="text-[11px] text-slate-400">{prop.location}</div>
                            </div>
                            <div className="text-right font-mono-num text-[11px]">
                              {prop.constructionCostGBP ? (
                                <div className="text-slate-400">
                                  Custo: <strong className="text-slate-200">{formatGBP(prop.constructionCostGBP)}</strong>
                                </div>
                              ) : null}
                              {prop.estimatedValueGBP ? (
                                <div className="text-emerald-300 font-bold">
                                  Estimado: {formatGBP(prop.estimatedValueGBP)}
                                </div>
                              ) : null}
                            </div>
                          </div>

                          {/* Controle de Venda */}
                          <div className="flex flex-wrap items-center gap-2 pt-2 border-t border-white/10">
                            <span className="text-[11px] text-slate-300 font-semibold min-w-[60px]">
                              Venda:
                            </span>
                            {isPropOwner ? (
                              <>
                                <div className="inline-flex items-center rounded-lg bg-[#182C61]/85 border border-[#D4AF37]/40 px-2 py-1">
                                  <span className="text-[11px] font-bold text-[#d4af37] mr-1">£</span>
                                  <input
                                    type="text"
                                    inputMode="numeric"
                                    value={saleDraft > 0 ? saleDraft.toLocaleString('pt-BR') : ''}
                                    placeholder="0"
                                    onChange={(e) => {
                                      const digits = e.target.value.replace(/\D/g, '');
                                      const nextNum = digits
                                        ? Math.min(50_000_000, Number.parseInt(digits, 10) || 0)
                                        : 0;
                                      setPropSaleDrafts((prev) => ({ ...prev, [prop.id]: nextNum }));
                                    }}
                                    className="w-24 bg-transparent font-mono-num text-white text-xs outline-none"
                                  />
                                </div>
                                <button
                                  type="button"
                                  disabled={busy}
                                  onClick={() => handleCompanySaleUpdate(Boolean(prop.forSale))}
                                  className="px-2.5 py-1.5 rounded-lg bg-indigo-600 hover:bg-indigo-500 text-white text-[11px] font-bold disabled:opacity-50"
                                >
                                  {busy ? 'Processando...' : 'Salvar Preço'}
                                </button>
                                <button
                                  type="button"
                                  disabled={busy}
                                  onClick={() => handleCompanySaleUpdate(!prop.forSale)}
                                  className={`px-3 py-1.5 rounded-lg text-[11px] font-bold disabled:opacity-50 ${
                                    prop.forSale
                                      ? 'bg-rose-600/85 hover:bg-rose-600 text-white'
                                      : 'bg-[#d4af37] hover:bg-[#f5d77a] text-[#0a1128]'
                                  }`}
                                >
                                  {busy
                                    ? 'Processando...'
                                    : prop.forSale
                                    ? 'Retirar da Venda'
                                    : 'Colocar à Venda'}
                                </button>
                                {prop.forSale && (
                                  <span className="text-[10px] font-bold text-emerald-300">
                                    Anunciado por {formatGBP(prop.salePriceGBP || parsedSale)}
                                  </span>
                                )}
                              </>
                            ) : (
                              <span className="text-[11px] text-slate-400">
                                Apenas o proprietário pode colocar à venda ou editar o preço (
                                {prop.forSale
                                  ? `Anunciado por ${formatGBP(prop.salePriceGBP || parsedSale)}`
                                  : 'Não anunciado'}
                                ).
                              </span>
                            )}
                          </div>

                          {/* Controle de Aluguel */}
                          <div className="flex flex-wrap items-center gap-2 pt-2 border-t border-white/10">
                            <span className="text-[11px] text-slate-300 font-semibold min-w-[60px]">
                              Aluguel:
                            </span>
                            <input
                              type="number"
                              min={10}
                              max={1000000}
                              value={rentDraft}
                              onChange={(e) =>
                                setPropRentDrafts((prev) => ({ ...prev, [prop.id]: e.target.value }))
                              }
                              className="w-24 px-2 py-1.5 rounded-lg bg-[#182C61]/85 border border-[#D4AF37]/40 font-mono-num text-white text-xs"
                            />
                            <input
                              type="number"
                              min={1}
                              max={365}
                              value={intDraft}
                              onChange={(e) =>
                                setPropIntervalDrafts((prev) => ({ ...prev, [prop.id]: e.target.value }))
                              }
                              title="Ciclo em dias"
                              className="w-16 px-2 py-1.5 rounded-lg bg-[#182C61]/85 border border-[#D4AF37]/40 font-mono-num text-white text-xs"
                            />
                            <span className="text-[10px] text-slate-400">dias</span>
                            <button
                              type="button"
                              disabled={busy}
                              onClick={async () => {
                                setBusy(true);
                                try {
                                  const next = await companyManageProperty(
                                    comp.id,
                                    prop.id,
                                    {
                                      mode: 'rent',
                                      forRent: !prop.forRent,
                                      rentPriceGBP: parsedRent,
                                      rentIntervalDays: parsedInt,
                                    },
                                    sessionToken
                                  );
                                  onSnapshot(next);
                                  onNotify(
                                    !prop.forRent
                                      ? `Imóvel anunciado para aluguel (${formatGBP(parsedRent)} / ${parsedInt}d)!`
                                      : 'Imóvel removido do aluguel.'
                                  );
                                } catch (err) {
                                  onNotify(err instanceof Error ? err.message : 'Erro ao atualizar aluguel.');
                                } finally {
                                  setBusy(false);
                                }
                              }}
                              className={`px-3 py-1.5 rounded-lg text-[11px] font-bold ${
                                prop.forRent
                                  ? 'bg-rose-600/85 hover:bg-rose-600 text-white'
                                  : 'bg-emerald-600 hover:bg-emerald-500 text-white'
                              }`}
                            >
                              {prop.forRent ? 'Remover do Aluguel' : 'Colocar para Alugar'}
                            </button>
                          </div>

                          {prop.tenantId && (
                            <div className="p-2.5 rounded-lg bg-[#182C61]/85 border border-sky-400/30 flex flex-wrap items-center justify-between gap-2 text-[11px]">
                              <span className="text-sky-200">
                                Inquilino: <strong className="text-white">{prop.tenantName}</strong>{' '}
                                {canCharge
                                  ? '· Cobrança liberada!'
                                  : `· Próxima em ${daysRemaining} dia(s)`}
                              </span>
                              <button
                                type="button"
                                disabled={busy || !canCharge}
                                onClick={async () => {
                                  setBusy(true);
                                  try {
                                    const next = await companyManageProperty(
                                      comp.id,
                                      prop.id,
                                      { mode: 'charge_rent' },
                                      sessionToken
                                    );
                                    onSnapshot(next);
                                    onNotify(`Aluguel de ${formatGBP(prop.rentPriceGBP)} creditado no caixa da imobiliária!`);
                                  } catch (err) {
                                    onNotify(err instanceof Error ? err.message : 'Erro ao cobrar aluguel.');
                                  } finally {
                                    setBusy(false);
                                  }
                                }}
                                className="px-3 py-1 rounded-lg bg-emerald-600 hover:bg-emerald-500 disabled:opacity-45 text-white font-bold"
                              >
                                Cobrar Aluguel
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

        {activeAction === 'gerenciar_taxas_banco' &&
          isCommercialBankCompany(comp) &&
          (comp.ownerId === me.userId || comp.presidentId === me.userId || isRoyalAdmin) && (() => {
            const baseRate = Number(world.bankRate ?? 4.75);
            const maxSavingsRate = Math.round((baseRate + 2) * 100) / 100;
            const rawLoan = parseFlexibleDecimal(bankRatesDraft.loanRate);
            const rawSavings = parseFlexibleDecimal(bankRatesDraft.savingsRate);
            const rawFee = parseFlexibleDecimal(bankRatesDraft.transferFee);
            const parsedLoan = Number.isFinite(rawLoan) ? Math.round(rawLoan * 100) / 100 : NaN;
            const parsedSavings = Number.isFinite(rawSavings) ? Math.round(rawSavings * 100) / 100 : NaN;
            const parsedFee = Number.isFinite(rawFee) ? Math.round(rawFee * 100) / 100 : NaN;
            const savingsExceedsCap = Number.isFinite(parsedSavings) && parsedSavings > maxSavingsRate;

            return (
              <form
                onSubmit={async (e) => {
                  e.preventDefault();
                  if (!Number.isFinite(parsedLoan) || parsedLoan < 0) {
                    onNotify('Informe uma taxa de juros de empréstimo válida (0% ou maior).');
                    return;
                  }
                  if (!Number.isFinite(parsedSavings) || parsedSavings < 0) {
                    onNotify('Informe uma taxa de rendimento da poupança válida.');
                    return;
                  }
                  if (savingsExceedsCap) {
                    onNotify(
                      `A taxa da poupança não pode ultrapassar ${maxSavingsRate.toFixed(2)}% (Taxa Básica BC ${baseRate.toFixed(2)}% + 2%).`
                    );
                    return;
                  }
                  if (!Number.isFinite(parsedFee) || parsedFee < 0) {
                    onNotify('Informe uma tarifa de manutenção/transferência válida (£0 ou maior).');
                    return;
                  }
                  setBusy(true);
                  try {
                    const next = await configureBankParameters(
                      comp.id,
                      {
                        loanInterestRatePct: parsedLoan,
                        savingsInterestRatePct: parsedSavings,
                        transferFeeGBP: parsedFee,
                      },
                      sessionToken
                    );
                    onSnapshot(next);
                    setActiveAction(null);
                    onNotify('Taxas do banco comercial atualizadas com sucesso!');
                  } catch (err) {
                    onNotify(err instanceof Error ? err.message : 'Erro ao atualizar taxas do banco.');
                  } finally {
                    setBusy(false);
                  }
                }}
                className="rounded-2xl bg-[#182C61]/85 border border-[#d4af37]/55 p-4 sm:p-5 space-y-4 text-xs"
              >
                <div className="flex items-start justify-between gap-3">
                  <div>
                    <div className="text-[10px] font-bold uppercase tracking-widest text-[#d4af37]">
                      Parâmetros do Banco Comercial
                    </div>
                    <div className="font-display text-lg font-bold text-white">
                      Gerenciar Taxas do Banco
                    </div>
                    <p className="text-[11px] text-slate-300 mt-0.5">
                      Defina livremente os juros para empréstimos e a tarifa de manutenção/transferência. A poupança respeita o teto vinculado à Taxa Básica do Banco Central.
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => setActiveAction(null)}
                    className="text-slate-400 hover:text-white text-xs shrink-0"
                  >
                    Fechar
                  </button>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                  <div className="p-3 rounded-xl bg-[#182C61]/85 border border-[#D4AF37]/40 space-y-1.5">
                    <label className="block text-[11px] font-semibold text-slate-200">
                      Taxa de juros para empréstimos (%)
                    </label>
                    <input
                      type="text"
                      inputMode="decimal"
                      required
                      value={bankRatesDraft.loanRate}
                      onChange={(e) =>
                        setBankRatesDraft((prev) => ({ ...prev, loanRate: e.target.value }))
                      }
                      placeholder="8,50"
                      className="w-full px-3 py-2 rounded-lg bg-[#182C61]/85 border border-[#d4af37]/35 font-mono-num text-white"
                    />
                    <div className="text-[10px] text-slate-400">
                      Livre definição pelo proprietário do banco.
                    </div>
                  </div>

                  <div className="p-3 rounded-xl bg-[#182C61]/85 border border-[#D4AF37]/40 space-y-1.5">
                    <label className="block text-[11px] font-semibold text-slate-200">
                      Taxa de rendimento para poupança (%)
                    </label>
                    <input
                      type="text"
                      inputMode="decimal"
                      required
                      value={bankRatesDraft.savingsRate}
                      onChange={(e) =>
                        setBankRatesDraft((prev) => ({ ...prev, savingsRate: e.target.value }))
                      }
                      placeholder="4,00"
                      className={`w-full px-3 py-2 rounded-lg bg-[#182C61]/85 border font-mono-num text-white ${
                        savingsExceedsCap ? 'border-rose-500' : 'border-[#d4af37]/35'
                      }`}
                    />
                    <div className={`text-[10px] ${savingsExceedsCap ? 'text-rose-300 font-bold' : 'text-emerald-300'}`}>
                      Teto automático: BC ({baseRate.toFixed(2)}%) + 2% = máx. {maxSavingsRate.toFixed(2)}%
                    </div>
                  </div>

                  <div className="p-3 rounded-xl bg-[#182C61]/85 border border-[#D4AF37]/40 space-y-1.5">
                    <label className="block text-[11px] font-semibold text-slate-200">
                      Tarifa de manutenção/transferência (£)
                    </label>
                    <input
                      type="text"
                      inputMode="decimal"
                      required
                      value={bankRatesDraft.transferFee}
                      onChange={(e) =>
                        setBankRatesDraft((prev) => ({ ...prev, transferFee: e.target.value }))
                      }
                      placeholder="5,00"
                      className="w-full px-3 py-2 rounded-lg bg-[#182C61]/85 border border-[#d4af37]/35 font-mono-num text-white"
                    />
                    <div className="text-[10px] text-slate-400">
                      Exibida aos cidadãos na comparação de bancos.
                    </div>
                  </div>
                </div>

                {savingsExceedsCap && (
                  <div className="p-3 rounded-xl bg-rose-500/15 border border-rose-400/40 text-rose-200 text-[11px] font-semibold">
                    Não é possível salvar uma taxa de rendimento de poupança acima de {maxSavingsRate.toFixed(2)}% (Taxa Básica + 2%).
                  </div>
                )}

                <button
                  type="submit"
                  disabled={busy || savingsExceedsCap}
                  className="w-full py-2.5 rounded-xl bg-[#d4af37] hover:bg-[#f5d77a] disabled:opacity-45 text-[#0a1128] font-bold"
                >
                  {busy ? 'Salvando...' : 'Salvar Taxas do Banco'}
                </button>
              </form>
            );
          })()}

        {activeAction === 'garantias_banco' &&
          isCommercialBankCompany(comp) &&
          (comp.ownerId === me.userId || comp.presidentId === me.userId || isRoyalAdmin) && (() => {
            const nowTs = Date.now();
            const mortgagedLoans = (comp.loanRequests || []).filter(
              (r) =>
                r.status === 'approved' &&
                r.loanLifecycleStatus !== 'paid' &&
                r.loanLifecycleStatus !== 'seized' &&
                Boolean(r.collateralPropertyId) &&
                (typeof r.remainingDebtGBP === 'number' ? r.remainingDebtGBP : r.amountGBP) > 0
            );
            const bankRepossessedProps = propertyRentals.filter((r) => r.ownerCompanyId === comp.id);

            return (
              <div className="rounded-2xl bg-[#182C61]/85 border border-[#d4af37]/55 p-4 sm:p-5 space-y-5 text-xs">
                <div className="flex items-start justify-between gap-3">
                  <div>
                    <div className="text-[10px] font-bold uppercase tracking-widest text-[#d4af37]">
                      Alienação Fiduciária &amp; Recuperação de Crédito
                    </div>
                    <div className="font-display text-lg font-bold text-white">
                      Garantias Hipotecárias &amp; Imóveis Retomados
                    </div>
                    <p className="text-[11px] text-slate-300 mt-0.5">
                      Execute garantias em caso de inadimplência após o vencimento e liste imóveis retomados à venda no mercado para recuperar a dívida.
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => setActiveAction(null)}
                    className="text-slate-400 hover:text-white text-xs shrink-0"
                  >
                    Fechar
                  </button>
                </div>

                {/* Contratos com Garantia Ativa */}
                <div className="space-y-2.5">
                  <div className="text-[11px] font-bold uppercase tracking-wider text-sky-200">
                    Empréstimos Ativos com Garantia de Imóvel ({mortgagedLoans.length})
                  </div>
                  {mortgagedLoans.length === 0 ? (
                    <div className="p-3.5 rounded-xl bg-[#182C61]/85 border border-[#D4AF37]/40 text-[11px] text-slate-400">
                      Nenhum contrato ativo garantido por imóvel no momento.
                    </div>
                  ) : (
                    <div className="space-y-2.5">
                      {mortgagedLoans.map((req) => {
                        const remDebt =
                          typeof req.remainingDebtGBP === 'number' ? req.remainingDebtGBP : req.amountGBP;
                        const dueAt =
                          req.dueAt || (req.respondedAt || req.requestedAt) + (req.termDays || 7) * 86_400_000;
                        const isOverdue = nowTs >= dueAt;
                        const daysLeft = Math.max(0, Math.ceil((dueAt - nowTs) / 86_400_000));

                        return (
                          <div
                            key={req.id}
                            className={`p-3.5 rounded-xl bg-[#182C61]/85 border space-y-2.5 ${
                              isOverdue ? 'border-rose-500/60' : 'border-white/10'
                            }`}
                          >
                            <div className="flex flex-wrap items-start justify-between gap-2">
                              <div>
                                <div className="font-bold text-white text-sm">
                                  {req.borrowerName} · Garantia: {req.collateralPropertyName}
                                </div>
                                <div className="text-[11px] text-slate-400">
                                  Avaliação: <strong className="text-emerald-300">{formatGBP(req.collateralValueGBP || 0)}</strong> ·{' '}
                                  {isOverdue ? (
                                    <span className="text-rose-300 font-bold">
                                      INADIMPLENTE (Prazo vencido)
                                    </span>
                                  ) : (
                                    <span className="text-amber-200">
                                      Vence em {daysLeft} dia(s) ({formatDateTimePtBR(dueAt)})
                                    </span>
                                  )}
                                </div>
                              </div>
                              <div className="text-right font-mono-num">
                                <div className="text-[10px] text-slate-400">Saldo Devedor</div>
                                <div className="font-bold text-rose-300 text-sm">{formatGBP(remDebt)}</div>
                              </div>
                            </div>
                            <button
                              type="button"
                              disabled={busy || !isOverdue}
                              onClick={async () => {
                                setBusy(true);
                                try {
                                  const next = await executeLoanCollateral(comp.id, req.id, sessionToken);
                                  onSnapshot(next);
                                  onNotify(`Garantia executada! "${req.collateralPropertyName}" transferido para a posse de ${comp.name}.`);
                                } catch (err) {
                                  onNotify(err instanceof Error ? err.message : 'Erro ao executar garantia.');
                                } finally {
                                  setBusy(false);
                                }
                              }}
                              className="w-full py-2 px-3 rounded-lg bg-rose-600 hover:bg-rose-500 disabled:opacity-40 text-white text-[11px] font-bold"
                            >
                              {isOverdue
                                ? 'Executar Garantia (Tomar Posse do Imóvel)'
                                : `Aguardando vencimento (${daysLeft}d restantes)`}
                            </button>
                          </div>
                        );
                      })}
                    </div>
                  )}
                </div>

                {/* Imóveis Retomados em Carteira */}
                <div className="space-y-2.5 pt-2 border-t border-white/10">
                  <div className="flex items-center justify-between gap-2">
                    <div className="text-[11px] font-bold uppercase tracking-wider text-[#d4af37]">
                      Imóveis Retomados em Posse do Banco ({bankRepossessedProps.length})
                    </div>
                    {onNavigate && (
                      <button
                        type="button"
                        onClick={() => onNavigate('more', 'properties')}
                        className="text-[11px] text-sky-300 hover:text-sky-200 font-semibold"
                      >
                        Ver no Mercado Imobiliário →
                      </button>
                    )}
                  </div>
                  {bankRepossessedProps.length === 0 ? (
                    <div className="p-3.5 rounded-xl bg-[#182C61]/85 border border-[#D4AF37]/40 text-[11px] text-slate-400">
                      Nenhum imóvel retomado por inadimplência no patrimônio deste banco.
                    </div>
                  ) : (
                    <div className="space-y-3">
                      {bankRepossessedProps.map((prop) => {
                        const saleDraft =
                          propSaleDrafts[prop.id] ??
                          (prop.salePriceGBP || prop.estimatedValueGBP || 1500);
                        const parsedSale = Number.isFinite(saleDraft) ? Math.round(saleDraft) : 0;

                        const handleBankSaleUpdate = async (nextForSale: boolean) => {
                          if (busy) return;
                          if (parsedSale < 100 || parsedSale > 50_000_000) {
                            onNotify('Informe um preço de venda válido entre £100 e £50.000.000.');
                            return;
                          }
                          setBusy(true);
                          try {
                            const next = await companyManageProperty(
                              comp.id,
                              prop.id,
                              { mode: 'sale', forSale: nextForSale, salePriceGBP: parsedSale },
                              sessionToken
                            );
                            onSnapshot(next);
                            onNotify(
                              nextForSale
                                ? `Imóvel retomado anunciado à venda por ${formatGBP(parsedSale)}!`
                                : prop.forSale
                                ? 'Imóvel retirado da venda.'
                                : `Preço de venda salvo em ${formatGBP(parsedSale)}.`
                            );
                          } catch (err) {
                            onNotify(err instanceof Error ? err.message : 'Erro ao atualizar anúncio do imóvel.');
                          } finally {
                            setBusy(false);
                          }
                        };

                        return (
                          <div
                            key={prop.id}
                            className="p-3.5 rounded-xl bg-[#182C61]/85 border border-[#d4af37]/25 space-y-2.5"
                          >
                            <div className="flex flex-wrap items-start justify-between gap-2">
                              <div>
                                <div className="text-[10px] font-bold uppercase text-amber-300">
                                  Retomado por Execução · {getNation(prop.nation).name}
                                </div>
                                <div className="font-bold text-sm text-white">{prop.propertyName}</div>
                                <div className="text-[11px] text-slate-400">
                                  {prop.location}
                                  {prop.seizedFromName ? ` · Ex-proprietário: ${prop.seizedFromName}` : ''}
                                </div>
                              </div>
                              {prop.estimatedValueGBP ? (
                                <div className="text-right font-mono-num text-[11px] text-emerald-300 font-bold">
                                  Avaliado: {formatGBP(prop.estimatedValueGBP)}
                                </div>
                              ) : null}
                            </div>

                            <div className="flex flex-wrap items-center gap-2 pt-2 border-t border-white/10">
                              <span className="text-[11px] text-slate-300 font-semibold min-w-[55px]">
                                Venda:
                              </span>
                              <div className="inline-flex items-center rounded-lg bg-[#182C61]/85 border border-[#D4AF37]/40 px-2 py-1">
                                <span className="text-[11px] font-bold text-[#d4af37] mr-1">£</span>
                                <input
                                  type="text"
                                  inputMode="numeric"
                                  value={saleDraft > 0 ? saleDraft.toLocaleString('pt-BR') : ''}
                                  placeholder="0"
                                  onChange={(e) => {
                                    const digits = e.target.value.replace(/\D/g, '');
                                    const nextNum = digits
                                      ? Math.min(50_000_000, Number.parseInt(digits, 10) || 0)
                                      : 0;
                                    setPropSaleDrafts((prev) => ({ ...prev, [prop.id]: nextNum }));
                                  }}
                                  className="w-24 bg-transparent font-mono-num text-white text-xs outline-none"
                                />
                              </div>
                              <button
                                type="button"
                                disabled={busy}
                                onClick={() => handleBankSaleUpdate(Boolean(prop.forSale))}
                                className="px-2.5 py-1.5 rounded-lg bg-indigo-600 hover:bg-indigo-500 text-white text-[11px] font-bold disabled:opacity-50"
                              >
                                {busy ? 'Processando...' : 'Salvar Preço'}
                              </button>
                              <button
                                type="button"
                                disabled={busy}
                                onClick={() => handleBankSaleUpdate(!prop.forSale)}
                                className={`px-3 py-1.5 rounded-lg text-[11px] font-bold disabled:opacity-50 ${
                                  prop.forSale
                                    ? 'bg-rose-600/85 hover:bg-rose-600 text-white'
                                    : 'bg-[#d4af37] hover:bg-[#f5d77a] text-[#0a1128]'
                                }`}
                              >
                                {busy
                                  ? 'Processando...'
                                  : prop.forSale
                                  ? 'Retirar da Venda'
                                  : 'Colocar à Venda'}
                              </button>
                              {prop.forSale && (
                                <span className="text-[10px] font-bold text-emerald-300">
                                  Anunciado por {formatGBP(prop.salePriceGBP || parsedSale)}
                                </span>
                              )}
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

        {/* ============================================================== */}
        {/* ABA A) VISÃO GERAL                                             */}
        {/* ============================================================== */}
        {sheetTab === 'visao_geral' && (
          <div className="space-y-4">
            {/* Atalhos exclusivos do setor da empresa (sem duplicar botões das abas superiores) */}
            {(() => {
              const canManageBankRates =
                isCommercialBankCompany(comp) &&
                (comp.ownerId === me.userId || comp.presidentId === me.userId || isRoyalAdmin);
              const showRealEstateBuild = isRealEstateSector(comp.sector);
              const showMediaNewsroom = comp.sector === 'media' && (isOwnerOrPartner || isRoyalAdmin) && Boolean(onNavigate);
              const showBrokerageStock = isBrokerageCompany(comp) && Boolean(onNavigate);
              const hasExclusiveShortcuts =
                showRealEstateBuild || canManageBankRates || showMediaNewsroom || showBrokerageStock;

              if (!hasExclusiveShortcuts) return null;

              return (
                <div className="rounded-2xl bg-[#182C61]/85 border border-[#d4af37]/35 p-4 space-y-3">
                  <div className="text-xs font-bold uppercase tracking-wider text-[#d4af37]">
                    Ações Rápidas da Empresa
                  </div>
                  <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
                    {showRealEstateBuild && (
                      <button
                        type="button"
                        onClick={() => toggleAction('construir_imoveis')}
                        className={gridBtnCls}
                      >
                        <div className={gridIconCls}>
                          <Home className="w-5 h-5" />
                        </div>
                        <span className="text-xs font-bold text-white leading-tight">Construir Imóveis</span>
                      </button>
                    )}

                    {canManageBankRates && (
                      <>
                        <button
                          type="button"
                          onClick={() => toggleAction('gerenciar_taxas_banco')}
                          className={gridBtnCls}
                        >
                          <div className={gridIconCls}>
                            <Percent className="w-5 h-5" />
                          </div>
                          <span className="text-xs font-bold text-white leading-tight">Gerenciar Taxas do Banco</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => toggleAction('garantias_banco')}
                          className={gridBtnCls}
                        >
                          <div className={gridIconCls}>
                            <Home className="w-5 h-5" />
                          </div>
                          <span className="text-xs font-bold text-white leading-tight">Garantias &amp; Retomados</span>
                        </button>
                      </>
                    )}

                    {showMediaNewsroom && onNavigate && (
                      <button
                        type="button"
                        onClick={() => onNavigate('comms', 'jornais')}
                        className={gridBtnCls}
                      >
                        <div className={gridIconCls}>
                          <Newspaper className="w-5 h-5" />
                        </div>
                        <span className="text-xs font-bold text-white leading-tight">Publicar na Redação</span>
                      </button>
                    )}

                    {showBrokerageStock && onNavigate && (
                      <button
                        type="button"
                        onClick={() => onNavigate('more', 'stock_exchange')}
                        className={gridBtnCls}
                      >
                        <div className={gridIconCls}>
                          <LineChart className="w-5 h-5" />
                        </div>
                        <span className="text-xs font-bold text-white leading-tight">Bolsa de Londres</span>
                      </button>
                    )}
                  </div>
                </div>
              );
            })()}

            {/* Cartão com detalhes do registro */}
            <div className="rounded-2xl bg-[#182C61]/85 border border-[#d4af37]/35 p-4 space-y-3 text-xs">
              <div className="font-display text-base font-bold text-white">Detalhes do Registro</div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div className="p-3 rounded-xl bg-[#182C61]/85 border border-[#D4AF37]/40 flex items-center gap-3">
                  <CitizenAvatar
                    avatarUrl={ownerCit?.avatarUrl}
                    avatar={ownerCit?.avatar}
                    name={comp.ownerName}
                    partyColor={ownerCit ? getParty(ownerCit.party).color : '#d4af37'}
                    sizeClass="w-10 h-10"
                  />
                  <div>
                    <div className="text-[10px] uppercase tracking-wider text-slate-400">Fundada por</div>
                    <div className="font-bold text-white text-sm">{comp.ownerName}</div>
                  </div>
                </div>

                <div className="p-3 rounded-xl bg-[#182C61]/85 border border-[#D4AF37]/40">
                  <div className="text-[10px] uppercase tracking-wider text-slate-400">Desde</div>
                  <div className="font-bold text-white text-sm font-mono-num mt-0.5">
                    {formatDateTimePtBR(comp.createdAt)}
                  </div>
                </div>

                <div className="p-3 rounded-xl bg-[#182C61]/85 border border-[#D4AF37]/40">
                  <div className="text-[10px] uppercase tracking-wider text-slate-400">Regime</div>
                  <div className="font-bold text-white text-sm mt-0.5">
                    {isOpenCapital ? 'Capital Aberto (PLC / S.A.)' : 'Capital Fechado (Ltda.)'}
                  </div>
                </div>

                <div className="p-3 rounded-xl bg-[#182C61]/85 border border-[#D4AF37]/40 flex items-center justify-between gap-2">
                  <div className="min-w-0">
                    <div className="text-[10px] uppercase tracking-wider text-slate-400">Banco da conta</div>
                    <div className="font-bold text-white text-sm truncate mt-0.5">
                      {comp.bankName || 'Conta Direta do Tesouro'}
                    </div>
                  </div>
                  {canManage && (
                    <button
                      type="button"
                      onClick={() => toggleAction('mudar_banco')}
                      className="px-2.5 py-1.5 rounded-lg bg-[#d4af37]/15 hover:bg-[#d4af37]/25 border border-[#d4af37]/45 text-[#f5d77a] text-[11px] font-bold shrink-0"
                    >
                      Mudar de banco
                    </button>
                  )}
                </div>

                <div className="sm:col-span-2 p-3 rounded-xl bg-[#182C61]/85 border border-[#D4AF37]/40 flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <div className="text-[10px] uppercase tracking-wider text-slate-400">Impostos ({nationInfo.name})</div>
                    <div className="font-bold text-white text-sm mt-0.5">
                      Alíquota efetiva: <span className="font-mono-num text-[#f5d77a]">{effectiveTaxPct}%</span>{' '}
                      <span className="text-slate-400 font-normal">
                        (Base {baseRegionalTaxPct}% {employmentDiscountPct > 0 ? `- ${employmentDiscountPct}% incentivo` : ''})
                      </span>
                    </div>
                  </div>
                  <div className="text-right font-mono-num">
                    <div className="text-[10px] text-slate-400">Total recolhido</div>
                    <div className="font-bold text-emerald-300">{formatGBP(comp.taxPaidGBP || 0)}</div>
                  </div>
                </div>
              </div>
            </div>

            {/* Operação Setorial & Venda */}
            {isStaff && (
              <div className="grid grid-cols-1 lg:grid-cols-2 gap-4 text-xs">
                <form
                  onSubmit={async (e) => {
                    e.preventDefault();
                    if (!serviceTitle.trim()) return;
                    setBusy(true);
                    try {
                      const next = await executeCompanyAction(
                        comp.id,
                        serviceTitle.trim(),
                        Number(serviceAmt) || 0,
                        sessionToken
                      );
                      onSnapshot(next);
                      setServiceTitle('');
                      onNotify('Serviço/operação faturada no caixa!');
                    } catch (err) {
                      onNotify(err instanceof Error ? err.message : 'Erro ao faturar serviço.');
                    } finally {
                      setBusy(false);
                    }
                  }}
                  className="rounded-2xl bg-[#182C61]/85 border border-[#d4af37]/35 p-4 space-y-2.5"
                >
                  <div className="flex items-center justify-between">
                    <span className="font-bold text-sm text-white">Registrar Operação do Setor</span>
                    {comp.sector === 'education' && onNavigate && (
                      <button
                        type="button"
                        onClick={() => onNavigate('more', 'education')}
                        className="text-[11px] font-bold text-[#d4af37] hover:underline"
                      >
                        Gerir Cursos em Universidades →
                      </button>
                    )}
                  </div>
                  <div className="flex gap-2">
                    <input
                      type="text"
                      value={serviceTitle}
                      onChange={(e) => setServiceTitle(e.target.value)}
                      placeholder="Descrição do atendimento ou contrato..."
                      className="flex-1 px-3 py-2 rounded-xl bg-[#182C61]/85 border border-[#D4AF37]/40 text-white"
                    />
                    <input
                      type="number"
                      min={0}
                      value={serviceAmt}
                      onChange={(e) => setServiceAmt(e.target.value)}
                      className="w-24 px-2.5 py-2 rounded-xl bg-[#182C61]/85 border border-[#D4AF37]/40 text-white font-mono-num"
                    />
                    <button
                      type="submit"
                      disabled={busy}
                      className="px-3.5 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white font-bold"
                    >
                      Faturar
                    </button>
                  </div>
                </form>

                {canManage && (
                  <div className="rounded-2xl bg-[#182C61]/85 border border-[#d4af37]/35 p-4 space-y-2.5">
                    <div className="font-bold text-sm text-white">Venda / Transferência de Controle</div>
                    {comp.forSalePriceGBP ? (
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-amber-200">
                          Anunciada por <strong className="font-mono-num">{formatGBP(comp.forSalePriceGBP)}</strong>
                        </span>
                        <button
                          type="button"
                          disabled={busy}
                          onClick={async () => {
                            setBusy(true);
                            try {
                              const next = await companySaleAction(comp.id, { action: 'unlist' }, sessionToken);
                              onSnapshot(next);
                              onNotify('Anúncio de venda removido.');
                            } catch (err) {
                              onNotify(err instanceof Error ? err.message : 'Erro ao remover anúncio.');
                            } finally {
                              setBusy(false);
                            }
                          }}
                          className="px-3 py-2 rounded-xl bg-rose-600 text-white font-bold"
                        >
                          Retirar da Venda
                        </button>
                      </div>
                    ) : (
                      <div className="flex gap-2">
                        <input
                          type="number"
                          min={500}
                          value={salePriceInput}
                          onChange={(e) => setSalePriceInput(e.target.value)}
                          placeholder="Preço £"
                          className="flex-1 px-3 py-2 rounded-xl bg-[#182C61]/85 border border-[#D4AF37]/40 text-white font-mono-num"
                        />
                        <button
                          type="button"
                          disabled={busy}
                          onClick={async () => {
                            setBusy(true);
                            try {
                              const next = await companySaleAction(
                                comp.id,
                                { action: 'list', priceGBP: Number(salePriceInput) || 15000 },
                                sessionToken
                              );
                              onSnapshot(next);
                              onNotify('Empresa anunciada à venda!');
                            } catch (err) {
                              onNotify(err instanceof Error ? err.message : 'Erro ao anunciar.');
                            } finally {
                              setBusy(false);
                            }
                          }}
                          className="px-4 py-2 rounded-xl bg-[#d4af37] text-[#0a1128] font-bold"
                        >
                          Anunciar Venda
                        </button>
                      </div>
                    )}
                  </div>
                )}
              </div>
            )}
          </div>
        )}

        {/* ============================================================== */}
        {/* ABA B) DINHEIRO                                                */}
        {/* ============================================================== */}
        {sheetTab === 'dinheiro' && (
          <div className="space-y-4">
            {/* Cartão destacando Caixa da empresa e Status Fiscal */}
            <div className="rounded-2xl bg-gradient-to-r from-[#182C61] via-[#101e44] to-[#182C61] border border-[#d4af37]/50 p-5 flex flex-wrap items-center justify-between gap-4">
              <div>
                <div className="text-xs font-bold uppercase tracking-wider text-[#d4af37]">
                  Caixa da Empresa
                </div>
                <div className="font-mono-num text-3xl sm:text-4xl font-bold text-white mt-1">
                  {formatGBP(cashGBP)}
                </div>
                <div className="text-xs text-slate-300 mt-1">
                  Banco vinculado: <strong className="text-white">{comp.bankName || 'Tesouro / Padrão'}</strong>
                  {(comp.loanDebtGBP || 0) > 0 && (
                    <span className="ml-3 text-amber-300 font-mono-num">
                      · Crédito devedor: {formatGBP(comp.loanDebtGBP || 0)}
                    </span>
                  )}
                </div>
              </div>
              <div
                className={`px-3.5 py-2 rounded-xl border text-xs font-bold flex items-center gap-2 ${
                  isFiscalRegular
                    ? 'bg-emerald-500/15 border-emerald-400/40 text-emerald-300'
                    : 'bg-rose-500/15 border-rose-400/40 text-rose-300'
                }`}
              >
                <ShieldCheck className="w-4 h-4" />
                <span>Situação Fiscal: {isFiscalRegular ? 'Regular' : 'Pendente'}</span>
              </div>
            </div>

            {/* Grade 4x2 de botões com ícones */}
            <div className="rounded-2xl bg-[#182C61]/85 border border-[#d4af37]/35 p-4">
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
                {[
                  { id: 'depositar' as const, label: 'Depositar', icon: ArrowDownLeft },
                  { id: 'transferir' as const, label: 'Transferir', icon: Send },
                  { id: 'mudar_banco' as const, label: 'Mudar de banco', icon: Landmark },
                  { id: 'emitir_nota' as const, label: 'Emitir nota', icon: FilePlus2 },
                  { id: 'notas_fiscais' as const, label: 'Notas fiscais', icon: Receipt },
                  { id: 'dividendos' as const, label: 'Distribuir lucros', icon: Coins },
                  { id: 'pedir_credito' as const, label: 'Pedir crédito', icon: Banknote },
                  { id: 'extrato' as const, label: 'Extrato', icon: FileSpreadsheet },
                ].map((btn) => {
                  const Icon = btn.icon;
                  const active = activeAction === btn.id;
                  return (
                    <button
                      key={btn.id}
                      type="button"
                      onClick={() => toggleAction(btn.id)}
                      className={`${gridBtnCls} ${active ? 'border-[#d4af37] bg-[#17254a]' : ''}`}
                    >
                      <div className={gridIconCls}>
                        <Icon className="w-5 h-5" />
                      </div>
                      <span className="text-xs font-bold text-white leading-tight">{btn.label}</span>
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Tabela resumo de impostos regionais e faturamento (30 dias) */}
            <div className="rounded-2xl bg-[#182C61]/85 border border-[#d4af37]/35 p-4 space-y-3 text-xs">
              <div className="font-display text-base font-bold text-white">
                Impostos Regionais & Faturamento (Últimos 30 dias)
              </div>
              <div className="overflow-x-auto">
                <table className="w-full text-left border-collapse">
                  <thead>
                    <tr className="border-b border-[#d4af37]/30 text-[11px] uppercase tracking-wider text-[#d4af37]">
                      <th className="py-2 pr-3">Indicador</th>
                      <th className="py-2 pr-3">Detalhe / Base</th>
                      <th className="py-2 text-right">Valor</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-white/10 text-slate-200">
                    <tr>
                      <td className="py-2.5 pr-3 font-semibold text-white">Alíquota Regional ({nationInfo.name})</td>
                      <td className="py-2.5 pr-3 text-slate-400">
                        Base {baseRegionalTaxPct}% · Incentivo emprego -{employmentDiscountPct}%
                      </td>
                      <td className="py-2.5 text-right font-mono-num font-bold text-[#f5d77a]">{effectiveTaxPct}%</td>
                    </tr>
                    <tr>
                      <td className="py-2.5 pr-3 font-semibold text-white">Impostos Recolhidos</td>
                      <td className="py-2.5 pr-3 text-slate-400">{invoicesList.length} nota(s) emitida(s)</td>
                      <td className="py-2.5 text-right font-mono-num font-bold text-amber-200">
                        {formatGBP(comp.taxPaidGBP || 0)}
                      </td>
                    </tr>
                    <tr>
                      <td className="py-2.5 pr-3 font-semibold text-white">Faturamento com nota (30 dias)</td>
                      <td className="py-2.5 pr-3 text-slate-400">Receitas oficializadas com NF</td>
                      <td className="py-2.5 text-right font-mono-num font-bold text-emerald-300">
                        {formatGBP(invoiced30d)}
                      </td>
                    </tr>
                    <tr>
                      <td className="py-2.5 pr-3 font-semibold text-white">Faturamento sem nota (30 dias)</td>
                      <td className="py-2.5 pr-3 text-slate-400">Operações diretas do setor</td>
                      <td className="py-2.5 text-right font-mono-num font-bold text-sky-300">
                        {formatGBP(uninvoiced30d)}
                      </td>
                    </tr>
                    <tr className="bg-white/[0.03]">
                      <td className="py-2.5 pr-3 font-bold text-white">Faturamento Total (30 dias)</td>
                      <td className="py-2.5 pr-3 text-slate-400">Consolidado com e sem nota</td>
                      <td className="py-2.5 text-right font-mono-num font-bold text-[#f5d77a]">
                        {formatGBP(invoiced30d + uninvoiced30d)}
                      </td>
                    </tr>
                  </tbody>
                </table>
              </div>
            </div>
          </div>
        )}

        {/* ============================================================== */}
        {/* ABA C) EQUIPE                                                  */}
        {/* ============================================================== */}
        {sheetTab === 'equipe' && (
          <div className="space-y-4">
            {/* Grade de botões: Contratar, Criar cargo, Pagar equipe */}
            <div className="rounded-2xl bg-[#182C61]/85 border border-[#d4af37]/35 p-4">
              <div className="grid grid-cols-3 gap-2.5">
                <button
                  type="button"
                  onClick={() => toggleAction('contratar')}
                  className={`${gridBtnCls} ${activeAction === 'contratar' ? 'border-[#d4af37] bg-[#17254a]' : ''}`}
                >
                  <div className={gridIconCls}>
                    <UserPlus className="w-5 h-5" />
                  </div>
                  <span className="text-xs font-bold text-white">Contratar</span>
                </button>

                <button
                  type="button"
                  onClick={() => toggleAction('criar_cargo')}
                  className={`${gridBtnCls} ${activeAction === 'criar_cargo' ? 'border-[#d4af37] bg-[#17254a]' : ''}`}
                >
                  <div className={gridIconCls}>
                    <Briefcase className="w-5 h-5" />
                  </div>
                  <span className="text-xs font-bold text-white">Criar cargo</span>
                </button>

                <button
                  type="button"
                  disabled={busy || (comp.employees || []).length === 0}
                  onClick={async () => {
                    setBusy(true);
                    try {
                      const next = await manageCompanyEmployee(comp.id, { action: 'payroll' }, sessionToken);
                      onSnapshot(next);
                      onNotify(`Folha paga (${formatGBP(totalPayrollCost)}) para ${empCount} colaborador(es)!`);
                    } catch (err) {
                      onNotify(err instanceof Error ? err.message : 'Erro ao pagar equipe.');
                    } finally {
                      setBusy(false);
                    }
                  }}
                  className={`${gridBtnCls} disabled:opacity-50`}
                >
                  <div className={gridIconCls}>
                    <Banknote className="w-5 h-5" />
                  </div>
                  <span className="text-xs font-bold text-white">Pagar equipe</span>
                </button>
              </div>
            </div>

            {activeAction === 'contratar' && (
              <form
                onSubmit={async (e) => {
                  e.preventDefault();
                  const uid = hireUid || hireCandidates[0]?.userId;
                  if (!uid) return;
                  setBusy(true);
                  try {
                    const next = await manageCompanyEmployee(
                      comp.id,
                      { action: 'hire', userId: uid, role: hireRole || 'Analista', salaryGBP: Number(hireSalary) || 100 },
                      sessionToken
                    );
                    onSnapshot(next);
                    setActiveAction(null);
                    onNotify('Colaborador contratado com sucesso!');
                  } catch (err) {
                    onNotify(err instanceof Error ? err.message : 'Erro na contratação.');
                  } finally {
                    setBusy(false);
                  }
                }}
                className="rounded-2xl bg-[#182C61]/85 border border-[#d4af37]/55 p-4 space-y-3 text-xs"
              >
                <div className="flex items-center justify-between">
                  <div className="font-bold text-sm text-[#f5d77a]">Contratar Colaborador</div>
                  <button type="button" onClick={() => setActiveAction(null)} className="text-slate-400 hover:text-white">
                    Fechar
                  </button>
                </div>
                {(comp.customRoles || []).length > 0 && (
                  <div className="flex flex-wrap gap-1.5">
                    {(comp.customRoles || []).map((r) => (
                      <button
                        key={r.id}
                        type="button"
                        onClick={() => {
                          setHireRole(r.title);
                          setHireSalary(String(r.defaultSalaryGBP));
                        }}
                        className="px-2.5 py-1 rounded-lg bg-[#182C61]/85 border border-[#d4af37]/35 text-[#f5d77a] text-[11px] font-semibold hover:bg-[#17254a]"
                      >
                        {r.title} ({formatGBP(r.defaultSalaryGBP)})
                      </button>
                    ))}
                  </div>
                )}
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                  <select
                    value={hireUid || hireCandidates[0]?.userId || ''}
                    onChange={(e) => setHireUid(e.target.value)}
                    className="px-3 py-2 rounded-xl bg-[#182C61]/85 border border-[#D4AF37]/40 text-white"
                  >
                    {hireCandidates.map((ct) => (
                      <option key={ct.userId} value={ct.userId}>
                        {ct.politicalName}
                      </option>
                    ))}
                  </select>
                  <input
                    type="text"
                    value={hireRole}
                    onChange={(e) => setHireRole(e.target.value)}
                    placeholder="Cargo"
                    className="px-3 py-2 rounded-xl bg-[#182C61]/85 border border-[#D4AF37]/40 text-white"
                  />
                  <div className="flex gap-2">
                    <input
                      type="number"
                      min={10}
                      value={hireSalary}
                      onChange={(e) => setHireSalary(e.target.value)}
                      placeholder="£/mês"
                      className="w-24 px-2.5 py-2 rounded-xl bg-[#182C61]/85 border border-[#D4AF37]/40 text-white font-mono-num"
                    />
                    <button
                      type="submit"
                      disabled={busy || hireCandidates.length === 0}
                      className="flex-1 px-3 py-2 rounded-xl bg-[#d4af37] text-[#0a1128] font-bold disabled:opacity-45"
                    >
                      Contratar
                    </button>
                  </div>
                </div>
                {comp.sector === 'law_firm' && (
                  <p className="text-[11px] text-amber-200/90">
                    Regra da Ordem dos Advogados: somente profissionais com Carteira da Ordem ativa podem integrar Escritórios de Advocacia.
                  </p>
                )}
              </form>
            )}

            {activeAction === 'criar_cargo' && (
              <form
                onSubmit={async (e) => {
                  e.preventDefault();
                  setBusy(true);
                  try {
                    const next = await companyCreateRole(
                      comp.id,
                      { title: newRoleTitle, defaultSalaryGBP: Number(newRoleSalary) || 200 },
                      sessionToken
                    );
                    onSnapshot(next);
                    setNewRoleTitle('');
                    setActiveAction(null);
                    onNotify('Cargo corporativo criado e pronto para contratação!');
                  } catch (err) {
                    onNotify(err instanceof Error ? err.message : 'Erro ao criar cargo.');
                  } finally {
                    setBusy(false);
                  }
                }}
                className="rounded-2xl bg-[#182C61]/85 border border-[#d4af37]/55 p-4 space-y-3 text-xs"
              >
                <div className="flex items-center justify-between">
                  <div className="font-bold text-sm text-[#f5d77a]">Criar Novo Cargo na Empresa</div>
                  <button type="button" onClick={() => setActiveAction(null)} className="text-slate-400 hover:text-white">
                    Fechar
                  </button>
                </div>
                <div className="flex flex-wrap gap-2">
                  <input
                    type="text"
                    required
                    value={newRoleTitle}
                    onChange={(e) => setNewRoleTitle(e.target.value)}
                    placeholder="Ex: Diretor Financeiro, Redator-Chefe, Gerente..."
                    className="flex-1 min-w-[180px] px-3 py-2 rounded-xl bg-[#182C61]/85 border border-[#D4AF37]/40 text-white"
                  />
                  <input
                    type="number"
                    min={10}
                    required
                    value={newRoleSalary}
                    onChange={(e) => setNewRoleSalary(e.target.value)}
                    placeholder="Salário £/mês"
                    className="w-32 px-3 py-2 rounded-xl bg-[#182C61]/85 border border-[#D4AF37]/40 text-white font-mono-num"
                  />
                  <button
                    type="submit"
                    disabled={busy}
                    className="px-4 py-2 rounded-xl bg-[#d4af37] text-[#0a1128] font-bold"
                  >
                    Salvar Cargo
                  </button>
                </div>
              </form>
            )}

            {/* Barra de progresso Incentivo ao emprego */}
            <div className="rounded-2xl bg-[#182C61]/85 border border-[#d4af37]/35 p-4 space-y-2 text-xs">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="font-bold text-white flex items-center gap-2">
                  <Percent className="w-4 h-4 text-[#d4af37]" />
                  <span>Incentivo ao emprego</span>
                </div>
                <span className="font-mono-num font-bold text-emerald-300">
                  {employmentDiscountPct}% de desconto nos impostos (máx. 20%)
                </span>
              </div>
              <div className="w-full h-2.5 rounded-full bg-[#182C61]/85 border border-[#D4AF37]/40 overflow-hidden">
                <div
                  className="h-full bg-gradient-to-r from-[#d4af37] to-emerald-400 transition-all"
                  style={{ width: `${(employmentDiscountPct / 20) * 100}%` }}
                />
              </div>
              <div className="text-[11px] text-slate-400">
                {empCount} funcionário(s) contratado(s) · Cada contratação reduz 2% na alíquota regional de impostos (até 10 colaboradores).
              </div>
            </div>

            {/* Lista PESSOAS */}
            <div className="rounded-2xl bg-[#182C61]/85 border border-[#d4af37]/35 p-4 space-y-3 text-xs">
              <div className="flex items-center justify-between">
                <span className="font-bold uppercase tracking-wider text-[#d4af37]">
                  PESSOAS ({1 + empCount})
                </span>
                {empCount > 0 && (
                  <span className="font-mono-num text-slate-300">
                    Folha mensal: <strong className="text-white">{formatGBP(totalPayrollCost)}</strong>
                  </span>
                )}
              </div>

              <div className="space-y-2">
                {/* Dono / Fundador */}
                <div className="p-3 rounded-xl bg-[#182C61]/85 border border-[#D4AF37]/40 flex items-center justify-between gap-3">
                  <div className="flex items-center gap-3 min-w-0">
                    <CitizenAvatar
                      avatarUrl={ownerCit?.avatarUrl}
                      avatar={ownerCit?.avatar}
                      name={comp.ownerName}
                      partyColor={ownerCit ? getParty(ownerCit.party).color : '#d4af37'}
                      sizeClass="w-10 h-10"
                    />
                    <div className="min-w-0">
                      <div className="font-bold text-white truncate">{comp.ownerName}</div>
                      <div className="text-[11px] text-[#f5d77a] font-semibold">
                        Proprietário(a) / Fundador(a)
                      </div>
                    </div>
                  </div>
                  <span className="px-2.5 py-1 rounded-lg bg-[#d4af37]/15 text-[#f5d77a] font-bold text-[11px]">
                    Controle
                  </span>
                </div>

                {/* Funcionários */}
                {(comp.employees || []).map((emp) => {
                  const empCit = citizens.find((x) => x.userId === emp.userId);
                  return (
                    <div
                      key={emp.userId}
                      className="p-3 rounded-xl bg-[#182C61]/85 border border-[#D4AF37]/40 flex items-center justify-between gap-3"
                    >
                      <div className="flex items-center gap-3 min-w-0">
                        <CitizenAvatar
                          avatarUrl={empCit?.avatarUrl}
                          avatar={empCit?.avatar}
                          name={emp.nome}
                          partyColor={empCit ? getParty(empCit.party).color : '#38bdf8'}
                          sizeClass="w-10 h-10"
                        />
                        <div className="min-w-0">
                          <div className="font-bold text-white truncate">{emp.nome}</div>
                          <div className="text-[11px] text-sky-300 font-medium">{emp.role}</div>
                        </div>
                      </div>
                      <div className="flex items-center gap-3 shrink-0">
                        <span className="font-mono-num font-bold text-emerald-300">
                          {formatGBP(emp.salaryGBP)}/mês
                        </span>
                        {canManage && (
                          <button
                            type="button"
                            disabled={busy}
                            onClick={async () => {
                              setBusy(true);
                              try {
                                const next = await manageCompanyEmployee(
                                  comp.id,
                                  { action: 'fire', userId: emp.userId },
                                  sessionToken
                                );
                                onSnapshot(next);
                                onNotify(`${emp.nome} desligado(a).`);
                              } catch (err) {
                                onNotify(err instanceof Error ? err.message : 'Erro ao desligar.');
                              } finally {
                                setBusy(false);
                              }
                            }}
                            className="text-rose-300 hover:underline text-[11px] font-bold"
                          >
                            Desligar
                          </button>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          </div>
        )}

        {/* ============================================================== */}
        {/* ABA D) AÇÕES (BOLSA / IPO)                                     */}
        {/* ============================================================== */}
        {sheetTab === 'acoes' && (
          <div className="space-y-4">
            {!isOpenCapital ? (
              <div className="rounded-2xl bg-[#182C61]/85 border border-[#d4af37]/45 p-5 space-y-4 text-xs">
                <div className="flex flex-wrap items-start justify-between gap-4">
                  <div className="flex items-start gap-3">
                    <div className="w-11 h-11 rounded-xl bg-amber-500/15 border border-[#d4af37]/45 flex items-center justify-center text-[#d4af37] shrink-0">
                      <Lock className="w-5 h-5" />
                    </div>
                    <div className="space-y-1 max-w-xl">
                      <h3 className="font-display text-lg font-bold text-white">
                        Empresa em Capital Fechado
                      </h3>
                      <p className="text-slate-300 leading-relaxed">
                        Esta companhia foi constituída como <strong>Capital Fechado</strong> e ainda não está listada na{' '}
                        <strong>Bolsa de Valores de Londres</strong>. Negociações públicas de ações ficam bloqueadas até que o proprietário realize a abertura de capital.
                      </p>
                    </div>
                  </div>
                  {canManage && (
                    <button
                      type="button"
                      onClick={() => toggleAction('abrir_ipo')}
                      className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-[#d4af37] hover:bg-[#f5d77a] text-[#0a1128] text-xs font-bold shadow-sm transition-colors shrink-0"
                    >
                      <LineChart className="w-4 h-4" />
                      <span>Abrir Capital na Bolsa (IPO)</span>
                    </button>
                  )}
                </div>

                {canManage && activeAction === 'abrir_ipo' && (
                  <form
                    onSubmit={async (e) => {
                      e.preventDefault();
                      setBusy(true);
                      try {
                        const next = await launchCompanyIPO(
                          comp.id,
                          {
                            ticker: ipoTicker,
                            totalShares: Number(ipoTotal),
                            initialPriceGBP: Number(ipoPrice),
                            sharesForSale: Number(ipoSale),
                          },
                          sessionToken
                        );
                        onSnapshot(next);
                        setActiveAction(null);
                        onNotify('IPO concluído! A empresa agora é Capital Aberto (PLC) na Bolsa de Londres.');
                      } catch (err) {
                        onNotify(err instanceof Error ? err.message : 'Erro ao abrir capital (IPO).');
                      } finally {
                        setBusy(false);
                      }
                    }}
                    className="p-4 rounded-2xl bg-[#182C61]/85 border border-[#d4af37]/45 space-y-3"
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <span className="font-bold text-sm text-[#f5d77a]">
                        Configurar Abertura de Capital (IPO)
                      </span>
                      <div className="flex items-center gap-3">
                        <span className="font-mono-num text-[11px] text-slate-300">
                          Teto pelo caixa: <strong className="text-emerald-300">{formatGBP(tetoLastroGBP)}</strong>
                        </span>
                        <button
                          type="button"
                          onClick={() => setActiveAction(null)}
                          className="text-slate-400 hover:text-white"
                        >
                          Fechar
                        </button>
                      </div>
                    </div>

                    <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
                      <div>
                        <label className="block text-[10px] uppercase text-slate-400 mb-1">Ticker</label>
                        <input
                          type="text"
                          required
                          maxLength={6}
                          value={ipoTicker}
                          onChange={(e) => setIpoTicker(e.target.value.toUpperCase())}
                          placeholder="EX: WIN"
                          className="w-full px-3 py-2 rounded-xl bg-[#182C61]/85 border border-[#D4AF37]/40 text-white font-mono-num font-bold"
                        />
                      </div>
                      <div>
                        <label className="block text-[10px] uppercase text-slate-400 mb-1">Total de Ações</label>
                        <input
                          type="number"
                          required
                          min={10}
                          value={ipoTotal}
                          onChange={(e) => setIpoTotal(e.target.value)}
                          className="w-full px-3 py-2 rounded-xl bg-[#182C61]/85 border border-[#D4AF37]/40 text-white font-mono-num"
                        />
                      </div>
                      <div>
                        <label className="block text-[10px] uppercase text-slate-400 mb-1">Preço Inicial (£)</label>
                        <input
                          type="number"
                          required
                          min={1}
                          step="0.5"
                          value={ipoPrice}
                          onChange={(e) => setIpoPrice(e.target.value)}
                          className="w-full px-3 py-2 rounded-xl bg-[#182C61]/85 border border-[#D4AF37]/40 text-white font-mono-num"
                        />
                      </div>
                      <div>
                        <label className="block text-[10px] uppercase text-slate-400 mb-1">Lote Inicial à Venda</label>
                        <input
                          type="number"
                          required
                          min={1}
                          value={ipoSale}
                          onChange={(e) => setIpoSale(e.target.value)}
                          className="w-full px-3 py-2 rounded-xl bg-[#182C61]/85 border border-[#D4AF37]/40 text-white font-mono-num"
                        />
                      </div>
                    </div>

                    <div className="text-[11px] text-slate-400">
                      Emissão inicial prevista:{' '}
                      <strong className="font-mono-num text-white">
                        {formatGBP(Math.round((Number(ipoTotal) || 0) * (Number(ipoPrice) || 0)))}
                      </strong>{' '}
                      (deve respeitar o lastro máximo de {formatGBP(tetoLastroGBP)} com base no caixa).
                    </div>

                    <button
                      type="submit"
                      disabled={busy}
                      className="w-full py-2.5 rounded-xl bg-[#d4af37] hover:bg-[#f5d77a] text-[#0a1128] text-xs font-bold shadow-sm transition-colors"
                    >
                      Confirmar Abertura de Capital (IPO)
                    </button>
                  </form>
                )}
              </div>
            ) : (
              <>
                {/* Preço na Bolsa + Valor de mercado */}
                <div className="rounded-2xl bg-[#182C61]/85 border border-[#d4af37]/45 p-5 grid grid-cols-1 md:grid-cols-12 gap-4 items-center">
                  <div className="md:col-span-7 space-y-2">
                    <div className="flex items-center gap-2">
                      <span className="px-2.5 py-0.5 rounded bg-[#d4af37] text-[#0a1128] font-mono-num text-xs font-bold">
                        {comp.ticker || comp.companyNumber}
                      </span>
                      <span className="text-xs text-emerald-300 font-bold">Listada na Bolsa de Londres</span>
                    </div>
                    <div className="flex items-baseline gap-3">
                      <span className="font-mono-num text-3xl font-bold text-white">{formatGBP(currentPrice)}</span>
                      <span
                        className={`inline-flex items-center gap-1 text-xs font-mono-num font-bold ${
                          priceDiffPct >= 0 ? 'text-emerald-300' : 'text-rose-300'
                        }`}
                      >
                        {priceDiffPct >= 0 ? <TrendingUp className="w-3.5 h-3.5" /> : <TrendingDown className="w-3.5 h-3.5" />}
                        {priceDiffPct >= 0 ? `+${priceDiffPct}%` : `${priceDiffPct}%`}
                      </span>
                    </div>
                    <div className="flex flex-wrap gap-4 text-xs text-slate-300 font-mono-num">
                      <span>À venda: <strong className="text-white">{comp.availableShares}</strong></span>
                      <span>Total: <strong className="text-white">{comp.totalShares}</strong></span>
                      <span>Valor de mercado: <strong className="text-[#f5d77a]">{formatGBP(emAcoesGBP)}</strong></span>
                    </div>
                  </div>
                  <div className="md:col-span-5">
                    <SparkLine points={history} />
                  </div>
                </div>

                {/* Botões de ação de Ações */}
                <div className="rounded-2xl bg-[#182C61]/85 border border-[#d4af37]/35 p-4">
                  <div className="grid grid-cols-2 sm:grid-cols-5 gap-2.5">
                    <button
                      type="button"
                      onClick={() => toggleAction('negociar_bolsa')}
                      className={gridBtnCls}
                    >
                      <div className={gridIconCls}><ArrowLeftRight className="w-5 h-5" /></div>
                      <span className="text-xs font-bold text-white">Negociar na Bolsa</span>
                    </button>

                    {canManage && (
                      <>
                        <button
                          type="button"
                          onClick={() => toggleAction('acoes_venda')}
                          className={gridBtnCls}
                        >
                          <div className={gridIconCls}><Store className="w-5 h-5" /></div>
                          <span className="text-xs font-bold text-white">Ações à venda</span>
                        </button>

                        <button
                          type="button"
                          onClick={() => toggleAction('emitir_acoes')}
                          className={gridBtnCls}
                        >
                          <div className={gridIconCls}><Plus className="w-5 h-5" /></div>
                          <span className="text-xs font-bold text-white">Emitir ações</span>
                        </button>

                        <button
                          type="button"
                          onClick={() => toggleAction('recomprar_acoes')}
                          className={gridBtnCls}
                        >
                          <div className={gridIconCls}><Repeat className="w-5 h-5" /></div>
                          <span className="text-xs font-bold text-white">Recomprar ações</span>
                        </button>

                        <button
                          type="button"
                          onClick={() => toggleAction('dividendos')}
                          className={gridBtnCls}
                        >
                          <div className={gridIconCls}><Coins className="w-5 h-5" /></div>
                          <span className="text-xs font-bold text-white">Dividendos</span>
                        </button>
                      </>
                    )}
                  </div>
                </div>

                {/* Inline Stock Action Forms */}
                {activeAction === 'negociar_bolsa' && (
                  <div className="rounded-2xl bg-[#182C61]/85 border border-[#d4af37]/55 p-4 space-y-3 text-xs">
                    <div className="flex items-center justify-between">
                      <span className="font-bold text-sm text-[#f5d77a]">
                        Negociar Ações · {comp.ticker || comp.companyNumber}
                      </span>
                      <div className="flex items-center gap-3">
                        {onNavigate && (
                          <button
                            type="button"
                            onClick={() => onNavigate('more', 'stock_exchange')}
                            className="text-[#d4af37] hover:underline font-bold"
                          >
                            Ir para Bolsa de Londres →
                          </button>
                        )}
                        <button type="button" onClick={() => setActiveAction(null)} className="text-slate-400 hover:text-white">
                          Fechar
                        </button>
                      </div>
                    </div>
                    <div className="flex flex-wrap items-center gap-2">
                      <button
                        type="button"
                        onClick={() => setTradeSide('buy')}
                        className={`px-3 py-1.5 rounded-lg font-bold ${
                          tradeSide === 'buy' ? 'bg-emerald-600 text-white' : 'bg-[#182C61]/85 text-slate-300'
                        }`}
                      >
                        Comprar
                      </button>
                      <button
                        type="button"
                        onClick={() => setTradeSide('sell')}
                        className={`px-3 py-1.5 rounded-lg font-bold ${
                          tradeSide === 'sell' ? 'bg-rose-600 text-white' : 'bg-[#182C61]/85 text-slate-300'
                        }`}
                      >
                        Vender (suas: {comp.shareholders?.[me.userId] || 0})
                      </button>
                      <input
                        type="number"
                        min={1}
                        value={tradeShares}
                        onChange={(e) => setTradeShares(e.target.value)}
                        className="w-24 px-3 py-1.5 rounded-lg bg-[#182C61]/85 border border-[#D4AF37]/40 text-white font-mono-num"
                      />
                      <button
                        type="button"
                        disabled={busy}
                        onClick={async () => {
                          setBusy(true);
                          try {
                            const next = await tradeStock(comp.id, tradeSide, Number(tradeShares), sessionToken);
                            onSnapshot(next);
                            onNotify(
                              tradeSide === 'buy'
                                ? `Compra de ${tradeShares} ação(ões) concluída!`
                                : `Venda de ${tradeShares} ação(ões) concluída!`
                            );
                          } catch (err) {
                            onNotify(err instanceof Error ? err.message : 'Erro na negociação.');
                          } finally {
                            setBusy(false);
                          }
                        }}
                        className="px-4 py-1.5 rounded-lg bg-[#d4af37] text-[#0a1128] font-bold"
                      >
                        Executar ({formatGBP(Math.round((Number(tradeShares) || 0) * currentPrice))})
                      </button>
                    </div>
                  </div>
                )}

                {activeAction === 'acoes_venda' && (
                  <div className="rounded-2xl bg-[#182C61]/85 border border-[#d4af37]/55 p-4 space-y-2.5 text-xs">
                    <div className="font-bold text-sm text-[#f5d77a]">Atualizar Lote de Ações à Venda</div>
                    <div className="flex gap-2">
                      <input
                        type="number"
                        min={0}
                        max={comp.totalShares}
                        value={sharesOfferInput}
                        onChange={(e) => setSharesOfferInput(e.target.value)}
                        className="w-32 px-3 py-2 rounded-xl bg-[#182C61]/85 border border-[#D4AF37]/40 text-white font-mono-num"
                      />
                      <button
                        type="button"
                        disabled={busy}
                        onClick={async () => {
                          setBusy(true);
                          try {
                            const next = await updateCompanySharesOffer(comp.id, Number(sharesOfferInput), sessionToken);
                            onSnapshot(next);
                            setActiveAction(null);
                            onNotify('Oferta de ações atualizada na Bolsa!');
                          } catch (err) {
                            onNotify(err instanceof Error ? err.message : 'Erro ao atualizar oferta.');
                          } finally {
                            setBusy(false);
                          }
                        }}
                        className="px-4 py-2 rounded-xl bg-[#d4af37] text-[#0a1128] font-bold"
                      >
                        Salvar Oferta
                      </button>
                    </div>
                  </div>
                )}

                {(activeAction === 'emitir_acoes' || activeAction === 'recomprar_acoes') && (
                  <div className="rounded-2xl bg-[#182C61]/85 border border-[#d4af37]/55 p-4 space-y-2.5 text-xs">
                    <div className="flex items-center justify-between">
                      <span className="font-bold text-sm text-[#f5d77a]">
                        {activeAction === 'emitir_acoes' ? 'Emitir Novas Ações no Mercado' : 'Recomprar Ações do Mercado'}
                      </span>
                      <button type="button" onClick={() => setActiveAction(null)} className="text-slate-400 hover:text-white">
                        Fechar
                      </button>
                    </div>
                    <div className="flex gap-2">
                      <input
                        type="number"
                        min={1}
                        value={stockManageQty}
                        onChange={(e) => setStockManageQty(e.target.value)}
                        placeholder="Quantidade de ações"
                        className="w-36 px-3 py-2 rounded-xl bg-[#182C61]/85 border border-[#D4AF37]/40 text-white font-mono-num"
                      />
                      <button
                        type="button"
                        disabled={busy}
                        onClick={async () => {
                          setBusy(true);
                          try {
                            const act = activeAction === 'emitir_acoes' ? 'issue' : 'buyback';
                            const next = await companyStockManage(
                              comp.id,
                              { action: act, shares: Number(stockManageQty) },
                              sessionToken
                            );
                            onSnapshot(next);
                            setActiveAction(null);
                            onNotify(
                              act === 'issue' ? 'Novas ações emitidas no mercado!' : 'Ações recompradas com caixa!'
                            );
                          } catch (err) {
                            onNotify(err instanceof Error ? err.message : 'Erro na operação acionária.');
                          } finally {
                            setBusy(false);
                          }
                        }}
                        className="px-4 py-2 rounded-xl bg-[#d4af37] text-[#0a1128] font-bold"
                      >
                        {activeAction === 'emitir_acoes' ? 'Confirmar Emissão' : 'Confirmar Recompra'}
                      </button>
                    </div>
                  </div>
                )}

                {/* Cartão Lastro do capital */}
                <div className="rounded-2xl bg-[#182C61]/85 border border-[#d4af37]/35 p-4 space-y-3 text-xs">
                  <div className="flex items-center justify-between">
                    <span className="font-display text-base font-bold text-white">Lastro do capital</span>
                    <span className="font-mono-num text-[#f5d77a] font-bold">{lastroPct}% utilizado</span>
                  </div>
                  <div className="grid grid-cols-3 gap-2.5">
                    <div className="p-3 rounded-xl bg-[#182C61]/85 border border-[#D4AF37]/40">
                      <div className="text-[10px] uppercase text-slate-400">Caixa</div>
                      <div className="font-mono-num text-sm font-bold text-emerald-300 mt-0.5">{formatGBP(cashGBP)}</div>
                    </div>
                    <div className="p-3 rounded-xl bg-[#182C61]/85 border border-[#D4AF37]/40">
                      <div className="text-[10px] uppercase text-slate-400">Teto</div>
                      <div className="font-mono-num text-sm font-bold text-[#f5d77a] mt-0.5">{formatGBP(tetoLastroGBP)}</div>
                    </div>
                    <div className="p-3 rounded-xl bg-[#182C61]/85 border border-[#D4AF37]/40">
                      <div className="text-[10px] uppercase text-slate-400">Em ações</div>
                      <div className="font-mono-num text-sm font-bold text-white mt-0.5">{formatGBP(emAcoesGBP)}</div>
                    </div>
                  </div>
                  <div className="w-full h-2.5 rounded-full bg-[#182C61]/85 border border-[#D4AF37]/40 overflow-hidden">
                    <div
                      className="h-full bg-gradient-to-r from-[#d4af37] to-sky-400 transition-all"
                      style={{ width: `${lastroPct}%` }}
                    />
                  </div>
                </div>

                {/* Tabela Acionistas e negociações */}
                <div className="rounded-2xl bg-[#182C61]/85 border border-[#d4af37]/35 p-4 space-y-3 text-xs">
                  <div className="font-display text-base font-bold text-white">Acionistas e negociações</div>
                  <div className="overflow-x-auto">
                    <table className="w-full text-left border-collapse">
                      <thead>
                        <tr className="border-b border-[#d4af37]/30 text-[11px] uppercase tracking-wider text-[#d4af37]">
                          <th className="py-2 pr-3">Acionista</th>
                          <th className="py-2 pr-3 text-right">Ações</th>
                          <th className="py-2 pr-3 text-right">%</th>
                          <th className="py-2 text-right">Custo Médio</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-white/10">
                        {shareholderRows.map((row) => (
                          <tr key={row.uid}>
                            <td className="py-2.5 pr-3">
                              <div className="flex items-center gap-2">
                                <CitizenAvatar
                                  avatarUrl={row.citizen?.avatarUrl}
                                  avatar={row.citizen?.avatar}
                                  name={row.name}
                                  partyColor={row.citizen ? getParty(row.citizen.party).color : '#d4af37'}
                                  sizeClass="w-7 h-7"
                                />
                                <span className="font-semibold text-white">{row.name}</span>
                              </div>
                            </td>
                            <td className="py-2.5 pr-3 text-right font-mono-num text-white">{row.shares}</td>
                            <td className="py-2.5 pr-3 text-right font-mono-num text-[#f5d77a] font-bold">{row.pct}%</td>
                            <td className="py-2.5 text-right font-mono-num text-slate-300">{formatGBP(row.avgCost)}</td>
                          </tr>
                        ))}
                        {comp.availableShares > 0 && (
                          <tr className="bg-white/[0.02]">
                            <td className="py-2.5 pr-3 text-slate-300 italic">Tesouraria / Oferta Pública (LSE)</td>
                            <td className="py-2.5 pr-3 text-right font-mono-num text-emerald-300">{comp.availableShares}</td>
                            <td className="py-2.5 pr-3 text-right font-mono-num text-emerald-300">
                              {comp.totalShares > 0 ? Math.round((comp.availableShares / comp.totalShares) * 1000) / 10 : 0}%
                            </td>
                            <td className="py-2.5 text-right font-mono-num text-slate-400">{formatGBP(currentPrice)}</td>
                          </tr>
                        )}
                      </tbody>
                    </table>
                  </div>
                </div>
              </>
            )}
          </div>
        )}

        {/* ============================================================== */}
        {/* ABA E) SÓCIOS                                                  */}
        {/* ============================================================== */}
        {sheetTab === 'socios' && (
          <div className="space-y-4">
            {/* Campo CRN com botão Copiar */}
            <div className="rounded-2xl bg-[#182C61]/85 border border-[#d4af37]/35 p-4 flex flex-wrap items-center justify-between gap-3 text-xs">
              <div>
                <div className="text-[10px] font-bold uppercase tracking-wider text-slate-400">
                  Registro Oficial (CRN)
                </div>
                <div className="font-mono-num text-lg font-bold text-[#f5d77a] mt-0.5">
                  {comp.companyNumber}
                </div>
              </div>
              <button
                type="button"
                onClick={() => {
                  navigator.clipboard?.writeText(comp.companyNumber).catch(() => {});
                  setCopiedCrn(true);
                  onNotify(`CRN ${comp.companyNumber} copiado!`);
                  setTimeout(() => setCopiedCrn(false), 2000);
                }}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-[#182C61]/85 hover:bg-[#17254a] border border-[#d4af37]/50 text-[#f5d77a] font-bold"
              >
                {copiedCrn ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
                <span>{copiedCrn ? 'Copiado' : 'Copiar'}</span>
              </button>
            </div>

            {/* Cartão Quadro Societário */}
            <div className="rounded-2xl bg-[#182C61]/85 border border-[#d4af37]/35 p-4 space-y-4 text-xs">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <div className="font-display text-base font-bold text-white">Quadro Societário</div>
                  <div className="text-[11px] text-slate-400">Distribuição societária integral (100%)</div>
                </div>
                {canManage && (
                  <button
                    type="button"
                    onClick={() => toggleAction('adicionar_socio')}
                    className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-[#d4af37] hover:bg-[#f5d77a] text-[#0a1128] font-bold"
                  >
                    <span>+ Adicionar sócio do CRN</span>
                  </button>
                )}
              </div>

              {/* Barra de distribuição 100% */}
              <div className="space-y-1.5">
                <div className="w-full h-3.5 rounded-full bg-[#182C61]/85 border border-[#D4AF37]/40 overflow-hidden flex">
                  {partnersList.map((p, idx) => {
                    const colors = ['bg-[#d4af37]', 'bg-sky-500', 'bg-emerald-500', 'bg-indigo-500', 'bg-rose-500'];
                    return (
                      <div
                        key={p.userId}
                        title={`${p.name}: ${p.percentage}%`}
                        className={`${colors[idx % colors.length]} h-full transition-all`}
                        style={{ width: `${p.percentage}%` }}
                      />
                    );
                  })}
                </div>
                <div className="flex justify-between text-[11px] text-slate-400 font-mono-num">
                  <span>{partnersList.length} sócio(s) registrado(s)</span>
                  <span className="text-[#f5d77a] font-bold">Total: 100%</span>
                </div>
              </div>

              {activeAction === 'adicionar_socio' && (
                <form
                  onSubmit={async (e) => {
                    e.preventDefault();
                    const uid = addPartnerUid || availablePartnerCandidates[0]?.userId;
                    if (!uid) return;
                    setBusy(true);
                    try {
                      const next = await companyAddPartner(
                        comp.id,
                        { userId: uid, percentage: Number(addPartnerPct) || 10 },
                        sessionToken
                      );
                      onSnapshot(next);
                      setAddPartnerUid('');
                      setActiveAction(null);
                      onNotify('Novo sócio integrado ao Quadro Societário!');
                    } catch (err) {
                      onNotify(err instanceof Error ? err.message : 'Erro ao adicionar sócio.');
                    } finally {
                      setBusy(false);
                    }
                  }}
                  className="p-3.5 rounded-xl bg-[#182C61]/85 border border-[#d4af37]/45 space-y-2.5"
                >
                  <div className="font-bold text-[#f5d77a]">Incluir Sócio no CRN ({comp.companyNumber})</div>
                  <input
                    type="text"
                    value={addPartnerSearch}
                    onChange={(e) => setAddPartnerSearch(e.target.value)}
                    placeholder="Buscar cidadão pelo nome..."
                    className="w-full px-3 py-2 rounded-lg bg-[#182C61]/85 border border-[#D4AF37]/40 text-white"
                  />
                  <div className="flex flex-wrap gap-2">
                    <select
                      value={addPartnerUid || availablePartnerCandidates[0]?.userId || ''}
                      onChange={(e) => setAddPartnerUid(e.target.value)}
                      className="flex-1 min-w-[180px] px-3 py-2 rounded-lg bg-[#182C61]/85 border border-[#D4AF37]/40 text-white"
                    >
                      {availablePartnerCandidates.map((ct) => (
                        <option key={ct.userId} value={ct.userId}>
                          {ct.politicalName}
                        </option>
                      ))}
                    </select>
                    <input
                      type="number"
                      min={1}
                      max={95}
                      value={addPartnerPct}
                      onChange={(e) => setAddPartnerPct(e.target.value)}
                      placeholder="%"
                      className="w-20 px-2.5 py-2 rounded-lg bg-[#182C61]/85 border border-[#D4AF37]/40 text-white font-mono-num"
                    />
                    <button
                      type="submit"
                      disabled={busy || availablePartnerCandidates.length === 0}
                      className="px-4 py-2 rounded-lg bg-[#d4af37] text-[#0a1128] font-bold"
                    >
                      Confirmar Cota
                    </button>
                  </div>
                  <p className="text-[11px] text-slate-400">
                    {comp.sector === 'law_firm'
                      ? 'Somente advogados com Carteira da Ordem ativa podem ser admitidos como sócios em Escritórios de Advocacia. '
                      : ''}
                    A cota concedida é transferida automaticamente da participação do sócio controlador.
                  </p>
                </form>
              )}

              {/* Lista de sócios */}
              <div className="space-y-2">
                {partnersList.map((p) => {
                  const pCit = citizens.find((x) => x.userId === p.userId);
                  const isMain = p.userId === comp.ownerId;
                  return (
                    <div
                      key={p.userId}
                      className="p-3 rounded-xl bg-[#182C61]/85 border border-[#D4AF37]/40 flex items-center justify-between gap-3"
                    >
                      <div className="flex items-center gap-3 min-w-0">
                        <CitizenAvatar
                          avatarUrl={pCit?.avatarUrl}
                          avatar={pCit?.avatar}
                          name={p.name}
                          partyColor={pCit ? getParty(pCit.party).color : '#d4af37'}
                          sizeClass="w-10 h-10"
                        />
                        <div className="min-w-0">
                          <div className="font-bold text-white truncate">{p.name}</div>
                          <div className="text-[11px] text-slate-400">
                            {isMain ? 'Fundador / Sócio Controlador' : 'Sócio(a) Cotista'}
                          </div>
                        </div>
                      </div>
                      <span className="px-3 py-1 rounded-lg bg-[#d4af37]/15 border border-[#d4af37]/35 font-mono-num font-bold text-[#f5d77a]">
                        {p.percentage}%
                      </span>
                    </div>
                  );
                })}
              </div>
            </div>
          </div>
        )}
      </div>
    );
  }

  // =====================================================================
  // VIEW 2: PORTAL EMPRESAS DO REINO UNIDO (ABAS HORIZONTAIS)
  // =====================================================================
  const filteredAllCompanies = useMemo(() => {
    const q = searchAll.trim().toLowerCase();
    return authorizedCompanies.filter((c) => {
      if (!q) return true;
      return (
        c.name.toLowerCase().includes(q) ||
        c.companyNumber.toLowerCase().includes(q) ||
        (c.ticker || '').toLowerCase().includes(q) ||
        getSectorLabel(c.sector).toLowerCase().includes(q) ||
        getNation(c.nation).name.toLowerCase().includes(q)
      );
    });
  }, [authorizedCompanies, searchAll]);

  return (
    <div className="space-y-5">
      {/* Cabeçalho Principal Empresas do Reino Unido */}
      <section className="rounded-3xl bg-gradient-to-r from-[#182C61] via-[#101e46] to-[#182C61] border border-[#d4af37]/45 p-5 shadow-lg">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <div className="w-12 h-12 rounded-2xl bg-[#d4af37]/15 border border-[#d4af37]/50 flex items-center justify-center text-[#d4af37]">
              <Building2 className="w-6 h-6" />
            </div>
            <div>
              <h1 className="font-display text-xl sm:text-2xl font-bold text-white">
                Empresas do Reino Unido
              </h1>
              <p className="text-xs text-slate-300">
                Junta Comercial (CRN £150 · Fundação {formatGBP(foundationFee)}), gestão financeira, equipes e abertura de capital (IPO)
              </p>
            </div>
          </div>
          {onNavigate && (
            <button
              type="button"
              onClick={() => onNavigate('more', 'stock_exchange')}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-[#182C61]/85 hover:bg-[#17254a] border border-[#d4af37]/50 text-[#f5d77a] text-xs font-bold"
            >
              <LineChart className="w-3.5 h-3.5" />
              <span>Bolsa de Londres →</span>
            </button>
          )}
        </div>

        {/* Grade compacta de 3 ícones coloridos de acesso direto */}
        <div className="grid grid-cols-3 gap-2.5 mt-4 pt-3 border-t border-[#d4af37]/20">
          {[
            {
              id: 'minhas' as const,
              label: 'Minhas Empresas',
              count: myCompanies.length,
              icon: Building2,
              iconBg: 'bg-gradient-to-br from-amber-400 to-orange-600 shadow-amber-900/40',
              activeBorder: 'border-[#d4af37] bg-[#d4af37]/15',
            },
            {
              id: 'todas' as const,
              label: 'Todas as Empresas',
              count: authorizedCompanies.length,
              icon: Layers,
              iconBg: 'bg-gradient-to-br from-sky-500 to-blue-700 shadow-sky-900/40',
              activeBorder: 'border-sky-400 bg-sky-500/15',
            },
            {
              id: 'junta' as const,
              label: 'Receita Real',
              count: myApprovedCerts.length > 0 ? myApprovedCerts.length : undefined,
              icon: Landmark,
              iconBg: 'bg-gradient-to-br from-emerald-500 to-teal-700 shadow-emerald-900/40',
              activeBorder: 'border-emerald-400 bg-emerald-500/15',
            },
          ].map((item) => {
            const Icon = item.icon;
            const active = hubTab === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => setHubTab(item.id)}
                className={`relative flex flex-col items-center gap-1.5 p-2.5 rounded-2xl border transition-all active:scale-95 ${
                  active
                    ? `${item.activeBorder} shadow-md`
                    : 'bg-[#182C61]/85 border-blue-400/20 hover:bg-[#1E3779]'
                }`}
              >
                {typeof item.count === 'number' && (
                  <span className="absolute top-1.5 right-1.5 min-w-[18px] h-[18px] px-1 rounded-full bg-[#182C61]/85 border border-[#d4af37]/50 text-[#f3d479] text-[9px] font-bold flex items-center justify-center font-mono-num">
                    {item.count}
                  </span>
                )}
                <div
                  className={`w-10 h-10 rounded-xl ${item.iconBg} text-white flex items-center justify-center shadow-md ring-1 ring-white/20`}
                >
                  <Icon className="w-5 h-5" strokeWidth={2} />
                </div>
                <span className={`text-[10px] sm:text-xs font-semibold text-center leading-tight ${active ? 'text-white' : 'text-slate-200'}`}>
                  {item.label}
                </span>
              </button>
            );
          })}
        </div>
      </section>

      {/* ABA 1: MINHAS EMPRESAS */}
      {hubTab === 'minhas' && (
        <div className="space-y-4">
          {myCompanies.length === 0 ? (
            <div className="rounded-2xl bg-[#182C61]/85 border border-blue-400/25 p-6 text-center space-y-3 text-xs">
              <Building2 className="w-8 h-8 mx-auto text-[#d4af37]/70" />
              <div className="font-bold text-white text-sm">Você ainda não possui empresas registradas</div>
              <p className="text-slate-300 max-w-md mx-auto">
                Solicite seu Certificado CRN na Receita Real e abra sua primeira companhia em poucos passos.
              </p>
              <button
                type="button"
                onClick={() => {
                  setHubTab('junta');
                  setRevenueTab(myApprovedCerts.length > 0 ? 'fundar' : 'crn');
                }}
                className="px-4 py-2 rounded-xl bg-[#d4af37] hover:bg-[#f5d77a] text-[#0f172a] font-bold"
              >
                Ir para Receita Real
              </button>
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5">
              {myCompanies.map((c) => renderCompanyCard(c))}
            </div>
          )}

          {myEmployedCompanies.length > 0 && (
            <div className="space-y-3 pt-2">
              <h2 className="font-display text-base font-bold text-white">
                Empresas onde trabalho ({myEmployedCompanies.length})
              </h2>
              <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5">
                {myEmployedCompanies.map((c) => renderCompanyCard(c))}
              </div>
            </div>
          )}
        </div>
      )}

      {/* ABA 2: TODAS AS EMPRESAS */}
      {hubTab === 'todas' && (
        <div className="space-y-4">
          <div className="relative">
            <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={searchAll}
              onChange={(e) => setSearchAll(e.target.value)}
              placeholder="Buscar empresa por nome, CRN, setor, nação ou ticker..."
              className="w-full pl-10 pr-4 py-2.5 rounded-2xl bg-[#182C61]/85 border border-[#d4af37]/35 text-xs text-white"
            />
          </div>

          {filteredAllCompanies.length === 0 ? (
            <div className="rounded-2xl bg-[#182C61]/85 border border-[#D4AF37]/40 p-6 text-center text-xs text-slate-400">
              Nenhuma empresa encontrada com esse filtro.
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5">
              {filteredAllCompanies.map((c) => renderCompanyCard(c))}
            </div>
          )}
        </div>
      )}

      {/* ABA 3: RECEITA REAL (CERTIFICADO CRN + FUNDAR EMPRESA) */}
      {hubTab === 'junta' && (
        <div className="space-y-4">
          {/* Sub-ícones / abas internas da Receita Real */}
          <div className="grid grid-cols-2 gap-2.5">
            <button
              type="button"
              onClick={() => setRevenueTab('crn')}
              className={`flex items-center justify-center gap-2.5 px-3 py-3 rounded-2xl border text-xs font-bold transition-all ${
                revenueTab === 'crn'
                  ? 'bg-[#182C61]/85 border-[#d4af37] text-[#f5d77a] shadow-[0_0_0_1px_rgba(212,175,55,0.35)]'
                  : 'bg-[#182C61]/85 border-[#1e3560] text-slate-300 hover:bg-[#1E3779]/70 hover:text-white'
              }`}
            >
              <span className="w-8 h-8 rounded-xl bg-indigo-500/20 text-indigo-300 flex items-center justify-center shrink-0">
                <FileBadge2 className="w-4 h-4" />
              </span>
              <span>Certificado CRN</span>
            </button>
            <button
              type="button"
              onClick={() => setRevenueTab('fundar')}
              className={`flex items-center justify-center gap-2.5 px-3 py-3 rounded-2xl border text-xs font-bold transition-all ${
                revenueTab === 'fundar'
                  ? 'bg-[#182C61]/85 border-[#d4af37] text-[#f5d77a] shadow-[0_0_0_1px_rgba(212,175,55,0.35)]'
                  : 'bg-[#182C61]/85 border-[#1e3560] text-slate-300 hover:bg-[#1E3779]/70 hover:text-white'
              }`}
            >
              <span className="w-8 h-8 rounded-xl bg-emerald-500/20 text-emerald-300 flex items-center justify-center shrink-0">
                <Building2 className="w-4 h-4" />
              </span>
              <span>Fundar Empresa</span>
            </button>
          </div>

          {revenueTab === 'crn' && (
            <NotaryCrnPanel
              world={world}
              me={me}
              incorporationCertificates={incorporationCertificates}
              isRoyalAdmin={isRoyalAdmin}
              sessionToken={sessionToken}
              onSnapshot={onSnapshot}
              onNotify={onNotify}
              onNavigate={onNavigate}
              onGoToFoundCompany={() => setRevenueTab('fundar')}
            />
          )}

          {revenueTab === 'fundar' && (
          <div className="space-y-4">
          {/* Aprovação de alvarás legados pendentes se houver */}
          {(isRoyalAdmin || isPM) && pendingCompanies.length > 0 && (
            <div className="rounded-2xl bg-[#182C61]/85 border border-sky-400/45 p-4 space-y-2 text-xs">
              <div className="font-bold text-sm text-sky-200">
                Alvarás Empresariais Pendentes ({pendingCompanies.length})
              </div>
              {pendingCompanies.map((pc) => (
                <div key={pc.id} className="p-3 rounded-xl bg-[#182C61]/85 border border-[#D4AF37]/40 flex items-center justify-between gap-2">
                  <div>
                    <div className="font-bold text-white">{pc.name}</div>
                    <div className="text-slate-400">{pc.ownerName} · {getSectorLabel(pc.sector)}</div>
                  </div>
                  <div className="flex gap-2">
                    <button
                      type="button"
                      disabled={busy}
                      onClick={() => handleAuthorizeComp(pc.id, 'approve')}
                      className="px-3 py-1.5 rounded-lg bg-emerald-600 text-white font-bold"
                    >
                      Aprovar
                    </button>
                    <button
                      type="button"
                      disabled={busy}
                      onClick={() => handleAuthorizeComp(pc.id, 'reject')}
                      className="px-3 py-1.5 rounded-lg bg-rose-600 text-white font-bold"
                    >
                      Recusar
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}

          {/* Formulário limpo: Fundar Nova Empresa (£5.000) com atalho interno para Certificado CRN */}
          <form
            onSubmit={handleCreateCompany}
            className="rounded-2xl bg-[#182C61]/85 border border-[#d4af37]/45 p-5 space-y-4 text-xs"
          >
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <h2 className="font-display text-lg font-bold text-white">Fundar Nova Empresa</h2>
                <p className="text-slate-300">
                  Taxa oficial de fundação convertida em capital inicial de caixa:{' '}
                  <strong className="font-mono-num text-[#f5d77a]">{formatGBP(foundationFee)}</strong>
                </p>
              </div>
              <span className="px-3 py-1 rounded-xl bg-amber-500/15 border border-[#d4af37]/40 text-amber-200 text-[11px] font-bold">
                Regime inicial: Capital Fechado
              </span>
            </div>

            {myApprovedCerts.length === 0 && (
              <div className="p-3.5 rounded-xl bg-[#182C61]/85 border border-amber-400/35 flex flex-wrap items-center justify-between gap-2.5 text-xs">
                <div className="text-amber-100">
                  Você ainda não possui um <strong>Certificado CRN aprovado</strong>. Solicite o seu na aba <strong>Certificado CRN</strong> da Receita Real (£150).
                </div>
                <button
                  type="button"
                  onClick={() => setRevenueTab('crn')}
                  className="px-3.5 py-1.5 rounded-xl bg-[#d4af37] hover:bg-[#f5d77a] text-[#0f172a] font-bold whitespace-nowrap shrink-0"
                >
                  Solicitar Certificado CRN →
                </button>
              </div>
            )}

            <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
              <div>
                <label className="block text-[11px] text-slate-400 mb-1">Nome Oficial da Empresa</label>
                <input
                  type="text"
                  required
                  value={compName}
                  onChange={(e) => setCompName(e.target.value)}
                  placeholder="Ex: Windsor Capital, Albion Press..."
                  className="w-full px-3 py-2.5 rounded-xl bg-[#182C61]/85 border border-[#D4AF37]/40 text-white"
                />
              </div>

              <div>
                <label className="block text-[11px] text-slate-400 mb-1">Nação Sede (Reino Unido)</label>
                <select
                  value={compNation}
                  onChange={(e) => setCompNation(e.target.value as NationId)}
                  className="w-full px-3 py-2.5 rounded-xl bg-[#182C61]/85 border border-[#D4AF37]/40 text-white font-semibold"
                >
                  {UK_NATIONS.map((n) => (
                    <option key={n.id} value={n.id}>
                      {n.name} ({n.capital})
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block text-[11px] text-slate-400 mb-1">Certificado CRN Aprovado</label>
                {myApprovedCerts.length === 0 ? (
                  <div className="px-3 py-2.5 rounded-xl bg-amber-500/10 border border-amber-400/35 text-amber-200">
                    Aguardando CRN aprovado na Receita Real.
                  </div>
                ) : (
                  <select
                    required
                    value={selectedCertId}
                    onChange={(e) => setSelectedCertId(e.target.value)}
                    className="w-full px-3 py-2.5 rounded-xl bg-[#182C61]/85 border border-[#d4af37]/40 text-white font-bold"
                  >
                    <option value="">Selecione o CRN...</option>
                    {myApprovedCerts.map((c) => (
                      <option key={c.id} value={c.id}>
                        {c.crn} — {getSectorLabel(c.sector)}
                      </option>
                    ))}
                  </select>
                )}
              </div>
            </div>

            {/* Quadro Societário Inicial */}
            {(() => {
              const selectedCert = myApprovedCerts.find((c) => c.id === selectedCertId);
              const isLawFirmCert = selectedCert?.sector === 'law_firm';
              const lawFirmFounderBlocked = isLawFirmCert && !isActiveBarLawyer(me, world);
              const fPct = Math.max(0, Math.min(100, Number(founderPct) || 0));
              const totalPct =
                Math.round((fPct + partnerRows.reduce((s, p) => s + Number(p.percentage || 0), 0)) * 100) / 100;
              const pctValid = Math.abs(totalPct - 100) <= 0.05;
              const availableCitizens = citizens.filter((ct) => {
                if (ct.userId === me.userId) return false;
                if (partnerRows.some((p) => p.userId === ct.userId)) return false;
                if (isLawFirmCert && !isActiveBarLawyer(ct, world)) return false;
                if (!partnerSearch.trim()) return true;
                return ct.politicalName.toLowerCase().includes(partnerSearch.trim().toLowerCase());
              });

              return (
                <>
                  {lawFirmFounderBlocked && (
                    <div className="p-3 rounded-xl bg-rose-500/15 border border-rose-400/40 text-rose-200 text-xs leading-relaxed">
                      <strong>Restrição da Ordem dos Advogados:</strong> somente profissionais com <strong>Carteira da Ordem ativa</strong> (sem suspensão ou cassação) podem fundar Escritório de Advocacia.
                    </div>
                  )}
                  <div className="p-3.5 rounded-xl bg-[#182C61]/85 border border-[#D4AF37]/40 space-y-2.5">
                    <div className="flex items-center justify-between">
                      <span className="font-bold text-[#f5d77a]">Quadro Societário Inicial</span>
                      <span className={`font-mono-num font-bold ${pctValid ? 'text-emerald-300' : 'text-rose-300'}`}>
                        Total: {totalPct}% / 100%
                      </span>
                    </div>
                    {isLawFirmCert && (
                      <div className="text-[11px] text-amber-200/90">
                        Escritório de Advocacia: apenas advogados com Carteira da Ordem ativa podem compor o quadro societário.
                      </div>
                    )}
                    <div className="flex items-center justify-between gap-2 p-2.5 rounded-lg bg-[#182C61]/85 border border-[#D4AF37]/40">
                      <span className="text-white font-semibold truncate">{me.politicalName} (Fundador)</span>
                      <div className="flex items-center gap-1">
                        <input
                          type="number"
                          min={0}
                          max={100}
                          value={founderPct}
                          onChange={(e) => setFounderPct(e.target.value)}
                          className="w-16 px-2 py-1 rounded bg-[#182C61]/85 border border-[#D4AF37]/40 text-right font-mono-num text-white"
                        />
                        <span className="text-slate-400">%</span>
                      </div>
                    </div>
                    {partnerRows.map((p) => (
                      <div
                        key={p.userId}
                        className="flex items-center justify-between gap-2 p-2.5 rounded-lg bg-[#182C61]/85 border border-[#D4AF37]/40"
                      >
                        <span className="text-white truncate">{p.name}</span>
                        <div className="flex items-center gap-2">
                          <span className="font-mono-num text-[#f5d77a]">{p.percentage}%</span>
                          <button
                            type="button"
                            onClick={() => setPartnerRows((prev) => prev.filter((r) => r.userId !== p.userId))}
                            className="text-rose-400 font-bold"
                          >
                            ×
                          </button>
                        </div>
                      </div>
                    ))}
                    <div className="grid grid-cols-1 sm:grid-cols-12 gap-2 pt-1">
                      <input
                        type="text"
                        value={partnerSearch}
                        onChange={(e) => setPartnerSearch(e.target.value)}
                        placeholder="Filtrar cidadão..."
                        className="sm:col-span-4 px-2.5 py-1.5 rounded-lg bg-[#182C61]/85 border border-[#D4AF37]/40 text-white"
                      />
                      <select
                        value={partnerPickUid}
                        onChange={(e) => setPartnerPickUid(e.target.value)}
                        className="sm:col-span-5 px-2.5 py-1.5 rounded-lg bg-[#182C61]/85 border border-[#D4AF37]/40 text-white"
                      >
                        <option value="">Adicionar sócio inicial (opcional)...</option>
                        {availableCitizens.slice(0, 40).map((ct) => (
                          <option key={ct.userId} value={ct.userId}>
                            {ct.politicalName}
                          </option>
                        ))}
                      </select>
                      <div className="sm:col-span-3 flex gap-1.5">
                        <input
                          type="number"
                          min={1}
                          max={99}
                          value={partnerPickPct}
                          onChange={(e) => setPartnerPickPct(e.target.value)}
                          className="w-16 px-2 py-1.5 rounded-lg bg-[#182C61]/85 border border-[#D4AF37]/40 font-mono-num text-white"
                        />
                        <button
                          type="button"
                          onClick={() => {
                            const target = citizens.find((ct) => ct.userId === partnerPickUid);
                            const pct = Math.max(1, Math.min(99, Math.round((Number(partnerPickPct) || 0) * 100) / 100));
                            if (!target) return;
                            setPartnerRows((prev) => [...prev, { userId: target.userId, name: target.politicalName, percentage: pct }]);
                            setFounderPct((cur) => String(Math.max(0, Math.round(((Number(cur) || 0) - pct) * 100) / 100)));
                            setPartnerPickUid('');
                          }}
                          className="flex-1 px-2.5 py-1.5 rounded-lg bg-[#162d66] border border-[#d4af37]/40 text-[#f5d77a] font-bold"
                        >
                          + Sócio
                        </button>
                      </div>
                    </div>
                  </div>

                  <div className="flex flex-wrap items-center justify-between gap-2 p-3 rounded-xl bg-[#182C61]/85 border border-[#d4af37]/25 text-[11px] text-slate-300">
                    <span>
                      Toda empresa recém-fundada inicia em <strong>Capital Fechado</strong>. Para abrir capital (IPO), entre na ficha da empresa.
                    </span>
                    <button
                      type="button"
                      onClick={() => setRevenueTab('crn')}
                      className="text-[#f5d77a] hover:underline font-semibold whitespace-nowrap"
                    >
                      Gerenciar / Solicitar CRN →
                    </button>
                  </div>

                  <button
                    type="submit"
                    disabled={busy || myApprovedCerts.length === 0 || !selectedCertId || lawFirmFounderBlocked}
                    className="w-full py-3 rounded-xl bg-[#d4af37] hover:bg-[#f5d77a] text-[#0a1128] text-xs font-bold shadow-sm disabled:opacity-45"
                  >
                    Fundar Empresa ({formatGBP(foundationFee)})
                  </button>
                </>
              );
            })()}
          </form>
          </div>
          )}
        </div>
      )}
    </div>
  );
}
