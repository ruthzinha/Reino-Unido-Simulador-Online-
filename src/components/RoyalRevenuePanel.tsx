import React, { useEffect, useMemo, useState } from 'react';
import {
  ArrowDownLeft,
  Building2,
  FileCheck2,
  FileText,
  Home,
  Landmark,
  Lock,
  Minus,
  Percent,
  Plus,
  Receipt,
  ScrollText,
  ShieldCheck,
  ShoppingBag,
  SlidersHorizontal,
  Wallet,
} from 'lucide-react';
import {
  UK_NATIONS,
  formatGBP,
  getNotaryFees,
  getTaxRates,
  parseFlexibleDecimal,
  type NationId,
} from '../data/ukData';
import type {
  BankTransaction,
  Citizen,
  Company,
  GameSnapshot,
  IncorporationCertificate,
  NotaryDocument,
  OpenContract,
  PropertyRentalListing,
  WorldState,
} from '../types/game';
import { createMinuta, proposeBill, updateTaxRates } from '../services/worldService';
import { CitizenAvatar } from './UkSymbols';

interface RoyalRevenuePanelProps {
  world: WorldState;
  me: Citizen;
  citizens: Citizen[];
  companies: Company[];
  notaryDocs?: NotaryDocument[];
  incorporationCertificates?: IncorporationCertificate[];
  propertyRentals?: PropertyRentalListing[];
  treasuryTransactions?: BankTransaction[];
  openContracts?: OpenContract[];
  isRoyalAdmin: boolean;
  sessionToken: string | null;
  onSnapshot: (snap: GameSnapshot) => void;
  onNotify: (msg: string) => void;
  onOpenNotary?: () => void;
  onOpenCabinet?: () => void;
  onOpenBudget?: () => void;
}

const NOTARY_FEE_LABELS: { key: keyof ReturnType<typeof getNotaryFees>; label: string }[] = [
  { key: 'birthCertGBP', label: 'Nascimento' },
  { key: 'surnameGBP', label: 'Sobrenome' },
  { key: 'marriageGBP', label: 'Casamento' },
  { key: 'divorceGBP', label: 'Divórcio' },
  { key: 'siblingGBP', label: 'Irmandade' },
  { key: 'procuracaoGBP', label: 'Procuração' },
  { key: 'certidaoGBP', label: 'Certidão' },
  { key: 'contratoGBP', label: 'Contrato' },
];

