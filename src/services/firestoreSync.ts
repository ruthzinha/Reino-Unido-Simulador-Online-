import {
  UK_PARTIES,
  getNotaryFees,
  isLegacyRemovedCourtCase,
  isLegacyRemovedNotaryDoc,
  type NationId,
} from '../data/ukData';
import { resolveOfficialPortraitUrl } from '../utils/royalPortraitOverrides';
import type {
  AccountabilityReport,
  AgoraPost,
  AppNotification,
  ApprovalRating,
  AuditReport,
  BankAccount,
  BankInstantKey,
  BankSavingsAccount,
  BankTransaction,
  BarEthicsCase,
  BarExam,
  BarInstitutionalNote,
  Bill,
  ChatMessage,
  ChristmasClaim,
  Citizen,
  Company,
  CourtCase,
  Election,
  ElectionCandidate,
  ElectoralComplaint,
  GameSnapshot,
  GazetteEntry,
  GovernmentBudget,
  IncorporationCertificate,
  InternalElection,
  LegislativeSession,
  LivePlenarySession,
  LotteryState,
  LotteryTicket,
  MinisterialMinuta,
  NotaryDocument,
  OpenContract,
  OpinionPoll,
  ParliamentaryCPI,
  PlenaryInstitutionId,
  PropertyRentalListing,
  SeatHolder,
  SessionMinutes,
  WorldState,
} from '../types/game';
import { normalizeGender } from '../utils/gender';
import { DEFAULT_MANDATE_DURATIONS, getMandateDurations } from '../utils/mandates';
import { ensurePublicUniversitiesInList } from '../utils/universityHelpers';
import { filterActivePosts } from '../utils/postLifecycle';
import {
  filterFreshNotifications,
  generateAccountDigits,
  resolveAccountDisplay,
} from '../utils/banking';
import {
  dedupeElectionCandidates,
  toDatetimeLocalInputValue,
} from '../utils/electionCalendar';
import {
  extractLegacyProfileImages,
  isValidProfileImageUrl,
} from '../utils/profileMedia';
import {
  OperationType,
  getFirebaseBundle,
  handleFirestoreError,
  type FirebaseBundle,
} from './firebaseCdn';
import { sanitizeFirestorePayload } from '../utils/firestoreSanitizer';

const resolvedPlayerDocIdMap = new Map<string, string>();
const legacyMediaHealDoneIds = new Set<string>();

export function registerResolvedPlayerDocId(userId: string, docId: string): void {
  if (!userId || !docId) return;
  const prev = resolvedPlayerDocIdMap.get(userId);
  // Prefer canonical docId === userId if already present
  if (prev && prev === userId && docId !== userId) return;
  resolvedPlayerDocIdMap.set(userId, docId);
}

export function getResolvedPlayerDocId(userId: string): string {
  return resolvedPlayerDocIdMap.get(userId) || userId;
}

function parseStrictBool(val: unknown): boolean {
  if (typeof val === 'boolean') return val;
  if (typeof val === 'number') return val !== 0 && !Number.isNaN(val);
  if (typeof val === 'string') {
    const norm = val.trim().toLowerCase();
    return norm === 'true' || norm === '1' || norm === 'sim' || norm === 'yes';
  }
  return false;
}

let windsorCashMigrationInFlight = false;
let windsorCashMigrationDone = false;
let notifCleanupLastAttemptAt = 0;
let courtCaseCleanupLastAttemptAt = 0;
let legacyElectionCleanupLastAttemptAt = 0;
let legacyAuditCleanupLastAttemptAt = 0;
let legacyBarCleanupLastAttemptAt = 0;
let barApprovalBackfillLastAttemptAt = 0;

// Corte fixo para expurgo definitivo dos pleitos encerrados de teste e pleitos legados para PM direto
const LEGACY_FINISHED_ELECTIONS_CUTOFF_MS = Date.UTC(2026, 11, 24, 23, 56, 0);
// Corte fixo para expurgo do registro de teste "Orçamento do Mandato — Ciclo 1" e relatórios legados do Tribunal de Contas
const LEGACY_AUDIT_CUTOFF_MS = Date.UTC(2026, 11, 25, 0, 1, 0);

function isLegacyPurgedTestElection(el: Election): boolean {
  if (!el) return false;
  if (el.id === 'elec_starter_pm' || el.office === 'pm_commons') return true;
  if (/primeiro[\s-]*ministro/i.test(el.title || '')) return true;
  if (el.status === 'finished') {
    const ts = Math.max(el.updatedAt || 0, el.createdAt || 0);
    if (ts === 0 || ts <= LEGACY_FINISHED_ELECTIONS_CUTOFF_MS) return true;
  }
  return false;
}

function isLegacyPurgedBudget(b: GovernmentBudget): boolean {
  if (!b) return false;
  if (b.id === 'budget_cycle_1') return true;
  if (/Or[cç]amento do Mandato\s*[—·-]\s*Ciclo\s*1\b/i.test(b.title || '')) return true;
  if (b.cycle === 1) {
    const ts = Math.max(b.updatedAt || 0, b.createdAt || 0);
    if (ts === 0 || ts <= LEGACY_AUDIT_CUTOFF_MS) return true;
  }
  return false;
}

function isLegacyPurgedAuditReport(r: AuditReport): boolean {
  if (!r) return false;
  if (/Or[cç]amento do Mandato\s*[—·-]\s*Ciclo\s*1\b/i.test(r.targetLabel || '')) return true;
  const ts = r.createdAt || 0;
  if (ts === 0 || ts <= LEGACY_AUDIT_CUTOFF_MS) return true;
  return false;
}

// Corte fixo para expurgo apenas de registros antigos de "Teste" anteriores a 26/12/2026 11:30 UTC
const LEGACY_BAR_TEST_CUTOFF_MS = Date.UTC(2026, 11, 26, 11, 30, 0);
const BAR_EXAMS_CACHE_KEY = 'reino_unido_bar_exams_cache_v1';

export function saveLocalBarExamsCache(exams: BarExam[]): void {
  try {
    window.localStorage.setItem(BAR_EXAMS_CACHE_KEY, JSON.stringify(exams));
  } catch {
    // ignore storage errors
  }
}

