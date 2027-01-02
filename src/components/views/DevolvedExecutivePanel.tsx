import React, { useState } from 'react';
import {
  ArrowDownLeft,
  ArrowUpRight,
  Briefcase,
  Building2,
  CheckCircle2,
  FileSignature,
  Home,
  Lock,
  Megaphone,
  Minus,
  Percent,
  Plus,
  Receipt,
  ScrollText,
  ShieldCheck,
  SlidersHorizontal,
  UserCheck,
  UserMinus,
  Wallet,
  XCircle,
} from 'lucide-react';
import {
  REGIONAL_MINISTRIES,
  formatGBP,
  getNation,
  getParty,
  getPartyCodeOrLabel,
  getTaxRates,
  isUnaffiliatedParty,
  parseFlexibleDecimal,
  type DevolvedNationId,
  type RegionalMinistryId,
} from '../../data/ukData';
import type {
  BankTransaction,
  Bill,
  Citizen,
  Company,
  DevolvedNationState,
  ExecutiveDecree,
  GameSnapshot,
  GazetteEntry,
  InternalElection,
  LegalArticle,
  MinutaType,
  PropertyRentalListing,
  WorldState,
} from '../../types/game';
import {
  appointRegionalDeputyFM,
  appointRegionalMinister,
  createExecutiveDecree,
  createPublicTender,
  createRegionalMinuta,
  createRegionalOpenContract,
  executeRegionalMinistryAction,
  payRegionalBudgetPayroll,
  proposeRegionalBudget,
  publishGazette,
  reviewRegionalMinuta,
  revokeExecutiveDecree,
  sanctionOrVetoRegionalBill,
  updateRegionalTaxRates,
  voteRegionalBudget,
  awardPublicTender,
} from '../../services/worldService';
import { formatLegalDocumentText } from '../../utils/legalDocument';
import { AttachmentBadges, AttachmentPicker } from '../AttachmentControls';
import { InstitutionInternalElectionBanner } from '../InternalElectionPanel';
import { LegalDocumentEditor, LegalDocumentView } from '../LegalDocumentEditor';
import { CitizenAvatar, InstitutionBanner } from '../UkSymbols';
import { CabinetNominationsPanel } from '../CabinetNominationsPanel';
import { Crown } from 'lucide-react';

interface DevolvedExecutivePanelProps {
  nationId: DevolvedNationId;
  world: WorldState;
  me: Citizen;
  citizens: Citizen[];
  bills: Bill[];
  companies: Company[];
  gazette: GazetteEntry[];
  propertyRentals?: PropertyRentalListing[];
  treasuryTransactions?: BankTransaction[];
  internalElections?: InternalElection[];
  isRoyalAdmin: boolean;
  sessionToken: string | null;
  onSnapshot: (snap: GameSnapshot) => void;
  onNotify: (msg: string) => void;
}

const REGIONAL_MINUTA_TYPES: { id: MinutaType; label: string }[] = [
  { id: 'bill_draft', label: 'Minuta de Projeto de Lei Regional' },
  { id: 'decree_draft', label: 'Minuta de Decreto Regional' },
  { id: 'government_plan', label: 'Plano Setorial da Secretaria' },
  { id: 'public_consultation', label: 'Consulta Pública Regional' },
  { id: 'budget_finance', label: 'Proposta de Dotação & Finanças' },
];

