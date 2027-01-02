import React, { useEffect, useMemo, useState } from 'react';
import {
  ArrowDownLeft,
  ArrowLeft,
  ArrowUpRight,
  Banknote,
  Building2,
  Check,
  CheckCircle2,
  Clock,
  Copy,
  CreditCard,
  Eye,
  EyeOff,
  History,
  Home,
  KeyRound,
  Landmark,
  LineChart,
  Lock,
  PiggyBank,
  Plus,
  Send,
  ShieldAlert,
  ShieldCheck,
  Trash2,
  TrendingUp,
  Wallet,
  XCircle,
} from 'lucide-react';
import { UK_ASSETS, formatGBP, getNation, getSectorLabel } from '../../data/ukData';
import type {
  BankAccount,
  BankInstantKeyType,
  BankLoanRequest,
  BankTransaction,
  Citizen,
  Company,
  GameSnapshot,
  PropertyRentalListing,
  WorldState,
} from '../../types/game';
import {
  applySavingsYield,
  bankLoanAction,
  centralBankAuditCommercialBank,
  centralBankToggleBankLicense,
  claimDailyIncome,
  closeBankAccount,
  closeSavingsAccount,
  companyManageProperty,
  configureBankParameters,
  createInstantKey,
  deleteInstantKey,
  executeLoanCollateral,
  moveBankSavings,
  moveSavingsGilts,
  openBankAccount,
  openBrokerageAccount,
  openSavingsAccount,
  repayBankLoan,
  requestBankLoan,
  reviewBankLoanRequest,
  sendBankTransfer,
  setPrimaryBankAccount,
  tradeStock,
  updateBrokerageFees,
} from '../../services/worldService';
import {
  NSI_OFFICIAL_LOGO_URL,
  NSI_OFFICIAL_NAME,
  SAVINGS_YIELD_INTERVAL_MS,
  formatCardExpiry,
  formatClientCountLabel,
  formatGBPExact,
  formatLondonDateTime,
  generateCardNumberBlocks,
  getCitizenCommercialAccounts,
  getCitizenInstantKeys,
  getCitizenOwnedPropertyOptions,
  getInstantKeyTypeLabel,
  getInstitutionClientCount,
  getLoanCreditTerms,
  isBrokerageCompany,
  isCommercialBankCompany,
  isLoanRequestActiveOrPending,
  isNsICompany,
  resolveTransferRecipient,
} from '../../utils/banking';
import { formatRelativeTime } from '../../utils/citizenOffices';
import { InstitutionLogo } from '../InstitutionLogo';

export type BankingTabId =
  | 'minha_conta'
  | 'bancos'
  | 'extrato'
  | 'investir'
  | 'emprestimos'
  | 'gestao';

interface BankingViewProps {
  initialTab?: BankingTabId;
  world: WorldState;
  me: Citizen;
  citizens: Citizen[];
  companies: Company[];
  transactions: BankTransaction[];
  propertyRentals?: PropertyRentalListing[];
  isRoyalAdmin: boolean;
  sessionToken: string | null;
  onSnapshot: (snap: GameSnapshot) => void;
  onSubScreenActive?: (active: boolean) => void;
  onNotify: (msg: string) => void;
}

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