export function RoyalRevenuePanel({
  world,
  me,
  citizens,
  companies,
  notaryDocs = [],
  incorporationCertificates = [],
  propertyRentals = [],
  treasuryTransactions = [],
  openContracts = [],
  isRoyalAdmin,
  sessionToken,
  onSnapshot,
  onNotify,
  onOpenNotary,
  onOpenCabinet,
  onOpenBudget,
}: RoyalRevenuePanelProps) {
  const taxRates = useMemo(() => getTaxRates(world.taxRates), [world.taxRates]);
  const notaryFees = useMemo(() => getNotaryFees(world.notaryFees), [world.notaryFees]);
  const foundationFeeGBP =
    world.companyFoundationFeeGBP && world.companyFoundationFeeGBP !== 500
      ? world.companyFoundationFeeGBP
      : 5000;

  // Draft controls for Chanceler do Erário / PM / Administração Real
  const [irInput, setIrInput] = useState(String(taxRates.incomeTaxPct));
  const [corpInput, setCorpInput] = useState(String(taxRates.corporateTaxPct));
  const [vatInput, setVatInput] = useState(String(taxRates.vatPct));
  const [niInput, setNiInput] = useState(String(taxRates.nationalInsurancePct));
  const [propInput, setPropInput] = useState(String(taxRates.propertyTaxGBP));
  const [incorpInput, setIncorpInput] = useState(String(taxRates.incorporationFeeGBP));
  const [foundInput, setFoundInput] = useState(String(foundationFeeGBP));
  const [reasonNote, setReasonNote] = useState('');
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    setIrInput(String(taxRates.incomeTaxPct));
    setCorpInput(String(taxRates.corporateTaxPct));
    setVatInput(String(taxRates.vatPct));
    setNiInput(String(taxRates.nationalInsurancePct));
    setPropInput(String(taxRates.propertyTaxGBP));
    setIncorpInput(String(taxRates.incorporationFeeGBP));
    setFoundInput(String(foundationFeeGBP));
  }, [
    taxRates.incomeTaxPct,
    taxRates.corporateTaxPct,
    taxRates.vatPct,
    taxRates.nationalInsurancePct,
    taxRates.propertyTaxGBP,
    taxRates.incorporationFeeGBP,
    foundationFeeGBP,
  ]);

  const treasuryEntry = world.cabinet?.treasury;
  const chancellorCit = treasuryEntry?.userId
    ? citizens.find((c) => c.userId === treasuryEntry.userId)
    : undefined;
  const isTreasuryMinister = treasuryEntry?.userId === me.userId;
  const isPM = world.pmUserId === me.userId;
  const canEditRates = isTreasuryMinister || isPM;

  // Live metrics from existing Firebase collections
  const metrics = useMemo(() => {
    const activeCount = [
      taxRates.incomeTaxPct > 0,
      taxRates.corporateTaxPct > 0,
      taxRates.vatPct > 0,
      taxRates.nationalInsurancePct > 0,
      taxRates.propertyTaxGBP > 0,
      Object.values(notaryFees).some((v) => v > 0) || foundationFeeGBP > 0,
    ].filter(Boolean).length;

    const taxInflows = treasuryTransactions.filter(
      (tx) =>
        tx.toId === 'treasury' || (tx.category === 'tax' && tx.fromId !== 'treasury'),
    );
    const txCollected = taxInflows.reduce((s, t) => s + (Number(t.amountGBP) || 0), 0);

    const irCollected = taxInflows
      .filter((t) => (t.description || '').toLowerCase().includes('imposto de renda'))
      .reduce((s, t) => s + (Number(t.amountGBP) || 0), 0);
    const niCollected = taxInflows
      .filter((t) => (t.description || '').toLowerCase().includes('seguro nacional'))
      .reduce((s, t) => s + (Number(t.amountGBP) || 0), 0);
    const notaryCollected = taxInflows
      .filter((t) => {
        const d = (t.description || '').toLowerCase();
        return d.includes('cartório') || d.includes('emolumento') || d.includes('certidão') || d.includes('identidade');
      })
      .reduce((s, t) => s + (Number(t.amountGBP) || 0), 0);
    const incorpCollected = taxInflows
      .filter((t) => (t.description || '').toLowerCase().includes('incorporação'))
      .reduce((s, t) => s + (Number(t.amountGBP) || 0), 0);

    const companiesTaxPaid = companies.reduce((s, c) => s + (Number(c.taxPaidGBP) || 0), 0);
    const companiesTaxDebt = companies.reduce((s, c) => s + (Number(c.taxDebtGBP) || 0), 0);
    const companiesWithDebt = companies.filter((c) => (Number(c.taxDebtGBP) || 0) > 0).length;
    const authorizedCompanies = companies.filter((c) => c.authorized).length;

    const pendingCerts = incorporationCertificates.filter((c) => c.status === 'pending').length;
    const approvedCerts = incorporationCertificates.filter((c) => c.status === 'approved' || c.status === 'used').length;

    const awardedTendersVol = (world.tenders || [])
      .filter((t) => t.status === 'awarded')
      .reduce((s, t) => s + (Number(t.budgetGBP) || 0), 0);
    const contractsVol = openContracts.reduce((s, c) => s + (Number(c.amountGBP) || 0), 0);
    const commercialVolume = awardedTendersVol + contractsVol;

    const rentedCount = propertyRentals.filter((p) => Boolean(p.tenantId)).length;
    const byNation: Record<NationId, number> = {
      england: 0,
      scotland: 0,
      wales: 0,
      northern_ireland: 0,
    };
    for (const p of propertyRentals) {
      if (p.nation && byNation[p.nation] !== undefined) byNation[p.nation] += 1;
    }

    const votingBudgets = (world.budgets || []).filter((b) => b.status === 'voting').length;
    const pendingTaxMinutas = (world.minutas || []).filter(
      (m) => m.status === 'pending_pm' && m.type === 'budget_finance',
    ).length;

    const totalCollected = Math.round((txCollected + companiesTaxPaid) * 100) / 100;
    const openGuidesCount = companiesWithDebt + pendingCerts + votingBudgets + pendingTaxMinutas;

    const activeBudget =
      (world.budgets || []).find((b) => b.status === 'approved') ||
      (world.budgets || [])[0] ||
      null;
    const salariedOfficesCount = activeBudget?.officeSalariesGBP
      ? Object.values(activeBudget.officeSalariesGBP).filter((v) => Number(v) > 0).length
      : 0;
    const monthlyPropertyEst = propertyRentals.length * taxRates.propertyTaxGBP;

    return {
      activeCount,
      totalCollected,
      openGuidesCount,
      taxInflows,
      irCollected,
      niCollected,
      notaryCollected,
      incorpCollected,
      companiesTaxPaid,
      companiesTaxDebt,
      companiesWithDebt,
      authorizedCompanies,
      pendingCerts,
      approvedCerts,
      commercialVolume,
      rentedCount,
      byNation,
      salariedOfficesCount,
      monthlyPropertyEst,
      activeBudget,
    };
  }, [
    taxRates,
    notaryFees,
    foundationFeeGBP,
    treasuryTransactions,
    companies,
    incorporationCertificates,
    world.tenders,
    world.budgets,
    world.minutas,
    openContracts,
    propertyRentals,
  ]);

  const parseDraft = () => {
    const incomeTaxPct = Math.min(60, Math.max(0, parseFlexibleDecimal(irInput) || 0));
    const corporateTaxPct = Math.min(60, Math.max(0, parseFlexibleDecimal(corpInput) || 0));
    const vatPct = Math.min(60, Math.max(0, parseFlexibleDecimal(vatInput) || 0));
    const nationalInsurancePct = Math.min(60, Math.max(0, parseFlexibleDecimal(niInput) || 0));
    const propertyTaxGBP = Math.max(0, parseFlexibleDecimal(propInput) || 0);
    const incorporationFeeGBP = Math.max(0, parseFlexibleDecimal(incorpInput) || 0);
    const companyFoundationFeeGBP = Math.max(0, parseFlexibleDecimal(foundInput) || 0);
    return {
      incomeTaxPct: Math.round(incomeTaxPct * 100) / 100,
      corporateTaxPct: Math.round(corporateTaxPct * 100) / 100,
      vatPct: Math.round(vatPct * 100) / 100,
      nationalInsurancePct: Math.round(nationalInsurancePct * 100) / 100,
      propertyTaxGBP: Math.round(propertyTaxGBP * 100) / 100,
      incorporationFeeGBP: Math.round(incorporationFeeGBP * 100) / 100,
      companyFoundationFeeGBP: Math.round(companyFoundationFeeGBP * 100) / 100,
    };
  };

  const buildProposalSummary = (draft: ReturnType<typeof parseDraft>) => {
    const lines = [
      `Imposto de Renda: ${taxRates.incomeTaxPct}% → ${draft.incomeTaxPct}%`,
      `Imposto Corporativo: ${taxRates.corporateTaxPct}% → ${draft.corporateTaxPct}%`,
      `IVA (Consumo): ${taxRates.vatPct}% → ${draft.vatPct}%`,
      `Seguro Nacional: ${taxRates.nationalInsurancePct}% → ${draft.nationalInsurancePct}%`,
      `Imposto Residencial: ${formatGBP(taxRates.propertyTaxGBP)} → ${formatGBP(draft.propertyTaxGBP)}/mês`,
      `Certificado de Incorporação: ${formatGBP(taxRates.incorporationFeeGBP)} → ${formatGBP(draft.incorporationFeeGBP)}`,
      `Fundação de Empresa: ${formatGBP(foundationFeeGBP)} → ${formatGBP(draft.companyFoundationFeeGBP)}`,
    ];
    if (reasonNote.trim()) lines.push(`Justificativa: ${reasonNote.trim()}`);
    return lines.join('\n');
  };

  const adjustNum = (
    current: string,
    setter: (v: string) => void,
    delta: number,
    max = 60,
  ) => {
    const base = parseFlexibleDecimal(current);
    const safe = Number.isFinite(base) ? base : 0;
    const next = Math.min(max, Math.max(0, Math.round((safe + delta) * 100) / 100));
    setter(String(next));
  };

  const handleApplyDirect = async () => {
    setBusy(true);
    try {
      const draft = parseDraft();
      const next = await updateTaxRates(draft, sessionToken);
      onSnapshot(next);
      setReasonNote('');
      onNotify('Alíquotas da Receita Real atualizadas no Tesouro de Sua Majestade!');
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Erro ao atualizar alíquotas.');
    } finally {
      setBusy(false);
    }
  };

  const handleSendMinuta = async () => {
    setBusy(true);
    try {
      const draft = parseDraft();
      const body = buildProposalSummary(draft);
      const next = await createMinuta(
        {
          type: isTreasuryMinister ? 'budget_finance' : 'decree_draft',
          ministryId: 'treasury',
          title: 'Revisão de Alíquotas · Receita Real',
          body,
          scope: 'uk',
        },
        sessionToken,
      );
      onSnapshot(next);
      setReasonNote('');
      onNotify('Proposta de alíquotas enviada como Minuta Oficial em 10 Downing Street!');
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Erro ao enviar minuta.');
    } finally {
      setBusy(false);
    }
  };

  const handleSendBill = async () => {
    setBusy(true);
    try {
      const draft = parseDraft();
      const summary = buildProposalSummary(draft);
      const next = await proposeBill(
        {
          title: 'Projeto de Lei de Reforma Tributária · Receita Real',
          summary: reasonNote.trim() || 'Atualização das alíquotas tributárias do Reino Unido.',
          category: 'economy',
          chamber: 'commons',
          nationScope: 'uk',
          articles: [
            {
              id: 'art_1',
              caput: `Ficam propostas as seguintes alíquotas da Receita Real:\n${summary}`,
              incisos: [],
              paragraphs: [],
            },
            {
              id: 'art_2',
              caput: 'Após aprovação parlamentar e Sanção Real, os novos índices serão aplicados pelo Tesouro de Sua Majestade.',
              incisos: [],
              paragraphs: [],
            },
          ],
        },
        sessionToken,
      );
      onSnapshot(next);
      setReasonNote('');
      onNotify('Projeto de Lei Tributária encaminhado à Câmara dos Comuns!');
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Erro ao enviar projeto de lei.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="space-y-4">
      {/* 1. CABEÇALHO DA RECEITA REAL */}
      <div className="rounded-2xl bg-[#182C61]/85 border border-amber-400/35 p-4 sm:p-5 space-y-4 shadow-md">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div className="space-y-1 min-w-0">
            <div className="flex items-center gap-2 text-[11px] font-bold uppercase tracking-wider text-amber-300">
              <Receipt className="w-4 h-4 text-amber-400 shrink-0" />
              <span>Receita Real · Sistema Tributário do Reino Unido</span>
            </div>
            <h3 className="font-display text-xl sm:text-2xl font-bold text-white leading-snug">
              Arrecadação, Tributos &amp; Alíquotas
            </h3>
            <p className="text-xs text-slate-300 leading-relaxed">
              Conectada diretamente ao Tesouro de Sua Majestade, Folha Salarial, Empresas, Imóveis e Cartório Público.
            </p>
          </div>

          {/* Gestão: Chanceler do Erário */}
          <div className="rounded-xl bg-[#182C61]/85 border border-amber-400/35 px-3.5 py-2.5 flex items-center gap-3 shrink-0">
            {treasuryEntry?.userId ? (
              <div className="p-0.5 rounded-xl bg-gradient-to-br from-[#f3d479] via-[#d4af37] to-[#8a6a12] shrink-0">
                <CitizenAvatar
                  avatarUrl={chancellorCit?.avatarUrl}
                  avatar={chancellorCit?.avatar}
                  name={treasuryEntry.nome}
                  partyColor="#d4af37"
                  sizeClass="w-10 h-10"
                  textClass="text-sm"
                  roundedClass="rounded-[10px]"
                />
              </div>
            ) : (
              <div className="w-10 h-10 rounded-xl border border-dashed border-amber-400/50 bg-[#182C61]/85 flex items-center justify-center shrink-0">
                <Landmark className="w-4 h-4 text-amber-400" />
              </div>
            )}
            <div className="min-w-0">
              <div className="text-[10px] font-bold uppercase tracking-wider text-amber-300">
                Chanceler do Erário
              </div>
              <div className="text-xs font-bold text-white leading-snug break-words">
                {treasuryEntry?.nome || 'Cargo Vago'}
              </div>
              {!treasuryEntry?.userId && onOpenCabinet ? (
                <button
                  type="button"
                  onClick={onOpenCabinet}
                  className="text-[10px] text-sky-300 hover:text-sky-200 underline mt-0.5"
                >
                  Nomear no Gabinete
                </button>
              ) : (
                <div className="text-[10px] text-slate-400">Ministro das Finanças</div>
              )}
            </div>
          </div>
        </div>

        {/* 3 Indicadores Lado a Lado (compactos em 3 colunas inclusive no mobile) */}
        <div className="grid grid-cols-3 gap-2 sm:gap-3">
          <div className="rounded-xl bg-[#182C61]/85 border border-sky-400/30 p-2.5 sm:p-3.5 flex items-center justify-between gap-1.5 min-w-0">
            <div className="min-w-0">
              <div className="text-[9.5px] sm:text-[11px] font-semibold uppercase tracking-wider text-sky-300 leading-tight">
                Tributos Ativos
              </div>
              <div className="font-display text-lg sm:text-2xl font-bold text-white font-mono-num mt-0.5 leading-tight">
                {metrics.activeCount}
              </div>
            </div>
            <div className="hidden sm:flex w-10 h-10 rounded-xl bg-sky-500/15 border border-sky-400/30 items-center justify-center shrink-0">
              <Percent className="w-5 h-5 text-sky-400" />
            </div>
          </div>

          <div className="rounded-xl bg-[#182C61]/85 border border-emerald-400/30 p-2.5 sm:p-3.5 flex items-center justify-between gap-1.5 min-w-0">
            <div className="min-w-0">
              <div className="text-[9.5px] sm:text-[11px] font-semibold uppercase tracking-wider text-emerald-300 leading-tight">
                Arrecadado (£)
              </div>
              <div className="font-display text-sm sm:text-2xl font-bold text-emerald-300 font-mono-num mt-0.5 leading-tight truncate" title={formatGBP(metrics.totalCollected)}>
                {formatGBP(metrics.totalCollected)}
              </div>
            </div>
            <div className="hidden sm:flex w-10 h-10 rounded-xl bg-emerald-500/15 border border-emerald-400/30 items-center justify-center shrink-0">
              <Wallet className="w-5 h-5 text-emerald-400" />
            </div>
          </div>

          <div className="rounded-xl bg-[#182C61]/85 border border-amber-400/30 p-2.5 sm:p-3.5 flex items-center justify-between gap-1.5 min-w-0">
            <div className="min-w-0">
              <div className="text-[9.5px] sm:text-[11px] font-semibold uppercase tracking-wider text-amber-300 leading-tight">
                Guias em Aberto
              </div>
              <div className="font-display text-lg sm:text-2xl font-bold text-amber-200 font-mono-num mt-0.5 leading-tight">
                {metrics.openGuidesCount}
              </div>
            </div>
            <div className="hidden sm:flex w-10 h-10 rounded-xl bg-amber-500/15 border border-amber-400/30 items-center justify-center shrink-0">
              <FileText className="w-5 h-5 text-amber-400" />
            </div>
          </div>
        </div>
      </div>

      {/* 2. LISTA DE TRIBUTOS BRITÂNICOS */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5">
        {/* a) Imposto de Renda */}
        <div className="rounded-2xl bg-[#182C61]/85 border border-sky-400/25 p-4 flex flex-col justify-between gap-3 shadow-sm">
          <div className="flex items-start justify-between gap-3">
            <div className="flex items-start gap-2.5 min-w-0">
              <div className="w-9 h-9 rounded-xl bg-sky-500/15 border border-sky-400/35 flex items-center justify-center shrink-0">
                <Percent className="w-4 h-4 text-sky-400" />
              </div>
              <div className="min-w-0">
                <h4 className="font-display text-sm sm:text-base font-bold text-white leading-snug">
                  Imposto de Renda
                </h4>
                <div className="flex flex-wrap gap-1.5 mt-1">
                  <span className="px-2 py-0.5 rounded-md bg-sky-500/15 border border-sky-400/30 text-[10px] font-semibold text-sky-200">
                    Automático na Folha
                  </span>
                  <span className="px-2 py-0.5 rounded-md bg-amber-500/15 border border-amber-400/30 text-[10px] font-semibold text-amber-200">
                    Tesouro da União
                  </span>
                </div>
              </div>
            </div>
            <div className="text-right shrink-0">
              <div className="font-display text-xl sm:text-2xl font-bold text-sky-300 font-mono-num">
                {taxRates.incomeTaxPct}%
              </div>
              <div className="text-[10px] text-slate-400">sobre salário</div>
            </div>
          </div>
          <p className="text-xs text-slate-300 leading-relaxed">
            Descontado automaticamente na folha salarial de agentes públicos ao liquidar o orçamento nos Comuns.
          </p>
          <div className="pt-2 border-t border-white/10 flex flex-wrap items-center justify-between gap-2 text-[11px] font-mono-num">
            <span className="text-slate-300">
              Retido: <strong className="text-emerald-300">{formatGBP(metrics.irCollected)}</strong>
            </span>
            <span className="text-slate-400">
              {metrics.salariedOfficesCount} cargo(s) orçado(s)
            </span>
          </div>
        </div>

        {/* b) Imposto Corporativo */}
        <div className="rounded-2xl bg-[#182C61]/85 border border-blue-400/25 p-4 flex flex-col justify-between gap-3 shadow-sm">
          <div className="flex items-start justify-between gap-3">
            <div className="flex items-start gap-2.5 min-w-0">
              <div className="w-9 h-9 rounded-xl bg-blue-500/20 border border-blue-400/35 flex items-center justify-center shrink-0">
                <Building2 className="w-4 h-4 text-blue-300" />
              </div>
              <div className="min-w-0">
                <h4 className="font-display text-sm sm:text-base font-bold text-white leading-snug">
                  Imposto Corporativo
                </h4>
                <div className="flex flex-wrap gap-1.5 mt-1">
                  <span className="px-2 py-0.5 rounded-md bg-blue-500/20 border border-blue-400/30 text-[10px] font-semibold text-blue-200">
                    Empresas &amp; Certificados
                  </span>
                  {metrics.companiesWithDebt > 0 && (
                    <span className="px-2 py-0.5 rounded-md bg-rose-500/20 border border-rose-400/35 text-[10px] font-semibold text-rose-200">
                      {metrics.companiesWithDebt} em débito
                    </span>
                  )}
                </div>
              </div>
            </div>
            <div className="text-right shrink-0">
              <div className="font-display text-xl sm:text-2xl font-bold text-amber-300 font-mono-num">
                {taxRates.corporateTaxPct}%
              </div>
              <div className="text-[10px] text-slate-400">sobre lucros</div>
            </div>
          </div>
          <p className="text-xs text-slate-300 leading-relaxed">
            Conectado ao registro de empresas e certificados de autorização emitidos na Companies House.
          </p>
          <div className="pt-2 border-t border-white/10 flex flex-wrap items-center justify-between gap-2 text-[11px] font-mono-num">
            <span className="text-slate-300">
              <strong className="text-white">{metrics.authorizedCompanies}</strong>/{companies.length} autorizada(s) ·{' '}
              <strong className="text-amber-300">{incorporationCertificates.length}</strong> cert.
            </span>
            <span className="text-emerald-300">
              Pago: <strong>{formatGBP(metrics.companiesTaxPaid)}</strong>
              {metrics.companiesTaxDebt > 0 && (
                <span className="text-rose-300"> · Dívida: {formatGBP(metrics.companiesTaxDebt)}</span>
              )}
            </span>
          </div>
        </div>

        {/* c) Imposto sobre Consumo — IVA */}
        <div className="rounded-2xl bg-[#182C61]/85 border border-emerald-400/25 p-4 flex flex-col justify-between gap-3 shadow-sm">
          <div className="flex items-start justify-between gap-3">
            <div className="flex items-start gap-2.5 min-w-0">
              <div className="w-9 h-9 rounded-xl bg-emerald-500/15 border border-emerald-400/35 flex items-center justify-center shrink-0">
                <ShoppingBag className="w-4 h-4 text-emerald-400" />
              </div>
              <div className="min-w-0">
                <h4 className="font-display text-sm sm:text-base font-bold text-white leading-snug">
                  Imposto sobre Consumo — IVA
                </h4>
                <div className="flex flex-wrap gap-1.5 mt-1">
                  <span className="px-2 py-0.5 rounded-md bg-emerald-500/15 border border-emerald-400/30 text-[10px] font-semibold text-emerald-200">
                    Vendas &amp; Serviços
                  </span>
                  <span className="px-2 py-0.5 rounded-md bg-sky-500/15 border border-sky-400/30 text-[10px] font-semibold text-sky-200">
                    Comércio Ativo
                  </span>
                </div>
              </div>
            </div>
            <div className="text-right shrink-0">
              <div className="font-display text-xl sm:text-2xl font-bold text-emerald-300 font-mono-num">
                {taxRates.vatPct}%
              </div>
              <div className="text-[10px] text-slate-400">alíquota geral</div>
            </div>
          </div>
          <p className="text-xs text-slate-300 leading-relaxed">
            Incide sobre vendas, contratos abertos, licitações adjudicadas e movimentações comerciais do reino.
          </p>
          <div className="pt-2 border-t border-white/10 flex flex-wrap items-center justify-between gap-2 text-[11px] font-mono-num">
            <span className="text-slate-300">
              Base comercial: <strong className="text-white">{formatGBP(metrics.commercialVolume)}</strong>
            </span>
            <span className="text-slate-400">
              {openContracts.length} contrato(s) · {(world.tenders || []).filter((t) => t.status === 'awarded').length} licitação(ões)
            </span>
          </div>
        </div>

        {/* d) Seguro Nacional */}
        <div className="rounded-2xl bg-[#182C61]/85 border border-teal-400/25 p-4 flex flex-col justify-between gap-3 shadow-sm">
          <div className="flex items-start justify-between gap-3">
            <div className="flex items-start gap-2.5 min-w-0">
              <div className="w-9 h-9 rounded-xl bg-teal-500/15 border border-teal-400/35 flex items-center justify-center shrink-0">
                <ShieldCheck className="w-4 h-4 text-teal-300" />
              </div>
              <div className="min-w-0">
                <h4 className="font-display text-sm sm:text-base font-bold text-white leading-snug">
                  Seguro Nacional
                </h4>
                <div className="flex flex-wrap gap-1.5 mt-1">
                  <span className="px-2 py-0.5 rounded-md bg-teal-500/15 border border-teal-400/30 text-[10px] font-semibold text-teal-200">
                    Previdência Pública
                  </span>
                  <span className="px-2 py-0.5 rounded-md bg-emerald-500/15 border border-emerald-400/30 text-[10px] font-semibold text-emerald-200">
                    Fundo da União
                  </span>
                </div>
              </div>
            </div>
            <div className="text-right shrink-0">
              <div className="font-display text-xl sm:text-2xl font-bold text-teal-300 font-mono-num">
                {taxRates.nationalInsurancePct}%
              </div>
              <div className="text-[10px] text-slate-400">sobre salários</div>
            </div>
          </div>
          <p className="text-xs text-slate-300 leading-relaxed">
            Contribuição previdenciária retida na folha salarial e revertida integralmente ao Tesouro público.
          </p>
          <div className="pt-2 border-t border-white/10 flex flex-wrap items-center justify-between gap-2 text-[11px] font-mono-num">
            <span className="text-slate-300">
              Arrecadado: <strong className="text-teal-300">{formatGBP(metrics.niCollected)}</strong>
            </span>
            {onOpenBudget && (
              <button
                type="button"
                onClick={onOpenBudget}
                className="text-sky-300 hover:text-sky-200 underline font-sans font-semibold"
              >
                Ver Orçamento →
              </button>
            )}
          </div>
        </div>

        {/* e) Imposto Residencial */}
        <div className="rounded-2xl bg-[#182C61]/85 border border-indigo-400/25 p-4 flex flex-col justify-between gap-3 shadow-sm">
          <div className="flex items-start justify-between gap-3">
            <div className="flex items-start gap-2.5 min-w-0">
              <div className="w-9 h-9 rounded-xl bg-indigo-500/20 border border-indigo-400/35 flex items-center justify-center shrink-0">
                <Home className="w-4 h-4 text-indigo-300" />
              </div>
              <div className="min-w-0">
                <h4 className="font-display text-sm sm:text-base font-bold text-white leading-snug">
                  Imposto Residencial
                </h4>
                <div className="flex flex-wrap gap-1.5 mt-1">
                  <span className="px-2 py-0.5 rounded-md bg-indigo-500/20 border border-indigo-400/30 text-[10px] font-semibold text-indigo-200">
                    Imóveis &amp; Aluguéis
                  </span>
                  <span className="px-2 py-0.5 rounded-md bg-emerald-500/15 border border-emerald-400/30 text-[10px] font-semibold text-emerald-200">
                    Nações &amp; Regiões
                  </span>
                </div>
              </div>
            </div>
            <div className="text-right shrink-0">
              <div className="font-display text-xl sm:text-2xl font-bold text-indigo-300 font-mono-num">
                {formatGBP(taxRates.propertyTaxGBP)}
              </div>
              <div className="text-[10px] text-slate-400">fixo / mês</div>
            </div>
          </div>
          <p className="text-xs text-slate-300 leading-relaxed">
            Conectado aos imóveis e contratos de aluguel registrados, com receita revertida às Nações &amp; Regiões.
          </p>
          <div className="pt-2 border-t border-white/10 space-y-1.5 text-[11px]">
            <div className="flex flex-wrap items-center justify-between gap-2 font-mono-num">
              <span className="text-slate-300">
                <strong className="text-white">{propertyRentals.length}</strong> imóvel(is) ({metrics.rentedCount} alugado(s))
              </span>
              <span className="text-indigo-300">
                Est.: <strong>{formatGBP(metrics.monthlyPropertyEst)}/mês</strong>
              </span>
            </div>
            <div className="flex flex-wrap gap-1.5">
              {UK_NATIONS.map((n) => (
                <span
                  key={n.id}
                  className="px-2 py-0.5 rounded-md bg-[#182C61]/85 border border-blue-400/20 text-[10px] text-slate-300 font-mono-num"
                >
                  {n.name}: {metrics.byNation[n.id]}
                </span>
              ))}
            </div>
          </div>
        </div>

        {/* f) Taxas de Cartório & Empresas */}
        <div className="rounded-2xl bg-[#182C61]/85 border border-amber-400/35 p-4 flex flex-col justify-between gap-3 shadow-sm">
          <div className="flex items-start justify-between gap-3">
            <div className="flex items-start gap-2.5 min-w-0">
              <div className="w-9 h-9 rounded-xl bg-amber-500/15 border border-amber-400/40 flex items-center justify-center shrink-0">
                <ScrollText className="w-4 h-4 text-amber-400" />
              </div>
              <div className="min-w-0">
                <h4 className="font-display text-sm sm:text-base font-bold text-white leading-snug">
                  Taxas de Cartório &amp; Empresas
                </h4>
                <div className="flex flex-wrap gap-1.5 mt-1">
                  <span className="px-2 py-0.5 rounded-md bg-amber-500/15 border border-amber-400/35 text-[10px] font-semibold text-amber-200">
                    Cartório Público
                  </span>
                  <span className="px-2 py-0.5 rounded-md bg-sky-500/15 border border-sky-400/30 text-[10px] font-semibold text-sky-200">
                    Repasse ao Tesouro
                  </span>
                </div>
              </div>
            </div>
            <div className="text-right shrink-0">
              <div className="font-display text-xl sm:text-2xl font-bold text-[#d4af37] font-mono-num">
                {formatGBP(taxRates.incorporationFeeGBP)}
              </div>
              <div className="text-[10px] text-slate-400">incorporação</div>
            </div>
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-4 gap-1.5 text-[10px] font-mono-num">
            {NOTARY_FEE_LABELS.map((item) => (
              <div
                key={item.key}
                className="px-2 py-1.5 rounded-lg bg-[#182C61]/85 border border-blue-400/20 flex items-center justify-between gap-1"
              >
                <span className="text-slate-300 font-sans truncate">{item.label}</span>
                <strong className="text-amber-300 shrink-0">{formatGBP(notaryFees[item.key])}</strong>
              </div>
            ))}
          </div>

          <div className="pt-2 border-t border-white/10 flex flex-wrap items-center justify-between gap-2 text-[11px] font-mono-num">
            <span className="text-slate-300">
              Atos: <strong className="text-white">{notaryDocs.length}</strong> · Fundação:{' '}
              <strong className="text-amber-300">{formatGBP(foundationFeeGBP)}</strong> · Emol.:{' '}
              <strong className="text-emerald-300">{formatGBP(metrics.notaryCollected + metrics.incorpCollected)}</strong>
            </span>
            {onOpenNotary && (
              <button
                type="button"
                onClick={onOpenNotary}
                className="text-amber-300 hover:text-amber-200 underline font-sans font-semibold"
              >
                Abrir Cartório →
              </button>
            )}
          </div>
        </div>
      </div>

      {/* 3. CONTROLE DE ALÍQUOTAS (EXCLUSIVO CHANCELER DO ERÁRIO / PM / ADMIN) */}
      <div className="rounded-2xl bg-[#182C61]/85 border border-amber-400/35 p-4 sm:p-5 space-y-4 shadow-md">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <div className="w-8 h-8 rounded-xl bg-amber-500/15 border border-amber-400/35 flex items-center justify-center shrink-0">
              {canEditRates ? (
                <SlidersHorizontal className="w-4 h-4 text-amber-400" />
              ) : (
                <Lock className="w-4 h-4 text-amber-400" />
              )}
            </div>
            <div>
              <h4 className="font-display text-sm sm:text-base font-bold text-white">
                Controle de Alíquotas
              </h4>
              <p className="text-[11px] text-slate-300">
                {canEditRates
                  ? 'Aumente ou reduza impostos e encaminhe ao Tesouro, Minuta Oficial ou Câmara dos Comuns.'
                  : 'Área restrita à gestão fazendária oficial de Sua Majestade.'}
              </p>
            </div>
          </div>
          {!canEditRates && (
            <span className="px-2.5 py-1 rounded-lg bg-[#182C61]/85 border border-amber-400/30 text-[11px] text-amber-200 inline-flex items-center gap-1.5">
              <Lock className="w-3.5 h-3.5 text-amber-400" />
              Somente Leitura
            </span>
          )}
        </div>

        {canEditRates ? (
          <>
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 text-xs">
              {[
                { label: 'Imposto de Renda (%)', value: irInput, setter: setIrInput, step: 1, max: 60 },
                { label: 'Imposto Corporativo (%)', value: corpInput, setter: setCorpInput, step: 1, max: 60 },
                { label: 'IVA — Consumo (%)', value: vatInput, setter: setVatInput, step: 1, max: 60 },
                { label: 'Seguro Nacional (%)', value: niInput, setter: setNiInput, step: 1, max: 60 },
                { label: 'Residencial (£/mês)', value: propInput, setter: setPropInput, step: 10, max: 5000 },
                { label: 'Incorporação (£)', value: incorpInput, setter: setIncorpInput, step: 25, max: 5000 },
                { label: 'Fundação Empresa (£)', value: foundInput, setter: setFoundInput, step: 250, max: 50000 },
              ].map((field) => (
                <div
                  key={field.label}
                  className="rounded-xl bg-[#182C61]/85 border border-blue-400/20 p-3 space-y-2"
                >
                  <label className="text-[11px] font-semibold text-slate-300 block">
                    {field.label}
                  </label>
                  <div className="flex items-center gap-1.5">
                    <button
                      type="button"
                      disabled={busy}
                      onClick={() => adjustNum(field.value, field.setter, -field.step, field.max)}
                      className="w-8 h-8 rounded-lg bg-[#1e293b] hover:bg-rose-500/25 border border-white/10 text-rose-300 flex items-center justify-center disabled:opacity-40 shrink-0"
                      aria-label={`Reduzir ${field.label}`}
                    >
                      <Minus className="w-3.5 h-3.5" />
                    </button>
                    <input
                      type="text"
                      inputMode="decimal"
                      disabled={busy}
                      value={field.value}
                      onChange={(e) => field.setter(e.target.value)}
                      className="w-full min-w-0 px-2.5 py-1.5 rounded-lg bg-[#182C61]/85 border border-blue-400/25 text-center font-mono-num font-bold text-white text-sm disabled:opacity-60 outline-none focus:border-amber-400/70"
                    />
                    <button
                      type="button"
                      disabled={busy}
                      onClick={() => adjustNum(field.value, field.setter, field.step, field.max)}
                      className="w-8 h-8 rounded-lg bg-[#1e293b] hover:bg-emerald-500/25 border border-white/10 text-emerald-300 flex items-center justify-center disabled:opacity-40 shrink-0"
                      aria-label={`Aumentar ${field.label}`}
                    >
                      <Plus className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>
              ))}
            </div>

            <div className="space-y-3 pt-1">
              <input
                type="text"
                value={reasonNote}
                onChange={(e) => setReasonNote(e.target.value)}
                placeholder="Justificativa fiscal (ex.: equilíbrio das contas públicas, estímulo às empresas...)"
                className="w-full px-3.5 py-2.5 rounded-xl bg-[#182C61]/85 border border-blue-400/25 text-xs text-white placeholder:text-slate-400 outline-none focus:border-amber-400/70"
              />
              <div className="flex flex-wrap gap-2">
                <button
                  type="button"
                  disabled={busy}
                  onClick={handleApplyDirect}
                  className="px-4 py-2 rounded-xl bg-[#d4af37] hover:bg-amber-400 text-[#0f172a] text-xs font-bold inline-flex items-center gap-1.5 disabled:opacity-50"
                >
                  <Wallet className="w-3.5 h-3.5" />
                  <span>Aplicar no Tesouro</span>
                </button>
                <button
                  type="button"
                  disabled={busy}
                  onClick={handleSendMinuta}
                  className="px-4 py-2 rounded-xl bg-sky-600 hover:bg-sky-500 text-white text-xs font-bold inline-flex items-center gap-1.5 disabled:opacity-50"
                >
                  <FileCheck2 className="w-3.5 h-3.5" />
                  <span>Enviar Minuta Oficial</span>
                </button>
                <button
                  type="button"
                  disabled={busy}
                  onClick={handleSendBill}
                  className="px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-bold inline-flex items-center gap-1.5 disabled:opacity-50"
                >
                  <Landmark className="w-3.5 h-3.5" />
                  <span>Propor à Câmara dos Comuns</span>
                </button>
              </div>
            </div>
          </>
        ) : (
          <div className="rounded-xl bg-[#182C61]/85 border border-amber-400/25 p-4 flex items-start gap-3">
            <div className="w-9 h-9 rounded-xl bg-amber-500/15 border border-amber-400/35 flex items-center justify-center shrink-0 mt-0.5">
              <ShieldCheck className="w-4.5 h-4.5 text-amber-400" />
            </div>
            <div className="space-y-1 min-w-0">
              <div className="text-xs font-bold text-amber-200">
                Alteração de Alíquotas Restrita
              </div>
              <p className="text-xs text-slate-300 leading-relaxed">
                Por determinação da Chancelaria do Tesouro, todos os cidadãos podem consultar os impostos e alíquotas vigentes acima para transparência pública. A edição e o envio de propostas tributárias são exclusivos do{' '}
                <strong className="text-white">Chanceler do Erário</strong> e do{' '}
                <strong className="text-white">Primeiro-Ministro</strong>.
              </p>
            </div>
          </div>
        )}
      </div>

      {/* 4. ÚLTIMAS ARRECADAÇÕES DA RECEITA REAL */}
      <div className="rounded-2xl bg-[#182C61]/85 border border-blue-400/25 p-4 sm:p-5 space-y-3 shadow-md">
        <div className="flex items-center justify-between gap-2">
          <div className="text-xs font-bold uppercase tracking-wider text-amber-300">
            Últimas Arrecadações da Receita Real
          </div>
          <span className="text-[10px] font-mono-num text-slate-300">
            {metrics.taxInflows.length} entrada(s)
          </span>
        </div>

        {metrics.taxInflows.length === 0 ? (
          <div className="p-4 rounded-xl bg-[#182C61]/85 border border-blue-400/20 text-xs text-slate-300">
            Nenhuma arrecadação registrada ainda. Emolumentos do Cartório, taxas de incorporação de empresas e retenções da folha aparecerão aqui automaticamente.
          </div>
        ) : (
          <div className="space-y-2 max-h-60 overflow-y-auto pr-1">
            {metrics.taxInflows.slice(0, 8).map((tx) => (
              <div
                key={tx.id}
                className="p-2.5 rounded-xl bg-[#1e293b]/85 border border-blue-400/15 flex items-center justify-between gap-3 text-xs"
              >
                <div className="flex items-center gap-2.5 min-w-0">
                  <div className="w-7 h-7 rounded-lg bg-emerald-500/20 border border-emerald-400/30 text-emerald-300 flex items-center justify-center shrink-0">
                    <ArrowDownLeft className="w-3.5 h-3.5" />
                  </div>
                  <div className="min-w-0">
                    <div className="font-semibold text-white leading-snug break-words">
                      {tx.description}
                    </div>
                    <div className="text-[10px] text-slate-400">
                      {tx.fromName} · {tx.createdAt ? new Date(tx.createdAt).toLocaleDateString('pt-BR') : '—'}
                    </div>
                  </div>
                </div>
                <span className="font-mono-num font-bold text-emerald-300 shrink-0">
                  + {formatGBP(tx.amountGBP)}
                </span>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