export function DevolvedExecutivePanel({
  nationId,
  world,
  me,
  citizens,
  bills,
  companies,
  gazette,
  propertyRentals = [],
  treasuryTransactions = [],
  internalElections = [],
  isRoyalAdmin,
  sessionToken,
  onSnapshot,
  onNotify,
}: DevolvedExecutivePanelProps) {
  const nat = getNation(nationId);
  const natState: DevolvedNationState = world.nations?.[nationId] || {
    firstMinisterId: null,
    firstMinisterName: null,
    treasuryBalance: nationId === 'scotland' ? 120_000_000 : nationId === 'wales' ? 85_000_000 : 75_000_000,
    taxRate: 20,
    cabinet: {},
    departmentActions: [],
    budgets: [],
  };

  const isFm = !isRoyalAdmin && natState.firstMinisterId === me.userId;
  const isRegFinance = !isRoyalAdmin && natState.cabinet?.finance?.userId === me.userId;
  const seats = world.devolvedSeats?.[nationId] || [];
  const isRegVoter =
    !isRoyalAdmin &&
    me.nation === nationId &&
    (seats.length === 0 ||
      seats.some((s) => s.userId === me.userId) ||
      isFm ||
      natState.presidingOfficerId === me.userId);

  // Only citizens residing in THIS nation (non-royalty) can be appointed to regional ministries
  const nationCitizens = citizens.filter(
    (c) => !c.isRoyalty && c.approvalStatus === 'approved' && !c.suspended && c.nation === nationId
  );

  const [execTab, setExecTab] = useState<'chefia' | 'nomeacoes' | 'secretarias' | 'tesouro' | 'impostos' | 'decretos'>('chefia');
  const [busy, setBusy] = useState(false);

  // Regional tax controls (strictly restricted to active First Minister / Regional Finance Secretary)
  const unionTaxRates = getTaxRates(world.taxRates);
  const regionalPropertyTaxGBP = natState.propertyTaxGBP ?? unionTaxRates.propertyTaxGBP;
  const regionalServiceFeeGBP = natState.regionalServiceFeeGBP ?? 250;
  const canEditRegionalTax =
    natState.firstMinisterId === me.userId ||
    natState.cabinet?.finance?.userId === me.userId;
  const [regTaxRateInput, setRegTaxRateInput] = useState(String(natState.taxRate ?? 20));
  const [regPropTaxInput, setRegPropTaxInput] = useState(String(regionalPropertyTaxGBP));
  const [regServiceFeeInput, setRegServiceFeeInput] = useState(String(regionalServiceFeeGBP));
  const [regTaxReason, setRegTaxReason] = useState('');

  // Cabinet appointment drafts per ministry
  const [appointPick, setAppointPick] = useState<Partial<Record<RegionalMinistryId, string>>>({});
  const [deputyFmPick, setDeputyFmPick] = useState('');

  // Active ministry workspace selector
  const [activeMinistryId, setActiveMinistryId] = useState<RegionalMinistryId>('cabinet_affairs');
  const [customActTitle, setCustomActTitle] = useState('');
  const [customActDesc, setCustomActDesc] = useState('');
  const [customActCost, setCustomActCost] = useState('0');

  // Regional Minutas state
  const [minType, setMinType] = useState<MinutaType>('bill_draft');
  const [minTitle, setMinTitle] = useState('');
  const [minBody, setMinBody] = useState('');
  const [minNoteDraft, setMinNoteDraft] = useState<Record<string, string>>({});

  // Regional Budget state
  const [budTitle, setBudTitle] = useState(`Orçamento de ${nat.name} · ${new Intl.DateTimeFormat('pt-BR', { day: '2-digit', month: '2-digit', year: 'numeric' }).format(new Date())}`);
  const [budSummary, setBudSummary] = useState('');
  const [budTaxRate, setBudTaxRate] = useState(String(natState.taxRate ?? 20));
  const [budAllocs, setBudAllocs] = useState<Record<RegionalMinistryId, string>>({
    cabinet_affairs: '1000000',
    finance: '2000000',
    education: '3000000',
    communications: '1200000',
    culture: '1500000',
    infrastructure_housing: '3500000',
  });
  const [salFM, setSalFM] = useState('800');
  const [salPresiding, setSalPresiding] = useState('650');
  const [salSec, setSalSec] = useState('550');
  const [salMp, setSalMp] = useState('400');

  // Regional Contracts & Tenders
  const [contractCompanyId, setContractCompanyId] = useState('');
  const [contractTitle, setContractTitle] = useState('');
  const [contractDesc, setContractDesc] = useState('');
  const [contractAmount, setContractAmount] = useState('5000');

  const [tenderTitle, setTenderTitle] = useState('');
  const [tenderDesc, setTenderDesc] = useState('');
  const [tenderBudget, setTenderBudget] = useState('15000');

  // Regional Decrees & Communiqués & Law Sanction/Veto
  const [decTitle, setDecTitle] = useState('');
  const [decBody, setDecBody] = useState('');
  const [decArticles, setDecArticles] = useState<LegalArticle[]>([]);
  const [decDocUrl, setDecDocUrl] = useState('');
  const [decPdfName, setDecPdfName] = useState('');
  const [decPdfDataUrl, setDecPdfDataUrl] = useState('');
  const [vetoNoteDraft, setVetoNoteDraft] = useState<Record<string, string>>({});

  const [comTitle, setComTitle] = useState('');
  const [comBody, setComBody] = useState('');

  const cabinetCount = REGIONAL_MINISTRIES.filter((rm) => Boolean(natState.cabinet?.[rm.id]?.userId)).length;
  const activeMinistryMeta = REGIONAL_MINISTRIES.find((rm) => rm.id === activeMinistryId) || REGIONAL_MINISTRIES[0];
  const activeMinistryHolder = natState.cabinet?.[activeMinistryId];
  const canOperateActiveMinistry = isFm || (!isRoyalAdmin && activeMinistryHolder?.userId === me.userId);

  const regionalMinutas = (world.minutas || []).filter(
    (m) => m.nationId === nationId || m.scope === nationId
  );
  const regionalBudgets = natState.budgets || [];
  const regionalDecrees = (world.decrees || []).filter((d) => d.scope === nationId);
  const regionalTenders = (world.tenders || []).filter((t) => t.scope === nationId);
  const regionalActionLogs = natState.departmentActions || [];
  const regionalBillsForExecutive = bills.filter(
    (b) => b.nationScope === nationId && b.status !== 'royal_assent_granted' && b.status !== 'vetoed_by_crown' && b.status !== 'rejected'
  );
  const regionalGazetteEntries = gazette.filter(
    (g) => g.type === 'regional_gazette' && (!g.nationScope || g.nationScope === nationId)
  );
  const authorizedCompanies = companies.filter((c) => c.authorized);
  const regionalCompanies = companies.filter((c) => (c.nation || 'england') === nationId);
  const regionalProperties = propertyRentals.filter((p) => (p.nation || 'england') === nationId);
  const rentedRegionalProps = regionalProperties.filter((p) => Boolean(p.tenantId)).length;
  const regionalCompaniesTaxPaid = regionalCompanies.reduce((s, c) => s + (Number(c.taxPaidGBP) || 0), 0);
  const regionalCompaniesTaxDebt = regionalCompanies.reduce((s, c) => s + (Number(c.taxDebtGBP) || 0), 0);
  const regionalMonthlyPropertyEst = regionalProperties.length * regionalPropertyTaxGBP;
  const regionalFlowEntries = [
    ...treasuryTransactions
      .filter((tx) => {
        const txt = `${tx.description || ''} ${tx.fromName || ''} ${tx.toName || ''}`.toLowerCase();
        return txt.includes(nat.name.toLowerCase()) || txt.includes(nationId);
      })
      .map((tx) => ({
        id: `tx_${tx.id}`,
        isInflow: tx.toId === 'treasury' || tx.toName?.toLowerCase().includes(nat.name.toLowerCase()),
        title: tx.description || tx.toName || 'Movimentação Regional',
        meta: `${tx.fromName || 'Tesouro'} · ${tx.createdAt ? new Date(tx.createdAt).toLocaleDateString('pt-BR') : '—'}`,
        amountGBP: Math.max(0, Number(tx.amountGBP) || 0),
        ts: tx.createdAt || 0,
      })),
    ...regionalActionLogs.map((log) => ({
      id: `act_${log.id}`,
      isInflow: false,
      title: `${log.actionTitle} (${log.ministryLabel})`,
      meta: `${log.authorName} · Execução da Secretaria`,
      amountGBP: Math.max(0, Number(log.costGBP) || 0),
      ts: log.createdAt || 0,
    })),
    ...regionalBudgets
      .filter((b) => b.payrollPaidAt)
      .map((b) => ({
        id: `bud_${b.id}`,
        isInflow: false,
        title: `Folha & Repasses · ${b.title}`,
        meta: `${b.payrollPaidByName || nat.executiveName} · Orçamento Executado`,
        amountGBP: Math.max(0, Number(b.totalGBP) || 0),
        ts: b.payrollPaidAt || 0,
      })),
  ]
    .filter((entry) => entry.amountGBP > 0)
    .sort((a, b) => b.ts - a.ts);

  const adjustRegTaxNum = (current: string, setter: (v: string) => void, delta: number, max = 60, min = 0) => {
    const base = parseFlexibleDecimal(current);
    const safe = Number.isFinite(base) ? base : 0;
    const next = Math.min(max, Math.max(min, Math.round((safe + delta) * 100) / 100));
    setter(String(next));
  };

  async function handleSaveRegionalTaxRates() {
    setBusy(true);
    try {
      const next = await updateRegionalTaxRates(
        nationId,
        {
          taxRatePct: Math.min(60, Math.max(1, parseFlexibleDecimal(regTaxRateInput) || 20)),
          propertyTaxGBP: Math.max(0, parseFlexibleDecimal(regPropTaxInput) || 0),
          regionalServiceFeeGBP: Math.max(0, parseFlexibleDecimal(regServiceFeeInput) || 0),
          reason: regTaxReason.trim() || undefined,
        },
        sessionToken
      );
      onSnapshot(next);
      setRegTaxReason('');
      onNotify(`Alíquotas regionais de ${nat.name} atualizadas com sucesso!`);
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Erro ao atualizar tributos regionais.');
    } finally {
      setBusy(false);
    }
  }

  async function handleAppointOrDismiss(ministryId: RegionalMinistryId, userId: string | null) {
    setBusy(true);
    try {
      const next = await appointRegionalMinister(nationId, ministryId, userId, sessionToken);
      onSnapshot(next);
      setAppointPick((p) => ({ ...p, [ministryId]: '' }));
      onNotify(userId ? 'Secretário(a) Regional nomeado(a) com sucesso!' : 'Titular exonerado(a) da Secretaria Regional.');
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Erro na nomeação regional.');
    } finally {
      setBusy(false);
    }
  }

  async function handleAppointDeputyFM(userId: string | null) {
    setBusy(true);
    try {
      const next = await appointRegionalDeputyFM(nationId, userId, sessionToken);
      onSnapshot(next);
      setDeputyFmPick('');
      onNotify(
        userId
          ? `Vice-Primeiro-Ministro(a) Regional de ${nat.name} nomeado(a)!`
          : `Vice-Primeiro-Ministro(a) Regional de ${nat.name} exonerado(a).`
      );
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Erro ao atualizar Vice-Primeiro-Ministro Regional.');
    } finally {
      setBusy(false);
    }
  }

  async function handleRunMinistryAction(actionTitle: string, description: string, costGBP: number) {
    setBusy(true);
    try {
      const next = await executeRegionalMinistryAction(
        nationId,
        activeMinistryId,
        { actionTitle, description, costGBP },
        sessionToken
      );
      onSnapshot(next);
      setCustomActTitle('');
      setCustomActDesc('');
      setCustomActCost('0');
      onNotify(`Ato administrativo da ${activeMinistryMeta.shortLabel} executado!`);
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Erro ao executar ato da Secretaria.');
    } finally {
      setBusy(false);
    }
  }

  async function handleCreateRegionalMinuta(e: React.FormEvent) {
    e.preventDefault();
    if (!minTitle.trim() || !minBody.trim()) return;
    setBusy(true);
    try {
      const next = await createRegionalMinuta(
        nationId,
        { type: minType, ministryId: activeMinistryId, title: minTitle, body: minBody },
        sessionToken
      );
      onSnapshot(next);
      setMinTitle('');
      setMinBody('');
      onNotify('Minuta setorial enviada para despacho do Primeiro-Ministro Regional!');
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Erro ao enviar minuta regional.');
    } finally {
      setBusy(false);
    }
  }

  async function handleReviewRegionalMinuta(minutaId: string, decision: 'approved' | 'rejected') {
    setBusy(true);
    try {
      const next = await reviewRegionalMinuta(
        nationId,
        minutaId,
        decision,
        minNoteDraft[minutaId],
        sessionToken
      );
      onSnapshot(next);
      onNotify(decision === 'approved' ? 'Minuta regional aprovada e encaminhada!' : 'Minuta devolvida.');
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Erro ao despachar minuta.');
    } finally {
      setBusy(false);
    }
  }

  async function handleProposeRegionalBudget(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    try {
      const ministryAllocations: Record<RegionalMinistryId, number> = {
        cabinet_affairs: Math.max(0, Number(budAllocs.cabinet_affairs) || 0),
        finance: Math.max(0, Number(budAllocs.finance) || 0),
        education: Math.max(0, Number(budAllocs.education) || 0),
        communications: Math.max(0, Number(budAllocs.communications) || 0),
        culture: Math.max(0, Number(budAllocs.culture) || 0),
        infrastructure_housing: Math.max(0, Number(budAllocs.infrastructure_housing) || 0),
      };
      const parsedTax = parseFlexibleDecimal(budTaxRate);
      if (!Number.isFinite(parsedTax) || parsedTax < 1 || parsedTax > 80) {
        onNotify('Informe uma alíquota regional válida entre 1% e 80%.');
        setBusy(false);
        return;
      }
      const next = await proposeRegionalBudget(
        nationId,
        {
          title: budTitle,
          summary: budSummary,
          taxRatePct: Math.round(parsedTax * 100) / 100,
          ministryAllocations,
          officeSalariesGBP: {
            firstMinister: Math.max(0, parseFlexibleDecimal(salFM) || 0),
            presidingOfficer: Math.max(0, parseFlexibleDecimal(salPresiding) || 0),
            secretaries: Math.max(0, parseFlexibleDecimal(salSec) || 0),
            members: Math.max(0, parseFlexibleDecimal(salMp) || 0),
          },
        },
        sessionToken
      );
      onSnapshot(next);
      onNotify(`Orçamento Regional enviado ao ${nat.legislatureName}!`);
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Erro ao enviar Orçamento Regional.');
    } finally {
      setBusy(false);
    }
  }

  async function handleVoteRegionalBudget(budgetId: string, approve: boolean) {
    setBusy(true);
    try {
      const next = await voteRegionalBudget(nationId, budgetId, approve, sessionToken);
      onSnapshot(next);
      onNotify('Voto nominal no Orçamento Regional registrado!');
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Erro ao votar Orçamento Regional.');
    } finally {
      setBusy(false);
    }
  }

  async function handlePayRegionalPayroll(budgetId: string) {
    setBusy(true);
    try {
      const next = await payRegionalBudgetPayroll(nationId, budgetId, sessionToken);
      onSnapshot(next);
      onNotify('Folha salarial regional paga e dotações creditadas nas 6 Secretarias!');
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Erro ao executar folha regional.');
    } finally {
      setBusy(false);
    }
  }

  async function handleCreateRegionalContract(e: React.FormEvent) {
    e.preventDefault();
    if (!contractCompanyId || !contractTitle.trim()) return;
    setBusy(true);
    try {
      const next = await createRegionalOpenContract(
        nationId,
        {
          companyId: contractCompanyId,
          title: contractTitle,
          description: contractDesc,
          amountGBP: Number(contractAmount) || 0,
        },
        sessionToken
      );
      onSnapshot(next);
      setContractTitle('');
      setContractDesc('');
      onNotify(`Contrato público firmado pelo Tesouro de ${nat.name}!`);
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Erro ao firmar contrato regional.');
    } finally {
      setBusy(false);
    }
  }

  async function handleCreateRegionalTender(e: React.FormEvent) {
    e.preventDefault();
    if (!tenderTitle.trim() || !tenderDesc.trim()) return;
    setBusy(true);
    try {
      const next = await createPublicTender(
        {
          title: tenderTitle,
          description: tenderDesc,
          budgetGBP: Number(tenderBudget) || 5000,
          scope: nationId,
        },
        sessionToken
      );
      onSnapshot(next);
      setTenderTitle('');
      setTenderDesc('');
      onNotify(`Licitação regional de ${nat.name} aberta!`);
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Erro ao abrir licitação regional.');
    } finally {
      setBusy(false);
    }
  }

  async function handleCreateRegionalDecree(e: React.FormEvent) {
    e.preventDefault();
    if (!decTitle.trim() || !decBody.trim()) return;
    setBusy(true);
    try {
      const formattedText =
        decArticles.length > 0
          ? formatLegalDocumentText({
              kind: 'decree',
              title: decTitle,
              summary: decBody,
              articles: decArticles,
              scopeLabel: nat.name,
            })
          : undefined;
      const next = await createExecutiveDecree(
        {
          title: decTitle,
          body: decBody,
          scope: nationId,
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
      onNotify(`Decreto Executivo Regional publicado em ${nat.executiveName}!`);
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Erro ao expedir decreto regional.');
    } finally {
      setBusy(false);
    }
  }

  async function handleSanctionOrVeto(billId: string, decision: 'sanction' | 'veto') {
    setBusy(true);
    try {
      const next = await sanctionOrVetoRegionalBill(
        nationId,
        billId,
        decision,
        vetoNoteDraft[billId],
        sessionToken
      );
      onSnapshot(next);
      onNotify(
        decision === 'sanction'
          ? `Lei Regional sancionada por ${nat.executiveName}!`
          : `Veto Executivo Regional aplicado.`
      );
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Erro ao deliberar sobre lei regional.');
    } finally {
      setBusy(false);
    }
  }

  async function handlePublishRegionalCommunique(e: React.FormEvent) {
    e.preventDefault();
    if (!comTitle.trim() || !comBody.trim()) return;
    setBusy(true);
    try {
      const next = await publishGazette('regional_gazette', comTitle, comBody, sessionToken, {
        nationScope: nationId,
      });
      onSnapshot(next);
      setComTitle('');
      setComBody('');
      onNotify(`Comunicado oficial de ${nat.name} publicado na Gazeta Regional!`);
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Erro ao publicar comunicado regional.');
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="space-y-5">
      <InstitutionBanner
        src={nat.executiveBanner}
        alt={`${nat.executiveName} — ${nat.executiveSeat}`}
        eyebrow={`${nat.executiveName} · ${nat.executiveSeat}`}
        title={nat.executiveName}
        heightClass="h-48 sm:h-56"
        badge={
          <span className="px-3 py-1.5 rounded-xl bg-[#182C61]/85/80 border border-[#d4af37]/50 text-[#f3d479] text-xs font-bold whitespace-nowrap backdrop-blur-sm">
            1º PM: {natState.firstMinisterName || 'Vago'}
          </span>
        }
      />

      <InstitutionInternalElectionBanner
        institutionKeys={[`${nationId}_fm`]}
        world={world}
        me={me}
        citizens={citizens}
        internalElections={internalElections}
        isRoyalAdmin={isRoyalAdmin}
        sessionToken={sessionToken}
        onSnapshot={onSnapshot}
        onNotify={onNotify}
      />

      {/* Grade compacta de ícones coloridos (padrão 10 Downing Street) */}
      <div className="grid grid-cols-3 sm:grid-cols-6 gap-1.5 sm:gap-2">
        {[
          { id: 'chefia' as const, label: 'Chefia', icon: Building2, iconColor: 'text-sky-400', bgTint: 'bg-sky-500/15' },
          { id: 'nomeacoes' as const, label: 'Nomeações de Gabinete', icon: Crown, iconColor: 'text-[#F5D77A]', bgTint: 'bg-[#D4AF37]/20' },
          { id: 'secretarias' as const, label: 'Secretarias', icon: Briefcase, iconColor: 'text-indigo-400', bgTint: 'bg-indigo-500/15' },
          { id: 'tesouro' as const, label: 'Tesouro', icon: Wallet, iconColor: 'text-emerald-400', bgTint: 'bg-emerald-500/15' },
          { id: 'impostos' as const, label: 'Impostos', icon: Receipt, iconColor: 'text-amber-400', bgTint: 'bg-amber-500/15' },
          { id: 'decretos' as const, label: 'Decretos', icon: ScrollText, iconColor: 'text-blue-400', bgTint: 'bg-blue-500/15' },
        ].map((tile) => {
          const Icon = tile.icon;
          const active = execTab === tile.id;
          return (
            <button
              key={tile.id}
              type="button"
              onClick={() => setExecTab(tile.id)}
              className={`rounded-xl px-1 py-2 sm:py-2.5 flex flex-col items-center justify-center gap-1 border transition-all text-center ${
                active
                  ? 'bg-[#182C61]/85 border-[#d4af37] ring-1 ring-[#d4af37]/45 shadow-md'
                  : 'bg-[#182C61]/85/80 border-blue-400/20 hover:border-blue-300/45 hover:bg-[#1e3a8a]/55'
              }`}
            >
              <span className={`w-7 h-7 sm:w-8 sm:h-8 rounded-lg ${tile.bgTint} flex items-center justify-center shrink-0`}>
                <Icon className={`w-4 h-4 ${tile.iconColor}`} />
              </span>
              <span className={`text-[9.5px] sm:text-[11px] font-bold leading-tight ${active ? 'text-[#f3d479]' : 'text-slate-200'}`}>
                {tile.label}
              </span>
            </button>
          );
        })}
      </div>

      {/* ABA: Nomeações de Gabinete (Rito Constitucional Monárquico / D'Hondt) */}
      {execTab === 'nomeacoes' && (
        <CabinetNominationsPanel
          scope={nationId}
          world={world}
          me={me}
          citizens={citizens}
          isRoyalAdmin={isRoyalAdmin}
          onSnapshot={onSnapshot}
          onNotify={onNotify}
        />
      )}

      {/* ABA 1: Chefia (Exclusivamente 1º PM Regional e 2º Vice-PM Regional) */}
      {execTab === 'chefia' && (
        <div className="space-y-4">
      {/* Chefia do Executivo Regional em destaque (Primeiro-Ministro & Vice-Primeiro-Ministro Regional) */}
      {(() => {
        const fmCit = natState.firstMinisterId
          ? citizens.find((c) => c.userId === natState.firstMinisterId)
          : undefined;
        const fmParty = fmCit?.party || 'IND';
        const fmUnaffiliated = isUnaffiliatedParty(fmParty);
        const fmPartyObj = getParty(fmParty);

        const dfmCit = natState.deputyFirstMinisterId
          ? citizens.find((c) => c.userId === natState.deputyFirstMinisterId)
          : undefined;
        const dfmParty = dfmCit?.party || 'IND';
        const dfmUnaffiliated = isUnaffiliatedParty(dfmParty);
        const dfmPartyObj = getParty(dfmParty);

        return (
          <div className="bg-[var(--card)] border border-[var(--line)] rounded-2xl p-4 sm:p-5 space-y-3">
            <div className="text-[11px] font-bold uppercase tracking-wider text-amber-300">
              Chefia do Executivo Regional · {nat.executiveName}
            </div>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-3 text-xs">
              <div className="p-3.5 rounded-xl bg-amber-500/10 border border-amber-400/40 flex items-center gap-3">
                {natState.firstMinisterId && natState.firstMinisterName ? (
                  <CitizenAvatar
                    avatarUrl={fmCit?.avatarUrl}
                    avatar={fmCit?.avatar}
                    name={natState.firstMinisterName}
                    partyColor={fmUnaffiliated ? '#64748B' : fmPartyObj.color}
                    sizeClass="w-12 h-12"
                    textClass="text-lg"
                    roundedClass="rounded-xl"
                  />
                ) : (
                  <div className="w-12 h-12 rounded-xl border border-dashed border-amber-400/40 bg-[var(--paper)] flex items-center justify-center text-xs font-bold text-amber-300 shrink-0">
                    1º
                  </div>
                )}
                <div className="min-w-0">
                  <div className="text-[10px] font-bold uppercase tracking-wider text-amber-300">
                    Primeiro-Ministro {nat.id === 'scotland' ? 'da Escócia' : nat.id === 'wales' ? 'do País de Gales' : 'da Irlanda do Norte'}
                  </div>
                  <div className="font-bold text-sm text-white truncate">
                    {natState.firstMinisterName || 'Vago (Aguardando Eleição)'}
                  </div>
                  {natState.firstMinisterId && (
                    <div className="mt-1">
                      {!fmUnaffiliated ? (
                        <span
                          className="px-2 py-0.5 rounded text-[10px] font-bold text-white"
                          style={{ backgroundColor: fmPartyObj.color }}
                        >
                          {fmPartyObj.shortName}
                        </span>
                      ) : (
                        <span className="text-[10px] text-[var(--ink-soft)]">Sem partido</span>
                      )}
                    </div>
                  )}
                </div>
              </div>

              <div className="p-3.5 rounded-xl bg-sky-500/10 border border-sky-400/35 space-y-2.5">
                <div className="flex items-center gap-3">
                  {natState.deputyFirstMinisterId && natState.deputyFirstMinisterName ? (
                    <CitizenAvatar
                      avatarUrl={dfmCit?.avatarUrl}
                      avatar={dfmCit?.avatar}
                      name={natState.deputyFirstMinisterName}
                      partyColor={dfmUnaffiliated ? '#64748B' : dfmPartyObj.color}
                      sizeClass="w-12 h-12"
                      textClass="text-lg"
                      roundedClass="rounded-xl"
                    />
                  ) : (
                    <div className="w-12 h-12 rounded-xl border border-dashed border-sky-400/40 bg-[var(--paper)] flex items-center justify-center text-xs font-bold text-sky-300 shrink-0">
                      2º
                    </div>
                  )}
                  <div className="min-w-0 flex-1">
                    <div className="text-[10px] font-bold uppercase tracking-wider text-sky-300">
                      Vice-Primeiro-Ministro {nat.id === 'scotland' ? 'da Escócia' : nat.id === 'wales' ? 'do País de Gales' : 'da Irlanda do Norte'}
                    </div>
                    <div className="font-bold text-sm text-white truncate">
                      {natState.deputyFirstMinisterName || 'Cargo Vago'}
                    </div>
                    {natState.deputyFirstMinisterId && (
                      <div className="mt-1">
                        {!dfmUnaffiliated ? (
                          <span
                            className="px-2 py-0.5 rounded text-[10px] font-bold text-white"
                            style={{ backgroundColor: dfmPartyObj.color }}
                          >
                            {dfmPartyObj.shortName}
                          </span>
                        ) : (
                          <span className="text-[10px] text-[var(--ink-soft)]">Sem partido</span>
                        )}
                      </div>
                    )}
                  </div>
                </div>
                {(isFm || isRoyalAdmin) && (
                  <div className="flex flex-wrap gap-1.5 pt-2 border-t border-white/10">
                    <select
                      value={deputyFmPick}
                      onChange={(e) => setDeputyFmPick(e.target.value)}
                      className="flex-1 min-w-[150px] px-2.5 py-1.5 rounded-lg border border-[var(--line)] bg-[var(--paper)] text-[11px]"
                    >
                      <option value="">Selecionar cidadão de {nat.name}...</option>
                      {nationCitizens.map((c) => (
                        <option key={c.userId} value={c.userId}>
                          {c.politicalName} ({getPartyCodeOrLabel(c.party)})
                        </option>
                      ))}
                    </select>
                    <button
                      type="button"
                      disabled={busy || !deputyFmPick}
                      onClick={() => handleAppointDeputyFM(deputyFmPick)}
                      className="px-2.5 py-1.5 rounded-lg bg-sky-600 hover:bg-sky-500 text-white text-[11px] font-bold disabled:opacity-50"
                    >
                      Nomear Vice-Primeiro-Ministro Regional
                    </button>
                    {natState.deputyFirstMinisterId && (
                      <button
                        type="button"
                        disabled={busy}
                        onClick={() => handleAppointDeputyFM(null)}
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
        </div>
      )}

      {/* ABA 2: Secretarias de Estado Regionais */}
      {execTab === 'secretarias' && (
        <div className="space-y-5">
      {/* 1. Gabinete Regional: 6 Secretarias Individualizadas */}
      <div className="bg-[var(--card)] border border-[var(--line)] rounded-2xl p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h3 className="font-display text-lg font-bold text-white">
              Gabinete Regional & 6 Secretarias Individualizadas · {nat.name}
            </h3>
            <p className="text-xs text-[var(--ink-soft)]">
              Pastas separadas (sem Saúde, Transporte ou Judiciário). Somente cidadãos residentes em {nat.name} podem ser nomeados pelo(a) Primeiro-Ministro(a) Regional.
            </p>
          </div>
          <span className="text-[11px] font-mono-num text-amber-300">
            {nationCitizens.length} cidadão(ãs) elegível(is) em {nat.name}
          </span>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3">
          {REGIONAL_MINISTRIES.map((rm) => {
            const holder = natState.cabinet?.[rm.id];
            const holderCit = holder ? citizens.find((c) => c.userId === holder.userId) : undefined;
            const holderParty = holder ? getParty(holder.party) : null;
            const holderUnaffiliated = holder ? isUnaffiliatedParty(holder.party) : true;
            const pickedUid = appointPick[rm.id] || '';
            return (
              <div
                key={rm.id}
                className="p-4 rounded-xl bg-[var(--paper)] border border-[var(--line)] flex flex-col justify-between gap-3 text-xs"
              >
                <div className="space-y-2">
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-bold text-white">{rm.shortLabel}</span>
                    <span
                      className="px-2 py-0.5 rounded text-[10px] font-mono-num font-bold text-white"
                      style={{ backgroundColor: rm.color }}
                    >
                      Verba: {formatGBP(holder?.budgetGBP || 0)}
                    </span>
                  </div>
                  <div className="text-[11px] text-[var(--ink-soft)]">{rm.department}</div>
                  <div className="pt-1.5 border-t border-[var(--line)] text-xs">
                    {holder ? (
                      <div className="flex items-center justify-between gap-2">
                        <div className="flex items-center gap-2 min-w-0">
                          <CitizenAvatar
                            avatarUrl={holderCit?.avatarUrl}
                            avatar={holderCit?.avatar}
                            name={holder.nome}
                            partyColor={holderUnaffiliated ? '#64748B' : holderParty?.color}
                            sizeClass="w-8 h-8"
                            textClass="text-sm"
                            roundedClass="rounded-lg"
                          />
                          <div className="min-w-0">
                            <div className="text-[10px] text-amber-300 font-semibold truncate">
                              Secretário(a) de {rm.shortLabel}
                            </div>
                            <div className="font-bold text-white truncate">{holder.nome}</div>
                          </div>
                        </div>
                        {!holderUnaffiliated ? (
                          <span
                            className="px-1.5 py-0.5 rounded text-[9px] font-bold text-white shrink-0"
                            style={{ backgroundColor: holderParty?.color }}
                          >
                            {holderParty?.code}
                          </span>
                        ) : (
                          <span className="text-[10px] text-[var(--ink-soft)] shrink-0">Sem partido</span>
                        )}
                      </div>
                    ) : (
                      <span className="text-amber-300 font-medium inline-flex items-center gap-1">
                        <UserCheck className="w-3.5 h-3.5 shrink-0" /> Pasta Vaga
                      </span>
                    )}
                  </div>
                </div>

                {isFm && (
                  <div className="space-y-2 pt-2 border-t border-[var(--line)]">
                    <div className="flex gap-1.5">
                      <select
                        value={pickedUid}
                        onChange={(e) => setAppointPick((p) => ({ ...p, [rm.id]: e.target.value }))}
                        className="flex-1 min-w-0 px-2.5 py-1.5 rounded-lg border border-[var(--line)] bg-[var(--card)] text-[11px]"
                      >
                        <option value="">Selecionar cidadão de {nat.name}...</option>
                        {nationCitizens.map((c) => (
                          <option key={c.userId} value={c.userId}>
                            {c.politicalName} ({getPartyCodeOrLabel(c.party)})
                          </option>
                        ))}
                      </select>
                      <button
                        type="button"
                        disabled={busy || !pickedUid}
                        onClick={() => handleAppointOrDismiss(rm.id, pickedUid)}
                        className="px-2.5 py-1.5 rounded-lg bg-[#012169] hover:bg-[#0B2D7A] text-white text-[11px] font-bold disabled:opacity-50 whitespace-nowrap shrink-0"
                      >
                        Nomear
                      </button>
                    </div>
                    {holder && (
                      <button
                        type="button"
                        disabled={busy}
                        onClick={() => handleAppointOrDismiss(rm.id, null)}
                        className="w-full py-1.5 rounded-lg bg-rose-600/20 hover:bg-rose-600/35 border border-rose-500/40 text-rose-200 text-[11px] font-bold inline-flex items-center justify-center gap-1"
                      >
                        <UserMinus className="w-3.5 h-3.5" />
                        <span>Exonerar Titular</span>
                      </button>
                    )}
                  </div>
                )}
              </div>
            );
          })}
        </div>
      </div>

      {/* 2. Painel Setorial por Secretaria Regional & Minutas */}
      <div className="bg-[var(--card)] border border-[var(--line)] rounded-2xl p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <Briefcase className="w-5 h-5 text-amber-300" />
            <div>
              <h3 className="font-display text-lg font-bold text-white">
                Painel Próprio das Secretarias Regionais
              </h3>
              <p className="text-xs text-[var(--ink-soft)]">
                Selecione uma pasta para executar atos setoriais com a verba da secretaria e encaminhar minutas ao(à) Primeiro-Ministro(a).
              </p>
            </div>
          </div>
        </div>

        <div className="flex flex-wrap gap-1.5">
          {REGIONAL_MINISTRIES.map((rm) => {
            const active = activeMinistryId === rm.id;
            return (
              <button
                key={rm.id}
                type="button"
                onClick={() => setActiveMinistryId(rm.id)}
                className={`px-3 py-1.5 rounded-xl text-xs font-bold whitespace-nowrap transition-all ${
                  active
                    ? 'bg-amber-400 text-slate-950'
                    : 'bg-[var(--paper)] border border-[var(--line)] text-[var(--ink-soft)] hover:text-white'
                }`}
              >
                {rm.shortLabel}
              </button>
            );
          })}
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 text-xs">
          {/* Painel da Secretaria Selecionada */}
          <div className="lg:col-span-6 p-4 rounded-xl bg-[var(--paper)] border border-[var(--line)] space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <div className="font-bold text-sm text-white">{activeMinistryMeta.department}</div>
                <div className="text-[11px] text-[var(--ink-soft)]">
                  Titular: <strong className="text-white">{activeMinistryHolder?.nome || 'Vago'}</strong>
                </div>
              </div>
              <span className="px-2.5 py-1 rounded-lg bg-emerald-500/20 text-emerald-300 font-mono-num font-bold">
                Orçamento da Pasta: {formatGBP(activeMinistryHolder?.budgetGBP || 0)}
              </span>
            </div>

            {canOperateActiveMinistry ? (
              <>
                <div className="space-y-2">
                  <div className="text-[11px] font-bold text-amber-300">Programas & Ações Prontas da Pasta</div>
                  {activeMinistryMeta.actions.map((act) => (
                    <div
                      key={act.id}
                      className="p-3 rounded-xl bg-[var(--card)] border border-[var(--line)] flex flex-wrap items-center justify-between gap-2"
                    >
                      <div className="min-w-0 flex-1">
                        <div className="font-bold text-white">{act.label}</div>
                        <div className="text-[11px] text-[var(--ink-soft)]">{act.description}</div>
                      </div>
                      <button
                        type="button"
                        disabled={busy}
                        onClick={() => handleRunMinistryAction(act.label, act.description, act.defaultCostGBP)}
                        className="px-3 py-1.5 rounded-lg bg-[#012169] hover:bg-[#0B2D7A] text-white font-bold whitespace-nowrap shrink-0"
                      >
                        Executar ({formatGBP(act.defaultCostGBP)})
                      </button>
                    </div>
                  ))}
                </div>

                <form
                  onSubmit={(e) => {
                    e.preventDefault();
                    if (!customActTitle.trim() || !customActDesc.trim()) return;
                    void handleRunMinistryAction(customActTitle, customActDesc, Number(customActCost) || 0);
                  }}
                  className="space-y-2 pt-2 border-t border-[var(--line)]"
                >
                  <div className="text-[11px] font-bold text-sky-300">Executar Ação Administrativa Personalizada</div>
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                    <input
                      type="text"
                      required
                      value={customActTitle}
                      onChange={(e) => setCustomActTitle(e.target.value)}
                      placeholder="Título da ação"
                      className="sm:col-span-2 px-3 py-1.5 rounded-lg border border-[var(--line)] bg-[var(--card)]"
                    />
                    <input
                      type="number"
                      min={0}
                      value={customActCost}
                      onChange={(e) => setCustomActCost(e.target.value)}
                      placeholder="Custo £"
                      className="px-3 py-1.5 rounded-lg border border-[var(--line)] bg-[var(--card)] font-mono-num"
                    />
                  </div>
                  <textarea
                    rows={2}
                    required
                    value={customActDesc}
                    onChange={(e) => setCustomActDesc(e.target.value)}
                    placeholder="Descrição técnica da medida administrativa..."
                    className="w-full px-3 py-1.5 rounded-lg border border-[var(--line)] bg-[var(--card)]"
                  />
                  <button
                    type="submit"
                    disabled={busy}
                    className="px-3.5 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white font-bold"
                  >
                    Executar & Publicar na Gazeta Regional
                  </button>
                </form>

                <form
                  onSubmit={handleCreateRegionalMinuta}
                  className="space-y-2 pt-2 border-t border-[var(--line)]"
                >
                  <div className="text-[11px] font-bold text-amber-300">
                    Enviar Minuta / Projeto da Pasta ao Primeiro-Ministro Regional
                  </div>
                  <select
                    value={minType}
                    onChange={(e) => setMinType(e.target.value as MinutaType)}
                    className="w-full px-3 py-1.5 rounded-lg border border-[var(--line)] bg-[var(--card)]"
                  >
                    {REGIONAL_MINUTA_TYPES.map((mt) => (
                      <option key={mt.id} value={mt.id}>
                        {mt.label}
                      </option>
                    ))}
                  </select>
                  <input
                    type="text"
                    required
                    value={minTitle}
                    onChange={(e) => setMinTitle(e.target.value)}
                    placeholder="Título da minuta regional"
                    className="w-full px-3 py-1.5 rounded-lg border border-[var(--line)] bg-[var(--card)]"
                  />
                  <textarea
                    rows={2}
                    required
                    value={minBody}
                    onChange={(e) => setMinBody(e.target.value)}
                    placeholder="Justificativa e texto proposto..."
                    className="w-full px-3 py-1.5 rounded-lg border border-[var(--line)] bg-[var(--card)]"
                  />
                  <button
                    type="submit"
                    disabled={busy}
                    className="px-3.5 py-1.5 rounded-lg bg-amber-400 hover:bg-amber-300 text-slate-950 font-bold"
                  >
                    Enviar Minuta Setorial
                  </button>
                </form>
              </>
            ) : (
              <div className="p-3 rounded-xl bg-[var(--card)] border border-[var(--line)] text-[var(--ink-soft)]">
                Somente o(a) titular da {activeMinistryMeta.shortLabel} ou o(a) Primeiro-Ministro(a) de {nat.name} pode operar os comandos desta Secretaria.
              </div>
            )}
          </div>

          {/* Minutas Pendentes + Histórico de Atos Setoriais */}
          <div className="lg:col-span-6 space-y-3">
            <div className="p-4 rounded-xl bg-[var(--paper)] border border-[var(--line)] space-y-2.5">
              <div className="font-bold text-white">
                Minutas & Projetos das Secretarias ({regionalMinutas.length})
              </div>
              {regionalMinutas.length === 0 ? (
                <p className="text-[var(--ink-soft)]">Nenhuma minuta setorial protocolada nesta região.</p>
              ) : (
                <div className="space-y-2 max-h-56 overflow-y-auto">
                  {regionalMinutas.map((m) => (
                    <div
                      key={m.id}
                      className="p-3 rounded-lg bg-[var(--card)] border border-[var(--line)] space-y-1.5"
                    >
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <span className="font-bold text-amber-200">{m.title}</span>
                        <span
                          className={`px-2 py-0.5 rounded text-[10px] font-bold uppercase ${
                            m.status === 'approved'
                              ? 'bg-emerald-600 text-white'
                              : m.status === 'rejected'
                              ? 'bg-rose-600 text-white'
                              : 'bg-amber-400 text-slate-950'
                          }`}
                        >
                          {m.status === 'approved'
                            ? 'Aprovada'
                            : m.status === 'rejected'
                            ? 'Devolvida'
                            : 'Aguardando PM'}
                        </span>
                      </div>
                      <div className="text-[11px] text-[var(--ink-soft)]">
                        {m.ministryLabel} · por {m.authorName}
                      </div>
                      <p className="text-[var(--ink-soft)]">{m.body}</p>
                      {m.status === 'pending_pm' && isFm && (
                        <div className="flex flex-wrap gap-2 pt-1">
                          <input
                            type="text"
                            value={minNoteDraft[m.id] || ''}
                            onChange={(e) => setMinNoteDraft((p) => ({ ...p, [m.id]: e.target.value }))}
                            placeholder="Despacho opcional"
                            className="flex-1 min-w-[140px] px-2.5 py-1 rounded border border-[var(--line)] bg-[var(--paper)]"
                          />
                          <button
                            type="button"
                            disabled={busy}
                            onClick={() => handleReviewRegionalMinuta(m.id, 'approved')}
                            className="px-2.5 py-1 rounded bg-emerald-600 text-white font-bold"
                          >
                            Aprovar
                          </button>
                          <button
                            type="button"
                            disabled={busy}
                            onClick={() => handleReviewRegionalMinuta(m.id, 'rejected')}
                            className="px-2.5 py-1 rounded bg-rose-600 text-white font-bold"
                          >
                            Devolver
                          </button>
                        </div>
                      )}
                    </div>
                  ))}
                </div>
              )}
            </div>

            <div className="p-4 rounded-xl bg-[var(--paper)] border border-[var(--line)] space-y-2.5">
              <div className="font-bold text-white">
                Atos Administrativos Executados ({regionalActionLogs.length})
              </div>
              {regionalActionLogs.length === 0 ? (
                <p className="text-[var(--ink-soft)]">Nenhuma execução administrativa registrada ainda.</p>
              ) : (
                <div className="space-y-2 max-h-52 overflow-y-auto">
                  {regionalActionLogs.slice(0, 12).map((log) => (
                    <div
                      key={log.id}
                      className="p-2.5 rounded-lg bg-[var(--card)] border border-[var(--line)] space-y-1"
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="font-bold text-white">{log.actionTitle}</span>
                        {log.costGBP > 0 && (
                          <span className="font-mono-num text-emerald-300 font-bold">
                            -{formatGBP(log.costGBP)}
                          </span>
                        )}
                      </div>
                      <div className="text-[11px] text-amber-200">{log.ministryLabel}</div>
                      <p className="text-[11px] text-[var(--ink-soft)]">{log.description}</p>
                      <div className="text-[10px] text-[var(--ink-soft)]">Responsável: {log.authorName}</div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        </div>
      </div>
        </div>
      )}

      {/* ABA 3: Tesouro Regional */}
      {execTab === 'tesouro' && (
        <div className="space-y-5">
          {/* 3 indicadores lado a lado em 3 colunas compactas */}
          <div className="grid grid-cols-3 gap-2 sm:gap-3 text-xs">
            <div className="rounded-xl bg-[#182C61]/85 border border-emerald-400/35 p-2.5 sm:p-3.5 min-w-0">
              <div className="text-[9.5px] sm:text-[11px] font-semibold uppercase tracking-wider text-emerald-300 leading-tight">
                Tesouro Regional
              </div>
              <div className="font-display text-xs sm:text-xl font-bold font-mono-num text-white mt-0.5 truncate" title={formatGBP(natState.treasuryBalance)}>
                {formatGBP(natState.treasuryBalance)}
              </div>
            </div>
            <div className="rounded-xl bg-[#182C61]/85 border border-amber-400/35 p-2.5 sm:p-3.5 min-w-0">
              <div className="text-[9.5px] sm:text-[11px] font-semibold uppercase tracking-wider text-amber-300 leading-tight">
                Alíquota Regional
              </div>
              <div className="font-display text-sm sm:text-xl font-bold font-mono-num text-[#f3d479] mt-0.5">
                {natState.taxRate ?? 20}%
              </div>
            </div>
            <div className="rounded-xl bg-[#182C61]/85 border border-sky-400/35 p-2.5 sm:p-3.5 min-w-0">
              <div className="text-[9.5px] sm:text-[11px] font-semibold uppercase tracking-wider text-sky-300 leading-tight">
                Secretarias Ocupadas
              </div>
              <div className="font-display text-sm sm:text-xl font-bold font-mono-num text-sky-200 mt-0.5">
                {cabinetCount}/{REGIONAL_MINISTRIES.length}
              </div>
            </div>
          </div>

          {/* Extrato & Fluxo Financeiro Regional */}
          <div className="rounded-2xl bg-[#182C61]/85 border border-blue-400/25 p-4 sm:p-5 space-y-3 shadow-md text-xs">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="text-xs font-bold uppercase tracking-wider text-[#d4af37]">
                Extrato &amp; Fluxo Financeiro Regional · {nat.name}
              </div>
              <span className="text-[10px] font-mono-num text-slate-300">
                {regionalFlowEntries.length} movimentação(ões)
              </span>
            </div>
            {regionalFlowEntries.length === 0 ? (
              <div className="p-3.5 rounded-xl bg-[#182C61]/85 border border-blue-400/20 text-slate-300">
                Nenhuma movimentação financeira regional registrada ainda. Repasses, folhas salariais e execuções das secretarias aparecerão aqui automaticamente.
              </div>
            ) : (
              <div className="space-y-2 max-h-56 overflow-y-auto pr-1">
                {regionalFlowEntries.slice(0, 12).map((row) => (
                  <div
                    key={row.id}
                    className="p-2.5 rounded-xl bg-[#182C61]/85 border border-blue-400/20 flex items-center justify-between gap-3"
                  >
                    <div className="flex items-center gap-2.5 min-w-0">
                      <div
                        className={`w-7 h-7 rounded-lg flex items-center justify-center shrink-0 ${
                          row.isInflow
                            ? 'bg-emerald-500/20 text-emerald-300 border border-emerald-400/30'
                            : 'bg-rose-500/20 text-rose-300 border border-rose-400/30'
                        }`}
                      >
                        {row.isInflow ? <ArrowDownLeft className="w-3.5 h-3.5" /> : <ArrowUpRight className="w-3.5 h-3.5" />}
                      </div>
                      <div className="min-w-0">
                        <div className="font-semibold text-white leading-snug break-words">{row.title}</div>
                        <div className="text-[10px] text-slate-400">{row.meta}</div>
                      </div>
                    </div>
                    <span className={`font-mono-num font-bold shrink-0 ${row.isInflow ? 'text-emerald-300' : 'text-rose-300'}`}>
                      {row.isInflow ? '+' : '-'} {formatGBP(row.amountGBP)}
                    </span>
                  </div>
                ))}
              </div>
            )}
          </div>

      {/* 3. Orçamento Regional, Folha Salarial & Contratos / Licitações */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 text-xs">
        <div className="lg:col-span-7 bg-[var(--card)] border border-[var(--line)] rounded-2xl p-5 space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <Wallet className="w-5 h-5 text-emerald-400" />
              <h3 className="font-display text-lg font-bold text-white">
                Orçamento Regional, Tributação & Folha ({nat.name})
              </h3>
            </div>
            <span className="px-2.5 py-1 rounded-full bg-emerald-500/20 text-emerald-300 font-mono-num font-bold">
              {formatGBP(natState.treasuryBalance)}
            </span>
          </div>

          {(isFm || isRegFinance) && (
            <form
              onSubmit={handleProposeRegionalBudget}
              className="p-4 rounded-xl bg-[var(--paper)] border border-[var(--line)] space-y-3"
            >
              <div className="font-bold text-amber-300">Propor Orçamento Regional</div>
              <div className="grid grid-cols-1 sm:grid-cols-12 gap-2">
                <input
                  type="text"
                  required
                  value={budTitle}
                  onChange={(e) => setBudTitle(e.target.value)}
                  placeholder="Título do Orçamento Regional"
                  className="sm:col-span-6 px-3 py-1.5 rounded-lg border border-[var(--line)] bg-[var(--card)]"
                />
                <input
                  type="text"
                  value={budSummary}
                  onChange={(e) => setBudSummary(e.target.value)}
                  placeholder="Diretrizes fiscais"
                  className="sm:col-span-4 px-3 py-1.5 rounded-lg border border-[var(--line)] bg-[var(--card)]"
                />
                <input
                  type="text"
                  inputMode="decimal"
                  value={budTaxRate}
                  onChange={(e) => setBudTaxRate(e.target.value)}
                  placeholder="20"
                  title="Alíquota %"
                  className="sm:col-span-2 px-3 py-1.5 rounded-lg border border-[var(--line)] bg-[var(--card)] font-mono-num"
                />
              </div>

              <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
                {REGIONAL_MINISTRIES.map((rm) => (
                  <label key={rm.id} className="block">
                    <span className="text-[10px] text-[var(--ink-soft)] truncate block">Verba · {rm.shortLabel}</span>
                    <input
                      type="number"
                      min={0}
                      value={budAllocs[rm.id] || '0'}
                      onChange={(e) => setBudAllocs((p) => ({ ...p, [rm.id]: e.target.value }))}
                      className="mt-0.5 w-full px-2.5 py-1 rounded-lg border border-[var(--line)] bg-[var(--card)] font-mono-num"
                    />
                  </label>
                ))}
              </div>

              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                <label className="block">
                  <span className="text-[10px] text-[var(--ink-soft)]">Salário PM Regional</span>
                  <input
                    type="number"
                    min={0}
                    value={salFM}
                    onChange={(e) => setSalFM(e.target.value)}
                    className="mt-0.5 w-full px-2.5 py-1 rounded-lg border border-[var(--line)] bg-[var(--card)] font-mono-num"
                  />
                </label>
                <label className="block">
                  <span className="text-[10px] text-[var(--ink-soft)]">Salário Pres. Casa</span>
                  <input
                    type="number"
                    min={0}
                    value={salPresiding}
                    onChange={(e) => setSalPresiding(e.target.value)}
                    className="mt-0.5 w-full px-2.5 py-1 rounded-lg border border-[var(--line)] bg-[var(--card)] font-mono-num"
                  />
                </label>
                <label className="block">
                  <span className="text-[10px] text-[var(--ink-soft)]">Salário Secretários</span>
                  <input
                    type="number"
                    min={0}
                    value={salSec}
                    onChange={(e) => setSalSec(e.target.value)}
                    className="mt-0.5 w-full px-2.5 py-1 rounded-lg border border-[var(--line)] bg-[var(--card)] font-mono-num"
                  />
                </label>
                <label className="block">
                  <span className="text-[10px] text-[var(--ink-soft)]">Salário Deputados</span>
                  <input
                    type="number"
                    min={0}
                    value={salMp}
                    onChange={(e) => setSalMp(e.target.value)}
                    className="mt-0.5 w-full px-2.5 py-1 rounded-lg border border-[var(--line)] bg-[var(--card)] font-mono-num"
                  />
                </label>
              </div>

              <button
                type="submit"
                disabled={busy}
                className="px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white font-bold"
              >
                Enviar Orçamento Regional à Votação
              </button>
            </form>
          )}

          {regionalBudgets.length === 0 ? (
            <p className="text-[var(--ink-soft)]">Nenhum orçamento regional protocolado até o momento.</p>
          ) : (
            <div className="space-y-2.5">
              {regionalBudgets.map((b) => {
                const voted = b.votedBy.includes(me.userId);
                return (
                  <div key={b.id} className="p-3.5 rounded-xl bg-[var(--paper)] border border-[var(--line)] space-y-2">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div>
                        <span className="font-bold text-white">{b.title}</span>
                        <span className="text-[var(--ink-soft)]"> · Alíquota {b.taxRatePct}%</span>
                      </div>
                      <span
                        className={`px-2 py-0.5 rounded-full text-[10px] font-bold uppercase ${
                          b.status === 'approved'
                            ? 'bg-emerald-600 text-white'
                            : b.status === 'rejected'
                            ? 'bg-rose-600 text-white'
                            : 'bg-amber-400 text-slate-950'
                        }`}
                      >
                        {b.status === 'approved' ? 'Aprovado' : b.status === 'rejected' ? 'Rejeitado' : 'Em Votação'}
                      </span>
                    </div>
                    <p className="text-[var(--ink-soft)]">{b.summary}</p>
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <span className="font-mono-num text-[11px] text-[var(--ink-soft)]">
                        Votos: Sim {b.yesVotes} / Não {b.noVotes}
                      </span>
                      <div className="flex flex-wrap gap-1.5">
                        {b.status === 'voting' && isRegVoter && !voted && (
                          <>
                            <button
                              type="button"
                              disabled={busy}
                              onClick={() => handleVoteRegionalBudget(b.id, true)}
                              className="px-2.5 py-1 rounded bg-emerald-600 text-white font-bold"
                            >
                              Aprovar
                            </button>
                            <button
                              type="button"
                              disabled={busy}
                              onClick={() => handleVoteRegionalBudget(b.id, false)}
                              className="px-2.5 py-1 rounded bg-rose-600 text-white font-bold"
                            >
                              Reprovar
                            </button>
                          </>
                        )}
                        {b.status === 'approved' && !b.payrollPaidAt && (isFm || isRegFinance) && (
                          <button
                            type="button"
                            disabled={busy}
                            onClick={() => handlePayRegionalPayroll(b.id)}
                            className="px-3 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white font-bold"
                          >
                            Executar Folha & Repasses às Pastas
                          </button>
                        )}
                        {b.payrollPaidAt && (
                          <span className="inline-flex items-center gap-1 text-emerald-300 font-bold">
                            <CheckCircle2 className="w-3.5 h-3.5" />
                            <span>Executado por {b.payrollPaidByName}</span>
                          </span>
                        )}
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>

        {/* Contratos Abertos & Licitações Regionais */}
        <div className="lg:col-span-5 bg-[var(--card)] border border-[var(--line)] rounded-2xl p-5 space-y-4">
          <div className="flex items-center gap-2">
            <Building2 className="w-5 h-5 text-amber-300" />
            <h3 className="font-display text-lg font-bold text-white">
              Contratos Públicos & Licitações · {nat.name}
            </h3>
          </div>

          {(isFm || isRegFinance) ? (
            <>
              <form
                onSubmit={handleCreateRegionalContract}
                className="p-3.5 rounded-xl bg-[var(--paper)] border border-[var(--line)] space-y-2"
              >
                <div className="font-bold text-amber-300">Contratar Empresa do Cartório (Tesouro Regional)</div>
                <select
                  required
                  value={contractCompanyId}
                  onChange={(e) => setContractCompanyId(e.target.value)}
                  className="w-full px-3 py-1.5 rounded-lg border border-[var(--line)] bg-[var(--card)]"
                >
                  <option value="">Selecionar empresa ativa...</option>
                  {authorizedCompanies.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.name}
                    </option>
                  ))}
                </select>
                <div className="grid grid-cols-3 gap-2">
                  <input
                    type="text"
                    required
                    value={contractTitle}
                    onChange={(e) => setContractTitle(e.target.value)}
                    placeholder="Objeto do contrato"
                    className="col-span-2 px-3 py-1.5 rounded-lg border border-[var(--line)] bg-[var(--card)]"
                  />
                  <input
                    type="number"
                    min={1}
                    value={contractAmount}
                    onChange={(e) => setContractAmount(e.target.value)}
                    placeholder="£ Valor"
                    className="px-3 py-1.5 rounded-lg border border-[var(--line)] bg-[var(--card)] font-mono-num"
                  />
                </div>
                <input
                  type="text"
                  required
                  value={contractDesc}
                  onChange={(e) => setContractDesc(e.target.value)}
                  placeholder="Descrição do acordo e entregas..."
                  className="w-full px-3 py-1.5 rounded-lg border border-[var(--line)] bg-[var(--card)]"
                />
                <button
                  type="submit"
                  disabled={busy}
                  className="w-full py-1.5 rounded-lg bg-[#012169] hover:bg-[#0B2D7A] text-white font-bold"
                >
                  Firmar Contrato & Transferir do Tesouro Regional
                </button>
              </form>

              <form
                onSubmit={handleCreateRegionalTender}
                className="p-3.5 rounded-xl bg-[var(--paper)] border border-[var(--line)] space-y-2"
              >
                <div className="font-bold text-emerald-300">Abrir Edital de Licitação Regional</div>
                <div className="grid grid-cols-3 gap-2">
                  <input
                    type="text"
                    required
                    value={tenderTitle}
                    onChange={(e) => setTenderTitle(e.target.value)}
                    placeholder="Título do edital"
                    className="col-span-2 px-3 py-1.5 rounded-lg border border-[var(--line)] bg-[var(--card)]"
                  />
                  <input
                    type="number"
                    min={100}
                    value={tenderBudget}
                    onChange={(e) => setTenderBudget(e.target.value)}
                    className="px-3 py-1.5 rounded-lg border border-[var(--line)] bg-[var(--card)] font-mono-num"
                  />
                </div>
                <input
                  type="text"
                  required
                  value={tenderDesc}
                  onChange={(e) => setTenderDesc(e.target.value)}
                  placeholder="Requisitos para propostas empresariais..."
                  className="w-full px-3 py-1.5 rounded-lg border border-[var(--line)] bg-[var(--card)]"
                />
                <button
                  type="submit"
                  disabled={busy}
                  className="w-full py-1.5 rounded-lg bg-emerald-600 text-white font-bold"
                >
                  Publicar Licitação de {nat.name}
                </button>
              </form>
            </>
          ) : (
            <p className="text-[var(--ink-soft)]">
              Contratos e licitações regionais são conduzidos pelo(a) Primeiro-Ministro(a) Regional ou pelo(a) Secretário(a) de Finanças.
            </p>
          )}

          {regionalTenders.length > 0 && (
            <div className="space-y-2 pt-2 border-t border-[var(--line)] max-h-52 overflow-y-auto">
              {regionalTenders.map((t) => (
                <div key={t.id} className="p-2.5 rounded-lg bg-[var(--paper)] border border-[var(--line)] space-y-1">
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-bold text-white">{t.title}</span>
                    <span className="font-mono-num text-emerald-300 font-bold">{formatGBP(t.budgetGBP)}</span>
                  </div>
                  <p className="text-[11px] text-[var(--ink-soft)]">{t.description}</p>
                  {t.status === 'awarded' ? (
                    <div className="text-amber-300 font-bold">Vencedora: {t.winnerCompanyName}</div>
                  ) : (
                    t.proposals.map((p) => (
                      <div key={p.id} className="flex items-center justify-between gap-2 bg-[var(--card)] p-1.5 rounded">
                        <span>
                          {p.companyName} · {formatGBP(p.bidGBP)}
                        </span>
                        {(isFm || isRegFinance) && (
                          <button
                            type="button"
                            disabled={busy}
                            onClick={async () => {
                              setBusy(true);
                              try {
                                const next = await awardPublicTender(t.id, p.id, sessionToken);
                                onSnapshot(next);
                                onNotify('Licitação regional adjudicada!');
                              } catch (err) {
                                onNotify(err instanceof Error ? err.message : 'Erro ao adjudicar.');
                              } finally {
                                setBusy(false);
                              }
                            }}
                            className="px-2 py-0.5 rounded bg-emerald-600 text-white font-bold"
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
        </div>
      )}

      {/* ABA 4: Impostos / Receita Regional (com trava de permissão) */}
      {execTab === 'impostos' && (
        <div className="space-y-4 text-xs">
          <div className="rounded-2xl bg-[#182C61]/85 border border-amber-400/35 p-4 sm:p-5 space-y-4 shadow-md">
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div className="space-y-1">
                <div className="flex items-center gap-2 text-[11px] font-bold uppercase tracking-wider text-[#d4af37]">
                  <Receipt className="w-4 h-4 text-amber-400 shrink-0" />
                  <span>Receita Regional · {nat.name}</span>
                </div>
                <h3 className="font-display text-lg sm:text-xl font-bold text-white">
                  Tributos, Imóveis &amp; Repasses Regionais
                </h3>
                <p className="text-slate-300">
                  Conectada às empresas sediadas e imóveis registrados em {nat.name}.
                </p>
              </div>
              <div className="rounded-xl bg-[#182C61]/85 border border-amber-400/30 px-3 py-2 shrink-0">
                <div className="text-[10px] font-bold uppercase tracking-wider text-amber-300">
                  Secretaria de Finanças
                </div>
                <div className="text-xs font-bold text-white">
                  {natState.cabinet?.finance?.nome || 'Cargo Vago'}
                </div>
              </div>
            </div>

            <div className="grid grid-cols-3 gap-2 sm:gap-3">
              <div className="rounded-xl bg-[#182C61]/85 border border-amber-400/25 p-2.5 sm:p-3.5 min-w-0">
                <div className="text-[9.5px] sm:text-[11px] font-semibold uppercase tracking-wider text-amber-300 leading-tight">
                  Alíquota Regional
                </div>
                <div className="font-display text-lg sm:text-2xl font-bold font-mono-num text-[#f3d479] mt-0.5">
                  {natState.taxRate ?? 20}%
                </div>
              </div>
              <div className="rounded-xl bg-[#182C61]/85 border border-indigo-400/25 p-2.5 sm:p-3.5 min-w-0">
                <div className="text-[9.5px] sm:text-[11px] font-semibold uppercase tracking-wider text-indigo-300 leading-tight">
                  Imóveis ({nat.name})
                </div>
                <div className="font-display text-lg sm:text-2xl font-bold font-mono-num text-white mt-0.5">
                  {regionalProperties.length}
                </div>
              </div>
              <div className="rounded-xl bg-[#182C61]/85 border border-emerald-400/25 p-2.5 sm:p-3.5 min-w-0">
                <div className="text-[9.5px] sm:text-[11px] font-semibold uppercase tracking-wider text-emerald-300 leading-tight">
                  Receita Est./Mês
                </div>
                <div className="font-display text-xs sm:text-xl font-bold font-mono-num text-emerald-300 mt-0.5 truncate" title={formatGBP(regionalMonthlyPropertyEst)}>
                  {formatGBP(regionalMonthlyPropertyEst)}
                </div>
              </div>
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
            <div className="rounded-2xl bg-[#182C61]/85 border border-indigo-400/25 p-4 space-y-2">
              <div className="flex items-start justify-between gap-2">
                <div className="flex items-center gap-2">
                  <span className="w-8 h-8 rounded-lg bg-indigo-500/20 border border-indigo-400/35 flex items-center justify-center">
                    <Home className="w-4 h-4 text-indigo-300" />
                  </span>
                  <div className="font-bold text-white">Imposto Residencial</div>
                </div>
                <span className="font-mono-num font-bold text-indigo-300 text-sm">
                  {formatGBP(regionalPropertyTaxGBP)}/mês
                </span>
              </div>
              <p className="text-[11px] text-slate-300 leading-relaxed">
                Cobrança mensal sobre imóveis e aluguéis em {nat.name}, revertida ao Tesouro Regional.
              </p>
              <div className="pt-2 border-t border-white/10 text-[11px] font-mono-num text-slate-300">
                {regionalProperties.length} imóvel(is) · {rentedRegionalProps} alugado(s)
              </div>
            </div>

            <div className="rounded-2xl bg-[#182C61]/85 border border-sky-400/25 p-4 space-y-2">
              <div className="flex items-start justify-between gap-2">
                <div className="flex items-center gap-2">
                  <span className="w-8 h-8 rounded-lg bg-sky-500/20 border border-sky-400/35 flex items-center justify-center">
                    <Percent className="w-4 h-4 text-sky-300" />
                  </span>
                  <div className="font-bold text-white">Alíquota Regional (Serviços)</div>
                </div>
                <span className="font-mono-num font-bold text-sky-300 text-sm">
                  {natState.taxRate ?? 20}%
                </span>
              </div>
              <p className="text-[11px] text-slate-300 leading-relaxed">
                Base regional incidente sobre empresas privadas, serviços e contratos sediados em {nat.name}.
              </p>
              <div className="pt-2 border-t border-white/10 text-[11px] font-mono-num text-slate-300">
                {regionalCompanies.length} empresa(s) · Pago: <strong className="text-emerald-300">{formatGBP(regionalCompaniesTaxPaid)}</strong>
                {regionalCompaniesTaxDebt > 0 && (
                  <span className="text-rose-300"> · Dívida: {formatGBP(regionalCompaniesTaxDebt)}</span>
                )}
              </div>
            </div>

            <div className="rounded-2xl bg-[#182C61]/85 border border-emerald-400/25 p-4 space-y-2">
              <div className="flex items-start justify-between gap-2">
                <div className="flex items-center gap-2">
                  <span className="w-8 h-8 rounded-lg bg-emerald-500/20 border border-emerald-400/35 flex items-center justify-center">
                    <Building2 className="w-4 h-4 text-emerald-300" />
                  </span>
                  <div className="font-bold text-white">Taxas Regionais &amp; Repasses</div>
                </div>
                <span className="font-mono-num font-bold text-emerald-300 text-sm">
                  {formatGBP(regionalServiceFeeGBP)}
                </span>
              </div>
              <p className="text-[11px] text-slate-300 leading-relaxed">
                Taxas de licenciamento regional e transferências orçamentárias oriundas da União.
              </p>
              <div className="pt-2 border-t border-white/10 text-[11px] font-mono-num text-slate-300">
                Tesouro Atual: <strong className="text-[#f3d479]">{formatGBP(natState.treasuryBalance)}</strong>
              </div>
            </div>
          </div>

          {/* Controle de Alíquotas Regionais com Trava Estrita de Permissão */}
          <div className="rounded-2xl bg-[#182C61]/85 border border-amber-400/35 p-4 sm:p-5 space-y-4 shadow-md">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <span className="w-8 h-8 rounded-xl bg-amber-500/15 border border-amber-400/35 flex items-center justify-center shrink-0">
                  {canEditRegionalTax ? (
                    <SlidersHorizontal className="w-4 h-4 text-amber-400" />
                  ) : (
                    <Lock className="w-4 h-4 text-amber-400" />
                  )}
                </span>
                <div>
                  <h4 className="font-display text-sm sm:text-base font-bold text-white">
                    Controle de Alíquotas Regionais · {nat.name}
                  </h4>
                  <p className="text-[11px] text-slate-300">
                    {canEditRegionalTax
                      ? `Defina as alíquotas de ${nat.name} com publicação automática na Gazeta Regional.`
                      : 'Consulta pública de transparência fiscal regional.'}
                  </p>
                </div>
              </div>
              {!canEditRegionalTax && (
                <span className="px-2.5 py-1 rounded-lg bg-[#182C61]/85 border border-amber-400/30 text-[11px] text-amber-200 inline-flex items-center gap-1.5">
                  <Lock className="w-3.5 h-3.5 text-amber-400" />
                  Somente Leitura
                </span>
              )}
            </div>

            {canEditRegionalTax ? (
              <div className="space-y-3">
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                  {[
                    { label: 'Alíquota Regional (%)', value: regTaxRateInput, setter: setRegTaxRateInput, step: 1, max: 60, min: 1 },
                    { label: 'Imposto Residencial (£/mês)', value: regPropTaxInput, setter: setRegPropTaxInput, step: 10, max: 5000, min: 0 },
                    { label: 'Taxas de Serviços (£)', value: regServiceFeeInput, setter: setRegServiceFeeInput, step: 25, max: 10000, min: 0 },
                  ].map((field) => (
                    <div key={field.label} className="rounded-xl bg-[#182C61]/85 border border-blue-400/20 p-3 space-y-2">
                      <label className="text-[11px] font-semibold text-slate-300 block">{field.label}</label>
                      <div className="flex items-center gap-1.5">
                        <button
                          type="button"
                          disabled={busy}
                          onClick={() => adjustRegTaxNum(field.value, field.setter, -field.step, field.max, field.min)}
                          className="w-8 h-8 rounded-lg bg-[#1e293b] hover:bg-rose-500/25 border border-white/10 text-rose-300 flex items-center justify-center disabled:opacity-40 shrink-0"
                        >
                          <Minus className="w-3.5 h-3.5" />
                        </button>
                        <input
                          type="text"
                          inputMode="decimal"
                          disabled={busy}
                          value={field.value}
                          onChange={(e) => field.setter(e.target.value)}
                          className="w-full min-w-0 px-2.5 py-1.5 rounded-lg bg-[#182C61]/85 border border-blue-400/25 text-center font-mono-num font-bold text-white text-sm outline-none focus:border-amber-400/70"
                        />
                        <button
                          type="button"
                          disabled={busy}
                          onClick={() => adjustRegTaxNum(field.value, field.setter, field.step, field.max, field.min)}
                          className="w-8 h-8 rounded-lg bg-[#1e293b] hover:bg-emerald-500/25 border border-white/10 text-emerald-300 flex items-center justify-center disabled:opacity-40 shrink-0"
                        >
                          <Plus className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
                <input
                  type="text"
                  value={regTaxReason}
                  onChange={(e) => setRegTaxReason(e.target.value)}
                  placeholder={`Justificativa fiscal para ${nat.name}...`}
                  className="w-full px-3.5 py-2.5 rounded-xl bg-[#182C61]/85 border border-blue-400/25 text-xs text-white placeholder:text-slate-400 outline-none focus:border-amber-400/70"
                />
                <button
                  type="button"
                  disabled={busy}
                  onClick={handleSaveRegionalTaxRates}
                  className="px-4 py-2 rounded-xl bg-[#d4af37] hover:bg-amber-400 text-[#0f172a] text-xs font-bold inline-flex items-center gap-1.5 disabled:opacity-50"
                >
                  <Wallet className="w-3.5 h-3.5" />
                  <span>Aplicar Alíquotas Regionais</span>
                </button>
              </div>
            ) : (
              <div className="rounded-xl bg-[#182C61]/85 border border-amber-400/25 p-4 flex items-start gap-3">
                <div className="w-9 h-9 rounded-xl bg-amber-500/15 border border-amber-400/35 flex items-center justify-center shrink-0 mt-0.5">
                  <ShieldCheck className="w-4 h-4 text-amber-400" />
                </div>
                <div className="space-y-1 min-w-0">
                  <div className="text-xs font-bold text-amber-200">
                    Alteração de Alíquotas Regionais Restrita
                  </div>
                  <p className="text-xs text-slate-300 leading-relaxed">
                    Todos os cidadãos podem consultar os impostos e taxas vigentes de {nat.name}. A alteração das alíquotas regionais é exclusiva do{' '}
                    <strong className="text-white">Primeiro-Ministro Regional</strong> e do{' '}
                    <strong className="text-white">Secretário Regional de Finanças</strong>.
                  </p>
                </div>
              </div>
            )}
          </div>
        </div>
      )}

      {/* ABA 5: Decretos & Atos */}
      {execTab === 'decretos' && (
        <div className="space-y-5">
      {/* 4. Sanção ou Veto de Leis Regionais, Decretos & Comunicados Oficiais */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 text-xs">
        {/* Sanção / Veto de Leis Regionais */}
        <div className="lg:col-span-6 bg-[var(--card)] border border-[var(--line)] rounded-2xl p-5 space-y-3">
          <div className="flex items-center gap-2">
            <FileSignature className="w-5 h-5 text-amber-300" />
            <h3 className="font-display text-lg font-bold text-white">
              Sanção ou Veto de Leis Regionais ({regionalBillsForExecutive.length})
            </h3>
          </div>
          {regionalBillsForExecutive.length === 0 ? (
            <p className="text-[var(--ink-soft)]">
              Nenhuma lei regional aguardando sanção ou veto do Executivo de {nat.name}.
            </p>
          ) : (
            <div className="space-y-2.5 max-h-96 overflow-y-auto">
              {regionalBillsForExecutive.map((b) => (
                <div key={b.id} className="p-3.5 rounded-xl bg-[var(--paper)] border border-[var(--line)] space-y-2">
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-bold text-amber-200">
                      {b.number} · {b.title}
                    </span>
                    <span className="font-mono-num text-[11px] text-emerald-300">
                      Sim {b.yesVotes} / Não {b.noVotes}
                    </span>
                  </div>
                  <p className="text-[var(--ink-soft)]">{b.summary}</p>
                  {(isFm || isRoyalAdmin) && (
                    <div className="space-y-2 pt-1">
                      <input
                        type="text"
                        value={vetoNoteDraft[b.id] || ''}
                        onChange={(e) => setVetoNoteDraft((p) => ({ ...p, [b.id]: e.target.value }))}
                        placeholder="Justificativa (obrigatória em caso de veto)"
                        className="w-full px-3 py-1.5 rounded-lg border border-[var(--line)] bg-[var(--card)]"
                      />
                      <div className="flex gap-2">
                        <button
                          type="button"
                          disabled={busy}
                          onClick={() => handleSanctionOrVeto(b.id, 'sanction')}
                          className="px-3 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white font-bold inline-flex items-center gap-1"
                        >
                          <CheckCircle2 className="w-3.5 h-3.5" />
                          <span>Sancionar Lei Regional</span>
                        </button>
                        <button
                          type="button"
                          disabled={busy}
                          onClick={() => handleSanctionOrVeto(b.id, 'veto')}
                          className="px-3 py-1.5 rounded-lg bg-rose-600 hover:bg-rose-500 text-white font-bold inline-flex items-center gap-1"
                        >
                          <XCircle className="w-3.5 h-3.5" />
                          <span>Vetar</span>
                        </button>
                      </div>
                    </div>
                  )}
                </div>
              ))}
            </div>
          )}
        </div>

        {/* Comunicados Oficiais Regionais */}
        <div className="lg:col-span-6 bg-[var(--card)] border border-[var(--line)] rounded-2xl p-5 space-y-3">
          <div className="flex items-center gap-2">
            <Megaphone className="w-5 h-5 text-sky-300" />
            <h3 className="font-display text-lg font-bold text-white">
              Comunicados Oficiais do Governo · {nat.name}
            </h3>
          </div>
          {!isRoyalAdmin && (isFm || isRegFinance || Object.values(natState.cabinet || {}).some((c) => c?.userId === me.userId)) ? (
            <form onSubmit={handlePublishRegionalCommunique} className="space-y-2 pb-2 border-b border-[var(--line)]">
              <input
                type="text"
                required
                value={comTitle}
                onChange={(e) => setComTitle(e.target.value)}
                placeholder="Título do comunicado oficial regional"
                className="w-full px-3 py-2 rounded-xl border border-[var(--line)] bg-[var(--paper)]"
              />
              <textarea
                rows={2}
                required
                value={comBody}
                onChange={(e) => setComBody(e.target.value)}
                placeholder="Nota oficial do Governo ou das Secretarias Regionais para a Gazeta..."
                className="w-full px-3 py-2 rounded-xl border border-[var(--line)] bg-[var(--paper)]"
              />
              <button
                type="submit"
                disabled={busy}
                className="px-4 py-2 rounded-xl bg-[#012169] hover:bg-[#0B2D7A] text-white font-bold"
              >
                Publicar na Gazeta Regional
              </button>
            </form>
          ) : (
            <p className="text-[var(--ink-soft)]">
              Comunicados oficiais são publicados pelo(a) Primeiro-Ministro(a) Regional ou Secretários Regionais.
            </p>
          )}

          <div className="space-y-2 max-h-56 overflow-y-auto">
            {regionalGazetteEntries.slice(0, 8).map((g) => (
              <div key={g.id} className="p-3 rounded-xl bg-[var(--paper)] border border-[var(--line)] space-y-1">
                <div className="font-bold text-sky-300">{g.title}</div>
                <p className="text-[var(--ink-soft)]">{g.body}</p>
                <div className="text-[10px] text-[var(--ink-soft)]">Por {g.authorName}</div>
              </div>
            ))}
          </div>
        </div>
      </div>

      {/* 5. Decretos Executivos Regionais */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 text-xs">
        <div className="lg:col-span-6 bg-[var(--card)] border border-[var(--line)] rounded-2xl p-5 space-y-3">
          <div className="flex items-center gap-2">
            <ScrollText className="w-5 h-5 text-amber-300" />
            <h3 className="font-display text-lg font-bold text-white">
              Decretos Executivos · {nat.executiveName}
            </h3>
          </div>
          {isFm ? (
            <form onSubmit={handleCreateRegionalDecree} className="space-y-3">
              <LegalDocumentEditor
                kind="decree"
                title={decTitle}
                onChangeTitle={setDecTitle}
                summary={decBody}
                onChangeSummary={setDecBody}
                articles={decArticles}
                onChangeArticles={setDecArticles}
                scopeLabel={nat.name}
                titlePlaceholder={`Título do Decreto Regional (${nat.name})`}
                summaryPlaceholder="Ementa e objeto do ato executivo regional..."
                summaryLabel="Ementa / Objeto do Decreto Regional"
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
                className="w-full py-2.5 rounded-xl bg-amber-400 hover:bg-amber-300 text-slate-950 font-bold"
              >
                Publicar Decreto Executivo · {nat.name}
              </button>
            </form>
          ) : (
            <div className="p-3.5 rounded-xl bg-[var(--paper)] border border-[var(--line)] text-[var(--ink-soft)]">
              Apenas o(a) Primeiro-Ministro(a) de {nat.name} assina decretos executivos desta sede.
            </div>
          )}
        </div>

        <div className="lg:col-span-6 bg-[var(--card)] border border-[var(--line)] rounded-2xl p-5 space-y-3">
          <h3 className="font-display text-lg font-bold text-white">
            Atos & Decretos Publicados · {nat.name} ({regionalDecrees.length})
          </h3>
          {regionalDecrees.length === 0 ? (
            <p className="text-[var(--ink-soft)]">
              Nenhum decreto regional publicado para {nat.name} até o momento.
            </p>
          ) : (
            <div className="space-y-2.5 max-h-[420px] overflow-y-auto">
              {regionalDecrees.map((dec: ExecutiveDecree) => (
                <div
                  key={dec.id}
                  className="p-3.5 rounded-xl bg-[var(--paper)] border border-[var(--line)] space-y-2"
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-bold text-amber-200">
                      {dec.number} · {dec.title}
                    </span>
                    {dec.revoked && (
                      <span className="px-2 py-0.5 rounded bg-rose-600 text-white text-[10px] font-bold">
                        Revogado
                      </span>
                    )}
                  </div>
                  <p className="text-[var(--ink-soft)] whitespace-pre-line">{dec.body}</p>
                  <LegalDocumentView
                    articles={dec.articles}
                    formattedText={dec.formattedText}
                    electronicSignature={dec.electronicSignature}
                    royalSeal={dec.royalSeal}
                    compact
                  />
                  <AttachmentBadges docUrl={dec.docUrl} pdfName={dec.pdfName} pdfDataUrl={dec.pdfDataUrl} />
                  <div className="flex items-center justify-between gap-2 pt-1 text-[11px] text-[var(--ink-soft)]">
                    <span>
                      Assinado por <strong>{dec.authorName}</strong>
                    </span>
                    {!dec.revoked && (isFm || isRoyalAdmin || dec.authorId === me.userId) && (
                      <button
                        type="button"
                        disabled={busy}
                        onClick={async () => {
                          setBusy(true);
                          try {
                            const next = await revokeExecutiveDecree(dec.id, sessionToken);
                            onSnapshot(next);
                            onNotify('Decreto regional revogado!');
                          } catch (err) {
                            onNotify(err instanceof Error ? err.message : 'Erro ao revogar decreto.');
                          } finally {
                            setBusy(false);
                          }
                        }}
                        className="px-2.5 py-1 rounded bg-rose-600/25 hover:bg-rose-600/40 text-rose-200 font-bold"
                      >
                        Revogar
                      </button>
                    )}
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
        </div>
      )}
    </div>
  );
}
