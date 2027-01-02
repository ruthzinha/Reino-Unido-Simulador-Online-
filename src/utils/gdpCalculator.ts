import { UK_NATIONS, type NationId } from '../data/ukData';
import { isCommercialBankCompany, isNsICompany } from './banking';
import type {
  BankTransaction,
  Citizen,
  Company,
  OpenContract,
  PropertyRentalListing,
  WorldState,
} from '../types/game';

/**
 * Default start timestamp for the new Value-Added GDP historical series
 * ("PIB = S + L + B + I + E"). Existing records created before this update
 * remain untouched in Firestore for backwards compatibility.
 */
export const GDP_VALUE_ADDED_SERIES_VERSION = 2;
export const DEFAULT_GDP_SERIES_START_TS = new Date('2027-01-01T22:55:00Z').getTime();

export type GdpComponentKey = 'S' | 'L' | 'B' | 'I' | 'E';

export interface GdpBreakdown {
  S: number; // Salários (públicos e privados)
  L: number; // Lucro das Empresas (receita bruta - compras - salários, min 0 por empresa)
  B: number; // Bancos (juros efetivamente recebidos e taxas bancárias)
  I: number; // Imóveis (aluguéis pagos e imóveis novos/construções)
  E: number; // Ensino / Serviços educacionais (mensalidades, matrículas, cursos)
  total: number;
}

export interface GdpDailyPoint extends GdpBreakdown {
  key: string;
  label: string;
  fullDate: string;
  deltaPct: number;
}

export interface GdpExcludedSummary {
  transfersGBP: number;
  grantsAndAidGBP: number;
  lotteryPrizesGBP: number;
  loanPrincipalsGBP: number;
  otherExcludedGBP: number;
  totalExcludedGBP: number;
  count: number;
}

export interface NationValueAddedGdp {
  id: NationId;
  name: string;
  capital: string;
  rank: number;
  sharePct: number;
  gdpGBP: number;
  breakdown: GdpBreakdown;
  taxesCollectedGBP: number;
  companiesCount: number;
  jobsCount: number;
  propertiesCount: number;
  citizensCount: number;
  perCapitaGBP: number;
  localTaxRate: number;
}

export interface UkValueAddedGdpResult {
  seriesStartedAt: number;
  seriesCycle: number;
  seriesDaysElapsed: number;
  activeCitizensCount: number;
  mandateBreakdown: GdpBreakdown;
  dailyBreakdown: GdpBreakdown;
  mandateGdpGBP: number;
  dailyGdpGBP: number;
  dailyAverageGBP: number;
  perCapitaGBP: number;
  todayDayKey: string;
  dailySeries: GdpDailyPoint[];
  peakDayGBP: number;
  excluded: GdpExcludedSummary;
  nationRanking: NationValueAddedGdp[];
  totalRegionalGdpGBP: number;
  componentsMeta: {
    key: GdpComponentKey;
    shortLabel: string;
    label: string;
    description: string;
    color: string;
    valueGBP: number;
    sharePct: number;
  }[];
  hasNewSeriesActivity: boolean;
  countedRecordsCount: number;
  legacyTransactionsCount: number;
}

export const GDP_COMPONENT_META: Record<
  GdpComponentKey,
  { shortLabel: string; label: string; description: string; color: string }
> = {
  S: {
    shortLabel: 'S',
    label: 'Salários',
    description: 'Salários pagos pelo Governo/Coroa (cargos públicos, Parlamento, Diretor da Loteria) e empresas privadas.',
    color: '#10b981',
  },
  L: {
    shortLabel: 'L',
    label: 'Lucro das Empresas',
    description: 'Receita bruta de vendas e serviços menos compras e salários pagos (mínimo £0 por empresa).',
    color: '#38bdf8',
  },
  B: {
    shortLabel: 'B',
    label: 'Bancos',
    description: 'Juros efetivamente recebidos e taxas bancárias cobradas (ignora principal emprestado ou depositado).',
    color: '#a78bfa',
  },
  I: {
    shortLabel: 'I',
    label: 'Imóveis',
    description: 'Aluguéis pagos e transações de imóveis novos ou construções.',
    color: '#f59e0b',
  },
  E: {
    shortLabel: 'E',
    label: 'Ensino / Serviços',
    description: 'Mensalidades, matrículas e cursos de universidades e instituições de ensino.',
    color: '#f43f5e',
  },
};