export function readLocalBarExamsCache(): BarExam[] {
  try {
    const raw = window.localStorage.getItem(BAR_EXAMS_CACHE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? (parsed as BarExam[]) : [];
  } catch {
    return [];
  }
}

function isLegacyPurgedBarExam(ex: BarExam): boolean {
  if (!ex) return false;
  const t = (ex.title || '').trim();
  if (!(/^teste$/i.test(t) || /^exame\s+da\s+ordem\s*[-:]\s*teste$/i.test(t))) return false;
  const ts = Math.max(ex.createdAt || 0, ex.closedAt || 0);
  return ts === 0 || ts <= LEGACY_BAR_TEST_CUTOFF_MS;
}

function isLegacyPurgedBarGazetteEntry(g: GazetteEntry): boolean {
  if (!g) return false;
  const t = (g.title || '').trim();
  const isLegacyTitle =
    /^Edital do Exame da Ordem:\s*Teste$/i.test(t) ||
    (/^Aprova[cç][aã]o na Ordem dos Advogados:/i.test(t) && /\bno\s+"Teste"\s+com\b/i.test(g.body || ''));
  if (!isLegacyTitle) return false;
  const ts = g.createdAt || 0;
  return ts === 0 || ts <= LEGACY_BAR_TEST_CUTOFF_MS;
}

function isBarAssociationGazetteEntry(g: GazetteEntry): boolean {
  const title = (g.title || '').trim();
  const author = (g.authorName || '').trim();
  return (
    g.type === 'bar_association' ||
    /^Edital do Exame da Ordem\s*:/i.test(title) ||
    /^Resultado Final do Exame da Ordem\s*:/i.test(title) ||
    /^Aprova[cç][aã]o na Ordem dos Advogados\s*:/i.test(title) ||
    /^Tribunal de [ÉE]tica da Ordem\b/i.test(title) ||
    /^Nota Institucional da Ordem dos Advogados\b/i.test(title) ||
    /Elei[cç][aã]o Interna\s*·\s*Ordem dos Advogados/i.test(title) ||
    /Posse\s*·\s*Ordem dos Advogados/i.test(title) ||
    /^Ordem dos Advogados/i.test(author) ||
    /^Presid[êe]ncia da Ordem/i.test(author)
  );
}

function hasRealAwardedConcession(companyId: string, worldTenders: WorldState['tenders']): boolean {
  return (worldTenders || []).some((t) => t.status === 'awarded' && t.winnerCompanyId === companyId);
}

function isResidualTestText(text?: string | null): boolean {
  return typeof text === 'string' && /\bsalih\b/i.test(text);
}

function sanitizeCompanyData(c: Company, worldTenders: WorldState['tenders']): { company: Company; changed: boolean } {
  let changed = false;
  const normalizedSector =
    (c.sector as string) === 'energy' ? ('real_estate' as Company['sector']) : c.sector;
  if (normalizedSector !== c.sector) changed = true;

  const isWindsorToFix =
    /banco\s*windsor/i.test(c.name || '') && !c.windsorCash5000Applied;
  if (isWindsorToFix) changed = true;

  const hasRealConcession = hasRealAwardedConcession(c.id, worldTenders);
  const clearStalePlant = Boolean((c.govPlantTitle || c.govPlantId) && !hasRealConcession);
  if (clearStalePlant) changed = true;

  const clearResidualPresident = isResidualTestText(c.presidentName);
  if (clearResidualPresident) changed = true;

  const nextEmployees = Array.isArray(c.employees)
    ? c.employees.filter((e) => !isResidualTestText(e.nome))
    : c.employees;
  if (Array.isArray(c.employees) && Array.isArray(nextEmployees) && nextEmployees.length !== c.employees.length) {
    changed = true;
  }

  const nextPartners = Array.isArray(c.partners)
    ? c.partners.filter((p) => !isResidualTestText(p.name))
    : c.partners;
  if (Array.isArray(c.partners) && Array.isArray(nextPartners) && nextPartners.length !== c.partners.length) {
    changed = true;
  }

  const nextLogs = Array.isArray(c.serviceLogs)
    ? c.serviceLogs.filter(
        (l) =>
          !isResidualTestText(l.actorName) &&
          !isResidualTestText(l.title) &&
          !(!hasRealConcession && /Concessão\s*\/\s*Planta do Governo assumida/i.test(l.title || ''))
      )
    : c.serviceLogs;
  if (Array.isArray(c.serviceLogs) && Array.isArray(nextLogs) && nextLogs.length !== c.serviceLogs.length) {
    changed = true;
  }

  const nextCompany: Company = {
    ...c,
    sector: normalizedSector,
    ...(clearStalePlant ? { govPlantId: undefined, govPlantTitle: undefined } : {}),
    ...(clearResidualPresident ? { presidentId: undefined, presidentName: undefined } : {}),
    ...(isResidualTestText(c.ownerName) ? { ownerName: 'Proprietário' } : {}),
    employees: nextEmployees,
    partners: nextPartners,
    serviceLogs: nextLogs,
    ...(isWindsorToFix
      ? {
          cashGBP: 5000,
          capitalGBP: Math.max(5000, c.capitalGBP || 0),
          windsorCash5000Applied: true,
        }
      : {}),
  };

  if (clearStalePlant) {
    delete nextCompany.govPlantId;
    delete nextCompany.govPlantTitle;
  }
  if (clearResidualPresident) {
    delete nextCompany.presidentId;
    delete nextCompany.presidentName;
  }

  return { company: nextCompany, changed };
}

function persistCompanyCleanupIfNeeded(rawCompanies: Company[], worldTenders: WorldState['tenders']): void {
  if (windsorCashMigrationDone || windsorCashMigrationInFlight) return;
  let anyChanged = false;
  const patched = rawCompanies.map((c) => {
    const res = sanitizeCompanyData(c, worldTenders);
    if (res.changed) {
      anyChanged = true;
      return { ...res.company, updatedAt: Date.now() };
    }
    return c;
  });
  if (!anyChanged) {
    windsorCashMigrationDone = true;
    return;
  }
  const bundle = getFirebaseBundle();
  if (!bundle?.auth?.currentUser) return;
  windsorCashMigrationInFlight = true;
  const { firestoreMod, db } = bundle;
  firestoreMod
    .setDoc(
      firestoreMod.doc(db, 'extras', 'companies'),
      { items: patched, updatedAt: firestoreMod.serverTimestamp() },
      { merge: true }
    )
    .then(() => {
      windsorCashMigrationDone = true;
    })
    .catch(() => {
      // will retry on next snapshot if unauthenticated or transient error
    })
    .finally(() => {
      windsorCashMigrationInFlight = false;
    });
}

function persistExpiredNotificationsCleanupIfNeeded(freshNotifs: AppNotification[]): void {
  const now = Date.now();
  if (now - notifCleanupLastAttemptAt < 15000) return;
  const bundle = getFirebaseBundle();
  if (!bundle?.auth?.currentUser) return;
  notifCleanupLastAttemptAt = now;
  const { firestoreMod, db } = bundle;
  firestoreMod
    .setDoc(
      firestoreMod.doc(db, 'extras', 'notifications'),
      { items: freshNotifs, updatedAt: firestoreMod.serverTimestamp() },
      { merge: true }
    )
    .catch(() => {
      // ignore transient error
    });
}

function persistLegacyCourtCasesCleanupIfNeeded(cleanedCases: CourtCase[]): void {
  const now = Date.now();
  if (now - courtCaseCleanupLastAttemptAt < 15000) return;
  const bundle = getFirebaseBundle();
  if (!bundle?.auth?.currentUser) return;
  courtCaseCleanupLastAttemptAt = now;
  const { firestoreMod, db } = bundle;
  firestoreMod
    .setDoc(
      firestoreMod.doc(db, 'extras', 'courtCases'),
      { items: cleanedCases, updatedAt: firestoreMod.serverTimestamp() },
      { merge: true }
    )
    .catch(() => {
      // ignore transient error
    });
}

function persistLegacyElectionsCleanupIfNeeded(
  purgedIds: string[],
  candidateDocsToDelete: string[],
  isAdminUser: boolean
): void {
  if (!isAdminUser || purgedIds.length === 0) return;
  const now = Date.now();
  if (now - legacyElectionCleanupLastAttemptAt < 15000) return;
  const bundle = getFirebaseBundle();
  if (!bundle?.auth?.currentUser) return;
  legacyElectionCleanupLastAttemptAt = now;
  const { firestoreMod, db } = bundle;
  for (const elId of purgedIds) {
    firestoreMod.deleteDoc(firestoreMod.doc(db, 'eleicoes', elId)).catch(() => {});
  }
  for (const candId of candidateDocsToDelete) {
    firestoreMod.deleteDoc(firestoreMod.doc(db, 'candidatos', candId)).catch(() => {});
  }
}

function persistLegacyAuditCleanupIfNeeded(
  cleanedBudgets: GovernmentBudget[],
  cleanedReports: AuditReport[],
  isAdminUser: boolean
): void {
  if (!isAdminUser) return;
  const now = Date.now();
  if (now - legacyAuditCleanupLastAttemptAt < 15000) return;
  const bundle = getFirebaseBundle();
  if (!bundle?.auth?.currentUser) return;
  legacyAuditCleanupLastAttemptAt = now;
  const { firestoreMod, db } = bundle;
  firestoreMod
    .setDoc(
      firestoreMod.doc(db, 'mundo_estado', 'reino_unido'),
      {
        budgets: cleanedBudgets,
        auditReports: cleanedReports,
        updatedAt: firestoreMod.serverTimestamp(),
      },
      { merge: true }
    )
    .catch(() => {});
}

function persistLegacyBarCleanupIfNeeded(
  purgedGazetteIds: string[],
  cleanedBarExams: BarExam[],
  shouldUpdateBarExams: boolean,
  isAdminUser: boolean
): void {
  if (!isAdminUser || (purgedGazetteIds.length === 0 && !shouldUpdateBarExams)) return;
  const now = Date.now();
  if (now - legacyBarCleanupLastAttemptAt < 15000) return;
  const bundle = getFirebaseBundle();
  if (!bundle?.auth?.currentUser) return;
  legacyBarCleanupLastAttemptAt = now;
  const { firestoreMod, db } = bundle;
  for (const gid of purgedGazetteIds) {
    firestoreMod.deleteDoc(firestoreMod.doc(db, 'noticias', gid)).catch(() => {});
  }
  if (shouldUpdateBarExams) {
    firestoreMod
      .setDoc(
        firestoreMod.doc(db, 'extras', 'bar_exams'),
        { items: cleanedBarExams, updatedAt: firestoreMod.serverTimestamp() },
        { merge: true }
      )
      .catch(() => {});
  }
}

function persistBarApprovalsHealIfNeeded(
  healTargets: { userId: string; approvedAt: number }[],
  currentUid: string | null,
  isAdminUser: boolean
): void {
  const actionable = healTargets.filter(
    (t) => isAdminUser || (currentUid && t.userId === currentUid)
  );
  if (actionable.length === 0) return;
  const now = Date.now();
  if (now - barApprovalBackfillLastAttemptAt < 15000) return;
  const bundle = getFirebaseBundle();
  if (!bundle?.auth?.currentUser) return;
  barApprovalBackfillLastAttemptAt = now;
  const { firestoreMod, db } = bundle;
  for (const target of actionable) {
    firestoreMod
      .setDoc(
        firestoreMod.doc(db, 'jogadores', target.userId),
        {
          approvedBar: true,
          barApprovedAt: target.approvedAt,
          updatedAtMs: now,
          updatedAt: firestoreMod.serverTimestamp(),
        },
        { merge: true }
      )
      .catch(() => {});
  }
}

export const PLAYER_UID_STORAGE_KEY = 'reino_unido_firestore_uid';
const PLAYER_UID_COOKIE_NAME = 'reino_unido_firestore_uid';

function readCookieValue(name: string): string | null {
  try {
    const cookies = document.cookie ? document.cookie.split(';') : [];
    for (const part of cookies) {
      const idx = part.indexOf('=');
      if (idx <= 0) continue;
      const k = part.slice(0, idx).trim();
      if (k === name) {
        return decodeURIComponent(part.slice(idx + 1).trim());
      }
    }
    return null;
  } catch {
    return null;
  }
}

export function readStoredPlayerEmailFallback(): string | null {
  try {
    const cachedRaw = window.localStorage.getItem('reino_unido_local_citizen_v1');
    if (!cachedRaw) return null;
    const parsed = JSON.parse(cachedRaw) as { email?: unknown };
    const em = typeof parsed?.email === 'string' ? parsed.email.trim().toLowerCase() : '';
    return em && em.includes('@') ? em : null;
  } catch {
    return null;
  }
}

export function readStoredPlayerUid(): string | null {
  try {
    const raw = window.localStorage.getItem(PLAYER_UID_STORAGE_KEY);
    if (raw) {
      const trimmed = raw.trim();
      if (trimmed && trimmed !== 'null' && trimmed !== 'undefined' && trimmed.length <= 180) {
        return trimmed;
      }
      window.localStorage.removeItem(PLAYER_UID_STORAGE_KEY);
    }
  } catch {
    // ignore storage errors
  }

  const fromCookie = readCookieValue(PLAYER_UID_COOKIE_NAME);
  if (fromCookie && fromCookie !== 'null' && fromCookie !== 'undefined' && fromCookie.length <= 180) {
    try {
      window.localStorage.setItem(PLAYER_UID_STORAGE_KEY, fromCookie);
    } catch {
      // ignore
    }
    return fromCookie;
  }

  try {
    const cachedRaw = window.localStorage.getItem('reino_unido_local_citizen_v1');
    if (cachedRaw) {
      const parsed = JSON.parse(cachedRaw) as { userId?: unknown };
      const uid = typeof parsed?.userId === 'string' ? parsed.userId.trim() : '';
      if (uid && uid.length <= 180) {
        window.localStorage.setItem(PLAYER_UID_STORAGE_KEY, uid);
        return uid;
      }
    }
  } catch {
    // ignore
  }
  return null;
}

export function writeStoredPlayerUid(uid: string | null): void {
  try {
    if (uid) {
      window.localStorage.setItem(PLAYER_UID_STORAGE_KEY, uid);
      document.cookie = `${PLAYER_UID_COOKIE_NAME}=${encodeURIComponent(uid)}; path=/; max-age=31536000; SameSite=Lax`;
    } else {
      window.localStorage.removeItem(PLAYER_UID_STORAGE_KEY);
      window.localStorage.removeItem('reino_unido_local_citizen_v1');
      document.cookie = `${PLAYER_UID_COOKIE_NAME}=; path=/; max-age=0; SameSite=Lax`;
    }
  } catch {
    // ignore storage errors
  }
}

export function tsToMillis(val: unknown, fallback = Date.now()): number {
  if (typeof val === 'number' && Number.isFinite(val)) return val;
  if (val && typeof val === 'object' && 'toMillis' in val && typeof (val as { toMillis: () => number }).toMillis === 'function') {
    try {
      return (val as { toMillis: () => number }).toMillis();
    } catch {
      return fallback;
    }
  }
  if (typeof val === 'string') {
    const parsed = Date.parse(val);
    if (!Number.isNaN(parsed)) return parsed;
  }
  return fallback;
}

export function mapStatusPtToEn(status?: string, fallback?: Citizen['approvalStatus']): Citizen['approvalStatus'] {
  const norm = String(status || '').trim().toLowerCase();
  if (norm === 'aprovado' || norm === 'approved' || norm === 'ativo' || norm === 'active') return 'approved';
  if (norm === 'recusado' || norm === 'rejected' || norm === 'inativo' || norm === 'rejeitado') return 'rejected';
  if (norm === 'pendente' || norm === 'pending' || norm === 'aguardando') return 'pending';
  return fallback || 'pending';
}

export function mapStatusEnToPt(approvalStatus?: Citizen['approvalStatus']): 'pendente' | 'aprovado' | 'recusado' {
  if (approvalStatus === 'approved') return 'aprovado';
  if (approvalStatus === 'rejected') return 'recusado';
  return 'pendente';
}

export function collectActiveOfficeUserIds(world: Partial<WorldState> | null | undefined): Set<string> {
  const ids = new Set<string>();
  if (!world) return ids;
  const addId = (val: unknown) => {
    const s = typeof val === 'string' ? val.trim() : '';
    if (s) ids.add(s);
  };
  const addSeats = (arr: unknown) => {
    if (!Array.isArray(arr)) return;
    for (const item of arr) {
      if (item && typeof item === 'object') {
        addId((item as { userId?: unknown }).userId);
      }
    }
  };

  addId(world.pmUserId);
  addId(world.deputyPmUserId);
  addId(world.speakerCommonsUserId);
  addId(world.viceSpeakerCommonsUserId);
  addId(world.lordSpeakerUserId);
  addId(world.viceLordSpeakerUserId);
  addId(world.supremeCourtPresidentId);
  addId(world.supremeCourtVicePresidentId);
  addId(world.centralBankGovernorId);
  addId(world.centralBankViceGovernorId);
  addId(world.cpsPresidentId);
  addId(world.cpsVicePresidentId);
  addId(world.scotlandYardPresidentId);
  addId(world.scotlandYardVicePresidentId);
  addId(world.electoralCommissionPresidentId);
  addId(world.electoralCommissionVicePresidentId);
  addId(world.auditOfficePresidentId);
  addId(world.auditOfficeVicePresidentId);
  addId(world.barPresidentId);
  addId(world.barVicePresidentId);
  addId(world.notaryHeadId);
  addId(world.lotteryDirectorId);

  if (world.pmNomination && typeof world.pmNomination === 'object' && world.pmNomination.status !== 'declined') {
    addId(world.pmNomination.userId);
  }

  if (world.cabinet && typeof world.cabinet === 'object') {
    for (const entry of Object.values(world.cabinet)) {
      if (entry && typeof entry === 'object') addId(entry.userId);
    }
  }

  addSeats(world.commonsSeats);
  addSeats(world.lordsSeats);
  addSeats(world.supremeCourt);
  addSeats(world.cps);
  addSeats(world.scotlandYard);
  addSeats(world.auditOffice);
  addSeats(world.obrOffice);
  addSeats(world.electoralCommission);
  addSeats(world.monetaryCommittee);
  addSeats(world.notaryStaff);

  if (world.devolvedSeats && typeof world.devolvedSeats === 'object') {
    for (const list of Object.values(world.devolvedSeats)) {
      addSeats(list);
    }
  }

  if (world.nations && typeof world.nations === 'object') {
    for (const nationState of Object.values(world.nations)) {
      if (!nationState || typeof nationState !== 'object') continue;
      addId(nationState.firstMinisterId);
      addId(nationState.deputyFirstMinisterId);
      addId(nationState.presidingOfficerId);
      addId(nationState.vicePresidingOfficerId);
      if (nationState.cabinet && typeof nationState.cabinet === 'object') {
        for (const entry of Object.values(nationState.cabinet)) {
          if (entry && typeof entry === 'object') addId((entry as { userId?: unknown }).userId);
        }
      }
    }
  }

  if (world.parties && typeof world.parties === 'object') {
    for (const partyRec of Object.values(world.parties)) {
      if (!partyRec || typeof partyRec !== 'object') continue;
      addId(partyRec.presidentId);
      addId(partyRec.vicePresidentId);
      addId(partyRec.secretaryGeneralId);
    }
  }

  if (world.officeMandates && typeof world.officeMandates === 'object') {
    for (const rec of Object.values(world.officeMandates)) {
      if (rec && typeof rec === 'object') addId(rec.holderId);
    }
  }

  return ids;
}

export function collectActiveOfficeUserIdsFromRawDocs(
  cargosRaw?: Record<string, unknown> | null,
  mundoRaw?: Record<string, unknown> | null
): Set<string> {
  const combined: Partial<WorldState> = {
    ...(mundoRaw || {}),
    ...(cargosRaw || {}),
  } as Partial<WorldState>;
  return collectActiveOfficeUserIds(combined);
}

export function docToCitizen(id: string, raw: Record<string, unknown>): Citizen {
  const explicitFallbackApproval: Citizen['approvalStatus'] =
    typeof raw.approvalStatus === 'string' &&
    ['approved', 'pending', 'rejected'].includes(raw.approvalStatus.trim().toLowerCase())
      ? (raw.approvalStatus.trim().toLowerCase() as Citizen['approvalStatus'])
      : raw.aprovado === true
      ? 'approved'
      : 'pending';
  const approvalStatus = mapStatusPtToEn(
    typeof raw.status === 'string' ? raw.status : typeof raw.Status === 'string' ? raw.Status : undefined,
    explicitFallbackApproval
  );
  const imgs = extractLegacyProfileImages(raw);
  const rawAvatarStr = typeof raw.avatar === 'string' ? raw.avatar.trim() : '';
  const avatarIcon =
    rawAvatarStr && !isValidProfileImageUrl(raw.avatar)
      ? rawAvatarStr
      : 'user';

  const isRoyalty = parseStrictBool(raw.isRoyalty);
  const createdAt = tsToMillis(raw.createdAtMs ?? raw.createdAt);
  const uid = typeof raw.userId === 'string' && raw.userId ? raw.userId : id;
  const authUid = typeof raw.uid === 'string' && raw.uid ? raw.uid : undefined;
  const rawBalanceVal = raw.balanceGBP ?? raw.balance ?? raw.dinheiro ?? raw.saldo;
  const parsedBalance =
    typeof rawBalanceVal === 'number' && !Number.isNaN(rawBalanceVal)
      ? rawBalanceVal
      : typeof rawBalanceVal === 'string' && rawBalanceVal.trim() !== '' && !Number.isNaN(Number(rawBalanceVal))
      ? Number(rawBalanceVal)
      : 1500;
  const rawEmailCandidates = [
    raw.email,
    raw.Email,
    raw['e-mail'],
    raw.realEmail,
    raw.userEmail,
    raw.emailAddress,
    raw.mail,
  ];
  const parsedEmail = rawEmailCandidates
    .map((e) => (typeof e === 'string' ? e.trim().toLowerCase() : ''))
    .find((e) => e.includes('@'));

  return {
    userId: uid,
    uid: authUid,
    politicalName: String(
      raw.politicalName ||
        raw.nome ||
        raw.Nome ||
        raw.name ||
        raw.Name ||
        raw.displayName ||
        raw.fullName ||
        'Cidadão'
    ),
    gender: normalizeGender(typeof raw.gender === 'string' ? raw.gender : undefined),
    ukIdNumber: typeof raw.ukIdNumber === 'string' && raw.ukIdNumber.trim() ? raw.ukIdNumber.trim() : '',
    handle: typeof raw.handle === 'string' ? raw.handle : undefined,
    email: parsedEmail,
    party: String(raw.party || raw.partido || 'IND'),
    nation: (raw.nation as NationId) || 'england',
    constituency: typeof raw.constituency === 'string' ? raw.constituency : 'Westminster & Londres',
    originalNation:
      typeof raw.originalNation === 'string' &&
      ['england', 'scotland', 'wales', 'northern_ireland'].includes(raw.originalNation)
        ? (raw.originalNation as NationId)
        : undefined,
    originalConstituency:
      typeof raw.originalConstituency === 'string' && raw.originalConstituency.trim()
        ? raw.originalConstituency.trim()
        : undefined,
    avatar: avatarIcon,
    avatarUrl:
      resolveOfficialPortraitUrl(
        `${String(raw.politicalName || raw.nome || '')} ${String(raw.familySurname || '')}`.trim(),
        imgs.avatarUrl
      ) || imgs.avatarUrl,
    coverUrl: imgs.coverUrl,
    coverPosition:
      raw.coverPosition === 'upper' || raw.coverPosition === 'center' || raw.coverPosition === 'top'
        ? raw.coverPosition
        : 'top',
    slogan: typeof raw.slogan === 'string' ? raw.slogan : '',
    bio: typeof raw.bio === 'string' ? raw.bio : '',
    royalTitle: typeof raw.royalTitle === 'string' ? raw.royalTitle : '',
    royalHouseRole: typeof raw.royalHouseRole === 'string' ? raw.royalHouseRole : '',
    roleBadge: typeof raw.roleBadge === 'string' ? raw.roleBadge : 'Cidadão Eleitor',
    verified: parseStrictBool(raw.verified),
    isRoyalty,
    isRoyalMember: parseStrictBool(raw.isRoyalMember),
    approvalStatus: isRoyalty ? 'approved' : approvalStatus,
    followingIds: Array.isArray(raw.followingIds) ? (raw.followingIds as string[]) : [],
    pinnedPostId: typeof raw.pinnedPostId === 'string' ? raw.pinnedPostId : undefined,
    brokerageId: typeof raw.brokerageId === 'string' ? raw.brokerageId : undefined,
    bankId: typeof raw.bankId === 'string' ? raw.bankId : undefined,
    bankName: typeof raw.bankName === 'string' ? raw.bankName : undefined,
    bankAccountNumber: typeof raw.bankAccountNumber === 'string' ? raw.bankAccountNumber : undefined,
    bankAccounts: (() => {
      const parsed: BankAccount[] = Array.isArray(raw.bankAccounts)
        ? (raw.bankAccounts as BankAccount[])
            .filter((a) => a && typeof a.bankId === 'string' && typeof a.accountNumber === 'string')
            .map((a) => {
              const norm = resolveAccountDisplay(a, id);
              return {
                id: a.id || a.bankId,
                bankId: a.bankId,
                bankName: a.bankName || 'Banco Comercial',
                branchCode: norm.branchCode,
                accountNumber: norm.accountNumber,
                isPrimary: Boolean(a.isPrimary),
                openedAt: typeof a.openedAt === 'number' ? a.openedAt : createdAt,
              };
            })
        : [];
      if (parsed.length === 0 && typeof raw.bankId === 'string' && raw.bankId && typeof raw.bankAccountNumber === 'string' && raw.bankAccountNumber) {
        const legacyAcc: BankAccount = {
          id: raw.bankId,
          bankId: raw.bankId,
          bankName: typeof raw.bankName === 'string' && raw.bankName ? raw.bankName : 'Banco Comercial',
          accountNumber: raw.bankAccountNumber,
          isPrimary: true,
          openedAt: createdAt,
        };
        const norm = resolveAccountDisplay(legacyAcc, id);
        parsed.push({
          ...legacyAcc,
          branchCode: norm.branchCode,
          accountNumber: norm.accountNumber,
        });
      } else if (parsed.length > 0 && !parsed.some((a) => a.isPrimary)) {
        parsed[0].isPrimary = true;
      }
      return parsed;
    })(),
    savingsAccount: (() => {
      const sa = raw.savingsAccount as Partial<BankSavingsAccount> | undefined;
      if (!sa || typeof sa !== 'object' || !sa.opened || !sa.bankId) return undefined;
      return {
        opened: true,
        bankId: String(sa.bankId),
        bankName: typeof sa.bankName === 'string' && sa.bankName ? sa.bankName : 'Banco Comercial',
        branchCode: typeof sa.branchCode === 'string' ? sa.branchCode : undefined,
        accountNumber:
          typeof sa.accountNumber === 'string' && sa.accountNumber
            ? sa.accountNumber
            : generateAccountDigits(`${id}_${sa.bankId}_poup`),
        balanceGBP:
          typeof sa.balanceGBP === 'number' && Number.isFinite(sa.balanceGBP)
            ? Math.max(0, sa.balanceGBP)
            : 0,
        totalYieldGBP:
          typeof sa.totalYieldGBP === 'number' && Number.isFinite(sa.totalYieldGBP)
            ? Math.max(0, sa.totalYieldGBP)
            : 0,
        interestRatePct:
          typeof sa.interestRatePct === 'number' && Number.isFinite(sa.interestRatePct)
            ? sa.interestRatePct
            : 4.0,
        openedAt: typeof sa.openedAt === 'number' && sa.openedAt > 0 ? sa.openedAt : createdAt,
        lastYieldAt:
          typeof sa.lastYieldAt === 'number' && sa.lastYieldAt > 0
            ? sa.lastYieldAt
            : typeof sa.openedAt === 'number' && sa.openedAt > 0
            ? sa.openedAt
            : createdAt,
        lastYieldAmountGBP:
          typeof sa.lastYieldAmountGBP === 'number' && Number.isFinite(sa.lastYieldAmountGBP)
            ? sa.lastYieldAmountGBP
            : undefined,
      };
    })(),
    instantKeys: Array.isArray(raw.instantKeys)
      ? (raw.instantKeys as BankInstantKey[]).filter(
          (k) =>
            Boolean(k) &&
            typeof k.id === 'string' &&
            (k.type === 'handle' || k.type === 'citizen_id' || k.type === 'random') &&
            typeof k.value === 'string' &&
            k.value.trim().length > 0
        )
      : [],
    balanceGBP: parsedBalance,
    savingsGBP: typeof raw.savingsGBP === 'number' ? raw.savingsGBP : 0,
    loanGBP: typeof raw.loanGBP === 'number' ? raw.loanGBP : 0,
    creditScore: typeof raw.creditScore === 'number' ? raw.creditScore : 720,
    popularity: typeof raw.popularity === 'number' ? raw.popularity : 50,
    approvedBar: Boolean(raw.approvedBar),
    barApprovedAt:
      typeof raw.barApprovedAt === 'number' && raw.barApprovedAt > 0
        ? raw.barApprovedAt
        : raw.barApprovedAt
        ? tsToMillis(raw.barApprovedAt, 0) || undefined
        : undefined,
    barLicenseSignedBy:
      typeof raw.barLicenseSignedBy === 'string' && raw.barLicenseSignedBy.trim()
        ? raw.barLicenseSignedBy.trim()
        : undefined,
    barLicenseSignedById:
      typeof raw.barLicenseSignedById === 'string' && raw.barLicenseSignedById.trim()
        ? raw.barLicenseSignedById.trim()
        : undefined,
    barLicenseSignedAt:
      typeof raw.barLicenseSignedAt === 'number' && raw.barLicenseSignedAt > 0
        ? raw.barLicenseSignedAt
        : raw.barLicenseSignedAt
        ? tsToMillis(raw.barLicenseSignedAt, 0) || undefined
        : undefined,
    coursesCompleted: Array.isArray(raw.coursesCompleted) ? (raw.coursesCompleted as string[]) : [],
    universityDegree: typeof raw.universityDegree === 'string' ? raw.universityDegree : '',
    universityDiplomas: Array.isArray(raw.universityDiplomas) ? (raw.universityDiplomas as Citizen['universityDiplomas']) : [],
    ownedProperties: Array.isArray(raw.ownedProperties) ? (raw.ownedProperties as string[]) : [],
    residencePropertyId: typeof raw.residencePropertyId === 'string' && raw.residencePropertyId ? raw.residencePropertyId : undefined,
    residencePropertyName: typeof raw.residencePropertyName === 'string' && raw.residencePropertyName ? raw.residencePropertyName : undefined,
    lastRentDay: typeof raw.lastRentDay === 'number' ? raw.lastRentDay : 0,
    lastDailyIncomeAt:
      typeof raw.lastDailyIncomeAt === 'number' && !Number.isNaN(raw.lastDailyIncomeAt)
        ? raw.lastDailyIncomeAt
        : 0,
    commercialBonusClaimed: Boolean(raw.commercialBonusClaimed),
    ultimoAcesso:
      raw.ultimoAcesso !== undefined && raw.ultimoAcesso !== null && raw.ultimoAcesso !== 0
        ? tsToMillis(raw.ultimoAcesso, 0) || undefined
        : undefined,
    isOnline:
      typeof raw.is_online === 'boolean'
        ? raw.is_online
        : typeof raw.isOnline === 'boolean'
        ? raw.isOnline
        : undefined,
    lastSeen: (() => {
      const rawLs = raw.last_seen ?? raw.lastSeen ?? raw.ultimoAcesso;
      if (rawLs !== undefined && rawLs !== null && rawLs !== 0) {
        return tsToMillis(rawLs, 0) || undefined;
      }
      return undefined;
    })(),
    suspended: parseStrictBool(raw.suspended) || parseStrictBool(raw.suspenso),
    suspenso:
      raw.suspenso !== undefined
        ? parseStrictBool(raw.suspenso)
        : parseStrictBool(raw.suspended),
    motivoSuspensao: typeof raw.motivoSuspensao === 'string' ? raw.motivoSuspensao : '',
    suspensoAte: (() => {
      const v = raw.suspensoAte;
      if (v === undefined || v === null || v === 0) return undefined;
      return tsToMillis(v, 0) || undefined;
    })(),
    suspensoDias: typeof raw.suspensoDias === 'number' && raw.suspensoDias > 0 ? raw.suspensoDias : undefined,
    familySurname: typeof raw.familySurname === 'string' ? raw.familySurname : '',
    maritalStatus: (raw.maritalStatus as Citizen['maritalStatus']) || 'solteiro',
    spouseId: typeof raw.spouseId === 'string' && raw.spouseId ? raw.spouseId : null,
    spouseName: typeof raw.spouseName === 'string' && raw.spouseName ? raw.spouseName : null,
    familyLinks: Array.isArray(raw.familyLinks) ? (raw.familyLinks as Citizen['familyLinks']) : [],
    marriageProposals: Array.isArray(raw.marriageProposals) ? (raw.marriageProposals as Citizen['marriageProposals']) : [],
    siblingRequests: Array.isArray(raw.siblingRequests) ? (raw.siblingRequests as Citizen['siblingRequests']) : [],
    imprisoned: parseStrictBool(raw.imprisoned) || parseStrictBool(raw.preso),
    preso:
      raw.preso !== undefined
        ? parseStrictBool(raw.preso)
        : parseStrictBool(raw.imprisoned),
    motivoPrisao: typeof raw.motivoPrisao === 'string' ? raw.motivoPrisao : typeof raw.prisonReason === 'string' ? raw.prisonReason : '',
    presoAte: (() => {
      const v = raw.presoAte;
      if (v === undefined || v === null || v === 0) return undefined;
      return tsToMillis(v, 0) || undefined;
    })(),
    prisonReason: typeof raw.prisonReason === 'string' ? raw.prisonReason : typeof raw.motivoPrisao === 'string' ? raw.motivoPrisao : '',
    prisonUntilDay: typeof raw.prisonUntilDay === 'number' && raw.prisonUntilDay > 0 ? raw.prisonUntilDay : undefined,
    prisonOrderedBy: typeof raw.prisonOrderedBy === 'string' ? raw.prisonOrderedBy : '',
    lordsMandateCycle: typeof raw.lordsMandateCycle === 'number' && raw.lordsMandateCycle > 0 ? raw.lordsMandateCycle : undefined,
    ...(raw.credit_7000_applied_v1 === true ? { credit_7000_applied_v1: true } : {}),
    createdAt,
    updatedAt: tsToMillis(raw.updatedAtMs ?? raw.updatedAt),
  } as Citizen;
}

export function citizenToFirestoreDoc(c: Citizen, serverTimestampVal: unknown): Record<string, unknown> {
  const statusPt = c.isRoyalty ? 'aprovado' : mapStatusEnToPt(c.approvalStatus);
  const approvalStatus = c.isRoyalty ? 'approved' : mapStatusPtToEn(statusPt, c.approvalStatus);
  return sanitizeFirestorePayload({
    userId: c.userId,
    uid: c.uid || c.userId,
    nome: c.politicalName,
    politicalName: c.politicalName,
    gender: normalizeGender(c.gender),
    ukIdNumber: c.ukIdNumber || '',
    handle: c.handle || '',
    email: (c.email || '').trim().toLowerCase(),
    partido: c.party,
    party: c.party,
    nation: c.nation,
    constituency: c.constituency || 'Westminster & Londres',
    originalNation: c.originalNation || c.nation,
    originalConstituency: c.originalConstituency || c.constituency || 'Westminster & Londres',
    avatar: c.avatar || 'user',
    avatarUrl: c.avatarUrl || '',
    coverUrl: c.coverUrl || '',
    coverPosition: c.coverPosition || 'top',
    slogan: c.slogan || '',
    bio: c.bio || '',
    royalTitle: c.royalTitle || '',
    royalHouseRole: c.royalHouseRole || '',
    roleBadge: c.roleBadge || 'Cidadão Eleitor',
    verified: Boolean(c.verified),
    isRoyalty: Boolean(c.isRoyalty),
    isRoyalMember: Boolean(c.isRoyalMember),
    status: statusPt,
    approvalStatus,
    followingIds: c.followingIds || [],
    pinnedPostId: c.pinnedPostId || '',
    brokerageId: c.brokerageId || '',
    bankId: c.bankId || '',
    bankName: c.bankName || '',
    bankAccountNumber: c.bankAccountNumber || '',
    bankAccounts: c.bankAccounts || [],
    savingsAccount: c.savingsAccount || null,
    instantKeys: c.instantKeys || [],
    balanceGBP: c.balanceGBP,
    savingsGBP: c.savingsGBP,
    loanGBP: c.loanGBP,
    creditScore: c.creditScore,
    popularity: c.popularity,
    approvedBar: Boolean(c.approvedBar),
    ...(typeof c.barApprovedAt === 'number' && c.barApprovedAt > 0 ? { barApprovedAt: c.barApprovedAt } : {}),
    barLicenseSignedBy: c.barLicenseSignedBy || '',
    barLicenseSignedById: c.barLicenseSignedById || '',
    ...(typeof c.barLicenseSignedAt === 'number' && c.barLicenseSignedAt > 0
      ? { barLicenseSignedAt: c.barLicenseSignedAt }
      : {}),
    coursesCompleted: c.coursesCompleted || [],
    universityDegree: c.universityDegree || '',
    universityDiplomas: c.universityDiplomas || [],
    ownedProperties: c.ownedProperties || [],
    residencePropertyId: c.residencePropertyId || '',
    residencePropertyName: c.residencePropertyName || '',
    lastRentDay: c.lastRentDay || 0,
    lastDailyIncomeAt: c.lastDailyIncomeAt || 0,
    commercialBonusClaimed: Boolean(c.commercialBonusClaimed),
    ...(typeof c.ultimoAcesso === 'number' && c.ultimoAcesso > 0 ? { ultimoAcesso: c.ultimoAcesso } : {}),
    ...(typeof c.isOnline === 'boolean' ? { is_online: c.isOnline, isOnline: c.isOnline } : {}),
    ...(typeof c.lastSeen === 'number' && c.lastSeen > 0 ? { last_seen: c.lastSeen, lastSeen: c.lastSeen } : {}),
    suspended: Boolean(c.suspended || c.suspenso),
    suspenso: Boolean(c.suspenso ?? c.suspended),
    motivoSuspensao: c.motivoSuspensao || '',
    suspensoAte: c.suspensoAte ?? 0,
    suspensoDias: c.suspensoDias ?? 0,
    familySurname: c.familySurname || '',
    maritalStatus: c.maritalStatus || 'solteiro',
    spouseId: c.spouseId || null,
    spouseName: c.spouseName || null,
    familyLinks: c.familyLinks || [],
    marriageProposals: c.marriageProposals || [],
    siblingRequests: c.siblingRequests || [],
    imprisoned: Boolean(c.imprisoned || c.preso),
    preso: Boolean(c.preso ?? c.imprisoned),
    motivoPrisao: c.motivoPrisao || c.prisonReason || '',
    presoAte: c.presoAte ?? 0,
    prisonReason: c.prisonReason || c.motivoPrisao || '',
    prisonUntilDay: c.prisonUntilDay ?? 0,
    prisonOrderedBy: c.prisonOrderedBy || '',
    lordsMandateCycle: c.lordsMandateCycle ?? 0,
    createdAtMs: c.createdAt || Date.now(),
    updatedAtMs: Date.now(),
    createdAt: serverTimestampVal,
    updatedAt: serverTimestampVal,
  });
}

export function defaultLotteryState(): LotteryState {
  return {
    editionId: 'ano_novo_2027',
    editionTitle: 'EDIÇÃO ESPECIAL DE ANO NOVO 2027',
    badgeLabel: 'Bilhete Especial Ano Novo',
    mode: 'new_year_2027',
    status: 'open',
    firstPrizeGBP: 1_000_000,
    secondPrizeGBP: 500_000,
    ticketPriceGBP: 0,
    isFree: true,
    drawDateLabel: 'Hoje, 01/01 às 21:58 Londres',
    maxTicketsPerMandate: 1,
    mandateCycle: 1,
    sealed: true,
    allowCustomNumbers: false,
    totalTicketsIssued: 0,
    nextSequence: 1,
    history: [],
  };
}

export function defaultWorldState(): WorldState {
  return {
    epoch: 1,
    day: 1,
    cycle: 1,
    monarchName: 'Casa Real do Reino Unido',
    crownSpeech: 'Meu Governo priorizará a estabilidade da Libra Esterlina, o equilíbrio orçamentário e a plena participação dos eleitores na Câmara dos Comuns, na Casa dos Lordes e nas Regiões.',
    treasuryBalance: 850_000_000,
    bankRate: 4.75,
    gdpGrowth: 1.8,
    inflation: 2.3,
    unemployment: 4.1,
    publicDebtPct: 96.4,
    lotteryJackpotGBP: 1_000_000,
    lotteryDirectorId: null,
    lotteryDirectorName: null,
    lotteryDirectorSalaryGBP: 3500,
    lotteryState: defaultLotteryState(),
    companyFoundationFeeGBP: 5000,
    parliamentDissolved: false,
    pmUserId: null,
    pmName: null,
    deputyPmUserId: null,
    deputyPmName: null,
    pmNomination: null,
    speakerCommonsUserId: null,
    speakerCommonsName: null,
    viceSpeakerCommonsUserId: null,
    viceSpeakerCommonsName: null,
    lordSpeakerUserId: null,
    lordSpeakerName: null,
    viceLordSpeakerUserId: null,
    viceLordSpeakerName: null,
    supremeCourtPresidentId: null,
    supremeCourtPresidentName: null,
    supremeCourtVicePresidentId: null,
    supremeCourtVicePresidentName: null,
    centralBankGovernorId: null,
    centralBankGovernorName: null,
    centralBankViceGovernorId: null,
    centralBankViceGovernorName: null,
    cpsPresidentId: null,
    cpsPresidentName: null,
    cpsVicePresidentId: null,
    cpsVicePresidentName: null,
    scotlandYardPresidentId: null,
    scotlandYardPresidentName: null,
    scotlandYardVicePresidentId: null,
    scotlandYardVicePresidentName: null,
    electoralCommissionPresidentId: null,
    electoralCommissionPresidentName: null,
    electoralCommissionVicePresidentId: null,
    electoralCommissionVicePresidentName: null,
    auditOfficePresidentId: null,
    auditOfficePresidentName: null,
    auditOfficeVicePresidentId: null,
    auditOfficeVicePresidentName: null,
    barPresidentId: null,
    barPresidentName: null,
    barVicePresidentId: null,
    barVicePresidentName: null,
    cabinet: {},
    commonsSeats: [],
    lordsSeats: [],
    devolvedSeats: { england: [], scotland: [], wales: [], northern_ireland: [] },
    supremeCourt: [],
    cps: [],
    scotlandYard: [],
    auditOffice: [],
    electoralCommission: [],
    monetaryCommittee: [],
    notaryHeadId: null,
    notaryHeadName: null,
    notaryStaff: [],
    notaryFees: getNotaryFees(),
    organApplicants: {
      supremeCourt: [],
      cps: [],
      scotlandYard: [],
      auditOffice: [],
      electoralCommission: [],
      monetaryCommittee: [],
    },
    sabatinas: [],
    nations: {
      england: { firstMinisterId: null, firstMinisterName: null, treasuryBalance: 250_000_000, taxRate: 20 },
      scotland: {
        firstMinisterId: null,
        firstMinisterName: null,
        presidingOfficerId: null,
        presidingOfficerName: null,
        speakerElection: null,
        treasuryBalance: 120_000_000,
        taxRate: 21,
        cabinet: {},
        departmentActions: [],
        budgets: [],
        summons: [],
        committees: [],
        noConfidenceMotions: [],
      },
      wales: {
        firstMinisterId: null,
        firstMinisterName: null,
        presidingOfficerId: null,
        presidingOfficerName: null,
        speakerElection: null,
        treasuryBalance: 85_000_000,
        taxRate: 20,
        cabinet: {},
        departmentActions: [],
        budgets: [],
        summons: [],
        committees: [],
        noConfidenceMotions: [],
      },
      northern_ireland: {
        firstMinisterId: null,
        firstMinisterName: null,
        presidingOfficerId: null,
        presidingOfficerName: null,
        speakerElection: null,
        treasuryBalance: 75_000_000,
        taxRate: 19,
        cabinet: {},
        departmentActions: [],
        budgets: [],
        summons: [],
        committees: [],
        noConfidenceMotions: [],
      },
    },
    decrees: [],
    tenders: [],
    marketFacts: [],
    budgets: [],
    legislativeSessions: [],
    sessionMinutes: [],
    minutas: [],
    centralBankMinutes: [],
    cpsComplaints: [],
    electoralComplaints: [],
    policeInquiries: [],
    auditReports: [],
    accountabilityReports: [],
    barEthicsCases: [],
    barNotes: [],
    parties: {
      LAB: { code: 'LAB', alliances: [] },
      CON: { code: 'CON', alliances: [] },
      LD: { code: 'LD', alliances: [] },
      SNP: { code: 'SNP', alliances: [] },
      PC: { code: 'PC', alliances: [] },
      REF: { code: 'REF', alliances: [] },
      GRN: { code: 'GRN', alliances: [] },
      DUP: { code: 'DUP', alliances: [] },
      SF: { code: 'SF', alliances: [] },
    },
    hungParliament: null,
    christmasMode: true,
    mandateDurations: { ...DEFAULT_MANDATE_DURATIONS },
    officeMandates: {},
    fictionalPeople: [],
    updatedAt: Date.now(),
  };
}

interface FirestoreLiveSlices {
  mundoEstado: Record<string, unknown> | null;
  cargos: Record<string, unknown> | null;
  jogadores: Map<string, Citizen>;
  citizensLegacy?: Map<string, Citizen>;
  legacyMediaHealTargets?: Map<string, { docId: string; avatarUrl?: string; coverUrl?: string }>;
  eleicoes: Map<string, Election>;
  candidatos: Map<string, ElectionCandidate & { electionId: string }>;
  votos: Map<string, { kind: 'lei' | 'eleicao'; targetId: string; userId: string; candidateId?: string; choice?: string; houseId?: string; round?: number; nation?: NationId }>;
  leis: Map<string, Bill>;
  noticias: Map<string, GazetteEntry>;
  posts: Map<string, AgoraPost>;
  mensagens: Map<string, ChatMessage>;
  extras: Map<string, unknown>;
}

let liveSnapshotCache: GameSnapshot | null = null;

export function getLatestFirestoreSnapshot(): GameSnapshot | null {
  return liveSnapshotCache;
}

export function updateLiveSnapshotCache(next: GameSnapshot): void {
  liveSnapshotCache = next;
}

export function patchLiveElectionInCache(updated: Election): void {
  if (!liveSnapshotCache) return;
  const existing = liveSnapshotCache.elections || [];
  const exists = existing.some((e) => e.id === updated.id);
  liveSnapshotCache = {
    ...liveSnapshotCache,
    elections: exists
      ? existing.map((e) => (e.id === updated.id ? { ...e, ...updated } : e))
      : [updated, ...existing],
  };
}

function normalizeElectionDateField(val: unknown): string {
  if (typeof val === 'string') return val.trim();
  if (val && typeof val === 'object' && 'toMillis' in val && typeof (val as { toMillis?: unknown }).toMillis === 'function') {
    try {
      const ms = (val as { toMillis: () => number }).toMillis();
      return toDatetimeLocalInputValue(new Date(ms).toISOString());
    } catch {
      return '';
    }
  }
  return '';
}

export function docToElection(id: string, raw: Record<string, unknown>): Election {
  const rawOffice = String(raw.office || '');
  const rawSeats = Number(raw.seatsCount || 1);
  const rawTitle = String(raw.title || '')
    .replace(/Casa dos Comuns/gi, 'Câmara dos Comuns')
    .replace(/Câmara dos Lordes\s*\(\s*Casa Alta\s*\)/gi, 'Casa dos Lordes')
    .replace(/Casa dos Lordes\s*\(\s*Casa Alta\s*\)/gi, 'Casa dos Lordes')
    .replace(/Câmara dos Lordes/gi, 'Casa dos Lordes')
    .replace(/\(\s*(?:11|9)\s*(?:Assentos?|Cadeiras?)\s*\)/gi, '')
    .replace(/\s{2,}/g, ' ')
    .trim();
  const normalizedSeats =
    rawOffice === 'commons_mps' || rawOffice === 'lords_peers' || rawSeats === 11 || rawSeats === 9
      ? 7
      : rawSeats;

  const nestedSchedule =
    raw.schedule && typeof raw.schedule === 'object'
      ? (raw.schedule as Record<string, unknown>)
      : undefined;

  const pickDate = (field: string): string => {
    if (raw[field] !== undefined && raw[field] !== null) {
      return normalizeElectionDateField(raw[field]);
    }
    if (nestedSchedule && nestedSchedule[field] !== undefined && nestedSchedule[field] !== null) {
      return normalizeElectionDateField(nestedSchedule[field]);
    }
    return '';
  };

  return {
    ...(raw as unknown as Election),
    id,
    title: rawTitle || String(raw.title || ''),
    seatsCount: normalizedSeats,
    candidacyStart: pickDate('candidacyStart'),
    candidacyEnd: pickDate('candidacyEnd'),
    judgmentStart: pickDate('judgmentStart'),
    judgmentEnd: pickDate('judgmentEnd'),
    campaignStart: pickDate('campaignStart'),
    campaignEnd: pickDate('campaignEnd'),
    votingStart: pickDate('votingStart'),
    votingEnd: pickDate('votingEnd'),
    createdAt: tsToMillis(raw.createdAtMs ?? raw.createdAt),
    updatedAt: tsToMillis(raw.updatedAtMs ?? raw.updatedAt),
  };
}

function sanitizeCabinet(rawCab?: WorldState['cabinet']): NonNullable<WorldState['cabinet']> {
  const allowed = new Set(['treasury', 'home', 'justice', 'education', 'trade']);
  const next: NonNullable<WorldState['cabinet']> = {};
  for (const [k, v] of Object.entries(rawCab || {})) {
    if (!allowed.has(k)) continue;
    if (v && v.userId) next[k] = v;
  }
  return next;
}

function splitWorldAndCargos(world: WorldState, adminMeta?: { adminClaimed: boolean; adminUserId?: string; adminEmail?: string }) {
  const cargosDoc = {
    pmUserId: world.pmUserId || null,
    pmName: world.pmName || null,
    deputyPmUserId: world.deputyPmUserId || null,
    deputyPmName: world.deputyPmName || null,
    pmNomination: world.pmNomination ?? null,
    speakerCommonsUserId: world.speakerCommonsUserId || null,
    speakerCommonsName: world.speakerCommonsName || null,
    viceSpeakerCommonsUserId: world.viceSpeakerCommonsUserId || null,
    viceSpeakerCommonsName: world.viceSpeakerCommonsName || null,
    lordSpeakerUserId: world.lordSpeakerUserId || null,
    lordSpeakerName: world.lordSpeakerName || null,
    viceLordSpeakerUserId: world.viceLordSpeakerUserId || null,
    viceLordSpeakerName: world.viceLordSpeakerName || null,
    supremeCourtPresidentId: world.supremeCourtPresidentId || null,
    supremeCourtPresidentName: world.supremeCourtPresidentName || null,
    supremeCourtVicePresidentId: world.supremeCourtVicePresidentId || null,
    supremeCourtVicePresidentName: world.supremeCourtVicePresidentName || null,
    centralBankGovernorId: world.centralBankGovernorId || null,
    centralBankGovernorName: world.centralBankGovernorName || null,
    centralBankViceGovernorId: world.centralBankViceGovernorId || null,
    centralBankViceGovernorName: world.centralBankViceGovernorName || null,
    cpsPresidentId: world.cpsPresidentId || null,
    cpsPresidentName: world.cpsPresidentName || null,
    cpsVicePresidentId: world.cpsVicePresidentId || null,
    cpsVicePresidentName: world.cpsVicePresidentName || null,
    scotlandYardPresidentId: world.scotlandYardPresidentId || null,
    scotlandYardPresidentName: world.scotlandYardPresidentName || null,
    scotlandYardVicePresidentId: world.scotlandYardVicePresidentId || null,
    scotlandYardVicePresidentName: world.scotlandYardVicePresidentName || null,
    electoralCommissionPresidentId: world.electoralCommissionPresidentId || null,
    electoralCommissionPresidentName: world.electoralCommissionPresidentName || null,
    electoralCommissionVicePresidentId: world.electoralCommissionVicePresidentId || null,
    electoralCommissionVicePresidentName: world.electoralCommissionVicePresidentName || null,
    auditOfficePresidentId: world.auditOfficePresidentId || null,
    auditOfficePresidentName: world.auditOfficePresidentName || null,
    auditOfficeVicePresidentId: world.auditOfficeVicePresidentId || null,
    auditOfficeVicePresidentName: world.auditOfficeVicePresidentName || null,
    barPresidentId: world.barPresidentId || null,
    barPresidentName: world.barPresidentName || null,
    barVicePresidentId: world.barVicePresidentId || null,
    barVicePresidentName: world.barVicePresidentName || null,
    lotteryDirectorId: world.lotteryDirectorId || null,
    lotteryDirectorName: world.lotteryDirectorName || null,
    lotteryDirectorSalaryGBP: world.lotteryDirectorSalaryGBP ?? 3500,
    cabinet: sanitizeCabinet(world.cabinet),
    commonsSeats: world.commonsSeats || [],
    lordsSeats: world.lordsSeats || [],
    devolvedSeats: world.devolvedSeats || { england: [], scotland: [], wales: [], northern_ireland: [] },
    supremeCourt: world.supremeCourt || [],
    supremeCourtIds: Array.from(
      new Set(
        [
          world.supremeCourtPresidentId,
          world.supremeCourtVicePresidentId,
          ...(world.supremeCourt || []).map((m) => m.userId),
        ].filter((id): id is string => Boolean(id && id.trim()))
      )
    ),
    cps: world.cps || [],
    scotlandYard: world.scotlandYard || [],
    scotlandYardIds: Array.from(
      new Set(
        [
          world.scotlandYardPresidentId,
          world.scotlandYardVicePresidentId,
          ...(world.scotlandYard || []).map((m) => m.userId),
        ].filter((id): id is string => Boolean(id && id.trim()))
      )
    ),
    auditOffice: world.auditOffice || [],
    electoralCommission: world.electoralCommission || [],
    electoralCommissionIds: Array.from(
      new Set(
        [
          world.electoralCommissionPresidentId,
          world.electoralCommissionVicePresidentId,
          ...(world.electoralCommission || []).map((m) => m.userId),
        ].filter((id): id is string => Boolean(id && id.trim()))
      )
    ),
    monetaryCommittee: world.monetaryCommittee || [],
    notaryHeadId: world.notaryHeadId || null,
    notaryHeadName: world.notaryHeadName || null,
    notaryStaff: world.notaryStaff || [],
    organApplicants: world.organApplicants || {},
    sabatinas: world.sabatinas || [],
    updatedAtMs: Date.now(),
  };

  const mundoDoc = {
    epoch: world.epoch || 1,
    day: world.day || 1,
    cycle: world.cycle || 1,
    monarchName: world.monarchName || 'Casa Real do Reino Unido',
    crownSpeech: world.crownSpeech || '',
    treasuryBalance: world.treasuryBalance ?? 850_000_000,
    bankRate: world.bankRate ?? 4.75,
    gdpGrowth: world.gdpGrowth ?? 1.8,
    inflation: world.inflation ?? 2.3,
    unemployment: world.unemployment ?? 4.1,
    publicDebtPct: world.publicDebtPct ?? 96.4,
    lotteryJackpotGBP: world.lotteryJackpotGBP ?? 1_000_000,
    lotteryState: world.lotteryState || defaultLotteryState(),
    companyFoundationFeeGBP: world.companyFoundationFeeGBP ?? 5000,
    notaryFees: getNotaryFees(world.notaryFees),
    parliamentDissolved: Boolean(world.parliamentDissolved),
    nations: world.nations || defaultWorldState().nations,
    decrees: world.decrees || [],
    tenders: world.tenders || [],
    marketFacts: world.marketFacts || [],
    budgets: world.budgets || [],
    legislativeSessions: world.legislativeSessions || [],
    sessionMinutes: world.sessionMinutes || [],
    minutas: world.minutas || [],
    centralBankMinutes: world.centralBankMinutes || [],
    cpsComplaints: world.cpsComplaints || [],
    electoralComplaints: world.electoralComplaints || [],
    policeInquiries: world.policeInquiries || [],
    auditReports: world.auditReports || [],
    accountabilityReports: world.accountabilityReports || [],
    barEthicsCases: world.barEthicsCases || [],
    barNotes: world.barNotes || [],
    parties: world.parties || defaultWorldState().parties,
    hungParliament: world.hungParliament ?? null,
    pmSuccessionCooldownUntil: world.pmSuccessionCooldownUntil ?? 0,
    commonsNoConfidence: world.commonsNoConfidence ?? null,
    commonsNoConfidenceHistory: Array.isArray(world.commonsNoConfidenceHistory)
      ? world.commonsNoConfidenceHistory
      : [],
    governmentFormation: world.governmentFormation ?? null,
    christmasMode: world.christmasMode !== undefined ? Boolean(world.christmasMode) : true,
    mandateDurations: getMandateDurations(world.mandateDurations),
    officeMandates: world.officeMandates || {},
    ministerialAppointments: Array.isArray(world.ministerialAppointments)
      ? world.ministerialAppointments
      : [],
    fictionalPeople: Array.isArray(world.fictionalPeople) ? world.fictionalPeople : [],
    adminClaimed: adminMeta?.adminClaimed ?? true,
    adminUserId: adminMeta?.adminUserId || '',
    adminEmail: adminMeta?.adminEmail || '',
    updatedAtMs: Date.now(),
  };

  return { cargosDoc, mundoDoc };
}

export async function seedFirestoreFromSnapshot(snapshot: GameSnapshot, adminEmail?: string): Promise<void> {
  const bundle = getFirebaseBundle();
  if (!bundle) throw new Error('Firebase não conectado.');
  const { firestoreMod, db } = bundle;
  const { doc, getDoc, writeBatch, serverTimestamp } = firestoreMod;

  try {
    const mundoRef = doc(db, 'mundo_estado', 'reino_unido');
    const existingMundo = await getDoc(mundoRef);

    const batch = writeBatch(db);
    const ts = serverTimestamp();

    if (!existingMundo.exists()) {
      const world = snapshot.world || defaultWorldState();
      const adminCitizen = (snapshot.citizens || []).find((c) => c.isRoyalty) || (snapshot.currentUser?.isRoyalty ? snapshot.currentUser : undefined);
      const { cargosDoc, mundoDoc } = splitWorldAndCargos(world, {
        adminClaimed: Boolean(snapshot.adminClaimed || adminCitizen),
        adminUserId: adminCitizen?.userId || '',
        adminEmail: (adminCitizen?.email || adminEmail || '').toLowerCase(),
      });

      batch.set(mundoRef, { ...mundoDoc, updatedAt: ts });
      batch.set(doc(db, 'cargos', 'westminster'), { ...cargosDoc, updatedAt: ts });

      // Blindagem: nunca sobrescrever documentos já existentes (partidos ou jogadores)
      for (const p of UK_PARTIES) {
        const pRef = doc(db, 'partidos', p.code);
        const pSnap = await getDoc(pRef).catch(() => null);
        if (!pSnap?.exists()) {
          batch.set(pRef, {
            code: p.code,
            name: p.name,
            shortName: p.shortName,
            color: p.color,
            ideology: p.ideology,
            membersCount: (snapshot.citizens || []).filter((c) => c.party === p.code).length,
            updatedAt: ts,
          }, { merge: true });
        }
      }

      // Seed jogadores apenas se o documento ainda NÃO existir (modo 100% não-destrutivo)
      for (const c of snapshot.citizens || []) {
        const cRef = doc(db, 'jogadores', c.userId);
        const cSnap = await getDoc(cRef).catch(() => null);
        if (!cSnap?.exists()) {
          batch.set(cRef, citizenToFirestoreDoc(c, ts), { merge: true });
        }
      }

      // Seed leis
      for (const b of snapshot.bills || []) {
        batch.set(doc(db, 'leis', b.id), {
          ...b,
          createdAtMs: b.createdAt || Date.now(),
          updatedAtMs: b.updatedAt || Date.now(),
          createdAt: ts,
          updatedAt: ts,
        }, { merge: true });
      }

      // Seed eleicoes & candidatos
      for (const el of snapshot.elections || []) {
        batch.set(doc(db, 'eleicoes', el.id), {
          ...el,
          candidates: el.candidates || [],
          createdAtMs: el.createdAt || Date.now(),
          updatedAtMs: el.updatedAt || Date.now(),
          createdAt: ts,
          updatedAt: ts,
        }, { merge: true });
        for (const cand of el.candidates || []) {
          batch.set(doc(db, 'candidatos', `${el.id}__${cand.userId}`), {
            ...cand,
            electionId: el.id,
            createdAtMs: cand.createdAt || Date.now(),
            createdAt: ts,
          }, { merge: true });
        }
      }

      // Seed noticias (Gazette)
      for (const g of snapshot.gazette || []) {
        batch.set(doc(db, 'noticias', g.id), {
          ...g,
          createdAtMs: g.createdAt || Date.now(),
          createdAt: ts,
        }, { merge: true });
      }

      // Seed posts (Rede Britânia)
      for (const post of snapshot.posts || []) {
        batch.set(doc(db, 'posts', post.id), {
          ...post,
          createdAtMs: post.createdAt || Date.now(),
          createdAt: ts,
        }, { merge: true });
      }

      // Seed mensagens
      for (const [channelId, msgs] of Object.entries(snapshot.chats || {})) {
        for (const m of msgs || []) {
          batch.set(doc(db, 'mensagens', m.id), {
            ...m,
            channelId,
            createdAtMs: m.createdAt || Date.now(),
            createdAt: ts,
          }, { merge: true });
        }
      }

      // Seed extras
      const extrasMap: Record<string, unknown> = {
        cpis: { items: snapshot.cpis || [] },
        courtCases: { items: snapshot.courtCases || [] },
        companies: { items: snapshot.companies || [] },
        transactions: { items: snapshot.transactions || [] },
        notaryDocs: { items: snapshot.notaryDocs || [] },
        propertyRentals: { items: snapshot.propertyRentals || [] },
        approvals: { items: snapshot.approvals || [] },
        polls: { items: snapshot.polls || [] },
        lotteryTickets: { items: snapshot.lotteryTickets || [] },
        christmasClaims: { items: snapshot.claims || [] },
        notifications: { items: snapshot.notifications || [] },
      };
      for (const [k, v] of Object.entries(extrasMap)) {
        batch.set(doc(db, 'extras', k), { ...(v as Record<string, unknown>), updatedAt: ts }, { merge: true });
      }

      await batch.commit();
    } else if (snapshot.currentUser) {
      // Ensure current Admin / user exists in jogadores if not present yet (never overwrite existing doc)
      const myRef = doc(db, 'jogadores', getResolvedPlayerDocId(snapshot.currentUser.userId));
      const mySnap = await getDoc(myRef);
      if (!mySnap.exists()) {
        await firestoreMod.setDoc(myRef, citizenToFirestoreDoc(snapshot.currentUser, ts), { merge: true });
      }
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, 'mundo_estado/reino_unido');
  }
}

function assembleSnapshotFromSlices(
  slices: FirestoreLiveSlices,
  playerUid: string | null
): GameSnapshot {
  const baseWorld = defaultWorldState();
  const m = slices.mundoEstado || {};
  const cg = slices.cargos || {};

  const world: WorldState = {
    ...baseWorld,
    epoch: typeof m.epoch === 'number' ? m.epoch : baseWorld.epoch,
    day: typeof m.day === 'number' ? m.day : baseWorld.day,
    cycle: typeof m.cycle === 'number' ? m.cycle : baseWorld.cycle,
    monarchName: typeof m.monarchName === 'string' ? m.monarchName : baseWorld.monarchName,
    crownSpeech: typeof m.crownSpeech === 'string' ? m.crownSpeech : baseWorld.crownSpeech,
    treasuryBalance: typeof m.treasuryBalance === 'number' ? m.treasuryBalance : baseWorld.treasuryBalance,
    bankRate: typeof m.bankRate === 'number' ? m.bankRate : baseWorld.bankRate,
    gdpGrowth: typeof m.gdpGrowth === 'number' ? m.gdpGrowth : baseWorld.gdpGrowth,
    inflation: typeof m.inflation === 'number' ? m.inflation : baseWorld.inflation,
    unemployment: typeof m.unemployment === 'number' ? m.unemployment : baseWorld.unemployment,
    publicDebtPct: typeof m.publicDebtPct === 'number' ? m.publicDebtPct : baseWorld.publicDebtPct,
    lotteryState: (() => {
      const rawLot = m.lotteryState as Partial<LotteryState> | undefined;
      if (rawLot && typeof rawLot === 'object' && typeof rawLot.editionId === 'string') {
        return {
          ...defaultLotteryState(),
          ...rawLot,
          history: Array.isArray(rawLot.history) ? rawLot.history : [],
        };
      }
      return defaultLotteryState();
    })(),
    lotteryJackpotGBP:
      typeof m.lotteryJackpotGBP === 'number' && (m.lotteryState || m.lotteryJackpotGBP !== 5000)
        ? m.lotteryJackpotGBP
        : baseWorld.lotteryJackpotGBP,
    companyFoundationFeeGBP:
      typeof m.companyFoundationFeeGBP === 'number' && m.companyFoundationFeeGBP !== 500
        ? m.companyFoundationFeeGBP
        : baseWorld.companyFoundationFeeGBP,
    notaryFees: getNotaryFees(m.notaryFees as Partial<WorldState['notaryFees']>),
    parliamentDissolved: Boolean(m.parliamentDissolved),
    nations: (() => {
      const rawNations = (m.nations as WorldState['nations']) || baseWorld.nations!;
      const normDevolved = (id: 'scotland' | 'wales' | 'northern_ireland') => {
        const base = baseWorld.nations![id];
        const raw = rawNations?.[id];
        return {
          ...base,
          ...(raw || {}),
          cabinet: raw?.cabinet && typeof raw.cabinet === 'object' ? raw.cabinet : {},
          departmentActions: Array.isArray(raw?.departmentActions) ? raw.departmentActions : [],
          budgets: Array.isArray(raw?.budgets) ? raw.budgets : [],
          summons: Array.isArray(raw?.summons) ? raw.summons : [],
          committees: Array.isArray(raw?.committees) ? raw.committees : [],
          noConfidenceMotions: Array.isArray(raw?.noConfidenceMotions) ? raw.noConfidenceMotions : [],
        };
      };
      return {
        england: {
          firstMinisterId: rawNations?.england?.firstMinisterId ?? null,
          firstMinisterName: rawNations?.england?.firstMinisterName ?? null,
          treasuryBalance: rawNations?.england?.treasuryBalance ?? baseWorld.nations!.england.treasuryBalance,
          taxRate: rawNations?.england?.taxRate ?? baseWorld.nations!.england.taxRate,
        },
        scotland: normDevolved('scotland'),
        wales: normDevolved('wales'),
        northern_ireland: normDevolved('northern_ireland'),
      };
    })(),
    decrees: Array.isArray(m.decrees) ? (m.decrees as WorldState['decrees']) : [],
    tenders: Array.isArray(m.tenders) ? (m.tenders as WorldState['tenders']) : [],
    marketFacts: Array.isArray(m.marketFacts) ? (m.marketFacts as WorldState['marketFacts']) : [],
    budgets: (Array.isArray(m.budgets) ? (m.budgets as GovernmentBudget[]) : []).filter(
      (b) => !isLegacyPurgedBudget(b)
    ),
    legislativeSessions: Array.isArray(m.legislativeSessions) ? (m.legislativeSessions as LegislativeSession[]) : [],
    sessionMinutes: Array.isArray(m.sessionMinutes) ? (m.sessionMinutes as SessionMinutes[]) : [],
    minutas: Array.isArray(m.minutas) ? (m.minutas as MinisterialMinuta[]) : [],
    centralBankMinutes: Array.isArray(m.centralBankMinutes) ? (m.centralBankMinutes as WorldState['centralBankMinutes']) : [],
    cpsComplaints: Array.isArray(m.cpsComplaints) ? (m.cpsComplaints as WorldState['cpsComplaints']) : [],
    electoralComplaints: Array.isArray(m.electoralComplaints)
      ? (m.electoralComplaints as ElectoralComplaint[])
      : [],
    policeInquiries: Array.isArray(m.policeInquiries) ? (m.policeInquiries as WorldState['policeInquiries']) : [],
    auditReports: (Array.isArray(m.auditReports) ? (m.auditReports as AuditReport[]) : []).filter(
      (r) => !isLegacyPurgedAuditReport(r)
    ),
    accountabilityReports: Array.isArray(m.accountabilityReports)
      ? (m.accountabilityReports as AccountabilityReport[])
      : [],
    barEthicsCases: Array.isArray(m.barEthicsCases) ? (m.barEthicsCases as BarEthicsCase[]) : [],
    barNotes: Array.isArray(m.barNotes) ? (m.barNotes as BarInstitutionalNote[]) : [],
    parties: (m.parties as WorldState['parties']) || baseWorld.parties,
    hungParliament: (m.hungParliament as WorldState['hungParliament']) ?? null,
    pmSuccessionCooldownUntil:
      typeof m.pmSuccessionCooldownUntil === 'number' ? m.pmSuccessionCooldownUntil : 0,
    commonsNoConfidence:
      (m.commonsNoConfidence as WorldState['commonsNoConfidence']) ?? null,
    commonsNoConfidenceHistory: Array.isArray(m.commonsNoConfidenceHistory)
      ? (m.commonsNoConfidenceHistory as WorldState['commonsNoConfidenceHistory'])
      : [],
    governmentFormation:
      (m.governmentFormation as WorldState['governmentFormation']) ?? null,
    christmasMode: m.christmasMode !== undefined ? Boolean(m.christmasMode) : baseWorld.christmasMode,
    mandateDurations: getMandateDurations(m.mandateDurations as WorldState['mandateDurations']),
    officeMandates:
      m.officeMandates && typeof m.officeMandates === 'object'
        ? (m.officeMandates as WorldState['officeMandates'])
        : {},
    ministerialAppointments: Array.isArray(m.ministerialAppointments)
      ? (m.ministerialAppointments as WorldState['ministerialAppointments'])
      : [],
    fictionalPeople: Array.isArray(m.fictionalPeople) ? (m.fictionalPeople as WorldState['fictionalPeople']) : [],
    pmUserId: (cg.pmUserId as string | null) ?? null,
    pmName: (cg.pmName as string | null) ?? null,
    deputyPmUserId: (cg.deputyPmUserId as string | null) ?? null,
    deputyPmName: (cg.deputyPmName as string | null) ?? null,
    pmNomination:
      'pmNomination' in cg
        ? ((cg.pmNomination as WorldState['pmNomination']) ?? null)
        : ((m.pmNomination as WorldState['pmNomination']) ?? null),
    speakerCommonsUserId:
      cg.pmUserId && cg.speakerCommonsUserId === cg.pmUserId
        ? null
        : ((cg.speakerCommonsUserId as string | null) ?? null),
    speakerCommonsName:
      cg.pmUserId && cg.speakerCommonsUserId === cg.pmUserId
        ? null
        : ((cg.speakerCommonsName as string | null) ?? null),
    viceSpeakerCommonsUserId:
      cg.pmUserId && cg.viceSpeakerCommonsUserId === cg.pmUserId
        ? null
        : ((cg.viceSpeakerCommonsUserId as string | null) ?? null),
    viceSpeakerCommonsName:
      cg.pmUserId && cg.viceSpeakerCommonsUserId === cg.pmUserId
        ? null
        : ((cg.viceSpeakerCommonsName as string | null) ?? null),
    lordSpeakerUserId: (cg.lordSpeakerUserId as string | null) ?? null,
    lordSpeakerName: (cg.lordSpeakerName as string | null) ?? null,
    viceLordSpeakerUserId: (cg.viceLordSpeakerUserId as string | null) ?? null,
    viceLordSpeakerName: (cg.viceLordSpeakerName as string | null) ?? null,
    supremeCourtPresidentId: (cg.supremeCourtPresidentId as string | null) ?? null,
    supremeCourtPresidentName: (cg.supremeCourtPresidentName as string | null) ?? null,
    supremeCourtVicePresidentId: (cg.supremeCourtVicePresidentId as string | null) ?? null,
    supremeCourtVicePresidentName: (cg.supremeCourtVicePresidentName as string | null) ?? null,
    centralBankGovernorId: (cg.centralBankGovernorId as string | null) ?? null,
    centralBankGovernorName: (cg.centralBankGovernorName as string | null) ?? null,
    centralBankViceGovernorId: (cg.centralBankViceGovernorId as string | null) ?? null,
    centralBankViceGovernorName: (cg.centralBankViceGovernorName as string | null) ?? null,
    cpsPresidentId: (cg.cpsPresidentId as string | null) ?? null,
    cpsPresidentName: (cg.cpsPresidentName as string | null) ?? null,
    cpsVicePresidentId: (cg.cpsVicePresidentId as string | null) ?? null,
    cpsVicePresidentName: (cg.cpsVicePresidentName as string | null) ?? null,
    scotlandYardPresidentId: (cg.scotlandYardPresidentId as string | null) ?? null,
    scotlandYardPresidentName: (cg.scotlandYardPresidentName as string | null) ?? null,
    scotlandYardVicePresidentId: (cg.scotlandYardVicePresidentId as string | null) ?? null,
    scotlandYardVicePresidentName: (cg.scotlandYardVicePresidentName as string | null) ?? null,
    electoralCommissionPresidentId: (cg.electoralCommissionPresidentId as string | null) ?? null,
    electoralCommissionPresidentName: (cg.electoralCommissionPresidentName as string | null) ?? null,
    electoralCommissionVicePresidentId: (cg.electoralCommissionVicePresidentId as string | null) ?? null,
    electoralCommissionVicePresidentName: (cg.electoralCommissionVicePresidentName as string | null) ?? null,
    auditOfficePresidentId: (cg.auditOfficePresidentId as string | null) ?? null,
    auditOfficePresidentName: (cg.auditOfficePresidentName as string | null) ?? null,
    auditOfficeVicePresidentId: (cg.auditOfficeVicePresidentId as string | null) ?? null,
    auditOfficeVicePresidentName: (cg.auditOfficeVicePresidentName as string | null) ?? null,
    barPresidentId: (cg.barPresidentId as string | null) ?? null,
    barPresidentName: (cg.barPresidentName as string | null) ?? null,
    barVicePresidentId: (cg.barVicePresidentId as string | null) ?? null,
    barVicePresidentName: (cg.barVicePresidentName as string | null) ?? null,
    lotteryDirectorId: (cg.lotteryDirectorId as string | null) ?? null,
    lotteryDirectorName: (cg.lotteryDirectorName as string | null) ?? null,
    lotteryDirectorSalaryGBP:
      typeof cg.lotteryDirectorSalaryGBP === 'number' ? cg.lotteryDirectorSalaryGBP : 3500,
    cabinet: sanitizeCabinet(cg.cabinet as WorldState['cabinet']),
    commonsSeats: Array.isArray(cg.commonsSeats)
      ? (cg.commonsSeats as WorldState['commonsSeats']).filter(
          (s) => !cg.pmUserId || s.userId !== cg.pmUserId
        )
      : [],
    lordsSeats: Array.isArray(cg.lordsSeats) ? (cg.lordsSeats as WorldState['lordsSeats']) : [],
    devolvedSeats: (cg.devolvedSeats as WorldState['devolvedSeats']) || baseWorld.devolvedSeats,
    supremeCourt: Array.isArray(cg.supremeCourt) ? (cg.supremeCourt as WorldState['supremeCourt']) : [],
    cps: Array.isArray(cg.cps) ? (cg.cps as WorldState['cps']) : [],
    scotlandYard: Array.isArray(cg.scotlandYard) ? (cg.scotlandYard as WorldState['scotlandYard']) : [],
    auditOffice: Array.isArray(cg.auditOffice) ? (cg.auditOffice as WorldState['auditOffice']) : [],
    electoralCommission: Array.isArray(cg.electoralCommission) ? (cg.electoralCommission as WorldState['electoralCommission']) : [],
    monetaryCommittee: Array.isArray(cg.monetaryCommittee) ? (cg.monetaryCommittee as WorldState['monetaryCommittee']) : [],
    notaryHeadId: (cg.notaryHeadId as string | null) ?? null,
    notaryHeadName: (cg.notaryHeadName as string | null) ?? null,
    notaryStaff: Array.isArray(cg.notaryStaff) ? (cg.notaryStaff as WorldState['notaryStaff']) : [],
    organApplicants: (cg.organApplicants as WorldState['organApplicants']) || baseWorld.organApplicants,
    sabatinas: Array.isArray(cg.sabatinas) ? (cg.sabatinas as WorldState['sabatinas']) : [],
    updatedAt: tsToMillis(m.updatedAtMs ?? m.updatedAt),
  };

  const hasRemoteBarExams = slices.extras.has('bar_exams');
  const rawBarExamsDoc = slices.extras.get('bar_exams') as { items?: BarExam[] } | undefined;
  const rawBarExamsList = hasRemoteBarExams
    ? Array.isArray(rawBarExamsDoc?.items)
      ? rawBarExamsDoc.items
      : []
    : readLocalBarExamsCache();
  const barExams = rawBarExamsList.filter((ex) => !isLegacyPurgedBarExam(ex));
  if (hasRemoteBarExams) {
    saveLocalBarExamsCache(barExams);
  }
  const passedBarAttemptByUser = new Map<string, number>();
  for (const ex of barExams) {
    for (const att of ex.attempts || []) {
      if (att.passed && att.userId) {
        const prev = passedBarAttemptByUser.get(att.userId);
        const attTime = typeof att.submittedAt === 'number' && att.submittedAt > 0 ? att.submittedAt : Date.now();
        if (!prev || attTime < prev) {
          passedBarAttemptByUser.set(att.userId, attTime);
        }
      }
    }
  }

  const barHealTargets: { userId: string; approvedAt: number }[] = [];
  const activeOfficeIds = collectActiveOfficeUserIds(world);
  const mergedCitizensMap = new Map<string, Citizen>();
  const primaryDocIdByUserId = new Map<string, string>();

  const scoreCitizenCanonical = (c: Citizen): number => {
    let score = 0;
    if (c.isRoyalty) score += 10000;
    if (activeOfficeIds.has(c.userId)) score += 5000;
    if (c.approvalStatus === 'approved') score += 2000;
    if (c.approvalStatus === 'rejected') score -= 5000;
    score += (c.ownedProperties?.length || 0) * 100;
    if (c.approvedBar) score += 80;
    if (c.ukIdNumber && c.ukIdNumber.trim()) score += 60;
    if ((c.balanceGBP || 0) > 0) score += 40;
    if (isValidProfileImageUrl(c.avatarUrl)) score += 30;
    if (isValidProfileImageUrl(c.coverUrl)) score += 20;
    score += (c.universityDiplomas?.length || 0) * 15;
    score += (c.bankAccounts?.length || 0) * 10;
    if (c.bio && c.bio.trim().length > 10 && !c.bio.includes('Cidadão(ã) ativo(a)')) score += 10;
    return score;
  };

  const mergeCitizenPair = (primary: Citizen, secondary: Citizen): Citizen => {
    const pickAvatar = resolveOfficialPortraitUrl(
      `${primary.politicalName || secondary.politicalName || ''} ${primary.familySurname || secondary.familySurname || ''}`.trim(),
      isValidProfileImageUrl(primary.avatarUrl) ? primary.avatarUrl : secondary.avatarUrl || ''
    ) || '';
    const pickCover = isValidProfileImageUrl(primary.coverUrl)
      ? primary.coverUrl
      : secondary.coverUrl || '';
    const mergeUniqueStrings = (a?: string[], b?: string[]): string[] =>
      Array.from(new Set([...(a || []), ...(b || [])].filter(Boolean)));
    const mergeUniqueById = <T extends { id?: string; userId?: string; bankId?: string }>(
      a?: T[],
      b?: T[]
    ): T[] => {
      const out = [...(a || [])];
      for (const item of b || []) {
        const key = item?.id || item?.userId || item?.bankId;
        if (key && !out.some((x) => (x?.id || x?.userId || x?.bankId) === key)) {
          out.push(item);
        }
      }
      return out;
    };
    const nextApproval: Citizen['approvalStatus'] =
      primary.approvalStatus === 'rejected'
        ? 'rejected'
        : primary.approvalStatus === 'approved' || secondary.approvalStatus === 'approved'
        ? 'approved'
        : primary.approvalStatus;
    const earliestCreatedAt =
      primary.createdAt && secondary.createdAt
        ? Math.min(primary.createdAt, secondary.createdAt)
        : primary.createdAt || secondary.createdAt;
    return {
      ...secondary,
      ...primary,
      userId: primary.userId,
      uid: primary.uid || secondary.uid,
      email: primary.email || secondary.email,
      handle: primary.handle || secondary.handle,
      party: primary.party && primary.party !== 'IND' ? primary.party : secondary.party || primary.party,
      avatarUrl: pickAvatar,
      coverUrl: pickCover,
      coverPosition: primary.coverPosition || secondary.coverPosition || 'top',
      bio: primary.bio || secondary.bio || '',
      slogan: primary.slogan || secondary.slogan || '',
      balanceGBP: Math.max(primary.balanceGBP || 0, secondary.balanceGBP || 0),
      savingsGBP: Math.max(primary.savingsGBP || 0, secondary.savingsGBP || 0),
      ukIdNumber: primary.ukIdNumber || secondary.ukIdNumber || '',
      approvedBar: Boolean(primary.approvedBar || secondary.approvedBar),
      isRoyalty: Boolean(primary.isRoyalty || secondary.isRoyalty),
      isRoyalMember: Boolean(primary.isRoyalMember || secondary.isRoyalMember),
      royalTitle: primary.royalTitle || secondary.royalTitle || '',
      royalHouseRole: primary.royalHouseRole || secondary.royalHouseRole || '',
      coursesCompleted: mergeUniqueStrings(primary.coursesCompleted, secondary.coursesCompleted),
      ownedProperties: mergeUniqueStrings(primary.ownedProperties, secondary.ownedProperties),
      followingIds: mergeUniqueStrings(primary.followingIds, secondary.followingIds),
      universityDiplomas: mergeUniqueById(primary.universityDiplomas, secondary.universityDiplomas),
      bankAccounts: mergeUniqueById(primary.bankAccounts, secondary.bankAccounts),
      familyLinks: mergeUniqueById(primary.familyLinks, secondary.familyLinks),
      approvalStatus: nextApproval,
      createdAt: earliestCreatedAt,
    };
  };

  // 1. Mantém todos os documentos de `jogadores` visíveis (incluindo membros de famílias com mesmo sobrenome),
  //    mesclando apenas quando dois registros compartilham exatamente o mesmo `userId`.
  for (const [docId, rawCit] of slices.jogadores.entries()) {
    const prev = mergedCitizensMap.get(rawCit.userId);
    if (!prev) {
      mergedCitizensMap.set(rawCit.userId, rawCit);
      primaryDocIdByUserId.set(rawCit.userId, docId);
      registerResolvedPlayerDocId(rawCit.userId, docId);
    } else {
      const prevScore = scoreCitizenCanonical(prev);
      const nextScore = scoreCitizenCanonical(rawCit);
      const nextWins =
        nextScore !== prevScore
          ? nextScore > prevScore
          : (rawCit.createdAt || Number.MAX_SAFE_INTEGER) < (prev.createdAt || Number.MAX_SAFE_INTEGER);
      const winner = nextWins ? rawCit : prev;
      const loser = nextWins ? prev : rawCit;
      const winnerDocId = nextWins ? docId : (primaryDocIdByUserId.get(prev.userId) || prev.userId);
      const merged = mergeCitizenPair(winner, loser);

      mergedCitizensMap.set(merged.userId, merged);
      primaryDocIdByUserId.set(merged.userId, winnerDocId);
      registerResolvedPlayerDocId(merged.userId, winnerDocId);
    }
  }

  // 2. Recupera jogadores reais da coleção legada `citizens` que ainda não estavam vinculados em `jogadores`
  //    e resgata fotos de avatar/capa de lá se faltarem em `jogadores`.
  const legacyLinksToRestore: Citizen[] = [];
  if (slices.citizensLegacy && slices.citizensLegacy.size > 0) {
    for (const [legacyDocId, legCit] of slices.citizensLegacy.entries()) {
      const existing =
        mergedCitizensMap.get(legCit.userId) ||
        Array.from(mergedCitizensMap.values()).find(
          (c) =>
            (legCit.uid && c.uid === legCit.uid) ||
            (legCit.email && c.email && legCit.email.toLowerCase() === c.email.toLowerCase())
        );
      if (!existing) {
        registerResolvedPlayerDocId(legCit.userId, legacyDocId);
        mergedCitizensMap.set(legCit.userId, legCit);
        legacyLinksToRestore.push(legCit);
      } else {
        const rescuedAvatar = !isValidProfileImageUrl(existing.avatarUrl) && isValidProfileImageUrl(legCit.avatarUrl)
          ? legCit.avatarUrl
          : '';
        const rescuedCover = !isValidProfileImageUrl(existing.coverUrl) && isValidProfileImageUrl(legCit.coverUrl)
          ? legCit.coverUrl
          : '';
        if (rescuedAvatar || rescuedCover) {
          mergedCitizensMap.set(existing.userId, {
            ...existing,
            ...(rescuedAvatar ? { avatarUrl: rescuedAvatar } : {}),
            ...(rescuedCover ? { coverUrl: rescuedCover } : {}),
          });
          slices.legacyMediaHealTargets?.set(existing.userId, {
            docId: getResolvedPlayerDocId(existing.userId),
            ...(rescuedAvatar ? { avatarUrl: rescuedAvatar } : {}),
            ...(rescuedCover ? { coverUrl: rescuedCover } : {}),
          });
        }
      }
    }
  }

  const citizens = Array.from(mergedCitizensMap.values())
    .map((c) => {
      let next = c;
      if (!next.isRoyalty && next.approvalStatus === 'pending' && activeOfficeIds.has(next.userId)) {
        next = { ...next, approvalStatus: 'approved' };
      }
      if (next.isRoyalty) return next;
      const passedAt = passedBarAttemptByUser.get(next.userId);
      if (passedAt && !next.approvedBar) {
        const resolvedAt = next.barApprovedAt || passedAt;
        barHealTargets.push({ userId: next.userId, approvedAt: resolvedAt });
        return {
          ...next,
          approvedBar: true,
          barApprovedAt: resolvedAt,
        };
      }
      return next;
    })
    .sort((a, b) => (a.createdAt || 0) - (b.createdAt || 0));

  const bundleAuthUser = getFirebaseBundle()?.auth?.currentUser;
  const resolvedPlayerUid = typeof playerUid === 'string' && playerUid.trim() ? playerUid.trim() : null;
  const resolvedAuthUid =
    bundleAuthUser && !bundleAuthUser.isAnonymous ? bundleAuthUser.uid : null;
  const authEmail =
    bundleAuthUser && !bundleAuthUser.isAnonymous
      ? (bundleAuthUser.email || '').trim().toLowerCase()
      : '';

  const byAuthEmail = authEmail
    ? citizens
        .filter((c) => (c.email || '').trim().toLowerCase() === authEmail)
        .sort((a, b) => scoreCitizenCanonical(b) - scoreCitizenCanonical(a))[0] || null
    : null;
  const byPlayerUid = resolvedPlayerUid
    ? citizens.find((c) => c.userId === resolvedPlayerUid || c.uid === resolvedPlayerUid) || null
    : null;
  const byAuthUid = resolvedAuthUid
    ? citizens.find((c) => c.userId === resolvedAuthUid || c.uid === resolvedAuthUid) || null
    : null;

  let currentUser: Citizen | null = null;
  if (byAuthEmail && (!byPlayerUid || scoreCitizenCanonical(byAuthEmail) > scoreCitizenCanonical(byPlayerUid))) {
    currentUser = byAuthEmail;
  } else {
    currentUser = byPlayerUid || byAuthEmail || byAuthUid || null;
  }
  if (barHealTargets.length > 0) {
    persistBarApprovalsHealIfNeeded(
      barHealTargets,
      currentUser?.userId || playerUid || null,
      Boolean(currentUser?.isRoyalty)
    );
  }
  // Persist rescued legacy media fields (`photo`, `foto`, `cover`, `banner`, `capa`, etc.) & unlinked `citizens` docs into `jogadores`
  {
    const bundle = getFirebaseBundle();
    if (bundle?.auth?.currentUser) {
      const { firestoreMod, db } = bundle;
      const activeUid = currentUser?.userId || playerUid || null;
      const isAdmin = Boolean(currentUser?.isRoyalty);
      if (slices.legacyMediaHealTargets) {
        for (const [targetUid, patch] of slices.legacyMediaHealTargets.entries()) {
          if (legacyMediaHealDoneIds.has(targetUid)) continue;
          if (!isAdmin && targetUid !== activeUid) continue;
          if (!patch.avatarUrl && !patch.coverUrl) continue;
          legacyMediaHealDoneIds.add(targetUid);
          firestoreMod
            .setDoc(
              firestoreMod.doc(db, 'jogadores', patch.docId || targetUid),
              {
                ...(patch.avatarUrl ? { avatarUrl: patch.avatarUrl } : {}),
                ...(patch.coverUrl ? { coverUrl: patch.coverUrl } : {}),
                updatedAtMs: Date.now(),
                updatedAt: firestoreMod.serverTimestamp(),
              },
              { merge: true }
            )
            .catch(() => {
              legacyMediaHealDoneIds.delete(targetUid);
            });
        }
      }
      for (const legCit of legacyLinksToRestore) {
        const healKey = `link:${legCit.userId}`;
        if (legacyMediaHealDoneIds.has(healKey)) continue;
        if (!isAdmin && legCit.userId !== activeUid) continue;
        legacyMediaHealDoneIds.add(healKey);
        const ts = firestoreMod.serverTimestamp();
        firestoreMod
          .setDoc(
            firestoreMod.doc(db, 'jogadores', legCit.userId),
            citizenToFirestoreDoc(legCit, ts),
            { merge: true }
          )
          .catch(() => {
            legacyMediaHealDoneIds.delete(healKey);
          });
      }
    }
  }
  const adminEmailNorm = typeof m.adminEmail === 'string' && m.adminEmail ? m.adminEmail.trim().toLowerCase() : 'ruthzinha2002@gmail.com';
  const adminExists =
    Boolean(m.adminClaimed) ||
    citizens.some((c) => c.isRoyalty || (c.email && c.email.trim().toLowerCase() === adminEmailNorm));

  const rawBudgetsList = Array.isArray(m.budgets) ? (m.budgets as GovernmentBudget[]) : [];
  const rawAuditList = Array.isArray(m.auditReports) ? (m.auditReports as AuditReport[]) : [];
  if (
    currentUser?.isRoyalty &&
    (rawBudgetsList.length !== world.budgets?.length || rawAuditList.length !== world.auditReports?.length)
  ) {
    persistLegacyAuditCleanupIfNeeded(
      world.budgets || [],
      world.auditReports || [],
      true
    );
  }

  const billVotersMap = new Map<string, Set<string>>();
  const electionVotersMap = new Map<string, Set<string>>();
  const electionVotedHousesMap = new Map<string, Set<string>>();
  const electionVotesByNationMap = new Map<string, Partial<Record<NationId, Record<string, number>>>>();
  for (const v of slices.votos.values()) {
    if (v.kind === 'lei') {
      if (!billVotersMap.has(v.targetId)) billVotersMap.set(v.targetId, new Set());
      billVotersMap.get(v.targetId)!.add(v.userId);
    } else if (v.kind === 'eleicao') {
      const vRound = (v as { round?: number }).round || 1;
      const vHouse = (v as { houseId?: string }).houseId || '';
      const roundKey = `${v.targetId}__r${vRound}`;
      if (!electionVotersMap.has(roundKey)) electionVotersMap.set(roundKey, new Set());
      electionVotersMap.get(roundKey)!.add(v.userId);
      if (playerUid && v.userId === playerUid) {
        if (!electionVotedHousesMap.has(roundKey)) electionVotedHousesMap.set(roundKey, new Set());
        if (vHouse) electionVotedHousesMap.get(roundKey)!.add(vHouse);
        else electionVotedHousesMap.get(roundKey)!.add('__legacy__');
      }
      const voterNation = (v as { nation?: NationId }).nation;
      const candId = (v as { candidateId?: string }).candidateId;
      if (voterNation && candId) {
        const byNat = electionVotesByNationMap.get(roundKey) || {};
        const natCounts = byNat[voterNation] || {};
        natCounts[candId] = (natCounts[candId] || 0) + 1;
        byNat[voterNation] = natCounts;
        electionVotesByNationMap.set(roundKey, byNat);
      }
    }
  }

  const bills: Bill[] = Array.from(slices.leis.values())
    .filter((b) => b.id !== 'bill_starter_001')
    .map((b) => {
      const votedSet = new Set(b.votedBy || []);
      const extraVoters = billVotersMap.get(b.id);
      if (extraVoters) extraVoters.forEach((u) => votedSet.add(u));
      const rawCat = b.category as string;
      const safeCategory: Bill['category'] =
        rawCat === 'nhs' ? 'economy' : rawCat === 'foreign' ? 'trade' : b.category;
      return {
        ...b,
        category: safeCategory,
        votedBy: Array.from(votedSet),
      };
    })
    .sort((a, b) => (b.createdAt || 0) - (a.createdAt || 0));

  const candidatesByElec = new Map<string, ElectionCandidate[]>();
  for (const cand of slices.candidatos.values()) {
    if (!candidatesByElec.has(cand.electionId)) candidatesByElec.set(cand.electionId, []);
    candidatesByElec.get(cand.electionId)!.push(cand);
  }

  const inferPrimaryHouse = (el: Election): Election['contestedHouses'] extends (infer T)[] | undefined ? NonNullable<T> : never => {
    if (Array.isArray(el.contestedHouses) && el.contestedHouses.length > 0) return el.contestedHouses[0];
    if (el.office === 'lords_peers') return 'lords';
    if (el.office === 'fm_england') return 'england';
    if (el.office === 'fm_scotland') return 'scotland';
    if (el.office === 'fm_wales') return 'wales';
    if (el.office === 'fm_ni') return 'northern_ireland';
    return 'commons';
  };

  const allParsedElections = Array.from(slices.eleicoes.values());
  const purgedLegacyElecIds = allParsedElections
    .filter((el) => isLegacyPurgedTestElection(el))
    .map((el) => el.id);
  const elections: Election[] = allParsedElections
    .filter((el) => !isLegacyPurgedTestElection(el))
    .map((el) => {
      const round = el.round || 1;
      const roundKey = `${el.id}__r${round}`;
      const primaryHouse = inferPrimaryHouse(el);
      const liveCands = candidatesByElec.get(el.id);
      const rawCands = liveCands && liveCands.length > 0 ? liveCands : el.candidates || [];
      const mergedCands: ElectionCandidate[] = dedupeElectionCandidates(
        rawCands,
        primaryHouse,
        el.id
      );

      const votedHouseSet = electionVotedHousesMap.get(roundKey);
      const contested =
        Array.isArray(el.contestedHouses) && el.contestedHouses.length > 0
          ? el.contestedHouses
          : [primaryHouse];
      const votedHouses = votedHouseSet
        ? (Array.from(votedHouseSet).includes('__legacy__')
            ? contested
            : contested.filter((h) => votedHouseSet.has(h)))
        : [];
      const hasVoted = Boolean(
        playerUid &&
          ((votedHouses.length > 0 && votedHouses.length >= contested.length) ||
            (contested.length === 1 && (el.hasVoted || electionVotersMap.get(roundKey)?.has(playerUid))))
      );

      // Prefer atomic server-aggregated counters stored on `eleicoes/{id}` so non-admin
      // clients (who can only list their own `votos` docs) see accurate totals across all voters.
      const serverVotesByNation =
        el.votesByNation && Object.keys(el.votesByNation).length > 0 ? el.votesByNation : undefined;
      const liveVotesByNation = electionVotesByNationMap.get(roundKey);
      const mergedVotesByNation = serverVotesByNation || liveVotesByNation || {};

      return {
        ...el,
        title: (el.title || '').replace(/Casa dos Comuns/gi, 'Câmara dos Comuns'),
        round,
        candidates: mergedCands,
        votesByNation: mergedVotesByNation,
        votedHouses,
        hasVoted,
      };
    })
    .sort((a, b) => (b.createdAt || 0) - (a.createdAt || 0));

  if (purgedLegacyElecIds.length > 0) {
    const purgedSet = new Set(purgedLegacyElecIds);
    const purgedCandIds = Array.from(slices.candidatos.entries())
      .filter(([, cand]) => purgedSet.has(cand.electionId))
      .map(([cid]) => cid);
    persistLegacyElectionsCleanupIfNeeded(
      purgedLegacyElecIds,
      purgedCandIds,
      Boolean(currentUser?.isRoyalty)
    );
  }

  const allRawGazette = Array.from(slices.noticias.values());
  const purgedBarGazetteIds = allRawGazette
    .filter((g) => isLegacyPurgedBarGazetteEntry(g))
    .map((g) => g.id);

  if (purgedBarGazetteIds.length > 0 || barExams.length !== rawBarExamsList.length) {
    persistLegacyBarCleanupIfNeeded(
      purgedBarGazetteIds,
      barExams,
      barExams.length !== rawBarExamsList.length,
      Boolean(currentUser?.isRoyalty)
    );
  }

  const gazette: GazetteEntry[] = allRawGazette
    .filter((g) => !isLegacyPurgedBarGazetteEntry(g))
    .map((g) => {
      const baseType = (g.type as string) === 'bbc_news' ? 'downing_street' : g.type;
      if (isBarAssociationGazetteEntry({ ...g, type: baseType })) {
        return {
          ...g,
          type: 'bar_association' as const,
          authorName:
            !g.authorName || g.authorName.trim() === '' || !/Ordem dos Advogados/i.test(g.authorName)
              ? 'Ordem dos Advogados do Reino Unido'
              : g.authorName,
        };
      }
      return {
        ...g,
        type: baseType,
      };
    })
    .sort((a, b) => (b.createdAt || 0) - (a.createdAt || 0));

  const postBodiesDoc = slices.extras.get('post_bodies') as
    | { map?: Record<string, string> }
    | undefined;
  const postBodiesMap =
    postBodiesDoc?.map && typeof postBodiesDoc.map === 'object' ? postBodiesDoc.map : {};

  const posts: AgoraPost[] = filterActivePosts(
    Array.from(slices.posts.values()).map((p) => {
      const fullBody = postBodiesMap[p.id];
      if (typeof fullBody === 'string' && fullBody.length > (p.content?.length || 0)) {
        return { ...p, content: fullBody };
      }
      return p;
    })
  ).sort((a, b) => (b.createdAt || 0) - (a.createdAt || 0));

  const chats: Record<string, ChatMessage[]> = {
    westminster_geral: [],
    commons_plenario: [],
    royal_audience: [],
  };
  const sortedMsgs = Array.from(slices.mensagens.values()).sort(
    (a, b) => (a.createdAt || 0) - (b.createdAt || 0)
  );
  for (const msg of sortedMsgs) {
    if (!chats[msg.channelId]) chats[msg.channelId] = [];
    chats[msg.channelId].push(msg);
  }
  for (const ch of Object.keys(chats)) {
    if (chats[ch].length > 50) {
      chats[ch] = chats[ch].slice(-50);
    }
  }

  const getExtra = <T,>(key: string): T[] => {
    const docVal = slices.extras.get(key) as { items?: T[] } | undefined;
    return Array.isArray(docVal?.items) ? docVal.items : [];
  };

  const allTx = [...getExtra<BankTransaction>('transactions')].sort(
    (a, b) => (b.createdAt || 0) - (a.createdAt || 0)
  );
  const allClaims = getExtra<ChristmasClaim>('christmasClaims');
  const allNotifs = getExtra<AppNotification>('notifications');
  const freshNotifs = filterFreshNotifications(allNotifs);
  if (freshNotifs.length < allNotifs.length) {
    persistExpiredNotificationsCleanupIfNeeded(freshNotifs);
  }
  const bankCountsDoc = slices.extras.get('bank_client_counts') as { counts?: Record<string, number> } | undefined;
  const bankClientCountsMap =
    bankCountsDoc && typeof bankCountsDoc.counts === 'object' && bankCountsDoc.counts
      ? bankCountsDoc.counts
      : {};
  const worldTenders = world.tenders || [];
  let anyCompanyCleaned = false;
  const rawCompanies = getExtra<Company>('companies').map((c) => {
    const sanitized = sanitizeCompanyData(c, worldTenders);
    if (sanitized.changed) anyCompanyCleaned = true;
    const countedVal = bankClientCountsMap[c.id];
    const resolvedTotalClientes =
      typeof countedVal === 'number' && Number.isFinite(countedVal)
        ? Math.max(0, Math.round(countedVal))
        : typeof sanitized.company.totalClientes === 'number' && Number.isFinite(sanitized.company.totalClientes)
        ? Math.max(0, Math.round(sanitized.company.totalClientes))
        : Array.isArray(sanitized.company.clients)
        ? sanitized.company.clients.length
        : 0;
    return {
      ...sanitized.company,
      totalClientes: resolvedTotalClientes,
    };
  });
  if (anyCompanyCleaned) {
    persistCompanyCleanupIfNeeded(getExtra<Company>('companies'), worldTenders);
  }
  const companies = ensurePublicUniversitiesInList(rawCompanies).map((c) => {
    const countedVal = bankClientCountsMap[c.id];
    if (typeof countedVal === 'number' && Number.isFinite(countedVal)) {
      return { ...c, totalClientes: Math.max(0, Math.round(countedVal)) };
    }
    return c;
  });

  const plenaryIds: PlenaryInstitutionId[] = [
    'commons',
    'lords',
    'scotland',
    'wales',
    'northern_ireland',
    'supreme_court',
    'electoral_commission',
  ];
  const livePlenarySessions: Partial<Record<PlenaryInstitutionId, LivePlenarySession>> = {};
  for (const pid of plenaryIds) {
    const rawPlenary = slices.extras.get(`plenary_${pid}`) as Partial<LivePlenarySession> | undefined;
    if (rawPlenary && typeof rawPlenary === 'object') {
      livePlenarySessions[pid] = {
        institutionId: pid,
        title: typeof rawPlenary.title === 'string' ? rawPlenary.title : '',
        customName: typeof rawPlenary.customName === 'string' ? rawPlenary.customName : '',
        isOpen: Boolean(rawPlenary.isOpen),
        activeTopic: typeof rawPlenary.activeTopic === 'string' ? rawPlenary.activeTopic : '',
        openedAt: rawPlenary.openedAt ? tsToMillis(rawPlenary.openedAt) : undefined,
        presidedById: typeof rawPlenary.presidedById === 'string' ? rawPlenary.presidedById : undefined,
        presidedByName: typeof rawPlenary.presidedByName === 'string' ? rawPlenary.presidedByName : undefined,
        presidedByRole: typeof rawPlenary.presidedByRole === 'string' ? rawPlenary.presidedByRole : undefined,
        attendance: Array.isArray(rawPlenary.attendance) ? rawPlenary.attendance : [],
        activeVote: rawPlenary.activeVote && typeof rawPlenary.activeVote === 'object' ? rawPlenary.activeVote : null,
        deliberations: Array.isArray(rawPlenary.deliberations) ? rawPlenary.deliberations : [],
        speakers: Array.isArray(rawPlenary.speakers) ? rawPlenary.speakers : [],
        queue: Array.isArray(rawPlenary.queue) ? rawPlenary.queue : [],
        messages: Array.isArray(rawPlenary.messages) ? rawPlenary.messages : [],
        updatedAt: tsToMillis(rawPlenary.updatedAt),
      };
    }
  }

  const syncedWorld = syncAllLivePartiesOntoWorld(world, citizens);

  return {
    adminClaimed: adminExists,
    currentUser,
    world: syncedWorld,
    citizensCount: citizens.length,
    citizens,
    bills,
    cpis: getExtra<ParliamentaryCPI>('cpis'),
    elections,
    internalElections: getExtra<InternalElection>('internal_elections'),
    gazette,
    posts,
    chats,
    courtCases: (() => {
      const rawCases = getExtra<CourtCase>('courtCases');
      const cleanedCases = rawCases.filter((c) => !isLegacyRemovedCourtCase(c));
      if (cleanedCases.length !== rawCases.length) {
        persistLegacyCourtCasesCleanupIfNeeded(cleanedCases);
      }
      return cleanedCases;
    })(),
    companies,
    incorporationCertificates: getExtra<IncorporationCertificate>('incorporation_certificates'),
    transactions: currentUser
      ? allTx.filter((t) => currentUser.isRoyalty || t.fromId === currentUser.userId || t.toId === currentUser.userId)
      : [],
    treasuryTransactions: allTx
      .filter((t) => t.fromId === 'treasury' || t.toId === 'treasury' || t.category === 'tax')
      .slice(0, 30),
    openContracts: getExtra<OpenContract>('openContracts'),
    notaryDocs: getExtra<NotaryDocument>('notaryDocs').filter((d) => !isLegacyRemovedNotaryDoc(d)),
    propertyRentals: getExtra<PropertyRentalListing>('propertyRentals'),
    approvals: getExtra<ApprovalRating>('approvals'),
    polls: getExtra<OpinionPoll>('polls'),
    lotteryTickets: (() => {
      const rawLotTickets = getExtra<LotteryTicket>('lotteryTickets');
      const activeEditionId = syncedWorld.lotteryState?.editionId || 'ano_novo_2027';
      const activeDrawOpen = (syncedWorld.lotteryState?.status || 'open') === 'open';
      return rawLotTickets.filter((t) => {
        if (!currentUser) return false;
        if (t.userId === currentUser.userId) return true;
        if (!activeDrawOpen && t.editionId === activeEditionId) return true;
        return false;
      });
    })(),
    claims: currentUser
      ? allClaims.filter((c) => currentUser.isRoyalty || c.userId === currentUser.userId)
      : [],
    notifications: currentUser
      ? freshNotifs.filter((n) => n.toUserId === 'all' || n.toUserId === currentUser.userId)
      : [],
    barExams,
    livePlenarySessions,
  };
}

export async function fetchFirestoreSnapshotOnce(
  getPlayerUid: () => string | null
): Promise<GameSnapshot> {
  const bundle = getActiveBundleOrThrow();
  const { firestoreMod, db } = bundle;
  const { doc, collection, query, limit, orderBy, where, getDoc, getDocs } = firestoreMod;
  const authUid = bundle.auth?.currentUser?.uid || getPlayerUid();

  const slices: FirestoreLiveSlices = {
    mundoEstado: null,
    cargos: null,
    jogadores: new Map(),
    citizensLegacy: new Map(),
    legacyMediaHealTargets: new Map(),
    eleicoes: new Map(),
    candidatos: new Map(),
    votos: new Map(),
    leis: new Map(),
    noticias: new Map(),
    posts: new Map(),
    mensagens: new Map(),
    extras: new Map(),
  };

  const [
    mundoSnap,
    cargosSnap,
    jogadoresSnap,
    citizensLegacySnap,
    eleicoesSnap,
    candidatosSnap,
    votosSnap,
    leisSnap,
    noticiasSnap,
    postsSnap,
    mensagensSnap,
    extrasSnap,
  ] = await Promise.all([
    getDoc(doc(db, 'mundo_estado', 'reino_unido')).catch(() => null),
    getDoc(doc(db, 'cargos', 'westminster')).catch(() => null),
    getDocs(collection(db, 'jogadores')).catch(() => null),
    getDocs(collection(db, 'citizens')).catch(() => null),
    getDocs(query(collection(db, 'eleicoes'), limit(60))).catch(() => null),
    getDocs(query(collection(db, 'candidatos'), limit(200))).catch(() => null),
    authUid
      ? getDocs(query(collection(db, 'votos'), where('userId', '==', authUid), limit(300))).catch(() => null)
      : Promise.resolve(null),
    getDocs(query(collection(db, 'leis'), limit(120))).catch(() => null),
    getDocs(query(collection(db, 'noticias'), orderBy('createdAt', 'desc'), limit(120))).catch(() => null),
    getDocs(query(collection(db, 'posts'), limit(400))).catch(() => null),
    getDocs(query(collection(db, 'mensagens'), orderBy('createdAt', 'desc'), limit(50))).catch(() => null),
    getDocs(query(collection(db, 'extras'), limit(100))).catch(() => null),
  ]);

  if (mundoSnap?.exists()) slices.mundoEstado = mundoSnap.data() as Record<string, unknown>;
  if (cargosSnap?.exists()) slices.cargos = cargosSnap.data() as Record<string, unknown>;

  if (jogadoresSnap) {
    for (const d of jogadoresSnap.docs) {
      const raw = d.data() as Record<string, unknown>;
      const cit = docToCitizen(d.id, raw);
      slices.jogadores.set(d.id, cit);
      const imgs = extractLegacyProfileImages(raw);
      if (imgs.hadLegacyAvatarField || imgs.hadLegacyCoverField) {
        slices.legacyMediaHealTargets?.set(cit.userId, {
          docId: d.id,
          ...(imgs.hadLegacyAvatarField && imgs.avatarUrl ? { avatarUrl: imgs.avatarUrl } : {}),
          ...(imgs.hadLegacyCoverField && imgs.coverUrl ? { coverUrl: imgs.coverUrl } : {}),
        });
      }
    }
  }
  if (citizensLegacySnap) {
    for (const d of citizensLegacySnap.docs) {
      const raw = d.data() as Record<string, unknown>;
      slices.citizensLegacy?.set(d.id, docToCitizen(d.id, raw));
    }
  }
  if (eleicoesSnap) {
    for (const d of eleicoesSnap.docs) {
      slices.eleicoes.set(d.id, docToElection(d.id, d.data() as Record<string, unknown>));
    }
  }
  if (candidatosSnap) {
    for (const d of candidatosSnap.docs) {
      const raw = d.data() as Record<string, unknown>;
      slices.candidatos.set(d.id, {
        ...(raw as unknown as ElectionCandidate),
        id: d.id,
        houseId: typeof raw.houseId === 'string' ? (raw.houseId as ElectionCandidate['houseId']) : undefined,
        electionId: String(raw.electionId || ''),
        createdAt: tsToMillis(raw.createdAtMs ?? raw.createdAt),
      });
    }
  }
  if (votosSnap) {
    for (const d of votosSnap.docs) {
      const raw = d.data() as Record<string, unknown>;
      slices.votos.set(d.id, {
        kind: raw.kind === 'eleicao' ? 'eleicao' : 'lei',
        targetId: String(raw.targetId || ''),
        userId: String(raw.userId || ''),
        candidateId: typeof raw.candidateId === 'string' ? raw.candidateId : undefined,
        choice: typeof raw.choice === 'string' ? raw.choice : undefined,
        houseId: typeof raw.houseId === 'string' ? raw.houseId : undefined,
        round: typeof raw.round === 'number' ? raw.round : 1,
        nation: typeof raw.nation === 'string' ? (raw.nation as NationId) : undefined,
      });
    }
  }
  if (leisSnap) {
    for (const d of leisSnap.docs) {
      const raw = d.data() as Record<string, unknown>;
      slices.leis.set(d.id, {
        ...(raw as unknown as Bill),
        id: d.id,
        createdAt: tsToMillis(raw.createdAtMs ?? raw.createdAt),
        updatedAt: tsToMillis(raw.updatedAtMs ?? raw.updatedAt),
      });
    }
  }
  if (noticiasSnap) {
    for (const d of noticiasSnap.docs) {
      const raw = d.data() as Record<string, unknown>;
      slices.noticias.set(d.id, {
        ...(raw as unknown as GazetteEntry),
        id: d.id,
        createdAt: tsToMillis(raw.createdAtMs ?? raw.createdAt),
      });
    }
  }
  if (postsSnap) {
    for (const d of postsSnap.docs) {
      const raw = d.data() as Record<string, unknown>;
      slices.posts.set(d.id, {
        ...(raw as unknown as AgoraPost),
        id: d.id,
        createdAt: tsToMillis(raw.createdAtMs ?? raw.createdAt),
      });
    }
  }
  if (mensagensSnap) {
    for (const d of mensagensSnap.docs) {
      const raw = d.data() as Record<string, unknown>;
      slices.mensagens.set(d.id, {
        ...(raw as unknown as ChatMessage),
        id: d.id,
        createdAt: tsToMillis(raw.createdAtMs ?? raw.createdAt),
      });
    }
  }
  if (extrasSnap) {
    for (const d of extrasSnap.docs) {
      slices.extras.set(d.id, d.data());
    }
  }

  const snap = assembleSnapshotFromSlices(slices, getPlayerUid());
  liveSnapshotCache = snap;
  return snap;
}

export function subscribeToFirestoreWorld(
  getPlayerUid: () => string | null,
  onSnapshotUpdate: (snap: GameSnapshot) => void,
  onSyncError?: (err: Error) => void
): () => void {
  const bundle = getFirebaseBundle();
  if (!bundle) return () => {};
  const { firestoreMod, db } = bundle;
  const { doc, collection, query, limit, orderBy, where, onSnapshot } = firestoreMod;
  const authUid = bundle.auth?.currentUser?.uid || getPlayerUid();

  const slices: FirestoreLiveSlices = {
    mundoEstado: null,
    cargos: null,
    jogadores: new Map(),
    citizensLegacy: new Map(),
    legacyMediaHealTargets: new Map(),
    eleicoes: new Map(),
    candidatos: new Map(),
    votos: new Map(),
    leis: new Map(),
    noticias: new Map(),
    posts: new Map(),
    mensagens: new Map(),
    extras: new Map(),
  };

  let emitTimer: ReturnType<typeof setTimeout> | null = null;

  function emitMergedSnapshot() {
    if (emitTimer) clearTimeout(emitTimer);
    emitTimer = setTimeout(() => {
      const snap = assembleSnapshotFromSlices(slices, getPlayerUid());
      liveSnapshotCache = snap;
      onSnapshotUpdate(snap);
    }, 30);
  }

  function handleErr(op: OperationType, path: string, err: unknown) {
    try {
      handleFirestoreError(err, op, path);
    } catch (wrapped) {
      if (onSyncError && wrapped instanceof Error) {
        onSyncError(wrapped);
      }
    }
  }

  const unsubs: (() => void)[] = [];

  unsubs.push(
    onSnapshot(
      doc(db, 'mundo_estado', 'reino_unido'),
      (snap) => {
        slices.mundoEstado = snap.exists() ? (snap.data() as Record<string, unknown>) : null;
        emitMergedSnapshot();
      },
      (err) => handleErr(OperationType.GET, 'mundo_estado/reino_unido', err)
    )
  );

  unsubs.push(
    onSnapshot(
      doc(db, 'cargos', 'westminster'),
      (snap) => {
        slices.cargos = snap.exists() ? (snap.data() as Record<string, unknown>) : null;
        emitMergedSnapshot();
      },
      (err) => handleErr(OperationType.GET, 'cargos/westminster', err)
    )
  );

  unsubs.push(
    onSnapshot(
      collection(db, 'jogadores'),
      (snap) => {
        slices.jogadores.clear();
        slices.legacyMediaHealTargets?.clear();
        for (const d of snap.docs) {
          const raw = d.data() as Record<string, unknown>;
          const cit = docToCitizen(d.id, raw);
          slices.jogadores.set(d.id, cit);
          const imgs = extractLegacyProfileImages(raw);
          if (imgs.hadLegacyAvatarField || imgs.hadLegacyCoverField) {
            slices.legacyMediaHealTargets?.set(cit.userId, {
              docId: d.id,
              ...(imgs.hadLegacyAvatarField && imgs.avatarUrl ? { avatarUrl: imgs.avatarUrl } : {}),
              ...(imgs.hadLegacyCoverField && imgs.coverUrl ? { coverUrl: imgs.coverUrl } : {}),
            });
          }
        }
        emitMergedSnapshot();
      },
      (err) => handleErr(OperationType.LIST, 'jogadores', err)
    )
  );

  unsubs.push(
    onSnapshot(
      collection(db, 'citizens'),
      (snap) => {
        slices.citizensLegacy?.clear();
        for (const d of snap.docs) {
          slices.citizensLegacy?.set(d.id, docToCitizen(d.id, d.data() as Record<string, unknown>));
        }
        emitMergedSnapshot();
      },
      () => {
        // Coleção legada opcional — ignora se vazia ou indisponível
      }
    )
  );

  unsubs.push(
    onSnapshot(
      query(collection(db, 'eleicoes'), limit(60)),
      (snap) => {
        slices.eleicoes.clear();
        for (const d of snap.docs) {
          slices.eleicoes.set(d.id, docToElection(d.id, d.data() as Record<string, unknown>));
        }
        emitMergedSnapshot();
      },
      (err) => handleErr(OperationType.LIST, 'eleicoes', err)
    )
  );

  unsubs.push(
    onSnapshot(
      query(collection(db, 'candidatos'), limit(200)),
      (snap) => {
        slices.candidatos.clear();
        for (const d of snap.docs) {
          const raw = d.data() as Record<string, unknown>;
          slices.candidatos.set(d.id, {
            ...(raw as unknown as ElectionCandidate),
            id: d.id,
            houseId: typeof raw.houseId === 'string' ? (raw.houseId as ElectionCandidate['houseId']) : undefined,
            electionId: String(raw.electionId || ''),
            createdAt: tsToMillis(raw.createdAtMs ?? raw.createdAt),
          });
        }
        emitMergedSnapshot();
      },
      (err) => handleErr(OperationType.LIST, 'candidatos', err)
    )
  );

  if (authUid) {
    unsubs.push(
      onSnapshot(
        query(collection(db, 'votos'), where('userId', '==', authUid), limit(300)),
        (snap) => {
          slices.votos.clear();
          for (const d of snap.docs) {
            const raw = d.data() as Record<string, unknown>;
            slices.votos.set(d.id, {
              kind: raw.kind === 'eleicao' ? 'eleicao' : 'lei',
              targetId: String(raw.targetId || ''),
              userId: String(raw.userId || ''),
              candidateId: typeof raw.candidateId === 'string' ? raw.candidateId : undefined,
              choice: typeof raw.choice === 'string' ? raw.choice : undefined,
              houseId: typeof raw.houseId === 'string' ? raw.houseId : undefined,
              round: typeof raw.round === 'number' ? raw.round : 1,
              nation: typeof raw.nation === 'string' ? (raw.nation as NationId) : undefined,
            });
          }
          emitMergedSnapshot();
        },
        (err) => handleErr(OperationType.LIST, 'votos', err)
      )
    );
  }

  unsubs.push(
    onSnapshot(
      query(collection(db, 'leis'), limit(120)),
      (snap) => {
        slices.leis.clear();
        for (const d of snap.docs) {
          const raw = d.data() as Record<string, unknown>;
          slices.leis.set(d.id, {
            ...(raw as unknown as Bill),
            id: d.id,
            createdAt: tsToMillis(raw.createdAtMs ?? raw.createdAt),
            updatedAt: tsToMillis(raw.updatedAtMs ?? raw.updatedAt),
          });
        }
        emitMergedSnapshot();
      },
      (err) => handleErr(OperationType.LIST, 'leis', err)
    )
  );

  unsubs.push(
    onSnapshot(
      query(collection(db, 'noticias'), orderBy('createdAt', 'desc'), limit(100)),
      (snap) => {
        slices.noticias.clear();
        for (const d of snap.docs) {
          const raw = d.data() as Record<string, unknown>;
          slices.noticias.set(d.id, {
            ...(raw as unknown as GazetteEntry),
            id: d.id,
            createdAt: tsToMillis(raw.createdAtMs ?? raw.createdAt),
          });
        }
        emitMergedSnapshot();
      },
      (err) => handleErr(OperationType.LIST, 'noticias', err)
    )
  );

  unsubs.push(
    onSnapshot(
      query(collection(db, 'posts'), limit(400)),
      (snap) => {
        slices.posts.clear();
        for (const d of snap.docs) {
          const raw = d.data() as Record<string, unknown>;
          slices.posts.set(d.id, {
            ...(raw as unknown as AgoraPost),
            id: d.id,
            createdAt: tsToMillis(raw.createdAtMs ?? raw.createdAt),
          });
        }
        emitMergedSnapshot();
      },
      (err) => handleErr(OperationType.LIST, 'posts', err)
    )
  );

  unsubs.push(
    onSnapshot(
      query(collection(db, 'mensagens'), orderBy('createdAt', 'desc'), limit(50)),
      (snap) => {
        slices.mensagens.clear();
        for (const d of snap.docs) {
          const raw = d.data() as Record<string, unknown>;
          slices.mensagens.set(d.id, {
            ...(raw as unknown as ChatMessage),
            id: d.id,
            createdAt: tsToMillis(raw.createdAtMs ?? raw.createdAt),
          });
        }
        emitMergedSnapshot();
      },
      (err) => handleErr(OperationType.LIST, 'mensagens', err)
    )
  );

  unsubs.push(
    onSnapshot(
      query(collection(db, 'extras'), limit(100)),
      (snap) => {
        slices.extras.clear();
        for (const d of snap.docs) {
          slices.extras.set(d.id, d.data());
        }
        emitMergedSnapshot();
      },
      (err) => handleErr(OperationType.LIST, 'extras', err)
    )
  );

  return () => {
    if (emitTimer) clearTimeout(emitTimer);
    for (const unsub of unsubs) {
      try {
        unsub();
      } catch {
        // ignore unsubscribe error
      }
    }
  };
}

/**
 * Direct real-time onSnapshot listener for `eleicoes`, `candidatos`, and current user's `votos`.
 * Used directly in the public "Eleições" tab so calendar edits, phase updates, and new candidates
 * reflect immediately with zero stale cache delay.
 */
export function subscribeToLiveElections(
  getPlayerUid: () => string | null,
  onElectionsUpdate: (elections: Election[]) => void,
  onSyncError?: (err: Error) => void
): () => void {
  const bundle = getFirebaseBundle();
  if (!bundle) return () => {};
  const { firestoreMod, db } = bundle;
  const { collection, query, limit, where, onSnapshot } = firestoreMod;
  const authUid = bundle.auth?.currentUser?.uid || getPlayerUid();

  const eleicoesMap = new Map<string, Election>();
  const candidatosMap = new Map<string, ElectionCandidate & { electionId: string }>();
  const votosMap = new Map<
    string,
    { kind: 'lei' | 'eleicao'; targetId: string; userId: string; houseId?: string; round?: number }
  >();

  let hasEleicoes = false;

  const inferPrimary = (el: Election) => {
    if (Array.isArray(el.contestedHouses) && el.contestedHouses.length > 0) return el.contestedHouses[0];
    if (el.office === 'lords_peers') return 'lords' as const;
    if (el.office === 'fm_england') return 'england' as const;
    if (el.office === 'fm_scotland') return 'scotland' as const;
    if (el.office === 'fm_wales') return 'wales' as const;
    if (el.office === 'fm_ni') return 'northern_ireland' as const;
    return 'commons' as const;
  };

  function emit() {
    if (!hasEleicoes) return;
    const playerUid = getPlayerUid();
    const candidatesByElec = new Map<string, ElectionCandidate[]>();
    for (const cand of candidatosMap.values()) {
      if (!candidatesByElec.has(cand.electionId)) candidatesByElec.set(cand.electionId, []);
      candidatesByElec.get(cand.electionId)!.push(cand);
    }

    const votedHousesMap = new Map<string, Set<string>>();
    const votersMap = new Map<string, Set<string>>();
    for (const v of votosMap.values()) {
      if (v.kind !== 'eleicao') continue;
      const roundKey = `${v.targetId}__r${v.round || 1}`;
      if (!votersMap.has(roundKey)) votersMap.set(roundKey, new Set());
      votersMap.get(roundKey)!.add(v.userId);
      if (playerUid && v.userId === playerUid) {
        if (!votedHousesMap.has(roundKey)) votedHousesMap.set(roundKey, new Set());
        votedHousesMap.get(roundKey)!.add(v.houseId || '__legacy__');
      }
    }

    const list: Election[] = Array.from(eleicoesMap.values())
      .filter((el) => !isLegacyPurgedTestElection(el))
      .map((el) => {
        const round = el.round || 1;
        const roundKey = `${el.id}__r${round}`;
        const primaryHouse = inferPrimary(el);
        const liveCands = candidatesByElec.get(el.id);
        const rawCands = liveCands && liveCands.length > 0 ? liveCands : el.candidates || [];
        const mergedCands: ElectionCandidate[] = dedupeElectionCandidates(
          rawCands,
          primaryHouse,
          el.id
        );
        const contested =
          Array.isArray(el.contestedHouses) && el.contestedHouses.length > 0
            ? el.contestedHouses
            : [primaryHouse];
        const votedHouseSet = votedHousesMap.get(roundKey);
        const votedHouses = votedHouseSet
          ? Array.from(votedHouseSet).includes('__legacy__')
            ? contested
            : contested.filter((h) => votedHouseSet.has(h))
          : [];
        const hasVoted = Boolean(
          playerUid &&
            ((votedHouses.length > 0 && votedHouses.length >= contested.length) ||
              (contested.length === 1 && (el.hasVoted || votersMap.get(roundKey)?.has(playerUid))))
        );

        return {
          ...el,
          title: (el.title || '').replace(/Casa dos Comuns/gi, 'Câmara dos Comuns'),
          round,
          candidates: mergedCands,
          votedHouses,
          hasVoted,
        };
      })
      .sort((a, b) => (b.createdAt || 0) - (a.createdAt || 0));

    if (liveSnapshotCache) {
      liveSnapshotCache = {
        ...liveSnapshotCache,
        elections: list,
      };
    }

    onElectionsUpdate(list);
  }

  function handleErr(op: OperationType, path: string, err: unknown) {
    try {
      handleFirestoreError(err, op, path);
    } catch (wrapped) {
      if (onSyncError && wrapped instanceof Error) {
        onSyncError(wrapped);
      }
    }
  }

  const unsubs: (() => void)[] = [];

  unsubs.push(
    onSnapshot(
      query(collection(db, 'eleicoes'), limit(60)),
      (snap) => {
        eleicoesMap.clear();
        for (const d of snap.docs) {
          eleicoesMap.set(d.id, docToElection(d.id, d.data() as Record<string, unknown>));
        }
        hasEleicoes = true;
        emit();
      },
      (err) => handleErr(OperationType.LIST, 'eleicoes', err)
    )
  );

  unsubs.push(
    onSnapshot(
      query(collection(db, 'candidatos'), limit(200)),
      (snap) => {
        candidatosMap.clear();
        for (const d of snap.docs) {
          const raw = d.data() as Record<string, unknown>;
          candidatosMap.set(d.id, {
            ...(raw as unknown as ElectionCandidate),
            id: d.id,
            houseId: typeof raw.houseId === 'string' ? (raw.houseId as ElectionCandidate['houseId']) : undefined,
            electionId: String(raw.electionId || ''),
            createdAt: tsToMillis(raw.createdAtMs ?? raw.createdAt),
          });
        }
        emit();
      },
      (err) => handleErr(OperationType.LIST, 'candidatos', err)
    )
  );

  if (authUid) {
    unsubs.push(
      onSnapshot(
        query(collection(db, 'votos'), where('userId', '==', authUid), limit(300)),
        (snap) => {
          votosMap.clear();
          for (const d of snap.docs) {
            const raw = d.data() as Record<string, unknown>;
            votosMap.set(d.id, {
              kind: raw.kind === 'eleicao' ? 'eleicao' : 'lei',
              targetId: String(raw.targetId || ''),
              userId: String(raw.userId || ''),
              houseId: typeof raw.houseId === 'string' ? raw.houseId : undefined,
              round: typeof raw.round === 'number' ? raw.round : 1,
            });
          }
          emit();
        },
        (err) => handleErr(OperationType.LIST, 'votos', err)
      )
    );
  }

  return () => {
    for (const unsub of unsubs) {
      try {
        unsub();
      } catch {
        // ignore unsubscribe error
      }
    }
  };
}

export function getActiveBundleOrThrow(): FirebaseBundle {
  const b = getFirebaseBundle();
  if (!b) throw new Error('Servidor Firebase não conectado.');
  return b;
}

export function syncAllLivePartiesOntoWorld(world: WorldState, citizens: Citizen[]): WorldState {
  if (!citizens || citizens.length === 0) return world;
  const partyByUid = new Map<string, string>();
  for (const c of citizens) {
    if (c.userId && c.party) {
      partyByUid.set(c.userId, c.party);
    }
  }
  if (partyByUid.size === 0) return world;

  const mapSeats = (seats?: SeatHolder[]): SeatHolder[] =>
    (seats || []).map((s) => {
      const liveParty = partyByUid.get(s.userId);
      return liveParty && liveParty !== s.party ? { ...s, party: liveParty } : s;
    });

  const nextCabinet = world.cabinet ? { ...world.cabinet } : undefined;
  if (nextCabinet) {
    for (const [k, entry] of Object.entries(nextCabinet)) {
      if (entry?.userId) {
        const liveParty = partyByUid.get(entry.userId);
        if (liveParty && liveParty !== entry.party) {
          nextCabinet[k] = { ...entry, party: liveParty };
        }
      }
    }
  }

  const nextDevolvedSeats = {
    england: mapSeats(world.devolvedSeats?.england),
    scotland: mapSeats(world.devolvedSeats?.scotland),
    wales: mapSeats(world.devolvedSeats?.wales),
    northern_ireland: mapSeats(world.devolvedSeats?.northern_ireland),
  };

  let nextNations = world.nations;
  if (world.nations) {
    nextNations = { ...world.nations };
    for (const natKey of ['england', 'scotland', 'wales', 'northern_ireland'] as const) {
      const nat = nextNations[natKey];
      if (!nat?.cabinet) continue;
      let natChanged = false;
      const nextNatCab = { ...nat.cabinet };
      for (const [mk, entry] of Object.entries(nextNatCab)) {
        const e = entry as { userId?: string | null; party?: string } | undefined;
        if (e?.userId) {
          const liveParty = partyByUid.get(e.userId);
          if (liveParty && liveParty !== e.party) {
            natChanged = true;
            nextNatCab[mk as keyof typeof nextNatCab] = { ...entry, party: liveParty } as never;
          }
        }
      }
      if (natChanged) {
        nextNations[natKey] = { ...nat, cabinet: nextNatCab };
      }
    }
  }

  const nextOrganApplicants: Record<string, SeatHolder[]> = {};
  for (const [ok, list] of Object.entries(world.organApplicants || {})) {
    nextOrganApplicants[ok] = mapSeats(list);
  }

  const nextPmNomination =
    world.pmNomination && partyByUid.has(world.pmNomination.userId)
      ? {
          ...world.pmNomination,
          party: partyByUid.get(world.pmNomination.userId)!,
        }
      : world.pmNomination;

  return {
    ...world,
    commonsSeats: mapSeats(world.commonsSeats),
    lordsSeats: mapSeats(world.lordsSeats),
    devolvedSeats: nextDevolvedSeats,
    supremeCourt: mapSeats(world.supremeCourt),
    cps: mapSeats(world.cps),
    scotlandYard: mapSeats(world.scotlandYard),
    auditOffice: mapSeats(world.auditOffice),
    obrOffice: world.obrOffice ? mapSeats(world.obrOffice) : world.obrOffice,
    electoralCommission: world.electoralCommission ? mapSeats(world.electoralCommission) : world.electoralCommission,
    monetaryCommittee: mapSeats(world.monetaryCommittee),
    notaryStaff: world.notaryStaff ? mapSeats(world.notaryStaff) : world.notaryStaff,
    organApplicants: nextOrganApplicants,
    cabinet: nextCabinet,
    nations: nextNations,
    pmNomination: nextPmNomination,
  };
}

export function buildCargosDocFromWorld(world: WorldState): Record<string, unknown> {
  return sanitizeFirestorePayload(splitWorldAndCargos(world).cargosDoc);
}

export function buildMundoDocFromWorld(world: WorldState, existingMeta?: Record<string, unknown>): Record<string, unknown> {
  const { mundoDoc } = splitWorldAndCargos(world, {
    adminClaimed: existingMeta?.adminClaimed !== undefined ? Boolean(existingMeta.adminClaimed) : true,
    adminUserId: typeof existingMeta?.adminUserId === 'string' ? existingMeta.adminUserId : '',
    adminEmail: typeof existingMeta?.adminEmail === 'string' ? existingMeta.adminEmail : '',
  });
  return sanitizeFirestorePayload(mundoDoc);
}

const LAST_ACCESS_HEARTBEAT_INTERVAL_MS = 3 * 60 * 1000;
const lastAccessMemoryCache = new Map<string, number>();

function getLastAccessStorageKey(userId: string): string {
  return `uk_last_access_hb_${userId}`;
}

function readLastAccessWriteAt(userId: string): number {
  const mem = lastAccessMemoryCache.get(userId) || 0;
  try {
    const raw = window.localStorage.getItem(getLastAccessStorageKey(userId));
    const stored = raw ? Number(raw) : 0;
    return Math.max(mem, Number.isFinite(stored) ? stored : 0);
  } catch {
    return mem;
  }
}

function writeLastAccessCache(userId: string, ts: number): void {
  lastAccessMemoryCache.set(userId, ts);
  try {
    window.localStorage.setItem(getLastAccessStorageKey(userId), String(ts));
  } catch {
    // ignore storage quota / privacy mode errors
  }
}

/**
 * Updates `jogadores/{userId}` presence (`is_online`, `last_seen`, `ultimoAcesso`).
 * - When `online === false` (leaving/closing/hiding/logging out), writes immediately without throttling.
 * - When `online === true` (default), throttles writes to at most once every 3 minutes unless `force: true`.
 */
export function recordUserLastAccess(
  userId: string,
  options?: { online?: boolean; force?: boolean }
): void {
  if (!userId) return;
  const bundle = getFirebaseBundle();
  if (!bundle) return;

  const isOnline = options?.online !== false;
  const force = Boolean(options?.force);
  const now = Date.now();

  if (isOnline && !force) {
    const prevWriteAt = readLastAccessWriteAt(userId);
    if (now - prevWriteAt < LAST_ACCESS_HEARTBEAT_INTERVAL_MS) return;
    writeLastAccessCache(userId, now);
    const { firestoreMod, db } = bundle;
    const userRef = firestoreMod.doc(db, 'jogadores', getResolvedPlayerDocId(userId));
    firestoreMod
      .updateDoc(userRef, {
        is_online: true,
        isOnline: true,
        last_seen: now,
        lastSeen: now,
        ultimoAcesso: now,
        updatedAt: firestoreMod.serverTimestamp(),
      })
      .catch(() => {
        writeLastAccessCache(userId, prevWriteAt);
      });
    return;
  }

  // Immediate write for exit (online: false) or forced open/resume (online: true, force: true)
  if (isOnline) {
    writeLastAccessCache(userId, now);
  } else {
    // Reset throttle cache so returning immediately marks the user online again
    writeLastAccessCache(userId, 0);
  }

  const { firestoreMod, db } = bundle;
  const userRef = firestoreMod.doc(db, 'jogadores', getResolvedPlayerDocId(userId));
  firestoreMod
    .updateDoc(userRef, {
      is_online: isOnline,
      isOnline: isOnline,
      last_seen: now,
      lastSeen: now,
      ultimoAcesso: now,
      updatedAt: firestoreMod.serverTimestamp(),
    })
    .catch(() => {
      // ignore transient network errors during page unload
    });
}

