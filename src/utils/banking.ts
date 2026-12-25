import { UK_PROPERTIES_CATALOG, type NationId } from '../data/ukData';
import type {
  BankAccount,
  BankInstantKey,
  BankInstantKeyType,
  BankLoanRequest,
  Citizen,
  Company,
  PropertyRentalListing,
} from '../types/game';

function hashStringDeterministic(input: string): number {
  let h = 2166136261;
  for (let i = 0; i < input.length; i++) {
    h ^= input.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return Math.abs(h >>> 0);
}

/**
 * Classificação estrita de instituições financeiras:
 * - Corretoras (`sector === 'brokerage' | 'finance'` ou legado criado como banco cujo nome indica Corretora)
 *   devem aparecer EXCLUSIVAMENTE na aba Investir / Bolsa.
 * - Bancos Comerciais (`sector === 'bank'` e não Corretora) aparecem EXCLUSIVAMENTE em
 *   Minha Conta, Bancos, Transferências e Empréstimos.
 */
export function isBrokerageCompany(c: Pick<Company, 'sector' | 'name'>): boolean {
  if (c.sector === 'brokerage' || c.sector === 'finance') return true;
  if (c.sector === 'bank' && /\bcorretora\b/i.test(c.name || '')) return true;
  return false;
}

export const NSI_COMPANY_ID = 'comp_nsi_public_savings';
export const NSI_OFFICIAL_NAME = 'Poupança e Investimentos Nacionais (NS&I)';
export const NSI_OFFICIAL_LOGO_URL = '/assets/aistudio/image_7a9e07ca_56c9a566.jpg';

export function isNsICompany(c: Pick<Company, 'id' | 'isPublicSavingsInstitution' | 'name'>): boolean {
  return Boolean(c.isPublicSavingsInstitution || c.id === NSI_COMPANY_ID || /\bns&i\b/i.test(c.name || ''));
}

export function isCommercialBankCompany(c: Pick<Company, 'sector' | 'name' | 'isPublicSavingsInstitution' | 'id'>): boolean {
  return c.sector === 'bank' && !isBrokerageCompany(c) && !isNsICompany(c);
}

export function getInstitutionClientCount(c: Pick<Company, 'totalClientes' | 'clients'>): number {
  if (typeof c.totalClientes === 'number' && Number.isFinite(c.totalClientes) && c.totalClientes >= 0) {
    return Math.round(c.totalClientes);
  }
  return Array.isArray(c.clients) ? c.clients.length : 0;
}

/**
 * Calcula os titulares ativos reais de uma instituição financeira diretamente a partir de `citizens`
 * garantindo que o contador dos cards resumo (ex.: NS&I e Banco Windsor) bata 100% com a lista nominal.
 */
export function getActiveInstitutionHolders(
  inst: Pick<Company, 'id' | 'isPublicSavingsInstitution' | 'name' | 'sector'>,
  citizens: Citizen[],
  companies: Company[]
): Array<{
  cit: Citizen;
  checkingAcc: BankAccount | null;
  hasSavingsHere: boolean;
}> {
  const isNsi = isNsICompany(inst);
  return citizens
    .map((cit) => {
      const checkingAcc = isNsi
        ? null
        : getCitizenCommercialAccounts(cit, companies).find((a) => a.bankId === inst.id) || null;
      const hasSavingsHere = Boolean(cit.savingsAccount?.opened && cit.savingsAccount.bankId === inst.id);
      if (!checkingAcc && !hasSavingsHere) return null;
      return { cit, checkingAcc, hasSavingsHere };
    })
    .filter(Boolean) as Array<{
    cit: Citizen;
    checkingAcc: BankAccount | null;
    hasSavingsHere: boolean;
  }>;
}

export function formatClientCountLabel(count: number): string {
  const safe = Math.max(0, Math.round(count || 0));
  return `${safe} ${safe === 1 ? 'cliente' : 'clientes'}`;
}

export function generateBranchCode(seed?: string): string {
  if (seed) {
    const h = hashStringDeterministic(`ag_${seed}`);
    const p1 = String(10 + (h % 89)).padStart(2, '0');
    const p2 = String(10 + (Math.floor(h / 100) % 89)).padStart(2, '0');
    const p3 = String(10 + (Math.floor(h / 10000) % 89)).padStart(2, '0');
    return `${p1}-${p2}-${p3}`;
  }
  const r = () => String(Math.floor(10 + Math.random() * 89)).padStart(2, '0');
  return `${r()}-${r()}-${r()}`;
}

export function generateAccountDigits(seed?: string): string {
  if (seed) {
    const h = hashStringDeterministic(`acc_${seed}`);
    const num = 10000000 + (h % 89999999);
    return String(num);
  }
  return String(Math.floor(10000000 + Math.random() * 89999999));
}

export function isBranchCodeValid(code?: string): boolean {
  return typeof code === 'string' && /^\d{2}-\d{2}-\d{2}$/.test(code.trim());
}

export function isAccountDigitsValid(acc?: string): boolean {
  return typeof acc === 'string' && /^\d{8}$/.test(acc.trim());
}

export function resolveAccountDisplay(acc: BankAccount, ownerSeed = ''): {
  branchCode: string;
  accountNumber: string;
} {
  const seed = `${ownerSeed}_${acc.bankId}_${acc.accountNumber}_${acc.openedAt || 0}`;
  const branchCode = isBranchCodeValid(acc.branchCode)
    ? acc.branchCode!.trim()
    : generateBranchCode(seed);
  const accountNumber = isAccountDigitsValid(acc.accountNumber)
    ? acc.accountNumber.trim()
    : generateAccountDigits(seed);
  return { branchCode, accountNumber };
}

export function getCitizenCommercialAccounts(
  citizen: Citizen,
  companies?: Company[]
): BankAccount[] {
  const rawList: BankAccount[] = Array.isArray(citizen.bankAccounts)
    ? citizen.bankAccounts.filter((a) => a && a.bankId && a.accountNumber)
    : [];

  const combined: BankAccount[] =
    rawList.length > 0
      ? rawList
      : citizen.bankId && citizen.bankAccountNumber
      ? [
          {
            id: citizen.bankId,
            bankId: citizen.bankId,
            bankName: citizen.bankName || 'Banco Comercial',
            accountNumber: citizen.bankAccountNumber,
            isPrimary: true,
            openedAt: citizen.createdAt || Date.now(),
          },
        ]
      : [];

  // Filtra fora corretoras caso tenham sido gravadas em contas correntes no modelo legado
  const filtered = companies && companies.length > 0
    ? combined.filter((acc) => {
        const comp = companies.find((c) => c.id === acc.bankId);
        if (!comp) return !/\bcorretora\b/i.test(acc.bankName || '');
        return isCommercialBankCompany(comp);
      })
    : combined.filter((acc) => !/\bcorretora\b/i.test(acc.bankName || ''));

  if (filtered.length === 0) return [];
  const hasPrimary = filtered.some((a) => a.isPrimary);
  return filtered.map((acc, idx) => {
    const normalized = resolveAccountDisplay(acc, citizen.userId);
    return {
      ...acc,
      branchCode: normalized.branchCode,
      accountNumber: normalized.accountNumber,
      isPrimary: hasPrimary ? Boolean(acc.isPrimary) : idx === 0,
    };
  });
}

export function generateRandomInstantKey(): string {
  const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  const block = (len: number) =>
    Array.from({ length: len }, () => chars[Math.floor(Math.random() * chars.length)]).join('');
  return `UK-${block(4)}-${block(4)}-${block(4)}`;
}

export function getInstantKeyTypeLabel(type: BankInstantKeyType): string {
  if (type === 'handle') return '@Usuário';
  if (type === 'citizen_id') return 'Identidade Cidadã';
  return 'Chave Aleatória';
}

export function getCitizenInstantKeys(citizen: Citizen): BankInstantKey[] {
  if (!Array.isArray(citizen.instantKeys)) return [];
  return citizen.instantKeys.filter(
    (k): k is BankInstantKey =>
      Boolean(k) &&
      typeof k.id === 'string' &&
      (k.type === 'handle' || k.type === 'citizen_id' || k.type === 'random') &&
      typeof k.value === 'string' &&
      k.value.trim().length > 0
  );
}

export function buildInstantKeyValue(citizen: Citizen, type: BankInstantKeyType): string {
  if (type === 'handle') {
    const clean = (citizen.handle || citizen.politicalName || citizen.userId.slice(0, 8))
      .trim()
      .replace(/^@+/, '')
      .replace(/\s+/g, '.')
      .toLowerCase();
    return `@${clean}`;
  }
  if (type === 'citizen_id') {
    const cleanId = (citizen.ukIdNumber || '').trim();
    if (cleanId) return cleanId.toUpperCase();
    const fallbackNum = generateAccountDigits(citizen.userId).slice(0, 6);
    return `ID-${fallbackNum}`;
  }
  return generateRandomInstantKey();
}

export function normalizeLookupKey(raw: string): string {
  return raw.trim().toLowerCase();
}

export function resolveTransferRecipient(
  inputKey: string,
  citizens: Citizen[],
  senderUserId?: string
): { citizen: Citizen | null; matchedVia: 'key' | null; isSelf?: boolean } {
  const clean = inputKey.trim();
  if (!clean) return { citizen: null, matchedVia: null };

  const norm = normalizeLookupKey(clean);
  const normNoAt = norm.replace(/^@+/, '');

  for (const c of citizens) {
    const keys = getCitizenInstantKeys(c);
    for (const k of keys) {
      const kNorm = normalizeLookupKey(k.value);
      const kNoAt = kNorm.replace(/^@+/, '');
      if (kNorm === norm || (k.type === 'handle' && kNoAt === normNoAt)) {
        if (senderUserId && c.userId === senderUserId) {
          return { citizen: null, matchedVia: null, isSelf: true };
        }
        return { citizen: c, matchedVia: 'key' };
      }
    }
  }

  return { citizen: null, matchedVia: null };
}

export function formatLondonDateTime(timestampMs?: number): string {
  const ms = typeof timestampMs === 'number' && timestampMs > 0 ? timestampMs : Date.now();
  try {
    return new Intl.DateTimeFormat('pt-BR', {
      day: '2-digit',
      month: '2-digit',
      year: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
      hour12: false,
      timeZone: 'Europe/London',
    }).format(new Date(ms));
  } catch {
    return new Date(ms).toLocaleString('pt-BR');
  }
}

export const NOTIFICATION_TTL_MS = 3 * 24 * 60 * 60 * 1000; // 72 horas (3 dias)
export const SAVINGS_YIELD_INTERVAL_MS = 60 * 60 * 1000; // 1 hora por ciclo de rendimento automático

export function roundGBP2(value: number): number {
  if (!Number.isFinite(value)) return 0;
  return Math.round(value * 100) / 100;
}

export function formatGBPExact(amount: number): string {
  const safe = Number.isFinite(amount) ? amount : 0;
  const hasCents = Math.abs(safe - Math.round(safe)) >= 0.005;
  return new Intl.NumberFormat('pt-BR', {
    style: 'currency',
    currency: 'GBP',
    minimumFractionDigits: hasCents ? 2 : 0,
    maximumFractionDigits: hasCents ? 2 : 0,
  }).format(safe);
}

export function generateCardNumberBlocks(seed: string): [string, string, string, string] {
  const h1 = hashStringDeterministic(`card_b1_${seed}`);
  const h2 = hashStringDeterministic(`card_b2_${seed}`);
  const h3 = hashStringDeterministic(`card_b3_${seed}`);
  const h4 = hashStringDeterministic(`card_b4_${seed}`);
  const b1 = `4${String(100 + (h1 % 899)).padStart(3, '0')}`;
  const b2 = String(1000 + (h2 % 8999)).padStart(4, '0');
  const b3 = String(1000 + (h3 % 8999)).padStart(4, '0');
  const b4 = String(1000 + (h4 % 8999)).padStart(4, '0');
  return [b1, b2, b3, b4];
}

export function formatCardExpiry(openedAtMs?: number): string {
  const base = typeof openedAtMs === 'number' && openedAtMs > 0 ? new Date(openedAtMs) : new Date();
  const mm = String(base.getMonth() + 1).padStart(2, '0');
  const yy = String((base.getFullYear() + 5) % 100).padStart(2, '0');
  return `${mm}/${yy}`;
}

export function filterFreshNotifications<T extends { createdAt?: unknown }>(
  list: T[],
  nowMs = Date.now()
): T[] {
  return (list || []).filter((item) => {
    if (!item) return false;
    const raw = item.createdAt;
    let ms = 0;
    if (typeof raw === 'number' && Number.isFinite(raw)) {
      ms = raw;
    } else if (raw && typeof (raw as { toMillis?: () => number }).toMillis === 'function') {
      ms = (raw as { toMillis: () => number }).toMillis();
    }
    if (!ms || ms <= 0) return false;
    return nowMs - ms <= NOTIFICATION_TTL_MS;
  });
}

export function isLoanRequestActiveOrPending(req: BankLoanRequest): boolean {
  if (req.status === 'pending') return true;
  if (req.status !== 'approved') return false;
  if (req.loanLifecycleStatus === 'paid' || req.loanLifecycleStatus === 'seized') return false;
  const rem = typeof req.remainingDebtGBP === 'number' ? req.remainingDebtGBP : req.amountGBP;
  return rem > 0;
}

export function isPropertyMortgagedByLoan(
  userId: string,
  propertyId: string,
  companies: Company[]
): BankLoanRequest | null {
  for (const c of companies) {
    for (const r of c.loanRequests || []) {
      if (
        r.borrowerId === userId &&
        r.collateralPropertyId === propertyId &&
        r.collateralStatus !== 'released' &&
        r.collateralStatus !== 'seized' &&
        isLoanRequestActiveOrPending(r)
      ) {
        return r;
      }
    }
  }
  return null;
}

export interface CitizenOwnedPropertyOption {
  propertyId: string;
  listingId?: string;
  name: string;
  location: string;
  nation: NationId;
  tier: string;
  commercialValueGBP: number;
  isForSale: boolean;
  mortgagedLoan: BankLoanRequest | null;
}

export function getCitizenOwnedPropertyOptions(
  citizen: Citizen,
  propertyRentals: PropertyRentalListing[],
  companies: Company[]
): CitizenOwnedPropertyOption[] {
  const ownedIds = citizen.ownedProperties || [];
  const results: CitizenOwnedPropertyOption[] = [];
  for (const pid of ownedIds) {
    const catalog = UK_PROPERTIES_CATALOG.find((p) => p.id === pid);
    const listing = propertyRentals.find(
      (r) => r.propertyId === pid && r.ownerId === citizen.userId && !r.ownerCompanyId
    );
    if (!catalog && !listing) continue;
    const commercialValueGBP = Math.max(
      100,
      Math.round(listing?.estimatedValueGBP || listing?.salePriceGBP || catalog?.priceGBP || 1500)
    );
    results.push({
      propertyId: pid,
      listingId: listing?.id,
      name: catalog?.name || listing!.propertyName,
      location: catalog?.location || listing!.location,
      nation: catalog?.nation || listing!.nation,
      tier: catalog?.tier || listing!.tier,
      commercialValueGBP,
      isForSale: Boolean(listing?.forSale),
      mortgagedLoan: isPropertyMortgagedByLoan(citizen.userId, pid, companies),
    });
  }
  return results;
}

export function getLoanCreditTerms(
  bank: Pick<Company, 'loanInterestRatePct'> | null | undefined,
  hasCollateral: boolean,
  collateralValueGBP = 0
): {
  baseRatePct: number;
  effectiveRatePct: number;
  maxAmountGBP: number;
  discountPct: number;
} {
  const baseRatePct = Math.max(0, Number(bank?.loanInterestRatePct ?? 8.5));
  if (!hasCollateral || collateralValueGBP <= 0) {
    return {
      baseRatePct,
      effectiveRatePct: Math.round(baseRatePct * 100) / 100,
      maxAmountGBP: 100_000,
      discountPct: 0,
    };
  }
  const discountPct = 25;
  const effectiveRatePct = Math.max(0, Math.round(baseRatePct * 0.75 * 100) / 100);
  const maxAmountGBP = Math.max(150_000, Math.min(1_000_000, Math.round(collateralValueGBP * 10)));
  return {
    baseRatePct,
    effectiveRatePct,
    maxAmountGBP,
    discountPct,
  };
}