export function BankingView({
  initialTab = 'minha_conta',
  world,
  me,
  citizens,
  companies,
  transactions,
  propertyRentals = [],
  isRoyalAdmin,
  sessionToken,
  onSnapshot,
  onSubScreenActive,
  onNotify,
}: BankingViewProps) {
  const [activeTab, setActiveTab] = useState<BankingTabId>(initialTab);
  const [busy, setBusy] = useState(false);
  const [copiedValue, setCopiedValue] = useState<string | null>(null);
  const [minhaContaSub, setMinhaContaSub] = useState<'overview' | 'transfer' | 'keys' | 'savings' | 'extrato'>('overview');
  const [confirmCloseAccId, setConfirmCloseAccId] = useState<string | null>(null);
  const [confirmCloseSavings, setConfirmCloseSavings] = useState(false);

  // Cartão Realista & Conta Poupança
  const [showCardNumber, setShowCardNumber] = useState(false);
  const [savingsBankId, setSavingsBankId] = useState<string>('');
  const [savingsAmount, setSavingsAmount] = useState('100');
  const [nowTickMs, setNowTickMs] = useState(() => Date.now());

  // Transferência Instantânea (exclusiva por Chave Instantânea)
  const [transferTargetInput, setTransferTargetInput] = useState('');
  const [transferAmount, setTransferAmount] = useState('100');
  const [transferDesc, setTransferDesc] = useState('');

  // Extrato
  const [extratoFilter, setExtratoFilter] = useState<'todos' | 'entradas' | 'saidas'>('todos');

  // Investir / Títulos & Bolsa
  const [giltsAmount, setGiltsAmount] = useState('250');
  const [expandedTickerId, setExpandedTickerId] = useState<string | null>(null);
  const [tradeQty, setTradeQty] = useState('5');
  const [brokerFeeDrafts, setBrokerFeeDrafts] = useState<Record<string, { comm: string; open: string }>>({});

  // Empréstimos
  const [loanBankId, setLoanBankId] = useState('');
  const [loanReqAmount, setLoanReqAmount] = useState('1000');
  const [loanReqReason, setLoanReqReason] = useState('');
  const [loanCollateralPropertyId, setLoanCollateralPropertyId] = useState('');
  const [loanTermDays, setLoanTermDays] = useState('7');
  const [loanRepayAmount, setLoanRepayAmount] = useState('500');
  const [repayDrafts, setRepayDrafts] = useState<Record<string, string>>({});
  const [repossessedPriceDrafts, setRepossessedPriceDrafts] = useState<Record<string, number>>({});

  // Gestão Bancária & Banco da Inglaterra
  const [bankParamsDrafts, setBankParamsDrafts] = useState<
    Record<string, { loanRate: string; savingsRate: string; transferFee: string; openFee: string }>
  >({});
  const [loanRejectReasons, setLoanRejectReasons] = useState<Record<string, string>>({});
  const [cbAuditNotes, setCbAuditNotes] = useState<Record<string, string>>({});
  const [cbAuditVerdicts, setCbAuditVerdicts] = useState<Record<string, 'regular' | 'reservations' | 'warning'>>({});

  useEffect(() => {
    setActiveTab(initialTab);
  }, [initialTab]);

  useEffect(() => {
    if (!me.savingsAccount?.opened) return;
    const id = setInterval(() => setNowTickMs(Date.now()), 1000);
    return () => clearInterval(id);
  }, [me.savingsAccount?.opened]);

  // Separação estrita: Bancos Comerciais vs Corretoras de Valores
  const authorizedCompanies = useMemo(
    () => companies.filter((c) => c.authorized),
    [companies]
  );

  const commercialBanks = useMemo(
    () => authorizedCompanies.filter((c) => isCommercialBankCompany(c) && !isNsICompany(c)),
    [authorizedCompanies]
  );

  const nsiInstitution = useMemo(
    () => companies.find((c) => isNsICompany(c)) || null,
    [companies]
  );

  const brokerages = useMemo(
    () => authorizedCompanies.filter((c) => isBrokerageCompany(c)),
    [authorizedCompanies]
  );

  const allFinancialInstitutions = useMemo(
    () => [...commercialBanks, ...brokerages],
    [commercialBanks, brokerages]
  );

  const listedCompanies = useMemo(
    () => authorizedCompanies.filter((c) => Boolean(c.ipoActive)),
    [authorizedCompanies]
  );

  const myBankAccounts: BankAccount[] = useMemo(
    () => getCitizenCommercialAccounts(me, companies),
    [me, companies]
  );
  const primaryBankAccount = myBankAccounts.find((a) => a.isPrimary) || myBankAccounts[0] || null;
  const activeCardAccount = primaryBankAccount;
  const activeCardBank = activeCardAccount
    ? commercialBanks.find((b) => b.id === activeCardAccount.bankId) || null
    : null;
  const myInstantKeys = useMemo(() => getCitizenInstantKeys(me), [me]);

  useEffect(() => {
    const insideSub = activeTab === 'minha_conta' && minhaContaSub !== 'overview';
    onSubScreenActive?.(insideSub);
    return () => {
      onSubScreenActive?.(false);
    };
  }, [activeTab, minhaContaSub, onSubScreenActive]);

  useEffect(() => {
    if (!savingsBankId && (nsiInstitution || commercialBanks.length > 0)) {
      setSavingsBankId(nsiInstitution?.id || primaryBankAccount?.bankId || commercialBanks[0].id);
    }
  }, [savingsBankId, nsiInstitution, commercialBanks, primaryBankAccount?.bankId]);

  useEffect(() => {
    const sa = me.savingsAccount;
    if (!sa?.opened || sa.balanceGBP <= 0) return;
    const elapsed = nowTickMs - (sa.lastYieldAt || sa.openedAt);
    if (elapsed < SAVINGS_YIELD_INTERVAL_MS || busy) return;
    let cancelled = false;
    void applySavingsYield(sessionToken)
      .then((res) => {
        if (!cancelled && res) {
          onSnapshot(res.snapshot);
          if (res.yieldAdded > 0) {
            onNotify(`Rendimento automático da Conta Poupança: +${formatGBPExact(res.yieldAdded)}!`);
          }
        }
      })
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, [
    me.savingsAccount?.opened,
    me.savingsAccount?.balanceGBP,
    me.savingsAccount?.lastYieldAt,
    me.savingsAccount?.openedAt,
    nowTickMs,
    busy,
    sessionToken,
    onSnapshot,
    onNotify,
  ]);

  const myBrokerage = useMemo(() => {
    if (me.brokerageId) {
      const found = brokerages.find((b) => b.id === me.brokerageId);
      if (found) return found;
    }
    return brokerages.find((b) => (b.clients || []).includes(me.userId)) || null;
  }, [brokerages, me.brokerageId, me.userId]);

  const isCentralBankGov =
    world.centralBankGovernorId === me.userId ||
    world.centralBankViceGovernorId === me.userId ||
    isRoyalAdmin;

  const myManagedCommercialBanks = useMemo(
    () =>
      commercialBanks.filter(
        (b) => b.ownerId === me.userId || b.presidentId === me.userId || isRoyalAdmin
      ),
    [commercialBanks, me.userId, isRoyalAdmin]
  );

  const myManagedBrokerages = useMemo(
    () =>
      brokerages.filter(
        (b) => b.ownerId === me.userId || b.presidentId === me.userId || isRoyalAdmin
      ),
    [brokerages, me.userId, isRoyalAdmin]
  );

  const canAccessGestao =
    isCentralBankGov || myManagedCommercialBanks.length > 0 || myManagedBrokerages.length > 0;

  useEffect(() => {
    if (activeTab === 'gestao' && !canAccessGestao) {
      setActiveTab('minha_conta');
    }
  }, [activeTab, canAccessGestao]);

  const myLoanRequests = useMemo(() => {
    const list: BankLoanRequest[] = [];
    for (const b of commercialBanks) {
      for (const r of b.loanRequests || []) {
        if (r.borrowerId === me.userId) list.push(r);
      }
    }
    return list.sort((a, b) => b.requestedAt - a.requestedAt);
  }, [commercialBanks, me.userId]);

  const ownedCollateralOptions = useMemo(
    () => getCitizenOwnedPropertyOptions(me, propertyRentals, companies),
    [me, propertyRentals, companies]
  );

  const selectedLoanBank = useMemo(
    () => commercialBanks.find((b) => b.id === loanBankId) || null,
    [commercialBanks, loanBankId]
  );

  const selectedCollateralOption = useMemo(
    () => ownedCollateralOptions.find((o) => o.propertyId === loanCollateralPropertyId) || null,
    [ownedCollateralOptions, loanCollateralPropertyId]
  );

  const creditTerms = useMemo(
    () =>
      getLoanCreditTerms(
        selectedLoanBank,
        Boolean(selectedCollateralOption),
        selectedCollateralOption?.commercialValueGBP || 0
      ),
    [selectedLoanBank, selectedCollateralOption]
  );

  const baseCentralBankRate = Number(world.bankRate ?? 4.75);
  const maxSavingsRatePct = Math.round((baseCentralBankRate + 2) * 100) / 100;

  // Transações do jogador ordenadas por data decrescente
  const myTransactions = useMemo(() => {
    return [...transactions]
      .filter((tx) => tx.fromId === me.userId || tx.toId === me.userId)
      .sort((a, b) => (b.createdAt || 0) - (a.createdAt || 0));
  }, [transactions, me.userId]);

  const incomingTransactions = useMemo(
    () => myTransactions.filter((tx) => tx.toId === me.userId && tx.fromId !== me.userId),
    [myTransactions, me.userId]
  );
  const outgoingTransactions = useMemo(
    () => myTransactions.filter((tx) => tx.fromId === me.userId && tx.toId !== me.userId),
    [myTransactions, me.userId]
  );

  const filteredExtrato = useMemo(() => {
    if (extratoFilter === 'entradas') return incomingTransactions;
    if (extratoFilter === 'saidas') return outgoingTransactions;
    return myTransactions;
  }, [extratoFilter, incomingTransactions, outgoingTransactions, myTransactions]);

  const totalEntradas = useMemo(
    () => incomingTransactions.reduce((acc, tx) => acc + (tx.amountGBP || 0), 0),
    [incomingTransactions]
  );
  const totalSaidas = useMemo(
    () => outgoingTransactions.reduce((acc, tx) => acc + (tx.amountGBP || 0), 0),
    [outgoingTransactions]
  );

  const lseIndexHistory = useMemo(() => {
    if (listedCompanies.length === 0) return [1000, 1005, 1002, 1010];
    const maxLen = Math.max(4, ...listedCompanies.map((c) => (c.priceHistory || []).length));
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

  const marketFacts = world.marketFacts || [];

  const resolvedTransferPreview = useMemo(() => {
    if (!transferTargetInput.trim()) {
      return { citizen: null, matchedVia: null, isSelf: false, bankName: null as string | null };
    }
    const res = resolveTransferRecipient(transferTargetInput, citizens, me.userId);
    if (!res.citizen) {
      return { ...res, bankName: null as string | null };
    }
    const accs = getCitizenCommercialAccounts(res.citizen, companies);
    const primary = accs.find((a) => a.isPrimary) || accs[0] || null;
    return {
      ...res,
      bankName: primary?.bankName || res.citizen.bankName || 'Banco Comercial',
    };
  }, [transferTargetInput, citizens, me.userId, companies]);

  function copyText(value: string, label: string) {
    if (navigator?.clipboard?.writeText) {
      navigator.clipboard.writeText(value).catch(() => {});
    }
    setCopiedValue(value);
    onNotify(`${label} copiado: ${value}`);
    setTimeout(() => {
      setCopiedValue((prev) => (prev === value ? null : prev));
    }, 2200);
  }

  async function handleTransferSubmit(e: React.FormEvent) {
    e.preventDefault();
    const amt = Number(transferAmount);
    if (!transferTargetInput.trim() || !Number.isFinite(amt) || amt <= 0) {
      onNotify('Digite ou cole a Chave Instantânea (£) do destinatário e um valor válido.');
      return;
    }
    if (!resolvedTransferPreview.citizen) {
      onNotify(
        resolvedTransferPreview.isSelf
          ? 'Você não pode transferir para a sua própria Chave Instantânea (£).'
          : 'Chave Instantânea (£) não encontrada. Confira o código informado.'
      );
      return;
    }
    setBusy(true);
    try {
      const next = await sendBankTransfer(transferTargetInput.trim(), amt, transferDesc, sessionToken);
      onSnapshot(next);
      const targetName = resolvedTransferPreview.citizen?.politicalName || 'destinatário';
      setTransferTargetInput('');
      setTransferAmount('100');
      setTransferDesc('');
      onNotify(`Transferência instantânea de ${formatGBP(amt)} enviada para ${targetName}!`);
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Erro ao concluir transferência.');
    } finally {
      setBusy(false);
    }
  }

  async function handleCreateKey(type: BankInstantKeyType) {
    setBusy(true);
    try {
      const next = await createInstantKey(type, sessionToken);
      onSnapshot(next);
      onNotify(`Chave Instantânea (${getInstantKeyTypeLabel(type)}) criada com sucesso!`);
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Erro ao criar Chave Instantânea.');
    } finally {
      setBusy(false);
    }
  }

  async function handleDeleteKey(keyId: string) {
    setBusy(true);
    try {
      const next = await deleteInstantKey(keyId, sessionToken);
      onSnapshot(next);
      onNotify('Chave Instantânea removida da sua conta.');
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Erro ao excluir chave.');
    } finally {
      setBusy(false);
    }
  }

  async function handleOpenCommercialBank(bankId: string) {
    const isFirstBonus = !me.commercialBonusClaimed && myBankAccounts.length === 0;
    setBusy(true);
    try {
      const next = await openBankAccount(bankId, sessionToken);
      onSnapshot(next);
      onNotify(
        isFirstBonus
          ? 'Conta Comercial aberta! Bônus inicial de £2.500 creditado na sua conta.'
          : 'Conta corrente aberta com sucesso no Banco Comercial!'
      );
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Erro ao abrir conta corrente.');
    } finally {
      setBusy(false);
    }
  }

  async function handleClaimDailyIncomeInBank() {
    setBusy(true);
    try {
      const next = await claimDailyIncome(sessionToken);
      onSnapshot(next);
      onNotify(
        primaryBankAccount
          ? `Renda diária de £500 creditada na sua Conta Comercial (${primaryBankAccount.bankName})!`
          : 'Renda diária de £500 creditada na sua Conta Comercial!'
      );
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Erro ao resgatar renda diária.');
    } finally {
      setBusy(false);
    }
  }

  async function handleSetPrimaryAccount(accountId: string) {
    setBusy(true);
    try {
      const next = await setPrimaryBankAccount(accountId, sessionToken);
      onSnapshot(next);
      onNotify('Conta principal atualizada!');
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Erro ao definir conta principal.');
    } finally {
      setBusy(false);
    }
  }

  async function handleCloseCommercialBank(accountId: string) {
    setBusy(true);
    try {
      const next = await closeBankAccount(accountId, sessionToken);
      onSnapshot(next);
      setConfirmCloseAccId(null);
      onNotify('Conta corrente encerrada com sucesso.');
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Erro ao encerrar conta corrente.');
    } finally {
      setBusy(false);
    }
  }

  async function handleOpenBrokerage(brokerId: string) {
    setBusy(true);
    try {
      const next = await openBrokerageAccount(brokerId, sessionToken);
      onSnapshot(next);
      onNotify('Conta de investimentos ativada na Corretora!');
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Erro ao abrir conta na corretora.');
    } finally {
      setBusy(false);
    }
  }

  async function handleOpenSavingsAccount(targetBankId?: string) {
    const bankToOpen = targetBankId || savingsBankId;
    if (!bankToOpen) {
      onNotify('Selecione a Poupança e Investimentos Nacionais (NS&I) ou um Banco Comercial.');
      return;
    }
    setBusy(true);
    try {
      const next = await openSavingsAccount(bankToOpen, sessionToken);
      onSnapshot(next);
      onNotify('Conta Poupança aberta com sucesso! Seus depósitos já rendem periodicamente.');
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Erro ao abrir Conta Poupança.');
    } finally {
      setBusy(false);
    }
  }

  async function handleCloseSavingsAccount() {
    setBusy(true);
    try {
      const next = await closeSavingsAccount(sessionToken);
      onSnapshot(next);
      setConfirmCloseSavings(false);
      onNotify('Conta Poupança encerrada e saldo resgatado para a sua Conta Corrente.');
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Erro ao encerrar Conta Poupança.');
    } finally {
      setBusy(false);
    }
  }

  async function handleMoveSavings(action: 'deposit' | 'withdraw') {
    const amt = Number(savingsAmount);
    if (!Number.isFinite(amt) || amt <= 0) {
      onNotify('Informe um valor válido em Libras (£).');
      return;
    }
    setBusy(true);
    try {
      const next = await moveBankSavings(action, amt, sessionToken);
      onSnapshot(next);
      onNotify(
        action === 'deposit'
          ? `Depósito de ${formatGBPExact(amt)} transferido para sua Conta Poupança!`
          : `Resgate de ${formatGBPExact(amt)} creditado na sua Conta Corrente!`
      );
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Erro ao movimentar Conta Poupança.');
    } finally {
      setBusy(false);
    }
  }

  async function handleGilts(delta: number) {
    if (!Number.isFinite(delta) || delta === 0) return;
    setBusy(true);
    try {
      const next = await moveSavingsGilts(delta, sessionToken);
      onSnapshot(next);
      onNotify(
        delta > 0
          ? `Aplicação de ${formatGBP(delta)} em Títulos Públicos concluída!`
          : `Resgate de ${formatGBP(Math.abs(delta))} creditado em conta!`
      );
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Operação em Títulos Públicos falhou.');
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
          ? `${qty} ação(ões) compradas na Bolsa de Valores de Londres!`
          : `${qty} ação(ões) vendidas na Bolsa de Valores de Londres!`
      );
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Ordem recusada na Bolsa.');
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
      onNotify('Taxas da Corretora atualizadas!');
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Erro ao atualizar taxas da corretora.');
    } finally {
      setBusy(false);
    }
  }

  async function handleRequestBankLoan(e: React.FormEvent) {
    e.preventDefault();
    const amt = Number(loanReqAmount);
    if (!loanBankId) {
      onNotify('Selecione o Banco Comercial desejado.');
      return;
    }
    if (!Number.isFinite(amt) || amt < 100) {
      onNotify('Informe um valor válido de pelo menos £100 para o empréstimo.');
      return;
    }
    if (amt > creditTerms.maxAmountGBP) {
      onNotify(
        `O limite máximo para esta modalidade é ${formatGBP(creditTerms.maxAmountGBP)}.`
      );
      return;
    }
    if (!loanReqReason.trim()) {
      onNotify('Informe o motivo do pedido de empréstimo.');
      return;
    }
    if (selectedCollateralOption?.mortgagedLoan) {
      onNotify('Este imóvel já está vinculado como garantia de outro empréstimo.');
      return;
    }
    if (selectedCollateralOption?.isForSale) {
      onNotify('Retire o imóvel da venda antes de vinculá-lo como garantia.');
      return;
    }
    setBusy(true);
    try {
      const next = await requestBankLoan(
        loanBankId,
        amt,
        loanReqReason.trim(),
        sessionToken,
        {
          collateralPropertyId: loanCollateralPropertyId || undefined,
          termDays: Number(loanTermDays) || 7,
        }
      );
      onSnapshot(next);
      setLoanReqReason('');
      setLoanCollateralPropertyId('');
      onNotify(
        loanCollateralPropertyId
          ? 'Solicitação com garantia de imóvel enviada para análise do Banco Comercial!'
          : 'Solicitação de empréstimo enviada para análise do Banco Comercial!'
      );
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Erro ao solicitar empréstimo.');
    } finally {
      setBusy(false);
    }
  }

  async function handleRepayLoan() {
    const amt = Number(loanRepayAmount);
    if (!Number.isFinite(amt) || amt <= 0) return;
    setBusy(true);
    try {
      const next = await bankLoanAction('repay', amt, sessionToken);
      onSnapshot(next);
      onNotify('Amortização de empréstimo concluída com sucesso!');
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Erro ao quitar parcela.');
    } finally {
      setBusy(false);
    }
  }

  async function handleRepaySpecificLoan(bankId: string, requestId: string, amountGBP: number) {
    if (!Number.isFinite(amountGBP) || amountGBP <= 0) {
      onNotify('Informe um valor válido para amortização.');
      return;
    }
    setBusy(true);
    try {
      const next = await repayBankLoan(bankId, requestId, amountGBP, sessionToken);
      onSnapshot(next);
      onNotify('Pagamento de parcela registrado! Garantia verificada automaticamente.');
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Erro ao pagar parcela do contrato.');
    } finally {
      setBusy(false);
    }
  }

  async function handleExecuteCollateral(bankId: string, requestId: string, propertyName?: string) {
    setBusy(true);
    try {
      const next = await executeLoanCollateral(bankId, requestId, sessionToken);
      onSnapshot(next);
      onNotify(
        propertyName
          ? `Garantia executada! "${propertyName}" transferido para o patrimônio do banco.`
          : 'Garantia executada e imóvel transferido para o banco!'
      );
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Erro ao executar garantia.');
    } finally {
      setBusy(false);
    }
  }

  async function handleConfigureBankParams(bankId: string) {
    const draft = bankParamsDrafts[bankId];
    if (!draft) return;
    const parsedLoan = draft.loanRate !== '' ? Number(draft.loanRate) : undefined;
    const parsedSavings = draft.savingsRate !== '' ? Number(draft.savingsRate) : undefined;
    const parsedTransfer = draft.transferFee !== '' ? Number(draft.transferFee) : undefined;
    const parsedOpen = draft.openFee !== '' ? Number(draft.openFee) : undefined;

    if (parsedLoan !== undefined && (!Number.isFinite(parsedLoan) || parsedLoan < 0)) {
      onNotify('A taxa de juros para empréstimos deve ser maior ou igual a 0%.');
      return;
    }
    if (
      parsedSavings !== undefined &&
      (!Number.isFinite(parsedSavings) || parsedSavings < 0 || parsedSavings > maxSavingsRatePct)
    ) {
      onNotify(
        `O rendimento da poupança não pode exceder o teto do Banco Central (${maxSavingsRatePct.toFixed(2)}%).`
      );
      return;
    }
    if (parsedTransfer !== undefined && (!Number.isFinite(parsedTransfer) || parsedTransfer < 0)) {
      onNotify('A tarifa de manutenção/transferência deve ser maior ou igual a £0.');
      return;
    }

    setBusy(true);
    try {
      const next = await configureBankParameters(
        bankId,
        {
          loanInterestRatePct: parsedLoan,
          savingsInterestRatePct: parsedSavings,
          transferFeeGBP: parsedTransfer,
          openingFeeGBP: parsedOpen,
        },
        sessionToken
      );
      onSnapshot(next);
      onNotify('Taxas e parâmetros do banco atualizados!');
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Erro ao atualizar parâmetros.');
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
      onNotify(decision === 'approved' ? 'Empréstimo aprovado e creditado em tempo real!' : 'Solicitação recusada.');
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Erro ao avaliar solicitação.');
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
          ? 'Licença bancária regularizada pelo Banco da Inglaterra!'
          : 'Operações bancárias suspensas pelo Banco da Inglaterra!'
      );
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Erro ao alterar licença.');
    } finally {
      setBusy(false);
    }
  }

  async function handleAuditCommercialBank(bankId: string) {
    const notes = cbAuditNotes[bankId] || '';
    const verdict = cbAuditVerdicts[bankId] || 'regular';
    if (!notes.trim()) {
      onNotify('Redija as observações da inspeção técnica antes de publicar.');
      return;
    }
    setBusy(true);
    try {
      const next = await centralBankAuditCommercialBank(bankId, verdict, notes.trim(), sessionToken);
      onSnapshot(next);
      setCbAuditNotes((p) => ({ ...p, [bankId]: '' }));
      onNotify('Parecer de auditoria publicado pelo Banco da Inglaterra!');
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Erro ao publicar parecer.');
    } finally {
      setBusy(false);
    }
  }

  const tabs: { id: BankingTabId; label: string; badge?: number }[] = [
    { id: 'minha_conta', label: 'Minha Conta' },
    { id: 'bancos', label: 'Bancos', badge: commercialBanks.length },
  ];

  const hasHandleKey = myInstantKeys.some((k) => k.type === 'handle');
  const hasCitizenIdKey = myInstantKeys.some((k) => k.type === 'citizen_id');

  return (
    <div className="space-y-5">
      {/* Cabeçalho Pessoal Limpo (oculto quando em sub-tela interna exclusiva) */}
      {!(activeTab === 'minha_conta' && minhaContaSub !== 'overview') && (
        <>
          <div className="rounded-2xl border border-[#d4af37]/30 bg-gradient-to-br from-[#122354] via-[#182C61] to-[#122354] p-4 sm:p-5 shadow-lg flex flex-wrap items-center justify-between gap-4">
            <div>
              <div className="text-[10px] font-bold uppercase tracking-widest text-[#d4af37]">
                Conta Pessoal · Libra Esterlina (£)
              </div>
              <h2 className="font-display text-xl sm:text-2xl font-bold text-white mt-0.5">
                {me.politicalName}
              </h2>
              <div className="text-xs text-slate-300 mt-0.5">
                Conta Principal: <strong className="text-[#d4af37]">{primaryBankAccount?.bankName || 'Nenhuma'}</strong> ({primaryBankAccount?.accountNumber || 'Pendente'})
              </div>
            </div>
            <div className="flex flex-wrap items-center gap-4">
              <div className="text-right">
                <div className="text-[10px] uppercase tracking-wider text-slate-300">
                  Saldo Disponível
                </div>
                <div className="font-mono-num text-xl sm:text-2xl font-bold text-[#d4af37]">
                  {formatGBP(me.balanceGBP)}
                </div>
              </div>
            </div>
          </div>

          {/* Resumo Rápido */}
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
            <div className="p-3 rounded-xl bg-[#122354] border border-[#d4af37]/25 text-xs">
              <div className="text-[10px] text-slate-400">Conta Poupança</div>
              <div className="font-mono-num font-bold text-emerald-300 mt-0.5">
                {me.savingsAccount?.opened
                  ? formatGBPExact(me.savingsAccount.balanceGBP || 0)
                  : 'Não aberta'}
              </div>
            </div>
            <div className="p-3 rounded-xl bg-[#122354] border border-[#d4af37]/25 text-xs">
              <div className="text-[10px] text-slate-400">Títulos do Tesouro</div>
              <div className="font-mono-num font-bold text-sky-300 mt-0.5">
                {formatGBP(me.savingsGBP || 0)}
              </div>
            </div>
            <div className="p-3 rounded-xl bg-[#122354] border border-[#d4af37]/25 text-xs">
              <div className="text-[10px] text-slate-400">Dívida de Empréstimo</div>
              <div className="font-mono-num font-bold text-rose-300 mt-0.5">
                {formatGBP(me.loanGBP || 0)}
              </div>
            </div>
            <div className="p-3 rounded-xl bg-[#122354] border border-[#d4af37]/25 text-xs">
              <div className="text-[10px] text-slate-400">Pontuação de Crédito</div>
              <div className="font-mono-num font-bold text-[#d4af37] mt-0.5">
                {me.creditScore} pts
              </div>
            </div>
          </div>

          {/* Barra Superior do Banco: EXATAMENTE 2 Abas (Minha Conta e Bancos) */}
          <div className="grid grid-cols-2 gap-1.5 p-1.5 rounded-2xl bg-[#122354] border border-[#d4af37]/25">
            {tabs.map((tab) => {
              const active = activeTab === tab.id;
          return (
            <button
              key={tab.id}
              type="button"
              onClick={() => {
                setActiveTab(tab.id);
                if (tab.id === 'minha_conta') setMinhaContaSub('overview');
              }}
              className={`whitespace-nowrap px-4 py-2.5 rounded-xl text-xs font-bold transition-all flex items-center justify-center gap-1.5 ${
                active
                  ? 'bg-[#d4af37] text-[#0b1120] shadow-sm'
                  : 'text-slate-300 hover:text-white hover:bg-white/5'
              }`}
            >
              <span>{tab.label}</span>
              {typeof tab.badge === 'number' && tab.badge > 0 && (
                <span
                  className={`font-mono-num text-[10px] px-1.5 py-0.5 rounded-md ${
                    active ? 'bg-[#122354]/20 text-[#0b1120]' : 'bg-white/10 text-slate-300'
                  }`}
                >
                  {tab.badge}
                </span>
              )}
            </button>
          );
        })}
          </div>
        </>
      )}

      {/* 1. ABA MINHA CONTA */}
      {activeTab === 'minha_conta' && (
        <div className="space-y-5">
          {minhaContaSub !== 'overview' && (
            <button
              type="button"
              onClick={() => {
                setMinhaContaSub('overview');
                setConfirmCloseSavings(false);
              }}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-[#182C61]/85 hover:bg-[#102657] border border-[#d4af37]/35 text-xs font-bold text-[#d4af37] transition-colors"
            >
              <ArrowLeft className="w-3.5 h-3.5" />
              <span>Voltar</span>
            </button>
          )}

          {minhaContaSub === 'overview' && (
            <div className="max-w-xl mx-auto space-y-5">
              {/* CARTÃO DE DÉBITO DA CONTA PRINCIPAL */}
              <div className="rounded-2xl border border-[#d4af37]/30 bg-[#122354] p-4 sm:p-5 space-y-4">

                {(() => {
                  const cardSeed = `${me.userId}_${activeCardAccount?.bankId || 'sem_banco'}_${activeCardAccount?.accountNumber || '00000000'}`;
                  const [b1, b2, b3, b4] = generateCardNumberBlocks(cardSeed);
                  const expiryLabel = formatCardExpiry(activeCardAccount?.openedAt || me.createdAt);
                  const fullCardNum = `${b1} ${b2} ${b3} ${b4}`;
                  return (
                    <div className="relative rounded-2xl overflow-hidden border border-[#d4af37]/55 bg-gradient-to-br from-[#122354] via-[#182C61] to-[#122354] p-5 sm:p-6 shadow-[0_18px_40px_-14px_rgba(0,0,0,0.85)] select-none">
                      {/* Textura metálica escovada e reflexo especular sutil */}
                      <div
                        className="pointer-events-none absolute inset-0 opacity-30"
                        style={{
                          backgroundImage:
                            'repeating-linear-gradient(125deg, rgba(255,255,255,0.03) 0px, rgba(255,255,255,0.03) 1px, transparent 1px, transparent 4px)',
                        }}
                      />
                      <div className="pointer-events-none absolute -top-24 -right-16 w-60 h-60 rounded-full bg-[#d4af37]/12 blur-2xl" />
                      <div className="pointer-events-none absolute -bottom-24 -left-16 w-56 h-56 rounded-full bg-sky-400/10 blur-2xl" />

                      <div className="relative z-10 flex flex-col justify-between gap-6 min-h-[196px]">
                        {/* Topo do Cartão: Nome & Brasão do Banco Correspondente */}
                        <div className="flex items-start justify-between gap-3">
                          <div className="flex items-center gap-3 min-w-0">
                            <div className="w-10 h-10 rounded-xl bg-gradient-to-br from-[#d4af37]/30 to-[#182C61] border border-[#d4af37]/60 flex items-center justify-center shrink-0 overflow-hidden shadow-inner">
                              {activeCardBank?.logoUrl ? (
                                <img
                                  src={activeCardBank.logoUrl}
                                  alt={activeCardAccount?.bankName || 'Brasão do Banco'}
                                  className="w-full h-full object-cover"
                                  referrerPolicy="no-referrer"
                                />
                              ) : (
                                <svg
                                  viewBox="0 0 32 32"
                                  className="w-6 h-6 text-[#f5d77a]"
                                  fill="none"
                                  aria-hidden="true"
                                >
                                  <path
                                    d="M16 3L27 7.5V15.5C27 22.1 22.3 27.6 16 29.5C9.7 27.6 5 22.1 5 15.5V7.5L16 3Z"
                                    stroke="currentColor"
                                    strokeWidth="1.8"
                                    fill="rgba(212,175,55,0.16)"
                                  />
                                  <path
                                    d="M10.5 14.5L12.5 11L16 13.5L19.5 11L21.5 14.5V19H10.5V14.5Z"
                                    fill="currentColor"
                                  />
                                </svg>
                              )}
                            </div>
                            <div className="min-w-0">
                              <div className="text-[10px] font-bold uppercase tracking-[0.18em] text-[#f5d77a]">
                                Reino Unido · Libra Esterlina
                              </div>
                              <div className="font-display text-base sm:text-lg font-bold text-white truncate leading-tight">
                                {activeCardAccount ? activeCardAccount.bankName : 'Conta Corrente Pendente'}
                              </div>
                            </div>
                          </div>

                          {/* Bandeira Metálica */}
                          <div className="flex flex-col items-end shrink-0">
                            <div className="flex items-center -space-x-2">
                              <span className="w-6 h-6 rounded-full bg-gradient-to-br from-[#f6e29c] to-[#b8860b] opacity-90 border border-[#f5d77a]/40" />
                              <span className="w-6 h-6 rounded-full bg-gradient-to-br from-slate-200/85 to-slate-500/85 opacity-80 border border-white/30" />
                            </div>
                            <span className="text-[9px] font-bold uppercase tracking-widest text-slate-300 mt-1">
                              Débito
                            </span>
                          </div>
                        </div>

                        {/* Chip Dourado + Contactless */}
                        <div className="flex items-center justify-between gap-4">
                          <div className="flex items-center gap-3">
                            {/* Chip Dourado Realista */}
                            <div className="relative w-12 h-9 rounded-lg bg-gradient-to-br from-[#f8e7a6] via-[#d4af37] to-[#8c6712] border border-[#fef3c7]/60 shadow-md overflow-hidden">
                              <svg
                                viewBox="0 0 48 36"
                                className="w-full h-full opacity-70"
                                fill="none"
                                aria-hidden="true"
                              >
                                <rect x="1" y="1" width="46" height="34" rx="5" stroke="#5c4106" strokeWidth="1" />
                                <line x1="16" y1="1" x2="16" y2="35" stroke="#5c4106" strokeWidth="1" />
                                <line x1="32" y1="1" x2="32" y2="35" stroke="#5c4106" strokeWidth="1" />
                                <line x1="1" y1="12" x2="16" y2="12" stroke="#5c4106" strokeWidth="1" />
                                <line x1="1" y1="24" x2="16" y2="24" stroke="#5c4106" strokeWidth="1" />
                                <line x1="32" y1="12" x2="47" y2="12" stroke="#5c4106" strokeWidth="1" />
                                <line x1="32" y1="24" x2="47" y2="24" stroke="#5c4106" strokeWidth="1" />
                                <rect x="16" y="10" width="16" height="16" rx="3" stroke="#5c4106" strokeWidth="1" />
                              </svg>
                            </div>

                            {/* Ícone Contactless (NFC) */}
                            <svg
                              viewBox="0 0 28 28"
                              className="w-6 h-6 text-slate-200/85"
                              fill="none"
                              aria-label="Aproximação sem contato"
                            >
                              <path
                                d="M7.5 18.5C9.2 15.8 9.2 12.2 7.5 9.5"
                                stroke="currentColor"
                                strokeWidth="1.9"
                                strokeLinecap="round"
                              />
                              <path
                                d="M11.5 20.5C14 16.5 14 11.5 11.5 7.5"
                                stroke="currentColor"
                                strokeWidth="1.9"
                                strokeLinecap="round"
                              />
                              <path
                                d="M15.5 22.5C19 17.2 19 10.8 15.5 5.5"
                                stroke="currentColor"
                                strokeWidth="1.9"
                                strokeLinecap="round"
                              />
                              <path
                                d="M19.5 24.5C24 17.8 24 10.2 19.5 3.5"
                                stroke="currentColor"
                                strokeWidth="1.9"
                                strokeLinecap="round"
                              />
                            </svg>
                          </div>

                          <div className="text-right">
                            <div className="text-[9px] uppercase tracking-widest text-slate-400">
                              Conta Corrente
                            </div>
                            <div className="font-mono-num text-sm sm:text-base font-bold text-[#f5d77a]">
                              {formatGBPExact(me.balanceGBP)}
                            </div>
                          </div>
                        </div>

                        {/* Número em 4 Blocos com Ocultar / Mostrar */}
                        <div className="space-y-3">
                          <div className="flex flex-wrap items-center justify-between gap-2">
                            <div className="font-mono-num text-base sm:text-lg font-bold tracking-[0.16em] text-white tabular-nums">
                              {showCardNumber
                                ? `${b1}  ${b2}  ${b3}  ${b4}`
                                : `••••  ••••  ••••  ${b4}`}
                            </div>
                            <div className="flex items-center gap-1.5">
                              <button
                                type="button"
                                onClick={() => setShowCardNumber((v) => !v)}
                                className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-white/10 hover:bg-white/20 border border-white/15 text-[11px] font-bold text-slate-100 transition-colors whitespace-nowrap shrink-0"
                              >
                                {showCardNumber ? (
                                  <>
                                    <EyeOff className="w-3.5 h-3.5 text-[#d4af37]" />
                                    <span>Ocultar</span>
                                  </>
                                ) : (
                                  <>
                                    <Eye className="w-3.5 h-3.5 text-[#d4af37]" />
                                    <span>Mostrar</span>
                                  </>
                                )}
                              </button>
                              {showCardNumber && (
                                <button
                                  type="button"
                                  onClick={() => copyText(fullCardNum, 'Número do Cartão')}
                                  className="p-1.5 rounded-lg bg-white/10 hover:bg-white/20 text-slate-200"
                                  title="Copiar Número do Cartão"
                                >
                                  {copiedValue === fullCardNum ? (
                                    <Check className="w-3.5 h-3.5 text-emerald-400" />
                                  ) : (
                                    <Copy className="w-3.5 h-3.5" />
                                  )}
                                </button>
                              )}
                            </div>
                          </div>

                          {/* Titular & Validade */}
                          <div className="flex items-end justify-between gap-4 pt-2 border-t border-white/10">
                            <div className="min-w-0">
                              <div className="text-[9px] uppercase tracking-[0.18em] text-slate-400">
                                Titular
                              </div>
                              <div className="font-mono-num text-xs sm:text-sm font-bold tracking-wider text-slate-100 truncate">
                                {me.politicalName.toUpperCase()}
                              </div>
                            </div>
                            <div className="text-right shrink-0">
                              <div className="text-[9px] uppercase tracking-[0.18em] text-slate-400">
                                Validade
                              </div>
                              <div className="font-mono-num text-xs sm:text-sm font-bold text-[#f5d77a]">
                                {expiryLabel}
                              </div>
                            </div>
                          </div>
                        </div>
                      </div>
                    </div>
                  );
                })()}

                {activeCardAccount ? (
                  <div className="grid grid-cols-2 gap-3">
                    <div className="p-3 rounded-xl bg-[#182C61]/85/80 border border-[#D4AF37]/40 flex items-center justify-between gap-2">
                      <div>
                        <div className="text-[10px] text-slate-400 uppercase tracking-wider">
                          Código da Agência
                        </div>
                        <div className="font-mono-num text-sm font-bold text-[#d4af37] mt-0.5">
                          {activeCardAccount.branchCode}
                        </div>
                      </div>
                      <button
                        type="button"
                        onClick={() => copyText(activeCardAccount.branchCode || '', 'Código da Agência')}
                        className="p-1.5 rounded-lg hover:bg-white/10 text-slate-300 hover:text-white"
                        title="Copiar Código da Agência"
                      >
                        {copiedValue === activeCardAccount.branchCode ? (
                          <Check className="w-3.5 h-3.5 text-emerald-400" />
                        ) : (
                          <Copy className="w-3.5 h-3.5" />
                        )}
                      </button>
                    </div>

                    <div className="p-3 rounded-xl bg-[#182C61]/85/80 border border-[#D4AF37]/40 flex items-center justify-between gap-2">
                      <div>
                        <div className="text-[10px] text-slate-400 uppercase tracking-wider">
                          Número da Conta
                        </div>
                        <div className="font-mono-num text-sm font-bold text-white mt-0.5">
                          {activeCardAccount.accountNumber}
                        </div>
                      </div>
                      <button
                        type="button"
                        onClick={() => copyText(activeCardAccount.accountNumber, 'Número da Conta')}
                        className="p-1.5 rounded-lg hover:bg-white/10 text-slate-300 hover:text-white"
                        title="Copiar Número da Conta"
                      >
                        {copiedValue === activeCardAccount.accountNumber ? (
                          <Check className="w-3.5 h-3.5 text-emerald-400" />
                        ) : (
                          <Copy className="w-3.5 h-3.5" />
                        )}
                      </button>
                    </div>
                  </div>
                ) : (
                  <div className="p-3.5 rounded-xl bg-[#182C61]/85/75 border border-[#d4af37]/30 flex flex-wrap items-center justify-between gap-3 text-xs">
                    <span className="text-slate-200">
                      Abra sua primeira <strong>Conta Comercial</strong> em um Banco Comercial para receber o bônus inicial de <strong className="text-[#f5d77a]">£2.500</strong>, liberar recebimentos e resgatar a renda diária.
                    </span>
                    <button
                      type="button"
                      onClick={() => setActiveTab('bancos')}
                      className="px-3.5 py-2 rounded-xl bg-[#d4af37] hover:bg-amber-400 text-[#0b1120] font-bold whitespace-nowrap"
                    >
                      Escolher Banco
                    </button>
                  </div>
                )}
              </div>

              {/* 4 Botões de Ação com Ícones */}
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                <button
                  type="button"
                  onClick={() => setMinhaContaSub('transfer')}
                  className="flex flex-col items-center justify-center gap-2 p-4 rounded-2xl bg-[#122354] hover:bg-[#1E3779] border border-[#d4af37]/30 hover:border-[#d4af37]/75 transition-all group"
                >
                  <div className="w-10 h-10 rounded-xl bg-[#d4af37]/15 border border-[#d4af37]/40 flex items-center justify-center text-[#d4af37] group-hover:scale-105 transition-transform">
                    <Send className="w-4 h-4" />
                  </div>
                  <span className="text-xs font-bold text-white whitespace-nowrap">Transferir</span>
                </button>
                <button
                  type="button"
                  onClick={() => setMinhaContaSub('keys')}
                  className="flex flex-col items-center justify-center gap-2 p-4 rounded-2xl bg-[#122354] hover:bg-[#1E3779] border border-[#d4af37]/30 hover:border-[#d4af37]/75 transition-all group"
                >
                  <div className="w-10 h-10 rounded-xl bg-[#d4af37]/15 border border-[#d4af37]/40 flex items-center justify-center text-[#d4af37] group-hover:scale-105 transition-transform">
                    <KeyRound className="w-4 h-4" />
                  </div>
                  <span className="text-xs font-bold text-white whitespace-nowrap">Minhas Chaves</span>
                </button>
                <button
                  type="button"
                  onClick={() => setMinhaContaSub('savings')}
                  className="flex flex-col items-center justify-center gap-2 p-4 rounded-2xl bg-[#122354] hover:bg-[#1E3779] border border-[#d4af37]/30 hover:border-[#d4af37]/75 transition-all group"
                >
                  <div className="w-10 h-10 rounded-xl bg-emerald-500/15 border border-emerald-400/40 flex items-center justify-center text-emerald-300 group-hover:scale-105 transition-transform">
                    <PiggyBank className="w-4 h-4" />
                  </div>
                  <span className="text-xs font-bold text-white whitespace-nowrap">Poupança</span>
                </button>
                <button
                  type="button"
                  onClick={() => setMinhaContaSub('extrato')}
                  className="flex flex-col items-center justify-center gap-2 p-4 rounded-2xl bg-[#122354] hover:bg-[#1E3779] border border-[#d4af37]/30 hover:border-[#d4af37]/75 transition-all group"
                >
                  <div className="w-10 h-10 rounded-xl bg-sky-500/15 border border-sky-400/40 flex items-center justify-center text-sky-300 group-hover:scale-105 transition-transform">
                    <History className="w-4 h-4" />
                  </div>
                  <span className="text-xs font-bold text-white whitespace-nowrap">Extrato</span>
                </button>
              </div>

              {/* Renda Diária (£500) vinculada à Conta Comercial */}
              {(() => {
                const DAILY_COOLDOWN_MS = 86_400_000;
                const lastDailyAt = Number(me.lastDailyIncomeAt || 0);
                const elapsedMs = lastDailyAt > 0 ? nowTickMs - lastDailyAt : DAILY_COOLDOWN_MS;
                const remainingMs = Math.max(0, DAILY_COOLDOWN_MS - elapsedMs);
                const hoursLeft = Math.floor(remainingMs / 3_600_000);
                const minsLeft = Math.ceil((remainingMs % 3_600_000) / 60_000);
                const belowLimit = me.balanceGBP < 10_000;
                const hasCommercial = Boolean(primaryBankAccount);
                const canClaim = hasCommercial && belowLimit && remainingMs <= 0;

                return (
                  <div className="rounded-2xl border border-emerald-500/30 bg-[#122354] p-4 flex flex-wrap items-center justify-between gap-3 text-xs">
                    <div className="flex items-center gap-3 min-w-0">
                      <div className="w-10 h-10 rounded-xl bg-emerald-500/15 border border-emerald-400/35 flex items-center justify-center text-emerald-300 shrink-0">
                        <Banknote className="w-4 h-4" />
                      </div>
                      <div className="min-w-0">
                        <div className="font-display text-sm font-bold text-white">
                          Renda Diária (£500)
                        </div>
                        <div className="text-[11px] text-slate-400 truncate">
                          {hasCommercial && primaryBankAccount
                            ? `Depósito direto em ${primaryBankAccount.bankName} · Cc. ${primaryBankAccount.accountNumber}`
                            : 'Exige Conta Comercial aberta em banco autorizado'}
                        </div>
                      </div>
                    </div>
                    {!hasCommercial ? (
                      <button
                        type="button"
                        onClick={() => setActiveTab('bancos')}
                        className="px-3.5 py-2 rounded-xl bg-[#d4af37] hover:bg-amber-400 text-[#0b1120] font-bold whitespace-nowrap shrink-0"
                      >
                        Abrir Conta Comercial
                      </button>
                    ) : canClaim ? (
                      <button
                        type="button"
                        disabled={busy}
                        onClick={handleClaimDailyIncomeInBank}
                        className="px-3.5 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-500 disabled:opacity-50 text-white font-bold whitespace-nowrap shrink-0"
                      >
                        Coletar £500
                      </button>
                    ) : belowLimit ? (
                      <span className="inline-flex items-center gap-1 px-3 py-1.5 rounded-xl bg-[#182C61]/85 border border-[#D4AF37]/40 text-slate-300 font-mono-num font-bold whitespace-nowrap shrink-0">
                        <Clock className="w-3.5 h-3.5 text-[#d4af37]" />
                        {hoursLeft}h {minsLeft}m
                      </span>
                    ) : (
                      <span className="px-3 py-1.5 rounded-xl bg-amber-500/10 border border-amber-400/30 text-amber-200 font-bold whitespace-nowrap shrink-0">
                        Saldo ≥ £10.000
                      </span>
                    )}
                  </div>
                );
              })()}
            </div>
          )}

          {/* SUB-TELA: CONTA POUPANÇA (NS&I ESTATAL + BANCOS COMERCIAIS) */}
          {minhaContaSub === 'savings' && (() => {
                const sa = me.savingsAccount;
                const linkedIsNsi = Boolean(sa?.bankId && nsiInstitution && sa.bankId === nsiInstitution.id);
                const linkedBank = sa?.bankId
                  ? linkedIsNsi
                    ? nsiInstitution
                    : commercialBanks.find((b) => b.id === sa.bankId) || null
                  : null;
                const effectiveRate =
                  typeof linkedBank?.savingsInterestRatePct === 'number' && linkedBank.savingsInterestRatePct > 0
                    ? linkedBank.savingsInterestRatePct
                    : sa?.interestRatePct || 4.25;
                const nextYieldMs = sa?.opened
                  ? Math.max(0, (sa.lastYieldAt || sa.openedAt) + SAVINGS_YIELD_INTERVAL_MS - nowTickMs)
                  : 0;
                const minsLeft = Math.floor(nextYieldMs / 60000);
                const secsLeft = Math.floor((nextYieldMs % 60000) / 1000);
                const countdownText =
                  sa?.balanceGBP && sa.balanceGBP > 0
                    ? `${String(minsLeft).padStart(2, '0')}:${String(secsLeft).padStart(2, '0')}`
                    : 'Aguardando depósito';
                const nsiRate = nsiInstitution?.savingsInterestRatePct ?? 4.25;

                return (
                  <div className="rounded-2xl border border-[#d4af37]/30 bg-[#122354] p-5 space-y-5 max-w-2xl">
                    <div className="flex flex-wrap items-start justify-between gap-3">
                      <div className="flex items-center gap-3 min-w-0">
                        {linkedIsNsi && (
                          <img
                            src={nsiInstitution?.logoUrl || NSI_OFFICIAL_LOGO_URL}
                            alt={NSI_OFFICIAL_NAME}
                            className="w-11 h-11 rounded-xl object-cover border border-[#d4af37]/50 shrink-0"
                          />
                        )}
                        <div className="min-w-0">
                          <div className="flex items-center gap-1.5 text-sm font-bold text-[#d4af37]">
                            <PiggyBank className="w-4 h-4" />
                            <span>Conta Poupança</span>
                          </div>
                          <p className="text-[11px] text-slate-400 mt-0.5">
                            {sa?.opened
                              ? `${sa.bankName} · Conta ${sa.accountNumber}${linkedIsNsi ? ' · Garantia 100% do Tesouro Nacional' : ' · Saldo separado da conta corrente'}`
                              : 'Escolha entre a Poupança Estatal (NS&I) com garantia 100% do Tesouro Nacional ou um Banco Comercial privado.'}
                          </p>
                        </div>
                      </div>
                      {sa?.opened && (
                        <div className="text-right font-mono-num">
                          <div className="text-[10px] text-slate-400">Taxa Anual</div>
                          <div className="text-sm font-bold text-emerald-300">
                            {effectiveRate.toFixed(2)}% a.a.
                          </div>
                        </div>
                      )}
                    </div>

                    {!sa?.opened ? (
                      <div className="space-y-4">
                        {nsiInstitution && (
                          <div className="p-4 rounded-2xl bg-gradient-to-br from-[#182C61] to-[#182C61] border border-[#d4af37]/45 space-y-3">
                            <div className="flex items-start gap-3">
                              <img
                                src={nsiInstitution.logoUrl || NSI_OFFICIAL_LOGO_URL}
                                alt={NSI_OFFICIAL_NAME}
                                className="w-14 h-14 rounded-xl object-cover border border-[#d4af37]/60 shrink-0"
                              />
                              <div className="min-w-0 flex-1">
                                <div className="text-[10px] font-bold uppercase tracking-wider text-[#d4af37]">
                                  Instituição Estatal · Garantia 100% do Tesouro
                                </div>
                                <div className="font-display text-base font-bold text-white leading-tight mt-0.5">
                                  {NSI_OFFICIAL_NAME}
                                </div>
                                <div className="text-[11px] text-slate-300 mt-1">
                                  Rendimento: <strong className="font-mono-num text-emerald-300">{nsiRate.toFixed(2)}% a.a.</strong> · Abertura gratuita · {formatClientCountLabel(getInstitutionClientCount(nsiInstitution))}
                                </div>
                              </div>
                            </div>
                            <button
                              type="button"
                              disabled={busy}
                              onClick={() => handleOpenSavingsAccount(nsiInstitution.id)}
                              className="w-full py-2.5 rounded-xl bg-[#d4af37] hover:bg-amber-400 disabled:opacity-45 text-[#0b1120] text-xs font-bold flex items-center justify-center gap-1.5"
                            >
                              <PiggyBank className="w-4 h-4" />
                              <span>Abrir Poupança Estatal no NS&amp;I</span>
                            </button>
                          </div>
                        )}

                        {commercialBanks.length > 0 && (
                          <div className="space-y-2.5 pt-2 border-t border-white/10">
                            <label className="block text-[11px] font-semibold text-slate-300">
                              Ou escolha um Banco Comercial privado:
                            </label>
                            <select
                              value={savingsBankId}
                              onChange={(e) => setSavingsBankId(e.target.value)}
                              className="w-full px-3 py-2.5 rounded-xl border border-white/15 bg-[#182C61]/85 text-xs text-white"
                            >
                              {nsiInstitution && (
                                <option value={nsiInstitution.id}>
                                  {NSI_OFFICIAL_NAME} — {nsiRate.toFixed(2)}% a.a. (Estatal · Garantia do Tesouro)
                                </option>
                              )}
                              {commercialBanks.map((bk) => (
                                <option key={bk.id} value={bk.id}>
                                  {bk.name} — Rendimento {(bk.savingsInterestRatePct ?? 4.0).toFixed(2)}% a.a. (Banco Comercial)
                                </option>
                              ))}
                            </select>
                            <button
                              type="button"
                              disabled={busy || !savingsBankId}
                              onClick={() => handleOpenSavingsAccount(savingsBankId)}
                              className="w-full py-2.5 rounded-xl bg-[#182C61]/85 hover:bg-[#102657] border border-[#d4af37]/40 disabled:opacity-45 text-white text-xs font-bold flex items-center justify-center gap-1.5"
                            >
                              <PiggyBank className="w-4 h-4 text-[#d4af37]" />
                              <span>Abrir Conta Poupança na Instituição Selecionada</span>
                            </button>
                          </div>
                        )}

                        {!nsiInstitution && commercialBanks.length === 0 && (
                          <div className="p-3.5 rounded-xl bg-[#182C61]/85/60 border border-[#D4AF37]/40 text-xs text-slate-300">
                            Nenhuma instituição disponível no momento para abertura de Conta Poupança.
                          </div>
                        )}
                      </div>
                    ) : (
                      <div className="space-y-3.5">
                        <div className="grid grid-cols-2 gap-3">
                          <div className="p-3.5 rounded-xl bg-[#182C61]/85 border border-emerald-400/25">
                            <div className="text-[10px] text-slate-400">Saldo na Poupança</div>
                            <div className="font-mono-num text-xl font-bold text-emerald-300 mt-0.5">
                              {formatGBPExact(sa.balanceGBP || 0)}
                            </div>
                          </div>
                          <div className="p-3.5 rounded-xl bg-[#182C61]/85 border border-[#D4AF37]/40">
                            <div className="text-[10px] text-slate-400">Saldo em Conta Corrente</div>
                            <div className="font-mono-num text-xl font-bold text-white mt-0.5">
                              {formatGBPExact(me.balanceGBP || 0)}
                            </div>
                          </div>
                        </div>

                        <div className="flex flex-wrap items-center justify-between gap-2 px-3 py-2.5 rounded-xl bg-[#182C61]/85/70 border border-[#D4AF37]/40 text-[11px]">
                          <div className="flex items-center gap-1.5 text-slate-300">
                            <Clock className="w-3.5 h-3.5 text-[#d4af37]" />
                            <span>
                              Próximo rendimento automático:{' '}
                              <strong className="font-mono-num text-white">{countdownText}</strong>
                            </span>
                          </div>
                          <div className="font-mono-num text-emerald-300 font-bold">
                            Rendimentos ganhos: +{formatGBPExact(sa.totalYieldGBP || 0)}
                          </div>
                        </div>

                        <div className="space-y-2">
                          <div className="flex flex-wrap items-center gap-2">
                            <input
                              type="number"
                              min={1}
                              step="1"
                              value={savingsAmount}
                              onChange={(e) => setSavingsAmount(e.target.value)}
                              className="w-32 px-3 py-2 rounded-xl border border-white/15 bg-[#182C61]/85 text-xs font-mono-num text-white"
                              placeholder="Valor (£)"
                            />
                            <div className="flex flex-wrap gap-1">
                              {[50, 100, 500].map((val) => (
                                <button
                                  key={val}
                                  type="button"
                                  onClick={() => setSavingsAmount(String(val))}
                                  className="px-2.5 py-2 rounded-lg bg-[#182C61]/85 hover:bg-[#102657] border border-[#D4AF37]/40 font-mono-num text-[11px] font-bold text-[#d4af37]"
                                >
                                  {formatGBP(val)}
                                </button>
                              ))}
                            </div>
                          </div>

                          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                            <button
                              type="button"
                              disabled={busy || Number(savingsAmount) <= 0 || me.balanceGBP < Number(savingsAmount)}
                              onClick={() => handleMoveSavings('deposit')}
                              className="py-2.5 px-3 rounded-xl bg-emerald-600 hover:bg-emerald-500 disabled:opacity-45 text-white text-xs font-bold whitespace-nowrap"
                            >
                              Depositar na Poupança
                            </button>
                            <button
                              type="button"
                              disabled={busy || Number(savingsAmount) <= 0 || (sa.balanceGBP || 0) < Number(savingsAmount)}
                              onClick={() => handleMoveSavings('withdraw')}
                              className="py-2.5 px-3 rounded-xl bg-[#182C61]/85 hover:bg-[#102657] border border-[#d4af37]/35 disabled:opacity-45 text-white text-xs font-bold whitespace-nowrap"
                            >
                              Resgatar para Conta Corrente
                            </button>
                          </div>
                        </div>

                        <div className="pt-3 border-t border-white/10 flex flex-wrap items-center justify-between gap-2 text-[11px]">
                          {!confirmCloseSavings ? (
                            <button
                              type="button"
                              disabled={busy}
                              onClick={() => setConfirmCloseSavings(true)}
                              className="text-rose-300 hover:text-rose-200 font-semibold"
                            >
                              Encerrar Conta Poupança (resgata todo o saldo)
                            </button>
                          ) : (
                            <div className="flex flex-wrap items-center gap-2">
                              <span className="text-rose-200">Confirmar encerramento e resgate integral?</span>
                              <button
                                type="button"
                                disabled={busy}
                                onClick={handleCloseSavingsAccount}
                                className="px-3 py-1 rounded-lg bg-rose-600 hover:bg-rose-500 text-white font-bold"
                              >
                                Sim, encerrar
                              </button>
                              <button
                                type="button"
                                onClick={() => setConfirmCloseSavings(false)}
                                className="px-3 py-1 rounded-lg bg-white/10 text-slate-200 font-bold"
                              >
                                Cancelar
                              </button>
                            </div>
                          )}
                        </div>
                      </div>
                    )}
                  </div>
                );
              })()}

          {/* SUB-TELA: CHAVES INSTANTÂNEAS (£) */}
          {minhaContaSub === 'keys' && (
              <div className="rounded-2xl border border-[#d4af37]/25 bg-[#122354] p-5 space-y-4 max-w-2xl">
                <div className="flex items-start justify-between gap-3">
                  <div>
                    <div className="flex items-center gap-1.5 text-xs font-bold text-[#d4af37]">
                      <KeyRound className="w-4 h-4" />
                      <span>Chave Instantânea (£)</span>
                    </div>
                    <p className="text-[11px] text-slate-400 mt-0.5">
                      Cadastre até 3 chaves para receber transferências em Libras (£) na hora.
                    </p>
                  </div>
                  <span
                    className={`font-mono-num text-[11px] font-bold shrink-0 ${
                      myInstantKeys.length >= 3 ? 'text-amber-300' : 'text-slate-300'
                    }`}
                  >
                    {myInstantKeys.length}/3 chaves cadastradas
                  </span>
                </div>

                {/* Botões de criação (APENAS @Usuário, Identidade Cidadã, Chave Aleatória · Máximo 3) */}
                <div className="flex flex-wrap gap-2">
                  <button
                    type="button"
                    disabled={busy || hasHandleKey || myInstantKeys.length >= 3}
                    onClick={() => handleCreateKey('handle')}
                    className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-[#182C61]/85 hover:bg-[#102657] border border-[#d4af37]/35 text-xs font-bold text-white disabled:opacity-45"
                  >
                    <Plus className="w-3.5 h-3.5 text-[#d4af37]" />
                    <span>@Usuário</span>
                  </button>
                  <button
                    type="button"
                    disabled={busy || hasCitizenIdKey || myInstantKeys.length >= 3}
                    onClick={() => handleCreateKey('citizen_id')}
                    className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-[#182C61]/85 hover:bg-[#102657] border border-[#d4af37]/35 text-xs font-bold text-white disabled:opacity-45"
                  >
                    <Plus className="w-3.5 h-3.5 text-[#d4af37]" />
                    <span>Identidade Cidadã</span>
                  </button>
                  <button
                    type="button"
                    disabled={busy || myInstantKeys.length >= 3}
                    onClick={() => handleCreateKey('random')}
                    className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-[#d4af37] hover:bg-amber-400 text-xs font-bold text-[#0b1120] disabled:opacity-45"
                  >
                    <Plus className="w-3.5 h-3.5" />
                    <span>Chave Aleatória</span>
                  </button>
                </div>

                {myInstantKeys.length >= 3 && (
                  <div className="p-2.5 rounded-xl bg-amber-500/10 border border-[#d4af37]/35 text-[11px] text-amber-200">
                    Limite máximo de 3 chaves atingido. Exclua uma chave existente abaixo para liberar espaço.
                  </div>
                )}

                {myInstantKeys.length === 0 ? (
                  <div className="p-3.5 rounded-xl bg-[#182C61]/85/60 border border-[#D4AF37]/40 text-xs text-slate-400">
                    Você ainda não cadastrou nenhuma Chave Instantânea (£). Escolha uma das opções acima para gerar a sua.
                  </div>
                ) : (
                  <div className="space-y-2">
                    {myInstantKeys.map((k) => (
                      <div
                        key={k.id}
                        className="p-3 rounded-xl bg-[#182C61]/85/80 border border-[#D4AF37]/40 flex items-center justify-between gap-2 text-xs"
                      >
                        <div className="min-w-0">
                          <div className="text-[10px] font-bold uppercase tracking-wider text-[#d4af37]">
                            {getInstantKeyTypeLabel(k.type)}
                          </div>
                          <div className="font-mono-num font-bold text-white truncate mt-0.5">
                            {k.value}
                          </div>
                        </div>
                        <div className="flex items-center gap-1.5 shrink-0">
                          <button
                            type="button"
                            onClick={() => copyText(k.value, getInstantKeyTypeLabel(k.type))}
                            className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-white/10 hover:bg-white/15 text-slate-200 font-bold text-[11px]"
                          >
                            {copiedValue === k.value ? (
                              <Check className="w-3.5 h-3.5 text-emerald-400" />
                            ) : (
                              <Copy className="w-3.5 h-3.5" />
                            )}
                            <span>Copiar</span>
                          </button>
                          <button
                            type="button"
                            disabled={busy}
                            onClick={() => handleDeleteKey(k.id)}
                            className="p-1.5 rounded-lg bg-rose-500/15 hover:bg-rose-500/30 text-rose-300"
                            title="Excluir chave"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>
          )}

          {/* SUB-TELA: TRANSFERÊNCIA INSTANTÂNEA */}
          {minhaContaSub === 'transfer' && (
              <form
                onSubmit={handleTransferSubmit}
                className="rounded-2xl border border-[#d4af37]/25 bg-[#122354] p-5 space-y-3.5 max-w-2xl"
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <Send className="w-4 h-4 text-[#d4af37]" />
                    <h3 className="font-display text-base font-bold text-white">
                      Transferência Instantânea
                    </h3>
                  </div>
                  <span className="text-[11px] font-semibold text-[#d4af37]">
                    Envio exclusivo por Chave Instantânea (£)
                  </span>
                </div>

                <div className="space-y-1.5">
                  <label className="block text-[11px] text-slate-400">
                    Chave Instantânea (£) do Destinatário
                  </label>
                  <input
                    type="text"
                    required
                    value={transferTargetInput}
                    onChange={(e) => setTransferTargetInput(e.target.value)}
                    placeholder="Cole ou digite a Chave Instantânea: @usuario, ID-... ou UK-XXXX-XXXX-XXXX"
                    className="w-full px-3 py-2.5 rounded-xl border border-white/15 bg-[#182C61]/85 text-xs text-white placeholder:text-slate-500"
                  />
                </div>

                {transferTargetInput.trim() && (
                  <div
                    className={`p-3 rounded-xl text-[11px] border ${
                      resolvedTransferPreview.citizen
                        ? 'bg-emerald-500/10 border-emerald-400/35 text-emerald-200'
                        : 'bg-rose-500/10 border-rose-400/35 text-rose-200'
                    }`}
                  >
                    {resolvedTransferPreview.citizen ? (
                      <div className="space-y-0.5">
                        <div>
                          Titular: <strong>{resolvedTransferPreview.citizen.politicalName}</strong>
                        </div>
                        <div className="text-emerald-300/90">
                          Banco: <strong>{resolvedTransferPreview.bankName}</strong>
                        </div>
                      </div>
                    ) : resolvedTransferPreview.isSelf ? (
                      <span>Você não pode transferir para a sua própria Chave Instantânea (£).</span>
                    ) : (
                      <span>Nenhum titular encontrado para esta Chave Instantânea (£).</span>
                    )}
                  </div>
                )}

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label className="block text-[11px] text-slate-400 mb-1">Valor em Libras (£)</label>
                    <input
                      type="number"
                      min={1}
                      required
                      value={transferAmount}
                      onChange={(e) => setTransferAmount(e.target.value)}
                      className="w-full px-3 py-2.5 rounded-xl border border-white/15 bg-[#182C61]/85 text-xs font-mono-num text-white"
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] text-slate-400 mb-1">Descrição (opcional)</label>
                    <input
                      type="text"
                      value={transferDesc}
                      onChange={(e) => setTransferDesc(e.target.value)}
                      placeholder="Ex: Pagamento de honorários"
                      className="w-full px-3 py-2.5 rounded-xl border border-white/15 bg-[#182C61]/85 text-xs text-white placeholder:text-slate-500"
                    />
                  </div>
                </div>

                <div className="flex flex-wrap gap-1.5">
                  {[50, 100, 250, 500].map((preset) => (
                    <button
                      key={preset}
                      type="button"
                      onClick={() => setTransferAmount(String(preset))}
                      className="px-2.5 py-1 rounded-lg bg-[#182C61]/85 hover:bg-[#102657] border border-[#D4AF37]/40 font-mono-num text-[11px] font-bold text-[#d4af37]"
                    >
                      +{formatGBP(preset)}
                    </button>
                  ))}
                </div>

                <button
                  type="submit"
                  disabled={busy || !resolvedTransferPreview.citizen || Number(transferAmount) <= 0}
                  className="w-full py-2.5 rounded-xl bg-[#d4af37] hover:bg-amber-400 disabled:opacity-45 text-[#0b1120] text-xs font-bold transition-colors"
                >
                  Enviar Transferência Instantânea
                </button>
              </form>
          )}

          {/* SUB-TELA: EXTRATO BANCÁRIO COMPLETO */}
          {minhaContaSub === 'extrato' && (
            <div className="rounded-2xl border border-[#d4af37]/25 bg-[#122354] p-5 space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div>
                  <h3 className="font-display text-lg font-bold text-white">
                    Extrato Bancário Completo
                  </h3>
                  <p className="text-xs text-slate-400 mt-0.5">
                    Lançamentos atualizados em tempo real · Horário oficial de Londres
                  </p>
                </div>

                <div className="flex items-center gap-1.5 p-1 rounded-xl bg-[#182C61]/85 border border-[#D4AF37]/40 text-xs">
                  {[
                    { id: 'todos', label: `Todos (${myTransactions.length})` },
                    { id: 'entradas', label: `Entradas (${incomingTransactions.length})` },
                    { id: 'saidas', label: `Saídas (${outgoingTransactions.length})` },
                  ].map((f) => (
                    <button
                      key={f.id}
                      type="button"
                      onClick={() => setExtratoFilter(f.id as 'todos' | 'entradas' | 'saidas')}
                      className={`px-3 py-1.5 rounded-lg font-bold transition-colors ${
                        extratoFilter === f.id
                          ? 'bg-[#d4af37] text-[#0b1120]'
                          : 'text-slate-300 hover:text-white'
                      }`}
                    >
                      {f.label}
                    </button>
                  ))}
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
                <div className="p-3.5 rounded-xl bg-[#182C61]/85 border border-emerald-400/25 flex items-center justify-between">
                  <span className="text-slate-300">Total de Entradas</span>
                  <span className="font-mono-num text-base font-bold text-emerald-300">
                    +{formatGBP(totalEntradas)}
                  </span>
                </div>
                <div className="p-3.5 rounded-xl bg-[#182C61]/85 border border-rose-400/25 flex items-center justify-between">
                  <span className="text-slate-300">Total de Saídas</span>
                  <span className="font-mono-num text-base font-bold text-rose-300">
                    -{formatGBP(totalSaidas)}
                  </span>
                </div>
              </div>

              {filteredExtrato.length === 0 ? (
                <div className="p-8 rounded-xl bg-[#182C61]/85/60 border border-[#D4AF37]/40 text-center text-xs text-slate-400">
                  Nenhum lançamento encontrado para este filtro.
                </div>
              ) : (
                <div className="space-y-2 max-h-[540px] overflow-y-auto pr-1">
                  {filteredExtrato.map((tx) => {
                    const isIn = tx.toId === me.userId && tx.fromId !== me.userId;
                    return (
                      <div
                        key={tx.id}
                        className="p-3.5 rounded-xl bg-[#182C61]/85/80 border border-[#D4AF37]/40 flex flex-wrap items-center justify-between gap-3 text-xs"
                      >
                        <div className="flex items-center gap-3 min-w-0 flex-1">
                          <div
                            className={`w-9 h-9 rounded-xl flex items-center justify-center shrink-0 ${
                              isIn
                                ? 'bg-emerald-500/15 border border-emerald-400/30 text-emerald-300'
                                : 'bg-rose-500/15 border border-rose-400/30 text-rose-300'
                            }`}
                          >
                            {isIn ? (
                              <ArrowDownLeft className="w-4 h-4" />
                            ) : (
                              <ArrowUpRight className="w-4 h-4" />
                            )}
                          </div>
                          <div className="min-w-0">
                            <div className="font-bold text-white truncate">{tx.description}</div>
                            <div className="text-[11px] text-slate-400 mt-0.5 truncate">
                              {isIn ? `Origem: ${tx.fromName}` : `Destino: ${tx.toName}`} ·{' '}
                              <span className="font-mono-num">
                                {formatLondonDateTime(tx.createdAt)} (Londres)
                              </span>
                            </div>
                          </div>
                        </div>

                        <div
                          className={`font-mono-num text-sm font-bold shrink-0 ${
                            isIn ? 'text-emerald-300' : 'text-rose-300'
                          }`}
                        >
                          {isIn ? `+${formatGBP(tx.amountGBP)}` : `-${formatGBP(tx.amountGBP)}`}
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

      {/* 2. ABA BANCOS (BANCOS COMERCIAIS + INSTITUIÇÃO PÚBLICA DE POUPANÇA NS&I) */}
      {activeTab === 'bancos' && (
        <div className="space-y-5">
          {myBankAccounts.length > 0 && (
            <div className="rounded-2xl border border-[#d4af37]/25 bg-[#122354] p-5 space-y-3">
              <div className="flex items-center gap-2">
                <Wallet className="w-4 h-4 text-[#d4af37]" />
                <h3 className="font-display text-base font-bold text-white">
                  Minhas Contas Correntes ({myBankAccounts.length})
                </h3>
              </div>
              <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3">
                {myBankAccounts.map((acc) => {
                  const isConfirming = confirmCloseAccId === acc.id;
                  return (
                    <div
                      key={acc.id}
                      className={`p-4 rounded-xl border flex flex-col justify-between gap-3 text-xs ${
                        acc.isPrimary
                          ? 'bg-[#182C61]/85 border-[#d4af37]/60'
                          : 'bg-[#182C61]/85/60 border-white/10'
                      }`}
                    >
                      <div className="space-y-1.5">
                        <div className="flex items-center justify-between gap-2">
                          <span className="font-bold text-sm text-white truncate">{acc.bankName}</span>
                          {acc.isPrimary && (
                            <span className="px-2 py-0.5 rounded-md bg-[#d4af37] text-[#0b1120] text-[10px] font-bold shrink-0">
                              ★ Conta Principal
                            </span>
                          )}
                        </div>
                        <div className="font-mono-num text-[11px] text-slate-300">
                          Agência: <strong className="text-white">{acc.branchCode}</strong>
                        </div>
                        <div className="font-mono-num text-[11px] text-slate-300">
                          Conta: <strong className="text-white">{acc.accountNumber}</strong>
                        </div>
                      </div>
                      <div className="space-y-2">
                        {!acc.isPrimary && (
                          <button
                            type="button"
                            disabled={busy}
                            onClick={() => handleSetPrimaryAccount(acc.id)}
                            className="w-full py-2 rounded-xl bg-[#d4af37] hover:bg-amber-400 text-[#0b1120] font-bold text-xs"
                          >
                            Definir como Principal
                          </button>
                        )}
                        {!isConfirming ? (
                          <button
                            type="button"
                            disabled={busy}
                            onClick={() => setConfirmCloseAccId(acc.id)}
                            className="w-full py-1.5 rounded-lg bg-rose-500/10 hover:bg-rose-500/20 text-rose-300 font-semibold text-[11px]"
                          >
                            Encerrar Conta
                          </button>
                        ) : (
                          <div className="flex items-center gap-1.5">
                            <button
                              type="button"
                              disabled={busy}
                              onClick={() => handleCloseCommercialBank(acc.id)}
                              className="flex-1 py-1.5 rounded-lg bg-rose-600 hover:bg-rose-500 text-white font-bold text-[11px]"
                            >
                              Confirmar
                            </button>
                            <button
                              type="button"
                              onClick={() => setConfirmCloseAccId(null)}
                              className="flex-1 py-1.5 rounded-lg bg-white/10 text-slate-200 font-bold text-[11px]"
                            >
                              Cancelar
                            </button>
                          </div>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          )}

          {/* Seção Separada: Instituição Pública de Poupança (NS&I) */}
          {nsiInstitution && (
            <div className="rounded-2xl border border-[#d4af37]/45 bg-gradient-to-br from-[#122354] via-[#182C61] to-[#122354] p-5 space-y-4">
              <div className="flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-[#d4af37]">
                <ShieldCheck className="w-4 h-4" />
                <span>Instituição Pública de Poupança</span>
              </div>
              <div className="flex flex-col sm:flex-row sm:items-center gap-4">
                <img
                  src={nsiInstitution.logoUrl || NSI_OFFICIAL_LOGO_URL}
                  alt={NSI_OFFICIAL_NAME}
                  className="w-20 h-20 rounded-2xl object-cover border-2 border-[#d4af37]/60 shrink-0 shadow-md"
                />
                <div className="min-w-0 flex-1 space-y-1.5">
                  <h3 className="font-display text-lg sm:text-xl font-bold text-white leading-tight">
                    {NSI_OFFICIAL_NAME}
                  </h3>
                  <p className="text-xs text-slate-300">
                    Instituição estatal vinculada ao <strong>Tesouro Nacional</strong> com garantia integral de 100% dos depósitos em Poupança.
                    {' '}Diretor(a)-Executivo(a): <strong className="text-white">{nsiInstitution.presidentName || 'Cargo Vago'}</strong>.
                  </p>
                  <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-[11px] text-slate-300 font-mono-num">
                    <span>
                      Rendimento anual: <strong className="text-emerald-300">{(nsiInstitution.savingsInterestRatePct ?? 4.25).toFixed(2)}% a.a.</strong>
                    </span>
                    <span>
                      {formatClientCountLabel(getInstitutionClientCount(nsiInstitution))}
                    </span>
                  </div>
                  <p className="text-[11px] text-amber-200/90">
                    Observação: o NS&amp;I não oferece Conta Corrente nem Cartão de Débito — atua exclusivamente com Poupança Estatal.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => {
                    setSavingsBankId(nsiInstitution.id);
                    setActiveTab('minha_conta');
                    setMinhaContaSub('savings');
                  }}
                  className="px-4 py-2.5 rounded-xl bg-[#d4af37] hover:bg-amber-400 text-[#0b1120] text-xs font-bold whitespace-nowrap shrink-0 flex items-center justify-center gap-1.5"
                >
                  <PiggyBank className="w-4 h-4" />
                  <span>
                    {me.savingsAccount?.opened && me.savingsAccount.bankId === nsiInstitution.id
                      ? 'Gerenciar Poupança NS&I'
                      : 'Abrir Poupança NS&I'}
                  </span>
                </button>
              </div>
            </div>
          )}

          <div className="rounded-2xl border border-[#d4af37]/25 bg-[#122354] p-5 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <h3 className="font-display text-lg font-bold text-white">
                  Bancos Comerciais Autorizados ({commercialBanks.length})
                </h3>
                <p className="text-xs text-slate-400 mt-0.5">
                  Apenas Bancos Comerciais emitem conta corrente, Código da Agência e Número da Conta. Você também pode escolher entre a poupança de um Banco Comercial privado ou a Poupança Estatal (NS&amp;I).
                </p>
              </div>
            </div>

            {commercialBanks.length === 0 ? (
              <div className="p-6 rounded-xl bg-[#182C61]/85/60 border border-[#D4AF37]/40 text-center text-xs text-slate-300">
                Nenhum Banco Comercial autorizado no momento. Você pode fundar um na seção <strong>Empresas</strong> escolhendo o setor <strong>Banco Comercial</strong>.
              </div>
            ) : (
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                {commercialBanks.map((bk) => {
                  const openAcc = myBankAccounts.find((a) => a.bankId === bk.id) || null;
                  const alreadyOpened = Boolean(openAcc);
                  const isPrimaryHere = Boolean(openAcc?.isPrimary);
                  const hasSavingsHere = Boolean(me.savingsAccount?.opened && me.savingsAccount.bankId === bk.id);
                  const isSuspended = bk.bankLicenseStatus === 'suspended';
                  const clientCount = getInstitutionClientCount(bk);
                  const isConfirming = openAcc ? confirmCloseAccId === openAcc.id : false;
                  return (
                    <div
                      key={bk.id}
                      className={`rounded-2xl border p-5 space-y-4 text-xs ${
                        isPrimaryHere
                          ? 'border-[#d4af37]/60 bg-[#182C61]/85'
                          : 'border-white/12 bg-[#182C61]/85/80'
                      }`}
                    >
                      <div className="flex items-start justify-between gap-3">
                        <div className="flex items-start gap-3 min-w-0">
                          <InstitutionLogo
                            company={bk}
                            sizeClass="w-12 h-12"
                            roundedClass="rounded-xl"
                            borderClass="border border-[#d4af37]/45"
                            textClass="text-base"
                          />
                          <div className="min-w-0">
                            <div className="flex flex-wrap items-center gap-2">
                              <span className="text-[10px] font-bold uppercase tracking-wider text-[#d4af37]">
                                {bk.isStateOwned ? 'Banco Comercial Estatal' : 'Banco Comercial Autorizado'}
                              </span>
                              {isPrimaryHere && (
                                <span className="px-2 py-0.5 rounded-md bg-[#d4af37] text-[#0b1120] text-[10px] font-bold">
                                  ★ Conta Principal
                                </span>
                              )}
                            </div>
                            <h4 className="font-display text-lg font-bold text-white mt-0.5 truncate">
                              {bk.name}
                            </h4>
                            <div className="text-[11px] text-slate-400 mt-0.5">
                              Gestor: {bk.ownerName} · {formatClientCountLabel(clientCount)}
                            </div>
                          </div>
                        </div>
                        {isSuspended && (
                          <span className="text-[10px] font-bold uppercase text-rose-300 shrink-0">
                            Licença Suspensa
                          </span>
                        )}
                      </div>

                      <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 font-mono-num">
                        <div className="p-2.5 rounded-xl bg-[#122354] border border-white/10">
                          <div className="text-[10px] text-slate-400">Juros Crédito</div>
                          <div className="font-bold text-[#d4af37] mt-0.5">
                            {(bk.loanInterestRatePct ?? 8.5).toFixed(1)}%
                          </div>
                        </div>
                        <div className="p-2.5 rounded-xl bg-[#122354] border border-white/10">
                          <div className="text-[10px] text-slate-400">Poupança</div>
                          <div className="font-bold text-emerald-300 mt-0.5">
                            {(bk.savingsInterestRatePct ?? 4.0).toFixed(2)}%
                          </div>
                        </div>
                        <div className="p-2.5 rounded-xl bg-[#122354] border border-white/10">
                          <div className="text-[10px] text-slate-400">Manut. / Transf.</div>
                          <div className="font-bold text-sky-300 mt-0.5">
                            {formatGBPExact(bk.transferFeeGBP ?? 5)}
                          </div>
                        </div>
                        <div className="p-2.5 rounded-xl bg-[#122354] border border-white/10">
                          <div className="text-[10px] text-slate-400">Abertura</div>
                          <div className="font-bold text-white mt-0.5">
                            {formatGBP(bk.openingFeeGBP ?? 0)}
                          </div>
                        </div>
                      </div>

                      <div className="space-y-2">
                        {!alreadyOpened ? (
                          <button
                            type="button"
                            disabled={busy}
                            onClick={() => handleOpenCommercialBank(bk.id)}
                            className="w-full py-2.5 px-3 rounded-xl bg-[#d4af37] hover:bg-amber-400 text-[#0b1120] text-xs font-bold flex items-center justify-center gap-1.5"
                          >
                            <Banknote className="w-4 h-4 shrink-0" />
                            <span>
                              {!me.commercialBonusClaimed && myBankAccounts.length === 0
                                ? 'Abrir 1ª Conta Comercial (+£2.500 Bônus)'
                                : `Abrir Conta Corrente (${formatGBP(bk.openingFeeGBP ?? 0)})`}
                            </span>
                          </button>
                        ) : isPrimaryHere ? (
                          <div className="w-full py-2 rounded-xl bg-[#d4af37]/15 border border-[#d4af37]/50 text-[#f5d77a] text-xs font-bold flex items-center justify-center gap-1.5">
                            <CheckCircle2 className="w-4 h-4" />
                            <span>★ Conta Principal</span>
                          </div>
                        ) : (
                          <button
                            type="button"
                            disabled={busy}
                            onClick={() => openAcc && handleSetPrimaryAccount(openAcc.id)}
                            className="w-full py-2.5 rounded-xl bg-[#d4af37] hover:bg-amber-400 text-[#0b1120] text-xs font-bold"
                          >
                            Definir como Principal
                          </button>
                        )}

                        <button
                          type="button"
                          disabled={busy}
                          onClick={() => {
                            setSavingsBankId(bk.id);
                            setActiveTab('minha_conta');
                            setMinhaContaSub('savings');
                          }}
                          className="w-full py-2 rounded-xl bg-[#122354] hover:bg-[#102657] border border-emerald-400/35 text-emerald-300 text-xs font-bold flex items-center justify-center gap-1.5"
                        >
                          <PiggyBank className="w-4 h-4" />
                          <span>
                            {hasSavingsHere
                              ? 'Gerenciar Poupança neste Banco'
                              : `Abrir Poupança (${(bk.savingsInterestRatePct ?? 4.0).toFixed(2)}% a.a.)`}
                          </span>
                        </button>

                        {openAcc && (!isConfirming ? (
                          <button
                            type="button"
                            disabled={busy}
                            onClick={() => setConfirmCloseAccId(openAcc.id)}
                            className="w-full py-1.5 rounded-lg bg-rose-500/10 hover:bg-rose-500/20 text-rose-300 font-semibold text-[11px]"
                          >
                            Encerrar Conta Corrente
                          </button>
                        ) : (
                          <div className="flex items-center gap-1.5">
                            <button
                              type="button"
                              disabled={busy}
                              onClick={() => handleCloseCommercialBank(openAcc.id)}
                              className="flex-1 py-1.5 rounded-lg bg-rose-600 hover:bg-rose-500 text-white font-bold text-[11px]"
                            >
                              Confirmar
                            </button>
                            <button
                              type="button"
                              onClick={() => setConfirmCloseAccId(null)}
                              className="flex-1 py-1.5 rounded-lg bg-white/10 text-slate-200 font-bold text-[11px]"
                            >
                              Cancelar
                            </button>
                          </div>
                        ))}
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </div>
      )}

      {/* 3. ABA EXTRATO */}
      {activeTab === 'extrato' && (
        <div className="rounded-2xl border border-[#d4af37]/25 bg-[#122354] p-5 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h3 className="font-display text-lg font-bold text-white">
                Extrato Bancário Completo
              </h3>
              <p className="text-xs text-slate-400 mt-0.5">
                Lançamentos atualizados em tempo real · Horário oficial de Londres
              </p>
            </div>

            <div className="flex items-center gap-1.5 p-1 rounded-xl bg-[#182C61]/85 border border-[#D4AF37]/40 text-xs">
              {[
                { id: 'todos', label: `Todos (${myTransactions.length})` },
                { id: 'entradas', label: `Entradas (${incomingTransactions.length})` },
                { id: 'saidas', label: `Saídas (${outgoingTransactions.length})` },
              ].map((f) => (
                <button
                  key={f.id}
                  type="button"
                  onClick={() => setExtratoFilter(f.id as 'todos' | 'entradas' | 'saidas')}
                  className={`px-3 py-1.5 rounded-lg font-bold transition-colors ${
                    extratoFilter === f.id
                      ? 'bg-[#d4af37] text-[#0b1120]'
                      : 'text-slate-300 hover:text-white'
                  }`}
                >
                  {f.label}
                </button>
              ))}
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
            <div className="p-3.5 rounded-xl bg-[#182C61]/85 border border-emerald-400/25 flex items-center justify-between">
              <span className="text-slate-300">Total de Entradas</span>
              <span className="font-mono-num text-base font-bold text-emerald-300">
                +{formatGBP(totalEntradas)}
              </span>
            </div>
            <div className="p-3.5 rounded-xl bg-[#182C61]/85 border border-rose-400/25 flex items-center justify-between">
              <span className="text-slate-300">Total de Saídas</span>
              <span className="font-mono-num text-base font-bold text-rose-300">
                -{formatGBP(totalSaidas)}
              </span>
            </div>
          </div>

          {filteredExtrato.length === 0 ? (
            <div className="p-8 rounded-xl bg-[#182C61]/85/60 border border-[#D4AF37]/40 text-center text-xs text-slate-400">
              Nenhum lançamento encontrado para este filtro.
            </div>
          ) : (
            <div className="space-y-2 max-h-[540px] overflow-y-auto pr-1">
              {filteredExtrato.map((tx) => {
                const isIn = tx.toId === me.userId && tx.fromId !== me.userId;
                return (
                  <div
                    key={tx.id}
                    className="p-3.5 rounded-xl bg-[#182C61]/85/80 border border-[#D4AF37]/40 flex flex-wrap items-center justify-between gap-3 text-xs"
                  >
                    <div className="flex items-center gap-3 min-w-0 flex-1">
                      <div
                        className={`w-9 h-9 rounded-xl flex items-center justify-center shrink-0 ${
                          isIn
                            ? 'bg-emerald-500/15 border border-emerald-400/30 text-emerald-300'
                            : 'bg-rose-500/15 border border-rose-400/30 text-rose-300'
                        }`}
                      >
                        {isIn ? (
                          <ArrowDownLeft className="w-4 h-4" />
                        ) : (
                          <ArrowUpRight className="w-4 h-4" />
                        )}
                      </div>
                      <div className="min-w-0">
                        <div className="font-bold text-white truncate">{tx.description}</div>
                        <div className="text-[11px] text-slate-400 mt-0.5 truncate">
                          {isIn ? `Origem: ${tx.fromName}` : `Destino: ${tx.toName}`} ·{' '}
                          <span className="font-mono-num">
                            {formatLondonDateTime(tx.createdAt)} (Londres)
                          </span>
                        </div>
                      </div>
                    </div>

                    <div
                      className={`font-mono-num text-sm font-bold shrink-0 ${
                        isIn ? 'text-emerald-300' : 'text-rose-300'
                      }`}
                    >
                      {isIn ? `+${formatGBP(tx.amountGBP)}` : `-${formatGBP(tx.amountGBP)}`}
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}

      {/* 4. ABA INVESTIR (TÍTULOS PÚBLICOS + BOLSA DE LONDRES + CORRETORAS EXCLUSIVAMENTE) */}
      {activeTab === 'investir' && (
        <div className="space-y-5">
          {/* Títulos Públicos do Tesouro */}
          <div className="rounded-2xl border border-[#d4af37]/25 bg-[#122354] p-5 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <div className="text-[10px] font-bold uppercase tracking-wider text-[#d4af37]">
                  Renda Fixa Soberana
                </div>
                <h3 className="font-display text-lg font-bold text-white">
                  Poupança em Títulos Públicos do Tesouro
                </h3>
                <p className="text-xs text-slate-400 mt-0.5">
                  Rendimento atrelado à Taxa Básica de Juros do Banco da Inglaterra ({world.bankRate.toFixed(2)}% a.a.).
                </p>
              </div>
              <div className="text-right">
                <div className="text-[10px] text-slate-400">Saldo Aplicado</div>
                <div className="font-mono-num text-xl font-bold text-emerald-300">
                  {formatGBP(me.savingsGBP || 0)}
                </div>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <input
                type="number"
                min={1}
                value={giltsAmount}
                onChange={(e) => setGiltsAmount(e.target.value)}
                className="w-40 px-3 py-2.5 rounded-xl border border-white/15 bg-[#182C61]/85 text-xs font-mono-num text-white"
                placeholder="Valor (£)"
              />
              <button
                type="button"
                disabled={busy || Number(giltsAmount) <= 0}
                onClick={() => handleGilts(Number(giltsAmount))}
                className="px-4 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-500 disabled:opacity-45 text-white text-xs font-bold"
              >
                Aplicar em Títulos
              </button>
              <button
                type="button"
                disabled={busy || Number(giltsAmount) <= 0 || (me.savingsGBP || 0) <= 0}
                onClick={() => handleGilts(-Number(giltsAmount))}
                className="px-4 py-2.5 rounded-xl bg-[#182C61]/85 hover:bg-[#102657] border border-[#D4AF37]/40 disabled:opacity-45 text-white text-xs font-bold"
              >
                Resgatar para Conta
              </button>
            </div>
          </div>

          {/* Bolsa de Valores de Londres + Desempenho */}
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
            <div className="lg:col-span-7 rounded-2xl border border-[#d4af37]/25 bg-[#122354] p-5 space-y-3">
              <div className="flex items-center justify-between">
                <div>
                  <h3 className="font-display text-lg font-bold text-white">
                    Bolsa de Valores de Londres
                  </h3>
                  <div className="text-xs text-slate-400">
                    Índice Geral: <strong className="font-mono-num text-[#d4af37]">{lseIndexNow} pts</strong>
                  </div>
                </div>
                <TrendingUp className="w-5 h-5 text-emerald-400" />
              </div>

              <div className="p-4 rounded-2xl bg-[#182C61]/85 border border-[#D4AF37]/40">
                <StockLineChart points={lseIndexHistory} height={110} />
              </div>

              <div className="grid grid-cols-3 gap-2 text-xs">
                <div className="p-3 rounded-xl bg-[#182C61]/85 border border-[#D4AF37]/40">
                  <div className="text-[10px] text-slate-400">Empresas Listadas</div>
                  <div className="font-mono-num font-bold text-base text-white">{listedCompanies.length}</div>
                </div>
                <div className="p-3 rounded-xl bg-[#182C61]/85 border border-[#D4AF37]/40">
                  <div className="text-[10px] text-slate-400">Minha Carteira</div>
                  <div className="font-mono-num font-bold text-base text-[#d4af37]">
                    {formatGBP(myPortfolio.reduce((s, p) => s + p.marketVal, 0))}
                  </div>
                </div>
                <div className="p-3 rounded-xl bg-[#182C61]/85 border border-[#D4AF37]/40">
                  <div className="text-[10px] text-slate-400">Corretora Ativa</div>
                  <div className="font-bold text-xs text-emerald-300 truncate mt-0.5">
                    {myBrokerage ? myBrokerage.name : 'Nenhuma'}
                  </div>
                </div>
              </div>
            </div>

            <div className="lg:col-span-5 rounded-2xl border border-[#d4af37]/25 bg-[#122354] p-5 space-y-3">
              <h3 className="font-display text-lg font-bold text-white">Fatos Relevantes &amp; Pregão</h3>
              {marketFacts.length === 0 ? (
                <p className="text-xs text-slate-400">
                  Nenhum fato relevante registrado ainda no pregão.
                </p>
              ) : (
                <div className="space-y-2 max-h-64 overflow-y-auto">
                  {marketFacts.slice(0, 10).map((f) => (
                    <div
                      key={f.id}
                      className="p-3 rounded-xl bg-[#182C61]/85 border border-[#D4AF37]/40 text-xs space-y-1"
                    >
                      <div className="flex items-center justify-between">
                        <span className="font-mono-num font-bold text-[#d4af37]">{f.ticker}</span>
                        <span
                          className={`font-mono-num font-bold ${
                            f.changePct >= 0 ? 'text-emerald-300' : 'text-rose-300'
                          }`}
                        >
                          {f.changePct >= 0 ? `+${f.changePct}%` : `${f.changePct}%`}
                        </span>
                      </div>
                      <div className="text-slate-200">{f.text}</div>
                      <div className="text-[10px] text-slate-400">{formatRelativeTime(f.createdAt)}</div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>

          {/* Corretoras de Valores (Exclusivo desta aba) */}
          <div className="rounded-2xl border border-[#d4af37]/25 bg-[#122354] p-5 space-y-4">
            <div>
              <h3 className="font-display text-lg font-bold text-white">
                Corretoras de Valores Autorizadas ({brokerages.length})
              </h3>
              <p className="text-xs text-slate-400 mt-0.5">
                Corretoras operam exclusivamente investimentos e compra/venda de ações na Bolsa de Valores de Londres.
              </p>
            </div>

            {brokerages.length === 0 ? (
              <div className="p-5 rounded-xl bg-[#182C61]/85/60 border border-[#D4AF37]/40 text-xs text-slate-300">
                Nenhuma Corretora de Valores autorizada no momento. Funde uma na seção <strong>Empresas</strong> escolhendo o setor <strong>Corretora de Valores &amp; Investimentos</strong>.
              </div>
            ) : (
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                {brokerages.map((b) => {
                  const isActive = myBrokerage?.id === b.id;
                  return (
                    <div
                      key={b.id}
                      className={`p-4 rounded-xl border space-y-3 text-xs ${
                        isActive
                          ? 'bg-[#182C61]/85 border-emerald-400/45'
                          : 'bg-[#182C61]/85/75 border-white/10'
                      }`}
                    >
                      <div className="flex items-start justify-between gap-2">
                        <div className="flex items-start gap-3 min-w-0">
                          <InstitutionLogo
                            company={b}
                            sizeClass="w-11 h-11"
                            roundedClass="rounded-xl"
                            borderClass="border border-[#d4af37]/40"
                            textClass="text-base"
                          />
                          <div className="min-w-0">
                            <div className="text-[10px] font-bold uppercase tracking-wider text-[#d4af37]">
                              Corretora de Valores
                            </div>
                            <h4 className="font-display text-base font-bold text-white truncate">{b.name}</h4>
                            <div className="text-[11px] text-slate-400">
                              Gestão: {b.ownerName} · {(b.clients || []).length} investidor(es)
                            </div>
                          </div>
                        </div>
                        {isActive && (
                          <span className="text-[10px] font-bold uppercase text-emerald-300">
                            Corretora Ativa
                          </span>
                        )}
                      </div>

                      <div className="grid grid-cols-2 gap-2 font-mono-num">
                        <div className="p-2.5 rounded-xl bg-[#122354] border border-white/10">
                          <div className="text-[10px] text-slate-400">Taxa de Corretagem</div>
                          <div className="font-bold text-[#d4af37]">
                            {(b.commissionPct ?? 1.5).toFixed(1)}%
                          </div>
                        </div>
                        <div className="p-2.5 rounded-xl bg-[#122354] border border-white/10">
                          <div className="text-[10px] text-slate-400">Taxa de Adesão</div>
                          <div className="font-bold text-white">
                            {formatGBP(b.openingFeeGBP ?? 0)}
                          </div>
                        </div>
                      </div>

                      {!isActive && (
                        <button
                          type="button"
                          disabled={busy}
                          onClick={() => handleOpenBrokerage(b.id)}
                          className="w-full py-2 rounded-xl bg-[#d4af37] hover:bg-amber-400 text-[#0b1120] font-bold"
                        >
                          Ativar Conta na Corretora ({formatGBP(b.openingFeeGBP ?? 0)})
                        </button>
                      )}
                    </div>
                  );
                })}
              </div>
            )}
          </div>

          {/* Mercado de Ações + Minha Carteira */}
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
            <div className="lg:col-span-7 rounded-2xl border border-[#d4af37]/25 bg-[#122354] p-5 space-y-3">
              <div className="flex items-center justify-between gap-2">
                <h3 className="font-display text-lg font-bold text-white">
                  Ações Negociadas ({listedCompanies.length})
                </h3>
                {brokerages.length > 0 && !myBrokerage && (
                  <span className="text-[11px] text-amber-300 font-semibold">
                    Ative uma Corretora acima para enviar ordens
                  </span>
                )}
              </div>

              {listedCompanies.length === 0 ? (
                <p className="text-xs text-slate-400 py-4">
                  Nenhuma companhia abriu capital na Bolsa ainda.
                </p>
              ) : (
                <div className="space-y-2.5">
                  {listedCompanies.map((c) => {
                    const expanded = expandedTickerId === c.id;
                    const prices = (c.priceHistory || []).map((p) => p.price);
                    const safePrices = prices.length ? prices : [c.sharePriceGBP];
                    const myShares = c.shareholders?.[me.userId] || 0;
                    const qtyNum = Math.max(1, Math.floor(Number(tradeQty) || 1));
                    const gross = qtyNum * c.sharePriceGBP;
                    const canTrade = brokerages.length === 0 || Boolean(myBrokerage);

                    return (
                      <div
                        key={c.id}
                        className="rounded-xl bg-[#182C61]/85/80 border border-[#D4AF37]/40 overflow-hidden"
                      >
                        <button
                          type="button"
                          onClick={() => setExpandedTickerId(expanded ? null : c.id)}
                          className="w-full p-3.5 flex flex-wrap items-center justify-between gap-3 text-left hover:bg-white/5"
                        >
                          <div className="flex items-center gap-3 min-w-0">
                            <div className="px-2.5 py-1 rounded-lg bg-[#122354] border border-[#d4af37]/35 font-mono-num text-xs font-bold text-[#d4af37]">
                              {c.ticker || c.companyNumber}
                            </div>
                            <div className="min-w-0">
                              <div className="font-bold text-sm text-white truncate">{c.name}</div>
                              <div className="text-[11px] text-slate-400">
                                {getSectorLabel(c.sector)} · Disponíveis: {c.availableShares} ações
                              </div>
                            </div>
                          </div>
                          <div className="text-right font-mono-num">
                            <div className="text-sm font-bold text-emerald-300">
                              {formatGBP(c.sharePriceGBP)}
                            </div>
                            <div className="text-[11px] text-slate-400">Suas: {myShares}</div>
                          </div>
                        </button>

                        {expanded && (
                          <div className="p-3.5 pt-0 border-t border-white/10 space-y-3">
                            <div className="pt-3 p-3 rounded-xl bg-[#122354] border border-white/10">
                              <StockLineChart points={safePrices} height={76} />
                            </div>
                            <div className="flex flex-wrap items-center gap-2">
                              <input
                                type="number"
                                min={1}
                                value={tradeQty}
                                onChange={(e) => setTradeQty(e.target.value)}
                                className="w-24 px-3 py-2 rounded-xl border border-white/15 bg-[#122354] text-xs font-mono-num text-white"
                              />
                              <button
                                type="button"
                                disabled={busy || !canTrade}
                                onClick={() => handleStockTrade(c.id, 'buy')}
                                className="flex-1 py-2 px-3 rounded-xl bg-emerald-600 hover:bg-emerald-500 disabled:opacity-45 text-white text-xs font-bold"
                              >
                                Comprar ({formatGBP(gross)})
                              </button>
                              <button
                                type="button"
                                disabled={busy || !canTrade || myShares < qtyNum}
                                onClick={() => handleStockTrade(c.id, 'sell')}
                                className="flex-1 py-2 px-3 rounded-xl bg-rose-600 hover:bg-rose-500 disabled:opacity-45 text-white text-xs font-bold"
                              >
                                Vender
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

            <div className="lg:col-span-5 rounded-2xl border border-[#d4af37]/25 bg-[#122354] p-5 space-y-3">
              <div className="flex items-center justify-between">
                <h3 className="font-display text-lg font-bold text-white">Minha Carteira</h3>
                <LineChart className="w-4 h-4 text-[#d4af37]" />
              </div>

              {myPortfolio.length === 0 ? (
                <p className="text-xs text-slate-400 py-4">
                  Você ainda não possui ações em carteira.
                </p>
              ) : (
                <div className="space-y-2.5">
                  {myPortfolio.map(({ company, shares, avgCost, marketVal, pnl }) => (
                    <div
                      key={company.id}
                      className="p-3 rounded-xl bg-[#182C61]/85 border border-[#D4AF37]/40 flex items-center justify-between gap-2 text-xs"
                    >
                      <div className="min-w-0">
                        <div className="font-bold text-white truncate">
                          <span className="font-mono-num text-[#d4af37] mr-1.5">
                            {company.ticker || company.companyNumber}
                          </span>
                          {company.name}
                        </div>
                        <div className="text-[11px] text-slate-400 font-mono-num mt-0.5">
                          {shares} ações · Médio {formatGBP(avgCost)}
                        </div>
                      </div>
                      <div className="text-right font-mono-num shrink-0">
                        <div className="font-bold text-white">{formatGBP(marketVal)}</div>
                        <div className={pnl >= 0 ? 'text-emerald-300' : 'text-rose-300'}>
                          {pnl >= 0 ? `+${formatGBP(pnl)}` : formatGBP(pnl)}
                        </div>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        </div>
      )}

      {/* 5. ABA EMPRÉSTIMOS (SOMENTE BANCOS COMERCIAIS) */}
      {activeTab === 'emprestimos' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
          <form
            onSubmit={handleRequestBankLoan}
            className="lg:col-span-6 rounded-2xl border border-[#d4af37]/25 bg-[#122354] p-5 space-y-3.5 text-xs"
          >
            <div className="flex items-center gap-2">
              <Landmark className="w-4 h-4 text-[#d4af37]" />
              <h3 className="font-display text-lg font-bold text-white">
                Solicitar Empréstimo em Banco Comercial
              </h3>
            </div>
            <p className="text-[11px] text-slate-400">
              Apenas Bancos Comerciais autorizados concedem crédito pessoal. Vincule um imóvel próprio como garantia (hipoteca) para desbloquear limites maiores e juros reduzidos em 25%. Score atual: <strong className="text-[#d4af37]">{me.creditScore} pts</strong>.
            </p>

            <div>
              <label className="block text-[11px] text-slate-400 mb-1">Banco Comercial</label>
              <select
                required
                value={loanBankId}
                onChange={(e) => setLoanBankId(e.target.value)}
                className="w-full px-3 py-2.5 rounded-xl border border-white/15 bg-[#182C61]/85 text-xs text-white"
              >
                <option value="">Selecione o banco comercial...</option>
                {commercialBanks.map((b) => (
                  <option key={b.id} value={b.id}>
                    {b.name} (Juros: {(b.loanInterestRatePct ?? 8.5).toFixed(1)}% · Caixa: {formatGBP(b.cashGBP || 0)})
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="block text-[11px] text-slate-400 mb-1">
                Imóvel em Garantia (Hipoteca — Opcional)
              </label>
              <select
                value={loanCollateralPropertyId}
                onChange={(e) => setLoanCollateralPropertyId(e.target.value)}
                className="w-full px-3 py-2.5 rounded-xl border border-white/15 bg-[#182C61]/85 text-xs text-white"
              >
                <option value="">Sem garantia real (limite padrão £100.000)</option>
                {ownedCollateralOptions.map((opt) => {
                  const lockedReason = opt.mortgagedLoan
                    ? `Já hipotecada (${opt.mortgagedLoan.bankName})`
                    : opt.isForSale
                    ? 'À venda — retire da venda antes'
                    : null;
                  return (
                    <option
                      key={opt.propertyId}
                      value={opt.propertyId}
                      disabled={Boolean(lockedReason)}
                    >
                      {opt.name} · Avaliação {formatGBP(opt.commercialValueGBP)}
                      {lockedReason ? ` (${lockedReason})` : ''}
                    </option>
                  );
                })}
              </select>
              {ownedCollateralOptions.length === 0 && (
                <div className="text-[10px] text-slate-400 mt-1">
                  Você ainda não possui casas próprias registradas para oferecer como garantia.
                </div>
              )}
            </div>

            {selectedCollateralOption && (
              <div className="p-3 rounded-xl bg-[#182C61]/85 border border-[#d4af37]/40 space-y-1.5 text-[11px]">
                <div className="flex items-center justify-between gap-2">
                  <span className="font-bold text-[#d4af37] inline-flex items-center gap-1">
                    <Home className="w-3.5 h-3.5" />
                    Condições Especiais com Garantia Real
                  </span>
                  <span className="font-mono-num font-bold text-emerald-300">
                    -{creditTerms.discountPct}% nos juros
                  </span>
                </div>
                <div className="flex flex-wrap justify-between gap-2 text-slate-300">
                  <span>
                    Limite liberado: <strong className="font-mono-num text-white">{formatGBP(creditTerms.maxAmountGBP)}</strong>
                  </span>
                  <span>
                    Juros efetivos: <strong className="font-mono-num text-[#d4af37]">{creditTerms.effectiveRatePct.toFixed(2)}%</strong>
                  </span>
                </div>
                <p className="text-[10px] text-amber-200/90 leading-relaxed">
                  Enquanto o imóvel estiver em garantia, venda e transferência ficam bloqueadas. Em caso de inadimplência após o vencimento, o banco pode executar a hipoteca e tomar a posse.
                </p>
              </div>
            )}

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block text-[11px] text-slate-400 mb-1">
                  Valor Desejado (£ · máx {formatGBP(creditTerms.maxAmountGBP)})
                </label>
                <input
                  type="number"
                  min={100}
                  max={creditTerms.maxAmountGBP}
                  step={50}
                  required
                  value={loanReqAmount}
                  onChange={(e) => setLoanReqAmount(e.target.value)}
                  className="w-full px-3 py-2.5 rounded-xl border border-white/15 bg-[#182C61]/85 text-xs font-mono-num text-white"
                />
              </div>

              <div>
                <label className="block text-[11px] text-slate-400 mb-1">Prazo do Contrato (dias)</label>
                <select
                  value={loanTermDays}
                  onChange={(e) => setLoanTermDays(e.target.value)}
                  className="w-full px-3 py-2.5 rounded-xl border border-white/15 bg-[#182C61]/85 text-xs text-white"
                >
                  <option value="3">3 dias (curto prazo)</option>
                  <option value="7">7 dias (padrão)</option>
                  <option value="15">15 dias (médio prazo)</option>
                  <option value="30">30 dias (longo prazo)</option>
                </select>
              </div>
            </div>

            <div>
              <label className="block text-[11px] text-slate-400 mb-1">Finalidade da Solicitação</label>
              <input
                type="text"
                required
                value={loanReqReason}
                onChange={(e) => setLoanReqReason(e.target.value)}
                placeholder="Ex: Capital de giro, compra de imóvel..."
                className="w-full px-3 py-2.5 rounded-xl border border-white/15 bg-[#182C61]/85 text-xs text-white placeholder:text-slate-500"
              />
            </div>

            <button
              type="submit"
              disabled={busy || !loanBankId || !loanReqReason.trim()}
              className="w-full py-2.5 rounded-xl bg-[#d4af37] hover:bg-amber-400 disabled:opacity-45 text-[#0b1120] font-bold"
            >
              Enviar Solicitação de Empréstimo
            </button>
          </form>

          <div className="lg:col-span-6 rounded-2xl border border-[#d4af37]/25 bg-[#122354] p-5 space-y-4 text-xs">
            <div className="space-y-2.5">
              <h3 className="font-display text-lg font-bold text-white">
                Minhas Solicitações &amp; Contratos ({myLoanRequests.length})
              </h3>
              {myLoanRequests.length === 0 ? (
                <p className="text-[11px] text-slate-400">
                  Nenhuma solicitação de empréstimo enviada ainda.
                </p>
              ) : (
                <div className="space-y-2.5 max-h-80 overflow-y-auto pr-1">
                  {myLoanRequests.map((req) => {
                    const remDebt =
                      typeof req.remainingDebtGBP === 'number' ? req.remainingDebtGBP : req.amountGBP;
                    const isActiveApproved =
                      req.status === 'approved' &&
                      req.loanLifecycleStatus !== 'paid' &&
                      req.loanLifecycleStatus !== 'seized' &&
                      remDebt > 0;
                    const dueAt =
                      req.dueAt ||
                      (req.respondedAt || req.requestedAt) + (req.termDays || 7) * 86_400_000;
                    const msRemaining = Math.max(0, dueAt - nowTickMs);
                    const daysRemaining = Math.ceil(msRemaining / 86_400_000);
                    const isOverdue = isActiveApproved && nowTickMs >= dueAt;
                    const repayInput = repayDrafts[req.id] ?? String(Math.min(remDebt, 500));

                    const statusLabel =
                      req.loanLifecycleStatus === 'seized'
                        ? 'Garantia Executada'
                        : req.loanLifecycleStatus === 'paid' || (req.status === 'approved' && remDebt <= 0)
                        ? 'Quitado'
                        : req.status === 'approved'
                        ? 'Ativo'
                        : req.status === 'rejected'
                        ? 'Recusado'
                        : 'Em Análise';

                    const statusColor =
                      req.loanLifecycleStatus === 'seized' || req.status === 'rejected'
                        ? 'text-rose-300'
                        : req.loanLifecycleStatus === 'paid' || (req.status === 'approved' && remDebt <= 0)
                        ? 'text-sky-300'
                        : req.status === 'approved'
                        ? 'text-emerald-300'
                        : 'text-[#d4af37]';

                    return (
                      <div
                        key={req.id}
                        className={`p-3 rounded-xl bg-[#182C61]/85 border space-y-2 ${
                          isOverdue ? 'border-rose-500/60' : 'border-white/10'
                        }`}
                      >
                        <div className="flex items-center justify-between gap-2">
                          <span className="font-bold text-white">{req.bankName}</span>
                          <span className={`text-[10px] font-bold uppercase ${statusColor}`}>
                            {statusLabel}
                          </span>
                        </div>
                        <div className="flex justify-between font-mono-num text-slate-300">
                          <span className="truncate pr-2">{req.reason}</span>
                          <span className="font-bold text-white shrink-0">
                            {formatGBP(req.amountGBP)}
                            {typeof req.interestRatePct === 'number' ? ` · ${req.interestRatePct.toFixed(1)}%` : ''}
                          </span>
                        </div>

                        {req.collateralPropertyName && (
                          <div className="px-2.5 py-1.5 rounded-lg bg-[#122354] border border-[#d4af37]/30 flex flex-wrap items-center justify-between gap-2 text-[10px]">
                            <span className="text-[#f5d77a] font-semibold inline-flex items-center gap-1">
                              <Lock className="w-3 h-3" />
                              Garantia: {req.collateralPropertyName}
                            </span>
                            <span className="text-slate-300">
                              {req.collateralStatus === 'seized'
                                ? 'Posse tomada pelo banco'
                                : req.collateralStatus === 'released'
                                ? 'Garantia liberada'
                                : 'Bloqueada até quitação'}
                            </span>
                          </div>
                        )}

                        {isActiveApproved && (
                          <div className="space-y-2 pt-1.5 border-t border-white/10">
                            <div className="flex flex-wrap items-center justify-between gap-2 text-[10px]">
                              <span className="text-slate-300">
                                Saldo devedor:{' '}
                                <strong className="font-mono-num text-rose-300">{formatGBP(remDebt)}</strong>
                              </span>
                              <span className={isOverdue ? 'text-rose-300 font-bold' : 'text-amber-200'}>
                                {isOverdue
                                  ? 'VENCIDO — sujeito à execução da garantia'
                                  : `Vence em ${daysRemaining} dia(s)`}
                              </span>
                            </div>
                            <div className="flex gap-2">
                              <input
                                type="number"
                                min={1}
                                max={remDebt}
                                value={repayInput}
                                onChange={(e) =>
                                  setRepayDrafts((prev) => ({ ...prev, [req.id]: e.target.value }))
                                }
                                className="flex-1 px-2.5 py-1.5 rounded-lg bg-[#122354] border border-white/15 font-mono-num text-white text-[11px]"
                              />
                              <button
                                type="button"
                                disabled={busy || remDebt <= 0}
                                onClick={() =>
                                  handleRepaySpecificLoan(req.bankId, req.id, Number(repayInput))
                                }
                                className="px-3 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-500 disabled:opacity-45 text-white text-[11px] font-bold whitespace-nowrap"
                              >
                                Amortizar neste Banco
                              </button>
                            </div>
                          </div>
                        )}

                        {req.rejectionReason && (
                          <div className="text-[10px] text-rose-300">Motivo: {req.rejectionReason}</div>
                        )}
                      </div>
                    );
                  })}
                </div>
              )}
            </div>

            <div className="pt-4 border-t border-white/10 space-y-2.5">
              <div className="flex items-center justify-between">
                <span className="font-bold text-white">Quitar ou Amortizar Dívida Global</span>
                <span className="font-mono-num font-bold text-rose-300">
                  Dívida Total: {formatGBP(me.loanGBP || 0)}
                </span>
              </div>
              <div className="flex gap-2">
                <input
                  type="number"
                  min={1}
                  value={loanRepayAmount}
                  onChange={(e) => setLoanRepayAmount(e.target.value)}
                  className="flex-1 px-3 py-2 rounded-xl border border-white/15 bg-[#182C61]/85 font-mono-num text-white"
                />
                <button
                  type="button"
                  disabled={busy || (me.loanGBP || 0) <= 0}
                  onClick={handleRepayLoan}
                  className="px-4 py-2 rounded-xl bg-[#d4af37] hover:bg-amber-400 disabled:opacity-45 text-[#0b1120] font-bold whitespace-nowrap"
                >
                  Quitar Parcela
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* 6. ABA GESTÃO (APENAS DONOS/DIRETORES DE BANCOS/CORRETORAS OU DIRETORIA DO BANCO CENTRAL) */}
      {activeTab === 'gestao' && canAccessGestao && (
        <div className="space-y-6">
          {/* Painel dos Bancos Comerciais Gerenciados */}
          {myManagedCommercialBanks.length > 0 && (
            <div className="rounded-2xl border border-[#d4af37]/35 bg-[#122354] p-5 space-y-5 text-xs">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div className="flex items-center gap-2.5">
                  <div className="w-10 h-10 rounded-xl bg-[#d4af37] text-[#0b1120] flex items-center justify-center font-bold">
                    <Building2 className="w-5 h-5" />
                  </div>
                  <div>
                    <div className="text-[10px] font-bold uppercase tracking-wider text-[#d4af37]">
                      Administração Bancária
                    </div>
                    <h3 className="font-display text-lg font-bold text-white">
                      Gestão de Bancos Comerciais &amp; Fila de Crédito
                    </h3>
                  </div>
                </div>
                <span className="text-xs text-slate-400">
                  {myManagedCommercialBanks.length} banco(s) sob sua gestão
                </span>
              </div>

              {myManagedCommercialBanks.map((mb) => {
                const draft = bankParamsDrafts[mb.id] || {
                  loanRate: String(mb.loanInterestRatePct ?? 8.5),
                  savingsRate: String(mb.savingsInterestRatePct ?? 4.0),
                  transferFee: String(mb.transferFeeGBP ?? 5),
                  openFee: String(mb.openingFeeGBP ?? 25),
                };
                const savingsNum = Number(draft.savingsRate);
                const savingsExceedsCeiling =
                  draft.savingsRate !== '' &&
                  Number.isFinite(savingsNum) &&
                  savingsNum > maxSavingsRatePct;

                const allReqs = mb.loanRequests || [];
                const pendingReqs = allReqs.filter((r) => r.status === 'pending');
                const mortgagedActiveReqs = allReqs.filter(
                  (r) =>
                    r.status === 'approved' &&
                    Boolean(r.collateralPropertyId) &&
                    r.collateralStatus !== 'seized' &&
                    r.collateralStatus !== 'released' &&
                    isLoanRequestActiveOrPending(r)
                );
                const bankRepossessedProps = propertyRentals.filter(
                  (r) => r.ownerCompanyId === mb.id
                );

                return (
                  <div
                    key={mb.id}
                    className="p-4 rounded-xl bg-[#182C61]/85 border border-[#D4AF37]/40 space-y-4"
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div>
                        <h4 className="font-display text-base font-bold text-white">{mb.name}</h4>
                        <div className="text-[11px] text-slate-400">
                          Caixa: <strong className="font-mono-num text-emerald-300">{formatGBP(mb.cashGBP || 0)}</strong> · {(mb.clients || []).length} correntista(s)
                        </div>
                      </div>
                      <span className="text-[11px] font-bold text-[#d4af37]">
                        {pendingReqs.length} pedido(s) pendente(s)
                      </span>
                    </div>

                    <div className="p-3.5 rounded-xl bg-[#122354] border border-white/10 space-y-3">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div className="font-bold text-[#d4af37]">Gerenciar Taxas do Banco</div>
                        <span className="text-[10px] text-sky-200">
                          Teto da Poupança (Taxa Básica {baseCentralBankRate.toFixed(2)}% + 2%):{' '}
                          <strong className="font-mono-num text-white">{maxSavingsRatePct.toFixed(2)}%</strong>
                        </span>
                      </div>
                      <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
                        <div>
                          <label className="block text-[10px] text-slate-400 mb-1">
                            Juros Empréstimo (%) — Livre
                          </label>
                          <input
                            type="number"
                            step="0.1"
                            min={0}
                            value={draft.loanRate}
                            onChange={(e) =>
                              setBankParamsDrafts((p) => ({
                                ...p,
                                [mb.id]: { ...draft, loanRate: e.target.value },
                              }))
                            }
                            className="w-full px-2.5 py-1.5 rounded-lg bg-[#182C61]/85 border border-[#D4AF37]/40 font-mono-num text-white"
                          />
                        </div>
                        <div>
                          <label className="block text-[10px] text-slate-400 mb-1">
                            Rendimento Poupança (% · máx {maxSavingsRatePct.toFixed(2)}%)
                          </label>
                          <input
                            type="number"
                            step="0.1"
                            min={0}
                            max={maxSavingsRatePct}
                            value={draft.savingsRate}
                            onChange={(e) =>
                              setBankParamsDrafts((p) => ({
                                ...p,
                                [mb.id]: { ...draft, savingsRate: e.target.value },
                              }))
                            }
                            className={`w-full px-2.5 py-1.5 rounded-lg bg-[#182C61]/85 border font-mono-num text-white ${
                              savingsExceedsCeiling ? 'border-rose-500' : 'border-white/15'
                            }`}
                          />
                        </div>
                        <div>
                          <label className="block text-[10px] text-slate-400 mb-1">
                            Manut. / Transf. (£)
                          </label>
                          <input
                            type="number"
                            step="0.5"
                            min={0}
                            max={500}
                            value={draft.transferFee}
                            onChange={(e) =>
                              setBankParamsDrafts((p) => ({
                                ...p,
                                [mb.id]: { ...draft, transferFee: e.target.value },
                              }))
                            }
                            className="w-full px-2.5 py-1.5 rounded-lg bg-[#182C61]/85 border border-[#D4AF37]/40 font-mono-num text-white"
                          />
                        </div>
                        <div>
                          <label className="block text-[10px] text-slate-400 mb-1">
                            Abertura de Conta (£)
                          </label>
                          <input
                            type="number"
                            min={0}
                            max={1000}
                            value={draft.openFee}
                            onChange={(e) =>
                              setBankParamsDrafts((p) => ({
                                ...p,
                                [mb.id]: { ...draft, openFee: e.target.value },
                              }))
                            }
                            className="w-full px-2.5 py-1.5 rounded-lg bg-[#182C61]/85 border border-[#D4AF37]/40 font-mono-num text-white"
                          />
                        </div>
                      </div>
                      {savingsExceedsCeiling && (
                        <div className="text-[11px] text-rose-300 font-semibold">
                          Rendimento acima do teto automático do Banco Central ({maxSavingsRatePct.toFixed(2)}%). Reduza para salvar.
                        </div>
                      )}
                      <button
                        type="button"
                        disabled={busy || savingsExceedsCeiling}
                        onClick={() => handleConfigureBankParams(mb.id)}
                        className="px-3.5 py-1.5 rounded-lg bg-[#d4af37] hover:bg-amber-400 disabled:opacity-45 text-[#0b1120] font-bold"
                      >
                        Salvar Taxas do Banco
                      </button>
                    </div>

                    <div className="space-y-2.5">
                      <div className="font-bold text-white">
                        Fila de Solicitações de Crédito ({pendingReqs.length})
                      </div>
                      {pendingReqs.length === 0 ? (
                        <div className="p-3 rounded-xl bg-[#122354] border border-white/10 text-slate-400">
                          Nenhuma solicitação pendente neste banco.
                        </div>
                      ) : (
                        pendingReqs.map((req) => (
                          <div
                            key={req.id}
                            className="p-3.5 rounded-xl bg-[#122354] border border-[#d4af37]/35 space-y-2.5"
                          >
                            <div className="flex flex-wrap items-center justify-between gap-2">
                              <div>
                                <div className="font-bold text-white text-sm">{req.borrowerName}</div>
                                <div className="text-[11px] text-slate-400">
                                  Score: <strong className="text-[#d4af37]">{req.borrowerCreditScore} pts</strong> · Prazo:{' '}
                                  <strong className="text-white">{req.termDays || 7} dia(s)</strong> ·{' '}
                                  {formatLondonDateTime(req.requestedAt)}
                                </div>
                              </div>
                              <div className="font-mono-num font-bold text-base text-emerald-300">
                                {formatGBP(req.amountGBP)}
                              </div>
                            </div>
                            <div className="text-[11px] text-slate-300">Finalidade: {req.reason}</div>
                            {req.collateralPropertyName && (
                              <div className="px-2.5 py-1.5 rounded-lg bg-[#182C61]/85 border border-[#d4af37]/35 flex flex-wrap items-center justify-between gap-2 text-[11px]">
                                <span className="font-bold text-[#f5d77a] inline-flex items-center gap-1">
                                  <Home className="w-3.5 h-3.5" />
                                  Garantia Real: {req.collateralPropertyName}
                                </span>
                                <span className="font-mono-num text-emerald-300 font-bold">
                                  Avaliado em {formatGBP(req.collateralValueGBP || 0)}
                                </span>
                              </div>
                            )}
                            <div className="flex flex-wrap items-center gap-2 pt-1">
                              <button
                                type="button"
                                disabled={busy || (mb.cashGBP || 0) < req.amountGBP}
                                onClick={() => handleReviewBankLoan(mb.id, req.id, 'approved')}
                                className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-500 disabled:opacity-45 text-white font-bold"
                              >
                                <CheckCircle2 className="w-3.5 h-3.5" />
                                <span>Aprovar</span>
                              </button>
                              <input
                                type="text"
                                value={loanRejectReasons[req.id] || ''}
                                onChange={(e) =>
                                  setLoanRejectReasons((p) => ({ ...p, [req.id]: e.target.value }))
                                }
                                placeholder="Motivo da recusa (opcional)..."
                                className="flex-1 min-w-[140px] px-2.5 py-1.5 rounded-lg bg-[#182C61]/85 border border-[#D4AF37]/40 text-[11px] text-white"
                              />
                              <button
                                type="button"
                                disabled={busy}
                                onClick={() => handleReviewBankLoan(mb.id, req.id, 'rejected')}
                                className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-rose-600 hover:bg-rose-500 text-white font-bold"
                              >
                                <XCircle className="w-3.5 h-3.5" />
                                <span>Recusar</span>
                              </button>
                            </div>
                          </div>
                        ))
                      )}
                    </div>

                    {/* Contratos Ativos com Garantia (Hipotecas) & Imóveis Retomados */}
                    <div className="pt-3 border-t border-white/10 space-y-3">
                      <div className="font-bold text-[#d4af37]">
                        Contratos Ativos com Garantia (Hipotecas) &amp; Imóveis Retomados
                      </div>

                      {mortgagedActiveReqs.length === 0 ? (
                        <div className="p-3 rounded-xl bg-[#122354] border border-white/10 text-[11px] text-slate-400">
                          Nenhum contrato ativo com garantia imobiliária neste banco.
                        </div>
                      ) : (
                        <div className="space-y-2">
                          {mortgagedActiveReqs.map((req) => {
                            const remDebt =
                              typeof req.remainingDebtGBP === 'number'
                                ? req.remainingDebtGBP
                                : req.amountGBP;
                            const dueAt =
                              req.dueAt ||
                              (req.respondedAt || req.requestedAt) +
                                (req.termDays || 7) * 86_400_000;
                            const isOverdue = nowTickMs >= dueAt;
                            const daysLeft = Math.max(
                              0,
                              Math.ceil((dueAt - nowTickMs) / 86_400_000)
                            );

                            return (
                              <div
                                key={req.id}
                                className={`p-3 rounded-xl bg-[#122354] border space-y-2 ${
                                  isOverdue ? 'border-rose-500/60' : 'border-white/10'
                                }`}
                              >
                                <div className="flex flex-wrap items-center justify-between gap-2">
                                  <div>
                                    <div className="font-bold text-white">
                                      {req.borrowerName} · Garantia: {req.collateralPropertyName}
                                    </div>
                                    <div className="text-[10px] text-slate-400">
                                      Avaliação: {formatGBP(req.collateralValueGBP || 0)} ·{' '}
                                      {isOverdue ? (
                                        <span className="text-rose-300 font-bold">
                                          INADIMPLENTE (Prazo vencido)
                                        </span>
                                      ) : (
                                        <span className="text-amber-200">
                                          Vence em {daysLeft} dia(s)
                                        </span>
                                      )}
                                    </div>
                                  </div>
                                  <div className="font-mono-num font-bold text-rose-300">
                                    Dívida: {formatGBP(remDebt)}
                                  </div>
                                </div>
                                <button
                                  type="button"
                                  disabled={busy || !isOverdue}
                                  onClick={() =>
                                    handleExecuteCollateral(
                                      mb.id,
                                      req.id,
                                      req.collateralPropertyName || undefined
                                    )
                                  }
                                  className="w-full py-1.5 px-3 rounded-lg bg-rose-600 hover:bg-rose-500 disabled:opacity-40 text-white text-[11px] font-bold"
                                >
                                  {isOverdue
                                    ? 'Executar Garantia (Tomar Posse)'
                                    : `Aguardando vencimento (${daysLeft}d restantes)`}
                                </button>
                              </div>
                            );
                          })}
                        </div>
                      )}

                      {bankRepossessedProps.length > 0 && (
                        <div className="space-y-2 pt-2 border-t border-white/10">
                          <div className="text-[11px] font-bold text-white">
                            Imóveis Retomados em Posse de {mb.name} ({bankRepossessedProps.length})
                          </div>
                          {bankRepossessedProps.map((prop) => {
                            const saleDraft =
                              repossessedPriceDrafts[prop.id] ??
                              (prop.salePriceGBP || prop.estimatedValueGBP || 1500);
                            const parsedSale = Number.isFinite(saleDraft) ? Math.round(saleDraft) : 0;

                            const handleBankPropertySale = async (nextForSale: boolean) => {
                              if (busy) return;
                              if (parsedSale < 100 || parsedSale > 50_000_000) {
                                onNotify('Informe um preço válido entre £100 e £50.000.000.');
                                return;
                              }
                              setBusy(true);
                              try {
                                const next = await companyManageProperty(
                                  mb.id,
                                  prop.id,
                                  { mode: 'sale', forSale: nextForSale, salePriceGBP: parsedSale },
                                  sessionToken
                                );
                                onSnapshot(next);
                                onNotify(
                                  nextForSale
                                    ? `Imóvel retomado colocado à venda por ${formatGBP(parsedSale)}!`
                                    : prop.forSale
                                    ? 'Imóvel retirado da venda.'
                                    : `Preço salvo em ${formatGBP(parsedSale)}.`
                                );
                              } catch (err) {
                                onNotify(
                                  err instanceof Error ? err.message : 'Erro ao gerenciar imóvel retomado.'
                                );
                              } finally {
                                setBusy(false);
                              }
                            };

                            return (
                              <div
                                key={prop.id}
                                className="p-3 rounded-xl bg-[#122354] border border-[#d4af37]/30 space-y-2"
                              >
                                <div className="flex flex-wrap items-start justify-between gap-2">
                                  <div>
                                    <div className="text-[10px] font-bold uppercase text-amber-300">
                                      Imóvel Retomado · {getNation(prop.nation).name}
                                    </div>
                                    <div className="font-bold text-white">{prop.propertyName}</div>
                                    <div className="text-[10px] text-slate-400">
                                      {prop.location}
                                      {prop.seizedFromName ? ` · Ex-dono: ${prop.seizedFromName}` : ''}
                                    </div>
                                  </div>
                                  {prop.estimatedValueGBP ? (
                                    <span className="font-mono-num text-[11px] font-bold text-emerald-300">
                                      Avaliação: {formatGBP(prop.estimatedValueGBP)}
                                    </span>
                                  ) : null}
                                </div>
                                <div className="flex flex-wrap items-center gap-2 pt-1.5 border-t border-white/10">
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
                                        setRepossessedPriceDrafts((prev) => ({
                                          ...prev,
                                          [prop.id]: nextNum,
                                        }));
                                      }}
                                      className="w-24 bg-transparent font-mono-num text-white text-xs outline-none"
                                    />
                                  </div>
                                  <button
                                    type="button"
                                    disabled={busy}
                                    onClick={() => handleBankPropertySale(Boolean(prop.forSale))}
                                    className="px-2.5 py-1.5 rounded-lg bg-indigo-600 hover:bg-indigo-500 text-white text-[11px] font-bold disabled:opacity-50"
                                  >
                                    Salvar Preço
                                  </button>
                                  <button
                                    type="button"
                                    disabled={busy}
                                    onClick={() => handleBankPropertySale(!prop.forSale)}
                                    className={`px-3 py-1.5 rounded-lg text-[11px] font-bold disabled:opacity-50 ${
                                      prop.forSale
                                        ? 'bg-rose-600/85 hover:bg-rose-600 text-white'
                                        : 'bg-[#d4af37] hover:bg-amber-400 text-[#0b1120]'
                                    }`}
                                  >
                                    {prop.forSale ? 'Retirar da Venda' : 'Colocar à Venda'}
                                  </button>
                                </div>
                              </div>
                            );
                          })}
                        </div>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          )}

          {/* Painel das Corretoras Gerenciadas */}
          {myManagedBrokerages.length > 0 && (
            <div className="rounded-2xl border border-[#d4af37]/35 bg-[#122354] p-5 space-y-4 text-xs">
              <div className="font-bold text-sm text-[#d4af37]">
                Gestão de Corretoras de Valores ({myManagedBrokerages.length})
              </div>
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                {myManagedBrokerages.map((b) => {
                  const draft = brokerFeeDrafts[b.id] || {
                    comm: String(b.commissionPct ?? 1.5),
                    open: String(b.openingFeeGBP ?? 25),
                  };
                  return (
                    <div
                      key={b.id}
                      className="p-4 rounded-xl bg-[#182C61]/85 border border-[#D4AF37]/40 space-y-3"
                    >
                      <div className="flex items-center justify-between">
                        <div className="font-bold text-white text-sm">{b.name}</div>
                        <div className="font-mono-num text-emerald-300 font-bold">
                          {formatGBP(b.cashGBP || 0)}
                        </div>
                      </div>
                      <div className="grid grid-cols-2 gap-2">
                        <div>
                          <label className="block text-[10px] text-slate-400 mb-1">Corretagem (%)</label>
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
                            className="w-full px-2.5 py-1.5 rounded-lg bg-[#122354] border border-white/15 font-mono-num text-white"
                          />
                        </div>
                        <div>
                          <label className="block text-[10px] text-slate-400 mb-1">Adesão (£)</label>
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
                            className="w-full px-2.5 py-1.5 rounded-lg bg-[#122354] border border-white/15 font-mono-num text-white"
                          />
                        </div>
                      </div>
                      <button
                        type="button"
                        disabled={busy}
                        onClick={() => handleSaveBrokerFees(b.id)}
                        className="w-full py-2 rounded-lg bg-[#d4af37] hover:bg-amber-400 text-[#0b1120] font-bold"
                      >
                        Salvar Taxas da Corretora
                      </button>
                    </div>
                  );
                })}
              </div>
            </div>
          )}

          {/* Supervisão do Banco da Inglaterra */}
          {isCentralBankGov && (
            <div className="rounded-2xl border border-[#d4af37]/35 bg-[#122354] p-5 space-y-4 text-xs">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <ShieldAlert className="w-5 h-5 text-[#d4af37]" />
                  <div>
                    <h4 className="font-display text-base font-bold text-white">
                      Supervisão Prudencial do Banco da Inglaterra
                    </h4>
                    <p className="text-[11px] text-slate-400">
                      Controle de licenças bancárias, liquidez e auditoria das instituições financeiras.
                    </p>
                  </div>
                </div>
                <div className="flex items-center gap-1.5 text-[11px] font-bold text-emerald-300">
                  <ShieldCheck className="w-4 h-4" />
                  <span>Diretoria Autorizada</span>
                </div>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                {allFinancialInstitutions.map((bk) => {
                  const isLicensed = bk.bankLicenseStatus !== 'suspended';
                  const auditNoteDraft = cbAuditNotes[bk.id] || '';
                  const auditVerdictDraft = cbAuditVerdicts[bk.id] || 'regular';
                  return (
                    <div
                      key={bk.id}
                      className={`p-4 rounded-xl border space-y-3 ${
                        isLicensed
                          ? 'bg-[#182C61]/85 border-white/10'
                          : 'bg-rose-950/25 border-rose-500/40'
                      }`}
                    >
                      <div className="flex flex-wrap items-start justify-between gap-2">
                        <div>
                          <div className="font-bold text-white text-sm">{bk.name}</div>
                          <div className="text-[11px] text-slate-400">
                            {isBrokerageCompany(bk) ? 'Corretora' : 'Banco Comercial'} · {bk.ownerName}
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

                      {bk.bankAuditNotes && (
                        <div className="p-2.5 rounded-lg bg-[#122354] border border-white/10 text-[11px] text-amber-200/90">
                          <strong>Parecer:</strong> {bk.bankAuditNotes}
                        </div>
                      )}

                      <div className="flex flex-wrap gap-1.5 pt-1">
                        <select
                          value={auditVerdictDraft}
                          onChange={(e) =>
                            setCbAuditVerdicts((p) => ({
                              ...p,
                              [bk.id]: e.target.value as 'regular' | 'reservations' | 'warning',
                            }))
                          }
                          className="px-2 py-1.5 rounded-lg bg-[#122354] border border-white/15 text-[11px] text-white"
                        >
                          <option value="regular">Regular</option>
                          <option value="reservations">Com Ressalvas</option>
                          <option value="warning">Alerta de Liquidez</option>
                        </select>
                        <input
                          type="text"
                          value={auditNoteDraft}
                          onChange={(e) => setCbAuditNotes((p) => ({ ...p, [bk.id]: e.target.value }))}
                          placeholder="Observações da auditoria..."
                          className="flex-1 min-w-[140px] px-2.5 py-1.5 rounded-lg bg-[#122354] border border-white/15 text-[11px] text-white"
                        />
                        <button
                          type="button"
                          disabled={busy || !auditNoteDraft.trim()}
                          onClick={() => handleAuditCommercialBank(bk.id)}
                          className="px-3 py-1.5 rounded-lg bg-[#d4af37] hover:bg-amber-400 disabled:opacity-45 text-[#0b1120] font-bold text-[11px]"
                        >
                          Publicar
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          )}

          {!isCentralBankGov && (
            <div className="p-4 rounded-xl bg-[#182C61]/85/50 border border-[#D4AF37]/40 flex items-center gap-2 text-xs text-slate-400">
              <Lock className="w-4 h-4 text-[#d4af37]" />
              <span>Controles prudenciais soberanos ficam restritos à diretoria do Banco da Inglaterra.</span>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
