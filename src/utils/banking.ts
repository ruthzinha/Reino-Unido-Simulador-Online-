import type {
  BankAccount,
  BankInstantKey,
  BankInstantKeyType,
  Citizen,
  Company,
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

export function isCommercialBankCompany(c: Pick<Company, 'sector' | 'name'>): boolean {
  return c.sector === 'bank' && !isBrokerageCompany(c);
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
  inputOrUserId: string,
  citizens: Citizen[],
  senderUserId?: string
): { citizen: Citizen | null; matchedVia: 'direct' | 'key' | 'account' | null } {
  const clean = inputOrUserId.trim();
  if (!clean) return { citizen: null, matchedVia: null };

  // 1. Correspondência direta por userId
  const direct = citizens.find((c) => c.userId === clean);
  if (direct) {
    if (senderUserId && direct.userId === senderUserId) return { citizen: null, matchedVia: null };
    return { citizen: direct, matchedVia: 'direct' };
  }

  const norm = normalizeLookupKey(clean);
  const normNoAt = norm.replace(/^@+/, '');

  // 2. Correspondência por Chave Instantânea (£) cadastrada
  for (const c of citizens) {
    if (senderUserId && c.userId === senderUserId) continue;
    const keys = getCitizenInstantKeys(c);
    for (const k of keys) {
      const kNorm = normalizeLookupKey(k.value);
      const kNoAt = kNorm.replace(/^@+/, '');
      if (kNorm === norm || (k.type === 'handle' && kNoAt === normNoAt)) {
        return { citizen: c, matchedVia: 'key' };
      }
    }
  }

  // 3. Correspondência por Número da Conta (8 dígitos)
  const digitsOnly = clean.replace(/\D/g, '');
  if (digitsOnly.length === 8) {
    for (const c of citizens) {
      if (senderUserId && c.userId === senderUserId) continue;
      const accounts = getCitizenCommercialAccounts(c);
      if (accounts.some((a) => a.accountNumber === digitsOnly)) {
        return { citizen: c, matchedVia: 'account' };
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