export function toGdpDayKey(ts: number): string {
  const d = new Date(ts);
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

export function isActiveCitizen(c: Citizen): boolean {
  if (c.suspended) return false;
  if (c.approvalStatus === 'rejected' || c.approvalStatus === 'pending') return false;
  return true;
}

function emptyBreakdown(): GdpBreakdown {
  return { S: 0, L: 0, B: 0, I: 0, E: 0, total: 0 };
}

function finalizeBreakdown(b: GdpBreakdown): GdpBreakdown {
  const S = Math.max(0, Math.round(b.S * 100) / 100);
  const L = Math.max(0, Math.round(b.L * 100) / 100);
  const B = Math.max(0, Math.round(b.B * 100) / 100);
  const I = Math.max(0, Math.round(b.I * 100) / 100);
  const E = Math.max(0, Math.round(b.E * 100) / 100);
  return {
    S,
    L,
    B,
    I,
    E,
    total: Math.round((S + L + B + I + E) * 100) / 100,
  };
}

function isEducationCompany(comp?: Company | null): boolean {
  if (!comp) return false;
  return Boolean(comp.isPublicUniversity || comp.sector === 'education');
}

function isBankOrFinanceCompany(comp?: Company | null): boolean {
  if (!comp) return false;
  return Boolean(
    isCommercialBankCompany(comp) ||
      isNsICompany(comp) ||
      comp.sector === 'bank' ||
      comp.sector === 'brokerage' ||
      comp.sector === 'finance'
  );
}

interface ClassifiedTx {
  component: GdpComponentKey | 'excluded';
  amountGBP: number;
  exclusionReason?: 'transfer' | 'grant' | 'lottery' | 'loan_principal' | 'other';
  companyRevenueId?: string;
  companyExpenseId?: string;
  companySalaryId?: string;
  nationHint?: NationId;
}

/**
 * Classifies a single BankTransaction strictly according to the Value-Added GDP rules.
 * Handles both newly tagged records (`tx.gdpComponent`) and legacy records safely.
 */
export function classifyTransactionForGdp(
  tx: BankTransaction,
  companyMap: Map<string, Company>,
  citizenNationMap: Map<string, NationId>
): ClassifiedTx {
  const amt = Math.max(0, Number(tx.amountGBP) || 0);
  const desc = (tx.description || '').toLowerCase();
  const fromComp = companyMap.get(tx.fromId);
  const toComp = companyMap.get(tx.toId);
  const nationHint: NationId | undefined =
    tx.nation || toComp?.nation || fromComp?.nation || citizenNationMap.get(tx.toId) || citizenNationMap.get(tx.fromId);

  // 1. Honor explicit tag written at creation time (new series)
  if (tx.gdpComponent) {
    if (tx.gdpComponent === 'excluded') {
      const isLottery = tx.category === 'lottery' || tx.fromId === 'royal_lottery' || desc.includes('loteria');
      const isLoan = tx.category === 'loan' || desc.includes('empréstimo') || desc.includes('emprestimo') || desc.includes('crédito');
      const isGrant =
        tx.category === 'royal_grant' ||
        tx.category === 'christmas_gift' ||
        desc.includes('auxílio') ||
        desc.includes('auxilio') ||
        desc.includes('subsídio') ||
        desc.includes('subsidio') ||
        desc.includes('repasse orçamentário');
      return {
        component: 'excluded',
        amountGBP: amt,
        exclusionReason: isLottery ? 'lottery' : isLoan ? 'loan_principal' : isGrant ? 'grant' : tx.category === 'transfer' ? 'transfer' : 'other',
        nationHint,
      };
    }

    const counted = typeof tx.gdpAmountGBP === 'number' ? Math.max(0, tx.gdpAmountGBP) : amt;
    return {
      component: tx.gdpComponent,
      amountGBP: counted,
      companyRevenueId: tx.gdpComponent === 'L' && toComp && !isEducationCompany(toComp) && !isBankOrFinanceCompany(toComp) ? toComp.id : undefined,
      companySalaryId: tx.gdpComponent === 'S' && fromComp ? fromComp.id : undefined,
      nationHint,
    };
  }

  // 2. Mandatory exclusions (Lottery prizes, transfers, donations, aid, subsidies, loan principals, capital deposits)
  if (
    tx.category === 'lottery' ||
    tx.fromId === 'royal_lottery' ||
    desc.includes('prêmio') && desc.includes('loteria') ||
    desc.includes('premio') && desc.includes('loteria')
  ) {
    return { component: 'excluded', amountGBP: amt, exclusionReason: 'lottery', nationHint };
  }

  if (tx.category === 'transfer') {
    return { component: 'excluded', amountGBP: amt, exclusionReason: 'transfer', nationHint };
  }

  if (
    tx.category === 'royal_grant' ||
    tx.category === 'christmas_gift' ||
    desc.includes('auxílio') ||
    desc.includes('auxilio') ||
    desc.includes('subsídio') ||
    desc.includes('subsidio') ||
    desc.includes('bônus inicial') ||
    desc.includes('bonus inicial') ||
    desc.includes('renda diária') ||
    desc.includes('repasse orçamentário') ||
    desc.includes('doação') ||
    desc.includes('doacao')
  ) {
    return { component: 'excluded', amountGBP: amt, exclusionReason: 'grant', nationHint };
  }

  if (
    tx.category === 'savings' ||
    tx.category === 'gilts' ||
    tx.category === 'stock' ||
    tx.category === 'dividend' ||
    tx.category === 'tax' ||
    desc.includes('aporte de capital') ||
    desc.includes('depósito no caixa') ||
    desc.includes('deposito no caixa') ||
    desc.includes('correção de saldo')
  ) {
    return { component: 'excluded', amountGBP: amt, exclusionReason: 'other', nationHint };
  }

  // 3. S — Salários (públicos e privados)
  if (tx.category === 'salary') {
    return {
      component: 'S',
      amountGBP: amt,
      companySalaryId: fromComp ? fromComp.id : undefined,
      nationHint,
    };
  }

  // 4. E — Ensino / Serviços Educacionais (universidades, matrículas, cursos)
  if (
    tx.isEducationFee ||
    isEducationCompany(toComp) ||
    desc.includes('matrícula') ||
    desc.includes('matricula') ||
    desc.includes('mensalidade') ||
    desc.includes('taxa do curso') ||
    desc.includes('curso (')
  ) {
    return { component: 'E', amountGBP: amt, nationHint };
  }

  // 5. B — Bancos (apenas juros recebidos e taxas bancárias; nunca o principal)
  if (tx.category === 'loan') {
    // Only interest paid enters GDP. Principal disbursed or amortized is strictly excluded.
    if (typeof tx.interestPaidGBP === 'number' && tx.interestPaidGBP > 0) {
      return { component: 'B', amountGBP: tx.interestPaidGBP, nationHint };
    }
    return { component: 'excluded', amountGBP: amt, exclusionReason: 'loan_principal', nationHint };
  }

  if (tx.category === 'savings_yield') {
    return { component: 'B', amountGBP: amt, nationHint };
  }

  if (
    tx.isBankFee ||
    tx.category === 'brokerage' ||
    desc.includes('abertura de conta corrente') ||
    desc.includes('adesão à corretora') ||
    desc.includes('taxa bancária') ||
    desc.includes('taxa bancaria')
  ) {
    return { component: 'B', amountGBP: amt, nationHint };
  }

  // 6. I — Imóveis (aluguéis pagos e imóveis novos / construções)
  if (tx.category === 'property') {
    if (desc.includes('execução automática') || desc.includes('inadimplência')) {
      return { component: 'excluded', amountGBP: amt, exclusionReason: 'loan_principal', nationHint };
    }
    const isRent =
      Boolean(tx.isRentPayment) ||
      desc.includes('aluguel') ||
      desc.includes('locação') ||
      desc.includes('locacao');
    const isNewBuildOrPrimary =
      Boolean(tx.isNewProperty) ||
      desc.includes('construção de imóvel') ||
      desc.includes('construcao de imovel') ||
      desc.includes('aquisição de ');
    if (isRent || isNewBuildOrPrimary) {
      return { component: 'I', amountGBP: amt, nationHint };
    }
    // Secondary used property resales between citizens are not new Value Added production
    return { component: 'excluded', amountGBP: amt, exclusionReason: 'other', nationHint };
  }

  // 7. L — Lucro / Receita de Empresas (excluindo bancos, escolas e repasses)
  if (tx.category === 'company') {
    if (fromComp && toComp && fromComp.id === toComp.id) {
      return { component: 'excluded', amountGBP: amt, exclusionReason: 'other', nationHint };
    }
    if (isBankOrFinanceCompany(toComp) || isEducationCompany(toComp)) {
      return { component: 'excluded', amountGBP: amt, exclusionReason: 'other', nationHint };
    }
    const looksLikeCompanyExpense =
      Boolean(fromComp) &&
      !toComp &&
      (desc.includes('compra') || desc.includes('insumo') || desc.includes('fornecedor') || desc.includes('despesa'));
    if (looksLikeCompanyExpense && fromComp) {
      return {
        component: 'excluded',
        amountGBP: 0,
        companyExpenseId: fromComp.id,
        nationHint,
      };
    }
    return {
      component: 'L',
      amountGBP: amt,
      companyRevenueId: toComp ? toComp.id : undefined,
      nationHint,
    };
  }

  return { component: 'excluded', amountGBP: amt, exclusionReason: 'other', nationHint };
}

/**
 * Computes UK Value-Added GDP strictly via: PIB = S + L + B + I + E
 */
export function computeUkValueAddedGdp(params: {
  world: WorldState;
  citizens: Citizen[];
  companies: Company[];
  propertyRentals?: PropertyRentalListing[];
  transactions?: BankTransaction[];
  openContracts?: OpenContract[];
  includeLegacy?: boolean;
  nowMs?: number;
}): UkValueAddedGdpResult {
  const {
    world,
    citizens,
    companies,
    propertyRentals = [],
    transactions = [],
    openContracts = [],
    includeLegacy = false,
    nowMs = Date.now(),
  } = params;

  const seriesStartedAt =
    typeof world.gdpSeriesStartedAt === 'number' && world.gdpSeriesStartedAt > 0
      ? world.gdpSeriesStartedAt
      : DEFAULT_GDP_SERIES_START_TS;
  const seriesCycle = world.gdpSeriesCycle ?? world.cycle ?? 1;
  const effectiveStartTs = includeLegacy ? 0 : seriesStartedAt;

  const companyMap = new Map<string, Company>();
  for (const c of companies) companyMap.set(c.id, c);

  const citizenNationMap = new Map<string, NationId>();
  const activeCitizens = citizens.filter(isActiveCitizen);
  for (const cit of citizens) {
    citizenNationMap.set(cit.userId, cit.nation || 'england');
  }
  const activeCitizensCount = Math.max(1, activeCitizens.length);

  // Build 30-day timeline buckets ending today
  const todayKey = toGdpDayKey(nowMs);
  const nowDate = new Date(nowMs);
  nowDate.setHours(12, 0, 0, 0);

  const dayBuckets = new Map<string, GdpBreakdown>();
  const dailySeriesMeta: { key: string; label: string; fullDate: string }[] = [];
  for (let i = 29; i >= 0; i -= 1) {
    const d = new Date(nowDate.getTime() - i * 86_400_000);
    const key = toGdpDayKey(d.getTime());
    dayBuckets.set(key, emptyBreakdown());
    dailySeriesMeta.push({
      key,
      label: d.toLocaleDateString('pt-BR', { day: '2-digit', month: '2-digit' }),
      fullDate: d.toLocaleDateString('pt-BR', { day: '2-digit', month: 'short', year: 'numeric' }),
    });
  }

  const addToDay = (ts: number, comp: GdpComponentKey, amount: number) => {
    if (amount <= 0) return;
    const key = toGdpDayKey(ts);
    const b = dayBuckets.get(key);
    if (b) b[comp] += amount;
  };

  // Accumulate mandate-level and nation-level components
  const mandateAcc = emptyBreakdown();
  const excluded: GdpExcludedSummary = {
    transfersGBP: 0,
    grantsAndAidGBP: 0,
    lotteryPrizesGBP: 0,
    loanPrincipalsGBP: 0,
    otherExcludedGBP: 0,
    totalExcludedGBP: 0,
    count: 0,
  };

  const nationAcc = new Map<NationId, GdpBreakdown>();
  for (const n of UK_NATIONS) nationAcc.set(n.id, emptyBreakdown());
  const addToNation = (nation: NationId | undefined, comp: GdpComponentKey, amount: number) => {
    if (amount <= 0) return;
    const target = nation && nationAcc.has(nation) ? nation : 'england';
    const b = nationAcc.get(target)!;
    b[comp] += amount;
  };

  // Track company revenue, expenses, and salaries for exact L = max(0, Revenue - Purchases - Salaries)
  const compLedger = new Map<
    string,
    { revenue: number; expenses: number; salaries: number; nation: NationId; dayRev: Map<string, number> }
  >();
  const ensureCompLedger = (compId: string, fallbackNation: NationId = 'england') => {
    let row = compLedger.get(compId);
    if (!row) {
      row = {
        revenue: 0,
        expenses: 0,
        salaries: 0,
        nation: companyMap.get(compId)?.nation || fallbackNation,
        dayRev: new Map(),
      };
      compLedger.set(compId, row);
    }
    return row;
  };

  const seenInvoiceTxKeys = new Set<string>();
  let countedRecordsCount = 0;
  let legacyTransactionsCount = 0;

  for (const tx of transactions) {
    const ts = Number(tx.createdAt) || 0;
    if (!includeLegacy && ts < seriesStartedAt) {
      legacyTransactionsCount += 1;
      continue;
    }

    const res = classifyTransactionForGdp(tx, companyMap, citizenNationMap);

    if (res.companyExpenseId && res.amountGBP > 0) {
      const ledger = ensureCompLedger(res.companyExpenseId, res.nationHint);
      ledger.expenses += res.amountGBP;
    }

    if (res.component === 'excluded') {
      excluded.count += 1;
      excluded.totalExcludedGBP += res.amountGBP;
      if (res.exclusionReason === 'transfer') excluded.transfersGBP += res.amountGBP;
      else if (res.exclusionReason === 'grant') excluded.grantsAndAidGBP += res.amountGBP;
      else if (res.exclusionReason === 'lottery') excluded.lotteryPrizesGBP += res.amountGBP;
      else if (res.exclusionReason === 'loan_principal') excluded.loanPrincipalsGBP += res.amountGBP;
      else excluded.otherExcludedGBP += res.amountGBP;
      continue;
    }

    if (res.amountGBP <= 0) continue;
    countedRecordsCount += 1;

    if (res.component === 'L') {
      // Avoid double counting invoices that also produced a matching BankTransaction
      if (tx.toId && tx.description) {
        const invMatch = tx.description.match(/(NF-\d{4}-\d+|INV-\d+)/i);
        if (invMatch) seenInvoiceTxKeys.add(`${tx.toId}__${invMatch[1].toUpperCase()}`);
      }
      const compId = res.companyRevenueId || (toCompExists(companyMap, tx.toId) ? tx.toId : `unlinked_${tx.id}`);
      const ledger = ensureCompLedger(compId, res.nationHint);
      ledger.revenue += res.amountGBP;
      const dKey = toGdpDayKey(ts || nowMs);
      ledger.dayRev.set(dKey, (ledger.dayRev.get(dKey) || 0) + res.amountGBP);
    } else if (res.component === 'S') {
      mandateAcc.S += res.amountGBP;
      addToDay(ts || nowMs, 'S', res.amountGBP);
      addToNation(res.nationHint, 'S', res.amountGBP);
      if (res.companySalaryId) {
        ensureCompLedger(res.companySalaryId, res.nationHint).salaries += res.amountGBP;
      }
    } else {
      mandateAcc[res.component] += res.amountGBP;
      addToDay(ts || nowMs, res.component, res.amountGBP);
      addToNation(res.nationHint, res.component, res.amountGBP);
    }
  }

  // Include company invoices & serviceLogs inside the active series window that weren't already matched in transactions
  for (const comp of companies) {
    const isEdu = isEducationCompany(comp);
    const isFin = isBankOrFinanceCompany(comp);

    for (const inv of comp.invoices || []) {
      const ts = Number(inv.createdAt) || 0;
      if (ts < effectiveStartTs) continue;
      const dedupeKey = `${comp.id}__${(inv.number || '').toUpperCase()}`;
      if (seenInvoiceTxKeys.has(dedupeKey)) continue;
      const grossAmt = Math.max(0, Number(inv.amountGBP) || 0);
      if (grossAmt <= 0) continue;

      countedRecordsCount += 1;
      if (isEdu) {
        mandateAcc.E += grossAmt;
        addToDay(ts || nowMs, 'E', grossAmt);
        addToNation(comp.nation, 'E', grossAmt);
      } else if (isFin) {
        mandateAcc.B += grossAmt;
        addToDay(ts || nowMs, 'B', grossAmt);
        addToNation(comp.nation, 'B', grossAmt);
      } else {
        const ledger = ensureCompLedger(comp.id, comp.nation);
        ledger.revenue += grossAmt;
        const dKey = toGdpDayKey(ts || nowMs);
        ledger.dayRev.set(dKey, (ledger.dayRev.get(dKey) || 0) + grossAmt);
      }
    }

    for (const log of comp.serviceLogs || []) {
      const ts = Number(log.createdAt) || 0;
      if (ts < effectiveStartTs) continue;
      const amt = Math.max(0, Number(log.amountGBP) || 0);
      if (amt <= 0) continue;

      if (isEdu) {
        // Avoid double counting if transaction already captured the enrollment
        const alreadyInTx = transactions.some(
          (t) =>
            t.toId === comp.id &&
            Math.abs((Number(t.amountGBP) || 0) - amt) < 0.01 &&
            Math.abs((Number(t.createdAt) || 0) - ts) < 60_000
        );
        if (alreadyInTx) continue;
        countedRecordsCount += 1;
        mandateAcc.E += amt;
        addToDay(ts || nowMs, 'E', amt);
        addToNation(comp.nation, 'E', amt);
      } else if (!isFin) {
        const titleLow = (log.title || '').toLowerCase();
        const ledger = ensureCompLedger(comp.id, comp.nation);
        if (
          titleLow.includes('compra') ||
          titleLow.includes('despesa') ||
          titleLow.includes('fornecedor') ||
          titleLow.includes('insumo')
        ) {
          ledger.expenses += amt;
        } else {
          countedRecordsCount += 1;
          ledger.revenue += amt;
          const dKey = toGdpDayKey(ts || nowMs);
          ledger.dayRev.set(dKey, (ledger.dayRev.get(dKey) || 0) + amt);
        }
      }
    }
  }

  // Open public contracts signed inside the series window (if not already recorded in transactions)
  for (const contract of openContracts) {
    const ts = Number(contract.createdAt) || 0;
    if (ts < effectiveStartTs) continue;
    const amt = Math.max(0, Number(contract.amountGBP) || 0);
    if (amt <= 0) continue;
    const alreadyInTx = transactions.some(
      (t) =>
        t.category === 'company' &&
        (t.description || '').includes(contract.title) &&
        Math.abs((Number(t.amountGBP) || 0) - amt) < 0.01
    );
    if (alreadyInTx) continue;
    countedRecordsCount += 1;
    const compId = contract.companyId || `contract_${contract.id}`;
    const compNation = companyMap.get(compId)?.nation || 'england';
    const ledger = ensureCompLedger(compId, compNation);
    ledger.revenue += amt;
    const dKey = toGdpDayKey(ts || nowMs);
    ledger.dayRev.set(dKey, (ledger.dayRev.get(dKey) || 0) + amt);
  }

  // Finalize L = max(0, Revenue - Purchases - Salaries) per company
  for (const [, ledger] of compLedger.entries()) {
    const netProfit = Math.max(0, ledger.revenue - ledger.expenses - ledger.salaries);
    if (netProfit <= 0) continue;
    mandateAcc.L += netProfit;
    addToNation(ledger.nation, 'L', netProfit);

    // Distribute company net profit across the days it generated revenue
    if (ledger.revenue > 0) {
      const ratio = netProfit / ledger.revenue;
      for (const [dKey, revAmt] of ledger.dayRev.entries()) {
        const b = dayBuckets.get(dKey);
        if (b) b.L += revAmt * ratio;
      }
    }
  }

  const mandateBreakdown = finalizeBreakdown(mandateAcc);
  const dailySeries: GdpDailyPoint[] = dailySeriesMeta.map((meta) => {
    const raw = dayBuckets.get(meta.key) || emptyBreakdown();
    const fin = finalizeBreakdown(raw);
    return { ...meta, ...fin, deltaPct: 0 };
  });

  for (let i = 1; i < dailySeries.length; i += 1) {
    const prev = dailySeries[i - 1].total;
    const curr = dailySeries[i].total;
    dailySeries[i].deltaPct = prev > 0 ? ((curr - prev) / prev) * 100 : curr > 0 ? 100 : 0;
  }

  const todayBucket = dailySeries.find((d) => d.key === todayKey);
  const dailyBreakdown = todayBucket
    ? {
        S: todayBucket.S,
        L: todayBucket.L,
        B: todayBucket.B,
        I: todayBucket.I,
        E: todayBucket.E,
        total: todayBucket.total,
      }
    : emptyBreakdown();

  const peakDayGBP = Math.max(...dailySeries.map((d) => d.total), 0);

  // Elapsed days in current series (at least 1 day so daily average is always well-defined)
  const rawDaysElapsed = includeLegacy
    ? Math.max(1, dailySeries.filter((d) => d.total > 0).length || 1)
    : Math.max(1, Math.floor((nowMs - seriesStartedAt) / 86_400_000) + 1);
  const dailyAverageGBP = Math.round((mandateBreakdown.total / rawDaysElapsed) * 100) / 100;
  const perCapitaGBP = Math.round((mandateBreakdown.total / activeCitizensCount) * 100) / 100;

  // Regional Value-Added GDP ranking (1st to 4th)
  const rawNations = UK_NATIONS.map((nation) => {
    const breakdown = finalizeBreakdown(nationAcc.get(nation.id) || emptyBreakdown());
    const regCompanies = companies.filter((c) => (c.nation || 'england') === nation.id);
    const regProperties = propertyRentals.filter((p) => (p.nation || 'england') === nation.id);
    const regCitizens = activeCitizens.filter((c) => (c.nation || 'england') === nation.id);
    const jobsCount = regCompanies.reduce(
      (s, c) => s + (Array.isArray(c.employees) ? c.employees.length : 0),
      0
    );
    const taxesCollectedGBP = Math.round(
      regCompanies.reduce((s, c) => s + (Number(c.taxPaidGBP) || 0), 0)
    );
    const regState = world.nations?.[nation.id];
    const localTaxRate = regState?.taxRate ?? world.taxRates?.vatPct ?? 20;
    const perCapita = regCitizens.length > 0 ? Math.round((breakdown.total / regCitizens.length) * 100) / 100 : 0;

    return {
      id: nation.id,
      name: nation.name,
      capital: nation.capital,
      gdpGBP: breakdown.total,
      breakdown,
      taxesCollectedGBP,
      companiesCount: regCompanies.length,
      jobsCount,
      propertiesCount: regProperties.length,
      citizensCount: regCitizens.length,
      perCapitaGBP: perCapita,
      localTaxRate,
    };
  });

  rawNations.sort((a, b) => b.gdpGBP - a.gdpGBP);
  const totalRegionalGdpGBP = rawNations.reduce((s, n) => s + n.gdpGBP, 0);
  const nationRanking: NationValueAddedGdp[] = rawNations.map((item, idx) => ({
    ...item,
    rank: idx + 1,
    sharePct: totalRegionalGdpGBP > 0 ? (item.gdpGBP / totalRegionalGdpGBP) * 100 : 0,
  }));

  const componentsMeta = (['S', 'L', 'B', 'I', 'E'] as GdpComponentKey[]).map((key) => {
    const meta = GDP_COMPONENT_META[key];
    const valueGBP = mandateBreakdown[key];
    return {
      key,
      ...meta,
      valueGBP,
      sharePct: mandateBreakdown.total > 0 ? (valueGBP / mandateBreakdown.total) * 100 : 0,
    };
  });

  return {
    seriesStartedAt,
    seriesCycle,
    seriesDaysElapsed: rawDaysElapsed,
    activeCitizensCount,
    mandateBreakdown,
    dailyBreakdown,
    mandateGdpGBP: mandateBreakdown.total,
    dailyGdpGBP: dailyBreakdown.total,
    dailyAverageGBP,
    perCapitaGBP,
    todayDayKey: todayKey,
    dailySeries,
    peakDayGBP,
    excluded: {
      transfersGBP: Math.round(excluded.transfersGBP * 100) / 100,
      grantsAndAidGBP: Math.round(excluded.grantsAndAidGBP * 100) / 100,
      lotteryPrizesGBP: Math.round(excluded.lotteryPrizesGBP * 100) / 100,
      loanPrincipalsGBP: Math.round(excluded.loanPrincipalsGBP * 100) / 100,
      otherExcludedGBP: Math.round(excluded.otherExcludedGBP * 100) / 100,
      totalExcludedGBP: Math.round(excluded.totalExcludedGBP * 100) / 100,
      count: excluded.count,
    },
    nationRanking,
    totalRegionalGdpGBP,
    componentsMeta,
    hasNewSeriesActivity: mandateBreakdown.total > 0 || countedRecordsCount > 0,
    countedRecordsCount,
    legacyTransactionsCount,
  };
}

function toCompExists(map: Map<string, Company>, id: string): boolean {
  return map.has(id);
}
